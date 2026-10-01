"use client";

import { type AuthResponse, GAME_SERVER_PORT, type ServerStatus, type User } from "@poker/protocol";

// The login token lives in localStorage: every tab of this browser is the same player.
const TOKEN_KEY = "poker.auth";

export function gameServerUrl() {
  // Behind Caddy (start.cmd) the game server shares the site's address: /api and /socket.io are proxied.
  if (process.env.NEXT_PUBLIC_SAME_ORIGIN === "1") return location.origin;
  return process.env.NEXT_PUBLIC_GAME_SERVER_URL ?? `${location.protocol}//${location.hostname}:${GAME_SERVER_PORT}`;
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // storage blocked: the user will have to log in again next time
  }
}

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<Result<T>> {
  try {
    const token = getToken();
    const res = await fetch(`${gameServerUrl()}${path}`, {
      method,
      headers: {
        ...(body ? { "content-type": "application/json" } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = (await res.json()) as T & { error?: string };
    return res.ok ? { ok: true, data } : { ok: false, error: data.error ?? "Ошибка" };
  } catch {
    return { ok: false, error: "Нет связи с сервером" };
  }
}

export const fetchStatus = () => request<ServerStatus>("GET", "/api/status");

/** Authenticated GET to the game server's API. */
export const apiGet = <T>(path: string) => request<T>("GET", path);

export async function login(name: string, password: string) {
  const result = await request<AuthResponse>("POST", "/api/login", { name, password });
  if (result.ok) setToken(result.data.token);
  return result;
}

export async function register(name: string, password: string, invite?: string) {
  const result = await request<AuthResponse>("POST", "/api/register", { name, password, invite });
  if (result.ok) setToken(result.data.token);
  return result;
}

export async function logout() {
  await request("POST", "/api/logout");
  setToken(null);
}

/** The logged-in user, or null if the token is missing or no longer valid. */
export async function fetchMe(): Promise<User | null> {
  if (!getToken()) return null;
  const result = await request<{ user: User }>("GET", "/api/me");
  if (!result.ok) {
    if (result.error !== "Нет связи с сервером") setToken(null);
    return null;
  }
  return result.data.user;
}

export function forgetToken() {
  setToken(null);
}
