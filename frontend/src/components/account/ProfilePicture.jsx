import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, Loader2 } from "lucide-react";

import UserAvatar from "../common/UserAvatar";
import ConfirmDialog from "../ui/ConfirmDialog";
import Modal from "../ui/Modal";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 5 * 1024 * 1024;

const linkButton =
  "rounded py-1 text-sm font-bold transition-opacity hover:underline disabled:opacity-50";

// The signed-in user's picture with upload, change and remove. `children` sits
// beside it (name, hint), and the page supplies its own button styles.
export default function ProfilePicture({
  initials,
  children,
  primaryClassName,
  secondaryClassName,
}) {
  const { user, uploadProfilePicture, removeProfilePicture } = useAuth();
  const { showToast } = useToast();
  const inputRef = useRef(null);

  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);

  const hasPicture = Boolean(user?.profile_picture_url);
  const busy = uploading || removing;

  // A temporary local address for the preview, released when no longer needed.
  useEffect(() => {
    if (!file) return undefined;

    const url = URL.createObjectURL(file);
    setPreview(url);

    return () => {
      URL.revokeObjectURL(url);
      setPreview("");
    };
  }, [file]);

  const choose = () => inputRef.current?.click();

  const handleSelect = (event) => {
    const selected = event.target.files?.[0];
    event.target.value = ""; // lets the same file be picked again

    if (!selected) return;

    setError("");

    if (!TYPES.includes(selected.type)) {
      setFile(null);
      setError("Choose a JPEG, PNG or WebP image.");
      return;
    }

    if (selected.size > MAX_BYTES) {
      setFile(null);
      setError("The picture must be 5 MB or smaller.");
      return;
    }

    setFile(selected);
  };

  const closePreview = () => {
    if (uploading) return;
    setFile(null);
    setError("");
  };

  const handleUpload = async () => {
    if (!file || busy) return;

    setUploading(true);
    setError("");

    try {
      await uploadProfilePicture(file);
      setFile(null);
      showToast("Profile picture updated.", "success");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Couldn't upload your picture. Check your connection and try again."
      );
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = async () => {
    if (busy) return;

    setRemoving(true);
    setError("");

    try {
      await removeProfilePicture();
      showToast("Profile picture removed.", "success");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Couldn't remove your picture. Please try again."
      );
    } finally {
      setRemoving(false);
      setConfirming(false);
    }
  };

  return (
    <div className="flex items-center gap-4">
      <button
        type="button"
        onClick={choose}
        disabled={busy}
        aria-label={hasPicture ? "Change profile picture" : "Upload profile picture"}
        className="relative shrink-0 rounded-full transition active:scale-95 disabled:opacity-60"
      >
        <UserAvatar
          user={user}
          alt="Your profile picture"
          className="flex h-20 w-20 items-center justify-center rounded-full bg-primary-dark text-2xl font-extrabold text-white"
        >
          {initials}
        </UserAvatar>
        <span className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full border border-line bg-white text-primary-dark shadow-sm">
          <Camera size={14} />
        </span>
      </button>

      <div className="min-w-0 flex-1">
        {children}

        <div className="mt-1.5 flex flex-wrap gap-x-5">
          <button
            type="button"
            onClick={choose}
            disabled={busy}
            className={`${linkButton} text-primary-dark`}
          >
            {hasPicture ? "Change photo" : "Upload photo"}
          </button>
          {hasPicture && (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              disabled={busy}
              className={`${linkButton} text-text-muted`}
            >
              {removing ? "Removing..." : "Remove"}
            </button>
          )}
        </div>

        {error && !file && (
          <p role="alert" className="mt-1 text-sm font-semibold text-red-600">
            {error}
          </p>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={TYPES.join(",")}
        onChange={handleSelect}
        className="hidden"
      />

      <Modal
        isOpen={Boolean(file)}
        onClose={closePreview}
        title="New profile photo"
        description="Check how it looks before saving."
        size="sm"
      >
        <div className="flex flex-col items-center gap-4">
          <span className="h-44 w-44 overflow-hidden rounded-full bg-cream">
            {preview && (
              <img
                src={preview}
                alt="Preview of your new profile picture"
                onError={() => {
                  setFile(null);
                  setError("That file couldn't be read as an image.");
                }}
                className="h-full w-full object-cover"
              />
            )}
          </span>

          {error && (
            <p role="alert" className="text-center text-sm font-semibold text-red-600">
              {error}
            </p>
          )}

          <div className="flex w-full flex-col gap-2">
            <button
              type="button"
              onClick={handleUpload}
              disabled={uploading}
              className={`w-full ${primaryClassName}`}
            >
              {uploading && <Loader2 size={17} className="animate-spin" />}
              {uploading ? "Uploading..." : "Save photo"}
            </button>
            <button
              type="button"
              onClick={choose}
              disabled={uploading}
              className={`w-full ${secondaryClassName}`}
            >
              Choose another
            </button>
          </div>
        </div>
      </Modal>

      {createPortal(
        <ConfirmDialog
          isOpen={confirming}
          onClose={() => !removing && setConfirming(false)}
          onConfirm={handleRemove}
          title="Remove photo?"
          message="Your initials will be shown instead."
          confirmText="Remove"
          loading={removing}
        />,
        document.body
      )}
    </div>
  );
}