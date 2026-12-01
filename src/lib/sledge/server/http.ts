import "server-only";
import { PublicKey } from "@solana/web3.js";

export class BadRequest extends Error {}

export function pubkey(v: unknown, name: string): PublicKey {
  if (typeof v !== "string") throw new BadRequest(`${name} is required`);
  try {
    return new PublicKey(v);
  } catch {
    throw new BadRequest(`${name} is not a valid address`);
  }
}

export function minor(v: unknown, name: string): bigint {
  if (typeof v !== "string" && typeof v !== "number") throw new BadRequest(`${name} is required`);
  const s = String(v);
  if (!/^\d+$/.test(s)) throw new BadRequest(`${name} must be an integer amount in minor units`);
  return BigInt(s);
}

export function errorResponse(e: unknown, headers?: HeadersInit): Response {
  const status = e instanceof BadRequest ? 400 : 500;
  const raw = e instanceof Error ? e.message : String(e);
  // Surface Anchor error messages ("Error Message: ...") without the noise.
  const message = raw.match(/Error Message: ([^.]+)/)?.[1] ?? raw;
  if (status === 500) console.error(e);
  return Response.json({ error: message, message }, { status, headers });
}
