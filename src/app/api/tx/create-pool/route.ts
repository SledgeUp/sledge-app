import { newNonce, poolPda } from "@/lib/sledge/pda";
import { BadRequest, errorResponse, pubkey } from "@/lib/sledge/server/http";
import { rateLimit, relayer, sponsoredTransaction } from "@/lib/sledge/server/relayer";

const USDC = 1_000_000n;

/**
 * POST { creator, question, closeAt, groupId?, matchId?, minStake?, maxStake?,
 *        objectionSecs?, resolver?, feeBps? } -> { transaction, pool }
 * The creator resolves their own pool by default (host resolution with an
 * objection window); pass `resolver` to delegate.
 */
export async function POST(req: Request) {
  try {
    const b = await req.json();
    const creator = pubkey(b.creator, "creator");
    const question = String(b.question ?? "").trim();
    if (!question || Buffer.byteLength(question) > 160) throw new BadRequest("Question must be 1–160 characters");
    const closeAt = Number(b.closeAt);
    if (!Number.isFinite(closeAt) || closeAt <= Date.now() / 1000 + 30) throw new BadRequest("Close time must be at least 30 seconds away");
    if (!rateLimit(`create:${creator.toBase58()}`, 10, 3_600_000)) throw new BadRequest("Pool limit reached, try again later");

    const groupHex = typeof b.groupId === "string" ? b.groupId.replace(/-/g, "") : "";
    const groupId = /^[0-9a-f]{32}$/i.test(groupHex) ? Uint8Array.from(Buffer.from(groupHex, "hex")) : new Uint8Array(16);
    const nonce = newNonce();
    const { ix } = relayer();
    const create = await ix.createPool({
      creator,
      resolver: b.resolver ? pubkey(b.resolver, "resolver") : creator,
      nonce,
      kind: "standard",
      question,
      groupId,
      matchId: BigInt(Number(b.matchId) || 0),
      closeAt: Math.floor(closeAt),
      objectionSecs: Math.min(Math.max(Number(b.objectionSecs) || 3600, 30), 7 * 86400),
      resolveWindowSecs: 2 * 86400,
      feeBps: Math.min(Math.max(Number(b.feeBps) || 0, 0), 1000),
      creatorShareBps: 0,
      minStake: BigInt(b.minStake ?? USDC),
      maxStake: BigInt(b.maxStake ?? 100n * USDC),
    });
    const transaction = await sponsoredTransaction([create]);
    return Response.json({ transaction, pool: poolPda(creator, nonce).toBase58() });
  } catch (e) {
    return errorResponse(e);
  }
}
