import { errorResponse, minor, pubkey, BadRequest } from "@/lib/sledge/server/http";
import { faucetTopUp, rateLimit, relayer, sponsoredTransaction } from "@/lib/sledge/server/relayer";

/**
 * POST { pool, owner, side: 0|1, amount } -> { transaction }
 * Returns a transaction the relayer has already signed as fee payer. If the
 * wallet has no test USDC yet, the same transaction mints its first 50.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const pool = pubkey(body.pool, "pool");
    const owner = pubkey(body.owner, "owner");
    const side = Number(body.side);
    if (side !== 0 && side !== 1) throw new BadRequest("side must be 0 (Yes) or 1 (No)");
    const amount = minor(body.amount, "amount");
    if (!rateLimit(`stake:${owner.toBase58()}`, 20, 60_000)) throw new BadRequest("Too many requests, slow down");

    const { ix } = relayer();
    const topUp = await faucetTopUp(owner, amount);
    const stake = await ix.stake(pool, owner, side as 0 | 1, amount);
    const transaction = await sponsoredTransaction([...topUp, stake]);
    return Response.json({ transaction, faucet: topUp.length > 0 });
  } catch (e) {
    return errorResponse(e);
  }
}
