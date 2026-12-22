import type { MouseEvent } from "react";
import type { Clue, HudState, Line, Tone } from "../game/types";
import { cn } from "../utils/cn";
import { formatTime } from "./Menu";
import { CAST, Portrait } from "./Portrait";

export interface ToastItem {
  id: number;
  text: string;
  tone: Tone;
}

export interface ClueCard {
  id: number;
  clue: Clue;
  kind: "real" | "fake" | "bonus";
  points: number;
}

const blurThen = (fn: () => void) => (e: MouseEvent<HTMLButtonElement>) => {
  e.currentTarget.blur();
  fn();
};

interface Props {
  hud: HudState;
  title: string;
  shortTitle: string;
  radio: (Line & { id: number }) | null;
  clue: ClueCard | null;
  toasts: ToastItem[];
  caught: { id: number; reason: "caught" | "time"; lives: number } | null;
  isTouch: boolean;
  muted: boolean;
  minimapRef(c: HTMLCanvasElement | null): void;
  onPause(): void;
  onJournal(): void;
  onMute(): void;
}

export function Hud({ hud, title, shortTitle, radio, clue, toasts, caught, isTouch, muted, minimapRef, onPause, onJournal, onMute }: Props) {
  const low = hud.time < 30;
  const det = hud.detection;
  return (
    <div className="pointer-events-none absolute inset-0 z-10 select-none">
      {/* screen effects */}
      <div
        className="absolute inset-0 transition-shadow duration-150"
        style={{
          boxShadow: hud.chased
            ? "inset 0 0 160px rgba(255,20,60,0.75)"
            : `inset 0 0 ${60 + det * 120}px rgba(255,30,60,${det * 0.65})`,
        }}
      />
      {hud.visionActive > 0 && (
        <div className="vision-fx absolute inset-0">
          <div className="scanlines absolute inset-0" />
        </div>
      )}

      {/* top left */}
      <div className="safe-top absolute left-2 top-2 sm:left-4 sm:top-4">
        <div className="panel rounded-2xl px-3 py-2 sm:px-4 sm:py-3">
          <div className="text-[10px] uppercase tracking-[0.2em] text-cyan-300 sm:text-xs">
            <span className="sm:hidden">{shortTitle}</span>
            <span className="hidden sm:inline">{title}</span>
          </div>
          <div className="font-display text-xl font-bold text-amber-200 sm:text-3xl">{hud.score.toLocaleString("ru-RU")}</div>
          <div className="mt-1 flex items-center gap-1 text-lg leading-none">
            {[0, 1, 2].map((i) => (
              <span key={i} className={i < hud.lives ? "text-rose-500 drop-shadow-[0_0_6px_#f43f5e]" : "text-slate-700"}>
                ♥
              </span>
            ))}
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-300">
            {hud.nodesTotal > 0 ? (
              <>
                <span>Узлы</span>
                {Array.from({ length: hud.nodesTotal }, (_, i) => (
                  <span key={i} className={cn("h-2.5 w-2.5 rotate-45", i < hud.nodesDone ? "bg-cyan-300 shadow-[0_0_8px_#67e8f9]" : "bg-rose-600")} />
                ))}
              </>
            ) : (
              <>
                <span>Улики</span>
                {Array.from({ length: hud.required }, (_, i) => (
                  <span key={i} className={cn("h-2.5 w-2.5 rotate-45", i < hud.found ? "bg-amber-300 shadow-[0_0_8px_#fcd34d]" : "border border-slate-500")} />
                ))}
                {hud.bonusFound > 0 && <span className="text-violet-300">★</span>}
              </>
            )}
          </div>
        </div>
      </div>

      {/* timer + alerts */}
      <div className="safe-top absolute left-1/2 top-2 flex -translate-x-1/2 flex-col items-center gap-2 sm:top-4">
        <div
          className={cn(
            "panel rounded-full px-4 py-1 font-display text-lg font-bold tabular-nums sm:px-6 sm:py-2 sm:text-2xl",
            low ? "animate-pulse text-rose-400" : "text-slate-100",
          )}
        >
          {formatTime(hud.time)}
        </div>
        {hud.chased ? (
          <div className="animate-pulse whitespace-nowrap rounded-full bg-rose-600 px-4 py-1 font-display text-xs font-bold text-white shadow-lg shadow-rose-600/50 sm:text-sm">
            ВАС ЗАМЕТИЛИ!
          </div>
        ) : det > 0.03 ? (
          <div className="w-28 sm:w-40">
            <div className="h-1.5 overflow-hidden rounded-full bg-black/70">
              <div className="h-full bg-gradient-to-r from-amber-400 to-rose-500" style={{ width: `${det * 100}%` }} />
            </div>
            <div className="mt-0.5 text-center text-[10px] uppercase tracking-widest text-amber-200">подозрение</div>
          </div>
        ) : null}
      </div>

      {/* top right */}
      <div className="safe-top absolute right-2 top-2 flex flex-col items-end gap-2 sm:right-4 sm:top-4">
        <canvas
          ref={minimapRef}
          width={352}
          height={352}
          className="minimap rounded-2xl border border-indigo-300/25 shadow-xl"
        />
        <div className="pointer-events-auto flex gap-1.5">
          <button className="hud-btn" onClick={blurThen(onJournal)} aria-label="Блокнот">
            📓
          </button>
          <button className="hud-btn" onClick={blurThen(onMute)} aria-label="Звук">
            {muted ? "🔇" : "🔊"}
          </button>
          <button className="hud-btn" onClick={blurThen(onPause)} aria-label="Пауза">
            ⏸
          </button>
        </div>
      </div>

      {/* toasts */}
      <div className="absolute left-1/2 top-44 flex w-max max-w-[92vw] -translate-x-1/2 flex-col items-center gap-2 sm:top-28 short:top-40">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              "animate-rise max-w-[80vw] rounded-xl border px-3 py-1.5 text-center text-xs font-semibold shadow-lg backdrop-blur sm:max-w-md sm:text-sm",
              t.tone === "good" && "border-emerald-400/40 bg-emerald-950/80 text-emerald-200",
              t.tone === "bad" && "border-rose-400/40 bg-rose-950/80 text-rose-200",
              t.tone === "info" && "border-cyan-400/40 bg-slate-950/80 text-cyan-100",
            )}
          >
            {t.text}
          </div>
        ))}
      </div>

      {/* radio */}
      {radio && (
        <div
          key={radio.id}
          className="animate-rise absolute left-2 right-2 top-56 sm:left-4 sm:right-auto sm:top-44 sm:w-80 short:left-1/2 short:top-16 short:-translate-x-1/2"
        >
          <div className={cn("panel flex gap-3 rounded-2xl p-2.5 sm:p-3", (radio.who === "razum" || radio.who === "razumMax") && "border-rose-500/40!")}>
            <Portrait who={radio.who} className="h-12 w-12 rounded-xl sm:h-16 sm:w-16" />
            <div className="min-w-0">
              <div className={cn("text-xs font-bold", CAST[radio.who].color)}>📡 {CAST[radio.who].name}</div>
              <div className={cn("text-xs leading-snug text-slate-100 sm:text-sm", radio.who.startsWith("razum") && "font-mono text-rose-100")}>
                {radio.text}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* clue card */}
      {clue && (
        <div
          key={clue.id}
          className={cn(
            "animate-rise absolute bottom-40 left-3 right-3",
            isTouch
              ? "sm:bottom-3 sm:left-1/2 sm:right-auto sm:w-72 sm:-translate-x-1/2"
              : "sm:bottom-4 sm:left-auto sm:right-4 sm:w-72 lg:w-80",
          )}
        >
          <div
            className={cn(
              "rounded-2xl border p-3 shadow-2xl sm:p-4",
              clue.kind === "fake"
                ? "border-rose-500/60 bg-rose-950/95 text-rose-50"
                : clue.kind === "bonus"
                  ? "border-violet-400/70 bg-violet-950/95 text-violet-50"
                  : "border-amber-300/50 bg-[#1b1710]/95 text-amber-50",
            )}
          >
            <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.2em] opacity-80">
              <span>{clue.kind === "fake" ? "⚠ Ловушка!" : clue.kind === "bonus" ? "★ Секретная улика" : "Новая улика"}</span>
              <span className="font-bold">{clue.points > 0 ? `+${clue.points}` : clue.points}</span>
            </div>
            <div className="mt-1 flex items-start gap-2">
              <span className="text-2xl">{clue.clue.icon}</span>
              <div>
                <div className="font-display text-sm font-bold">{clue.clue.title}</div>
                <div className="mt-1 font-serif text-sm leading-snug opacity-90">{clue.clue.text}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* examine + intuition */}
      <div className="absolute bottom-32 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 sm:bottom-24">
        {hud.intuition && !hud.examine && (
          <div className="animate-pulse whitespace-nowrap rounded-full border border-violet-400/40 bg-violet-950/80 px-3 py-1 text-xs text-violet-200">
            ✨ Интуиция: здесь что-то скрыто {isTouch ? "— 👁" : "— нажмите E"}
          </div>
        )}
        {hud.examine && (
          <div className="w-48 rounded-xl bg-black/70 p-2 backdrop-blur">
            <div className="mb-1 text-center text-xs text-white">{hud.examine.label}</div>
            <div className="h-2 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-gradient-to-r from-amber-300 to-white" style={{ width: `${hud.examine.progress * 100}%` }} />
            </div>
          </div>
        )}
      </div>

      {/* desktop abilities */}
      {!isTouch && (
        <div className="absolute bottom-4 left-4 hidden gap-3 sm:flex">
          <div className="panel relative w-36 overflow-hidden rounded-xl px-3 py-2">
            <div
              className="absolute inset-y-0 left-0 bg-cyan-400/20"
              style={{
                width: hud.visionActive > 0 ? `${(hud.visionActive / 4.5) * 100}%` : `${(1 - hud.visionCooldown) * 100}%`,
              }}
            />
            <div className="relative flex items-center gap-2 text-sm">
              <kbd className="rounded border border-slate-500 bg-slate-800 px-1.5 font-mono text-xs">E</kbd>
              <span className={hud.visionCooldown > 0 && hud.visionActive <= 0 ? "text-slate-500" : "text-cyan-100"}>👁 Дедукция</span>
            </div>
          </div>
          <div className="panel w-40 rounded-xl px-3 py-2">
            <div className="flex items-center gap-2 text-sm">
              <kbd className="rounded border border-slate-500 bg-slate-800 px-1.5 font-mono text-xs">Shift</kbd>
              <span>⚡ Бег</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-black/60">
              <div className="h-full bg-amber-300" style={{ width: `${hud.stamina * 100}%` }} />
            </div>
          </div>
        </div>
      )}

      {/* caught banner */}
      {caught && (
        <div key={caught.id} className="caught-banner absolute inset-0 flex flex-col items-center justify-center bg-rose-950/50">
          <div className="glitch-text font-display text-3xl font-black text-white drop-shadow-[0_0_20px_#f43f5e] sm:text-6xl">
            {caught.reason === "time" ? "ВРЕМЯ ВЫШЛО" : "ВАС ПОЙМАЛИ"}
          </div>
          <div className="mt-3 text-lg text-rose-200">
            {caught.lives > 0 ? `Осталось жизней: ${caught.lives}` : "Расследование провалено"}
          </div>
        </div>
      )}
    </div>
  );
}
