# AProof

## What AProof Does

AProof turns system and AI events into deterministic, verifiable proof records.

Instead of relying on logs, AProof evaluates each event across a structured integrity framework and produces:

- proof-backed validation of system behavior  
- exact failure reasoning when integrity breaks  
- traceable lineage across system actions  
- optional on-chain anchoring for immutable verification  

---

## Demo Flow

1. Event is ingested  
2. AProof evaluates integrity across defined angles  
3. A deterministic proof is generated  
4. Failures are surfaced with exact reasoning  
5. Proofs can be anchored on Solana Devnet  

---

## Overview

AProof is a deterministic proof engine for system events with verifiable integrity, provenance, and on-chain anchoring.

The active monorepo—backend, frontend, shared scripts, and product docs—lives under **[`aproofDEV/`](./aproofDEV)**. Treat `aproofDEV/` as the working project root.

---

## Project Structure

- **[`aproofDEV/APROOF`](./aproofDEV/APROOF)** → backend proof engine  
- **[`aproofDEV/frontend`](./aproofDEV/frontend)** → frontend dashboard  

| Path | Role |
|------|------|
| [`aproofDEV/APROOF`](./aproofDEV/APROOF) | Backend: Fastify API, proof pipeline |
| [`aproofDEV/frontend`](./aproofDEV/frontend) | Frontend: Vite + React dashboard |
| [`aproofDEV/docs`](./aproofDEV/docs) | Documentation |
| [`aproofDEV/scripts`](./aproofDEV/scripts) | Tooling |

---

## Quick Start

**Prerequisites:** Node.js 20+

### Backend (API)

```bash
cd aproofDEV/APROOF
npm install
npm run dev
Runs on port 3000
Uses PGlite locally (aproofDEV/APROOF/data/)
Frontend (Dashboard)
cd aproofDEV/frontend
npm install
npm run dev
Runs on http://127.0.0.1:5173
Use /app/proofs
Full Stack
cd aproofDEV
npm install
npm run stop:stack
npm run dev:stack
npm run dev:check
Verification
cd aproofDEV
npm install
npm run verify
Documentation
aproofDEV/README.md
aproofDEV/docs/README.md
aproofDEV/docs/DEPLOYMENT.md
Why It Matters

AProof provides:

auditability for AI systems
provable integrity for decisions
traceability across workflows
tamper-resistant verification
Status

Private working repository for AProof development and submission review.


---

# 🚀 Then run:

```bash
git add README.md
git commit -m "final clean README fix"
git push
