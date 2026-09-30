import type { AvatarLook } from "@/lib/table-view";

/** Placeholder cowboy portrait until players can upload their own. */
export function Avatar({ look }: { look: AvatarLook }) {
  return (
    <div
      className="size-full overflow-hidden rounded-full border-[3px] border-[#b08a3e] shadow-[0_4px_10px_rgba(0,0,0,.6)]"
      style={{ background: `radial-gradient(circle at 50% 30%, ${look.bg}, #120904 120%)` }}
    >
      <svg viewBox="0 0 100 100" className="size-full" aria-hidden>
        <path d="M10 100 C13 78 30 70 50 70 C70 70 87 78 90 100 Z" fill="#3b2a1e" />
        <path d="M30 75 L38 100 L50 84 L62 100 L70 75 C62 72 38 72 30 75 Z" fill="#241810" />
        <rect x="43" y="62" width="14" height="10" fill={look.skin} />
        <path d="M34 69 L50 86 L66 69 C58 74 42 74 34 69 Z" fill={look.scarf} />
        <ellipse cx="50" cy="53" rx="15" ry="17" fill={look.skin} />
        <ellipse cx="50" cy="45" rx="15" ry="4" fill="rgba(0,0,0,.28)" />
        <path d="M34 40 C34 24 40 17 50 21 C60 17 66 24 66 40 Z" fill={look.hat} />
        <rect x="34" y="34" width="32" height="5" fill="rgba(0,0,0,.4)" />
        <path d="M16 42 C28 35 72 35 84 42 C76 48 24 48 16 42 Z" fill={look.hat} />
        <path d="M16 42 C28 35 72 35 84 42 C76 48 24 48 16 42 Z" fill="rgba(0,0,0,.18)" />
      </svg>
    </div>
  );
}
