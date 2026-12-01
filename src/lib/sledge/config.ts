import { PublicKey } from "@solana/web3.js";
import idl from "./idl.json";

/** Public, client-safe configuration. Server secrets live in server/env.ts. */
export const RPC_URL = process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? "https://api.devnet.solana.com";
export const CLUSTER = (process.env.NEXT_PUBLIC_SOLANA_CLUSTER ?? "devnet") as "devnet" | "localnet" | "mainnet-beta";
export const PROGRAM_ID = new PublicKey(process.env.NEXT_PUBLIC_SLEDGE_PROGRAM_ID ?? idl.address);
export const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

/** Test USDC (6 decimals) minted by the Sledge relayer on devnet. */
export function stakeMint(): PublicKey {
  const v = process.env.NEXT_PUBLIC_SLEDGE_MINT;
  if (!v) throw new Error("NEXT_PUBLIC_SLEDGE_MINT is not set");
  return new PublicKey(v);
}

export const DECIMALS = 6;
export const UNIT = 1_000_000n;

export function explorerTx(sig: string): string {
  const c = CLUSTER === "mainnet-beta" ? "" : CLUSTER === "localnet" ? "?cluster=custom" : `?cluster=${CLUSTER}`;
  return `https://explorer.solana.com/tx/${sig}${c}`;
}

export function explorerAccount(key: string): string {
  const c = CLUSTER === "mainnet-beta" ? "" : CLUSTER === "localnet" ? "?cluster=custom" : `?cluster=${CLUSTER}`;
  return `https://explorer.solana.com/address/${key}${c}`;
}
