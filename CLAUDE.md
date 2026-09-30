# Poker — project notes

Private Texas Hold'em for friends, virtual chips only. Self-hosted on this Windows PC.

- pnpm monorepo: `apps/web` (Next.js 16, App Router, Tailwind 4), `packages/engine` (TS sources, consumed via `transpilePackages`).
- The server is the single source of truth: clients never receive other players' hole cards before showdown.
- Table settings (blinds, ante, buy-in, seats, turn timer) are data, configured from the admin panel — never hard-code them.
- Every hand and action will be persisted (PostgreSQL) — statistics are derived from that log.
- UI is PokerStars-inspired but uses our own assets/branding.
- Machine limits: 8 GB RAM, Docker/WSL unavailable (virtualization off) — install services natively on Windows. C: is nearly full; keep data on D:.
- Before writing Next.js code read `apps/web/AGENTS.md`.
- Checks: `pnpm typecheck`, `pnpm lint`, `pnpm build`.
