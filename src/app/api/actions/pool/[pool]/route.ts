import {
  createActionHeaders,
  type ActionGetResponse,
  type ActionPostRequest,
  type ActionPostResponse,
} from "@solana/actions";
import { Connection, PublicKey } from "@solana/web3.js";
import { APP_URL, CLUSTER, RPC_URL } from "@/lib/sledge/config";
import { formatUsdc, multiplier, parseUsdc } from "@/lib/sledge/math";
import { sledgeProgram } from "@/lib/sledge/program";
import { fetchPool } from "@/lib/sledge/read";
import { BadRequest, errorResponse } from "@/lib/sledge/server/http";
import { faucetTopUp, rateLimit, relayer, sponsoredTransaction } from "@/lib/sledge/server/relayer";

const headers = createActionHeaders({ chainId: CLUSTER === "mainnet-beta" ? "mainnet" : "devnet", actionVersion: "2.4" });

function closesIn(closeAt: number): string {
  const s = closeAt - Math.floor(Date.now() / 1000);
  if (s <= 0) return "closed";
  if (s < 3600) return `closes in ${Math.ceil(s / 60)} min`;
  if (s < 86400) return `closes in ${Math.round(s / 3600)} h`;
  return `closes in ${Math.round(s / 86400)} d`;
}

/** Blink: the pool card with one-tap Yes/No stakes and a custom amount. */
export async function GET(req: Request, { params }: { params: Promise<{ pool: string }> }) {
  try {
    const { pool } = await params;
    const program = sledgeProgram(new Connection(process.env.SOLANA_RPC_URL ?? RPC_URL, "confirmed"));
    const p = await fetchPool(program, new PublicKey(pool));
    if (!p) return Response.json({ message: "Pool not found" }, { status: 404, headers });
    const yes = BigInt(p.yesTotal);
    const no = BigInt(p.noTotal);
    const open = p.status === "open" && p.closeAt > Date.now() / 1000;
    const x = (a: bigint, b: bigint) => {
      const m = multiplier(a, b, p.feeBps);
      return Number.isFinite(m) ? `${m.toFixed(2)}×` : "first in";
    };
    const base = new URL(req.url).origin || APP_URL;
    const href = (side: string, amount: string) => `${base}/api/actions/pool/${pool}?side=${side}&amount=${amount}`;
    const body: ActionGetResponse = {
      type: "action",
      icon: `${base}/api/og/pool/${pool}`,
      title: p.question,
      description:
        `Yes ${formatUsdc(yes, 0)} (${x(yes, no)}) · No ${formatUsdc(no, 0)} (${x(no, yes)}) · ` +
        `${p.yesPeople + p.noPeople} in · ${closesIn(p.closeAt)}. ` +
        `Winners split the losing side. No house. Devnet test USDC; first stake comes with 50 free.`,
      label: open ? "Stake" : "Closed",
      disabled: !open,
      error: open ? undefined : { message: p.status === "final" ? `Settled: ${p.outcome.toUpperCase()}` : "Entries are closed" },
      links: open
        ? {
            actions: [
              { type: "transaction", label: "Yes · 5", href: href("yes", "5") },
              { type: "transaction", label: "No · 5", href: href("no", "5") },
              {
                type: "transaction",
                label: "Back Yes",
                href: href("yes", "{amount}"),
                parameters: [{ name: "amount", label: "Test USDC on Yes", type: "number", required: true }],
              },
              {
                type: "transaction",
                label: "Back No",
                href: href("no", "{amount}"),
                parameters: [{ name: "amount", label: "Test USDC on No", type: "number", required: true }],
              },
            ],
          }
        : undefined,
    };
    return Response.json(body, { headers });
  } catch (e) {
    return errorResponse(e, headers);
  }
}

/** Builds the stake transaction, already signed by the Sledge relayer as fee payer. */
export async function POST(req: Request, { params }: { params: Promise<{ pool: string }> }) {
  try {
    const { pool } = await params;
    const url = new URL(req.url);
    const sideText = url.searchParams.get("side");
    if (sideText !== "yes" && sideText !== "no") throw new BadRequest("Pick Yes or No");
    const amount = parseUsdc(url.searchParams.get("amount") ?? "");
    const { account } = (await req.json()) as ActionPostRequest;
    const owner = new PublicKey(account);
    if (!rateLimit(`blink:${owner.toBase58()}`, 20, 60_000)) throw new BadRequest("Too many requests, slow down");
    const { ix } = relayer();
    const side = sideText === "yes" ? 0 : 1;
    const topUp = await faucetTopUp(owner, amount);
    const transaction = await sponsoredTransaction([...topUp, await ix.stake(new PublicKey(pool), owner, side, amount)]);
    const payload: ActionPostResponse = {
      type: "transaction",
      transaction,
      message: `You backed ${sideText.toUpperCase()} with ${formatUsdc(amount)} test USDC${topUp.length ? " (50 free test USDC included)" : ""}. Talk is cheap.`,
    };
    return Response.json(payload, { headers });
  } catch (e) {
    return errorResponse(e, headers);
  }
}

export function OPTIONS() {
  return new Response(null, { headers });
}
