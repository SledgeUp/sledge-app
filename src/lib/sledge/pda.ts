import { PublicKey } from "@solana/web3.js";
import { PROGRAM_ID } from "./config";

const enc = (s: string) => Buffer.from(s);
const u64 = (n: bigint) => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(n);
  return b;
};

export const configPda = () => PublicKey.findProgramAddressSync([enc("config")], PROGRAM_ID)[0];

export const poolPda = (creator: PublicKey, nonce: bigint) =>
  PublicKey.findProgramAddressSync([enc("pool"), creator.toBuffer(), u64(nonce)], PROGRAM_ID)[0];

export const vaultPda = (owner: PublicKey) =>
  PublicKey.findProgramAddressSync([enc("vault"), owner.toBuffer()], PROGRAM_ID)[0];

/** side: 0 = Yes, 1 = No */
export const positionPda = (pool: PublicKey, owner: PublicKey, side: 0 | 1) =>
  PublicKey.findProgramAddressSync([enc("position"), pool.toBuffer(), owner.toBuffer(), Buffer.from([side])], PROGRAM_ID)[0];

export const contestPda = (creator: PublicKey, nonce: bigint) =>
  PublicKey.findProgramAddressSync([enc("contest"), creator.toBuffer(), u64(nonce)], PROGRAM_ID)[0];

export const entryPda = (contest: PublicKey, leader: PublicKey) =>
  PublicKey.findProgramAddressSync([enc("entry"), contest.toBuffer(), leader.toBuffer()], PROGRAM_ID)[0];

/** A fresh pool/contest nonce: millisecond time plus random low bits. */
export function newNonce(): bigint {
  return (BigInt(Date.now()) << 12n) | BigInt(Math.floor(Math.random() * 4096));
}
