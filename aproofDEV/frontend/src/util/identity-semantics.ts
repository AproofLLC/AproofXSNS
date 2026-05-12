import { ANGLE_LABELS } from "../constants/angle-display";
import { explainFailureReasonCode } from "./proof-explanations";

export type IdentityEventPayload = {
  event_id: string;
  occurred_at: string;
  score_before: number;
  score_after: number;
  delta: number;
  summary: string;
  event_type: string;
  event_version: number;
  primary_failed_angle: string | null;
};

export function formatIdentityStatusLabel(status: string): string {
  const s = status.trim().toLowerCase();
  if (s === "trusted") return "Trusted";
  if (s === "watchlist") return "Watchlist";
  if (s === "failed") return "Failed";
  if (s === "unverified") return "Unverified";
  return status;
}

function humanizeAngle(angle: string | null | undefined): string {
  if (!angle) return "integrity";
  const t = ANGLE_LABELS[angle]?.title;
  if (t) return t.toLowerCase();
  return angle.replace(/_/g, " ");
}

/** Short table cell: latest integrity movement copy. */
export function formatLatestIdentityEventCell(ev: IdentityEventPayload | undefined): string {
  if (!ev) return "—";
  if (ev.delta > 0) {
    return ev.event_version > 1
      ? "Conformant proof; version lineage advanced"
      : "Conformant proof preserved trusted status";
  }
  if (ev.delta < 0 && ev.primary_failed_angle) {
    return `${humanizeAngle(ev.primary_failed_angle)} violation detected`;
  }
  if (ev.delta < 0) return "Integrity failure detected";
  return "No integrity score change";
}

/** Compact integrity delta for tables (+1, -28, 0). */
export function formatIntegrityDeltaCell(delta: number): string {
  if (delta === 0) return "0";
  return delta > 0 ? `+${delta}` : String(delta);
}

/** One-line narrative for “Latest Identity Event” panels. */
export function buildLatestIdentityEventSentence(ev: IdentityEventPayload | undefined): string {
  if (!ev) {
    return "No behavioral proofs yet — integrity score is initial until the first evaluated event.";
  }
  const before = ev.score_before;
  const after = ev.score_after;
  if (ev.delta > 0) {
    if (ev.event_version > 1) {
      return `Version update advanced identity lineage; conformant proof preserved integrity (${before} → ${after}).`;
    }
    return `Conformant proof preserved trusted identity status (${before} → ${after}).`;
  }
  if (ev.delta < 0) {
    const angle = ev.primary_failed_angle;
    const label = angle ? `${humanizeAngle(angle)} violation` : "Integrity failure";
    return `${label} reduced integrity score from ${before} → ${after}.`;
  }
  return `Evaluated event recorded; integrity unchanged at ${after}.`;
}

/** Timeline row label from real proof outcome. */
export function formatIdentityTimelineLabel(ev: IdentityEventPayload): string {
  if (ev.delta > 0) {
    return ev.event_version > 1 ? "Clean proof → lineage advanced" : "Clean proof → integrity up";
  }
  if (ev.delta < 0) {
    return ev.primary_failed_angle
      ? `${humanizeAngle(ev.primary_failed_angle)} failure`
      : "Integrity failure";
  }
  return "Evaluated → no delta";
}

export function formatTimeHm(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false });
  } catch {
    return iso;
  }
}

export function formatLineageVersionChain(min: number | null, max: number | null): string | null {
  if (min == null || max == null) return null;
  if (min === max) return `v${min}`;
  if (max <= 1) return `v${max}`;
  return Array.from({ length: max - min + 1 }, (_, i) => `v${min + i}`).join(" → ");
}

export function identityFailureReasonLine(angle: string, reasonCode: string): string {
  const explained = explainFailureReasonCode(reasonCode);
  const a = humanizeAngle(angle);
  return `${a} — ${explained.label}`;
}

/** Subline under integrity score (arrow + delta + cause). */
export function integrityMovementSubline(ev: IdentityEventPayload | undefined): string | null {
  if (!ev || ev.delta === 0) return null;
  const mag = ev.delta > 0 ? `+${ev.delta}` : String(ev.delta);
  const tail = ev.delta > 0 ? "after conformant proof" : "after integrity failure";
  return `${ev.delta > 0 ? "↑" : "↓"} ${mag} ${tail}`;
}
