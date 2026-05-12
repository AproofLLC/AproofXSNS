# AProof × SNS — Identity Track (Spring ’26)

## What the AProof Identity Layer is

AProof’s **identity layer** sits on top of the existing **five subject rails** (`model`, `agent`, `service`, `endpoint`, `system`). Each subject remains the same pipeline entity as before; we add **wallet / `.sol` binding metadata**, **deterministic reputation (trust score)** derived from **real proof history**, and optional **SNS-shaped resolution**—without replacing the proof engine, baselines, scenarios, traceability, failure locator, or anchoring pipeline.

**Product copy (demo):**

- *“AProof turns agents, models, services, endpoints, and systems into deterministic trust identities on Solana.”*
- *“Each identity is bound to a wallet/.sol name, evaluated through AProof’s 7-angle proof engine, and updated through verifiable proof history.”*
- *“Identity is not just who owns the wallet. Identity is how the agent or system behaves over time.”*

## Five subjects as identity entities

| Rail (`subject_type`) | Identity type              | Default demo `.sol`   | Display name                 |
|-----------------------|----------------------------|------------------------|------------------------------|
| `model`               | `model_identity`           | `aproof-model.sol`     | AProof Model Identity        |
| `agent`               | `agent_identity`           | `qvac-agent.sol`       | AProof Agent Identity        |
| `service`             | `service_identity`         | `aproof-service.sol`   | AProof Service Identity      |
| `endpoint`            | `endpoint_identity`        | `aproof-endpoint.sol`  | AProof Endpoint Identity     |
| `system`              | `system_identity`          | `aproof-system.sol`    | AProof System Identity       |

Metadata is stored on the existing `subjects` row as **`identity_metadata` (JSONB)**. Trust score and status are **not** authoritative stored fields; they are **computed** from stored proof units whenever identity is read.

## How `.sol` / SNS is used

- **`src/integrations/snsIdentity.ts`** exposes `resolveSolDomain(domain)`:
  - **`SNS_RESOLUTION_MODE=demo`** (default): deterministic **demo** owner address derived from the domain string; `source: "demo-static"`, `resolved: true`. This is explicitly **not** a mainnet ownership proof.
  - **`SNS_RESOLUTION_MODE=sdk`**: if **`SNS_RESOLVED_OWNER_ADDRESS`** is set, returns `source: "sns-sdk"`; otherwise returns **`resolved: false`**, `source: "unresolved"` (no fake claim). A future SNS SDK can plug in here.
- UI/API surfaces **`sns_resolution_status`**: `demo-bound`, `resolver_pending`, or `resolved`.

## Wallet binding

- Default wallet for a subject is a **deterministic ed25519 public key** derived from `subject_id` (stable demo pubkey).
- **`POST /subjects/:id/identity/bind`** accepts `{ wallet_address, sns_domain }` and updates `identity_metadata` after optional resolution.
- **Solana devnet** anchor wallet (when `ANCHOR_MODE=solana-devnet`) remains the **writer** wallet; identity binding is **separate** and describes the **subject’s** onchain identity story for the demo.

## Trust score (deterministic)

Computed from **all `proof_units` for the subject**, grouped by **`event_id`**, ordered by canonical **`occurred_at`**.

- Start at **100**.
- **All angles `conformant` for an event:** **+1**, capped at **100**.
- Otherwise (failures / insufficient aggregate):
  - **−12** base for nonconformant / failed aggregate.
  - **−15** if `policy_integrity` is `violated` or `flagged`.
  - **−20** if `identity_access_integrity` is `violated` or `flagged`.
  - **−18** if `deterministic_integrity` is `violated` or `flagged`.
  - **−10** if any unit has baseline/context delta codes (`BASELINE_MISSING`, `NO_BASELINE_SOURCE`, `INSUFFICIENT_CONTEXT`, `BASELINE_UNSUPPORTED`).
  - **−5** if the event is on the failure path and **not all** units are anchored (`anchor_batch_id` + `anchor_state=confirmed`), **except** we **do not** subtract this when the event is fully conformant—so a **clean proof never reduces** trust for anchoring lag.
- Minimum **0**.
- **Status mapping:** no proof events → `unverified`; else **85–100** `trusted`, **60–84** `watchlist`, **0–59** `failed`.

## How the three demo scenarios affect identity

The UI still runs **only** the existing scenarios (**clean proof**, **failure**, **version update**). Each ingests real events; proof units and anchors follow the **unchanged** pipeline. After each run, **re-read identity**: trust score/status move based on **actual** proof outcomes (conformant vs violated/flagged/unverifiable), and **recent_identity_events** reflects the event-level deltas.

## Solana anchoring

- **No second anchoring pipeline.** The same sandbox / devnet coordinator runs.
- When **`ANCHOR_MODE=solana-devnet`** and **`APROOF_IDENTITY_TRACK_ENABLED`** is not disabled, the **memo JSON** merges optional **identity track** fields (e.g. `track: "sns-identity"`, `subject_id`, `identity_type`, `sns_domain`, `wallet_address`, `proof_digest` ← batch `root_hash`, `lineage_id`, `trust_score_after`) **without** removing existing `protocol`, `anchor_version`, `root_hash`, etc.
- Sandbox/mock `anchor_payload` string **`aproof:v1:<batch_hash>`** is unchanged.

## SNS Identity Track mapping (judging narrative)

- **Agent identity:** `agent` rail + `agent_identity` + wallet/.sol binding.
- **Social identity:** `.sol` names as human-readable handles (demo resolution today; SDK later).
- **Onchain reputation:** trust score + status + anchored proof history on Solana (devnet when enabled).
- **Identity as trust primitive:** reputation is a **function of proof outcomes over time**, not a self-asserted label.
- **Distinct onchain identities:** each of the five subjects carries its own binding + lineage id.
- **Sybil / reputation relevance:** binding + sustained proof history makes cheap Sybil rotation visible via **score drops** on failures.

## Environment variables

| Variable | Values | Purpose |
|----------|--------|---------|
| `APROOF_IDENTITY_TRACK_ENABLED` | `true` / `false` | Disable identity UI fields and memo merge when `false`. |
| `SNS_RESOLUTION_MODE` | `demo` / `sdk` | Demo deterministic resolver vs SDK hook. |
| `SNS_RESOLVED_OWNER_ADDRESS` | Solana pubkey | When `sdk` mode and set, marks resolution as `sns-sdk`. |
| `SOLANA_CLUSTER` | e.g. `devnet` | Cluster label (existing Solana config). |

See also **`APROOF/.env.example`**.

## HTTP API (additive)

- `GET /subjects/:id/identity` — full identity read model + trust + counts.
- `POST /subjects/:id/identity/bind` — update wallet + `.sol` domain binding.
- `GET /identity/overview` — all subjects in the session environment.

Existing routes and contracts are unchanged aside from **`GET /subjects/:id/overview`** gaining optional **`identity_panel`** (compact card for the shell).
