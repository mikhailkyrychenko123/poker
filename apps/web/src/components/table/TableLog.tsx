"use client";

import { useEffect, useRef, useState } from "react";
import type { LogEntry } from "@/lib/table-view";

const ENTRY_CLASS: Record<LogEntry["kind"], string> = {
  street: "mt-1 font-bold text-[#f0c65a]",
  action: "text-cream/80",
  system: "text-cream/55 italic",
  chat: "text-cream/90",
};

export function TableLog({ entries, onSend }: { entries: LogEntry[]; onSend: (text: string) => void }) {
  const [tab, setTab] = useState<"log" | "chat">("log");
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
      className="absolute z-40 flex flex-col overflow-hidden rounded-lg border-2 border-[#1a0c05] bg-[#1c0f07]/90 shadow-[0_6px_16px_rgba(0,0,0,.6)]"
      style={{ left: 12, top: 668, width: 400, height: 120 }}
    >
      <div className="flex shrink-0 border-b border-black/60 bg-[#2e190d] text-[12px]">
        {(["log", "chat"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-3 py-1 ${tab === t ? "bg-[#4a2913] text-cream" : "text-cream/55 hover:text-cream/80"}`}
          >
            {t === "log" ? "Раздача" : "Чат"}
          </button>
        ))}
      </div>

      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto px-2.5 py-1 text-[12.5px] leading-snug">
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
            className="min-w-0 flex-1 bg-transparent px-2.5 py-1 text-[12.5px] text-cream outline-none placeholder:text-cream/35"
          />
          <button type="button" onClick={send} className="px-3 text-[12px] text-[#f0c65a] hover:bg-white/5">
            Отправить
          </button>
        </div>
      )}
    </div>
  );
}
