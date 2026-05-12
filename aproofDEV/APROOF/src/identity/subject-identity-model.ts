import { createHash } from "node:crypto";
import { Keypair } from "@solana/web3.js";
import type { RailType } from "../protocol/angle-applicability.js";

export type IdentityType =
  | "model_identity"
  | "agent_identity"
  | "service_identity"
  | "endpoint_identity"
  | "system_identity";

export type IdentityStatus = "trusted" | "watchlist" | "failed" | "unverified";

export type SnsResolutionSource = "sns-sdk" | "demo-static" | "unresolved";

/** Persisted / merged JSON on `subjects.identity_metadata`. */
export type SubjectIdentityMetadata = {
  identity_enabled?: boolean;
  wallet_address?: string;
  sns_domain?: string | null;
  identity_display_name?: string;
  sns_resolution_source?: SnsResolutionSource;
  /** When true, UI labels the binding as demo / resolver pending. */
  sns_demo_bound?: boolean;
};

const IDENTITY_TYPE_BY_RAIL: Record<RailType, IdentityType> = {
  model: "model_identity",
  agent: "agent_identity",
  service: "service_identity",
  endpoint: "endpoint_identity",
  system: "system_identity",
};

const DEFAULT_SNS_BY_RAIL: Record<RailType, string> = {
  model: "aproof-model.sol",
  agent: "qvac-agent.sol",
  service: "aproof-service.sol",
  endpoint: "aproof-endpoint.sol",
  system: "aproof-system.sol",
};

const DEFAULT_DISPLAY_BY_RAIL: Record<RailType, string> = {
  model: "AProof Model Identity",
  agent: "AProof Agent Identity",
  service: "AProof Service Identity",
  endpoint: "AProof Endpoint Identity",
  system: "AProof System Identity",
};

export function identityTypeForRail(rail: RailType): IdentityType {
  return IDENTITY_TYPE_BY_RAIL[rail];
}

export function identityLineageIdForSubject(subjectId: string): string {
  return `aproof:id-lineage:${subjectId}`;
}

export function deterministicDemoWalletAddress(subjectId: string): string {
  const seed = createHash("sha256")
    .update(`aproof-identity-wallet:${subjectId}`)
    .digest()
    .subarray(0, 32);
  return Keypair.fromSeed(seed).publicKey.toBase58();
}

export function isIdentityTrackEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = env.APROOF_IDENTITY_TRACK_ENABLED?.trim().toLowerCase();
  if (raw === "false" || raw === "0" || raw === "off") return false;
  return true;
}

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

export function parseSubjectIdentityMetadata(raw: unknown): SubjectIdentityMetadata {
  return asRecord(raw) as SubjectIdentityMetadata;
}

export function mergeIdentityMetadata(
  rail: RailType,
  subjectId: string,
  stored: unknown,
): SubjectIdentityMetadata & {
  identity_type: IdentityType;
  identity_lineage_id: string;
} {
  const parsed = parseSubjectIdentityMetadata(stored);
  const enabled = isIdentityTrackEnabled() ? parsed.identity_enabled !== false : false;
  const wallet =
    typeof parsed.wallet_address === "string" && parsed.wallet_address.length > 0
      ? parsed.wallet_address
      : deterministicDemoWalletAddress(subjectId);
  const sns =
    parsed.sns_domain !== undefined && parsed.sns_domain !== null && String(parsed.sns_domain).length > 0
      ? String(parsed.sns_domain)
      : DEFAULT_SNS_BY_RAIL[rail];
  const display =
    typeof parsed.identity_display_name === "string" && parsed.identity_display_name.length > 0
      ? parsed.identity_display_name
      : DEFAULT_DISPLAY_BY_RAIL[rail];
  const source: SnsResolutionSource =
    parsed.sns_resolution_source === "sns-sdk" ||
    parsed.sns_resolution_source === "demo-static" ||
    parsed.sns_resolution_source === "unresolved"
      ? parsed.sns_resolution_source
      : "demo-static";
  const demoBound = parsed.sns_demo_bound !== false;

  return {
    identity_enabled: enabled,
    wallet_address: wallet,
    sns_domain: sns,
    identity_display_name: display,
    sns_resolution_source: source,
    sns_demo_bound: demoBound,
    identity_type: identityTypeForRail(rail),
    identity_lineage_id: identityLineageIdForSubject(subjectId),
  };
}

/** Values inserted with new subjects (defaults; overridden by merge on read if empty). */
export function initialIdentityMetadataForCreate(rail: RailType, subjectId: string): SubjectIdentityMetadata {
  const m = mergeIdentityMetadata(rail, subjectId, {});
  return {
    identity_enabled: m.identity_enabled,
    wallet_address: m.wallet_address,
    sns_domain: m.sns_domain ?? null,
    identity_display_name: m.identity_display_name,
    sns_resolution_source: m.sns_resolution_source,
    sns_demo_bound: m.sns_demo_bound,
  };
}

export function mapScoreToIdentityStatus(score: number, proofEventCount: number): IdentityStatus {
  if (proofEventCount === 0) return "unverified";
  if (score >= 85) return "trusted";
  if (score >= 60) return "watchlist";
  return "failed";
}
