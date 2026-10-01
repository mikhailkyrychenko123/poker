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
- Two table layouts on fixed design canvases (`components/table/layout.ts`): DESKTOP 1280×800 (log + action panel on the canvas) and PORTRAIT 400×580 for upright phones/tablets (action panel in a bottom bar, chat in a drawer, menu in the header). Picked by `usePortrait()`.
- The user's live game runs via `start.cmd` on ports 3000/3001 and builds/serves `apps/web/.next-prod` (`NEXT_DIST_DIR`), so dev builds in `.next` are safe; just don't occupy those ports. For development use the `web-alt` (3100) + `server-test` (3101, temp DB) configs in `.claude/launch.json`.
- Internet access (stage 5, no domain): `start.cmd` → `scripts/start.mjs` runs Caddy (`tools/caddy/caddy.exe`, not in git) on :443 with a Let's Encrypt IP certificate (shortlived profile) and :80 for the LAN; the site and game server bind 127.0.0.1 and are reached only through Caddy (`/api`, `/socket.io` → 3001, rest → 3000; `NEXT_PUBLIC_SAME_ORIGIN=1`). Addresses come from `poker.config.json` (not in git). Router forwards only TCP 443. Firewall rules: `firewall-setup.cmd` / `scripts/firewall.ps1` (keep it UTF-8 with BOM for PowerShell 5.1). Closing start.cmd must leave nothing listening.
- Before writing Next.js code read `apps/web/AGENTS.md`.
- Checks: `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`.
