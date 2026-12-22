import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { input, resetInput } from "../game/input";
import type { HudState } from "../game/types";
import { cn } from "../utils/cn";

const R = 56;

export function TouchControls({ hud }: { hud: HudState }) {
  const [stick, setStick] = useState<{ ox: number; oy: number; x: number; y: number } | null>(null);
  const active = useRef<number | null>(null);
  const origin = useRef({ x: 0, y: 0 });

  useEffect(() => () => resetInput(), []);

  const move = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== active.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    let dx = e.clientX - rect.left - origin.current.x;
    let dy = e.clientY - rect.top - origin.current.y;
    const d = Math.hypot(dx, dy);
    if (d > R) {
      dx = (dx / d) * R;
      dy = (dy / d) * R;
    }
    input.joy.x = dx / R;
    input.joy.y = dy / R;
    setStick({ ox: origin.current.x, oy: origin.current.y, x: dx, y: dy });
  };

  const end = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== active.current) return;
    active.current = null;
    input.joy.x = 0;
    input.joy.y = 0;
    setStick(null);
  };

  const cd = hud.visionActive > 0 ? 0 : hud.visionCooldown;

  return (
    <div className="pointer-events-none absolute inset-0 z-[11] touch-none select-none">
      {/* joystick zone */}
      <div
        className="pointer-events-auto absolute bottom-0 left-0 h-[55%] w-[60%] touch-none"
        onPointerDown={(e) => {
          if (active.current !== null) return;
          active.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          const rect = e.currentTarget.getBoundingClientRect();
          origin.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
          move(e);
        }}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onContextMenu={(e) => e.preventDefault()}
      >
        {stick ? (
          <div className="absolute" style={{ left: stick.ox, top: stick.oy }}>
            <div className="absolute -left-14 -top-14 h-28 w-28 rounded-full border-2 border-cyan-200/40 bg-cyan-400/10" />
            <div
              className="absolute -left-7 -top-7 h-14 w-14 rounded-full bg-cyan-200/80 shadow-[0_0_20px_#22d3ee]"
              style={{ transform: `translate(${stick.x}px, ${stick.y}px)` }}
            />
          </div>
        ) : (
          <div className="safe-bottom absolute bottom-6 left-6 flex h-28 w-28 items-center justify-center rounded-full border-2 border-dashed border-white/20 bg-white/5">
            <div className="h-12 w-12 rounded-full bg-white/25" />
          </div>
        )}
      </div>

      <div className="safe-bottom pointer-events-auto absolute bottom-6 right-4 flex items-end gap-3">
        <button
          className={cn(
            "flex h-16 w-16 touch-none flex-col items-center justify-center rounded-full border-2 text-2xl active:scale-95",
            hud.stamina < 0.05 ? "border-slate-600 bg-slate-900/70 opacity-60" : "border-amber-300/60 bg-amber-500/20",
          )}
          style={{ boxShadow: `inset 0 ${-64 * hud.stamina}px 0 rgba(251,191,36,0.22)` }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            input.sprintHeld = true;
          }}
          onPointerUp={() => (input.sprintHeld = false)}
          onPointerCancel={() => (input.sprintHeld = false)}
          onContextMenu={(e) => e.preventDefault()}
          aria-label="Бег"
        >
          ⚡
        </button>
        <button
          className="relative mb-6 flex h-20 w-20 touch-none items-center justify-center rounded-full border-2 border-cyan-300/70 text-3xl active:scale-95"
          style={{
            background: `conic-gradient(rgba(10,14,30,0.85) ${cd * 360}deg, rgba(34,211,238,0.3) 0deg)`,
          }}
          onPointerDown={() => (input.visionQueued = true)}
          onContextMenu={(e) => e.preventDefault()}
          aria-label="Дедукция"
        >
          👁
        </button>
      </div>
    </div>
  );
}
