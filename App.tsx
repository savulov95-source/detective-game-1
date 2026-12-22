import { useCallback, useEffect, useRef, useState } from "react";
import { Deduction } from "./components/Deduction";
import { Dialog } from "./components/Dialog";
import { Hud, type ClueCard, type ToastItem } from "./components/Hud";
import { Briefing, HowTo, MainMenu } from "./components/Menu";
import { Confront, EndingScreen, GameOver, Journal, Pause, Report, type JournalEntry } from "./components/Screens";
import { TouchControls } from "./components/TouchControls";
import { audio } from "./game/audio";
import { Engine } from "./game/engine";
import { LEVELS, makeEndlessLevel, PROLOGUE, TWIST, type Ending } from "./game/levels";
import type { EngineEvents, HudState, LevelConfig, LevelResult, Line } from "./game/types";

const MENU_LEVEL: LevelConfig = { ...LEVELS[1], clues: [], coffee: 0, agents: 5, drones: 2, cars: 8 };

const store = {
  get<T>(key: string, fallback: T): T {
    try {
      const v = localStorage.getItem(key);
      return v ? (JSON.parse(v) as T) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* private mode */
    }
  },
};

interface Save {
  level: number;
  score: number;
  lives: number;
  journal: JournalEntry[];
}

type Screen =
  | { name: "menu" }
  | { name: "howto" }
  | { name: "story"; lines: Line[]; chapter?: string; id: number }
  | { name: "briefing" }
  | { name: "playing" }
  | { name: "report"; result: LevelResult }
  | { name: "deduction"; result: LevelResult }
  | { name: "confront" }
  | { name: "ending"; ending: Ending }
  | { name: "gameover" };

export default function App() {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const hudRef = useRef<HudState | null>(null);
  const startRef = useRef({ score: 0, lives: 3, journal: 0 });
  const seedRef = useRef(1);
  const idRef = useRef(0);

  const [screen, setScreen] = useState<Screen>({ name: "menu" });
  const [level, setLevel] = useState<LevelConfig>(MENU_LEVEL);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [journal, setJournal] = useState<JournalEntry[]>([]);
  const [hud, setHud] = useState<HudState | null>(null);
  const [paused, setPaused] = useState(false);
  const [journalOpen, setJournalOpen] = useState(false);
  const [muted, setMuted] = useState(() => store.get("razum.muted", false));
  const [best, setBest] = useState(() => store.get("razum.best", 0));
  const [bestNight, setBestNight] = useState(() => store.get("razum.night", 0));
  const [save, setSave] = useState<Save | null>(() => store.get<Save | null>("razum.save", null));
  const [radio, setRadio] = useState<(Line & { id: number })[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [clueCard, setClueCard] = useState<ClueCard | null>(null);
  const [caught, setCaught] = useState<{ id: number; reason: "caught" | "time"; lives: number } | null>(null);
  const [isTouch, setTouch] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  const [glError, setGlError] = useState(false);

  const screenRef = useRef(screen.name);
  const journalOpenRef = useRef(journalOpen);
  screenRef.current = screen.name;
  journalOpenRef.current = journalOpen;

  const updateBest = (s: number) => {
    setBest((b) => {
      const v = Math.max(b, s);
      store.set("razum.best", v);
      return v;
    });
  };

  const writeSave = (s: Save | null) => {
    store.set("razum.save", s);
    setSave(s);
  };

  const clearTransient = () => {
    setRadio([]);
    setToasts([]);
    setClueCard(null);
    setCaught(null);
  };

  // --------------------------------------------------------------- engine events
  const events = useRef<EngineEvents>(null as unknown as EngineEvents);
  events.current = {
    hud: (h) => {
      hudRef.current = h;
      setHud(h);
    },
    clue: (clue, kind, points) => {
      const id = ++idRef.current;
      setClueCard({ id, clue, kind, points });
      if (kind !== "fake") setJournal((j) => [...j, { level: level.title, clue }]);
    },
    radio: (lines) => setRadio((q) => [...q, ...lines.map((l) => ({ ...l, id: ++idRef.current }))].slice(-4)),
    toast: (text, tone) => {
      const id = ++idRef.current;
      setToasts((t) => [...t.slice(-2), { id, text, tone }]);
      window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2800);
    },
    lifeLost: (reason, left) => {
      const id = ++idRef.current;
      setCaught({ id, reason, lives: left });
      window.setTimeout(() => setCaught((c) => (c?.id === id ? null : c)), 1400);
    },
    complete: (result) => {
      engineRef.current?.setMode("cinematic");
      const bonusLife = !level.endless || level.num % 2 === 0 ? 1 : 0;
      setScore(result.score);
      setLives(Math.min(3, result.lives + bonusLife));
      updateBest(result.score);
      if (level.endless && level.num > bestNight) {
        setBestNight(level.num);
        store.set("razum.night", level.num);
      }
      clearTransient();
      setScreen({ name: "report", result });
    },
    gameOver: () => {
      const s = hudRef.current?.score ?? score;
      setScore(s);
      updateBest(s);
      if (!level.endless) {
        // "continue" from the menu retries this level with full health
        const { score: atStart, journal: count } = startRef.current;
        writeSave({ level: level.num - 1, score: atStart, lives: 3, journal: journal.slice(0, count) });
      }
      window.setTimeout(() => {
        if (screenRef.current !== "playing") return; // player already left the level
        engineRef.current?.setMode("cinematic");
        clearTransient();
        setPaused(false);
        setJournalOpen(false);
        setScreen({ name: "gameover" });
      }, 1500);
    },
    villain: () => {
      setScore(hudRef.current?.score ?? score);
      setLives(hudRef.current?.lives ?? lives);
      clearTransient();
      engineRef.current?.focusVillain();
      setScreen({ name: "confront" });
    },
  };

  // --------------------------------------------------------------- engine lifecycle
  useEffect(() => {
    const proxy: EngineEvents = {
      hud: (h) => events.current.hud(h),
      clue: (c, k, p) => events.current.clue(c, k, p),
      radio: (l) => events.current.radio(l),
      toast: (t, tone) => events.current.toast(t, tone),
      lifeLost: (r, l) => events.current.lifeLost(r, l),
      complete: (r) => events.current.complete(r),
      gameOver: () => events.current.gameOver(),
      villain: () => events.current.villain(),
    };
    void document.fonts?.load("40px 'Russo One'", "АБВ");
    let engine: Engine;
    try {
      engine = new Engine(hostRef.current!, proxy);
    } catch (err) {
      console.error(err);
      setGlError(true);
      return;
    }
    engine.loadLevel(MENU_LEVEL, 0, 3);
    engine.setMode("attract");
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setPaused(screen.name === "playing" && (paused || journalOpen));
  }, [paused, journalOpen, screen.name]);

  useEffect(() => {
    audio.setMuted(muted);
    store.set("razum.muted", muted);
  }, [muted]);

  useEffect(() => {
    const unlock = () => audio.unlock();
    const touch = () => setTouch(true);
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === "KeyM") setMuted((m) => !m);
      if (screenRef.current !== "playing") return;
      if (e.code === "Escape" || e.code === "KeyP") {
        if (journalOpenRef.current) setJournalOpen(false);
        else setPaused((p) => !p);
      }
      if (e.code === "KeyJ") setJournalOpen((o) => !o);
    };
    const onVisibility = () => {
      if (document.hidden && screenRef.current === "playing") setPaused(true);
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    window.addEventListener("keydown", onKey);
    window.addEventListener("touchstart", touch, { once: true });
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("touchstart", touch);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const currentRadio = radio[0] ?? null;
  const radioId = currentRadio?.id;
  const radioLength = currentRadio?.text.length ?? 0;
  const isPlaying = screen.name === "playing" && !paused && !journalOpen;

  useEffect(() => {
    if (radioId === undefined || !isPlaying) return;
    const t = window.setTimeout(() => setRadio((q) => q.slice(1)), 2500 + radioLength * 45);
    return () => window.clearTimeout(t);
  }, [radioId, radioLength, isPlaying]);

  useEffect(() => {
    if (radioId !== undefined) audio.sfx("radio");
  }, [radioId]);

  useEffect(() => {
    if (!clueCard || !isPlaying) return;
    const t = window.setTimeout(() => setClueCard(null), 6000);
    return () => window.clearTimeout(t);
  }, [clueCard, isPlaying]);

  // --------------------------------------------------------------- flow
  const openLevel = (
    cfg: LevelConfig,
    startScore: number,
    startLives: number,
    entries: JournalEntry[],
    intro: Line[],
    chapter?: string,
  ) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.loadLevel(cfg, startScore, startLives);
    engine.setMode("cinematic");
    startRef.current = { score: startScore, lives: startLives, journal: entries.length };
    setLevel(cfg);
    setScore(startScore);
    setLives(startLives);
    setJournal(entries);
    setPaused(false);
    setJournalOpen(false);
    clearTransient();
    if (!cfg.endless) writeSave({ level: cfg.num - 1, score: startScore, lives: startLives, journal: entries });
    setScreen(intro.length ? { name: "story", lines: intro, chapter, id: ++idRef.current } : { name: "briefing" });
  };

  const startCampaign = () => {
    audio.unlock();
    openLevel(LEVELS[0], 0, 3, [], [...PROLOGUE, ...LEVELS[0].intro], "Пролог");
  };

  const continueCampaign = () => {
    if (!save) return;
    audio.unlock();
    const cfg = LEVELS[Math.min(save.level, LEVELS.length - 1)];
    openLevel(cfg, save.score, save.lives, save.journal, cfg.intro, `Глава ${cfg.num}`);
  };

  const startEndless = () => {
    audio.unlock();
    seedRef.current = 1 + Math.floor(Math.random() * 100000);
    const cfg = makeEndlessLevel(1, seedRef.current);
    openLevel(cfg, 0, 3, [], cfg.intro, "Бесконечная ночь");
  };

  const startLevel = () => {
    audio.unlock();
    audio.sfx("click");
    (document.activeElement as HTMLElement | null)?.blur();
    clearTransient();
    setScreen({ name: "playing" });
    engineRef.current?.setMode("play");
  };

  const toMenu = () => {
    engineRef.current?.loadLevel(MENU_LEVEL, 0, 3);
    engineRef.current?.setMode("attract");
    setPaused(false);
    setJournalOpen(false);
    clearTransient();
    setScreen({ name: "menu" });
  };

  const restartLevel = (withLives: number) => {
    const s = startRef.current;
    openLevel(level, s.score, withLives, journal.slice(0, s.journal), []);
  };

  const afterReport = (result: LevelResult) => {
    if (level.endless) {
      const cfg = makeEndlessLevel(level.num + 1, seedRef.current);
      openLevel(cfg, result.score, lives, journal, []);
    } else if (level.deduction) {
      setScreen({ name: "deduction", result });
    } else toMenu();
  };

  const afterDeduction = (points: number) => {
    const total = score + points;
    updateBest(total);
    const next = LEVELS[level.num]; // level.num is 1-based
    if (level.num === 4) openLevel(next, total, lives, journal, [...TWIST, ...next.intro], "Раскрытие");
    else openLevel(next, total, lives, journal, next.intro, `Глава ${next.num}`);
  };

  const chooseEnding = (ending: Ending) => {
    const total = score + ending.bonus;
    setScore(total);
    updateBest(total);
    writeSave(null);
    setScreen({ name: "ending", ending });
  };

  const applyPenalty = useCallback((p: number) => setScore((s) => Math.max(0, s - p)), []);
  const minimapRef = useCallback((c: HTMLCanvasElement | null) => engineRef.current?.setMinimap(c), []);
  const toggleMute = () => setMuted((m) => !m);
  const hasKnight = journal.some((e) => e.clue.id === "knight2");

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#070913] text-slate-100">
      <div ref={hostRef} className="absolute inset-0 touch-none" />
      <div className="vignette pointer-events-none absolute inset-0" />

      {glError && (
        <div className="overlay">
          <div className="panel max-w-md rounded-3xl p-6 text-center">
            Для игры нужен WebGL. Включите аппаратное ускорение или откройте в другом браузере.
          </div>
        </div>
      )}

      {screen.name === "menu" && !glError && (
        <MainMenu
          best={best}
          bestNight={bestNight}
          save={save}
          muted={muted}
          onNew={startCampaign}
          onContinue={continueCampaign}
          onEndless={startEndless}
          onHowTo={() => setScreen({ name: "howto" })}
          onMute={toggleMute}
        />
      )}
      {screen.name === "howto" && <HowTo onClose={() => setScreen({ name: "menu" })} />}
      {screen.name === "story" && (
        <Dialog key={screen.id} lines={screen.lines} chapter={screen.chapter} onDone={() => setScreen({ name: "briefing" })} />
      )}
      {screen.name === "briefing" && <Briefing level={level} lives={lives} score={score} onStart={startLevel} onMenu={toMenu} />}

      {screen.name === "playing" && hud && (
        <>
          <Hud
            hud={hud}
            title={level.endless ? level.title : `${level.num}. ${level.title}`}
            shortTitle={level.endless ? `Ночь ${level.num}` : `Уровень ${level.num}`}
            radio={currentRadio}
            clue={clueCard}
            toasts={toasts}
            caught={caught}
            isTouch={isTouch}
            muted={muted}
            minimapRef={minimapRef}
            onPause={() => setPaused(true)}
            onJournal={() => setJournalOpen(true)}
            onMute={toggleMute}
          />
          {isTouch && !paused && !journalOpen && <TouchControls hud={hud} />}
          {paused && !journalOpen && (
            <Pause
              muted={muted}
              onResume={() => setPaused(false)}
              onJournal={() => setJournalOpen(true)}
              onRestart={() => restartLevel(Math.max(1, Math.min(startRef.current.lives, hud.lives)))}
              onMute={toggleMute}
              onMenu={toMenu}
            />
          )}
        </>
      )}

      {screen.name === "report" && <Report level={level} result={screen.result} onNext={() => afterReport(screen.result)} />}
      {screen.name === "deduction" && level.deduction && (
        <Deduction
          key={level.id}
          deduction={level.deduction}
          clues={screen.result.clues}
          onPenalty={applyPenalty}
          onDone={afterDeduction}
          onJournal={() => setJournalOpen(true)}
        />
      )}
      {screen.name === "confront" && <Confront hasKnight={hasKnight} onChoose={chooseEnding} />}
      {screen.name === "ending" && (
        <EndingScreen ending={screen.ending} score={score} best={best} onMenu={toMenu} onEndless={startEndless} />
      )}
      {screen.name === "gameover" && (
        <GameOver
          score={score}
          best={best}
          night={level.endless ? level.num : undefined}
          onRetry={() => (level.endless ? startEndless() : restartLevel(3))}
          onMenu={toMenu}
        />
      )}

      {journalOpen && <Journal entries={journal} onClose={() => setJournalOpen(false)} />}
    </div>
  );
}
