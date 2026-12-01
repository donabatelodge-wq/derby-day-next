"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";

// On automatically for all of December and up to 6 January.
// To preview earlier, temporarily make this return true.
export function isChristmasSeason(d: Date = new Date()): boolean {
  const m = d.getMonth();
  const day = d.getDate();
  return m === 11 || (m === 0 && day <= 6);
}

export const FESTIVE_GRADIENT = "linear-gradient(135deg, #0B5D3B 0%, #14803F 55%, #9B1C1C 100%)";

const KEYFRAMES = `
@keyframes dd-snow { 0% { transform: translate3d(0,-10px,0); } 100% { transform: translate3d(var(--dx,0px),230px,0); } }
@keyframes dd-twinkle { 0%,100% { opacity: 1; } 50% { opacity: .3; } }
@keyframes dd-confetti { 0% { transform: translate3d(0,-20px,0) rotate(0deg); opacity: 1; } 100% { transform: translate3d(var(--dx,0px),260px,0) rotate(540deg); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .dd-anim { animation: none !important; } }
`;

// Falling snow. Place inside a relative, overflow-hidden parent.
export function SnowOverlay() {
  const flakes = Array.from({ length: 36 }, (_, i) => ({
    left: `${(i * 37) % 100}%`,
    size: 2 + (i % 3),
    duration: 6 + (i % 5) * 1.3,
    delay: -((i % 7) * 1.1),
    dx: (i % 2 ? 1 : -1) * (10 + (i % 4) * 6),
    opacity: 0.5 + (i % 4) * 0.12,
  }));
  return (
    <div aria-hidden className="absolute inset-x-0 top-0 h-[230px] overflow-hidden pointer-events-none">
      <style>{KEYFRAMES}</style>
      {flakes.map((f, i) => (
        <span
          key={i}
          className="dd-anim absolute rounded-full bg-white"
          style={{
            left: f.left,
            top: 0,
            width: f.size,
            height: f.size,
            opacity: f.opacity,
            animation: `dd-snow ${f.duration}s linear ${f.delay}s infinite`,
            "--dx": `${f.dx}px`,
          } as CSSProperties}
        />
      ))}
    </div>
  );
}

// A string of twinkling lights across the top of the parent.
export function GarlandLights() {
  const colours = ["#EF4444", "#FBBF24", "#22C55E", "#60A5FA"];
  const bulbs = Array.from({ length: 18 }, (_, i) => i);
  return (
    <div aria-hidden className="absolute inset-x-0 top-0 h-7 overflow-hidden pointer-events-none">
      <style>{KEYFRAMES}</style>
      <div className="absolute inset-x-0 top-[3px] h-px" style={{ background: "rgba(15,23,42,0.55)" }} />
      <div className="flex justify-between px-2">
        {bulbs.map(i => {
          const c = colours[i % 4];
          return (
            <div key={i} className="flex flex-col items-center" style={{ marginTop: i % 2 ? 3 : 0 }}>
              <span style={{ width: 2, height: 5, background: "#374151", display: "block" }} />
              <span
                className="dd-anim"
                style={{
                  width: 8,
                  height: 11,
                  borderRadius: "50%",
                  background: c,
                  boxShadow: `0 0 7px ${c}`,
                  animation: `dd-twinkle 1.6s ease-in-out ${(i % 4) * 0.4}s infinite`,
                  display: "block",
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Santa hat for the leader's badge. Parent needs "relative".
export function SantaHat() {
  return (
    <svg aria-hidden className="absolute -top-3 -right-2 pointer-events-none" width="22" height="20" viewBox="0 0 22 20">
      <path d="M3 15 C 4 6, 12 2, 18 6 C 15 7, 14 10, 15 15 Z" fill="#DC2626" />
      <rect x="2" y="13.5" width="15" height="4" rx="2" fill="#FFFFFF" />
      <circle cx="19" cy="6" r="2.6" fill="#FFFFFF" />
    </svg>
  );
}

// Confetti burst, plays once. Parent needs "relative overflow-hidden".
export function Confetti() {
  const colours = ["#EF4444", "#FBBF24", "#22C55E", "#60A5FA", "#F472B6"];
  const pieces = Array.from({ length: 22 }, (_, i) => ({
    left: `${(i * 4.5) % 100}%`,
    colour: colours[i % colours.length],
    dx: (i % 2 ? 1 : -1) * (6 + (i % 5) * 7),
    delay: (i % 6) * 0.12,
    duration: 2.4 + (i % 4) * 0.3,
    w: 5 + (i % 3) * 2,
  }));
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden pointer-events-none">
      <style>{KEYFRAMES}</style>
      {pieces.map((p, i) => (
        <span
          key={i}
          className="dd-anim absolute"
          style={{
            left: p.left,
            top: 0,
            width: p.w,
            height: p.w * 1.6,
            background: p.colour,
            opacity: 0,
            animation: `dd-confetti ${p.duration}s ease-out ${p.delay}s 1 forwards`,
            "--dx": `${p.dx}px`,
          } as CSSProperties}
        />
      ))}
    </div>
  );
}

// Holly sprig for card corners. Give it a className for size and position.
export function Holly({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden className={`pointer-events-none ${className}`} viewBox="0 0 48 48">
      <path d="M3 10 C 13 2, 27 8, 30 21 C 19 23, 7 19, 3 10 Z" fill="#15803D" />
      <path d="M12 28 C 22 22, 36 28, 38 41 C 27 43, 16 39, 12 28 Z" fill="#166534" />
      <circle cx="30" cy="12" r="4.5" fill="#DC2626" />
      <circle cx="37" cy="18" r="4.5" fill="#B91C1C" />
      <circle cx="29" cy="20" r="4.5" fill="#EF4444" />
    </svg>
  );
}

// Candy-cane stripe. Use as a divider or as a top edge on a card.
export function CandyDivider({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`h-1.5 ${className}`}
      style={{ background: "repeating-linear-gradient(45deg, #D32F2F 0 8px, #FFFFFF 8px 16px)" }}
    />
  );
}

// Small red bauble.
export function Bauble({ size = 16 }: { size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 16 16" className="flex-shrink-0">
      <rect x="6" y="0.5" width="4" height="3" rx="0.8" fill="#FBBF24" />
      <circle cx="8" cy="9.5" r="6" fill="#DC2626" />
      <ellipse cx="6" cy="7.5" rx="1.6" ry="2.2" fill="#FFFFFF" opacity="0.45" />
    </svg>
  );
}

// "Picks close in 2d 4h" pill. Renders nothing without a target.
export function PicksCountdown({ target, className = "" }: { target: Date | null; className?: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (!target || now === null) return null;
  const ms = target.getTime() - now;
  let text: string;
  if (ms <= 0) {
    text = "Picks closed";
  } else {
    const s = Math.floor(ms / 1000);
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    text = d > 0 ? `Picks close in ${d}d ${h}h` : h > 0 ? `Picks close in ${h}h ${m}m` : `Picks close in ${m}m ${s % 60}s`;
  }
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-white ${className}`} style={{ background: "rgba(255,255,255,0.2)" }}>
      ⏱ {text}
    </span>
  );
}

// Slim festive header for the pick screen. Static lights, no snow.
export function FestiveStrip({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="relative overflow-hidden rounded-2xl px-4 pb-3 pt-8 text-white mb-6" style={{ background: FESTIVE_GRADIENT }}>
      <GarlandLights />
      <p className="font-bold text-base leading-tight">{title}</p>
      {sub && <p className="text-xs mt-0.5 text-white/85">{sub}</p>}
    </div>
  );
}

// Banner card for the Welcome page.
export function FestiveBanner({ href, title, sub, cta = "Make my picks" }: { href: string; title: string; sub?: string; cta?: string }) {
  return (
    <Link href={href} className="relative block overflow-hidden rounded-3xl px-5 pb-5 pt-9 text-white" style={{ background: FESTIVE_GRADIENT }}>
      <SnowOverlay />
      <GarlandLights />
      <Holly className="absolute -bottom-2 -right-2 h-16 w-16 opacity-90" />
      <p className="relative text-xs font-semibold uppercase tracking-widest text-white/80">Merry Christmas</p>
      <p className="relative mt-1 text-lg font-bold leading-snug">{title}</p>
      {sub && <p className="relative mt-1 text-sm text-white/85">{sub}</p>}
      <span className="relative mt-3 inline-block rounded-full bg-white px-4 py-1.5 text-sm font-semibold" style={{ color: "#0B5D3B" }}>
        {cta} →
      </span>
    </Link>
  );
}
