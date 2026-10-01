"use client";

import type { PlayerAction } from "@poker/engine";
import type {
  Ack,
  AdminState,
  ClientToServerEvents,
  ServerToClientEvents,
  SitRequest,
  TableSettingsInput,
  TableView,
} from "@poker/protocol";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { type Socket, io } from "socket.io-client";
import { forgetToken, gameServerUrl, getToken } from "./auth";

type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const ACK_TIMEOUT_MS = 8000;

/** Live connection to the game server; sends logged-out users to /login. */
export function useTable() {
  const router = useRouter();
  const socketRef = useRef<GameSocket | null>(null);
  const [view, setView] = useState<TableView | null>(null);
  const [admin, setAdmin] = useState<AdminState | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    const socket: GameSocket = io(gameServerUrl(), { auth: (cb) => cb({ token: getToken() ?? "" }) });
    socket.on("state", setView);
    socket.on("admin", setAdmin);
    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));
    socket.on("connect_error", (err) => {
      if (err.message === "unauthorized") {
        forgetToken();
        router.replace("/login");
      }
    });
    socketRef.current = socket;
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [router]);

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

  return {
    view,
    admin,
    connected,
    sit: (request: SitRequest) => send((s) => s.emitWithAck("sit", request)),
    standUp: () => send((s) => s.emitWithAck("standUp")),
    sitOut: (value: boolean) => send((s) => s.emitWithAck("sitOut", value)),
    action: (action: PlayerAction) => send((s) => s.emitWithAck("action", action)),
    chat: (text: string) => send((s) => s.emitWithAck("chat", text)),
    adminCommands: {
      settings: (settings: TableSettingsInput) => send((s) => s.emitWithAck("admin:settings", settings)),
      startGame: (players: { userId: string; chips: number }[]) => send((s) => s.emitWithAck("admin:startGame", players)),
      endGame: () => send((s) => s.emitWithAck("admin:endGame")),
      addPlayer: (userId: string, chips: number) => send((s) => s.emitWithAck("admin:addPlayer", { userId, chips })),
      setChips: (userId: string, chips: number) => send((s) => s.emitWithAck("admin:setChips", { userId, chips })),
      addChips: (userId: string, amount: number) => send((s) => s.emitWithAck("admin:addChips", { userId, amount })),
      resetHand: (dealerSeat: number | null) => send((s) => s.emitWithAck("admin:resetHand", dealerSeat)),
      kick: (userId: string) => send((s) => s.emitWithAck("admin:kick", userId)),
      createInvite: () => send((s) => s.emitWithAck("admin:createInvite")),
      deleteInvite: (code: string) => send((s) => s.emitWithAck("admin:deleteInvite", code)),
      setPassword: (userId: string, password: string) =>
        send((s) => s.emitWithAck("admin:setPassword", { userId, password })),
    },
  };
}

export type AdminCommandsApi = ReturnType<typeof useTable>["adminCommands"];
