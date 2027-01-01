import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/context/auth";
import { apiErrorMessage } from "@/lib/api";
import { paymentChangesService } from "@/services/payment-changes.service";
import type { ApiPaymentEditBody, ApiPaymentPendingChange, PaymentChangeListParams } from "@/types/leads-api";

export const APPROVE_CORRECTIONS = "lead.approve_paymentchange";

/** Who may ask for a payment correction, and who may approve or reject what others asked for. */
export function usePaymentEditRights() {
  const { hasPerm } = useAuth();
  const ask = hasPerm("lead.change_payment") || hasPerm("lead.add_paymentchange");
  const approve = hasPerm(APPROVE_CORRECTIONS);
  return { ask, approve, any: ask || approve };
}

/** Pending and successful payments can be corrected, one request at a time. */
export function canEditPayment(p: { status: string; pending_change?: ApiPaymentPendingChange | null }) {
  return (p.status === "pending" || p.status === "successful") && !p.pending_change;
}

/** An applied correction changes the balance, the receipt and the history: refresh them all. */
function refreshMoney(qc: QueryClient) {
  for (const key of ["lead", "enrollments", "payments", "invoices", "payment-changes", "notifications"]) {
    void qc.invalidateQueries({ queryKey: [key] });
  }
}

/** Payment corrections: the inbox, mine, or one payment's. */
export function usePaymentChanges(params: PaymentChangeListParams, enabled = true) {
  return useQuery({
    queryKey: ["payment-changes", params],
    queryFn: () => paymentChangesService.list(params),
    enabled,
    placeholderData: keepPreviousData,
  });
}

/** How many corrections wait for a decision, for the menu. Asked only with the approve right. */
export function useWaitingCorrections() {
  const { hasPerm } = useAuth();
  const q = useQuery({
    queryKey: ["payment-changes", "waiting-count"],
    queryFn: () => paymentChangesService.list({ status: "pending", page_size: 1 }),
    enabled: hasPerm(APPROVE_CORRECTIONS),
    staleTime: 30_000,
    refetchInterval: 5 * 60_000,
  });
  return q.data?.count ?? 0;
}

/** Ask for a correction. Errors are left to the dialog. */
export function useEditPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { leadId: number; enrollmentId: number; paymentId: number; body: ApiPaymentEditBody }) =>
      paymentChangesService.edit(v.leadId, v.enrollmentId, v.paymentId, v.body),
    onSuccess: (data) => {
      toast.success("Sent for approval", { description: data.change.summary.join("; ") });
      refreshMoney(qc);
    },
  });
}

/** Approve, reject (with a reason) or withdraw a waiting correction. */
export function useDecidePaymentChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: number; action: "approve" | "reject" | "cancel"; reason?: string }) =>
      v.action === "approve"
        ? paymentChangesService.approve(v.id)
        : v.action === "reject"
          ? paymentChangesService.reject(v.id, v.reason ?? "")
          : paymentChangesService.cancel(v.id),
    onSuccess: (_d, v) =>
      toast.success(
        v.action === "approve"
          ? "Correction approved"
          : v.action === "reject"
            ? "Correction rejected"
            : "Request withdrawn",
      ),
    onError: (e) => toast.error(apiErrorMessage(e, "Could not update the correction")),
    // Also after a refusal: an outdated request has left the waiting list.
    onSettled: () => refreshMoney(qc),
  });
}
