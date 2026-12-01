import type { Program } from "@anchor-lang/core";
import { PublicKey } from "@solana/web3.js";
import type { Sledge } from "./idl-types";

/** JSON-safe pool view (amounts are minor-unit strings). */
export type PoolView = {
  address: string;
  creator: string;
  resolver: string;
  kind: "standard" | "live";
  question: string;
  groupId: string;
  matchId: string;
  createdAt: number;
  closeAt: number;
  objectionSecs: number;
  resolveBy: number;
  feeBps: number;
  creatorShareBps: number;
  minStake: string;
  maxStake: string;
  minPeoplePerSide: number;
  yesTotal: string;
  noTotal: string;
  yesPeople: number;
  noPeople: number;
  status: "open" | "proposed" | "disputed" | "final";
  proposed: "pending" | "yes" | "no" | "void";
  proposedAt: number;
  outcome: "pending" | "yes" | "no" | "void";
  settlement: "pending" | "settled" | "refundVoid" | "refundOneSided" | "refundMinimumNotMet";
  finalizedAt: number;
  fee: string;
  feesCollected: boolean;
  claimedPeople: number;
  paidOut: string;
  swept: boolean;
};

export type PositionView = {
  address: string;
  pool: string;
  owner: string;
  side: 0 | 1;
  stake: string;
  entries: number;
  rentPayer: string;
};

const variant = (v: object) => Object.keys(v)[0] as never;
const hex = (b: number[]) => Buffer.from(b).toString("hex");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toPoolView(address: PublicKey, p: any): PoolView {
  return {
    address: address.toBase58(),
    creator: p.creator.toBase58(),
    resolver: p.resolver.toBase58(),
    kind: variant(p.kind),
    question: p.question,
    groupId: hex(p.groupId),
    matchId: p.matchId.toString(),
    createdAt: p.createdAt.toNumber(),
    closeAt: p.closeAt.toNumber(),
    objectionSecs: p.objectionSecs,
    resolveBy: p.resolveBy.toNumber(),
    feeBps: p.feeBps,
    creatorShareBps: p.creatorShareBps,
    minStake: p.minStake.toString(),
    maxStake: p.maxStake.toString(),
    minPeoplePerSide: p.minPeoplePerSide,
    yesTotal: p.yesTotal.toString(),
    noTotal: p.noTotal.toString(),
    yesPeople: p.yesPeople,
    noPeople: p.noPeople,
    status: variant(p.status),
    proposed: variant(p.proposed),
    proposedAt: p.proposedAt.toNumber(),
    outcome: variant(p.outcome),
    settlement: variant(p.settlement),
    finalizedAt: p.finalizedAt.toNumber(),
    fee: p.fee.toString(),
    feesCollected: p.feesCollected,
    claimedPeople: p.claimedPeople,
    paidOut: p.paidOut.toString(),
    swept: p.swept,
  };
}

export async function fetchPool(program: Program<Sledge>, address: PublicKey): Promise<PoolView | null> {
  const p = await program.account.pool.fetchNullable(address);
  return p ? toPoolView(address, p) : null;
}

export async function fetchAllPools(program: Program<Sledge>): Promise<PoolView[]> {
  const all = await program.account.pool.all();
  return all.map((a) => toPoolView(a.publicKey, a.account)).sort((a, b) => b.createdAt - a.createdAt);
}

/** Positions of one pool (memcmp on the `pool` field right after the 8-byte discriminator). */
export async function fetchPositions(program: Program<Sledge>, pool: PublicKey): Promise<PositionView[]> {
  const rows = await program.account.position.all([{ memcmp: { offset: 8, bytes: pool.toBase58() } }]);
  return rows.map(({ publicKey, account }) => ({
    address: publicKey.toBase58(),
    pool: account.pool.toBase58(),
    owner: account.owner.toBase58(),
    side: (variant(account.side) === ("yes" as never) ? 0 : 1) as 0 | 1,
    stake: account.stake.toString(),
    entries: account.entries,
    rentPayer: account.rentPayer.toBase58(),
  }));
}

/** Positions held by one wallet (memcmp on `owner`, after discriminator + pool). */
export async function fetchPositionsByOwner(program: Program<Sledge>, owner: PublicKey): Promise<PositionView[]> {
  const rows = await program.account.position.all([{ memcmp: { offset: 8 + 32, bytes: owner.toBase58() } }]);
  return rows.map(({ publicKey, account }) => ({
    address: publicKey.toBase58(),
    pool: account.pool.toBase58(),
    owner: account.owner.toBase58(),
    side: (variant(account.side) === ("yes" as never) ? 0 : 1) as 0 | 1,
    stake: account.stake.toString(),
    entries: account.entries,
    rentPayer: account.rentPayer.toBase58(),
  }));
}
