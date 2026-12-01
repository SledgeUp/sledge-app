import { BN, Program, type Provider } from "@anchor-lang/core";
import { ASSOCIATED_TOKEN_PROGRAM_ID, TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { Connection, PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";
import idl from "./idl.json";
import type { Sledge } from "./idl-types";
import { configPda, entryPda, poolPda, positionPda, vaultPda } from "./pda";

export type { Sledge };

/** Read/build-only program client (no wallet needed: transactions are signed elsewhere). */
export function sledgeProgram(connection: Connection): Program<Sledge> {
  return new Program<Sledge>(idl as Sledge, { connection } as Provider);
}

export type Outcome = "yes" | "no" | "void";
const outcomeArg = (o: Outcome) => ({ [o]: {} }) as never;
const ata = (owner: PublicKey, mint: PublicKey) => getAssociatedTokenAddressSync(mint, owner, true);

export type CreatePoolInput = {
  creator: PublicKey;
  resolver: PublicKey;
  nonce: bigint;
  kind: "standard" | "live";
  question: string;
  groupId?: Uint8Array; // 16 bytes
  matchId?: bigint;
  closeAt: number; // unix seconds
  objectionSecs: number;
  resolveWindowSecs: number;
  feeBps?: number;
  creatorShareBps?: number;
  minStake: bigint;
  maxStake: bigint;
  minPeoplePerSide?: number;
};

/** Every builder takes the relayer as `payer`: users never need SOL. */
export class SledgeIx {
  constructor(
    readonly program: Program<Sledge>,
    readonly mint: PublicKey,
    readonly payer: PublicKey,
  ) {}

  createPool(i: CreatePoolInput): Promise<TransactionInstruction> {
    const pool = poolPda(i.creator, i.nonce);
    return this.program.methods
      .createPool({
        nonce: new BN(i.nonce.toString()),
        kind: { [i.kind]: {} } as never,
        question: i.question,
        groupId: Array.from(i.groupId ?? new Uint8Array(16)),
        matchId: new BN((i.matchId ?? 0n).toString()),
        closeAt: new BN(i.closeAt),
        objectionSecs: i.objectionSecs,
        resolveWindowSecs: i.resolveWindowSecs,
        feeBps: i.feeBps ?? 0,
        creatorShareBps: i.creatorShareBps ?? 0,
        minStake: new BN(i.minStake.toString()),
        maxStake: new BN(i.maxStake.toString()),
        minPeoplePerSide: i.minPeoplePerSide ?? 1,
        resolver: i.resolver,
      })
      .accountsStrict({
        payer: this.payer,
        creator: i.creator,
        config: configPda(),
        pool,
        vault: vaultPda(pool),
        mint: this.mint,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
  }

  stake(pool: PublicKey, owner: PublicKey, side: 0 | 1, amount: bigint): Promise<TransactionInstruction> {
    return this.program.methods
      .stake(side, new BN(amount.toString()))
      .accountsStrict({
        payer: this.payer,
        owner,
        config: configPda(),
        pool,
        position: positionPda(pool, owner, side),
        ownerToken: ata(owner, this.mint),
        vault: vaultPda(pool),
        mint: this.mint,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
  }

  propose(pool: PublicKey, resolver: PublicKey, outcome: Outcome): Promise<TransactionInstruction> {
    return this.program.methods.proposeOutcome(outcomeArg(outcome)).accountsStrict({ resolver, pool }).instruction();
  }

  object(pool: PublicKey, objector: PublicKey, side: 0 | 1): Promise<TransactionInstruction> {
    return this.program.methods
      .object()
      .accountsStrict({ objector, pool, position: positionPda(pool, objector, side) })
      .instruction();
  }

  arbitrate(pool: PublicKey, arbiter: PublicKey, outcome: Outcome): Promise<TransactionInstruction> {
    return this.program.methods
      .arbitrate(outcomeArg(outcome))
      .accountsStrict({ arbiter, config: configPda(), pool })
      .instruction();
  }

  finalize(pool: PublicKey): Promise<TransactionInstruction> {
    return this.program.methods.finalize().accountsStrict({ pool }).instruction();
  }

  claim(pool: PublicKey, owner: PublicKey, side: 0 | 1, rentReceiver: PublicKey): Promise<TransactionInstruction> {
    return this.program.methods
      .claim()
      .accountsStrict({
        payer: this.payer,
        owner,
        config: configPda(),
        pool,
        position: positionPda(pool, owner, side),
        rentReceiver,
        ownerToken: ata(owner, this.mint),
        vault: vaultPda(pool),
        mint: this.mint,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
  }

  collectFees(pool: PublicKey, creator: PublicKey, treasury: PublicKey): Promise<TransactionInstruction> {
    return this.program.methods
      .collectFees()
      .accountsStrict({
        payer: this.payer,
        config: configPda(),
        pool,
        vault: vaultPda(pool),
        creator,
        creatorToken: ata(creator, this.mint),
        treasury,
        treasuryToken: ata(treasury, this.mint),
        mint: this.mint,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
  }

  sweep(pool: PublicKey, treasury: PublicKey): Promise<TransactionInstruction> {
    return this.program.methods
      .sweep()
      .accountsStrict({
        payer: this.payer,
        config: configPda(),
        pool,
        vault: vaultPda(pool),
        treasury,
        treasuryToken: ata(treasury, this.mint),
        mint: this.mint,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
  }

  // ----------------------------------------------------------- contests

  fundEntry(contest: PublicKey, entryLeader: PublicKey, member: PublicKey, hasTokenAccount: boolean): Promise<TransactionInstruction> {
    return this.program.methods
      .fundEntry()
      .accountsStrict({
        member,
        config: configPda(),
        contest,
        entry: entryPda(contest, entryLeader),
        memberToken: hasTokenAccount ? ata(member, this.mint) : null,
        vault: vaultPda(contest),
        mint: this.mint,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .instruction();
  }
}

export { poolPda, positionPda, vaultPda, configPda };
