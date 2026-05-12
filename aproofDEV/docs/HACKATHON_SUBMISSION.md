# Hackathon submission — AProof x SNS Identity

## Project name

**AProof x SNS Identity**

## Track

**SNS Identity Track** — Agent identity / onchain reputation.

---

## Problem

Autonomous agents and systems need **names** and **ownership** (SNS, wallets), but **ownership alone is not trust**. Operators and users lack a **deterministic, replayable story** of how an identity **behaved** over time — successes, failures, upgrades, and lineage — especially when deciding whether to rely on an agent in production.

## Solution

AProof evaluates governed **behavior** (events) through a deterministic proof engine, producing:

- **Proof History** — what was proven, when, and at what depth.
- **Failure Intelligence** — structured context when proofs fail (not on the happy path).
- **Identity layer** — **Integrity Score** and **Identity Status** per subject rail (five subject types in this workspace).
- **Traceability** — continuity across versions and events.
- **Solana Devnet anchoring** — optional memo transactions that commit batch roots / digest metadata (see `docs/DEVNET_ANCHORING.md`).

SNS-style naming is integrated as an **identity track**: **demo-bound `.sol` names** are used unless SNS SDK resolution is configured (`SNS_RESOLUTION_MODE=demo` vs `sdk`).

## Why Solana

- **Cheap, fast devnet iteration** for anchoring proofs and exposing **Explorer links** judges can click.
- **Shared settlement layer** for identity-adjacent reputation artifacts (memos today; room for programs later).
- Strong fit for **agent economies** where identities are many and lightweight attestation matters.

## Why SNS

- **Human-meaningful identity** (`.sol`) complements AProof’s **machine-verifiable behavior**.
- Wallet + name + behavioral history is a clearer story than wallet alone.

## How AProof uses `.sol` / wallet identity

- Subjects can carry SNS-oriented **identity metadata** for the hackathon narrative.
- **`SNS_RESOLUTION_MODE=demo`**: names are **demo-bound** to the five-subject workspace — not a claim of mainnet SNS ownership or live registry resolution unless you configure the SDK path.
- **`SNS_RESOLUTION_MODE=sdk`**: reserved for experiments with real resolvers (not required to judge the demo).

## How behavioral reputation works

1. Events are ingested (`POST /events` and demo flows).
2. The engine runs applicable **integrity angles** and records **proof units**.
3. Outcomes roll up into subject-level **Integrity Score** and status labels exposed in the **Identity** tab.
4. Failures feed **Failure Intelligence**; trace routes show **lineage**.

## Scenario flow (demo)

Three guided scenarios (clean proof, failure, version update) drive the **same pipeline** as non-demo ingests, scoped to session subjects so judges can see **trust rise and fall** with real proof states.

## Architecture (text diagram)

```
                    +----------------+
  Behavior/events   | Proof engine   |
        +---------->| (7 angles)     |
                    +--------+-------+
                             |
              +--------------v--------------+
              | Proof History + failures     |
              +--------------+--------------+
                             |
         +-------------------+-------------------+
         |                   |                   |
         v                   v                   v
 +---------------+  +----------------+  +----------------+
 | Failure       |  | Identity score |  | Traceability   |
 | Intelligence  |  | + SNS fields   |  | / lineage      |
 +---------------+  +----------------+  +----------------+
                             |
                             v
                    +----------------+
                    | Solana Devnet  |
                    | memo anchor    |
                    +----------------+
```

## What is real today

- Full **Fastify API**, **PGlite/Postgres** modes, deterministic proof pipeline, and dashboard consumption of read models.
- **Solana Devnet memo anchoring** when `ANCHOR_MODE=solana-devnet` and wallet/RPC are valid.
- **Five-subject architecture**, **three demo scenarios**, **identity scoring**, **traceability**, and **failure intelligence** as shipped in this repo.

## What is demo-bound

- **`.sol` resolution in `SNS_RESOLUTION_MODE=demo`** — curated names for the hackathon workspace unless SDK resolution is wired.
- **Devnet SOL** — use the public devnet faucet when auto-airdrop fails; not mainnet value.

## What is next after the hackathon

- Deeper **onchain programs** (beyond memos) for batch commitments and identity claims.
- Production **SNS** and **wallet** plumbing with explicit registry proofs.
- Optional **privacy / disclosure** tiers for public vs operator-only reputation fields.
