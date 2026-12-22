import { useCallback, useEffect, useState } from "react";
import { audio } from "../game/audio";
import type { Clue, Deduction as DeductionT } from "../game/types";
import { cn } from "../utils/cn";
import { useEnter } from "./Menu";
import { Portrait } from "./Portrait";

interface Props {
  deduction: DeductionT;
  clues: Clue[];
  onPenalty(points: number): void;
  onDone(points: number): void;
  onJournal(): void;
}

export function Deduction({ deduction, clues, onPenalty, onDone, onJournal }: Props) {
  const [wrong, setWrong] = useState<number[]>([]);
  const [last, setLast] = useState<number | null>(null);
  const [solved, setSolved] = useState(false);
  const points = wrong.length === 0 ? 1500 : wrong.length === 1 ? 750 : 250;

  const choose = useCallback(
    (i: number) => {
      const o = deduction.options[i];
      if (!o || solved || wrong.includes(i)) return;
      setLast(i);
      if (o.correct) {
        setSolved(true);
        audio.sfx("success");
      } else {
        setWrong([...wrong, i]);
        audio.sfx("fail");
        onPenalty(250);
      }
    },
    [deduction, solved, wrong, onPenalty],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= deduction.options.length) choose(n - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choose, deduction]);

  const finish = useCallback(() => {
    if (solved) onDone(points);
  }, [solved, points, onDone]);
  useEnter(finish);

  return (
    <div className="overlay !items-start lg:!items-center">
      <div className="animate-rise grid w-full max-w-5xl gap-4 lg:grid-cols-[1fr_1.25fr]">
        <div className="cork rounded-3xl p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="font-display text-xs uppercase tracking-[0.3em] text-amber-200/90">Доска улик</span>
            <button className="rounded-lg bg-black/40 px-2.5 py-1 text-xs font-semibold text-amber-100 hover:bg-black/60" onClick={onJournal}>
              📓 Весь блокнот
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
            {clues.map((c, i) => (
              <div
                key={c.id}
                className="relative rounded-md bg-[#efe6d2] px-3 py-2 text-slate-900 shadow-lg"
                style={{ transform: `rotate(${((i % 3) - 1) * 0.8}deg)` }}
              >
                <span className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full bg-rose-600 shadow" />
                <div className="text-sm font-bold">
                  {c.icon} {c.title}
                </div>
                <div className="font-serif text-xs leading-snug">{c.text}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="panel rounded-3xl p-4 sm:p-6">
          <div className="text-xs uppercase tracking-[0.3em] text-cyan-300">Дедукция</div>
          <h2 className="mt-2 font-display text-xl font-bold text-white sm:text-2xl">{deduction.question}</h2>
          <div className="mt-4 space-y-2.5">
            {deduction.options.map((o, i) => {
              const isWrong = wrong.includes(i);
              const isRight = solved && o.correct;
              return (
                <button
                  key={o.label}
                  disabled={solved || isWrong}
                  onClick={() => choose(i)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition sm:p-3",
                    isRight
                      ? "border-emerald-400 bg-emerald-500/20"
                      : isWrong
                        ? "shake border-rose-500/60 bg-rose-900/30 opacity-60"
                        : "border-white/10 bg-white/5 enabled:hover:border-cyan-300/60 enabled:hover:bg-cyan-400/10",
                  )}
                >
                  {o.who ? (
                    <Portrait who={o.who} className="h-12 w-12 rounded-xl" />
                  ) : (
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 font-display text-indigo-200">
                      {i + 1}
                    </span>
                  )}
                  <span className="text-sm font-semibold text-slate-100 sm:text-base">{o.label}</span>
                </button>
              );
            })}
          </div>
          {last !== null && (
            <div
              key={`${last}-${solved}`}
              className={cn(
                "animate-rise mt-4 rounded-2xl p-3 font-serif text-sm sm:text-base",
                solved ? "bg-emerald-950/70 text-emerald-100" : "bg-rose-950/70 text-rose-100",
              )}
            >
              <b className="font-sans">{solved ? `Верно! +${points}. ` : "Не сходится. −250. "}</b>
              {deduction.options[last].feedback}
            </div>
          )}
          {solved && (
            <div className="animate-rise mt-3 [animation-delay:250ms]">
              <p className="font-serif italic text-amber-100">{deduction.conclusion}</p>
              <button className="btn btn-primary mt-4 w-full" onClick={finish}>
                Продолжить ▸
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
