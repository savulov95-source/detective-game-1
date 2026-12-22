import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Grid, mulberry32, shuffle, type Rng, type Vec2 } from "./nav";
import { FACADE_TILE, facadeTextures, groundTextures, signTexture, type GroundGlow } from "./textures";
import { additive, flatRing, glowSprite, hdr } from "./models";
import type { LevelConfig } from "./types";

export const CELL = 2.6;

export interface Building {
  mesh: THREE.Mesh;
  box: THREE.Box3;
  mats: { mat: THREE.Material; base: number }[];
  opacity: number;
}

export interface City {
  grid: Grid;
  group: THREE.Group;
  buildings: Building[];
  lamps: THREE.Vector3[];
  spawn: Vec2;
  booth: Vec2 | null;
  nodeSpots: Vec2[];
  villain: Vec2 | null;
  streetCells: [number, number][];
  nookCells: [number, number][];
  blinkers: THREE.Object3D[];
  flickers: THREE.MeshBasicMaterial[];
  dispose(): void;
}

type Rect = [number, number, number, number];

const SIGNS = [
  "БАР «ПОЛНОЧЬ»",
  "КОФЕ 24/7",
  "АПТЕКА",
  "ОТЕЛЬ «ЛУНА»",
  "КИНО",
  "ЛОМБАРД",
  "РАДИО",
  "ЧАСЫ",
  "ЦВЕТЫ",
  "КНИГИ",
  "ДЖАЗ-КЛУБ",
  "КАРАОКЕ",
  "ПИРОЖКОВАЯ",
  "ФОТОАТЕЛЬЕ",
];

function buildingGeometry(w: number, h: number, d: number) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const nrm = g.attributes.normal as THREE.BufferAttribute;
  const colors = new Float32Array(uv.count * 3);
  for (let i = 0; i < uv.count; i++) {
    let c = 1;
    if (Math.abs(nrm.getY(i)) > 0.5) {
      uv.setXY(i, 0.004, 0.004);
      c = 2.1; // roofs catch the moonlight
    } else {
      const faceW = Math.abs(nrm.getX(i)) > 0.5 ? d : w;
      uv.setXY(i, (uv.getX(i) * faceW) / FACADE_TILE, (uv.getY(i) * h) / FACADE_TILE);
      c = Math.abs(nrm.getZ(i)) > 0.5 ? 1 : 0.7;
    }
    colors.set([c, c, c], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  g.translate(0, h / 2, 0);
  return g;
}

function trimGeometry(w: number, h: number, d: number) {
  const t = 0.08;
  const a = new THREE.BoxGeometry(w + t, t, t).translate(0, h, d / 2);
  const b = new THREE.BoxGeometry(w + t, t, t).translate(0, h, -d / 2);
  const c = new THREE.BoxGeometry(t, t, d + t).translate(w / 2, h, 0);
  const e = new THREE.BoxGeometry(t, t, d + t).translate(-w / 2, h, 0);
  const merged = mergeGeometries([a, b, c, e])!;
  [a, b, c, e].forEach((g) => g.dispose());
  return merged;
}

export function buildCity(cfg: LevelConfig): City {
  const rng: Rng = mulberry32(cfg.seed);
  const [bx, bz] = cfg.blocks;
  const W = bx * 5 + 2;
  const H = bz * 5 + 2;
  const grid = new Grid(W, H, CELL);
  const isStreet = (i: number, j: number) => i % 5 < 2 || j % 5 < 2;
  const group = new THREE.Group();
  const textures: THREE.Texture[] = [];
  const buildings: Building[] = [];
  const blinkers: THREE.Object3D[] = [];
  const flickers: THREE.MeshBasicMaterial[] = [];
  const glows: GroundGlow[] = [];
  const nookCells: [number, number][] = [];

  const facades = [0, 1, 2, 3, 4].map((s) => facadeTextures(rng, s));
  facades.forEach((f) => textures.push(f.map, f.emissive));
  const baseMats = facades.map(
    (f) =>
      new THREE.MeshStandardMaterial({
        map: f.map,
        emissiveMap: f.emissive,
        emissive: 0xffffff,
        emissiveIntensity: 1.3,
        roughness: 0.78,
        metalness: 0.15,
        vertexColors: true,
      }),
  );
  const tankMat = new THREE.MeshStandardMaterial({ color: 0x3a3348, roughness: 0.6, metalness: 0.4 });
  const acMat = new THREE.MeshStandardMaterial({ color: 0x596079, roughness: 0.5, metalness: 0.5 });
  const redMat = hdr(0xff2b2b, 4);

  const addBuilding = (x: number, z: number, w: number, h: number, d: number, trim: boolean, props: boolean) => {
    const style = Math.floor(rng() * 5);
    const mat = baseMats[style].clone();
    const tint = 0.85 + rng() * 0.3;
    mat.color.setRGB(tint, tint, tint * 1.04);
    const mesh = new THREE.Mesh(buildingGeometry(w, h, d), mat);
    mesh.position.set(x, 0, z);
    const b: Building = {
      mesh,
      box: new THREE.Box3(new THREE.Vector3(x - w / 2, 0, z - d / 2), new THREE.Vector3(x + w / 2, h, z + d / 2)),
      mats: [{ mat, base: 1 }],
      opacity: 1,
    };
    if (trim) {
      const tm = hdr(rng() < 0.5 ? cfg.mood.accent : cfg.mood.accent2, 1.7);
      mesh.add(new THREE.Mesh(trimGeometry(w, h, d), tm));
      b.mats.push({ mat: tm, base: 1 });
    }
    if (props && w > 1.8 && d > 1.8) {
      const r = rng();
      if (r < 0.2) {
        const tm = tankMat.clone();
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.9, 12), tm);
        tank.position.set((rng() - 0.5) * (w - 1.4), h + 0.65, (rng() - 0.5) * (d - 1.4));
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.4, 12), tm);
        cap.position.y = 0.65;
        tank.add(cap);
        mesh.add(tank);
        b.mats.push({ mat: tm, base: 1 });
      } else if (r < 0.42) {
        const am = acMat.clone();
        const ac = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 0.7), am);
        ac.position.set((rng() - 0.5) * (w - 1.2), h + 0.22, (rng() - 0.5) * (d - 1));
        mesh.add(ac);
        b.mats.push({ mat: am, base: 1 });
      } else if (r < 0.54) {
        const am = acMat.clone();
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 2.2, 6), am);
        pole.position.set(0, h + 1.1, 0);
        const lm = redMat.clone();
        const light = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), lm);
        light.position.y = 1.15;
        pole.add(light);
        blinkers.push(light);
        mesh.add(pole);
        b.mats.push({ mat: am, base: 1 }, { mat: lm, base: 1 });
      }
    }
    buildings.push(b);
    group.add(mesh);
    return b;
  };

  const signCache = new Map<string, THREE.Texture>();
  const signPool = shuffle([...SIGNS], rng);
  const forced = ["ШАХМАТНЫЙ КЛУБ", "КАФЕ «НОКТЮРН»"];
  let signIdx = 0;
  const addSign = (b: Building, x: number, zFace: number, width: number) => {
    const text = forced.length && rng() < 0.45 ? forced.shift()! : signPool[signIdx++ % signPool.length];
    const palette = [cfg.mood.accent, cfg.mood.accent2, 0xffb13d, 0x7dff6a, cfg.mood.accent];
    const color = palette[Math.floor(rng() * palette.length)];
    const key = `${text}-${color}`;
    let tex = signCache.get(key);
    if (!tex) {
      tex = signTexture(text, color);
      signCache.set(key, tex);
      textures.push(tex);
    }
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, color: new THREE.Color(1.5, 1.5, 1.5) });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 4), mat);
    sign.position.set(x - b.mesh.position.x, 2.3 + rng() * 0.4, zFace - b.mesh.position.z + 0.05);
    b.mesh.add(sign);
    b.mats.push({ mat, base: 1 });
    if (rng() < 0.18) flickers.push(mat);
    glows.push({ x, z: zFace + 0.9, color, radius: 2.6, strength: 0.42, streak: 3.6 });
  };

  const wx = (i: number) => (i - W / 2) * CELL;
  const wz = (j: number) => (j - H / 2) * CELL;
  const centerBlock = [Math.floor(bx / 2), Math.floor(bz / 2)];
  let villain: Vec2 | null = null;
  const fountains: Vec2[] = [];

  for (let bj = 0; bj < bz; bj++) {
    for (let bi = 0; bi < bx; bi++) {
      const oi = 2 + bi * 5;
      const oj = 2 + bj * 5;
      if (cfg.nodes > 0 && bi === centerBlock[0] && bj === centerBlock[1]) {
        villain = grid.center(oi + 1, oj + 1);
        grid.set(oi + 1, oj + 1, 2);
        glows.push({ x: villain.x, z: villain.z, color: cfg.mood.accent, radius: 5, strength: 0.5 });
        continue;
      }
      const r = rng();
      let rects: Rect[];
      let open: [number, number][] = [];
      if (r < 0.22) rects = [[0, 0, 2, 2]];
      else if (r < 0.38)
        rects = [
          [0, 0, 2, 0],
          [0, 1, 2, 2],
        ];
      else if (r < 0.5)
        rects = [
          [0, 0, 0, 2],
          [1, 0, 2, 2],
        ];
      else if (r < 0.66) {
        rects = [
          [0, 0, 0, 2],
          [2, 0, 2, 2],
        ];
        open = [
          [1, 0],
          [1, 1],
          [1, 2],
        ];
      } else if (r < 0.78) {
        rects = [
          [0, 0, 2, 0],
          [0, 2, 2, 2],
        ];
        open = [
          [0, 1],
          [1, 1],
          [2, 1],
        ];
      } else if (r < 0.9) {
        if (rng() < 0.5) {
          rects = [
            [0, 0, 2, 0],
            [0, 1, 0, 2],
          ];
          open = [
            [1, 1],
            [2, 1],
            [1, 2],
            [2, 2],
          ];
        } else {
          rects = [
            [0, 0, 0, 2],
            [1, 0, 2, 0],
          ];
          open = [
            [1, 1],
            [2, 1],
            [1, 2],
            [2, 2],
          ];
        }
      } else {
        rects = [];
        const c = grid.center(oi + 1, oj + 1);
        grid.set(oi + 1, oj + 1, 2);
        fountains.push(c);
        open = [
          [0, 0],
          [2, 0],
          [0, 2],
          [2, 2],
        ];
      }
      for (const [di, dj] of open) nookCells.push([oi + di, oj + dj]);
      let signed = false;
      for (const [a, b0, c, d0] of rects) {
        for (let j = b0; j <= d0; j++) for (let i = a; i <= c; i++) grid.set(oi + i, oj + j, 1);
        const inset = 0.14;
        const x0 = wx(oi + a) + inset;
        const x1 = wx(oi + c + 1) - inset;
        const z0 = wz(oj + b0) + inset;
        const z1 = wz(oj + d0 + 1) - inset;
        let h = 2.8 + rng() * 3.8;
        if (rng() < 0.14) h += 3;
        const bld = addBuilding((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, h, z1 - z0, rng() < 0.28, true);
        const width = x1 - x0;
        if (!signed && d0 === 2 && width > 2 && rng() < 0.75) {
          addSign(bld, (x0 + x1) / 2, z1, Math.min(width - 0.3, 3.8));
          signed = true;
        }
      }
    }
  }

  // outer skyline
  const halfW = grid.halfW;
  const halfH = grid.halfH;
  const row = (
    from: number,
    to: number,
    place: (center: number, width: number) => void,
    minW = 2.6,
    varW = 3.6,
  ) => {
    let p = from;
    while (p < to) {
      const w = minW + rng() * varW;
      place(p + w / 2, w - 0.2);
      p += w;
    }
  };
  row(-halfW - 6, halfW + 6, (c, w) => addBuilding(c, -halfH - 1.9, w, 4 + rng() * 6, 3, rng() < 0.35, true));
  row(-halfW - 14, halfW + 14, (c, w) => addBuilding(c, -halfH - 8, w, 8 + rng() * 14, 4, rng() < 0.5, false), 4, 5);
  row(-halfW - 6, halfW + 6, (c, w) => addBuilding(c, halfH + 1.7, w, 0.8 + rng() * 1.4, 2.6, rng() < 0.4, true));
  for (const side of [-1, 1]) {
    row(-halfH, halfH, (c, w) => addBuilding(side * (halfW + 1.9), c, 3, 2.5 + rng() * 5, w, rng() < 0.3, true));
    row(-halfH - 6, halfH + 4, (c, w) => addBuilding(side * (halfW + 7.5), c, 4, 6 + rng() * 11, w, rng() < 0.45, false), 4, 5);
  }

  // spawn / booth / nodes
  const spawnCell: [number, number] = [1, H - 2];
  const spawn = grid.center(...spawnCell);
  const boothCell: [number, number] | null = cfg.nodes > 0 ? null : [W - 2, 1];
  const booth = boothCell ? grid.center(...boothCell) : null;
  if (boothCell) grid.set(boothCell[0], boothCell[1], 2);

  const nodeSpots: Vec2[] = [];
  const nodeCells: [number, number][] = [];
  if (cfg.nodes > 0) {
    const cands: [number, number][] = [];
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) if (i % 5 === 0 && j % 5 === 0 && grid.get(i, j) === 0) cands.push([i, j]);
    const chosen: Vec2[] = [spawn];
    for (let n = 0; n < cfg.nodes; n++) {
      let best = cands[0];
      let bestD = -1;
      for (const c of cands) {
        const p = grid.center(...c);
        const d = Math.min(...chosen.map((q) => Math.hypot(p.x - q.x, p.z - q.z)));
        if (d > bestD) {
          bestD = d;
          best = c;
        }
      }
      const p = grid.center(...best);
      chosen.push(p);
      nodeSpots.push(p);
      nodeCells.push(best);
      grid.set(best[0], best[1], 2);
    }
  }

  // parked cars (never closing both lanes, never on intersections)
  const carCands: [number, number][] = [];
  const keepClear: [number, number][] = [spawnCell, ...(boothCell ? [boothCell] : []), ...nodeCells];
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const v = i % 5 < 2;
      const h = j % 5 < 2;
      if (v === h) continue;
      if (keepClear.some(([a, b]) => Math.max(Math.abs(a - i), Math.abs(b - j)) < 3)) continue;
      carCands.push([i, j]);
    }
  }
  shuffle(carCands, rng);
  const cars: [number, number][] = [];
  for (const [i, j] of carCands) {
    if (cars.length >= cfg.cars) break;
    if (cars.some(([a, b]) => Math.max(Math.abs(a - i), Math.abs(b - j)) <= 2)) continue;
    cars.push([i, j]);
    grid.set(i, j, 2);
  }

  const carColors = [0x8a1f35, 0x1f4a8a, 0xd8a13a, 0x2b2d3a, 0x5a2d82, 0xcfd3de];
  const carBody = new THREE.BoxGeometry(1.2, 0.46, 2.35);
  const carCab = new THREE.BoxGeometry(1.05, 0.4, 1.2);
  const wheel = new THREE.CylinderGeometry(0.26, 0.26, 0.18, 12).rotateZ(Math.PI / 2);
  const lightGeo = new THREE.BoxGeometry(0.24, 0.1, 0.04);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0c1430, metalness: 0.9, roughness: 0.15 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x08080c, roughness: 0.9 });
  const headMat = hdr(0xfff4d0, 2.2);
  const tailMat = hdr(0xff1f2f, 2.6);
  for (const [i, j] of cars) {
    const car = new THREE.Group();
    const paint = new THREE.MeshStandardMaterial({
      color: carColors[Math.floor(rng() * carColors.length)],
      metalness: 0.65,
      roughness: 0.28,
    });
    const body = new THREE.Mesh(carBody, paint);
    body.position.y = 0.5;
    const cab = new THREE.Mesh(carCab, glassMat);
    cab.position.set(0, 0.92, -0.15);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 0.9), paint);
    roof.position.set(0, 1.15, -0.15);
    car.add(body, cab, roof);
    for (const x of [-0.6, 0.6])
      for (const z of [-0.78, 0.78]) {
        const w = new THREE.Mesh(wheel, tireMat);
        w.position.set(x, 0.27, z);
        car.add(w);
      }
    for (const x of [-0.38, 0.38]) {
      const hl = new THREE.Mesh(lightGeo, headMat);
      hl.position.set(x, 0.55, 1.19);
      const tl = new THREE.Mesh(lightGeo, tailMat);
      tl.position.set(x, 0.55, -1.19);
      car.add(hl, tl);
    }
    const c = grid.center(i, j);
    car.position.set(c.x, 0, c.z);
    const vertical = i % 5 < 2;
    const dir = rng() < 0.5 ? 1 : -1;
    car.rotation.y = vertical ? (dir > 0 ? 0 : Math.PI) : (dir * Math.PI) / 2;
    group.add(car);
    if (rng() < 0.4) {
      const fx = vertical ? 0 : dir;
      const fz = vertical ? dir : 0;
      glows.push({ x: c.x + fx * 2, z: c.z + fz * 2, color: 0xfff0c0, radius: 1.6, strength: 0.4 });
    }
  }

  // fountains
  for (const f of fountains) {
    const stone = new THREE.MeshStandardMaterial({ color: 0x55586e, roughness: 0.6 });
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.15, 0.55, 20), stone);
    basin.position.set(f.x, 0.27, f.z);
    const water = new THREE.Mesh(new THREE.CircleGeometry(0.86, 24), hdr(cfg.mood.accent2, 0.55));
    water.rotation.x = -Math.PI / 2;
    water.position.set(f.x, 0.56, f.z);
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 1.2, 10), stone);
    column.position.set(f.x, 0.95, f.z);
    const spray = glowSprite(cfg.mood.accent2, 2.2, 0.55);
    spray.position.set(f.x, 1.6, f.z);
    group.add(basin, water, column, spray);
    glows.push({ x: f.x, z: f.z, color: cfg.mood.accent2, radius: 3.4, strength: 0.45 });
  }

  // street lamps
  const lamps: THREE.Vector3[] = [];
  const poles: THREE.BufferGeometry[] = [];
  const heads: THREE.BufferGeometry[] = [];
  const addLamp = (x: number, z: number, sx: number, sz: number) => {
    poles.push(new THREE.CylinderGeometry(0.05, 0.08, 3.3, 6).translate(x, 1.65, z));
    const len = Math.hypot(sx, sz) * 0.55;
    const arm = new THREE.BoxGeometry(len, 0.06, 0.06);
    arm.rotateY(-Math.atan2(sz, sx));
    arm.translate(x + sx * 0.27, 3.3, z + sz * 0.27);
    poles.push(arm);
    const hx = x + sx * 0.52;
    const hz = z + sz * 0.52;
    heads.push(new THREE.BoxGeometry(0.3, 0.1, 0.3).translate(hx, 3.24, hz));
    lamps.push(new THREE.Vector3(hx, 3.1, hz));
    const s = glowSprite(0xffb366, 1.5, 0.7);
    s.position.set(hx, 3.2, hz);
    group.add(s);
    glows.push({ x: hx + sx * 0.3, z: hz + sz * 0.3, color: 0xffa64d, radius: 3.6, strength: 0.42 });
  };
  for (let bj = 0; bj < bz; bj++) {
    for (let bi = 0; bi < bx; bi++) {
      const oi = 2 + bi * 5;
      const oj = 2 + bj * 5;
      const x0 = wx(oi) + 0.1;
      const x1 = wx(oi + 3) - 0.1;
      const z0 = wz(oj) + 0.1;
      const z1 = wz(oj + 3) - 0.1;
      if ((bi + bj) % 2 === 0) {
        addLamp(x0, z0, -1, -1);
        addLamp(x1, z1, 1, 1);
      } else {
        addLamp(x1, z0, 1, -1);
        addLamp(x0, z1, -1, 1);
      }
    }
  }
  const poleMesh = new THREE.Mesh(
    mergeGeometries(poles)!,
    new THREE.MeshStandardMaterial({ color: 0x2c3044, metalness: 0.7, roughness: 0.4 }),
  );
  const headMesh = new THREE.Mesh(mergeGeometries(heads)!, hdr(0xffc57a, 3));
  [...poles, ...heads].forEach((g) => g.dispose());
  group.add(poleMesh, headMesh);

  // ground
  const gt = groundTextures(grid, isStreet, glows, rng);
  textures.push(gt.map, gt.emissive);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(W * CELL, H * CELL),
    new THREE.MeshStandardMaterial({
      map: gt.map,
      emissiveMap: gt.emissive,
      emissive: 0xffffff,
      emissiveIntensity: 0.95,
      roughness: 0.42,
      metalness: 0.38,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  const outer = new THREE.Mesh(
    new THREE.PlaneGeometry(500, 500),
    new THREE.MeshStandardMaterial({ color: 0x0d0f1c, roughness: 0.9 }),
  );
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.04;
  group.add(ground, outer);

  // boundary neon line
  const border = [
    [0, -halfH, W * CELL, 0.08],
    [0, halfH, W * CELL, 0.08],
    [-halfW, 0, 0.08, H * CELL],
    [halfW, 0, 0.08, H * CELL],
  ];
  for (const [x, z, sx, sz] of border) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.04, sz), additive(cfg.mood.accent2, 0.65));
    line.position.set(x, 0.03, z);
    group.add(line);
  }
  if (cfg.nodes > 0 && villain) {
    const ring = flatRing(3.6, 3.75, cfg.mood.accent, 0.5);
    ring.position.set(villain.x, 0.04, villain.z);
    group.add(ring);
  }

  const streetCells: [number, number][] = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (grid.get(i, j) === 0) streetCells.push([i, j]);

  return {
    grid,
    group,
    buildings,
    lamps,
    spawn,
    booth,
    nodeSpots,
    villain,
    streetCells,
    nookCells: nookCells.filter(([i, j]) => grid.get(i, j) === 0),
    blinkers,
    flickers,
    dispose() {
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry && !(o as THREE.Sprite).isSprite) m.geometry.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      baseMats.forEach((m) => m.dispose());
      tankMat.dispose();
      acMat.dispose();
      redMat.dispose();
      textures.forEach((t) => t.dispose());
    },
  };
}
