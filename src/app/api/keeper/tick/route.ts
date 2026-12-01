import { PublicKey } from "@solana/web3.js";
import { configPda } from "@/lib/sledge/pda";
import { fetchAllPools, fetchPool, fetchPositions } from "@/lib/sledge/read";
import { errorResponse } from "@/lib/sledge/server/http";
import { relayer, relayerSend } from "@/lib/sledge/server/relayer";

export const maxDuration = 60;

/**
 * Permissionless cranks, run on a schedule (Supabase Cron -> POST with the
 * shared secret). Finalizes pools whose objection window has passed, voids
 * pools whose resolver went silent, pays every position automatically,
 * collects fees and sweeps rounding. Live-pool spawning hooks in here too.
 */
export async function POST(req: Request) {
  const secret = process.env.KEEPER_CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const { ix } = relayer();
    const program = ix.program;
    const now = Math.floor(Date.now() / 1000);
    const config = await program.account.config.fetch(configPda());
    const done: string[] = [];
    const failed: string[] = [];
    const run = async (label: string, build: () => Promise<Parameters<typeof relayerSend>[0]>) => {
      try {
        await relayerSend(await build());
        done.push(label);
      } catch (e) {
        failed.push(`${label}: ${e instanceof Error ? e.message.slice(0, 120) : e}`);
      }
    };

    const pools = await fetchAllPools(program);
    let budget = 25; // transactions per tick
    for (const p of pools) {
      if (budget <= 0) break;
      const pool = new PublicKey(p.address);
      if ((p.status === "proposed" && now >= p.proposedAt + p.objectionSecs) || (p.status === "open" && now > p.resolveBy)) {
        budget--;
        await run(`finalize ${p.address}`, async () => [await ix.finalize(pool)]);
        const fresh = await fetchPool(program, pool);
        if (fresh) Object.assign(p, fresh);
      }
      if (p.status !== "final" || p.swept) continue;

      const positions = await fetchPositions(program, pool);
      for (const pos of positions) {
        if (budget-- <= 0) break;
        await run(`claim ${pos.address}`, async () => [
          await ix.claim(pool, new PublicKey(pos.owner), pos.side, new PublicKey(pos.rentPayer)),
        ]);
      }
      // Zero-fee and refunded pools are marked collected at finalize; p may predate that.
      if (!p.feesCollected && p.fee !== "0" && p.settlement === "settled" && budget-- > 0) {
        await run(`fees ${p.address}`, async () => [await ix.collectFees(pool, new PublicKey(p.creator), config.treasury)]);
      }
      if (positions.length === 0 && budget-- > 0) {
        await run(`sweep ${p.address}`, async () => [await ix.sweep(pool, config.treasury)]);
      }
    }
    return Response.json({ ok: true, done, failed });
  } catch (e) {
    return errorResponse(e);
  }
}
