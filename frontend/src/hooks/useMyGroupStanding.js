import { useCallback, useEffect, useMemo, useState } from "react";
import memberService from "../services/memberService";

// A membership that has been withdrawn / removed no longer counts as "joined".
const LEFT_STATUSES = ["withdrawn", "cancelled", "rejected", "removed"];
const PAGE_LIMIT = 100;
const MAX_PAGES = 10;

const lower = (value) => String(value ?? "").toLowerCase();

export const isJoinedMembership = (membership) =>
  !LEFT_STATUSES.includes(lower(membership?.status));

// Which membership a contribution belongs to.
const contributionMembershipId = (contribution) =>
  contribution?.group_member_id ??
  contribution?.groupMember?.id ??
  contribution?.membership_id ??
  null;

// unpaid -> partial -> submitted (all paid, awaiting confirmation) -> paid
export function paymentState({ due, confirmed, pending }) {
  const submitted = confirmed + pending;
  if (submitted <= 0) return "unpaid";

  const covered = due > 0 ? submitted >= due : true;
  if (!covered) return "partial";

  const settled = due > 0 ? confirmed >= due : confirmed > 0;
  return settled ? "paid" : "submitted";
}

export function buildStanding({ due, confirmed, pending }) {
  const submitted = confirmed + pending;

  return {
    due,
    confirmed,
    pending,
    submitted,
    balance: Math.max(due - submitted, 0),
    state: paymentState({ due, confirmed, pending }),
  };
}

// Adds up the member's payments per membership (confirmed and pending only).
async function fetchPaymentSums() {
  const sums = new Map();

  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const response = await memberService.getMyContributions({
      page,
      limit: PAGE_LIMIT,
    });

    const list = response?.data?.contributions || [];

    list.forEach((item) => {
      if (lower(item.type) !== "payment") return;

      const status = lower(item.status);
      if (status !== "confirmed" && status !== "pending") return;

      const id = contributionMembershipId(item);
      if (id == null) return;

      const key = String(id);
      const entry = sums.get(key) || { confirmed: 0, pending: 0 };
      entry[status] += Number(item.amount || 0);
      sums.set(key, entry);
    });

    const totalPages = Number(response?.data?.pagination?.totalPages || 1);
    if (page >= totalPages) break;
  }

  return sums;
}

// Memberships plus how much has been paid in each group.
export default function useMyGroupStanding() {
  const [memberships, setMemberships] = useState([]);
  const [sums, setSums] = useState(null); // null = payments unavailable
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError("");

    const [membershipResult, paymentResult] = await Promise.allSettled([
      memberService.getMyMemberships(),
      fetchPaymentSums(),
    ]);

    if (membershipResult.status === "fulfilled") {
      const records = membershipResult.value?.data?.memberships;
      setMemberships(Array.isArray(records) ? records : []);
    } else {
      const err = membershipResult.reason;
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Unable to load your purchasing groups. Please try again."
      );
    }

    setSums(paymentResult.status === "fulfilled" ? paymentResult.value : null);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const { byMembershipId, byGroupId, byProductId } = useMemo(() => {
    const membershipMap = new Map();
    const groupMap = new Map();
    const productMap = new Map();

    memberships.forEach((membership) => {
      const due = Number(membership.amount_due || 0);
      const entry = sums?.get(String(membership.id));

      let confirmed = entry?.confirmed ?? 0;
      const pending = entry?.pending ?? 0;

      // If the API already reports an amount paid, use it when we have no
      // contribution records for this membership.
      if (!entry && membership.amount_paid != null) {
        const reported = Number(membership.amount_paid);
        if (Number.isFinite(reported)) confirmed = reported;
      }

      const standing = {
        membership,
        ...buildStanding({ due, confirmed, pending }),
      };

      membershipMap.set(String(membership.id), standing);

      if (!isJoinedMembership(membership)) return;

      const groupId = membership.group_id ?? membership.group?.id;
      if (groupId != null && !groupMap.has(String(groupId))) {
        groupMap.set(String(groupId), standing);
      }

      const productId =
        membership.group?.product?.id ?? membership.group?.product_id;

      if (productId != null) {
        const key = String(productId);
        const totals = productMap.get(key) || {
          due: 0,
          confirmed: 0,
          pending: 0,
          groups: 0,
        };

        totals.due += due;
        totals.confirmed += confirmed;
        totals.pending += pending;
        totals.groups += 1;
        productMap.set(key, totals);
      }
    });

    const productStanding = new Map();
    productMap.forEach((totals, key) => {
      productStanding.set(key, {
        groups: totals.groups,
        ...buildStanding(totals),
      });
    });

    return {
      byMembershipId: membershipMap,
      byGroupId: groupMap,
      byProductId: productStanding,
    };
  }, [memberships, sums]);

  return {
    memberships,
    byMembershipId,
    byGroupId,
    byProductId,
    loading,
    error,
    refresh: load,
  };
}