import { createHash } from "node:crypto";
import { Keypair } from "@solana/web3.js";
import { and, asc, desc, eq, max, min } from "drizzle-orm";
import type { Db } from "../db/client.js";
import {
  anchorBatchItems,
  anchorBatches,
  canonicalEvents,
  failureLocatorRecords,
  proofUnits,
  subjects,
} from "../db/schema/index.js";
import {
  mergeIdentityMetadata,
  parseSubjectIdentityMetadata,
  type SubjectIdentityMetadata,
} from "../identity/subject-identity-model.js";
import type { ProofUnitTrustRow } from "../identity/identity-trust-score.js";
import { computeIdentityTrustState } from "../identity/identity-trust-score.js";
import { subjectTypeFromRail } from "../http/subject-contract.js";

export type SolDomainResolution = {
  domain: string;
  ownerAddress: string | null;
  resolved: boolean;
  source: "sns-sdk" | "demo-static" | "unresolved";
};

function demoOwnerForDomain(domain: string): string {
  const seed = createHash("sha256").update(`aproof-sns-demo:${domain.toLowerCase()}`).digest().subarray(0, 32);
  return Keypair.fromSeed(seed).publicKey.toBase58();
}

/**
 * SNS / .sol resolution adapter. Does not assert mainnet ownership unless SNS_SDK supplies it.
 */
export async function resolveSolDomain(
  domain: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<SolDomainResolution> {
  const trimmed = domain.trim();
  const mode = env.SNS_RESOLUTION_MODE?.trim().toLowerCase() || "demo";
  if (mode === "sdk") {
    const sdkOwner = env.SNS_RESOLVED_OWNER_ADDRESS?.trim();
    if (sdkOwner) {
      return { domain: trimmed, ownerAddress: sdkOwner, resolved: true, source: "sns-sdk" };
    }
    return {
      domain: trimmed,
      ownerAddress: null,
      resolved: false,
      source: "unresolved",
    };
  }
  return {
    domain: trimmed,
    ownerAddress: demoOwnerForDomain(trimmed),
    resolved: true,
    source: "demo-static",
  };
}

export async function loadProofUnitTrustRows(
  db: Db,
  params: { subjectId: string },
): Promise<ProofUnitTrustRow[]> {
  const rows = await db
    .select({
      event_id: proofUnits.eventId,
      proof_id: proofUnits.proofId,
      angle: proofUnits.angle,
      status: proofUnits.status,
      delta_code: proofUnits.deltaCode,
      anchor_batch_id: proofUnits.anchorBatchId,
      anchor_state: proofUnits.anchorState,
      occurred_at: canonicalEvents.occurredAt,
      event_type: canonicalEvents.eventType,
      event_version: canonicalEvents.eventVersion,
    })
    .from(proofUnits)
    .innerJoin(canonicalEvents, eq(canonicalEvents.eventId, proofUnits.eventId))
    .where(eq(proofUnits.subjectId, params.subjectId))
    .orderBy(asc(canonicalEvents.occurredAt), asc(proofUnits.eventId), asc(proofUnits.angle));

  return rows.map((r) => ({
    event_id: String(r.event_id),
    proof_id: String(r.proof_id),
    angle: String(r.angle),
    status: String(r.status),
    delta_code: r.delta_code != null ? String(r.delta_code) : null,
    anchor_batch_id: r.anchor_batch_id != null ? String(r.anchor_batch_id) : null,
    anchor_state: String(r.anchor_state),
    occurred_at:
      r.occurred_at instanceof Date
        ? r.occurred_at.toISOString()
        : new Date(String(r.occurred_at)).toISOString(),
    event_type: String(r.event_type ?? "unknown"),
    event_version: typeof r.event_version === "number" ? r.event_version : Number(r.event_version) || 1,
  }));
}

export async function getIdentityTrustSummary(
  db: Db,
  params: { subjectId: string; treatProofIdsAsAnchored?: ReadonlySet<string> },
) {
  const rows = await loadProofUnitTrustRows(db, { subjectId: params.subjectId });
  return computeIdentityTrustState(rows, {
    treatProofIdsAsAnchored: params.treatProofIdsAsAnchored,
  });
}

export async function bindSubjectIdentity(
  db: Db,
  params: {
    organizationId: string;
    environmentId: string;
    subjectId: string;
    wallet_address: string;
    sns_domain: string;
  },
): Promise<SubjectIdentityMetadata | null> {
  const scope = and(
    eq(subjects.id, params.subjectId),
    eq(subjects.organizationId, params.organizationId),
    eq(subjects.environmentId, params.environmentId),
  );
  const [row] = await db.select().from(subjects).where(scope).limit(1);
  if (!row) return null;

  const resolution = await resolveSolDomain(params.sns_domain);
  const prev = parseSubjectIdentityMetadata(row.identityMetadata);
  const next: SubjectIdentityMetadata = {
    ...prev,
    identity_enabled: prev.identity_enabled !== false,
    wallet_address: params.wallet_address.trim(),
    sns_domain: params.sns_domain.trim(),
    sns_resolution_source: resolution.source,
    sns_demo_bound: resolution.source !== "sns-sdk" || !resolution.resolved,
  };

  await db.update(subjects).set({ identityMetadata: next as object }).where(scope);
  return next;
}

export async function getSubjectIdentity(
  db: Db,
  params: {
    organizationId: string;
    environmentId: string;
    subjectId: string;
  },
) {
  const [row] = await db
    .select()
    .from(subjects)
    .where(
      and(
        eq(subjects.id, params.subjectId),
        eq(subjects.organizationId, params.organizationId),
        eq(subjects.environmentId, params.environmentId),
      ),
    )
    .limit(1);
  if (!row) return null;

  const rail = row.railType as Parameters<typeof mergeIdentityMetadata>[0];
  const meta = mergeIdentityMetadata(rail, row.id, row.identityMetadata);
  const trust = await getIdentityTrustSummary(db, { subjectId: row.id });

  const [lastPu] = await db
    .select({ proofId: proofUnits.proofId, createdAt: proofUnits.createdAt })
    .from(proofUnits)
    .where(eq(proofUnits.subjectId, row.id))
    .orderBy(desc(proofUnits.createdAt))
    .limit(1);

  const [lastBatch] = await db
    .select({
      txSignature: anchorBatches.txSignature,
      simulatedSignature: anchorBatches.simulatedSignature,
      explorerUrl: anchorBatches.explorerUrl,
      anchorMode: anchorBatches.anchorMode,
    })
    .from(anchorBatches)
    .innerJoin(anchorBatchItems, eq(anchorBatchItems.batchId, anchorBatches.id))
    .innerJoin(proofUnits, eq(proofUnits.proofId, anchorBatchItems.proofId))
    .where(eq(proofUnits.subjectId, row.id))
    .orderBy(desc(anchorBatches.createdAt))
    .limit(1);

  const isDevnetAnchor = lastBatch?.anchorMode === "solana-devnet";
  const lastSig =
    lastBatch?.txSignature && String(lastBatch.txSignature).length > 0
      ? String(lastBatch.txSignature)
      : !isDevnetAnchor &&
          lastBatch?.simulatedSignature &&
          String(lastBatch.simulatedSignature).length > 0
        ? String(lastBatch.simulatedSignature)
        : null;

  let sns_resolution_status: "resolved" | "demo-bound" | "resolver_pending";
  if (meta.sns_resolution_source === "sns-sdk" && !meta.sns_demo_bound) sns_resolution_status = "resolved";
  else if (meta.sns_resolution_source === "unresolved") sns_resolution_status = "resolver_pending";
  else sns_resolution_status = "demo-bound";

  const recent_identity_events = trust.events.slice(-15).map((e) => ({
    event_id: e.event_id,
    occurred_at: e.occurred_at,
    score_before: e.score_before,
    score_after: e.score_after,
    delta: e.delta,
    summary: e.summary,
    event_type: e.event_type,
    event_version: e.event_version,
    primary_failed_angle: e.primary_failed_angle,
  }));

  const [verSpan] = await db
    .select({
      lineage_version_min: min(canonicalEvents.eventVersion),
      lineage_version_max: max(canonicalEvents.eventVersion),
    })
    .from(canonicalEvents)
    .where(eq(canonicalEvents.subjectId, row.id));

  const failRows = await db
    .select({
      id: failureLocatorRecords.id,
      angle: failureLocatorRecords.angle,
      reasonCode: failureLocatorRecords.reasonCode,
      step: failureLocatorRecords.step,
      createdAt: failureLocatorRecords.createdAt,
    })
    .from(failureLocatorRecords)
    .innerJoin(proofUnits, eq(failureLocatorRecords.proofId, proofUnits.proofId))
    .where(eq(proofUnits.subjectId, row.id))
    .orderBy(desc(failureLocatorRecords.createdAt))
    .limit(12);

  const failuresMapped = failRows.map((fr) => ({
    failure_id: typeof fr.id === "string" ? fr.id : String(fr.id ?? ""),
    angle: typeof fr.angle === "string" ? fr.angle : String(fr.angle ?? ""),
    reason_code: typeof fr.reasonCode === "string" ? fr.reasonCode : String(fr.reasonCode ?? ""),
    step: typeof fr.step === "string" ? fr.step : String(fr.step ?? ""),
    created_at:
      fr.createdAt instanceof Date
        ? fr.createdAt.toISOString()
        : new Date(String(fr.createdAt ?? 0)).toISOString(),
  }));

  const pickIntel = failuresMapped.find((f) => {
    const a = f.angle;
    return a === "policy_integrity" || a === "deterministic_integrity" || a.includes("identity");
  });

  const identity_failure_intel = pickIntel ?? failuresMapped[0] ?? null;

  return {
    subject_id: row.id,
    subject_type: subjectTypeFromRail(rail),
    identity_type: meta.identity_type,
    identity_enabled: meta.identity_enabled === true,
    wallet_address: meta.wallet_address ?? "",
    sns_domain: meta.sns_domain ?? null,
    sns_resolution_status,
    identity_display_name: meta.identity_display_name ?? "",
    identity_trust_score: trust.score,
    identity_status: trust.status,
    proof_count: trust.proof_event_count,
    conformant_count: trust.conformant_count,
    failure_count: trust.failure_count,
    anchored_count: trust.anchored_proof_unit_count,
    last_proof_id: lastPu ? String(lastPu.proofId) : null,
    last_anchor_signature: lastSig,
    last_anchor_explorer_url:
      lastBatch?.explorerUrl && String(lastBatch.explorerUrl).length > 0
        ? String(lastBatch.explorerUrl)
        : null,
    lineage_id: meta.identity_lineage_id,
    lineage_version_min: verSpan?.lineage_version_min ?? null,
    lineage_version_max: verSpan?.lineage_version_max ?? null,
    recent_identity_events,
    identity_failure_intel,
  };
}

export async function listSubjectIdentitiesOverview(
  db: Db,
  params: { organizationId: string; environmentId: string },
) {
  const rows = await db
    .select()
    .from(subjects)
    .where(
      and(eq(subjects.organizationId, params.organizationId), eq(subjects.environmentId, params.environmentId)),
    )
    .orderBy(subjects.createdAt, subjects.id);

  const items: Awaited<ReturnType<typeof getSubjectIdentity>>[] = [];
  for (const r of rows) {
    const one = await getSubjectIdentity(db, {
      organizationId: params.organizationId,
      environmentId: params.environmentId,
      subjectId: r.id,
    });
    if (one) items.push(one);
  }
  return { items };
}

const IDENTITY_TYPE_LABEL: Record<string, string> = {
  model_identity: "AI Model Identity",
  agent_identity: "Autonomous Agent Identity",
  service_identity: "Service Identity",
  endpoint_identity: "API / Interface Identity",
  system_identity: "Application / System Identity",
};

function shortenWallet(addr: string): string {
  if (addr.length <= 12) return addr;
  return `${addr.slice(0, 4)}…${addr.slice(-4)}`;
}

export async function buildOverviewIdentityPanel(
  db: Db,
  params: {
    organizationId: string;
    environmentId: string;
    subjectId: string;
    latest_proof_status: string | null;
    last_anchor_explorer_url: string | null;
    lineage_distinct_count: number;
    identity_failure_intel: {
      failure_id: string;
      angle: string;
      reason_code: string;
      step: string;
      created_at: string;
    } | null;
  },
) {
  const id = await getSubjectIdentity(db, {
    organizationId: params.organizationId,
    environmentId: params.environmentId,
    subjectId: params.subjectId,
  });
  if (!id) return null;
  const lastEv = id.recent_identity_events.length > 0 ? id.recent_identity_events[id.recent_identity_events.length - 1]! : null;
  return {
    headline: "AProof x SNS Identity",
    subhead_behavioral: "Behavioral Identity Layer",
    tagline_reputation:
      "Identity evolves through deterministic proofs, integrity analysis, and anchored behavioral history.",
    tagline_demo:
      id.sns_resolution_status !== "resolved"
        ? "Demo-bound .sol — resolver pending (no mainnet SNS ownership claim in this build)."
        : null,
    sol_domain: id.sns_domain,
    wallet_short: shortenWallet(id.wallet_address),
    identity_type_display: IDENTITY_TYPE_LABEL[id.identity_type] ?? id.identity_type,
    trust_score: id.identity_trust_score,
    status: id.identity_status,
    last_proof_status: params.latest_proof_status,
    last_anchor_signature: id.last_anchor_signature,
    last_anchor_explorer_url: params.last_anchor_explorer_url ?? id.last_anchor_explorer_url,
    lineage_id: id.lineage_id,
    lineage_version_min: id.lineage_version_min,
    lineage_version_max: id.lineage_version_max,
    lineage_distinct_count: params.lineage_distinct_count,
    recent_identity_events: id.recent_identity_events,
    latest_integrity_delta: lastEv?.delta ?? 0,
    identity_failure_intel: params.identity_failure_intel,
  };
}

/** Memo attachment for Solana devnet anchor (optional fields, backward compatible). */
export async function buildIdentityAnchorMemoFields(
  db: Db,
  params: {
    subjectId: string;
    organizationId: string;
    environmentId: string;
    rootHash: string;
    treatProofIdsAsAnchored: ReadonlySet<string>;
  },
): Promise<Record<string, unknown> | null> {
  const [row] = await db
    .select()
    .from(subjects)
    .where(
      and(
        eq(subjects.id, params.subjectId),
        eq(subjects.organizationId, params.organizationId),
        eq(subjects.environmentId, params.environmentId),
      ),
    )
    .limit(1);
  if (!row) return null;
  const rail = row.railType as Parameters<typeof mergeIdentityMetadata>[0];
  const meta = mergeIdentityMetadata(rail, row.id, row.identityMetadata);
  const trust = await getIdentityTrustSummary(db, {
    subjectId: row.id,
    treatProofIdsAsAnchored: params.treatProofIdsAsAnchored,
  });
  return {
    track: "sns-identity",
    subject_id: row.id,
    subject_type: rail,
    identity_type: meta.identity_type,
    sns_domain: meta.sns_domain ?? null,
    wallet_address: meta.wallet_address ?? null,
    proof_digest: params.rootHash,
    lineage_id: meta.identity_lineage_id,
    trust_score_after: trust.score,
  };
}
