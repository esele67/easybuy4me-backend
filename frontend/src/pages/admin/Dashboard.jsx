import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Banknote,
  ChevronRight,
  FileText,
  Package,
  Scale,
  ShoppingCart,
  Truck,
  Undo2,
  Users,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import DashboardOverview from "../../components/common/DashboardOverview";
import { useAuth } from "../../context/AuthContext";
import adminService from "../../services/adminService";
import dashboardService from "../../services/dashboardService";

const initialStats = [
  {
    label: "Total Users",
    value: 0,
    description: "Registered users",
    icon: Users,
    path: "/admin/users",
  },
  {
    label: "Products",
    value: 0,
    description: "Available products",
    icon: Package,
    path: "/admin/products",
  },
  {
    label: "Purchasing Groups",
    value: 0,
    description: "Created groups",
    icon: ShoppingCart,
    path: "/admin/groups",
  },
  {
    label: "Pending Contributions",
    value: 0,
    description: "Awaiting verification",
    icon: FileText,
    path: "/admin/contributions",
  },
];

const actions = [
  {
    label: "Manage users",
    text: "View and update accounts",
    path: "/admin/users",
    icon: Users,
  },
  {
    label: "Manage products",
    text: "Maintain the catalogue",
    path: "/admin/products",
    icon: Package,
  },
  {
    label: "Review contributions",
    text: "Verify member payments",
    path: "/admin/contributions",
    icon: Wallet,
  },
  {
    label: "Track deliveries",
    text: "Follow order fulfilment",
    path: "/admin/deliveries",
    icon: Truck,
  },
];

/* ---------------------------------------------------------------------------
   Financial chart config
   Recharts needs real colour values, so the palette lives here.
   Everything is a shade of the project's maroon / rose family.
   If your maroon differs slightly, change `contributions` first.
--------------------------------------------------------------------------- */

const CHART_COLORS = {
  contributions: "#6b0000", // deep maroon (same family as your primary-dark)
  purchaseCosts: "#b0474b", // brick rose
  refunds: "#e3a3a3", // soft blush rose
  remaining: "#3d3232", // warm charcoal, only used in the donut
};

const SERIES = [
  { key: "contributions", name: "Contributions", color: CHART_COLORS.contributions },
  { key: "purchaseCosts", name: "Purchase costs", color: CHART_COLORS.purchaseCosts },
  { key: "refunds", name: "Refunds", color: CHART_COLORS.refunds },
];

const PERIOD_OPTIONS = [
  { label: "7D", value: "7d" },
  { label: "30D", value: "30d" },
  { label: "3M", value: "3m" },
  { label: "6M", value: "6m" },
  { label: "1Y", value: "1y" },
];

const PERIOD_LABELS = {
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "3m": "Last 3 months",
  "6m": "Last 6 months",
  "1y": "Last year",
};

const AXIS_TEXT = "#8b8579";
const GRID_LINE = "#f0ebe3";

// How often the financial data quietly refreshes while the tab is visible
const FINANCIAL_REFRESH_MS = 60000;

/* Small CSS animations. Kept in one place and switched off automatically
   for anyone who has "reduce motion" turned on in their system. */
const FINANCIAL_STYLES = `
  @keyframes fp-rise {
    from { opacity: 0; transform: translateY(12px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .fp-rise {
    animation: fp-rise 0.55s cubic-bezier(0.22, 1, 0.36, 1) both;
    animation-delay: var(--d, 0ms);
  }
  @media (prefers-reduced-motion: reduce) {
    .fp-rise { animation: none; }
  }
`;

const formatNaira = (amount) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));

const formatCompactNaira = (amount) => {
  const value = Number(amount || 0);

  if (value >= 1000000) {
    return `₦${(value / 1000000).toFixed(1)}m`;
  }

  if (value >= 1000) {
    return `₦${(value / 1000).toFixed(0)}k`;
  }

  return `₦${value}`;
};

const formatPercent = (value) => `${Math.round(Number(value || 0))}%`;

/* Naira (₦) icon drawn to match the lucide icons (lucide has no naira icon) */
function NairaIcon({ size = 24, strokeWidth = 2, className }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M7 20V4l10 16V4" />
      <path d="M4 10h16" />
      <path d="M4 14h16" />
    </svg>
  );
}

const percentOf = (part, whole) =>
  whole > 0 ? Math.round((part / whole) * 100) : 0;

function useReducedMotion() {
  const [reduced] = useState(
    () =>
      typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
  );

  return reduced;
}

/* Counts up to the value, and glides from the old value to a new one */
function AnimatedNumber({ value, format }) {
  const reduced = useReducedMotion();
  const target = Number(value || 0);
  const currentRef = useRef(reduced ? target : 0);
  const [display, setDisplay] = useState(currentRef.current);

  useEffect(() => {
    if (reduced) {
      currentRef.current = target;
      setDisplay(target);
      return undefined;
    }

    const from = currentRef.current;
    const start = performance.now();
    const duration = 900;
    let frame;

    const tick = (now) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = from + (target - from) * eased;

      currentRef.current = next;
      setDisplay(next);

      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      }
    };

    frame = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(frame);
  }, [target, reduced]);

  return <>{format(display)}</>;
}

/* Progress bar that grows from zero when it appears */
function GrowBar({ share, color }) {
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setWidth(share), 120);
    return () => clearTimeout(timer);
  }, [share]);

  return (
    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
      <div
        className="h-full rounded-full transition-all duration-1000 ease-out"
        style={{ width: `${width}%`, backgroundColor: color }}
      />
    </div>
  );
}

function StatTile({ icon: Icon, label, amount, note, index = 0 }) {
  return (
    <div
      className="fp-rise rounded-2xl border border-line bg-white p-4"
      style={{ "--d": `${index * 70}ms` }}
    >
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blush text-primary">
          <Icon size={19} />
        </span>
        <p className="text-xs font-semibold text-text-muted">{label}</p>
      </div>

      <p className="mt-4 text-2xl font-extrabold tracking-tight">
        <AnimatedNumber value={amount} format={formatNaira} />
      </p>
      <p className="mt-1 text-xs text-text-muted">{note}</p>
    </div>
  );
}

/* X-axis label that turns into a maroon pill while you hover that point */
function ActiveTick({ x, y, payload, activeLabel }) {
  const text = String(payload?.value ?? "");
  const isActive = text === activeLabel;
  const width = text.length * 6.4 + 24;

  return (
    <g transform={`translate(${x},${y})`}>
      {isActive && (
        <rect
          x={-width / 2}
          y={5}
          width={width}
          height={24}
          rx={12}
          fill={CHART_COLORS.contributions}
        />
      )}
      <text
        x={0}
        y={21}
        textAnchor="middle"
        fontSize={11}
        fontWeight={isActive ? 700 : 400}
        fill={isActive ? "#ffffff" : AXIS_TEXT}
      >
        {text}
      </text>
    </g>
  );
}

/* Gently pulsing marker on the latest point of the trend line */
function PulseDot({ cx, cy, color }) {
  const reduced = useReducedMotion();

  if (cx == null || cy == null) return null;

  return (
    <g>
      <circle cx={cx} cy={cy} r={4} fill={color} opacity={0.35}>
        {!reduced && (
          <>
            <animate
              attributeName="r"
              values="4;11;4"
              dur="2.4s"
              repeatCount="indefinite"
            />
            <animate
              attributeName="opacity"
              values="0.4;0;0.4"
              dur="2.4s"
              repeatCount="indefinite"
            />
          </>
        )}
      </circle>
      <circle
        cx={cx}
        cy={cy}
        r={4}
        fill="#ffffff"
        stroke={color}
        strokeWidth={2}
      />
    </g>
  );
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;

  return (
    <div className="min-w-44 rounded-xl border border-line bg-white px-3.5 py-3 shadow-lg">
      <p className="mb-2 text-xs font-bold">{label}</p>

      <div className="space-y-1.5">
        {payload.map((item) => (
          <div
            key={item.dataKey}
            className="flex items-center justify-between gap-6 text-xs"
          >
            <span className="flex items-center gap-2 text-text-muted">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              {item.name}
            </span>
            <span className="font-bold">{formatNaira(item.value)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function MoneyMovementChart({ data, financial, periodLabel }) {
  const reduced = useReducedMotion();
  const [view, setView] = useState("trend");
  const [metric, setMetric] = useState("contributions");
  const [activeLabel, setActiveLabel] = useState(null);

  const hasData = Boolean(data?.length);
  const activeSeries = SERIES.find((series) => series.key === metric);
  const lastPoint = hasData ? data[data.length - 1] : null;

  const handleMove = (state) =>
    setActiveLabel(state?.isTooltipActive ? state.activeLabel : null);

  const axes = (
    <>
      <CartesianGrid stroke={GRID_LINE} vertical={false} />
      <XAxis
        dataKey="label"
        height={40}
        tick={<ActiveTick activeLabel={activeLabel} />}
        axisLine={false}
        tickLine={false}
        minTickGap={12}
      />
      <YAxis
        tickFormatter={formatCompactNaira}
        tick={{ fontSize: 11, fill: AXIS_TEXT }}
        axisLine={false}
        tickLine={false}
        width={52}
      />
    </>
  );

  return (
    <div
      className="fp-rise rounded-2xl border border-line bg-white p-5 sm:p-6 lg:col-span-2"
      style={{ "--d": "280ms" }}
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <p className="text-xs text-text-muted">
            {view === "trend"
              ? `${activeSeries.name} over time`
              : "Net position for the period"}
          </p>
          <p className="mt-1 text-3xl font-extrabold tracking-tight">
            <AnimatedNumber
              value={view === "trend" ? financial[metric] : financial.net}
              format={formatNaira}
            />
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-2 rounded-full bg-blush px-3 py-1 text-xs font-semibold text-primary-dark">
            <span className="h-2 w-2 rounded-full bg-primary-dark" />
            {periodLabel}
          </span>

          <div className="inline-flex rounded-lg border border-line p-0.5">
            {[
              { label: "Trend", value: "trend" },
              { label: "Bars", value: "bars" },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setView(option.value)}
                className={`rounded-md px-3 py-1 text-xs font-bold transition ${
                  view === option.value
                    ? "bg-primary-dark text-white"
                    : "text-text-muted hover:text-primary-dark"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {view === "trend" ? (
        <div className="mt-5 flex gap-6 border-b border-line">
          {SERIES.map((series) => (
            <button
              key={series.key}
              type="button"
              onClick={() => setMetric(series.key)}
              className={`-mb-px border-b-2 pb-3 text-xs font-bold transition ${
                metric === series.key
                  ? "border-primary-dark text-primary-dark"
                  : "border-transparent text-text-muted hover:text-text"
              }`}
            >
              {series.name}
            </button>
          ))}
        </div>
      ) : (
        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-b border-line pb-3">
          {SERIES.map((series) => (
            <span
              key={series.key}
              className="flex items-center gap-2 text-xs font-semibold text-text-muted"
            >
              <span
                className="h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: series.color }}
              />
              {series.name}
            </span>
          ))}
        </div>
      )}

      <div className="mt-5 h-72 w-full">
        {hasData ? (
          <ResponsiveContainer width="100%" height="100%">
            {view === "trend" ? (
              <AreaChart
                key={`trend-${metric}`}
                data={data}
                margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
                onMouseMove={handleMove}
                onMouseLeave={() => setActiveLabel(null)}
              >
                <defs>
                  <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor={activeSeries.color}
                      stopOpacity={0.22}
                    />
                    <stop
                      offset="100%"
                      stopColor={activeSeries.color}
                      stopOpacity={0}
                    />
                  </linearGradient>
                </defs>

                {axes}

                <Tooltip
                  content={<ChartTooltip />}
                  cursor={{
                    stroke: CHART_COLORS.contributions,
                    strokeOpacity: 0.35,
                    strokeWidth: 1,
                  }}
                />

                <Area
                  type="monotone"
                  dataKey={metric}
                  name={activeSeries.name}
                  stroke={activeSeries.color}
                  strokeWidth={1.75}
                  fill="url(#trend-fill)"
                  dot={false}
                  activeDot={{
                    r: 5,
                    fill: "#ffffff",
                    stroke: activeSeries.color,
                    strokeWidth: 2,
                  }}
                  isAnimationActive={!reduced}
                  animationDuration={1400}
                  animationEasing="ease-out"
                />

                {lastPoint && (
                  <ReferenceDot
                    x={lastPoint.label}
                    y={Number(lastPoint[metric] || 0)}
                    ifOverflow="extendDomain"
                    shape={<PulseDot color={activeSeries.color} />}
                  />
                )}
              </AreaChart>
            ) : (
              <BarChart
                key="bars"
                data={data}
                margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
                barGap={3}
                barCategoryGap="30%"
                onMouseMove={handleMove}
                onMouseLeave={() => setActiveLabel(null)}
              >
                {axes}

                <Tooltip
                  content={<ChartTooltip />}
                  cursor={{ fill: "#f9f4ee", radius: 8 }}
                />

                {SERIES.map((series, index) => (
                  <Bar
                    key={series.key}
                    dataKey={series.key}
                    name={series.name}
                    fill={series.color}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={10}
                    isAnimationActive={!reduced}
                    animationBegin={index * 140}
                    animationDuration={900}
                    animationEasing="ease-out"
                  />
                ))}
              </BarChart>
            )}
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 rounded-xl bg-cream text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-blush text-primary">
              <Wallet size={22} />
            </span>
            <p className="text-sm text-text-muted">
              No financial transactions found for this period.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function FinancialSkeleton() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="h-32 rounded-2xl bg-white/70" />
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="h-[28rem] rounded-2xl bg-white/70 lg:col-span-2" />
        <div className="h-[28rem] rounded-2xl bg-white/70" />
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const { user } = useAuth();
  const reducedMotion = useReducedMotion();

  const [stats, setStats] = useState(initialStats);
  const [loadingStats, setLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState(false);

  const [financialPeriod, setFinancialPeriod] = useState("30d");
  const [financialData, setFinancialData] = useState(null);
  const [loadingFinancial, setLoadingFinancial] = useState(true);
  const [financialError, setFinancialError] = useState(false);
  const [financialReloadKey, setFinancialReloadKey] = useState(0);

  const isSuperAdmin =
    String(user?.role || "")
      .toLowerCase()
      .replace(/[\s-]+/g, "_") === "super_admin";

  useEffect(() => {
    let isMounted = true;

    const loadDashboardStats = async () => {
      try {
        setLoadingStats(true);
        setStatsError(false);

        const data = await adminService.getDashboardStats();

        if (!isMounted) return;

        setStats((currentStats) =>
          currentStats.map((stat) => {
            const values = {
              "Total Users": data.users,
              Products: data.products,
              "Purchasing Groups": data.groups,
              "Pending Contributions": data.pendingContributions,
            };

            return {
              ...stat,
              value: values[stat.label] ?? "—",
            };
          })
        );

        setStatsError(
          Object.values(data).every((value) => value === null)
        );
      } catch (error) {
        console.error("Unable to load dashboard statistics:", error);

        if (isMounted) {
          setStatsError(true);
        }
      } finally {
        if (isMounted) {
          setLoadingStats(false);
        }
      }
    };

    loadDashboardStats();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isSuperAdmin) return undefined;

    let isMounted = true;

    // `silent` refreshes update the numbers without flashing the skeleton
    const loadFinancialPerformance = async ({ silent = false } = {}) => {
      try {
        if (!silent) {
          setLoadingFinancial(true);
          setFinancialError(false);
        }

        const data = await dashboardService.getFinancialPerformance(
          financialPeriod
        );

        if (isMounted) {
          setFinancialData(data);
        }
      } catch (error) {
        console.error("Unable to load financial performance:", error);

        if (isMounted && !silent) {
          setFinancialError(true);
        }
      } finally {
        if (isMounted && !silent) {
          setLoadingFinancial(false);
        }
      }
    };

    loadFinancialPerformance();

    const refreshTimer = setInterval(() => {
      if (document.visibilityState === "visible") {
        loadFinancialPerformance({ silent: true });
      }
    }, FINANCIAL_REFRESH_MS);

    return () => {
      isMounted = false;
      clearInterval(refreshTimer);
    };
  }, [isSuperAdmin, financialPeriod, financialReloadKey]);

  const financial = useMemo(() => {
    const contributions = Number(
      financialData?.totals?.confirmedContributions || 0
    );
    const purchaseCosts = Number(
      financialData?.totals?.actualPurchaseCosts || 0
    );
    const refunds = Number(financialData?.totals?.confirmedRefunds || 0);
    const net = contributions - purchaseCosts - refunds;

    const breakdown = [
      {
        name: "Purchase costs",
        value: purchaseCosts,
        color: CHART_COLORS.purchaseCosts,
      },
      { name: "Refunds", value: refunds, color: CHART_COLORS.refunds },
      {
        name: "Remaining",
        value: Math.max(net, 0),
        color: CHART_COLORS.remaining,
      },
    ];

    const breakdownTotal = breakdown.reduce(
      (sum, item) => sum + item.value,
      0
    );

    return { contributions, purchaseCosts, refunds, net, breakdown, breakdownTotal };
  }, [financialData]);

  const donutData =
    financial.breakdownTotal > 0
      ? financial.breakdown.filter((item) => item.value > 0)
      : [{ name: "Empty", value: 1, color: GRID_LINE }];

  const displayedStats = stats.map((stat) => ({
    ...stat,
    value: loadingStats ? "..." : stat.value,
  }));

  return (
    <div className="space-y-6 lg:space-y-8">
      <DashboardOverview
        title={isSuperAdmin ? "Super Admin Dashboard" : "Admin Dashboard"}
        description="Manage and monitor the EasyBuy4Me platform."
        stats={displayedStats}
      />

      {statsError && (
        <p className="text-sm text-red-600">
          Some dashboard statistics could not be loaded. Please refresh the page.
        </p>
      )}

      {isSuperAdmin && (
        <section className="rounded-2xl border border-white/50 bg-cream p-4 shadow-md sm:p-6">
          <style>{FINANCIAL_STYLES}</style>

          <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex gap-4">
              <span className="w-1.5 shrink-0 rounded-full bg-primary" />
              <div>
                <div className="flex items-center gap-3">
                  <h2 className="text-xl font-extrabold">
                    Financial performance
                  </h2>

                  <span
                    className="flex items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-primary-dark"
                    title="Updates automatically every minute"
                  >
                    <span className="relative flex h-2 w-2">
                      {!reducedMotion && (
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" />
                      )}
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
                    </span>
                    Live
                  </span>
                </div>
                <p className="text-sm text-text-muted">
                  Confirmed member payments, refunds and actual purchase costs
                </p>
              </div>
            </div>

            <div className="inline-flex self-start rounded-xl border border-line bg-white p-1 sm:self-auto">
              {PERIOD_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setFinancialPeriod(option.value)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    financialPeriod === option.value
                      ? "bg-primary-dark text-white shadow-sm"
                      : "text-text-muted hover:text-primary-dark"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {financialError ? (
            <div className="rounded-2xl border border-red-100 bg-red-50 p-8 text-center">
              <p className="text-sm text-red-600">
                Unable to load financial performance.
              </p>
              <button
                type="button"
                onClick={() => setFinancialReloadKey((key) => key + 1)}
                className="mt-3 rounded-lg bg-white px-4 py-2 text-xs font-bold text-red-600 shadow-sm transition hover:bg-red-100"
              >
                Try again
              </button>
            </div>
          ) : loadingFinancial ? (
            <FinancialSkeleton />
          ) : (
            <div className="space-y-6">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <StatTile
                  index={0}
                  icon={Banknote}
                  label="Confirmed contributions"
                  amount={financial.contributions}
                  note="Verified member payments"
                />
                <StatTile
                  index={1}
                  icon={NairaIcon}
                  label="Actual purchase costs"
                  amount={financial.purchaseCosts}
                  note={`${percentOf(
                    financial.purchaseCosts,
                    financial.contributions
                  )}% of contributions`}
                />
                <StatTile
                  index={2}
                  icon={Undo2}
                  label="Confirmed refunds"
                  amount={financial.refunds}
                  note={`${percentOf(
                    financial.refunds,
                    financial.contributions
                  )}% of contributions`}
                />
                <StatTile
                  index={3}
                  icon={Scale}
                  label="Net position"
                  amount={financial.net}
                  note="After costs and refunds"
                />
              </div>

              <div className="grid gap-6 lg:grid-cols-3">
                <MoneyMovementChart
                  data={financialData?.chartData}
                  financial={financial}
                  periodLabel={PERIOD_LABELS[financialPeriod]}
                />

                <div
                  className="fp-rise rounded-2xl border border-line bg-white p-5 sm:p-6"
                  style={{ "--d": "380ms" }}
                >
                  <h3 className="font-extrabold">Where it went</h3>
                  <p className="text-xs text-text-muted">
                    Share of confirmed contributions
                  </p>

                  <div className="relative mx-auto mt-4 h-48 w-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={donutData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={68}
                          outerRadius={88}
                          paddingAngle={2}
                          minAngle={4}
                          cornerRadius={4}
                          stroke="none"
                          isAnimationActive={!reducedMotion}
                          animationBegin={200}
                          animationDuration={1100}
                          animationEasing="ease-out"
                        >
                          {donutData.map((item) => (
                            <Cell key={item.name} fill={item.color} />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>

                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <p className="text-[11px] text-text-muted">Remaining</p>
                      <p className="text-xl font-extrabold text-primary-dark">
                        <AnimatedNumber
                          value={percentOf(
                            Math.max(financial.net, 0),
                            financial.breakdownTotal
                          )}
                          format={formatPercent}
                        />
                      </p>
                    </div>
                  </div>

                  <div className="mt-6 space-y-4">
                    {financial.breakdown.map((item) => {
                      const share = percentOf(
                        item.value,
                        financial.breakdownTotal
                      );

                      return (
                        <div key={item.name}>
                          <div className="flex items-center justify-between gap-3 text-xs">
                            <span className="flex items-center gap-2 font-semibold">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: item.color }}
                              />
                              {item.name}
                            </span>
                            <span className="text-text-muted">
                              {formatCompactNaira(item.value)} · {share}%
                            </span>
                          </div>

                          <GrowBar share={share} color={item.color} />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      <section className="rounded-2xl border border-white/50 bg-cream p-4 shadow-md sm:p-6">
        <div className="mb-5 flex gap-4">
          <span className="w-1.5 shrink-0 rounded-full bg-primary" />
          <div>
            <h2 className="text-xl font-extrabold">Quick actions</h2>
            <p className="text-sm text-text-muted">
              Jump to common tasks
            </p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {actions.map(({ label, text, path, icon: Icon }) => (
            <Link
              key={path}
              to={path}
              className="group flex items-center gap-4 rounded-2xl border border-line p-3 transition duration-200 hover:border-primary-dark hover:bg-primary-dark hover:text-white hover:shadow-lg hover:shadow-primary-dark/25 sm:gap-6 sm:px-6"
            >
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-blush text-primary transition-colors duration-200 group-hover:bg-white/20 group-hover:text-white sm:h-16 sm:w-16">
                <Icon size={27} />
              </span>

              <span className="min-w-0 flex-1">
                <span className="block font-bold">{label}</span>
                <span className="block text-sm text-text-muted transition-colors duration-200 group-hover:text-white/75">
                  {text}
                </span>
              </span>

              <ChevronRight
                size={22}
                className="shrink-0 transition group-hover:translate-x-1 group-hover:text-white"
              />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}