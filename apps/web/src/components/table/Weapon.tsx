import type { Weapon as WeaponKind } from "@/lib/table-view";

/** A (mostly harmless) weapon lying on the rail next to the player's drink. Drawn in a 100×32 box. */
export function Weapon({ kind }: { kind: WeaponKind }) {
  return (
    <g>
      <ellipse cx="52" cy="29" rx="44" ry="3.5" fill="rgba(0,0,0,.4)" />
      {kind === "toyGun" && <ToyGun />}
      {kind === "blaster" && <Blaster />}
      {kind === "slingshot" && <Slingshot />}
      {kind === "nunchaku" && <Nunchaku />}
    </g>
  );
}

function ToyGun() {
  return (
    <>
      <rect x="18" y="3" width="7" height="5" rx="1" fill="#ffd23f" />
      <rect x="34" y="7" width="56" height="10" rx="3" fill="#3fbf5a" />
      <rect x="36" y="8" width="52" height="2.5" rx="1" fill="rgba(255,255,255,.35)" />
      <rect x="88" y="5.5" width="9" height="13" rx="2" fill="#ff8a1f" />
      <rect x="21" y="5" width="24" height="14" rx="3" fill="#2f8fd8" />
      <path d="M24 17 L40 17 L34 31 L19 31 Z" fill="#2f8fd8" />
      <path d="M26 21 L36 21 M25 25 L34 25" stroke="rgba(0,0,0,.25)" strokeWidth="1.2" />
      <path d="M40 18 Q46 27 52 18" fill="none" stroke="#2f8fd8" strokeWidth="2.5" />
      <path d="M44.5 18 L45.5 23" stroke="#ffd23f" strokeWidth="2" strokeLinecap="round" />
    </>
  );
}

function Blaster() {
  return (
    <>
      <rect x="30" y="2" width="30" height="5" rx="2" fill="#2c3036" />
      <circle cx="58" cy="4.5" r="2" fill="#4ff0ff" className="blaster-glow" />
      <path d="M14 8 H76 L84 11 V18 H14 Z" fill="#4a4f58" />
      <path d="M14 8 H76 L80 9.5 H14 Z" fill="rgba(255,255,255,.25)" />
      <rect x="82" y="10" width="15" height="5" rx="1" fill="#2c3036" />
      <rect x="95" y="9" width="4" height="7" rx="1" fill="#1a1d21" />
      {[42, 49, 56, 63].map((x) => (
        <rect key={x} x={x} y="12" width="4" height="3" rx="1" fill="#4ff0ff" className="blaster-glow" />
      ))}
      <path d="M20 18 L34 18 L29 31 L14 31 Z" fill="#2c3036" />
      <path d="M34 18 Q40 26 45 18" fill="none" stroke="#2c3036" strokeWidth="2.5" />
    </>
  );
}

function Slingshot() {
  return (
    <>
      <path d="M70 6 L90 16 L70 26" fill="none" stroke="#c0392b" strokeWidth="2" />
      <path d="M8 16 H46" stroke="#8a5a2b" strokeWidth="7" strokeLinecap="round" />
      <path d="M46 16 Q58 16 70 6 M46 16 Q58 16 70 26" fill="none" stroke="#8a5a2b" strokeWidth="6" strokeLinecap="round" />
      <path d="M8 14.5 H46" stroke="rgba(255,220,170,.3)" strokeWidth="1.5" strokeLinecap="round" />
      {[16, 21, 26, 31].map((x) => (
        <path key={x} d={`M${x} 12.5 L${x + 2} 19.5`} stroke="#3b2413" strokeWidth="1.6" />
      ))}
      <ellipse cx="90" cy="16" rx="4.5" ry="6.5" fill="#5a3a1e" />
    </>
  );
}

function Nunchaku() {
  return (
    <>
      <rect x="4" y="8" width="42" height="9" rx="4.5" fill="#6b3f1d" />
      <rect x="6" y="9" width="38" height="2.5" rx="1" fill="rgba(255,220,170,.3)" />
      <rect x="10" y="8" width="3" height="9" fill="#1c1c1c" />
      <rect x="37" y="8" width="3" height="9" fill="#1c1c1c" />
      {[
        [48, 13],
        [51.5, 15.5],
        [54.5, 18.5],
        [57.5, 21],
      ].map(([cx, cy]) => (
        <ellipse key={cx} cx={cx} cy={cy} rx="2.2" ry="1.5" fill="none" stroke="#c8c8c8" strokeWidth="1" />
      ))}
      <g transform="rotate(12 60 22)">
        <rect x="60" y="18" width="42" height="9" rx="4.5" fill="#6b3f1d" />
        <rect x="62" y="19" width="38" height="2.5" rx="1" fill="rgba(255,220,170,.3)" />
        <rect x="66" y="18" width="3" height="9" fill="#1c1c1c" />
        <rect x="93" y="18" width="3" height="9" fill="#1c1c1c" />
      </g>
    </>
  );
}
