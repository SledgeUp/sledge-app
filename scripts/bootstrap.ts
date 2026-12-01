/**
 * One-time setup for a cluster: creates the test-USDC mint (relayer is the mint
 * authority, so the app can run a faucet) and initialises the Sledge config.
 *
 *   RPC=https://api.devnet.solana.com \
 *   ADMIN_KEYPAIR=~/.config/solana/id.json RELAYER_KEYPAIR=~/.config/sledge/relayer.json \
 *   pnpm tsx scripts/bootstrap.ts
 *
 * Optional: MINT=<existing mint>, TREASURY=<wallet>, ARBITER=<wallet>.
 */
import { createMint } from "@solana/spl-token";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { configPda } from "../src/lib/sledge/pda";
import { sledgeProgram } from "../src/lib/sledge/program";

const load = (p: string) =>
  Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(p.replace(/^~/, homedir()), "utf8"))));

async function main() {
  const rpc = process.env.RPC ?? "http://127.0.0.1:8899";
  const connection = new Connection(rpc, "confirmed");
  const admin = load(process.env.ADMIN_KEYPAIR ?? "~/.config/solana/id.json");
  const relayer = load(process.env.RELAYER_KEYPAIR ?? "~/.config/sledge/relayer.json");
  const treasury = new PublicKey(process.env.TREASURY ?? admin.publicKey);
  const arbiter = new PublicKey(process.env.ARBITER ?? admin.publicKey);
  const program = sledgeProgram(connection);
  if (!(await connection.getAccountInfo(program.programId))) throw new Error(`Program ${program.programId} not deployed on ${rpc}`);

  const config = configPda();
  let mint: PublicKey;
  const existing = await program.account.config.fetchNullable(config);
  if (existing) {
    mint = existing.mint;
    console.log(`config already initialised (mint ${mint.toBase58()})`);
  } else {
    mint = process.env.MINT
      ? new PublicKey(process.env.MINT)
      : await createMint(connection, admin, relayer.publicKey, null, 6);
    console.log(`test USDC mint: ${mint.toBase58()} (authority ${relayer.publicKey.toBase58()})`);
    const ix = await program.methods
      .initializeConfig(arbiter, treasury)
      .accountsStrict({ admin: admin.publicKey, config, mint, systemProgram: SystemProgram.programId })
      .instruction();
    const sig = await sendAndConfirmTransaction(connection, new Transaction().add(ix), [admin]);
    console.log(`config initialised: ${sig}`);
  }
  console.log("\n# .env.local");
  console.log(`NEXT_PUBLIC_SOLANA_RPC_URL=${rpc}`);
  console.log(`NEXT_PUBLIC_SLEDGE_PROGRAM_ID=${program.programId.toBase58()}`);
  console.log(`NEXT_PUBLIC_SLEDGE_MINT=${mint.toBase58()}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
