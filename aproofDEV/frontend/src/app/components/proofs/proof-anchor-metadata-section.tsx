import { ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";
import type { ProductProof } from "../../../api/types";
import {
  normalizeAnchorMetadataFromApi,
  shortHash,
  type CanonicalAnchorMetadata,
} from "../../../api/anchor-metadata";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible";
import { TruthRow, TruthSection, truthJson, truthScalar } from "./truth-display";

function isSolanaDevnetMode(
  meta: CanonicalAnchorMetadata,
  pp: ProductProof | undefined,
  anchorMetadata: Record<string, unknown>,
): boolean {
  const rawMode = anchorMetadata.anchor_mode;
  const modeStr = typeof rawMode === "string" ? rawMode : null;
  return (
    meta.anchor_mode === "solana-devnet" ||
    pp?.anchor_chain === "solana-devnet" ||
    modeStr === "solana-devnet"
  );
}

function devnetTxDisplayValue(meta: CanonicalAnchorMetadata): string {
  const tx = meta.tx_signature;
  if (!tx) return "Devnet transaction not submitted.";
  const conf = (meta.confirmation_status || "").toLowerCase();
  if (conf === "confirmation_failed") {
    return `${shortHash(tx)} — Devnet transaction submitted; confirmation pending/failed.`;
  }
  if (meta.status === "failed") return "Devnet transaction submitted; confirmation pending/failed.";
  if (meta.status === "confirmed" || conf === "confirmed" || conf === "finalized") return shortHash(tx);
  return "Devnet transaction submitted; confirmation pending/failed.";
}

export function ProofAnchorMetadataSection({
  pp,
  anchorMetadata,
  variant = "full",
}: {
  pp: ProductProof | undefined;
  anchorMetadata: Record<string, unknown>;
  /** `inline`: omit long copy — used under Traceability version rows (same payload as Proof History). */
  variant?: "full" | "inline";
}) {
  const lifecycle =
    typeof anchorMetadata.anchor_state === "string" ? anchorMetadata.anchor_state : null;
  const ssFromMeta = anchorMetadata.solana_sandbox;
  const ss =
    pp?.solana_sandbox ??
    (ssFromMeta && typeof ssFromMeta === "object" && ssFromMeta !== null
      ? (ssFromMeta as ProductProof["solana_sandbox"])
      : undefined);
  const canonical = anchorMetadata as Record<string, unknown>;
  const meta = normalizeAnchorMetadataFromApi({
    ...canonical,
    anchor_chain: pp?.anchor_chain,
    anchor_tx_hash: pp?.anchor_tx_hash,
    anchor_timestamp: pp?.anchor_timestamp,
    anchor_batch_id: pp?.anchor_batch_id,
    anchor_root_hash: pp?.anchor_root_hash,
    proof_count: pp?.anchor_proof_count,
    explorer_url: pp?.anchor_explorer_url,
    wallet_public_key: pp?.anchor_wallet_public_key,
    confirmation_status: pp?.anchor_confirmation_status,
    error_message: pp?.anchor_error_message,
  });
  const devnet = isSolanaDevnetMode(meta, pp, anchorMetadata);
  const txRowValue = devnet
    ? devnetTxDisplayValue(meta)
    : meta.tx_signature
      ? shortHash(meta.tx_signature)
      : "No Solana transaction";
  const confLower = (meta.confirmation_status || "").toLowerCase();
  const badgeLabel =
    meta.status === "confirmed" && meta.network === "solana-devnet"
      ? "Anchored on Solana Devnet"
      : devnet && confLower === "confirmation_failed"
        ? "Devnet — confirmation pending/failed"
        : devnet && !meta.tx_signature
          ? "Devnet anchor pending"
          : meta.status === "mocked"
            ? meta.network === "sandbox"
              ? "Local attestation route"
              : "Attestation offline"
            : meta.status === "failed"
              ? "Anchor failed"
              : meta.status === "disabled"
                ? "Anchor disabled"
                : "Not anchored yet";
  const explorerDisplayHref = pp?.anchor_explorer_url?.trim() || meta.explorer_url?.trim() || null;
  const walletDisplay =
    devnet && meta.wallet_public_key
      ? shortHash(meta.wallet_public_key)
      : devnet
        ? "—"
        : meta.wallet_public_key
          ? shortHash(meta.wallet_public_key)
          : "Not anchored yet";

  /** On devnet, never show local-only `ssim1_*` rows — use tx_signature / Explorer only. */
  const showLocalSimulatedRows = Boolean(ss) && !devnet;
  const [rawOpen, setRawOpen] = useState(false);
  const hasRawDetails =
    variant === "full" &&
    (meta.proof_ids.length > 0 ||
      Boolean(anchorMetadata.anchor_payload ?? pp?.anchor_payload) ||
      Boolean(pp?.proof_digest));

  return (
    <TruthSection title={variant === "inline" ? "Anchor metadata" : "G. Anchor metadata"}>
      {!pp ? (
        <div className="text-sm text-muted-foreground">No data</div>
      ) : (
        <>
          {variant === "full" ? (
            <p className="text-xs text-muted-foreground mb-2">
              Displays canonical Solana anchor fields from backend responses only.{" "}
              <span className="text-muted-foreground/90">
                <strong className="text-foreground/85 font-medium">anchor_batch_id</strong> is the database id for the
                anchor batch tied to this proof&apos;s primary unit;{" "}
                <strong className="text-foreground/85 font-medium">root_hash</strong> and, on the local attestation
                route, <strong className="text-foreground/85 font-medium">solana_sandbox.batch_hash</strong> are
                cryptographic digests for that batch—not a second batch id.
              </span>
            </p>
          ) : (
            <p className="text-[10px] text-muted-foreground mb-2">
              Loaded from <span className="font-mono">GET /proofs/:id</span> — same envelope as Proof History for this
              <span className="font-mono"> proof_id</span>.
            </p>
          )}
          {lifecycle ? (
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs text-muted-foreground">Lifecycle</span>
              <Badge variant="outline" className="text-[10px] font-normal">
                {lifecycle}
              </Badge>
            </div>
          ) : null}
          <div className="mb-2">
            <Badge variant={meta.status === "confirmed" ? "default" : "secondary"}>{badgeLabel}</Badge>
          </div>
          <div className="text-xs text-muted-foreground mb-2">Proof → Batch Root → Solana Tx</div>
          <TruthRow label="status" value={truthScalar(meta.status)} />
          <TruthRow label="network" value={truthScalar(meta.network ?? "Not anchored yet")} />
          <TruthRow label="root_hash" value={truthScalar(meta.root_hash ?? "Not anchored yet")} />
          <TruthRow label="proof_count" value={truthScalar(meta.proof_count)} />
          <TruthRow label="tx_signature" value={truthScalar(txRowValue)} />
          <TruthRow label="wallet_public_key" value={truthScalar(walletDisplay)} />
          <TruthRow label="confirmation_status" value={truthScalar(meta.confirmation_status ?? "Not anchored yet")} />
          <TruthRow label="anchored_at" value={truthScalar(meta.anchored_at)} />
          <TruthRow
            label="error_message"
            value={truthScalar(meta.error_message ? `Anchor failed: ${meta.error_message}` : null)}
          />
          <TruthRow
            label="explorer_url"
            value={
              explorerDisplayHref ? (
                <a className="underline" href={explorerDisplayHref} target="_blank" rel="noreferrer">
                  View on Solana Explorer →
                </a>
              ) : devnet ? (
                truthScalar("No explorer link on this response yet")
              ) : (
                truthScalar("No Solana transaction")
              )
            }
          />
          <TruthRow label="anchor_batch_id" value={truthScalar(pp.anchor_batch_id ?? meta.batch_id)} />
          {hasRawDetails ? (
            <Collapsible open={rawOpen} onOpenChange={setRawOpen} className="mt-2 rounded-md border border-border/80 bg-muted/20">
              <CollapsibleTrigger asChild>
                <Button type="button" variant="ghost" size="sm" className="w-full justify-between h-9 px-3 font-normal">
                  <span className="text-xs text-muted-foreground">Raw anchor / proof fields (expand)</span>
                  {rawOpen ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="px-3 pb-3 space-y-3">
                {meta.proof_ids.length > 0 ? (
                  <div>
                    <div className="text-xs text-muted-foreground mb-1">proof_ids</div>
                    <pre className="p-2 rounded bg-muted/30 text-[11px] whitespace-pre-wrap break-words max-w-full max-h-48 overflow-y-auto">
                      {truthJson(meta.proof_ids)}
                    </pre>
                  </div>
                ) : null}
                <div>
                  <div className="text-xs text-muted-foreground mb-1">anchor_payload</div>
                  <pre className="p-2 rounded bg-muted/30 text-[11px] whitespace-pre-wrap break-words max-w-full max-h-32 overflow-y-auto">
                    {truthScalar(anchorMetadata.anchor_payload ?? pp.anchor_payload)}
                  </pre>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">proof_digest</div>
                  <pre className="p-2 rounded bg-muted/30 text-[11px] whitespace-pre-wrap break-words max-w-full">
                    {truthScalar(pp.proof_digest)}
                  </pre>
                </div>
              </CollapsibleContent>
            </Collapsible>
          ) : null}
          {showLocalSimulatedRows && ss ? (
            <>
              <TruthRow label="solana_sandbox.batch_hash" value={truthScalar(ss.batch_hash)} />
              <TruthRow label="solana_sandbox.simulated_signature" value={truthScalar(ss.simulated_signature)} />
              <TruthRow label="solana_sandbox.simulated_slot" value={truthScalar(ss.simulated_slot)} />
              <TruthRow label="solana_sandbox.simulated_commitment" value={truthScalar(ss.simulated_commitment)} />
              <TruthRow label="solana_sandbox.external_attested" value={truthScalar(String(ss.external_attested))} />
            </>
          ) : devnet ? (
            <TruthRow label="solana_sandbox" value="— Not used for Solana Devnet anchoring. Use tx_signature and Explorer above." />
          ) : (
            <TruthRow label="solana_sandbox" value="— (not linked / not on solana-sandbox batch yet)" />
          )}
          {variant === "inline" ? <TruthRow label="proof_digest" value={truthScalar(pp.proof_digest)} /> : null}
        </>
      )}
    </TruthSection>
  );
}
