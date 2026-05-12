import type { IdentityStatus } from "./subject-identity-model.js";
import { mapScoreToIdentityStatus } from "./subject-identity-model.js";

export type ProofUnitTrustRow = {
  event_id: string;
  proof_id: string;
  angle: string;
  status: string;
  delta_code: string | null;
  anchor_batch_id: string | null;
  anchor_state: string;
  occurred_at: string;
  /** Canonical event type (from `canonical_events.event_type`). */
  event_type: string;
  event_version: number;
};

export type IdentityTrustEvent = {
  event_id: string;
  occurred_at: string;
  score_before: number;
  score_after: number;
  delta: number;
  summary: string;
  event_type: string;
  event_version: number;
  /** First high-signal violated angle for failed aggregates; null when conformant. */
  primary_failed_angle: string | null;
};

const BASELINE_CONTEXT_CODES = new Set([
  "BASELINE_MISSING",
  "NO_BASELINE_SOURCE",
  "INSUFFICIENT_CONTEXT",
  "BASELINE_UNSUPPORTED",
]);

function eventAggregateStatus(units: ProofUnitTrustRow[]): "conformant" | "failed" {
  const hasViolated = units.some((u) => u.status === "violated");
  const hasFlagged = units.some((u) => u.status === "flagged");
  const hasUnverifiable = units.some((u) => u.status === "unverifiable");
  if (hasViolated || hasFlagged || hasUnverifiable) return "failed";
  const allConformant = units.length > 0 && units.every((u) => u.status === "conformant");
  return allConformant ? "conformant" : "failed";
}

const PRIMARY_FAILED_ANGLE_PRIORITY = [
  "policy_integrity",
  "deterministic_integrity",
  "identity_access_integrity",
  "model_identity_integrity",
] as const;

function primaryFailedAngleFromUnits(units: ProofUnitTrustRow[]): string | null {
  const violated = units
    .filter((u) => u.status === "violated" || u.status === "flagged")
    .map((u) => u.angle);
  if (violated.length === 0) return null;
  for (const p of PRIMARY_FAILED_ANGLE_PRIORITY) {
    if (violated.includes(p)) return p;
  }
  return [...new Set(violated)].sort()[0] ?? null;
}

function isUnitAnchored(u: ProofUnitTrustRow, treatAsAnchored: ReadonlySet<string>): boolean {
  if (treatAsAnchored.has(u.proof_id)) return true;
  return (
    u.anchor_batch_id != null &&
    String(u.anchor_batch_id).length > 0 &&
    u.anchor_state === "confirmed"
  );
}

/**
 * Deterministic trust score from proof unit rows, grouped by event, ordered chronologically.
 */
export function computeIdentityTrustState(
  rows: ProofUnitTrustRow[],
  options?: { treatProofIdsAsAnchored?: ReadonlySet<string> },
): {
  score: number;
  status: IdentityStatus;
  proof_event_count: number;
  conformant_count: number;
  failure_count: number;
  anchored_proof_unit_count: number;
  events: IdentityTrustEvent[];
} {
  const treatAsAnchored = options?.treatProofIdsAsAnchored ?? new Set<string>();
  const byEvent = new Map<string, ProofUnitTrustRow[]>();
  for (const r of rows) {
    const list = byEvent.get(r.event_id) ?? [];
    list.push(r);
    byEvent.set(r.event_id, list);
  }
  const eventIds = [...byEvent.keys()].sort((a, b) => {
    const ua = byEvent.get(a)![0]!;
    const ub = byEvent.get(b)![0]!;
    const ta = ua.occurred_at.localeCompare(ub.occurred_at);
    if (ta !== 0) return ta;
    return a.localeCompare(b);
  });

  let score = 100;
  let conformantCount = 0;
  let failureCount = 0;
  const events: IdentityTrustEvent[] = [];

  let anchoredProofUnitCount = 0;
  for (const u of rows) {
    if (isUnitAnchored(u, treatAsAnchored)) anchoredProofUnitCount += 1;
  }

  for (const eventId of eventIds) {
    const units = byEvent.get(eventId)!;
    const head = units[0]!;
    const scoreBefore = score;
    const agg = eventAggregateStatus(units);
    const occurredAt = head.occurred_at;
    const eventType = head.event_type ?? "unknown";
    const eventVersion = Number.isFinite(head.event_version) ? head.event_version : 1;
    let delta = 0;

    if (agg === "conformant") {
      delta = 1;
      score = Math.min(100, score + delta);
      conformantCount += 1;
      events.push({
        event_id: eventId,
        occurred_at: occurredAt,
        score_before: scoreBefore,
        score_after: score,
        delta,
        summary: "conformant proof (+1, capped at 100)",
        event_type: eventType,
        event_version: eventVersion,
        primary_failed_angle: null,
      });
      continue;
    }

    failureCount += 1;
    delta -= 12;

    const angleFailed = (angle: string) =>
      units.some((u) => u.angle === angle && (u.status === "violated" || u.status === "flagged"));

    if (angleFailed("policy_integrity")) delta -= 15;
    if (angleFailed("identity_access_integrity")) delta -= 20;
    if (angleFailed("deterministic_integrity")) delta -= 18;

    const baselineMiss = units.some(
      (u) => u.delta_code != null && BASELINE_CONTEXT_CODES.has(String(u.delta_code)),
    );
    if (baselineMiss) delta -= 10;

    const failurePath = true;
    const fullyAnchoredForEvent = units.every((u) => isUnitAnchored(u, treatAsAnchored));
    if (failurePath && !fullyAnchoredForEvent) delta -= 5;

    score = Math.max(0, score + delta);
    events.push({
      event_id: eventId,
      occurred_at: occurredAt,
      score_before: scoreBefore,
      score_after: score,
      delta,
      summary: "nonconformant or insufficient proof (penalties applied)",
      event_type: eventType,
      event_version: eventVersion,
      primary_failed_angle: primaryFailedAngleFromUnits(units),
    });
  }

  const proofEventCount = eventIds.length;
  const status = mapScoreToIdentityStatus(score, proofEventCount);

  return {
    score,
    status,
    proof_event_count: proofEventCount,
    conformant_count: conformantCount,
    failure_count: failureCount,
    anchored_proof_unit_count: anchoredProofUnitCount,
    events,
  };
}
