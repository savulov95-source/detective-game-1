import { useCallback, useEffect, useState } from "react";
import { audio } from "../game/audio";
import type { Line } from "../game/types";
import { cn } from "../utils/cn";
import { CAST, Portrait } from "./Portrait";

interface Props {
  lines: Line[];
  chapter?: string;
  onDone(): void;
}

export function Dialog({ lines, chapter, onDone }: Props) {
  const [index, setIndex] = useState(0);
  const [chars, setChars] = useState(0);
  const line = lines[index];
  const full = chars >= line.text.length;
  const evil = line.who === "razum" || line.who === "razumMax";

  useEffect(() => {
    (document.activeElement as HTMLElement | null)?.blur();
  }, []);

  useEffect(() => {
    if (evil) audio.sfx("radio");
  }, [index, evil]);

  useEffect(() => {
    if (full) return;
    const t = window.setTimeout(() => setChars((c) => c + 2), 24);
    return () => window.clearTimeout(t);
  }, [chars, full]);

  const advance = useCallback(() => {
    if (!full) setChars(line.text.length);
    else if (index < lines.length - 1) {
      audio.sfx("click");
      setIndex(index + 1);
      setChars(0);
    } else onDone();
  }, [full, index, line.text.length, lines.length, onDone]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        advance();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [advance]);

  const cast = CAST[line.who];
  return (
    <div
      className={cn(
        "absolute inset-0 z-30 flex cursor-pointer flex-col justify-end p-3 sm:p-6",
        evil ? "bg-gradient-to-t from-rose-950/90 via-black/40 to-transparent" : "bg-gradient-to-t from-black/90 via-black/30 to-transparent",
      )}
      onClick={advance}
    >
      {chapter && (
        <div className="absolute left-0 right-0 top-6 text-center font-display text-xs uppercase tracking-[0.4em] text-slate-300/80 sm:text-sm">
          {chapter}
        </div>
      )}
      <div key={index} className="animate-rise mx-auto flex w-full max-w-3xl flex-col items-start gap-3 sm:flex-row sm:items-end sm:gap-5">
        <Portrait who={line.who} className="h-32 w-32 sm:h-52 sm:w-52" />
        <div className={cn("panel min-h-36 w-full flex-1 rounded-2xl p-4 sm:p-6", evil && "border-rose-500/40!")}>
          {cast.name && (
            <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
              <span className={cn("font-display text-base font-bold sm:text-lg", cast.color, evil && "glitch-text")}>{cast.name}</span>
              <span className="text-xs text-slate-400">{cast.role}</span>
            </div>
          )}
          <p
            className={cn(
              "text-base leading-relaxed sm:text-lg",
              evil ? "font-mono text-rose-100" : line.who === "narrator" ? "font-serif italic text-slate-200" : "font-serif text-slate-100",
            )}
          >
            {line.text.slice(0, chars)}
            <span className="invisible">{line.text.slice(chars)}</span>
          </p>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
            <span>
              {index + 1} / {lines.length}
            </span>
            <div className="flex items-center gap-4">
              <button
                className="rounded px-2 py-1 hover:text-white"
                onClick={(e) => {
                  e.stopPropagation();
                  onDone();
                }}
              >
                Пропустить
              </button>
              <span className="animate-pulse text-slate-200">Дальше ▸</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
