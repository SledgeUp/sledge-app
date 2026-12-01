import { Connection, PublicKey } from "@solana/web3.js";
import { RPC_URL } from "@/lib/sledge/config";
import { sledgeProgram } from "@/lib/sledge/program";
import { fetchAllPools, fetchPositionsByOwner } from "@/lib/sledge/read";
import { errorResponse } from "@/lib/sledge/server/http";

/** GET /api/pools[?owner=<wallet>] -> { pools, positions? } straight from chain. */
export async function GET(req: Request) {
  try {
    const program = sledgeProgram(new Connection(process.env.SOLANA_RPC_URL ?? RPC_URL, "confirmed"));
    const owner = new URL(req.url).searchParams.get("owner");
    const [pools, positions] = await Promise.all([
      fetchAllPools(program),
      owner ? fetchPositionsByOwner(program, new PublicKey(owner)) : Promise.resolve(undefined),
    ]);
    return Response.json({ pools, positions });
  } catch (e) {
    return errorResponse(e);
  }
}
