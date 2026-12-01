/**
 * End-to-end check of the real API routes against a local validator:
 * create pool -> gasless stakes (first stake mints test USDC in the same tx)
 * -> Blink GET/POST -> resolver proposes -> keeper finalizes and pays out.
 *
 *   APP=http://localhost:3000 RPC=http://127.0.0.1:8899 KEEPER_CRON_SECRET=... pnpm tsx scripts/e2e-local.ts
 */
import { getAccount, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { Connection, Keypair, PublicKey, Transaction } from "@solana/web3.js";

const APP = process.env.APP ?? "http://localhost:3000";
const RPC = process.env.RPC ?? "http://127.0.0.1:8899";
const MINT = new PublicKey(process.env.MINT!);
const connection = new Connection(RPC, "confirmed");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function post(path: string, body: unknown) {
  const res = await fetch(APP + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(`${path}: ${json.error ?? json.message}`);
  return json;
}

/** What a wallet does: verify fee payer is not us, add our signature, send. */
async function signAndSend(b64: string, signer: Keypair) {
  const tx = Transaction.from(Buffer.from(b64, "base64"));
  if (tx.feePayer?.equals(signer.publicKey)) throw new Error("user should not pay fees");
  tx.partialSign(signer);
  const sig = await connection.sendRawTransaction(tx.serialize());
  await connection.confirmTransaction(sig, "confirmed");
  return sig;
}

const balance = async (owner: PublicKey) => {
  try {
    return (await getAccount(connection, getAssociatedTokenAddressSync(MINT, owner))).amount;
  } catch {
    return 0n;
  }
};

async function main() {
  const [host, ana, ben, cat] = [Keypair.generate(), Keypair.generate(), Keypair.generate(), Keypair.generate()];
  for (const k of [host, ana, ben, cat]) {
    if ((await connection.getBalance(k.publicKey)) !== 0) throw new Error("fresh wallets expected");
  }
  console.log("users hold 0 SOL and 0 test USDC");

  const closeAt = Math.floor(Date.now() / 1000) + 40;
  const created = await post("/api/tx/create-pool", { creator: host.publicKey.toBase58(), question: "Will Kohli score 50+ today?", closeAt, objectionSecs: 30 });
  await signAndSend(created.transaction, host);
  const pool = created.pool as string;
  console.log("pool created:", pool);

  for (const [u, side, amount] of [[ana, 0, 12_000_000], [ben, 1, 8_000_000]] as const) {
    const r = await post("/api/tx/stake", { pool, owner: u.publicKey.toBase58(), side, amount: String(amount) });
    await signAndSend(r.transaction, u);
    console.log(`stake ok (faucet in same tx: ${r.faucet}) -> balance ${await balance(u.publicKey)}`);
  }

  const blink = await (await fetch(`${APP}/api/actions/pool/${pool}`)).json();
  console.log("blink:", blink.title, "|", blink.description);
  const act = await post(`/api/actions/pool/${pool}?side=no&amount=4`, { account: cat.publicKey.toBase58() });
  await signAndSend(act.transaction, cat);
  console.log("blink stake ok:", act.message);

  const view = await (await fetch(`${APP}/api/pools/${pool}`)).json();
  console.log(`totals yes=${view.pool.yesTotal} no=${view.pool.noTotal} positions=${view.positions.length}`);

  console.log("waiting for close...");
  while (Math.floor(Date.now() / 1000) <= closeAt + 2) await sleep(1000);
  // Host resolves their own pool (resolver = creator by default).
  const { SledgeIx, sledgeProgram } = await import("../src/lib/sledge/program");
  const relayerKey = new PublicKey(process.env.RELAYER_PUBKEY!);
  const ix = new SledgeIx(sledgeProgram(connection), MINT, relayerKey);
  const proposeIx = await ix.propose(new PublicKey(pool), host.publicKey, "yes");
  const tx = new Transaction().add(proposeIx);
  tx.feePayer = host.publicKey;
  tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
  // The host has no SOL; for the test the airdrop stands in for the relayer route.
  await connection.confirmTransaction(await connection.requestAirdrop(host.publicKey, 10_000_000), "confirmed");
  tx.sign(host);
  await connection.confirmTransaction(await connection.sendRawTransaction(tx.serialize()), "confirmed");
  console.log("proposed YES; waiting out the 30 s objection window...");
  await sleep(33_000);

  const tick = await fetch(`${APP}/api/keeper/tick`, { method: "POST", headers: { authorization: `Bearer ${process.env.KEEPER_CRON_SECRET}` } });
  console.log("keeper:", JSON.stringify(await tick.json()));
  const a = await balance(ana.publicKey);
  const b = await balance(ben.publicKey);
  const c = await balance(cat.publicKey);
  console.log(`balances: ana=${a} ben=${b} cat=${c}`);
  // Ana staked 12 Yes vs 12 No total -> gross 24; faucet gave her 50 -> 62.
  if (a !== 62_000_000n || b !== 42_000_000n || c !== 46_000_000n) throw new Error("unexpected balances");
  console.log("E2E OK");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
