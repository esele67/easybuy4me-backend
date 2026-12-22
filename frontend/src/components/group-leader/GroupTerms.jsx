import { useState } from "react";

import groupLeaderService from "../../services/groupLeaderService";
import { useToast } from "../../context/ToastContext";
import Skeleton from "../ui/Skeleton";
import { Card, ErrorBanner, SectionHeader } from "../member/ui";
import { primaryButtonClass } from "../member/controls";
import { formatDate, money, titleCase } from "../../utils/memberFormat";
import useLoad from "./useLoad";

const rowsFor = (t) =>
  [
    ["Group price per unit", money(t.bulk_price)],
    ["Units per member", `Up to ${t.max_units_per_member}`],
    ["How to pay", titleCase(t.contribution_mode)],
    t.installment_amount && ["Instalment", `${money(t.installment_amount)} ${t.installment_frequency || ""}`],
    t.schedule_start_date && ["Instalments start", formatDate(t.schedule_start_date)],
    ["Payment deadline", t.payment_deadline ? formatDate(t.payment_deadline) : "None"],
    ["Withdrawal", t.withdrawals_allowed ? "Allowed, with admin approval" : "Not allowed"],
    t.withdrawal_cutoff_date && ["Withdrawal cutoff", formatDate(t.withdrawal_cutoff_date)],
    ["Replacement period", `${t.replacement_period_days} day(s)`],
    [
      "Withdrawal penalty",
      Number(t.penalty_amount) > 0 ? `${money(t.penalty_amount)} once the whole group has paid` : "None",
    ],
  ].filter(Boolean);

// The terms themselves, also shown to people thinking of joining.
export function TermsList({ terms }) {
  return (
    <>
      <dl className="divide-y divide-line">
        {rowsFor(terms).map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 px-4 py-3">
            <dt className="text-sm text-text-muted">{label}</dt>
            <dd className="text-right text-sm font-bold text-text">{value}</dd>
          </div>
        ))}
      </dl>
      {terms.terms_text && (
        <p className="whitespace-pre-line border-t border-line p-4 text-sm leading-6 text-text">
          {terms.terms_text}
        </p>
      )}
    </>
  );
}

export default function GroupTerms({ groupId }) {
  const { showToast } = useToast();
  const { data, error, loading, reload } = useLoad(() => groupLeaderService.getTerms(groupId), groupId);
  const [busy, setBusy] = useState(false);

  const accept = async () => {
    setBusy(true);
    try {
      await groupLeaderService.acceptTerms(groupId, data.version);
      showToast("Terms accepted.", "success");
    } catch (err) {
      showToast(err.response?.data?.message || "Unable to accept the terms.", "error");
    } finally {
      await reload();
      setBusy(false);
    }
  };

  if (loading) return <Skeleton className="h-48 w-full rounded-2xl" />;

  return (
    <section>
      <SectionHeader title="Group terms" subtitle={data ? `Version ${data.version}` : undefined} />
      <ErrorBanner message={error} onRetry={reload} />
      {data && (
        <Card className="overflow-hidden">
          {data.needs_acceptance && (
            <div className="space-y-3 bg-amber-50 p-4">
              <p className="text-sm font-semibold text-amber-800">
                Please read the current terms and accept them.
              </p>
              <button type="button" disabled={busy} onClick={accept} className={`w-full ${primaryButtonClass}`}>
                {busy ? "Saving..." : "I accept these terms"}
              </button>
            </div>
          )}
          <TermsList terms={data.terms} />
        </Card>
      )}
    </section>
  );
}
