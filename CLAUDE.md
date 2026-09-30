# Poker — project notes

Private Texas Hold'em for friends, virtual chips only. Self-hosted on this Windows PC.

- pnpm monorepo: `apps/web` (Next.js 16, App Router, Tailwind 4, port 3000), `apps/server` (Socket.IO game server via tsx, port 3001), `packages/engine` (rules, pure functions), `packages/protocol` (TableView + socket event types). Packages ship TS sources (`transpilePackages` in web, tsx in server).
- Server builds a per-viewer `TableView` (`apps/server/src/view.ts`); never send hidden cards to a client.
- Accounts: invite-only, first user = admin. Token in localStorage, sent as `Authorization: Bearer` to `/api/*` and in the socket handshake. Admin commands are `admin:*` socket events; the role is re-checked on every call.
- Persistence: SQLite via built-in `node:sqlite` (`apps/server/src/db.ts`, file `data/poker.db`) — chosen over PostgreSQL to spare RAM. Chips are written only at hand boundaries, so an aborted hand (admin reset, crash, restart) refunds itself. A "big game" (`games`/`game_players`) holds every player's chips.
- The running game server holds real friends' data: never register test users on it — test against a server started with `DATA_DIR=<temp dir>`.
- The server is the single source of truth: clients never receive other players' hole cards before showdown.
- Table settings (blinds, ante, buy-in, seats, turn timer) are data, configured from the admin panel — never hard-code them.
- Every finished or aborted hand is stored with its full engine state (`hands` table) — statistics are derived from it.
- UI is PokerStars-inspired but uses our own assets/branding.
- Machine limits: 8 GB RAM, Docker/WSL unavailable (virtualization off) — install services natively on Windows. C: is nearly full; keep data on D:.
- Before writing Next.js code read `apps/web/AGENTS.md`.
- Checks: `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`.
