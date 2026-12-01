# Sledge App

> **Archived on 2 Dec 2026.** The server routes (relayer, faucet, Blinks, keeper) moved to [sledge-backend](https://github.com/SledgeUp/sledge-backend), and the web app to [sledge-frontend](https://github.com/SledgeUp/sledge-frontend). The Solana program is [sledge-svm](https://github.com/SledgeUp/sledge-svm). Push new work there.

**Talk is cheap. Sledge with stakes.**

Sledge is a web app and set of Solana Actions for friend-group prediction pools on cricket and football. Someone creates a Yes/No question and drops it in the group chat as a Blink. Friends stake test USDC straight from the link without needing any SOL. After the match the host proposes the result, friends get an objection window, and the keeper pays the winners automatically.

The on-chain program lives in [SledgeUp/sledge-svm](https://github.com/SledgeUp/sledge-svm).

## How it fits together

```
 group chat / X ──► Blink (/api/actions/pool/:pool) ──┐
 web app ─────────► /api/tx/stake, /api/tx/create-pool ├─► relayer signs as fee payer ─► user wallet signs ─► Solana
                                                       │   (first stake also mints 50 test USDC in the same tx)
 Supabase Cron ───► /api/keeper/tick ──────────────────┘   finalize · void silent pools · pay every position ·
                                                            collect fees · sweep rounding
```

| Route | What it does |
|---|---|
| `POST /api/tx/create-pool` | Returns a create-pool transaction pre-signed by the relayer. The creator resolves their own pool by default. |
| `POST /api/tx/stake` | Returns a stake transaction pre-signed by the relayer. If the wallet has no test USDC, the same transaction creates its token account and mints 50. |
| `POST /api/faucet` | Tops a wallet up to 50 test USDC (devnet, rate-limited). |
| `GET /api/pools[?owner=]` and `GET /api/pools/:pool` | Pools and positions, read straight from chain. |
| `GET /actions.json` | Blink URL rules: `/pool/*` maps to `/api/actions/pool/*`. |
| `GET/POST /api/actions/pool/:pool` | The Blink: the question, live split and multipliers, "Yes · 5", "No · 5", and a custom amount. POST returns the sponsored stake transaction. |
| `GET /api/og/pool/:pool` | A live 800×800 card (question plus Yes/No bar), used as the Blink icon and share image. |
| `POST /api/keeper/tick` | Permissionless cranks, behind a bearer secret. |

**Security model:**
- The relayer signs **first**, so a wallet cannot alter the message without invalidating that signature.
- The program pays out only to position owners.
- Keys live in server-only env vars.
- Relayer-funded routes are rate-limited per wallet.

## Run locally (no devnet SOL needed)

```sh
pnpm install
# terminal 1: local validator with the program preloaded
solana-test-validator --reset --upgradeable-program 6r2eQFQed2DD9PzfgQ3cf5SUkQC5JS4tsfgLw1xkaQR3 ../sledge-protocol/target/deploy/sledge.so $(solana address)
# fund keys, create the test-USDC mint and the config
solana airdrop 100 --url localhost && solana airdrop 100 <relayer pubkey> --url localhost
RPC=http://127.0.0.1:8899 RELAYER_KEYPAIR=~/.config/sledge/relayer.json pnpm tsx scripts/bootstrap.ts
cp .env.example .env.local   # fill in the values printed above and the relayer key
pnpm dev --port 3300
# full flow through the real routes: create → gasless stakes → Blink stake → propose → keeper pays out
set -a; . ./.env.local; set +a
APP=http://localhost:3300 MINT=$NEXT_PUBLIC_SLEDGE_MINT RELAYER_PUBKEY=<relayer pubkey> pnpm tsx scripts/e2e-local.ts
```

`scripts/sync-idl.sh` refreshes `src/lib/sledge/idl.json` and the generated types from the protocol repo.

## Status

- **Done:** server side. That covers the SDK (PDAs, instruction builders, bigint payout maths, chain readers), the gasless relayer and faucet, the Blink endpoints with a live card, and the keeper cranks. All of it is verified end to end on a local validator.
- **In progress:** the consumer UI (groups, create wizard, pool page, live match room, competitions), wallet connect (Phantom, Solflare), Supabase sign-in, and live-pool spawning from sports data.

## Built during the hackathon

This repository was created during the Solana Perps & Prediction Markets hackathon. Open-source components: Next.js 16, `@anchor-lang/core`, `@solana/web3.js`, `@solana/spl-token`, `@solana/actions`, Solana wallet-adapter.

Devnet only, with test USDC.
