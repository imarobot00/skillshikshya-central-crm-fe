import { FilePenLine } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ListPager } from "@/components/list-pager";
import { NoAccess } from "@/components/no-access";
import { ReasonDialog } from "@/components/reason-dialog";
import { EmptyState } from "@/components/states/empty-state";
import { ErrorState } from "@/components/states/error-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/context/auth";
import { APPROVE_CORRECTIONS, useDecidePaymentChange, usePaymentChanges } from "@/hooks/use-payment-changes";
import { formatDateTime, timeAgo } from "@/lib/leads-format";
import type { ApiPaymentChange, ApiPaymentChangeStatus } from "@/types/leads-api";

const TABS: { value: ApiPaymentChangeStatus; label: string; empty: string }[] = [
  { value: "pending", label: "Waiting", empty: "Nothing is waiting for a decision." },
  { value: "approved", label: "Approved", empty: "No corrections were approved yet." },
  { value: "rejected", label: "Rejected", empty: "No corrections were rejected." },
  { value: "outdated", label: "Outdated", empty: "No corrections went out of date." },
];

/** The inbox of payment corrections: approve or reject what others asked for. */
export default function PaymentCorrectionsPage() {
  const { hasPerm } = useAuth();
  return hasPerm(APPROVE_CORRECTIONS) ? <Inbox /> : <NoAccess />;
}

function Inbox() {
  const [status, setStatus] = useState<ApiPaymentChangeStatus>("pending");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const q = usePaymentChanges({ status, page, page_size: pageSize });
  const decide = useDecidePaymentChange();
  const [rejecting, setRejecting] = useState<ApiPaymentChange | null>(null);
  const rows = q.data?.results ?? [];
  const tab = TABS.find((t) => t.value === status) ?? TABS[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Payment corrections</h1>
        <p className="font-general-sans text-muted-foreground mt-1 leading-5">
          Corrections others asked for. An approved one changes the payment at once.
        </p>
      </div>

      <Tabs
        value={status}
        onValueChange={(v) => {
          setStatus(v as ApiPaymentChangeStatus);
          setPage(1);
        }}
      >
        <TabsList>
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {q.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-lg" />
          ))}
        </div>
      ) : q.isError ? (
        <ErrorState title="Couldn't load the corrections." onRetry={() => void q.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState title={tab.empty} icon={<FilePenLine />} />
      ) : (
        <div className="bg-card overflow-hidden rounded-lg border">
          <ul className="divide-border divide-y">
            {rows.map((c) => (
              <li key={c.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                <Correction change={c} />
                {c.status === "pending" &&
                  (c.can_decide ? (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => setRejecting(c)}>
                        Reject
                      </Button>
                      <Button
                        size="sm"
                        variant="brand"
                        loading={
                          decide.isPending && decide.variables?.id === c.id && decide.variables.action === "approve"
                        }
                        disabled={decide.isPending}
                        onClick={() => decide.mutate({ id: c.id, action: "approve" })}
                      >
                        Approve
                      </Button>
                    </div>
                  ) : (
                    <p className="text-muted-foreground shrink-0 text-xs sm:max-w-40 sm:text-right">
                      You asked for this one. Someone else decides it.
                    </p>
                  ))}
              </li>
            ))}
          </ul>
          <ListPager
            page={page}
            pageSize={pageSize}
            count={q.data?.count ?? 0}
            noun="corrections"
            onPage={setPage}
            onPageSize={(n) => {
              setPageSize(n);
              setPage(1);
            }}
          />
        </div>
      )}

      <ReasonDialog
        open={rejecting != null}
        onClose={() => setRejecting(null)}
        title="Reject correction"
        description={rejecting ? `${rejecting.lead_name}: ${rejecting.summary.join("; ")}` : undefined}
        confirmLabel="Reject"
        destructive
        pending={decide.isPending}
        onConfirm={(reason) =>
          rejecting &&
          decide.mutate({ id: rejecting.id, action: "reject", reason }, { onSuccess: () => setRejecting(null) })
        }
      />
    </div>
  );
}

/** Who, what changes (before → after), why, and what came of it. */
function Correction({ change: c }: { change: ApiPaymentChange }) {
  const ago = timeAgo(c.created_at);
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-sm">
        <Link to={`/leads/${c.lead}?enrollment=${c.enrollment}`} className="font-semibold hover:underline">
          {c.lead_name}
        </Link>
        <span className="text-muted-foreground"> · {c.course_name || "—"}</span>
      </p>
      {c.summary.map((line) => (
        <p key={line} className="text-sm font-medium break-words">
          {line}
        </p>
      ))}
      <p className="text-muted-foreground text-sm break-words">“{c.reason}”</p>
      <p className="text-muted-foreground text-xs">
        Asked by {c.requested_by_name || "—"} ·{" "}
        <span title={formatDateTime(c.created_at)}>{ago === "just now" ? ago : `${ago} ago`}</span>
      </p>
      {(c.status === "approved" || c.status === "rejected") && (
        <p className={c.status === "rejected" ? "text-destructive text-xs" : "text-muted-foreground text-xs"}>
          {c.status_display} by {c.decided_by_name || "—"}
          {c.decided_at ? `, ${formatDateTime(c.decided_at)}` : ""}
          {c.reject_reason ? `: “${c.reject_reason}”` : ""}
        </p>
      )}
      {c.status === "outdated" && (
        <p className="text-muted-foreground text-xs">
          The payment changed, was voided or was deleted before a decision, so this can&apos;t be applied.
        </p>
      )}
    </div>
  );
}
