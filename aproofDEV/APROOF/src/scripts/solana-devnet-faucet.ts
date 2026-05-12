/**
 * Request devnet SOL airdrops until the anchor wallet reaches a target balance.
 * Uses the same keypair as ANCHOR_MODE=solana-devnet (SOLANA_KEYPAIR_PATH or autocreate path).
 *
 * Devnet RPCs rate-limit; this script retries with backoff. May require multiple runs.
 *
 * Usage (from APROOF/):
 *   ANCHOR_MODE=solana-devnet SOLANA_AUTOCREATE_DEVNET_WALLET=true \
 *   SOLANA_KEYPAIR_PATH=.local/solana/anchor-devnet.json \
 *   npx tsx src/scripts/solana-devnet-faucet.ts
 *
 * Optional: FAUCET_TARGET_SOL=10 (default 10)
 */
import "dotenv/config";
import { Connection, LAMPORTS_PER_SOL } from "@solana/web3.js";
import {
  loadOrCreateAnchorKeypair,
  resolveAnchorMode,
  resolveSolanaDevnetConfig,
  getWalletBalanceLamports,
} from "../anchor/solana-devnet-anchor.js";

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function requestAirdropLamports(
  connection: Connection,
  pubkey: import("@solana/web3.js").PublicKey,
  lamports: number,
): Promise<void> {
  const sig = await connection.requestAirdrop(pubkey, lamports);
  await connection.confirmTransaction(sig, "confirmed");
}

async function main() {
  if (resolveAnchorMode(process.env) !== "solana-devnet") {
    throw new Error("ANCHOR_MODE_INVALID: requires ANCHOR_MODE=solana-devnet");
  }
  const targetSol = Math.max(0, Number(process.env.FAUCET_TARGET_SOL ?? "10") || 10);
  const targetLamports = Math.floor(targetSol * LAMPORTS_PER_SOL);

  const config = resolveSolanaDevnetConfig(process.env);
  const kp = await loadOrCreateAnchorKeypair(config);
  const connection = new Connection(config.rpcUrl, "confirmed");

  let balance = await getWalletBalanceLamports(connection, kp);
  console.log(`wallet_public_key=${kp.publicKey.toBase58()}`);
  console.log(`keypair_path=${config.keypairPathAbsolute}`);
  console.log(`rpc=${config.rpcUrl}`);
  console.log(`initial_balance_sol=${(balance / LAMPORTS_PER_SOL).toFixed(4)}`);
  console.log(`target_balance_sol=${targetSol}`);

  if (balance >= targetLamports) {
    console.log("Already at or above target; nothing to do.");
    return;
  }

  const chunkSizes = [2, 1].map((s) => s * LAMPORTS_PER_SOL);
  let attempts = 0;
  const maxAttempts = 40;

  while (balance < targetLamports && attempts < maxAttempts) {
    attempts += 1;
    const need = targetLamports - balance;
    let requested = false;
    for (const chunk of chunkSizes) {
      if (chunk > need && chunk > LAMPORTS_PER_SOL) continue;
      const ask = Math.min(chunk, Math.max(need, LAMPORTS_PER_SOL));
      try {
        console.log(`airdrop_attempt=${attempts} requesting_lamports=${ask} (~${(ask / LAMPORTS_PER_SOL).toFixed(2)} SOL)`);
        await requestAirdropLamports(connection, kp.publicKey, ask);
        requested = true;
        break;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.warn(`airdrop_failed chunk=${chunk}: ${msg}`);
      }
    }
    if (!requested) {
      console.warn("No chunk succeeded this round; waiting and retrying…");
    }
    await sleep(3500);
    balance = await getWalletBalanceLamports(connection, kp);
    console.log(`balance_sol=${(balance / LAMPORTS_PER_SOL).toFixed(4)}`);
  }

  if (balance < targetLamports) {
    console.error(
      `Stopped after ${maxAttempts} attempts. Balance ${(balance / LAMPORTS_PER_SOL).toFixed(4)} SOL < target ${targetSol}. Try again later (devnet rate limits).`,
    );
    process.exitCode = 1;
    return;
  }

  console.log(`Done. balance_sol=${(balance / LAMPORTS_PER_SOL).toFixed(4)}`);
}

main().catch((error) => {
  const msg = error instanceof Error ? error.message : String(error);
  console.error(msg);
  process.exit(1);
});
