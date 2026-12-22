import { useEffect, type ReactNode } from "react";
import type { LevelConfig } from "../game/types";
import { Portrait } from "./Portrait";

export function formatTime(t: number) {
  const s = Math.max(0, Math.ceil(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Calls fn on Enter; used by single-button screens. */
export function useEnter(fn: () => void) {
  useEffect(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Enter" && !e.repeat && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        fn();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fn]);
}

interface MenuProps {
  best: number;
  bestNight: number;
  save: { level: number; score: number } | null;
  muted: boolean;
  onNew(): void;
  onContinue(): void;
  onEndless(): void;
  onHowTo(): void;
  onMute(): void;
}

export function MainMenu({ best, bestNight, save, muted, onNew, onContinue, onEndless, onHowTo, onMute }: MenuProps) {
  return (
    <div className="absolute inset-0 z-20 overflow-y-auto bg-gradient-to-r from-[#05060f]/95 via-[#05060f]/60 to-transparent">
      <div className="flex min-h-full max-w-xl flex-col justify-center px-6 py-10 sm:px-14 short:max-w-3xl short:py-4">
        <div className="animate-rise">
          <div className="mb-3 font-display text-[10px] uppercase tracking-[0.25em] text-cyan-300/90 sm:text-[11px] sm:tracking-[0.45em] short:mb-1">Нуар-детектив · Ночегорск</div>
          <h1 className="neon-title glitch-title font-display text-6xl font-black tracking-tight text-rose-50 sm:text-8xl short:text-5xl" data-text="РАЗУМ">
            РАЗУМ
          </h1>
          <p className="mt-4 max-w-md font-serif text-base italic leading-relaxed text-slate-300 sm:text-lg short:mt-1 short:text-sm">
            Кто-то в городе называет себя Разумом. Найдите его — даже если ответ вам не понравится.
          </p>
        </div>
        <div className="animate-rise mt-8 flex max-w-sm flex-col gap-3 [animation-delay:150ms] short:mt-3 short:grid short:max-w-xl short:grid-cols-2 short:gap-2">
          {save && (
            <button className="btn btn-primary" onClick={onContinue}>
              Продолжить расследование
              <span className="block text-xs font-medium normal-case tracking-normal opacity-80">
                Уровень {save.level + 1} · {save.score.toLocaleString("ru-RU")} очков
              </span>
            </button>
          )}
          <button className={save ? "btn btn-ghost" : "btn btn-primary"} onClick={onNew}>
            {save ? "Новое расследование" : "Начать расследование"}
          </button>
          <button className="btn btn-ghost" onClick={onEndless}>
            Бесконечная ночь
            <span className="block text-xs font-medium normal-case tracking-normal text-slate-400">
              Уровни без конца, всё сложнее{bestNight > 0 ? ` · рекорд: ночь ${bestNight}` : ""}
            </span>
          </button>
          <div className="flex gap-3">
            <button className="btn btn-ghost flex-1" onClick={onHowTo}>
              Как играть
            </button>
            <button className="btn btn-ghost px-5" onClick={onMute} aria-label="Звук">
              {muted ? "🔇" : "🔊"}
            </button>
          </div>
        </div>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-400 short:mt-3 short:text-xs">
          <span>
            Рекорд: <b className="font-display text-amber-300">{best.toLocaleString("ru-RU")}</b>
          </span>
          <span className="hidden pointer-fine:inline">WASD / стрелки · Shift · E</span>
          <span className="pointer-fine:hidden">Сенсорный джойстик и кнопки</span>
        </div>
      </div>
    </div>
  );
}

function Key({ children }: { children: ReactNode }) {
  return <kbd className="rounded-md border border-slate-500/60 bg-slate-800 px-2 py-0.5 font-mono text-xs text-white">{children}</kbd>;
}

export function HowTo({ onClose }: { onClose(): void }) {
  useEnter(onClose);
  return (
    <div className="overlay">
      <div className="panel animate-rise w-full max-w-2xl rounded-3xl p-5 sm:p-8">
        <h2 className="font-display text-2xl font-bold text-white">Как играть</h2>
        <div className="mt-5 grid gap-6 sm:grid-cols-2">
          <div>
            <h3 className="mb-3 text-sm font-bold uppercase tracking-widest text-cyan-300">Клавиатура</h3>
            <ul className="space-y-2 text-sm text-slate-200">
              <li>
                <Key>W</Key> <Key>A</Key> <Key>S</Key> <Key>D</Key> / стрелки — идти
              </li>
              <li>
                <Key>Shift</Key> — бежать (тратит выносливость, шумит)
              </li>
              <li>
                <Key>E</Key> или <Key>Пробел</Key> — дедукция
              </li>
              <li>
                <Key>J</Key> — блокнот · <Key>Esc</Key> — пауза · <Key>M</Key> — звук
              </li>
            </ul>
            <h3 className="mb-3 mt-5 text-sm font-bold uppercase tracking-widest text-cyan-300">Сенсор</h3>
            <ul className="space-y-2 text-sm text-slate-200">
              <li>Тяните палец по левой части экрана — джойстик</li>
              <li>👁 — дедукция, ⚡ — удерживайте, чтобы бежать</li>
            </ul>
          </div>
          <div>
            <h3 className="mb-3 text-sm font-bold uppercase tracking-widest text-amber-300">Расследование</h3>
            <ul className="space-y-2 text-sm text-slate-200">
              <li>🔶 Постойте рядом с уликой, чтобы осмотреть её</li>
              <li>👁 «Дедукция» замедляет время, открывает скрытые улики и подделки</li>
              <li>🔴 Конусы и круги прожекторов — не попадайтесь</li>
              <li>☎ Соберите всё и идите к телефонной будке</li>
              <li>🧠 В конце уровня сделайте верный вывод</li>
              <li>⭐ Очки: улики, время, скрытность, подделки, дедукция</li>
            </ul>
          </div>
        </div>
        <button className="btn btn-primary mt-7 w-full" onClick={onClose}>
          Понятно
        </button>
      </div>
    </div>
  );
}

interface BriefingProps {
  level: LevelConfig;
  lives: number;
  score: number;
  onStart(): void;
  onMenu(): void;
}

export function Briefing({ level, lives, score, onStart, onMenu }: BriefingProps) {
  useEnter(onStart);
  const stats = [
    ["Тени", level.agents],
    ["Дроны", level.drones],
    [level.nodes ? "Узлы" : "Улики", level.nodes || level.clues.filter((c) => !c.bonus).length],
    ["Время", formatTime(level.time)],
  ];
  return (
    <div className="overlay !bg-black/35">
      <div className="panel animate-rise w-full max-w-lg rounded-3xl p-5 sm:p-7 short:max-w-2xl short:p-4">
        <div className="flex items-center justify-between text-xs uppercase tracking-[0.3em] text-cyan-300">
          <span>{level.endless ? `Ночь ${level.num}` : `Уровень ${level.num} из 5`}</span>
          <span className="text-slate-400">{level.district}</span>
        </div>
        <h2 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl short:mt-1 short:text-xl">{level.title}</h2>
        <p className="mt-3 font-serif text-base text-slate-200 short:mt-1 short:text-sm">{level.objective}</p>
        <div className="mt-4 grid grid-cols-4 gap-2 short:mt-2">
          {stats.map(([k, v]) => (
            <div key={k} className="rounded-xl border border-white/10 bg-white/5 px-2 py-2 text-center short:py-1">
              <div className="font-display text-lg font-bold text-amber-200">{v}</div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">{k}</div>
            </div>
          ))}
        </div>
        <ul className="mt-4 space-y-1.5 text-sm text-slate-300 short:mt-2 short:space-y-0.5 short:text-xs">
          {level.tips.map((t) => (
            <li key={t} className="flex gap-2">
              <span className="text-rose-400">◆</span>
              {t}
            </li>
          ))}
        </ul>
        {!level.endless && level.num === 5 && (
          <div className="mt-4 flex items-center gap-3 rounded-xl border border-rose-500/30 bg-rose-950/40 p-2">
            <Portrait who="razumMax" className="h-14 w-14" />
            <span className="font-mono text-sm text-rose-200">«Твой ход, напарник.»</span>
          </div>
        )}
        <div className="mt-5 flex items-center justify-between text-sm text-slate-400 short:mt-2 short:text-xs">
          <span>
            Жизни: <span className="text-rose-400">{"♥".repeat(Math.max(0, lives))}</span>
          </span>
          <span>
            Счёт: <b className="text-white">{score.toLocaleString("ru-RU")}</b>
          </span>
        </div>
        <div className="mt-4 flex gap-3 short:mt-2">
          <button className="btn btn-ghost short:py-2" onClick={onMenu}>
            Меню
          </button>
          <button className="btn btn-primary flex-1 short:py-2" onClick={onStart}>
            В путь ▸
          </button>
        </div>
      </div>
    </div>
  );
}
