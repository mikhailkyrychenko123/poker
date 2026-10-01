import { DatabaseSync } from "node:sqlite";
import type { HandState } from "@poker/engine";
import type { GameResult, TableSettingsInput, Weapon } from "@poker/protocol";

// All persistent state lives in one SQLite file (node:sqlite, no extra install).
// Chips are written at hand boundaries only, so a crash mid-hand naturally
// "refunds" the hand: on restart everyone has what they had before it.

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  is_admin INTEGER NOT NULL DEFAULT 0,
  weapon TEXT NOT NULL DEFAULT 'toyGun',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS auth_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS invites (
  code TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  used_by INTEGER REFERENCES users(id),
  used_at INTEGER
);
CREATE TABLE IF NOT EXISTS games (
  id INTEGER PRIMARY KEY,
  started_at INTEGER NOT NULL,
  ended_at INTEGER
);
CREATE TABLE IF NOT EXISTS game_players (
  game_id INTEGER NOT NULL REFERENCES games(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  starting_chips INTEGER NOT NULL,
  added_chips INTEGER NOT NULL DEFAULT 0,
  chips INTEGER NOT NULL,
  seat INTEGER,
  PRIMARY KEY (game_id, user_id)
);
CREATE TABLE IF NOT EXISTS hands (
  id INTEGER PRIMARY KEY,
  game_id INTEGER NOT NULL REFERENCES games(id),
  number INTEGER NOT NULL,
  dealer_seat INTEGER NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER NOT NULL,
  aborted INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS kv (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

export type UserRow = { id: string; name: string; isAdmin: boolean; weapon: Weapon; createdAt: number };

export type GameMember = {
  userId: string;
  name: string;
  weapon: Weapon;
  startingChips: number;
  addedChips: number;
  chips: number;
  seat: number | null;
};

export type TableMeta = { handNumber: number; dealerSeat: number | null };

export type HandRow = {
  id: number;
  gameId: number;
  number: number;
  dealerSeat: number;
  startedAt: number;
  endedAt: number;
  aborted: boolean;
  state: HandState;
};

const toHand = (r: Row): HandRow => ({
  id: Number(r.id),
  gameId: Number(r.game_id),
  number: Number(r.number),
  dealerSeat: Number(r.dealer_seat),
  startedAt: Number(r.started_at),
  endedAt: Number(r.ended_at),
  aborted: r.aborted === 1,
  state: JSON.parse(String(r.state)) as HandState,
});

type Row = Record<string, string | number | null>;

const toUser = (r: Row): UserRow => ({
  id: String(r.id),
  name: String(r.name),
  isAdmin: r.is_admin === 1,
  weapon: r.weapon as Weapon,
  createdAt: Number(r.created_at),
});

export const nameKey = (name: string) => name.trim().toLocaleLowerCase("ru");

export class Db {
  private db: DatabaseSync;

  /** `path` = SQLite file, or ":memory:" for tests. */
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    this.db.exec(SCHEMA);
  }

  close() {
    this.db.close();
  }

  /** Runs `fn` atomically. */
  transaction<T>(fn: () => T): T {
    this.db.exec("BEGIN");
    try {
      const result = fn();
      this.db.exec("COMMIT");
      return result;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }

  // ---------- users & auth ----------

  countUsers() {
    return Number((this.db.prepare("SELECT COUNT(*) AS n FROM users").get() as Row).n);
  }

  createUser(name: string, passwordHash: string, isAdmin: boolean, now: number): UserRow {
    const { lastInsertRowid } = this.db
      .prepare("INSERT INTO users (name, name_key, password_hash, is_admin, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(name, nameKey(name), passwordHash, isAdmin ? 1 : 0, now);
    return this.user(String(lastInsertRowid))!;
  }

  user(id: string): UserRow | null {
    const row = this.db.prepare("SELECT * FROM users WHERE id = ?").get(Number(id)) as Row | undefined;
    return row ? toUser(row) : null;
  }

  userWithPasswordByName(name: string): (UserRow & { passwordHash: string }) | null {
    const row = this.db.prepare("SELECT * FROM users WHERE name_key = ?").get(nameKey(name)) as Row | undefined;
    return row ? { ...toUser(row), passwordHash: String(row.password_hash) } : null;
  }

  users(): UserRow[] {
    return (this.db.prepare("SELECT * FROM users ORDER BY created_at").all() as Row[]).map(toUser);
  }

  setPassword(userId: string, passwordHash: string) {
    this.db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(passwordHash, Number(userId));
    this.db.prepare("DELETE FROM auth_tokens WHERE user_id = ?").run(Number(userId));
  }

  setWeapon(userId: string, weapon: Weapon) {
    this.db.prepare("UPDATE users SET weapon = ? WHERE id = ?").run(weapon, Number(userId));
  }

  saveToken(tokenHash: string, userId: string, now: number) {
    this.db.prepare("INSERT INTO auth_tokens (token_hash, user_id, created_at) VALUES (?, ?, ?)").run(tokenHash, Number(userId), now);
  }

  userByToken(tokenHash: string): UserRow | null {
    const row = this.db
      .prepare("SELECT u.* FROM auth_tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = ?")
      .get(tokenHash) as Row | undefined;
    return row ? toUser(row) : null;
  }

  deleteToken(tokenHash: string) {
    this.db.prepare("DELETE FROM auth_tokens WHERE token_hash = ?").run(tokenHash);
  }

  // ---------- invites ----------

  createInvite(code: string, now: number) {
    this.db.prepare("INSERT INTO invites (code, created_at) VALUES (?, ?)").run(code, now);
  }

  openInvites(): { code: string; createdAt: number }[] {
    return (this.db.prepare("SELECT code, created_at FROM invites WHERE used_by IS NULL ORDER BY created_at").all() as Row[]).map(
      (r) => ({ code: String(r.code), createdAt: Number(r.created_at) }),
    );
  }

  isInviteOpen(code: string) {
    return !!this.db.prepare("SELECT 1 FROM invites WHERE code = ? AND used_by IS NULL").get(code);
  }

  useInvite(code: string, userId: string, now: number) {
    this.db.prepare("UPDATE invites SET used_by = ?, used_at = ? WHERE code = ?").run(Number(userId), now, code);
  }

  deleteInvite(code: string) {
    this.db.prepare("DELETE FROM invites WHERE code = ? AND used_by IS NULL").run(code);
  }

  // ---------- big games ----------

  activeGame(): { id: number; startedAt: number } | null {
    const row = this.db.prepare("SELECT * FROM games WHERE ended_at IS NULL ORDER BY id DESC LIMIT 1").get() as Row | undefined;
    return row ? { id: Number(row.id), startedAt: Number(row.started_at) } : null;
  }

  startGame(players: { userId: string; chips: number }[], now: number): number {
    return this.transaction(() => {
      const gameId = Number(this.db.prepare("INSERT INTO games (started_at) VALUES (?)").run(now).lastInsertRowid);
      for (const p of players) this.addMember(gameId, p.userId, p.chips);
      return gameId;
    });
  }

  endGame(gameId: number, now: number) {
    this.transaction(() => {
      this.db.prepare("UPDATE games SET ended_at = ? WHERE id = ?").run(now, gameId);
      this.db.prepare("UPDATE game_players SET seat = NULL WHERE game_id = ?").run(gameId);
    });
  }

  addMember(gameId: number, userId: string, chips: number) {
    this.db
      .prepare("INSERT INTO game_players (game_id, user_id, starting_chips, chips) VALUES (?, ?, ?, ?)")
      .run(gameId, Number(userId), chips, chips);
  }

  members(gameId: number): GameMember[] {
    return (
      this.db
        .prepare(
          `SELECT gp.*, u.name, u.weapon FROM game_players gp JOIN users u ON u.id = gp.user_id
           WHERE gp.game_id = ? ORDER BY u.created_at`,
        )
        .all(gameId) as Row[]
    ).map((r) => ({
      userId: String(r.user_id),
      name: String(r.name),
      weapon: r.weapon as Weapon,
      startingChips: Number(r.starting_chips),
      addedChips: Number(r.added_chips),
      chips: Number(r.chips),
      seat: r.seat === null ? null : Number(r.seat),
    }));
  }

  saveMember(gameId: number, m: Pick<GameMember, "userId" | "chips" | "addedChips" | "seat">) {
    this.db
      .prepare("UPDATE game_players SET chips = ?, added_chips = ?, seat = ? WHERE game_id = ? AND user_id = ?")
      .run(m.chips, m.addedChips, m.seat, gameId, Number(m.userId));
  }

  /** Final standings of the most recently finished game. */
  lastResults(): GameResult[] | null {
    const game = this.db.prepare("SELECT id FROM games WHERE ended_at IS NOT NULL ORDER BY ended_at DESC LIMIT 1").get() as
      | Row
      | undefined;
    if (!game) return null;
    return this.members(Number(game.id))
      .map((m) => ({ name: m.name, startingChips: m.startingChips, addedChips: m.addedChips, finalChips: m.chips }))
      .sort((a, b) => b.finalChips - b.startingChips - b.addedChips - (a.finalChips - a.startingChips - a.addedChips));
  }

  // ---------- hands ----------

  recordHand(h: {
    gameId: number;
    number: number;
    dealerSeat: number;
    startedAt: number;
    endedAt: number;
    aborted: boolean;
    state: unknown;
  }) {
    this.db
      .prepare(
        "INSERT INTO hands (game_id, number, dealer_seat, started_at, ended_at, aborted, state) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
      .run(h.gameId, h.number, h.dealerSeat, h.startedAt, h.endedAt, h.aborted ? 1 : 0, JSON.stringify(h.state));
  }

  /** All big games, newest first, with how many hands each has. */
  games(): { id: number; startedAt: number; endedAt: number | null; hands: number }[] {
    return (
      this.db
        .prepare(
          `SELECT g.id, g.started_at, g.ended_at,
             (SELECT COUNT(*) FROM hands h WHERE h.game_id = g.id AND h.aborted = 0) AS hands
           FROM games g ORDER BY g.started_at DESC`,
        )
        .all() as Row[]
    ).map((r) => ({
      id: Number(r.id),
      startedAt: Number(r.started_at),
      endedAt: r.ended_at === null ? null : Number(r.ended_at),
      hands: Number(r.hands),
    }));
  }

  /** Hands oldest first (for statistics); `gameId` null = every game. */
  hands(gameId: number | null, { includeAborted = false } = {}): HandRow[] {
    const where = [gameId === null ? "1 = 1" : "game_id = ?", includeAborted ? "1 = 1" : "aborted = 0"].join(" AND ");
    const args = gameId === null ? [] : [gameId];
    return (this.db.prepare(`SELECT * FROM hands WHERE ${where} ORDER BY id`).all(...args) as Row[]).map(toHand);
  }

  /** A page of hands, newest first, for the history list. */
  handsPage(gameId: number | null, beforeId: number | null, limit: number): HandRow[] {
    const conditions = [gameId === null ? "1 = 1" : "game_id = ?", beforeId === null ? "1 = 1" : "id < ?"];
    const args = [...(gameId === null ? [] : [gameId]), ...(beforeId === null ? [] : [beforeId]), limit];
    return (
      this.db.prepare(`SELECT * FROM hands WHERE ${conditions.join(" AND ")} ORDER BY id DESC LIMIT ?`).all(...args) as Row[]
    ).map(toHand);
  }

  hand(id: number): HandRow | null {
    const row = this.db.prepare("SELECT * FROM hands WHERE id = ?").get(id) as Row | undefined;
    return row ? toHand(row) : null;
  }

  countHands(gameId: number) {
    return Number((this.db.prepare("SELECT COUNT(*) AS n FROM hands WHERE game_id = ?").get(gameId) as Row).n);
  }

  // ---------- small settings ----------

  getJson<T>(key: string): T | null {
    const row = this.db.prepare("SELECT value FROM kv WHERE key = ?").get(key) as Row | undefined;
    return row ? (JSON.parse(String(row.value)) as T) : null;
  }

  setJson(key: string, value: unknown) {
    this.db
      .prepare("INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .run(key, JSON.stringify(value));
  }

  /** Removes big games with all their players and hands (used to drop demo data). */
  deleteGames(gameIds: number[]) {
    this.transaction(() => {
      for (const id of gameIds) {
        this.db.prepare("DELETE FROM hands WHERE game_id = ?").run(id);
        this.db.prepare("DELETE FROM game_players WHERE game_id = ?").run(id);
        this.db.prepare("DELETE FROM games WHERE id = ?").run(id);
      }
    });
  }

  /** Removes accounts that no longer play in any game. */
  deleteUsers(userIds: string[]) {
    this.transaction(() => {
      for (const id of userIds) {
        this.db.prepare("DELETE FROM auth_tokens WHERE user_id = ?").run(Number(id));
        this.db.prepare("DELETE FROM users WHERE id = ? AND id NOT IN (SELECT user_id FROM game_players)").run(Number(id));
      }
    });
  }

  tableSettings(): TableSettingsInput | null {
    return this.getJson<TableSettingsInput>("tableSettings");
  }

  saveTableSettings(settings: TableSettingsInput) {
    this.setJson("tableSettings", settings);
  }

  tableMeta(): TableMeta {
    return this.getJson<TableMeta>("tableMeta") ?? { handNumber: 0, dealerSeat: null };
  }

  saveTableMeta(meta: TableMeta) {
    this.setJson("tableMeta", meta);
  }
}
