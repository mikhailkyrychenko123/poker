import type { Weapon as WeaponKind } from "@poker/protocol";
import type { Point } from "./layout";
import { Weapon } from "./Weapon";

const WIDTH = 110;
/** Height of the glass + ashtray row; the weapon lies in front of it. */
const ROW_HEIGHT = 72;
const HEIGHT = ROW_HEIGHT + 30;

type SaloonPropsProps = { at: Point; mirrored: boolean; weapon: WeaponKind; scale?: number };

/** A glass of whiskey on the rocks, a smouldering cigar and the player's weapon. */
export function SaloonProps({ at, mirrored, weapon, scale = 1 }: SaloonPropsProps) {
  return (
    <svg
      className="pointer-events-none absolute z-10"
      style={{
        left: at.x - (WIDTH * scale) / 2,
        top: at.y - (ROW_HEIGHT - 8) * scale,
        transform: mirrored ? "scaleX(-1)" : undefined,
      }}
      width={WIDTH * scale}
      height={HEIGHT * scale}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      aria-hidden
    >
      {/* glass */}
      <ellipse cx="27" cy="65" rx="20" ry="5" fill="rgba(0,0,0,.45)" />
      <path d="M9 18 L13 62 Q27 67 41 62 L45 18 Z" fill="rgba(210,230,240,.10)" stroke="rgba(235,245,250,.45)" strokeWidth="1.2" />
      <path d="M11.2 38 L13.4 60.5 Q27 65 40.6 60.5 L42.8 38 Q27 42.5 11.2 38 Z" fill="url(#whiskey-liquid)" opacity=".92" />
      <ellipse cx="27" cy="38.2" rx="15.8" ry="3.6" fill="#f0b152" opacity=".85" />
      <rect x="15" y="30" width="11" height="10" rx="2" transform="rotate(-14 20 35)" fill="rgba(255,255,255,.28)" stroke="rgba(255,255,255,.75)" strokeWidth=".8" />
      <rect x="26.5" y="29.5" width="10" height="9" rx="2" transform="rotate(18 31 34)" fill="rgba(255,255,255,.22)" stroke="rgba(255,255,255,.65)" strokeWidth=".8" />
      <path d="M13 58 Q27 63 41 58 L41.3 62 Q27 67 12.7 62 Z" fill="rgba(235,245,250,.28)" />
      <ellipse cx="27" cy="18" rx="18" ry="4.2" fill="rgba(220,235,245,.08)" stroke="rgba(240,248,252,.75)" strokeWidth="1.2" />
      <path d="M14.5 23 L17 55" stroke="rgba(255,255,255,.55)" strokeWidth="2" strokeLinecap="round" />

      {/* ashtray */}
      <ellipse cx="80" cy="64" rx="25" ry="6" fill="rgba(0,0,0,.45)" />
      <ellipse cx="80" cy="59.5" rx="24" ry="8.5" fill="#34302b" />
      <ellipse cx="80" cy="57.5" rx="24" ry="8" fill="url(#ashtray)" />
      <ellipse cx="80" cy="58" rx="16" ry="5" fill="#1f1c19" />
      <circle cx="75" cy="59.5" r="1.3" fill="#9d978e" />
      <circle cx="84" cy="58.5" r="1" fill="#8d8780" />

      {/* cigar: lit end resting in the tray */}
      <g transform="rotate(-12 80 54)">
        <rect x="60" y="50" width="44" height="7.5" rx="3.7" fill="url(#cigar-leaf)" />
        <rect x="93" y="50" width="4.5" height="7.5" fill="#a3241c" />
        <rect x="94.7" y="50" width="1.1" height="7.5" fill="#e8c35a" />
        <rect x="61" y="50" width="6.5" height="7.5" rx="2" fill="#a29c93" />
        <rect x="59" y="50.7" width="3" height="6.1" rx="1.5" fill="#ff7a1a" className="ember" />
      </g>

      {/* smoke */}
      {[0, 1.5, 3].map((delay) => (
        <path
          key={delay}
          className="smoke"
          style={{ animationDelay: `${delay}s` }}
          d="M59 55 C55 48 63 43 58 36 C54 30 61 26 58 19"
          stroke="rgba(225,220,210,.6)"
          strokeWidth="2.6"
          strokeLinecap="round"
          fill="none"
        />
      ))}

      <g transform={`translate(5 ${ROW_HEIGHT - 4})`}>
        <Weapon kind={weapon} />
      </g>
    </svg>
  );
}
