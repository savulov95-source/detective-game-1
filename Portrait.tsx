import detective from "../assets/detective.jpg";
import gordeev from "../assets/gordeev.jpg";
import max from "../assets/max.jpg";
import professor from "../assets/professor.jpg";
import vera from "../assets/vera.jpg";
import viktor from "../assets/viktor.jpg";
import type { Speaker } from "../game/types";
import { cn } from "../utils/cn";

export const CAST: Record<Speaker, { name: string; role: string; color: string; img?: string }> = {
  you: { name: "Вы", role: "детектив Ковалёв", color: "text-amber-300", img: detective },
  max: { name: "Макс Орлов", role: "лучший друг, аналитик", color: "text-sky-300", img: max },
  razum: { name: "РАЗУМ", role: "неизвестный абонент", color: "text-rose-400" },
  razumMax: { name: "РАЗУМ", role: "Макс Орлов", color: "text-rose-400", img: max },
  gordeev: { name: "Комиссар Гордеев", role: "ваш начальник", color: "text-indigo-300", img: gordeev },
  vera: { name: "Вера Соколова", role: "журналистка", color: "text-pink-300", img: vera },
  viktor: { name: "Виктор Лебедев", role: "бывший муж профессора", color: "text-emerald-300", img: viktor },
  professor: { name: "Профессор Лебедева", role: "создательница нейросети", color: "text-cyan-300", img: professor },
  narrator: { name: "", role: "", color: "text-slate-300" },
};

function Unknown() {
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full">
      <rect width="100" height="100" fill="#12040c" />
      <circle cx="50" cy="44" r="40" fill="#ff1f4f" opacity="0.12" />
      <path d="M50 12c-18 0-27 15-26 32 1 10-4 18-12 24l-6 32h88l-6-32c-8-6-13-14-12-24 1-17-8-32-26-32Z" fill="#05020a" />
      <ellipse cx="50" cy="45" rx="17" ry="22" fill="#000" />
      <path d="M38 43l9 3-8 3Z M62 43l-9 3 8 3Z" fill="#ff2b4a" />
      <text x="50" y="92" textAnchor="middle" fontSize="20" fill="#ff5a75">
        ♞
      </text>
    </svg>
  );
}

export function Portrait({ who, className }: { who: Speaker; className?: string }) {
  if (who === "narrator") return null;
  const c = CAST[who];
  const evil = who === "razumMax";
  return (
    <div
      className={cn(
        "relative shrink-0 overflow-hidden rounded-2xl border-2 bg-black shadow-2xl",
        who === "razum" || evil ? "border-rose-500/70 shadow-rose-900/60" : "border-indigo-300/30",
        className,
      )}
    >
      {c.img ? (
        <img
          src={c.img}
          alt={c.name}
          draggable={false}
          className={cn("h-full w-full object-cover", evil && "[filter:grayscale(0.55)_contrast(1.45)_brightness(0.8)]")}
        />
      ) : (
        <Unknown />
      )}
      {evil && (
        <>
          <div className="absolute inset-0 bg-gradient-to-tr from-rose-700 via-rose-600/60 to-fuchsia-900 mix-blend-multiply" />
          <img src={c.img} alt="" draggable={false} className="glitch-slice absolute inset-0 h-full w-full object-cover opacity-70 mix-blend-screen" />
          <div className="scanlines absolute inset-0" />
        </>
      )}
      {who === "razum" && <div className="scanlines absolute inset-0" />}
    </div>
  );
}
