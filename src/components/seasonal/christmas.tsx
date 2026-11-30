"use client";

import type { CSSProperties } from "react";

// Seasonal decoration. Switches on automatically from 1 December to 6 January.
// To change the dates, edit isChristmasSeason().
export function isChristmasSeason(d: Date = new Date()): boolean {
  const month = d.getMonth(); // 0 = January, 11 = December
  const day = d.getDate();
  return month === 11 || (month === 0 && day <= 6);
}

/* ---------- Snow ---------- */

const FLAKES = Array.from({ length: 30 }, (_, i) => ({
  left: (i * 37) % 100,
  size: 3 + (i % 4),
  dur: 6 + ((i * 7) % 6),
  delay: -((i * 13) % 11),
  drift: ((i % 5) - 2) * 6,
  op: 0.5 + (i % 4) * 0.12,
  top: (i * 53) % 190,
}));

const SNOW_CSS = `
.dd-flake{position:absolute;top:0;border-radius:9999px;background:#fff;opacity:0;animation-name:dd-snow;animation-timing-function:linear;animation-iteration-count:infinite}
@keyframes dd-snow{0%{transform:translate3d(0,-12px,0);opacity:0}10%{opacity:var(--op)}100%{transform:translate3d(var(--drift),210px,0);opacity:0}}
@media (prefers-reduced-motion: reduce){.dd-flake{animation:none;opacity:.5;top:var(--top)}}
`;

export function SnowOverlay() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 overflow-hidden"
      style={{ height: 220 }}
    >
      <style>{SNOW_CSS}</style>
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="dd-flake"
          style={
            {
              left: `${f.left}%`,
              width: f.size,
              height: f.size,
              animationDuration: `${f.dur}s`,
              animationDelay: `${f.delay}s`,
              "--drift": `${f.drift}px`,
              "--op": f.op,
              "--top": `${f.top}px`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/* ---------- String of lights ---------- */

const BULBS: [number, number, string][] = [
  [21, 19, "#E24B4A"], [42.5, 23, "#22C55E"], [63.5, 19, "#EF9F27"],
  [106, 19, "#60A5FA"], [127.5, 23, "#E24B4A"], [148.5, 19, "#22C55E"],
  [191, 19, "#EF9F27"], [212.5, 23, "#60A5FA"], [233.5, 19, "#E24B4A"],
  [276, 19, "#22C55E"], [297.5, 23, "#EF9F27"], [318.5, 19, "#60A5FA"],
];

export function GarlandLights() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0"
      width="100%"
      height="40"
    >
      <defs>
        <pattern id="dd-garland" width="340" height="40" patternUnits="userSpaceOnUse">
          <path
            d="M0 6 Q42.5 34 85 6 Q127.5 34 170 6 Q212.5 34 255 6 Q297.5 34 340 6"
            fill="none"
            stroke="#5F5E5A"
            strokeWidth="1.5"
          />
          {BULBS.map(([x, y, c], i) => (
            <circle key={i} cx={x} cy={y} r="4" fill={c} />
          ))}
        </pattern>
      </defs>
      <rect width="100%" height="40" fill="url(#dd-garland)" />
    </svg>
  );
}

/* ---------- Santa hat for the leader ---------- */

export function SantaHat() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 22"
      width="24"
      height="22"
      className="pointer-events-none absolute"
      style={{ top: -12, left: -4, transform: "rotate(-14deg)" }}
    >
      <path d="M3 17 Q4 4 17 3 Q13 9 16 17 Z" fill="#E24B4A" />
      <rect x="1" y="15" width="19" height="5" rx="2.5" fill="#FFFFFF" stroke="#D3D1C7" strokeWidth="0.5" />
      <circle cx="18" cy="4" r="3" fill="#FFFFFF" stroke="#D3D1C7" strokeWidth="0.5" />
    </svg>
  );
}

/* ---------- Confetti for the winner banner ---------- */

const CONF_COLORS = ["#E24B4A", "#378ADD", "#639922", "#EF9F27", "#7F77DD"];
const PIECES = Array.from({ length: 22 }, (_, i) => ({
  left: (i * 53) % 100,
  delay: (i % 7) * 0.1,
  dur: 2.2 + (i % 4) * 0.3,
  rot: 120 + ((i * 47) % 240),
  y: 30 + ((i * 29) % 55),
  size: 5 + (i % 3),
  color: CONF_COLORS[i % 5],
}));

const CONF_CSS = `
.dd-conf{position:absolute;top:0;opacity:0;animation-name:dd-confetti;animation-timing-function:ease-out;animation-fill-mode:forwards;animation-iteration-count:1}
@keyframes dd-confetti{0%{transform:translateY(-14px) rotate(0deg);opacity:0}12%{opacity:1}100%{transform:translateY(var(--y)) rotate(var(--rot));opacity:0}}
@media (prefers-reduced-motion: reduce){.dd-conf{animation:none;opacity:.8;top:var(--y)}}
`;

export function Confetti() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <style>{CONF_CSS}</style>
      {PIECES.map((p, i) => (
        <span
          key={i}
          className="dd-conf"
          style={
            {
              left: `${p.left}%`,
              width: p.size,
              height: p.size * 1.4,
              background: p.color,
              animationDuration: `${p.dur}s`,
              animationDelay: `${p.delay}s`,
              "--rot": `${p.rot}deg`,
              "--y": `${p.y}px`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
