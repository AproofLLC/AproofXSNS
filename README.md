# AProof x SNS Identity

**One-liner:** AProof creates deterministic behavioral identities for autonomous agents and systems on Solana.

**What this is:** SNS gives identities **names** and **ownership**. AProof adds deterministic **behavioral trust** by evaluating how agents, models, services, endpoints, and systems behave over time — with proof history, failure intelligence, traceability, and optional **Solana Devnet** anchoring.

**Core thesis:** Wallet ownership does not equal trust. **Behavior over time** determines trust.

The working monorepo lives under [`aproofDEV/`](./aproofDEV): backend (`APROOF`), frontend (`frontend`), scripts, and docs.

---

## SNS Identity Track fit

This submission maps directly to the **SNS Identity Track** — agent identity and onchain reputation:

| Theme | How AProof addresses it |
|--------|-------------------------|
| **Agent / system identity** | Five subject rails (agent, model, service, endpoint, system) each carry an evolving **Integrity Score** and **Identity Status**. |
| **Onchain reputation** | Behavioral proof outcomes and roots can be **anchored on Solana Devnet** (memo transactions); explorer links surface when available. |
| **`.sol` / wallet-bound identity** | Demo mode uses **demo-bound `.sol` names** unless `SNS_RESOLUTION_MODE=sdk` and real resolvers are configured — see [`aproofDEV/docs/HACKATHON_SUBMISSION.md`](./aproofDEV/docs/HACKATHON_SUBMISSION.md). |
| **AI agents with distinct identities** | Each subject has isolated proof history, failures, and lineage. |
| **Behavioral trust** | Trust is derived from **deterministic proofs** over governed events, not from a single static credential. |
| **Lineage & traceability** | **Traceability** ties canonical events, proofs, versions, and anchor batches into one timeline. |
| **Sybil / reputation relevance** | Persistent behavioral history raises the cost of rotating identities to erase bad behavior. |

---

## Demo flow (judges)

1. Open **Identity** (subject header + SNS-oriented fields where enabled).
2. Run **Clean Proof** — observe **Integrity Score** / trusted-like state.
3. Run **Failure** — score drops / watchlist-style signaling; open **Failure Intelligence**.
4. Run **Version Update** (if exposed in your scenario rail) — identity score updates with continuity.
5. Open **Traceability** — show lineage across governed events (including failures).
6. Open **Settings → Solana anchoring** or proof **Anchor metadata** — with `ANCHOR_MODE=solana-devnet`, confirm **`tx_signature`**, **wallet public key**, and **Explorer** link; do **not** treat `ssim1_*` strings as Solana transactions in devnet mode.

---

## Architecture (one line)

**Behavior → Proof History → Failure Intelligence → Identity → Traceability → Solana Devnet anchor** (optional but primary in hackathon config).

---

## Setup

**Prerequisites:** Node.js **20+**.

### 1. Install

```bash
cd aproofDEV
npm install
npm install --prefix APROOF
npm install --prefix frontend
```

### 2. Environment

```bash
cp APROOF/.env.example APROOF/.env
# Edit APROOF/.env — never commit .env, keypairs, or PGlite data.
```

Defaults expect **PGlite** under `APROOF/.local/pglite` and **Solana Devnet** anchoring per the example file.

### 3. Database

```bash
cd APROOF
npm run db:setup
```

### 4. Run API

```bash
cd APROOF
npm run dev
```

API listens on **`http://127.0.0.1:3120`** by default (`PORT` / `APROOF_PORT`).

### 5. Run frontend

```bash
cd frontend
npm run dev
```

Open **`http://127.0.0.1:5190/app/proofs`** (Vite proxies to the API).

### Full stack (API + Vite + devnet-friendly profile)

```bash
cd aproofDEV
npm run dev:stack
```

Shorthand: `npm run dev:api` / `npm run dev:frontend` from `aproofDEV/` run each side separately.

---

## Verification

```bash
cd aproofDEV/APROOF
npm run typecheck
npm run build
npm run test
```

```bash
cd aproofDEV/frontend
npm run build
```

From `aproofDEV/`:

```bash
npm run verify
```

---

## Documentation

- **[HACKATHON_SUBMISSION.md](./aproofDEV/docs/HACKATHON_SUBMISSION.md)** — problem, solution, honesty matrix (real vs demo-bound), roadmap.
- **[DEVNET_ANCHORING.md](./aproofDEV/docs/DEVNET_ANCHORING.md)** — Devnet memo anchoring, wallet, faucet, Explorer URLs, troubleshooting.
- **[aproofDEV/README.md](./aproofDEV/README.md)** — deeper developer workflow.

---

## Security

Do **not** commit `.env`, private keys, wallet JSON, RPC secrets, PGlite directories, or build outputs. The repository `.gitignore` is aligned with that; create local materials from `.env.example` only.
