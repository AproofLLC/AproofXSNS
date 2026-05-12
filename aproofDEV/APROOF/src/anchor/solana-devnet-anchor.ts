import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import {
  clusterApiUrl,
  ComputeBudgetProgram,
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";

const SOLANA_MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
const ANCHOR_DEBUG = process.env.APROOF_ANCHOR_DEBUG === "1";
/** Memo v2 on-chain data limit (bytes). */
const SOLANA_MEMO_DATA_MAX_BYTES = 1232;
/** Large JSON memos (e.g. SNS identity extension) exceed the default 200k CU tx cap without this. */
const MEMO_ANCHOR_COMPUTE_UNIT_LIMIT = 1_400_000;

export type AnchorMode = "solana-devnet" | "sandbox-mock";
export type ResolvedAnchorMode = "solana-devnet" | "sandbox" | "mock" | "disabled";

export type SolanaAnchorResult = {
  tx_signature: string;
  wallet_public_key: string;
  confirmation_status: string;
  explorer_url: string;
  anchored_at: string;
  memo_payload: Record<string, unknown>;
  /** Solana slot containing the memo tx (for read models that expect a numeric slot string). */
  chain_slot: string | null;
};

export type SolanaDevnetConfig = {
  rpcUrl: string;
  cluster: string;
  keypairPath: string;
  keypairPathAbsolute: string;
  explorerBaseUrl: string;
  autoCreateDevnetWallet: boolean;
  autoAirdropDevnet: boolean;
  minBalanceLamports: number;
};

export function resolveAnchorMode(env: NodeJS.ProcessEnv = process.env): ResolvedAnchorMode {
  const raw = env.ANCHOR_MODE?.trim().toLowerCase();
  if (raw === "solana-devnet") return "solana-devnet";
  if (!raw || raw === "mock") return "mock";
  if (raw === "sandbox") return "sandbox";
  if (raw === "disabled" || raw === "off" || raw === "none") return "disabled";
  return "mock";
}

export function resolveSolanaDevnetConfig(env: NodeJS.ProcessEnv = process.env): SolanaDevnetConfig {
  const rpcUrl = env.SOLANA_RPC_URL?.trim() || clusterApiUrl("devnet");
  const cluster = env.SOLANA_CLUSTER?.trim() || "devnet";
  /** Default on for devnet anchoring so a fresh clone can anchor without extra env. */
  const autoCreateDevnetWallet = env.SOLANA_AUTOCREATE_DEVNET_WALLET?.trim().toLowerCase() !== "false";
  const autoAirdropDevnet = env.SOLANA_AUTO_AIRDROP_DEVNET?.trim().toLowerCase() !== "false";
  const minBalanceLamports = Number(env.SOLANA_MIN_BALANCE_LAMPORTS?.trim() || "10000000");
  const keypairPath =
    env.SOLANA_KEYPAIR_PATH?.trim() ||
    (autoCreateDevnetWallet ? ".local/solana/anchor-devnet.json" : "");
  const keypairPathAbsolute = path.resolve(process.cwd(), keypairPath);
  const explorerBaseUrl = env.SOLANA_EXPLORER_BASE_URL?.trim() || "https://explorer.solana.com";
  if (cluster !== "devnet") {
    throw new Error("SOLANA_CONFIG_INVALID: SOLANA_CLUSTER must be devnet.");
  }
  if (!rpcUrl) {
    throw new Error("SOLANA_CONFIG_INVALID: SOLANA_RPC_URL is required.");
  }
  if (!keypairPath) {
    throw new Error("SOLANA_CONFIG_INVALID: SOLANA_KEYPAIR_PATH is required when ANCHOR_MODE=solana-devnet.");
  }
  if (!autoCreateDevnetWallet && !existsSync(keypairPathAbsolute)) {
    throw new Error("SOLANA_CONFIG_INVALID: SOLANA_KEYPAIR_PATH file does not exist.");
  }
  if (!Number.isFinite(minBalanceLamports) || minBalanceLamports <= 0) {
    throw new Error("SOLANA_CONFIG_INVALID: SOLANA_MIN_BALANCE_LAMPORTS must be a positive number.");
  }
  return {
    rpcUrl,
    cluster,
    keypairPath,
    keypairPathAbsolute,
    explorerBaseUrl,
    autoCreateDevnetWallet,
    autoAirdropDevnet,
    minBalanceLamports,
  };
}

export async function loadAnchorKeypairFromPath(keypairPath: string): Promise<Keypair> {
  let raw: string;
  try {
    raw = await readFile(keypairPath, "utf8");
  } catch {
    throw new Error("SOLANA_CONFIG_INVALID: SOLANA_KEYPAIR_PATH does not exist or is not readable.");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("SOLANA_CONFIG_INVALID: keypair file is not valid JSON.");
  }
  if (!Array.isArray(parsed) || parsed.length !== 64 || parsed.some((n) => !Number.isInteger(n))) {
    throw new Error("SOLANA_CONFIG_INVALID: keypair file must be a 64-byte integer array.");
  }
  return Keypair.fromSecretKey(Uint8Array.from(parsed as number[]));
}

export async function loadOrCreateAnchorKeypair(config: SolanaDevnetConfig): Promise<Keypair> {
  if (existsSync(config.keypairPathAbsolute)) {
    return loadAnchorKeypairFromPath(config.keypairPathAbsolute);
  }
  if (!config.autoCreateDevnetWallet) {
    throw new Error("SOLANA_CONFIG_INVALID: keypair missing and SOLANA_AUTOCREATE_DEVNET_WALLET is false.");
  }
  const keypair = Keypair.generate();
  await mkdir(path.dirname(config.keypairPathAbsolute), { recursive: true });
  await writeFile(config.keypairPathAbsolute, JSON.stringify(Array.from(keypair.secretKey)), "utf8");
  try {
    await chmod(config.keypairPathAbsolute, 0o600);
  } catch {
    // Best effort on Windows and non-POSIX filesystems.
  }
  console.info(`[anchor] Created devnet wallet at: ${config.keypairPathAbsolute}`);
  console.info(`[anchor] Wallet public key: ${keypair.publicKey.toBase58()}`);
  return keypair;
}

export function buildCanonicalMemoPayload(params: {
  rootHash: string;
  proofCount: number;
  createdAtIso: string;
  /** Optional SNS identity track fields (merged at top level; must not override `protocol`). */
  identityExtension?: Record<string, unknown> | null;
}): Record<string, unknown> {
  const base: Record<string, unknown> = {
    protocol: "aproof",
    anchor_version: "solana-devnet-v1",
    root_hash: params.rootHash,
    proof_count: params.proofCount,
    subject_scope: "sandbox",
    created_at: params.createdAtIso,
  };
  const ext = params.identityExtension ?? null;
  if (!ext) return base;
  const { protocol: _ignore, ...rest } = ext;
  return { ...base, ...rest };
}

export function buildSolanaExplorerUrl(signature: string, explorerBaseUrl: string, cluster: string): string {
  const suffix = cluster === "devnet" ? "?cluster=devnet" : "";
  return `${explorerBaseUrl.replace(/\/+$/, "")}/tx/${signature}${suffix}`;
}

export async function getWalletBalanceLamports(connection: Connection, keypair: Keypair): Promise<number> {
  return connection.getBalance(keypair.publicKey, "confirmed");
}

export async function ensureDevnetBalanceLamports(
  connection: Pick<
    Connection,
    "getBalance" | "getLatestBlockhash" | "requestAirdrop" | "confirmTransaction"
  >,
  keypair: Keypair,
  config: SolanaDevnetConfig,
): Promise<number> {
  const balance = await connection.getBalance(keypair.publicKey, "confirmed");
  if (balance >= config.minBalanceLamports) return balance;
  if (!config.autoAirdropDevnet) {
    throw new Error(
      `SOLANA_ANCHOR_FAILED: wallet balance ${balance} below SOLANA_MIN_BALANCE_LAMPORTS=${config.minBalanceLamports} and SOLANA_AUTO_AIRDROP_DEVNET=false.`,
    );
  }
  let sig: string | undefined;
  try {
    const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("finalized");
    sig = await connection.requestAirdrop(keypair.publicKey, 1 * LAMPORTS_PER_SOL);
    const conf = await connection.confirmTransaction(
      { signature: sig, blockhash, lastValidBlockHeight },
      "confirmed",
    );
    if (conf.value.err) {
      throw new Error(`airdrop tx failed on-chain: ${JSON.stringify(conf.value.err)}`);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[AProof Devnet Anchor Wallet]");
    console.error(`Public Key: ${keypair.publicKey.toBase58()}`);
    console.error(`Balance: ${balance} lamports`);
    console.error("Airdrop Failed: true");
    console.error(`Airdrop error: ${msg}`);
    if (sig) console.error(`Airdrop tx signature (if any): ${sig}`);
    throw new Error(`SOLANA_ANCHOR_FAILED: devnet airdrop request/confirmation failed: ${msg}`);
  }
  const recheckedBalance = await connection.getBalance(keypair.publicKey, "confirmed");
  if (recheckedBalance < config.minBalanceLamports) {
    console.error("[AProof Devnet Anchor Wallet]");
    console.error(`Public Key: ${keypair.publicKey.toBase58()}`);
    console.error(`Balance after airdrop attempt: ${recheckedBalance} lamports`);
    console.error("Airdrop Failed: true");
    throw new Error(
      `SOLANA_ANCHOR_FAILED: wallet balance remains ${recheckedBalance} after airdrop; requires >=${config.minBalanceLamports}.`,
    );
  }
  return recheckedBalance;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
}

/** Attached when `sendTransaction` returned a signature but confirmation could not be finalized. */
export const APROOF_PARTIAL_TX_SIG = "aproof_partial_tx_signature" as const;
export const APROOF_WALLET_PK = "aproof_wallet_public_key" as const;
export const APROOF_RPC_URL_ERR = "aproof_rpc_url" as const;
export const APROOF_BALANCE_LAMPORTS_ERR = "aproof_balance_lamports" as const;

function attachDevnetErrFields(
  err: Error,
  fields: Partial<Record<typeof APROOF_PARTIAL_TX_SIG, string | null>> &
    Partial<Record<typeof APROOF_WALLET_PK, string>> &
    Partial<Record<typeof APROOF_RPC_URL_ERR, string>> &
    Partial<Record<typeof APROOF_BALANCE_LAMPORTS_ERR, number>>,
): Error {
  Object.assign(err, fields);
  return err;
}

/**
 * Sends a signed legacy transaction and confirms using blockhash + lastValidBlockHeight (non-deprecated path).
 * Builds a fresh `Transaction` on each attempt so signatures are not reused across blockhashes.
 */
async function sendAndConfirmWithBlockhash(
  connection: Connection,
  buildTransaction: (recentBlockhash: string) => Transaction,
  signers: Keypair[],
  maxAttempts = 4,
): Promise<{ signature: string; confirmationStatus: string }> {
  let lastErr: unknown;
  let lastSentSignature: string | undefined;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("finalized");
      const transaction = buildTransaction(blockhash);
      transaction.feePayer = signers[0]!.publicKey;
      const signature = await connection.sendTransaction(transaction, signers, {
        skipPreflight: false,
        preflightCommitment: "confirmed",
        maxRetries: 0,
      });
      lastSentSignature = signature;
      const conf = await connection.confirmTransaction(
        { signature, blockhash, lastValidBlockHeight },
        "confirmed",
      );
      if (conf.value.err) {
        throw new Error(`on-chain err: ${JSON.stringify(conf.value.err)}`);
      }
      return { signature, confirmationStatus: "confirmed" as const };
    } catch (e) {
      lastErr = e;
      if (attempt < maxAttempts) {
        await sleep(400 * attempt);
      }
    }
  }
  const baseMsg = lastErr instanceof Error ? lastErr.message : String(lastErr);
  const message = lastSentSignature
    ? `Solana transaction submitted; confirmation pending or failed: ${baseMsg}`
    : baseMsg;
  const wrapped = new Error(message);
  attachDevnetErrFields(wrapped, { [APROOF_PARTIAL_TX_SIG]: lastSentSignature ?? null });
  throw wrapped;
}

/**
 * Startup diagnostics when ANCHOR_MODE=solana-devnet. Safe to call after the HTTP server is listening.
 */
export async function logDevnetAnchorRuntimeStartup(env: NodeJS.ProcessEnv = process.env): Promise<void> {
  if (resolveAnchorMode(env) !== "solana-devnet") return;
  console.info("[AProof Devnet Anchor Runtime]");
  let config: SolanaDevnetConfig;
  try {
    config = resolveSolanaDevnetConfig(env);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`Anchor Mode: solana-devnet`);
    console.error(`Cluster: ${env.SOLANA_CLUSTER ?? "devnet"}`);
    console.error(`RPC Connectivity: FAILED (config: ${msg})`);
    console.error("Devnet memo anchoring: inactive (fix config to enable)");
    return;
  }
  console.info("Anchor Mode: solana-devnet");
  console.info(`Cluster: ${config.cluster}`);
  console.info(`RPC URL: ${config.rpcUrl}`);
  let keypair: Keypair;
  try {
    keypair = await loadOrCreateAnchorKeypair(config);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`Wallet Public Key: (load failed: ${msg})`);
    console.error("RPC Connectivity: SKIPPED");
    console.error("Devnet memo anchoring: inactive (fix wallet config to enable)");
    return;
  }
  const pk = keypair.publicKey.toBase58();
  console.info(`Wallet Public Key: ${pk}`);
  const connection = new Connection(config.rpcUrl, "confirmed");
  let balance = 0;
  let rpcOk = false;
  try {
    await connection.getLatestBlockhash("finalized");
    rpcOk = true;
  } catch {
    rpcOk = false;
  }
  console.info(`RPC Connectivity: ${rpcOk ? "OK" : "FAILED"}`);
  try {
    balance = await connection.getBalance(keypair.publicKey, "confirmed");
  } catch {
    balance = -1;
  }
  const sol = balance >= 0 ? (balance / LAMPORTS_PER_SOL).toFixed(6) : "unknown";
  console.info(`Wallet Balance: ${sol} SOL (${balance} lamports)`);
  if (balance >= 0 && balance < config.minBalanceLamports) {
    console.warn(
      `[AProof Devnet Anchor Runtime] Balance below SOLANA_MIN_BALANCE_LAMPORTS=${config.minBalanceLamports}; first anchor will attempt auto-airdrop if SOLANA_AUTO_AIRDROP_DEVNET is not false.`,
    );
  }
  /** Airdrops run on anchor submit (`ensureDevnetBalanceLamports`), not at HTTP startup, to avoid duplicate RPC side effects. */
  console.info("Airdrop Attempted: false");
  console.info("Airdrop Success: false");
  console.info("Devnet memo anchoring: active (submit on batch seal)");
}

export async function submitSolanaDevnetMemo(params: {
  config: SolanaDevnetConfig;
  rootHash: string;
  proofCount: number;
  createdAtIso: string;
  identityExtension?: Record<string, unknown> | null;
}): Promise<SolanaAnchorResult> {
  const keypair = await loadOrCreateAnchorKeypair(params.config);
  const walletPk = keypair.publicKey.toBase58();
  if (ANCHOR_DEBUG) {
    console.info(`[anchor] Loaded wallet: ${walletPk}`);
    console.info(`[anchor] Connecting to: ${params.config.rpcUrl}`);
  }
  const connection = new Connection(params.config.rpcUrl, "confirmed");
  let balanceLamports = 0;
  try {
    balanceLamports = await connection.getBalance(keypair.publicKey, "confirmed");
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error(`SOLANA_ANCHOR_FAILED: getBalance failed (${msg}). RPC=${params.config.rpcUrl}`);
  }
  await ensureDevnetBalanceLamports(connection, keypair, params.config);
  balanceLamports = await connection.getBalance(keypair.publicKey, "confirmed");
  const memoPayload = buildCanonicalMemoPayload({
    rootHash: params.rootHash,
    proofCount: params.proofCount,
    createdAtIso: params.createdAtIso,
    identityExtension: params.identityExtension,
  });
  if (ANCHOR_DEBUG) {
    console.info(`[anchor] Submitting Solana Devnet anchor for root: ${params.rootHash}`);
  }
  const memoData = Buffer.from(JSON.stringify(memoPayload), "utf8");
  if (memoData.length > SOLANA_MEMO_DATA_MAX_BYTES) {
    throw new Error(
      `SOLANA_ANCHOR_FAILED: memo payload ${memoData.length} bytes exceeds Memo program limit ${SOLANA_MEMO_DATA_MAX_BYTES}.`,
    );
  }
  const memoInstruction = new TransactionInstruction({
    programId: SOLANA_MEMO_PROGRAM_ID,
    keys: [{ pubkey: keypair.publicKey, isSigner: true, isWritable: false }],
    data: memoData,
  });
  let signature: string | undefined;
  try {
    const { signature: sig, confirmationStatus } = await sendAndConfirmWithBlockhash(
      connection,
      (recentBlockhash) =>
        new Transaction({ recentBlockhash })
          .add(ComputeBudgetProgram.setComputeUnitLimit({ units: MEMO_ANCHOR_COMPUTE_UNIT_LIMIT }))
          .add(memoInstruction),
      [keypair],
    );
    signature = sig;
    if (!signature) {
      throw new Error("sendTransaction returned empty signature");
    }
    let confirmation_status: string = confirmationStatus;
    try {
      const st = await connection.getSignatureStatuses([signature], { searchTransactionHistory: true });
      const c = st.value[0]?.confirmationStatus;
      if (c === "finalized" || c === "confirmed") confirmation_status = c;
    } catch {
      // Keep commitment from confirmTransaction path.
    }
    if (ANCHOR_DEBUG) {
      console.info(`[anchor] TX SIGNATURE: ${signature}`);
    }
    let chain_slot: string | null = null;
    try {
      const tx = await connection.getTransaction(signature, {
        commitment: "confirmed",
        maxSupportedTransactionVersion: 0,
      });
      if (tx?.slot != null) chain_slot = String(tx.slot);
    } catch {
      // Non-fatal: signature and explorer_url remain authoritative.
    }
    return {
      tx_signature: signature,
      wallet_public_key: walletPk,
      confirmation_status,
      explorer_url: buildSolanaExplorerUrl(signature, params.config.explorerBaseUrl, params.config.cluster),
      anchored_at: new Date().toISOString(),
      memo_payload: memoPayload,
      chain_slot,
    };
  } catch (e) {
    const inner = e instanceof Error ? e.message : String(e);
    const partialFromSend =
      e && typeof e === "object" && APROOF_PARTIAL_TX_SIG in e
        ? (e as Record<string, unknown>)[APROOF_PARTIAL_TX_SIG]
        : null;
    const partialSig =
      typeof partialFromSend === "string" && partialFromSend.trim().length > 0
        ? partialFromSend.trim()
        : undefined;
    console.error("[AProof Devnet Anchor] Memo submit/confirm failed");
    console.error(`Wallet Public Key: ${walletPk}`);
    console.error(`Balance (lamports): ${balanceLamports}`);
    console.error(`RPC endpoint: ${params.config.rpcUrl}`);
    console.error(`Tx signature (if any): ${partialSig ?? signature ?? "null"}`);
    console.error(`Confirmation error: ${inner}`);
    const out = new Error(`SOLANA_ANCHOR_FAILED: ${inner}`);
    attachDevnetErrFields(out, {
      [APROOF_PARTIAL_TX_SIG]: partialSig ?? null,
      [APROOF_WALLET_PK]: walletPk,
      [APROOF_RPC_URL_ERR]: params.config.rpcUrl,
      [APROOF_BALANCE_LAMPORTS_ERR]: balanceLamports,
    });
    throw out;
  }
}
