"use client";

import { useEffect, useRef, useState } from "react";
import type { LogEntry } from "@poker/protocol";

const ENTRY_CLASS: Record<LogEntry["kind"], string> = {
  street: "mt-1 font-bold text-[#f0c65a]",
  action: "text-cream/80",
  system: "text-cream/55 italic",
  chat: "text-cream/90",
};

type TableLogProps = {
  entries: LogEntry[];
  onSend: (text: string) => void;
  initialTab?: "log" | "chat";
  /** Bigger text for the phone drawer. */
  large?: boolean;
  /** Shows a close button (phone drawer). */
  onClose?: () => void;
};

/** Hand history and chat; fills its container. */
export function TableLog({ entries, onSend, initialTab = "log", large = false, onClose }: TableLogProps) {
  const [tab, setTab] = useState<"log" | "chat">(initialTab);
  const [message, setMessage] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  const shown = entries.filter((e) => (tab === "chat" ? e.kind === "chat" : e.kind !== "chat"));

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [shown.length, tab]);

  const send = () => {
    const text = message.trim();
    if (!text) return;
    onSend(text);
    setMessage("");
  };

  return (
    <div
      className={`flex h-full w-full flex-col overflow-hidden rounded-lg border-2 border-[#1a0c05] bg-[#1c0f07]/95 shadow-[0_6px_16px_rgba(0,0,0,.6)] ${
        large ? "text-[15px]" : "text-[12.5px]"
      }`}
    >
      <div className={`flex shrink-0 border-b border-black/60 bg-[#2e190d] ${large ? "text-[15px]" : "text-[12px]"}`}>
        {(["log", "chat"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`${large ? "px-4 py-2" : "px-3 py-1"} ${tab === t ? "bg-[#4a2913] text-cream" : "text-cream/55 hover:text-cream/80"}`}
          >
            {t === "log" ? "Раздача" : "Чат"}
          </button>
        ))}
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Закрыть" className="ml-auto px-4 text-cream/70 hover:text-cream">
            ✕
          </button>
        )}
      </div>

      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto px-2.5 py-1 leading-snug">
        {shown.map((e, i) => (
          <div key={i} className={ENTRY_CLASS[e.kind]}>
            {e.author && <b className="text-[#f0c65a]">{e.author}: </b>}
            {e.text}
          </div>
        ))}
      </div>

      {tab === "chat" && (
        <div className="flex shrink-0 border-t border-black/60">
          <input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
            placeholder="Сообщение…"
            className={`min-w-0 flex-1 bg-transparent px-2.5 text-cream outline-none placeholder:text-cream/35 ${large ? "py-2.5 text-[16px]" : "py-1"}`}
          />
          <button type="button" onClick={send} className="px-3 text-[#f0c65a] hover:bg-white/5">
            Отправить
          </button>
        </div>
      )}
    </div>
  );
}
