export type Speaker =
  | "you"
  | "max"
  | "razum"
  | "razumMax"
  | "gordeev"
  | "vera"
  | "viktor"
  | "professor"
  | "narrator";

export interface Line {
  who: Speaker;
  text: string;
}

export interface Clue {
  id: string;
  icon: string;
  title: string;
  text: string;
  hidden?: boolean;
  bonus?: boolean;
}

export interface Option {
  label: string;
  feedback: string;
  correct?: boolean;
  who?: Speaker;
}

export interface Deduction {
  question: string;
  options: Option[];
  conclusion: string;
}

export type RadioEvent =
  | "start"
  | "firstClue"
  | "allClues"
  | "spotted"
  | "fake"
  | "node1"
  | "node2"
  | "node3"
  | "node4";

export interface Mood {
  fog: number;
  accent: number;
  accent2: number;
}

export interface LevelConfig {
  id: string;
  num: number;
  endless?: boolean;
  title: string;
  district: string;
  objective: string;
  tips: string[];
  intro: Line[];
  seed: number;
  blocks: [number, number];
  clues: Clue[];
  fakes: Clue[];
  nodes: number;
  coffee: number;
  cars: number;
  agents: number;
  drones: number;
  time: number;
  patrolSpeed: number;
  chaseSpeed: number;
  viewRange: number;
  viewAngle: number;
  detectTime: number;
  rain: number;
  mood: Mood;
  radio: Partial<Record<RadioEvent, Line[]>>;
  deduction?: Deduction;
}

export interface HudState {
  score: number;
  lives: number;
  time: number;
  found: number;
  required: number;
  bonusFound: number;
  nodesDone: number;
  nodesTotal: number;
  stamina: number;
  visionActive: number;
  visionCooldown: number;
  detection: number;
  chased: boolean;
  examine: { progress: number; label: string } | null;
  exitOpen: boolean;
  intuition: boolean;
}

export interface LevelResult {
  timeLeft: number;
  timeBonus: number;
  ghost: boolean;
  ghostBonus: number;
  fakesAvoided: number;
  fakeBonus: number;
  levelBonus: number;
  score: number;
  lives: number;
  clues: Clue[];
}

export type Tone = "good" | "bad" | "info";

export interface EngineEvents {
  hud(state: HudState): void;
  clue(clue: Clue, kind: "real" | "fake" | "bonus", points: number): void;
  radio(lines: Line[]): void;
  toast(text: string, tone: Tone): void;
  lifeLost(reason: "caught" | "time", livesLeft: number): void;
  complete(result: LevelResult): void;
  gameOver(): void;
  villain(): void;
}
