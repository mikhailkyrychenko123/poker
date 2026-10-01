import type { TableLayout } from "./layout";

// Rounded so server and browser render identical attributes (hydration).
const round = (n: number) => Math.round(n * 10) / 10;

function studPositions({ cx, cy, feltRx, feltRy, railRx, railRy, studs }: TableLayout["table"]) {
  return Array.from({ length: studs }, (_, i) => {
    const a = (i / studs) * Math.PI * 2;
    return { x: round(cx + ((feltRx + railRx) / 2) * Math.cos(a)), y: round(cy + ((feltRy + railRy) / 2) * Math.sin(a)) };
  });
}

/**
 * Static table art: wooden rail with brass studs and the felt.
 * Also hosts the shared SVG gradients used by other table components.
 */
export function TableFelt({ layout }: { layout: TableLayout }) {
  const { stage, table, logo } = layout;
  const { cx, cy, feltRx, feltRy, railRx, railRy } = table;
  // Rail details were drawn for a 40px rail; scale them to this layout.
  const k = (railRx - feltRx) / 40;
  const studs = studPositions(table);
  return (
    <svg
      className="absolute inset-0"
      width={stage.width}
      height={stage.height}
      viewBox={`0 0 ${stage.width} ${stage.height}`}
      aria-hidden
    >
      <defs>
        <radialGradient id="felt" cx="50%" cy="40%" r="65%">
          <stop offset="0%" stopColor="#2f7d50" />
          <stop offset="60%" stopColor="#1c5a37" />
          <stop offset="100%" stopColor="#0e3521" />
        </radialGradient>
        <linearGradient id="rail" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7d4726" />
          <stop offset="45%" stopColor="#5a2f16" />
          <stop offset="100%" stopColor="#2e160a" />
        </linearGradient>
        <radialGradient id="brass" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#fff1b8" />
          <stop offset="45%" stopColor="#c9a24a" />
          <stop offset="100%" stopColor="#6e4f17" />
        </radialGradient>
        <linearGradient id="whiskey-liquid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e39a3b" />
          <stop offset="100%" stopColor="#8a420f" />
        </linearGradient>
        <radialGradient id="ashtray" cx="45%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#8a847c" />
          <stop offset="100%" stopColor="#3e3a35" />
        </radialGradient>
        <linearGradient id="cigar-leaf" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#9a6536" />
          <stop offset="55%" stopColor="#6b3f1d" />
          <stop offset="100%" stopColor="#3f230e" />
        </linearGradient>
        <filter id="blur-8" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="8" />
        </filter>
        <filter id="felt-noise">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" />
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.09 0" />
        </filter>
        <clipPath id="felt-clip">
          <ellipse cx={cx} cy={cy} rx={feltRx} ry={feltRy} />
        </clipPath>
      </defs>

      {/* shadow on the floor */}
      <ellipse cx={cx} cy={cy + 26 * k} rx={railRx + 10 * k} ry={railRy + 8 * k} fill="rgba(0,0,0,.6)" filter="url(#blur-8)" />

      {/* wooden rail */}
      <ellipse cx={cx} cy={cy} rx={railRx} ry={railRy} fill="url(#rail)" stroke="#170a04" strokeWidth="3" />
      <ellipse cx={cx} cy={cy} rx={railRx - 7 * k} ry={railRy - 7 * k} fill="none" stroke="rgba(255,214,160,.14)" strokeWidth="2" />
      <ellipse cx={cx} cy={cy} rx={railRx - 14 * k} ry={railRy - 14 * k} fill="none" stroke="rgba(0,0,0,.2)" strokeWidth="1" />
      <ellipse cx={cx} cy={cy} rx={railRx - 26 * k} ry={railRy - 26 * k} fill="none" stroke="rgba(0,0,0,.18)" strokeWidth="1" />
      {studs.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={round(3.6 * Math.max(k, 0.7))} fill="url(#brass)" stroke="rgba(0,0,0,.45)" strokeWidth=".6" />
      ))}

      {/* felt */}
      <ellipse cx={cx} cy={cy} rx={feltRx + 6 * k} ry={feltRy + 6 * k} fill="#1a0b04" />
      <ellipse cx={cx} cy={cy} rx={feltRx} ry={feltRy} fill="url(#felt)" />
      <rect
        x={cx - feltRx}
        y={cy - feltRy}
        width={feltRx * 2}
        height={feltRy * 2}
        filter="url(#felt-noise)"
        clipPath="url(#felt-clip)"
      />
      <ellipse
        cx={cx}
        cy={cy}
        rx={feltRx}
        ry={feltRy}
        fill="none"
        stroke="rgba(0,0,0,.45)"
        strokeWidth="18"
        filter="url(#blur-8)"
        clipPath="url(#felt-clip)"
      />

      {/* rope-style betting line */}
      <ellipse
        cx={cx}
        cy={cy}
        rx={feltRx * 0.77}
        ry={feltRy * 0.71}
        fill="none"
        stroke="rgba(243,230,200,.13)"
        strokeWidth="2"
        strokeDasharray="9 5"
      />

      {/* saloon sign on the felt */}
      <g fill="rgba(243,230,200,.13)" textAnchor="middle" style={{ fontFamily: "var(--font-western-display)" }}>
        <text x={cx} y={logo.y} fontSize={logo.size} letterSpacing={logo.spacing}>
          TEREMKOVSKI POKER
        </text>
        <text x={cx} y={logo.y + logo.subSize * 1.7} fontSize={logo.subSize} letterSpacing={logo.spacing + 1}>
          ★ SALOON · EST. 1878 ★
        </text>
      </g>
    </svg>
  );
}
