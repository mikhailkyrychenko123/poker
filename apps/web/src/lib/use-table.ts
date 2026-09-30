"use client";

import type { PlayerAction } from "@poker/engine";
import {
  type Ack,
  type ClientToServerEvents,
  GAME_SERVER_PORT,
  type ServerToClientEvents,
  type SitRequest,
  type TableView,
} from "@poker/protocol";
import { useCallback, useEffect, useRef, useState } from "react";
import { type Socket, io } from "socket.io-client";

type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

// Per-tab identity until accounts exist: reloading keeps your seat,
// a new tab is a new player (handy for testing with several tabs).
const TOKEN_KEY = "poker.token";

function readToken() {
  try {
    return sessionStorage.getItem(TOKEN_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

function saveToken(token: string) {
  try {
    sessionStorage.setItem(TOKEN_KEY, token);
  } catch {
    // storage unavailable (private mode): the seat is lost on reload, nothing else breaks
  }
}

function serverUrl() {
  return process.env.NEXT_PUBLIC_GAME_SERVER_URL ?? `${location.protocol}//${location.hostname}:${GAME_SERVER_PORT}`;
}

const ACK_TIMEOUT_MS = 5000;

export function useTable() {
  const socketRef = useRef<GameSocket | null>(null);
  const [view, setView] = useState<TableView | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const socket: GameSocket = io(serverUrl(), { auth: (cb) => cb({ token: readToken() }) });
    socket.on("session", ({ token }) => saveToken(token));
    socket.on("state", setView);
    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));
    socketRef.current = socket;
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  /** Sends a command and resolves with the server's verdict (never throws). */
  const send = useCallback(async (emit: (socket: GameSocket) => Promise<Ack>): Promise<Ack> => {
    const socket = socketRef.current;
    if (!socket?.connected) return { ok: false, error: "Нет связи с сервером" };
    try {
      return await emit(socket.timeout(ACK_TIMEOUT_MS) as unknown as GameSocket);
    } catch {
      return { ok: false, error: "Сервер не ответил" };
    }
  }, []);

  const commands = {
    sit: (request: SitRequest) => send((s) => s.emitWithAck("sit", request)),
    standUp: () => send((s) => s.emitWithAck("standUp")),
    sitOut: (value: boolean) => send((s) => s.emitWithAck("sitOut", value)),
    rebuy: () => send((s) => s.emitWithAck("rebuy")),
    action: (action: PlayerAction) => send((s) => s.emitWithAck("action", action)),
    chat: (text: string) => send((s) => s.emitWithAck("chat", text)),
  };

  return { view, connected, ...commands };
}
