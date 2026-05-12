import type { SubjectIdentityDetail } from "../../../api/types";
import { userFacingSubjectType } from "../../../constants/subject-type-display";
import { useIdentityOverview } from "../../../hooks/useIdentityOverview";
import {
  buildLatestIdentityEventSentence,
  formatIdentityStatusLabel,
  formatIdentityTimelineLabel,
  formatIntegrityDeltaCell,
  formatLatestIdentityEventCell,
  formatLineageVersionChain,
  formatTimeHm,
  identityFailureReasonLine,
  integrityMovementSubline,
  type IdentityEventPayload,
} from "../../../util/identity-semantics";
import { Button } from "../ui/button";
import { LoadingState } from "../ui/loading-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";

function lastEvent(row: SubjectIdentityDetail): IdentityEventPayload | undefined {
  const evs = row.recent_identity_events;
  if (!evs?.length) return undefined;
  return evs[evs.length - 1] as IdentityEventPayload;
}

export function ProofsIdentity({
  sessionOk,
  onOpenProofsForSubject,
  onOpenFailuresForSubject,
}: {
  sessionOk: boolean;
  onOpenProofsForSubject: (subjectId: string) => void;
  onOpenFailuresForSubject: (subjectId: string, failureId: string) => void;
}) {
  const q = useIdentityOverview(sessionOk);

  if (q.isLoading) {
    return <LoadingState message="Loading identities…" />;
  }
  if (q.error) {
    return (
      <p className="text-sm text-destructive">
        {(q.error as Error).message || "Failed to load identity overview."}
      </p>
    );
  }

  const items = q.data?.items ?? [];

  const mergedTimeline = items
    .flatMap((row) =>
      (row.recent_identity_events ?? []).map((ev) => ({
        ...(ev as IdentityEventPayload),
        subject_id: row.subject_id,
        subject_type: row.subject_type,
      })),
    )
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
    .slice(0, 14);

  return (
    <div className="space-y-8 w-full min-w-0 max-w-full">
      <div className="space-y-3 rounded-xl border border-border bg-muted/10 px-4 py-4">
        <div>
          <h2 className="text-sm font-semibold text-foreground">AProof x SNS Identity</h2>
          <p className="text-xs font-medium text-primary mt-1">Behavioral Identity Layer</p>
          <p className="text-xs text-muted-foreground leading-relaxed mt-2 max-w-3xl">
            Identity is the <span className="font-medium text-foreground/90">current behavioral reputation state</span>
            : integrity score, status, latest identity event, lineage summary, latest proof, and anchor metadata—after
            Behavior, Proof History, and (when applicable) Failure Intelligence and Traceability have run.
          </p>
          <p className="text-[11px] text-muted-foreground/90 leading-relaxed mt-2 max-w-3xl border-t border-border/50 pt-2">
            Lens: <span className="font-medium text-foreground/85">how reputation changed</span> (aggregated current
            view)—not the raw behavior feed, not proof-engine internals, and not the full lineage table (use
            Traceability for continuity over time).
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed mt-2 max-w-3xl">
            Identity evolves through deterministic proofs, integrity analysis, and anchored behavioral history.
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed mt-3 max-w-3xl border-t border-border/60 pt-3">
            AProof evaluates how autonomous systems behave over time, transforming deterministic proofs into evolving
            onchain reputation.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-border/80 bg-card/30 px-4 py-3 space-y-2">
        <h3 className="text-xs font-medium text-foreground">Why Behavioral Identity Matters</h3>
        <p className="text-xs text-muted-foreground leading-relaxed max-w-3xl">
          Wallet ownership alone does not establish trust. AProof creates deterministic behavioral reputation for AI
          agents, services, systems, and endpoints by evaluating real activity over time and anchoring identity history
          to Solana.
        </p>
      </div>

      <Table
        containerClassName="w-full min-w-0 max-w-full overflow-x-hidden border border-border rounded-lg"
        className="table-fixed text-xs [&_th]:h-auto [&_th]:py-2 [&_th]:align-top [&_td]:py-2"
      >
        <colgroup>
          <col style={{ width: "16%" }} />
          <col style={{ width: "10%" }} />
          <col style={{ width: "9%" }} />
          <col style={{ width: "7%" }} />
          <col style={{ width: "5%" }} />
          <col style={{ width: "8%" }} />
          <col style={{ width: "22%" }} />
          <col style={{ width: "5%" }} />
          <col style={{ width: "5%" }} />
          <col style={{ width: "5%" }} />
          <col style={{ width: "8%" }} />
          <col style={{ width: "10%" }} />
        </colgroup>
        <TableHeader>
          <TableRow>
            <TableHead className="whitespace-normal break-words px-1.5">Subject</TableHead>
            <TableHead className="whitespace-normal break-words px-1.5">.sol</TableHead>
            <TableHead className="whitespace-normal break-words px-1.5">Wallet</TableHead>
            <TableHead className="whitespace-normal break-words px-1.5 text-right">Integrity score</TableHead>
            <TableHead className="whitespace-normal break-words px-1.5 text-right">Integrity Δ</TableHead>
            <TableHead className="whitespace-normal break-words px-1.5">Identity status</TableHead>
            <TableHead className="whitespace-normal break-words px-1.5">Latest identity event</TableHead>
            <TableHead className="whitespace-normal break-words px-1.5 text-right">Proof events</TableHead>
            <TableHead className="whitespace-normal break-words px-1.5 text-right">Failure count</TableHead>
            <TableHead className="whitespace-normal break-words px-1.5 text-right">Anchored</TableHead>
            <TableHead className="whitespace-normal break-words px-1.5">Last anchor</TableHead>
            <TableHead className="whitespace-normal break-words px-1.5">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((row) => (
            <IdentityRow
              key={row.subject_id}
              row={row}
              onOpenProofs={() => onOpenProofsForSubject(row.subject_id)}
              onOpenFailure={() => {
                const id = row.identity_failure_intel?.failure_id;
                if (id) onOpenFailuresForSubject(row.subject_id, id);
              }}
            />
          ))}
        </TableBody>
      </Table>

      <div className="space-y-2">
        <h3 className="text-xs font-medium text-foreground">Identity history (recent)</h3>
        <p className="text-[11px] text-muted-foreground">
          Deterministic proof outcomes that moved integrity scores — newest first.
        </p>
        <ul className="rounded-lg border border-border divide-y divide-border text-xs">
          {mergedTimeline.length === 0 ? (
            <li className="px-3 py-2 text-muted-foreground">No proof-driven identity events yet.</li>
          ) : (
            mergedTimeline.map((ev) => (
              <li key={`${ev.subject_id}-${ev.event_id}-${ev.occurred_at}`} className="px-3 py-2 flex flex-wrap gap-x-3 gap-y-1">
                <span className="text-muted-foreground tabular-nums shrink-0">{formatTimeHm(ev.occurred_at)}</span>
                <span className="font-medium text-foreground shrink-0">{userFacingSubjectType(ev.subject_type)}</span>
                <span className="text-foreground/90">{formatIdentityTimelineLabel(ev)}</span>
                <span className="text-muted-foreground ml-auto tabular-nums">Integrity {ev.score_after}</span>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}

function IdentityRow({
  row,
  onOpenProofs,
  onOpenFailure,
}: {
  row: SubjectIdentityDetail;
  onOpenProofs: () => void;
  onOpenFailure: () => void;
}) {
  const wallet =
    row.wallet_address.length > 14
      ? `${row.wallet_address.slice(0, 6)}…${row.wallet_address.slice(-4)}`
      : row.wallet_address;
  const sig =
    row.last_anchor_signature && row.last_anchor_signature.length > 18
      ? `${row.last_anchor_signature.slice(0, 8)}…${row.last_anchor_signature.slice(-6)}`
      : row.last_anchor_signature;

  const last = lastEvent(row);
  const lineageChain = formatLineageVersionChain(row.lineage_version_min, row.lineage_version_max);
  const intel = row.identity_failure_intel;
  const deltaLine = integrityMovementSubline(last);

  return (
    <TableRow>
      <TableCell className="min-w-0 align-top whitespace-normal break-words px-1.5">
        <div className="flex min-w-0 w-full flex-col gap-1">
          <span className="font-medium">{userFacingSubjectType(row.subject_type)}</span>
          <span className="text-[10px] text-muted-foreground font-mono break-all">{row.subject_id}</span>
          {lineageChain ? (
            <div className="text-[10px] text-muted-foreground">
              <span className="font-medium text-foreground/80">Lineage versions: </span>
              <span className="font-mono">{lineageChain}</span>
            </div>
          ) : (
            <div className="text-[10px] text-muted-foreground">Lineage: awaiting versioned events</div>
          )}
          {intel ? (
            <div className="mt-1 rounded border border-border/70 bg-muted/20 p-2 space-y-1">
              <div className="text-[10px] font-medium text-foreground">Identity failure intelligence</div>
              <div className="text-[10px] text-muted-foreground leading-snug">
                {identityFailureReasonLine(intel.angle, intel.reason_code)}
              </div>
              <div className="text-[10px] text-muted-foreground tabular-nums">{formatTimeHm(intel.created_at)}</div>
              <Button type="button" variant="ghost" size="sm" className="h-7 text-[10px] px-2" onClick={onOpenFailure}>
                View failure intelligence
              </Button>
            </div>
          ) : null}
        </div>
      </TableCell>
      <TableCell className="min-w-0 align-top whitespace-normal break-words px-1.5 text-xs">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-mono break-all">{row.sns_domain ?? "—"}</span>
          <span className="text-[10px] text-muted-foreground capitalize">{row.sns_resolution_status}</span>
        </div>
      </TableCell>
      <TableCell className="min-w-0 align-top whitespace-normal break-all px-1.5 font-mono text-[11px]">
        {wallet}
      </TableCell>
      <TableCell className="min-w-0 align-top whitespace-normal break-words px-1.5 text-right">
        <div className="tabular-nums font-semibold text-foreground">{row.identity_trust_score}</div>
        {deltaLine ? (
          <div
            className={`text-[10px] mt-0.5 break-words ${(last?.delta ?? 0) < 0 ? "text-destructive" : "text-emerald-600 dark:text-emerald-500"}`}
          >
            {deltaLine}
          </div>
        ) : null}
      </TableCell>
      <TableCell className="min-w-0 align-top whitespace-nowrap px-1.5 text-right tabular-nums text-xs">
        {formatIntegrityDeltaCell(last?.delta ?? 0)}
      </TableCell>
      <TableCell className="min-w-0 align-top whitespace-normal break-words px-1.5 text-xs font-medium">
        {formatIdentityStatusLabel(row.identity_status)}
      </TableCell>
      <TableCell className="min-w-0 align-top whitespace-normal break-words px-1.5 text-[11px] leading-snug text-muted-foreground">
        <div>{formatLatestIdentityEventCell(last)}</div>
        {last ? (
          <div className="mt-1 text-[10px] text-foreground/80">{buildLatestIdentityEventSentence(last)}</div>
        ) : null}
      </TableCell>
      <TableCell className="min-w-0 align-top whitespace-nowrap px-1.5 text-right tabular-nums text-xs">
        {row.proof_count}
      </TableCell>
      <TableCell className="min-w-0 align-top whitespace-nowrap px-1.5 text-right tabular-nums text-xs">
        {row.failure_count}
      </TableCell>
      <TableCell className="min-w-0 align-top whitespace-nowrap px-1.5 text-right tabular-nums text-xs">
        {row.anchored_count}
      </TableCell>
      <TableCell className="min-w-0 align-top whitespace-normal break-all px-1.5 text-[11px]">
        {row.last_anchor_explorer_url && sig ? (
          <a
            href={row.last_anchor_explorer_url}
            target="_blank"
            rel="noreferrer"
            className="text-primary hover:underline font-mono"
          >
            {sig}
          </a>
        ) : sig ? (
          <span className="font-mono text-muted-foreground">{sig}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell className="min-w-0 align-top whitespace-normal px-1.5">
        <Button type="button" variant="outline" size="sm" className="h-7 max-w-full px-2 text-[10px] leading-tight" onClick={onOpenProofs}>
          Proof History
        </Button>
      </TableCell>
    </TableRow>
  );
}
