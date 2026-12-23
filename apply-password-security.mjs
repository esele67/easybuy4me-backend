// Run once from the folder that contains backend/ and frontend/.
// All-or-nothing: if any expected code is missing, no file is changed.
import { readFileSync, writeFileSync } from "node:fs";

const files = {};
const problems = [];

// Matches text ignoring differences in spaces, indentation and line endings.
const loose = (s) =>
  new RegExp(s.trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s*"));

function edit(path, find, change) {
  try {
    files[path] ??= readFileSync(path, "utf8");
  } catch {
    return problems.push(`Missing file: ${path}`);
  }
  const text = files[path];
  const match = text.match(find instanceof RegExp ? find : loose(find));
  if (!match) return problems.push(`${path}: could not find "${String(find).slice(0, 70)}"`);
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const next = change(match[0]).replace(/\r?\n/g, eol);
  files[path] = text.replace(match[0], () => next);
}
const replace = (p, f, s) => edit(p, f, () => s);
const after = (p, f, s) => edit(p, f, (m) => `${m}\n${s}`);
const before = (p, f, s) => edit(p, f, (m) => `${s}\n${m}`);
const imports = (p, anchor, depth, checklist = true) =>
  after(p, anchor,
    `import { getPasswordErrors } from "${depth}utils/passwordPolicy";` +
    (checklist ? `\nimport PasswordChecklist from "${depth}components/auth/PasswordChecklist";` : ""));
const noLengthLimits = (p) => {
  if (files[p]) files[p] = files[p].replace(/[ \t]*(minLength|maxLength)=\{(8|128)\}\r?\n/g, "");
};

// ---------- backend ----------
let p = "backend/src/modules/users/services/user.service.js";
after(p, `import ApiError from "../../../utils/ApiError.js";`,
  `import { newPasswordSchema } from "../../auth/validators/auth.validator.js";`);
replace(p, `const password_hash = await bcrypt.hash(data.password, 12);`,
  `const checked = newPasswordSchema.safeParse(data.password);
  if (!checked.success) {
    throw new ApiError(400, checked.error.issues[0].message);
  }

  const password_hash = await bcrypt.hash(data.password, 12);`);

replace("backend/src/modules/users/validators/user.validator.js",
  `password: z.string().min(8, "Password must be at least 8 characters"),`,
  `password: z.string(), // password policy is enforced in user.service.js`);

p = "backend/src/modules/auth/services/auth.service.js";
after(p, `const ACCOUNT_UNAVAILABLE_MESSAGE = "Your account is currently unavailable";`,
  `const DUMMY_PASSWORD_HASH = bcrypt.hashSync(crypto.randomBytes(32).toString("hex"), 12);
const LOGIN_FAILED_MESSAGE =
  "Invalid email or password. If you signed up with Google, use Continue with Google.";`);
replace(p, /if \(!user\) \{\s*throw new ApiError\(401, "Invalid email or password"\);[\s\S]*?if \(!passwordMatches\) \{[\s\S]*?\}/,
  `// Always run bcrypt, so timing doesn't reveal whether the account exists.
  const passwordMatches = await bcrypt.compare(
    data.password,
    user?.password_hash || DUMMY_PASSWORD_HASH
  );

  if (!user?.password_hash || !passwordMatches) {
    throw new ApiError(401, LOGIN_FAILED_MESSAGE);
  }`);

p = "backend/src/modules/auth/routes/auth.routes.js";
replace(p, `import rateLimit, * as rateLimitLib from "express-rate-limit";`,
  `import { rateLimit, ipKeyGenerator } from "express-rate-limit";`);
replace(p, /\/\/ Groups IPv6[^\n]*\n\s*const ipKeyGenerator = [^\n]*\n/, "");

// ---------- frontend ----------
p = "frontend/src/pages/auth/Register.jsx";
imports(p, `import { clearNewSignup, markNewSignup } from "../../utils/onboarding";`, "../../");
after(p, `password: "",`, `    confirmPassword: "",`);
replace(p, `setError("");
    setSubmitting(true);`,
  `setError("");

    const [problem] = getPasswordErrors(form.password);
    if (problem) return setError(problem);
    if (form.password !== form.confirmPassword) {
      return setError("Passwords do not match.");
    }

    setSubmitting(true);`);
replace(p, `const newUser = await register(form);`,
  `const { confirmPassword, ...details } = form;
      const newUser = await register(details);`);
before(p, `<SubmitButton loading={submitting}`,
  `<AuthField
          label="Confirm Password"
          name="confirmPassword"
          type="password"
          icon={Lock}
          value={form.confirmPassword}
          onChange={handleChange}
          autoComplete="new-password"
          required
        />
        <PasswordChecklist password={form.password} confirm={form.confirmPassword} />
`);

p = "frontend/src/pages/auth/ResetPassword.jsx";
imports(p, `import authService from "../../services/authService";`, "../../");
replace(p, /if \(form\.password\.length < 8[\s\S]*?return;\s*\}/,
  `const [problem] = getPasswordErrors(form.password);
    if (problem) {
      setError(problem);
      return;
    }`);
replace(p, /<p className="text-xs text-text-muted">\s*Use 8 to 128[\s\S]*?<\/p>/,
  `<PasswordChecklist password={form.password} confirm={form.confirmPassword} />
        <p className="text-xs text-text-muted">You'll be asked to sign in again afterwards.</p>`);
noLengthLimits(p);

for (p of ["frontend/src/pages/member/MemberSecurity.jsx", "frontend/src/pages/shared/AccountSecurity.jsx"]) {
  imports(p, `import { formatDate } from "../../utils/account";`, "../../");
  replace(p, /if \(form\.newPassword\.length < 8[\s\S]*?return;\s*\}/,
    `const [problem] = getPasswordErrors(form.newPassword);
    if (problem) {
      setError(problem);
      return;
    }`);
  replace(p, `<p className="text-xs text-text-muted">Use 8 to 128 characters.</p>`,
    `<PasswordChecklist password={form.newPassword} confirm={form.confirmPassword} />`);
  noLengthLimits(p);
}

p = "frontend/src/pages/admin/Users.jsx";
imports(p, `import UserAvatar from "../../components/common/UserAvatar";`, "../../");
after(p, `const [newUser, setNewUser] = useState(emptyNewUser);`,
  `  const [showPassword, setShowPassword] = useState(false);`);
after(p, `event.preventDefault();`,
  `
    const [problem] = getPasswordErrors(newUser.password);
    if (problem) return showToast(problem, "error");`);
replace(p, /type="password"\s+required\s+minLength=\{8\}/,
  `type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required`);
edit(p, /placeholder="Minimum 8 characters"[\s\S]*?\/>/, (m) =>
  `${m.replace("Minimum 8", "Minimum 12")}
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="my-2 text-xs font-bold text-primary"
                >
                  {showPassword ? "Hide password" : "Show password"}
                </button>
                <PasswordChecklist password={newUser.password} />`);

if (problems.length) {
  console.error("Nothing was changed:\n- " + problems.join("\n- "));
  process.exit(1);
}
for (const [path, text] of Object.entries(files)) {
  writeFileSync(path, text);
  console.log("Updated", path);
}