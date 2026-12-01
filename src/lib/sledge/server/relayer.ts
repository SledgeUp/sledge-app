import "server-only";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createMintToInstruction,
  getAccount,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { stakeMint } from "../config";
import { SledgeIx, sledgeProgram } from "../program";

/**
 * The relayer pays every fee and rent so users never need SOL. On devnet it is
 * also the test-USDC mint authority. Keys come from server-only env vars and
 * are never sent to the browser.
 */
function keypairFromEnv(name: string): Keypair {
  const raw = process.env[name];
  if (!raw) throw new Error(`${name} is not set`);
  const bytes = raw.trim().startsWith("[") ? Uint8Array.from(JSON.parse(raw)) : Buffer.from(raw, "base64");
  return Keypair.fromSecretKey(bytes);
}

let cached: { connection: Connection; relayer: Keypair; ix: SledgeIx } | null = null;

export function relayer() {
  if (!cached) {
    const connection = new Connection(process.env.SOLANA_RPC_URL ?? process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? "https://api.devnet.solana.com", "confirmed");
    const kp = keypairFromEnv("RELAYER_SECRET_KEY");
    cached = { connection, relayer: kp, ix: new SledgeIx(sledgeProgram(connection), stakeMint(), kp.publicKey) };
  }
  return cached;
}

export function keeperKey(): Keypair {
  return process.env.KEEPER_SECRET_KEY ? keypairFromEnv("KEEPER_SECRET_KEY") : relayer().relayer;
}

/** Test USDC granted to a wallet the first time it needs it. */
export const FAUCET_AMOUNT = 50_000_000n;

/**
 * If `owner` holds less than `needed` test USDC, return instructions that create
 * their token account (idempotent) and mint them the faucet amount. Devnet only.
 */
export async function faucetTopUp(owner: PublicKey, needed: bigint): Promise<TransactionInstruction[]> {
  const { connection, relayer: r } = relayer();
  const mint = stakeMint();
  const ataAddr = getAssociatedTokenAddressSync(mint, owner, true);
  let balance = 0n;
  try {
    balance = (await getAccount(connection, ataAddr)).amount;
  } catch {
    balance = 0n;
  }
  if (balance >= needed) return [];
  const amount = needed > FAUCET_AMOUNT ? needed : FAUCET_AMOUNT;
  return [
    createAssociatedTokenAccountIdempotentInstruction(r.publicKey, ataAddr, owner, mint),
    createMintToInstruction(mint, ataAddr, r.publicKey, amount),
  ];
}

/**
 * Build a transaction with the relayer as fee payer and partially sign it. The
 * user's wallet adds its signature and submits. Because the relayer signs first,
 * any change to the message invalidates the relayer signature.
 */
export async function sponsoredTransaction(ixs: TransactionInstruction[], extraSigners: Keypair[] = []): Promise<string> {
  const { connection, relayer: r } = relayer();
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: r.publicKey, blockhash, lastValidBlockHeight });
  tx.add(ComputeBudgetProgram.setComputeUnitLimit({ units: 300_000 }), ...ixs);
  tx.partialSign(r, ...extraSigners);
  return tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");
}

/** Build, sign and send a transaction the relayer can complete alone (cranks, faucet). */
export async function relayerSend(ixs: TransactionInstruction[], extraSigners: Keypair[] = []): Promise<string> {
  const { connection, relayer: r } = relayer();
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: r.publicKey, blockhash, lastValidBlockHeight });
  tx.add(ComputeBudgetProgram.setComputeUnitLimit({ units: 300_000 }), ...ixs);
  tx.sign(r, ...extraSigners);
  const sig = await connection.sendRawTransaction(tx.serialize());
  await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
  return sig;
}

/** Tiny in-memory rate limiter (per server instance) for relayer-funded routes. */
const hits = new Map<string, number[]>();
export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) return false;
  list.push(now);
  hits.set(key, list);
  return true;
}
