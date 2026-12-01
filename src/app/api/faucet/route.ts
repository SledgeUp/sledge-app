import { errorResponse, pubkey, BadRequest } from "@/lib/sledge/server/http";
import { FAUCET_AMOUNT, faucetTopUp, rateLimit, relayerSend } from "@/lib/sledge/server/relayer";

/** POST { owner } -> { signature | null }. Tops a wallet up to 50 test USDC (devnet only). */
export async function POST(req: Request) {
  try {
    const { owner: raw } = await req.json();
    const owner = pubkey(raw, "owner");
    if (!rateLimit(`faucet:${owner.toBase58()}`, 3, 86_400_000)) throw new BadRequest("Faucet limit reached for today");
    const ixs = await faucetTopUp(owner, FAUCET_AMOUNT);
    if (ixs.length === 0) return Response.json({ signature: null, message: "You already have test USDC" });
    const signature = await relayerSend(ixs);
    return Response.json({ signature });
  } catch (e) {
    return errorResponse(e);
  }
}
