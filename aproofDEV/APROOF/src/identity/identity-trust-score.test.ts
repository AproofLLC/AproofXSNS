import { describe, expect, it } from "vitest";
import { computeIdentityTrustState, type ProofUnitTrustRow } from "./identity-trust-score.js";

const PRODUCT_ANGLES = [
  "deterministic_integrity",
  "model_identity_integrity",
  "retrieval_integrity",
  "policy_integrity",
  "operational_integrity",
  "identity_access_integrity",
  "cross_system_integrity",
] as const;

function row(p: Partial<ProofUnitTrustRow> & Pick<ProofUnitTrustRow, "event_id" | "proof_id" | "angle">): ProofUnitTrustRow {
  return {
    event_id: p.event_id,
    proof_id: p.proof_id,
    angle: p.angle,
    status: p.status ?? "conformant",
    delta_code: p.delta_code ?? null,
    anchor_batch_id: p.anchor_batch_id ?? "b1",
    anchor_state: p.anchor_state ?? "confirmed",
    occurred_at: p.occurred_at ?? "2026-01-01T00:00:00.000Z",
    event_type: p.event_type ?? "product_event",
    event_version: p.event_version ?? 1,
  };
}

describe("computeIdentityTrustState", () => {
  it("returns unverified when no proof events", () => {
    const s = computeIdentityTrustState([]);
    expect(s.score).toBe(100);
    expect(s.status).toBe("unverified");
    expect(s.proof_event_count).toBe(0);
  });

  it("is deterministic for the same rows", () => {
    const rows: ProofUnitTrustRow[] = [
      row({ event_id: "e1", proof_id: "p1", angle: "policy_integrity", occurred_at: "2026-01-01T00:00:00.000Z" }),
      row({ event_id: "e1", proof_id: "p2", angle: "operational_integrity", occurred_at: "2026-01-01T00:00:00.000Z" }),
    ];
    const a = computeIdentityTrustState(rows);
    const b = computeIdentityTrustState(rows);
    expect(a).toEqual(b);
  });

  it("clean conformant proof does not reduce trust (starts at 100, +1 capped)", () => {
    const rows: ProofUnitTrustRow[] = PRODUCT_ANGLES.map((angle, i) =>
      row({
        event_id: "e1",
        proof_id: `p${i}`,
        angle,
        status: "conformant",
        occurred_at: "2026-01-01T00:00:00.000Z",
      }),
    );
    const s = computeIdentityTrustState(rows);
    expect(s.score).toBe(100);
    expect(s.conformant_count).toBe(1);
    expect(s.failure_count).toBe(0);
  });

  it("failed proof reduces trust", () => {
    const rows: ProofUnitTrustRow[] = PRODUCT_ANGLES.map((angle, i) =>
      row({
        event_id: "e1",
        proof_id: `p${i}`,
        angle,
        status: angle === "policy_integrity" ? "violated" : "conformant",
        occurred_at: "2026-01-01T00:00:00.000Z",
        anchor_batch_id: "b1",
        anchor_state: "confirmed",
      }),
    );
    const s = computeIdentityTrustState(rows);
    expect(s.score).toBeLessThan(100);
    expect(s.failure_count).toBe(1);
    const ev = s.events[0];
    expect(ev?.primary_failed_angle).toBe("policy_integrity");
    expect(ev?.delta).toBeLessThan(0);
    expect(ev?.score_before).toBe(100);
  });
});
