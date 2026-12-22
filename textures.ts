import * as THREE from "three";
import type { Grid, Rng, Vec2 } from "./nav";

export function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
}

export function canvasTexture(c: HTMLCanvasElement, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
export const rgba = (n: number, a: number) => `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;

/** World size of one facade tile. */
export const FACADE_TILE = 3.2;

export function facadeTextures(rng: Rng, style: number) {
  const walls = ["#1c1a2e", "#121c33", "#221a30", "#10242a", "#1d1b24"];
  const warm = [
    ["#ffcf7a", "#ffb35c", "#ffe2a8"],
    ["#8fdcff", "#5fb8ff", "#c7efff"],
    ["#ffcf7a", "#ff7ad9", "#b58cff"],
    ["#7dffd6", "#ffd28a", "#9ee7ff"],
    ["#ffb35c", "#ff9a5c", "#ffe2a8"],
  ];
  const litChance = [0.34, 0.3, 0.26, 0.28, 0.2][style % 5];
  const [map, m] = makeCanvas(256, 256);
  const [emi, e] = makeCanvas(256, 256);
  m.fillStyle = walls[style % 5];
  m.fillRect(0, 0, 256, 256);
  e.fillStyle = "#000";
  e.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 900; k++) {
    m.fillStyle = `rgba(${rng() < 0.5 ? "255,255,255" : "0,0,0"},${rng() * 0.06})`;
    m.fillRect(rng() * 256, rng() * 256, 2, 2 + rng() * 6);
  }
  const cols = 4;
  const rows = 3;
  const cw = 256 / cols;
  const rh = 256 / rows;
  for (let row = 0; row < rows; row++) {
    m.fillStyle = "rgba(0,0,0,0.28)";
    m.fillRect(0, row * rh, 256, 5);
    for (let col = 0; col < cols; col++) {
      const x = col * cw + 14;
      const y = row * rh + 20;
      const w = cw - 28;
      const h = rh - 36;
      m.fillStyle = "#05070f";
      m.fillRect(x - 3, y - 3, w + 6, h + 8);
      const lit = rng() < litChance;
      if (lit) {
        const color = warm[style % 5][Math.floor(rng() * 3)];
        const grad = e.createLinearGradient(x, y, x, y + h);
        grad.addColorStop(0, color);
        grad.addColorStop(1, "#3a2420");
        e.fillStyle = grad;
        e.fillRect(x, y, w, h);
        m.fillStyle = color;
        m.fillRect(x, y, w, h);
        // curtains / silhouettes
        if (rng() < 0.45) {
          e.fillStyle = "rgba(0,0,0,0.6)";
          e.fillRect(x, y, w * (0.2 + rng() * 0.4), h * (0.3 + rng() * 0.6));
        }
        e.fillStyle = "#000";
        e.fillRect(x + w / 2 - 1, y, 2, h);
      } else {
        m.fillStyle = "#0d1430";
        m.fillRect(x, y, w, h);
        m.fillStyle = "rgba(120,160,255,0.12)";
        m.beginPath();
        m.moveTo(x, y);
        m.lineTo(x + w * 0.6, y);
        m.lineTo(x, y + h * 0.6);
        m.fill();
      }
      m.fillStyle = "#3a3650";
      m.fillRect(x - 4, y + h + 3, w + 8, 4);
    }
  }
  return { map: canvasTexture(map, true), emissive: canvasTexture(emi, true) };
}

export interface GroundGlow {
  x: number;
  z: number;
  color: number;
  radius: number;
  strength: number;
  streak?: number;
}

export function groundTextures(
  grid: Grid,
  isStreet: (i: number, j: number) => boolean,
  glows: GroundGlow[],
  rng: Rng,
) {
  const S = Math.min(48, Math.floor(1300 / Math.max(grid.w, grid.h)));
  const W = grid.w * S;
  const H = grid.h * S;
  const k = S / grid.cell;
  const [map, m] = makeCanvas(W, H);
  const [emi, e] = makeCanvas(W, H);
  e.fillStyle = "#000";
  e.fillRect(0, 0, W, H);

  for (let j = 0; j < grid.h; j++) {
    for (let i = 0; i < grid.w; i++) {
      const x = i * S;
      const y = j * S;
      if (isStreet(i, j)) {
        m.fillStyle = "#171b2a";
        m.fillRect(x, y, S, S);
      } else {
        m.fillStyle = "#2a2f45";
        m.fillRect(x, y, S, S);
        m.strokeStyle = "rgba(0,0,0,0.35)";
        m.lineWidth = 1;
        for (let t = 0; t <= 3; t++) {
          m.strokeRect(x + (t * S) / 3, y, S / 3, S / 2);
          m.strokeRect(x + (t * S) / 3, y + S / 2, S / 3, S / 2);
        }
      }
    }
  }
  for (let n = 0; n < W * H * 0.008; n++) {
    m.fillStyle = `rgba(${rng() < 0.5 ? "170,180,220" : "0,0,0"},${0.08 + rng() * 0.12})`;
    m.fillRect(rng() * W, rng() * H, 2, 2);
  }

  // road markings
  const mark = (x: number, y: number, w: number, h: number) => {
    m.fillStyle = "rgba(215,200,140,0.5)";
    m.fillRect(x, y, w, h);
    e.fillStyle = "rgba(120,100,60,0.45)";
    e.fillRect(x, y, w, h);
  };
  const zebra = (x: number, y: number, horizontal: boolean) => {
    m.fillStyle = "rgba(220,225,240,0.28)";
    for (let t = 0.12; t < 0.95; t += 0.22) {
      if (horizontal) m.fillRect(x + t * S, y + S * 0.15, S * 0.11, S * 0.7);
      else m.fillRect(x + S * 0.15, y + t * S, S * 0.7, S * 0.11);
    }
  };
  for (let j = 0; j < grid.h; j++) {
    for (let i = 0; i < grid.w; i++) {
      const vStreet = i % 5 < 2;
      const hStreet = j % 5 < 2;
      if (vStreet && !hStreet) {
        if (i % 5 === 0) mark((i + 1) * S - 1.5, j * S + S * 0.2, 3, S * 0.55);
        if (j % 5 === 2 || j % 5 === 4) zebra(i * S, j * S, true);
      }
      if (hStreet && !vStreet) {
        if (j % 5 === 0) mark(i * S + S * 0.2, (j + 1) * S - 1.5, S * 0.55, 3);
        if (i % 5 === 2 || i % 5 === 4) zebra(i * S, j * S, false);
      }
    }
  }

  // puddles
  for (let n = 0; n < grid.w * grid.h * 0.12; n++) {
    const x = rng() * W;
    const y = rng() * H;
    m.fillStyle = "rgba(20,40,90,0.45)";
    m.beginPath();
    m.ellipse(x, y, S * (0.15 + rng() * 0.5), S * (0.1 + rng() * 0.25), rng() * 3, 0, Math.PI * 2);
    m.fill();
    e.fillStyle = "rgba(30,50,110,0.22)";
    e.beginPath();
    e.ellipse(x, y, S * (0.1 + rng() * 0.2), S * 0.08, rng() * 3, 0, Math.PI * 2);
    e.fill();
  }

  e.globalCompositeOperation = "lighter";
  for (const g of glows) {
    const x = (g.x + grid.halfW) * k;
    const y = (g.z + grid.halfH) * k;
    const r = g.radius * k;
    const grad = e.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, rgba(g.color, g.strength));
    grad.addColorStop(0.45, rgba(g.color, g.strength * 0.4));
    grad.addColorStop(1, rgba(g.color, 0));
    e.fillStyle = grad;
    e.fillRect(x - r, y - r, r * 2, r * 2);
    if (g.streak) {
      // wet asphalt reflection stretching towards the camera
      const len = g.streak * k;
      for (let s = 0; s < 14; s++) {
        const sx = x + (rng() - 0.5) * r * 0.9;
        const sw = 1.5 + rng() * 3;
        const lg = e.createLinearGradient(sx, y, sx, y + len);
        lg.addColorStop(0, rgba(g.color, 0.35));
        lg.addColorStop(1, rgba(g.color, 0));
        e.fillStyle = lg;
        e.fillRect(sx, y, sw, len * (0.4 + rng() * 0.6));
      }
    }
  }
  return { map: canvasTexture(map), emissive: canvasTexture(emi) };
}

export function signTexture(text: string, color: number) {
  const [c, g] = makeCanvas(512, 128);
  g.clearRect(0, 0, 512, 128);
  g.fillStyle = "rgba(8,6,18,0.82)";
  g.fillRect(6, 10, 500, 108);
  g.strokeStyle = hex(color);
  g.shadowColor = hex(color);
  g.shadowBlur = 18;
  g.lineWidth = 6;
  g.strokeRect(12, 16, 488, 96);
  let size = 66;
  g.font = `${size}px 'Russo One', 'Unbounded', sans-serif`;
  while (g.measureText(text).width > 450 && size > 24) {
    size -= 4;
    g.font = `${size}px 'Russo One', 'Unbounded', sans-serif`;
  }
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = hex(color);
  g.fillText(text, 256, 67);
  g.shadowBlur = 4;
  g.fillStyle = "rgba(255,255,255,0.75)";
  g.fillText(text, 256, 67);
  return canvasTexture(c);
}

export function iconTexture(icon: string, ring = "#ffd66b") {
  const [c, g] = makeCanvas(128, 128);
  g.fillStyle = "rgba(10,10,24,0.85)";
  g.beginPath();
  g.arc(64, 64, 54, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = ring;
  g.lineWidth = 6;
  g.stroke();
  g.font = "58px 'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#fff";
  g.fillText(icon, 64, 70);
  return canvasTexture(c);
}

export function markTexture(ch: string, color: string) {
  const [c, g] = makeCanvas(64, 64);
  g.font = "bold 56px 'Russo One', sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.shadowColor = color;
  g.shadowBlur = 10;
  g.lineWidth = 6;
  g.strokeStyle = "#090912";
  g.strokeText(ch, 32, 35);
  g.fillStyle = color;
  g.fillText(ch, 32, 35);
  return canvasTexture(c);
}

let glow: THREE.Texture | null = null;
export function glowTexture() {
  if (glow) return glow;
  const [c, g] = makeCanvas(128, 128);
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.25, "rgba(255,255,255,0.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  glow = canvasTexture(c);
  return glow;
}

let beam: THREE.Texture | null = null;
export function beamTexture() {
  if (beam) return beam;
  const [c, g] = makeCanvas(4, 128);
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, "rgba(255,255,255,0)");
  grad.addColorStop(1, "rgba(255,255,255,1)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 128);
  beam = canvasTexture(c);
  return beam;
}

export function dist2d(a: Vec2, b: Vec2) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
