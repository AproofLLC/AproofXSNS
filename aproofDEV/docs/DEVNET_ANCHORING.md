# Solana Devnet anchoring

This workspace can anchor proof batch roots to **Solana Devnet** using **memo transactions** that carry digest / protocol metadata. This is **not mainnet**; judges should use Devnet Explorers and faucets only.

## Configuration

Set in `APROOF/.env` (see `.env.example`):

- `ANCHOR_MODE=solana-devnet`
- `SOLANA_CLUSTER=devnet`
- `SOLANA_RPC_URL` (default public devnet RPC is fine for demos)
- `SOLANA_KEYPAIR_PATH` — path to a **local** keypair JSON file (often under `.local/solana/`). **Never commit** this file.

On startup the API can **auto-create** a wallet (when enabled) and optionally **auto-airdrop** Devnet SOL.

## What gets anchored

A **memo instruction** includes structured metadata (including proof root / digest fields / optional SNS identity track fields). The definitive public reference is the **`tx_signature`** returned by the API and stored on `anchor_batches`.

## Funding the wallet

1. If `SOLANA_AUTO_AIRDROP_DEVNET=true`, the server attempts an airdrop.
2. If the faucet or RPC rate-limits you, the logs print the wallet **public key** — fund it manually (for example [https://faucet.solana.com](https://faucet.solana.com)).
3. Retry the proof / anchor flow after the balance exceeds `SOLANA_MIN_BALANCE_LAMPORTS` (default in `.env example`).

## Explorer links

When a transaction is confirmed, the UI and API should expose an Explorer URL. Canonical pattern:

`https://explorer.solana.com/tx/<SIGNATURE>?cluster=devnet`

Example:

`https://explorer.solana.com/tx/5j7s…?cluster=devnet`

---

## Troubleshooting

### `tx_signature` is null

Likely causes:

- **Wallet not loaded** — check `SOLANA_KEYPAIR_PATH` exists and is readable.
- **Wallet unfunded** — Devnet balance too low; fund the printed public key.
- **RPC issues** — timeouts, rate limits, or blocked networks; try another Devnet RPC.
- **Confirmation timeout** — transaction landed but confirmation policy gave up; check Explorer manually with the server logs.
- **Wrong mode** — `ANCHOR_MODE` not `solana-devnet` (anchoring may be mock/local only).

### UI shows `ssim1_…`

**Meaning:** that value is a **local simulated attestation id** from the `solana-sandbox` shaping path. It is **not** a Solana transaction signature.

**Expected in hackathon / devnet mode:** the **primary** display should be **`tx_signature`** plus **Explorer** when available. If you still see `ssim1_*` prominently, confirm the API batch row used `anchor_mode=solana-devnet` and that a memo transaction succeeded.

### Transaction submitted but confirmation unclear

The UI may show: **“Devnet transaction submitted; confirmation pending/failed.”** Use the Explorer link (or construct one with the pattern above) to inspect the signature on Devnet.

If `sendTransaction` returned a signature but confirmation did not settle in time, the API may persist **`confirmation_status: confirmation_failed`**, **`tx_signature`**, and **`explorer_url`** so you can look up the transaction manually — the batch row stays **`failed`** and is **not** silently downgraded to a local-only anchor.

---

## Honesty note

Devnet anchoring proves **reproducible integration** with Solana tooling. It does **not**, by itself, prove mainnet SNS domain ownership — keep that story separate unless you configure real SNS resolution.
