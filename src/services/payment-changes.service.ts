import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type {
  ApiPaymentChange,
  ApiPaymentEditBody,
  ApiPaymentEditResult,
  PaymentChangeListParams,
} from "@/types/leads-api";

const BASE = "/payment-changes/";

/** Payment corrections: one person asks, someone else approves or rejects (requirement 20). */
export const paymentChangesService = {
  /** Ask for a correction. Send only the fields that change. */
  async edit(leadId: number, enrollmentId: number, paymentId: number, body: ApiPaymentEditBody) {
    const { data } = await api.post<ApiPaymentEditResult>(
      `/leads/${leadId}/enrollments/${enrollmentId}/payments/${paymentId}/request-change/`,
      body,
    );
    return data;
  },
  async list(params: PaymentChangeListParams = {}) {
    const { data } = await api.get<Paginated<ApiPaymentChange>>(BASE, { params });
    return data;
  },
  async approve(id: number) {
    const { data } = await api.post<ApiPaymentChange>(`${BASE}${id}/approve/`);
    return data;
  },
  async reject(id: number, reason: string) {
    const { data } = await api.post<ApiPaymentChange>(`${BASE}${id}/reject/`, { reason });
    return data;
  },
  async cancel(id: number) {
    const { data } = await api.post<ApiPaymentChange>(`${BASE}${id}/cancel/`);
    return data;
  },
};
