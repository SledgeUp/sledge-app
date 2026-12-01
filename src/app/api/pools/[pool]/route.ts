import { Connection, PublicKey } from "@solana/web3.js";
import { RPC_URL } from "@/lib/sledge/config";
import { sledgeProgram } from "@/lib/sledge/program";
import { fetchPool, fetchPositions } from "@/lib/sledge/read";
import { errorResponse } from "@/lib/sledge/server/http";

/** GET /api/pools/:pool -> { pool, positions } */
export async function GET(_req: Request, { params }: { params: Promise<{ pool: string }> }) {
  try {
    const { pool } = await params;
    const program = sledgeProgram(new Connection(process.env.SOLANA_RPC_URL ?? RPC_URL, "confirmed"));
    const key = new PublicKey(pool);
    const [view, positions] = await Promise.all([fetchPool(program, key), fetchPositions(program, key)]);
    if (!view) return Response.json({ error: "Pool not found" }, { status: 404 });
    return Response.json({ pool: view, positions });
  } catch (e) {
    return errorResponse(e);
  }
}
