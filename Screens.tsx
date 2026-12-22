import { useState } from "react";
import { audio } from "../game/audio";
import { CONFRONT, ENDINGS, type Ending } from "../game/levels";
import type { Clue, LevelConfig, LevelResult } from "../game/types";
import { cn } from "../utils/cn";
import { Dialog } from "./Dialog";
import { useEnter } from "./Menu";
import { Portrait } from "./Portrait";

const fmt = (n: number) => n.toLocaleString("ru-RU");

export function Report({ level, result, onNext }: { level: LevelConfig; result: LevelResult; onNext(): void }) {
  useEnter(onNext);
  const rows: [string, number, boolean][] = [
    [`Уровень пройден`, result.levelBonus, true],
    [`Остаток времени: ${result.timeLeft} с`, result.timeBonus, true],
    [result.ghost ? "Призрак: вас ни разу не заметили" : "Призрак (вас заметили)", result.ghostBonus, result.ghost],
    ...(level.fakes.length
      ? ([[`Не попались на подделки: ${result.fakesAvoided}/${level.fakes.length}`, result.fakeBonus, result.fakesAvoided > 0]] as [
          string,
          number,
          boolean,
        ][])
      : []),
  ];
  return (
    <div className="overlay">
      <div className="panel animate-rise w-full max-w-md rounded-3xl p-5 sm:p-7 short:max-w-lg short:p-4">
        <div className="text-xs uppercase tracking-[0.3em] text-emerald-300">Отчёт детектива</div>
        <h2 className="mt-1 font-display text-2xl font-bold text-white">{level.title}</h2>
        <div className="mt-5 space-y-2 short:mt-2 short:space-y-1">
          {rows.map(([label, value, ok], i) => (
            <div
              key={label}
              className="animate-rise flex items-center justify-between rounded-xl bg-white/5 px-3 py-2 text-sm short:py-1"
              style={{ animationDelay: `${150 + i * 130}ms` }}
            >
              <span className={ok ? "text-slate-200" : "text-slate-500"}>{label}</span>
              <span className={cn("font-display font-bold", ok ? "text-amber-200" : "text-slate-600")}>+{fmt(value)}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2 short:hidden">
          {result.clues.map((c) => (
            <span key={c.id} title={c.title} className="rounded-lg bg-amber-500/15 px-2 py-1 text-lg">
              {c.icon}
            </span>
          ))}
        </div>
        <div className="mt-5 flex items-end justify-between border-t border-white/10 pt-4 short:mt-2 short:pt-2">
          <span className="text-sm uppercase tracking-widest text-slate-400">Счёт</span>
          <span className="font-display text-3xl font-black text-amber-300">{fmt(result.score)}</span>
        </div>
        <button className="btn btn-primary mt-5 w-full short:mt-2 short:py-2" onClick={onNext}>
          {level.endless ? "Следующая ночь ▸" : "К выводам ▸"}
        </button>
      </div>
    </div>
  );
}

export interface JournalEntry {
  level: string;
  clue: Clue;
}

export function Journal({ entries, onClose }: { entries: JournalEntry[]; onClose(): void }) {
  const groups = entries.reduce<Record<string, Clue[]>>((acc, e) => {
    (acc[e.level] ??= []).push(e.clue);
    return acc;
  }, {});
  return (
    <div className="overlay z-40!">
      <div className="notebook animate-rise flex max-h-full w-full max-w-lg flex-col rounded-2xl p-5 text-slate-900 sm:p-7">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-2xl font-bold">Блокнот детектива</h2>
          <button className="rounded-full bg-slate-900/10 px-3 py-1 text-lg hover:bg-slate-900/20" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </div>
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
          {entries.length === 0 && <p className="font-serif italic text-slate-600">Пока пусто. Город ждёт, когда вы начнёте искать.</p>}
          {Object.entries(groups).map(([level, clues]) => (
            <div key={level} className="mt-3">
              <h3 className="border-b border-rose-800/30 pb-1 font-serif text-sm font-bold uppercase tracking-wider text-rose-900">{level}</h3>
              {clues.map((c) => (
                <div key={c.id} className="mt-2 flex gap-2">
                  <span className="text-xl">{c.icon}</span>
                  <div>
                    <div className="font-serif font-bold">{c.title}</div>
                    <div className="font-serif text-sm leading-snug text-slate-700">{c.text}</div>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface PauseProps {
  muted: boolean;
  onResume(): void;
  onJournal(): void;
  onRestart(): void;
  onMute(): void;
  onMenu(): void;
}

export function Pause({ muted, onResume, onJournal, onRestart, onMute, onMenu }: PauseProps) {
  return (
    <div className="overlay">
      <div className="panel animate-rise flex w-full max-w-xs flex-col gap-3 rounded-3xl p-6 text-center">
        <h2 className="mb-2 font-display text-2xl font-bold text-white">Пауза</h2>
        <button className="btn btn-primary" onClick={onResume}>
          Продолжить
        </button>
        <button className="btn btn-ghost" onClick={onJournal}>
          📓 Блокнот
        </button>
        <button className="btn btn-ghost" onClick={onRestart}>
          Начать уровень заново
        </button>
        <button className="btn btn-ghost" onClick={onMute}>
          {muted ? "🔇 Звук выключен" : "🔊 Звук включён"}
        </button>
        <button className="btn btn-ghost" onClick={onMenu}>
          В главное меню
        </button>
      </div>
    </div>
  );
}

export function GameOver({
  score,
  best,
  night,
  onRetry,
  onMenu,
}: {
  score: number;
  best: number;
  night?: number;
  onRetry(): void;
  onMenu(): void;
}) {
  return (
    <div className="overlay !bg-rose-950/60">
      <div className="panel animate-rise w-full max-w-sm rounded-3xl p-7 text-center short:p-4">
        <Portrait who="razum" className="mx-auto h-24 w-24 short:hidden" />
        <h2 className="glitch-text mt-4 font-display text-2xl font-black text-rose-300 short:mt-0 short:text-xl">Дело закрыто… Разумом</h2>
        <p className="mt-2 font-mono text-sm text-slate-300">«Предсказуемо, детектив.»</p>
        {night !== undefined && <p className="mt-3 text-slate-200 short:mt-1">Вы продержались до ночи {night}</p>}
        <div className="mt-4 font-display text-4xl font-black text-amber-300 short:mt-2 short:text-2xl">{fmt(score)}</div>
        <div className="text-xs uppercase tracking-widest text-slate-400">Рекорд: {fmt(best)}</div>
        <div className="mt-6 flex flex-col gap-3 short:mt-3 short:flex-row">
          <button className="btn btn-primary short:flex-1" onClick={onRetry}>
            {night !== undefined ? "Начать заново" : "Повторить уровень"}
          </button>
          <button className="btn btn-ghost" onClick={onMenu}>
            В меню
          </button>
        </div>
      </div>
    </div>
  );
}

export function Confront({ hasKnight, onChoose }: { hasKnight: boolean; onChoose(e: Ending): void }) {
  const [talking, setTalking] = useState(true);
  if (talking) return <Dialog lines={CONFRONT} chapter="Эндшпиль" onDone={() => setTalking(false)} />;
  return (
    <div className="overlay !bg-black/50">
      <div className="panel animate-rise w-full max-w-xl rounded-3xl p-5 sm:p-7">
        <div className="flex items-center gap-4">
          <Portrait who="max" className="h-24 w-24" />
          <div>
            <div className="text-xs uppercase tracking-[0.3em] text-amber-300">Ваш ход</div>
            <h2 className="mt-1 font-display text-xl font-bold text-white">Он ждёт решения</h2>
          </div>
        </div>
        <div className="mt-5 space-y-3">
          {ENDINGS.map((e) => {
            const locked = e.id === "secret" && !hasKnight;
            return (
              <button
                key={e.id}
                disabled={locked}
                onClick={() => {
                  audio.sfx("success");
                  onChoose(e);
                }}
                className={cn(
                  "w-full rounded-2xl border p-4 text-left font-serif text-base transition",
                  locked
                    ? "cursor-not-allowed border-white/5 bg-white/[0.03] text-slate-600"
                    : e.id === "secret"
                      ? "border-violet-400/60 bg-violet-500/15 text-violet-100 hover:bg-violet-500/30"
                      : "border-white/15 bg-white/5 text-slate-100 hover:border-cyan-300/60 hover:bg-cyan-400/10",
                )}
              >
                {locked ? "🔒 Секретный ход — нужна особая улика из башни «Омега»" : e.choice}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function EndingScreen({
  ending,
  score,
  best,
  onMenu,
  onEndless,
}: {
  ending: Ending;
  score: number;
  best: number;
  onMenu(): void;
  onEndless(): void;
}) {
  return (
    <div className="overlay !bg-black/60">
      <div className="panel animate-rise w-full max-w-2xl rounded-3xl p-6 text-center sm:p-10">
        <div className="text-xs uppercase tracking-[0.4em] text-cyan-300">Концовка</div>
        <h2 className="neon-title mt-2 font-display text-3xl font-black text-white sm:text-5xl">{ending.title}</h2>
        <div className="mt-6 flex justify-center gap-3">
          <Portrait who="you" className="h-20 w-20 sm:h-28 sm:w-28" />
          <Portrait who="max" className="h-20 w-20 sm:h-28 sm:w-28" />
        </div>
        {ending.text.map((t, i) => (
          <p key={t} className="animate-rise mt-4 font-serif text-base leading-relaxed text-slate-200 sm:text-lg" style={{ animationDelay: `${400 + i * 500}ms` }}>
            {t}
          </p>
        ))}
        <div className="mt-7 border-t border-white/10 pt-5">
          <div className="text-xs uppercase tracking-widest text-slate-400">Итоговый счёт (бонус концовки +{fmt(ending.bonus)})</div>
          <div className="font-display text-4xl font-black text-amber-300">{fmt(score)}</div>
          <div className="text-sm text-slate-400">Рекорд: {fmt(best)}</div>
        </div>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button className="btn btn-primary flex-1" onClick={onEndless}>
            Бесконечная ночь
          </button>
          <button className="btn btn-ghost flex-1" onClick={onMenu}>
            В меню
          </button>
        </div>
      </div>
    </div>
  );
}
