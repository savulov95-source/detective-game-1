import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { audio } from "./audio";
import { buildCity, type City } from "./city";
import { Agent, Drone, type EnemyContext } from "./enemies";
import { bindKeyboard, input, resetInput } from "./input";
import {
  createArrow,
  createBooth,
  createClueMesh,
  createCoffee,
  createDetective,
  createNode,
  createVillain,
  disableNodeMesh,
  markTextures,
  setBoothOpen,
  setRingProgress,
  type Booth,
  type NodeMesh,
} from "./models";
import { mulberry32, shuffle, turnTowards, type Rng, type Vec2 } from "./nav";
import { beamTexture, glowTexture } from "./textures";
import type { Clue, EngineEvents, HudState, LevelConfig, RadioEvent } from "./types";

export type Mode = "attract" | "cinematic" | "play";

const VISION_DUR = 4.5;
const VISION_CD = 9;
const REVEAL_R = 16;

interface ClueItem {
  clue: Clue;
  fake: boolean;
  pos: Vec2;
  mesh: ReturnType<typeof createClueMesh>;
  revealed: boolean;
  exposed: boolean;
  taken: boolean;
  progress: number;
}

interface NodeItem {
  pos: Vec2;
  mesh: NodeMesh;
  progress: number;
  done: boolean;
}

interface Run {
  cfg: LevelConfig;
  city: City;
  root: THREE.Group;
  player: ReturnType<typeof createDetective>;
  pos: Vec2;
  heading: number;
  walk: number;
  agents: Agent[];
  drones: Drone[];
  clues: ClueItem[];
  coffees: { pos: Vec2; mesh: ReturnType<typeof createCoffee>; taken: boolean }[];
  nodes: NodeItem[];
  booth: Booth | null;
  villain: ReturnType<typeof createVillain> | null;
  arrow: ReturnType<typeof createArrow>;
  score: number;
  lives: number;
  time: number;
  stamina: number;
  exhausted: boolean;
  sprinting: boolean;
  visionT: number;
  visionCD: number;
  freeze: number;
  respawnReason: "caught" | "time" | null;
  invuln: number;
  ghost: boolean;
  done: boolean;
  exitOpen: boolean;
  started: boolean;
  firstFound: boolean;
  examine: HudState["examine"];
  detection: number;
  chased: boolean;
  lastSpotted: number;
  lastBoothWarn: number;
}

export class Engine {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 1, 0.5, 700);
  private hemi = new THREE.HemisphereLight(0x5677c8, 0x2a1438, 1.25);
  private lampLights: THREE.PointLight[] = [];
  private rain!: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private drops!: Float32Array;
  private sky = new THREE.Group();
  private run: Run | null = null;
  private mode: Mode = "attract";
  private paused = false;
  private focus: Vec2 | null = null;
  private time = 0;
  private last = performance.now();
  private raf = 0;
  private hudT = 0;
  private mapT = 0;
  private lightT = 0;
  private flash = 0;
  private nextThunder = 8;
  private minimap: HTMLCanvasElement | null = null;
  private camLook = new THREE.Vector3();
  private mobile = window.matchMedia("(pointer: coarse)").matches;
  private ratio = Math.min(window.devicePixelRatio || 1, this.mobile ? 1.25 : 1.6);
  private frames = 0;
  private frameAcc = 0;
  private ro: ResizeObserver;
  private unbind: () => void;
  private ray = new THREE.Ray();
  private tmp = new THREE.Vector3();

  constructor(
    private host: HTMLElement,
    private events: EngineEvents,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.setPixelRatio(this.ratio);
    const el = this.renderer.domElement;
    el.style.display = "block";
    el.style.width = "100%";
    el.style.height = "100%";
    host.appendChild(el);

    const target = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      samples: this.mobile ? 0 : 4,
    });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.75, 0.55, 0.78);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.scene.background = new THREE.Color(0x0b1028);
    this.scene.fog = new THREE.FogExp2(0x0b1028, 0.012);
    const moonLight = new THREE.DirectionalLight(0xa8bcff, 1.1);
    moonLight.position.set(-20, 40, 15);
    this.scene.add(new THREE.AmbientLight(0x46508a, 1.1), this.hemi, moonLight);
    for (let i = 0; i < (this.mobile ? 4 : 7); i++) {
      const l = new THREE.PointLight(0xffa850, 0, 12, 1.5);
      this.lampLights.push(l);
      this.scene.add(l);
    }
    this.buildSky();
    this.buildRain();

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.unbind = bindKeyboard(() => this.mode === "play" && !this.paused);
    this.raf = requestAnimationFrame(this.loop);
  }

  // ---------------------------------------------------------------- public API

  loadLevel(cfg: LevelConfig, score: number, lives: number) {
    this.unload();
    const city = buildCity(cfg);
    for (const b of city.buildings) for (const m of b.mats) m.mat.userData.transparent = m.mat.transparent;
    const root = new THREE.Group();
    root.add(city.group);
    const rng = mulberry32(cfg.seed * 31 + 7);

    const player = createDetective();
    root.add(player.root);

    let booth: Booth | null = null;
    if (city.booth) {
      booth = createBooth();
      booth.root.position.set(city.booth.x, 0, city.booth.z);
      root.add(booth.root);
    }
    const nodes: NodeItem[] = city.nodeSpots.map((pos) => {
      const mesh = createNode();
      mesh.root.position.set(pos.x, 0, pos.z);
      root.add(mesh.root);
      return { pos, mesh, progress: 0, done: false };
    });
    let villain: Run["villain"] = null;
    if (city.villain) {
      villain = createVillain();
      villain.root.position.set(city.villain.x, 0, city.villain.z);
      root.add(villain.root);
    }

    // item placement: spread out, away from the start
    const taken: Vec2[] = [];
    const avoid = [city.spawn, ...(city.booth ? [city.booth] : []), ...city.nodeSpots];
    const openCells = shuffle(
      city.streetCells.map(([i, j]) => city.grid.center(i, j)),
      rng,
    );
    const nooks = shuffle(
      city.nookCells.map(([i, j]) => city.grid.center(i, j)),
      rng,
    );
    const place = (preferNook: boolean): Vec2 => {
      for (const spread of [13, 10, 7.5, 5, 0]) {
        const list = preferNook && spread >= 7.5 ? [...nooks, ...openCells] : openCells;
        const found = list.find(
          (p) =>
            Math.hypot(p.x - city.spawn.x, p.z - city.spawn.z) > Math.max(9, spread) &&
            avoid.every((a) => Math.hypot(p.x - a.x, p.z - a.z) > 4) &&
            taken.every((a) => Math.hypot(p.x - a.x, p.z - a.z) > spread),
        );
        if (found) {
          taken.push(found);
          return found;
        }
      }
      return openCells[Math.floor(rng() * openCells.length)];
    };
    const clues: ClueItem[] = [
      ...cfg.clues.map((c) => ({ clue: c, fake: false })),
      ...cfg.fakes.map((c) => ({ clue: c, fake: true })),
    ].map(({ clue, fake }) => {
      const pos = place(!!clue.hidden);
      const mesh = createClueMesh(clue.icon);
      mesh.root.position.set(pos.x, 0, pos.z);
      root.add(mesh.root);
      const item: ClueItem = { clue, fake, pos, mesh, revealed: false, exposed: false, taken: false, progress: 0 };
      if (clue.hidden) this.tintClue(item, 0xb48cff);
      return item;
    });
    const coffees = Array.from({ length: cfg.coffee }, () => {
      const pos = place(false);
      const mesh = createCoffee();
      mesh.root.position.set(pos.x, 0, pos.z);
      root.add(mesh.root);
      return { pos, mesh, taken: false };
    });

    const agents = this.spawnAgents(cfg, city, rng, root);
    const drones = this.spawnDrones(cfg, city, rng, root);

    const arrow = createArrow();
    root.add(arrow.root);

    this.scene.add(root);
    const fog = new THREE.Color(cfg.mood.fog);
    (this.scene.background as THREE.Color).copy(fog);
    (this.scene.fog as THREE.FogExp2).color.copy(fog);
    this.rain.material.opacity = 0.18 + cfg.rain * 0.3;
    this.rain.geometry.setDrawRange(0, Math.floor((this.drops.length / 4) * cfg.rain) * 2);
    audio.setRain(cfg.rain);
    audio.setTension(0);

    this.run = {
      cfg,
      city,
      root,
      player,
      pos: { ...city.spawn },
      heading: Math.PI,
      walk: 0,
      agents,
      drones,
      clues,
      coffees,
      nodes,
      booth,
      villain,
      arrow,
      score,
      lives,
      time: cfg.time,
      stamina: 1,
      exhausted: false,
      sprinting: false,
      visionT: 0,
      visionCD: 0,
      freeze: 0,
      respawnReason: null,
      invuln: 1.5,
      ghost: true,
      done: false,
      exitOpen: false,
      started: false,
      firstFound: false,
      examine: null,
      detection: 0,
      chased: false,
      lastSpotted: -100,
      lastBoothWarn: -100,
    };
    this.focus = null;
    this.paused = false;
    // establishing shot: start high above the detective and glide in
    this.camera.position.set(city.spawn.x + 11, 24, city.spawn.z + 19);
    this.camLook.set(city.spawn.x, 0, city.spawn.z);
    this.syncPlayer();
    this.updateLampLights();
    this.emitHud();
  }

  setMode(mode: Mode, focus?: Vec2 | null) {
    this.mode = mode;
    this.focus = focus ?? null;
    resetInput();
    const r = this.run;
    if (r && mode === "play" && !r.started) {
      r.started = true;
      this.radio("start");
    }
    if (mode !== "play") audio.setTension(0);
  }

  focusVillain() {
    const v = this.run?.city.villain;
    this.setMode("cinematic", v ?? null);
  }

  setPaused(p: boolean) {
    this.paused = p;
    if (p) {
      resetInput();
      audio.setTension(0);
    }
  }

  setMinimap(c: HTMLCanvasElement | null) {
    this.minimap = c;
    this.mapT = 0;
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.unbind();
    this.unload();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  // ---------------------------------------------------------------- setup

  private buildSky() {
    const stars = new Float32Array(700 * 3);
    const rng = mulberry32(99);
    for (let i = 0; i < 700; i++) {
      const a = rng() * Math.PI * 2;
      const e = 0.04 + rng() * 1.2;
      const R = 320;
      stars.set([Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R * 0.6, Math.sin(a) * Math.cos(e) * R], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(stars, 3));
    const sm = new THREE.PointsMaterial({ color: 0xbfd0ff, size: 1.2, sizeAttenuation: false, fog: false });
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(10, 32, 24),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.55, 1.85), fog: false }),
    );
    moon.position.set(-80, 45, -200);
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color: 0x7f8fff,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.6,
        fog: false,
        depthWrite: false,
      }),
    );
    halo.scale.setScalar(70);
    halo.position.copy(moon.position);
    this.sky.add(new THREE.Points(sg, sm), moon, halo);
    this.scene.add(this.sky);
  }

  private buildRain() {
    const n = this.mobile ? 500 : 1100;
    this.drops = new Float32Array(n * 4); // x, y, z, speed
    for (let i = 0; i < n; i++) {
      this.drops.set([(Math.random() - 0.5) * 44, Math.random() * 18, (Math.random() - 0.5) * 36, 17 + Math.random() * 8], i * 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    this.rain = new THREE.LineSegments(
      g,
      new THREE.LineBasicMaterial({ color: 0x9fb8ee, transparent: true, opacity: 0.35, depthWrite: false }),
    );
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);
  }

  private spawnAgents(cfg: LevelConfig, city: City, rng: Rng, root: THREE.Group) {
    const grid = city.grid;
    const [bx, bz] = cfg.blocks;
    const blocks: [number, number][] = [];
    for (let j = 0; j < bz; j++) for (let i = 0; i < bx; i++) blocks.push([i, j]);
    shuffle(blocks, rng);
    const lane = (base: number, after: boolean) => base + (after ? 3 : -2) + (rng() < 0.5 ? 0 : 1);
    const agents: Agent[] = [];
    let attempts = 0;
    while (agents.length < cfg.agents && attempts < cfg.agents * 6) {
      const [bi, bj] = blocks[attempts % blocks.length];
      attempts++;
      const oi = 2 + bi * 5;
      const oj = 2 + bj * 5;
      const l = lane(oi, false);
      const r = lane(oi, true);
      const t = lane(oj, false);
      const b = lane(oj, true);
      let corners: [number, number][] = [
        [l, t],
        [r, t],
        [r, b],
        [l, b],
      ];
      if (rng() < 0.3) {
        // long straight beat along a whole street
        corners =
          rng() < 0.5
            ? [
                [l, 0],
                [l, grid.h - 1],
              ]
            : [
                [0, t],
                [grid.w - 1, t],
              ];
      }
      if (rng() < 0.5) corners.reverse();
      const pts = corners.map(([i, j]) => grid.center(...grid.nearestOpen(i, j)));
      let route: Vec2[] = [];
      for (let k = 0; k < pts.length; k++) route = route.concat(grid.path(pts[k], pts[(k + 1) % pts.length]));
      if (route.length < 2) continue;
      // start at the point of the beat that is farthest from the player
      let best = 0;
      let bestD = -1;
      route.forEach((p, k) => {
        const others = agents.map((a) => Math.hypot(a.pos.x - p.x, a.pos.z - p.z));
        const d = Math.min(Math.hypot(p.x - city.spawn.x, p.z - city.spawn.z), 8 + Math.min(20, ...others));
        if (d > bestD) {
          bestD = d;
          best = k;
        }
      });
      const start = route[best];
      if (Math.hypot(start.x - city.spawn.x, start.z - city.spawn.z) < 14) continue;
      route = [...route.slice(best), ...route.slice(0, best)];
      agents.push(
        new Agent(
          route,
          {
            patrolSpeed: cfg.patrolSpeed * (0.9 + rng() * 0.2),
            chaseSpeed: cfg.chaseSpeed,
            viewRange: cfg.viewRange,
            viewAngle: (cfg.viewAngle * Math.PI) / 180,
            detectTime: cfg.detectTime,
          },
          root,
        ),
      );
    }
    for (const a of agents) a.draw(grid, 0);
    return agents;
  }

  private spawnDrones(cfg: LevelConfig, city: City, rng: Rng, root: THREE.Group) {
    const open = city.streetCells.map(([i, j]) => city.grid.center(i, j));
    const far = open.filter((p) => Math.hypot(p.x - city.spawn.x, p.z - city.spawn.z) > 20);
    const pick = () => open[Math.floor(Math.random() * open.length)];
    return Array.from({ length: cfg.drones }, () => {
      const home = far[Math.floor(rng() * far.length)] ?? open[0];
      return new Drone(
        home,
        pick,
        2.4 + Math.min(0.7, cfg.num * 0.12),
        { speed: cfg.patrolSpeed * 1.2, chaseSpeed: Math.min(5.4, cfg.chaseSpeed * 0.9), detectTime: cfg.detectTime },
        root,
      );
    });
  }

  private unload() {
    const r = this.run;
    if (!r) return;
    this.scene.remove(r.root);
    r.root.remove(r.city.group);
    const shared = new Set<THREE.Texture>([glowTexture(), beamTexture(), markTextures().alarm, markTextures().question]);
    r.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry && !(o as THREE.Sprite).isSprite) m.geometry.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const mat of mats) {
        const map = (mat as THREE.MeshBasicMaterial).map;
        if (map && !shared.has(map)) map.dispose();
        mat.dispose();
      }
    });
    r.city.dispose();
    this.run = null;
  }

  private resize() {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.ratio);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    // keep a reasonable horizontal field of view on portrait phones
    const wanted = (2 * Math.atan(Math.tan((19 * Math.PI) / 180) / this.camera.aspect) * 180) / Math.PI;
    this.camera.fov = Math.max(44, Math.min(62, wanted));
    this.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- loop

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const raw = (now - this.last) / 1000;
    this.last = now;
    const dt = Math.min(0.05, Math.max(0, raw));
    this.adaptQuality(raw);
    const r = this.run;
    if (r) {
      if (!this.paused) {
        this.time += dt;
        if (this.mode === "play") this.updatePlay(dt);
        else if (this.mode === "attract") this.updateAttract(dt);
        this.animate(dt);
      }
      this.updateCamera(dt);
      this.updateOcclusion(dt);
      this.lightT -= dt;
      if (this.lightT <= 0) {
        this.lightT = 0.2;
        this.updateLampLights();
      }
      if (this.mode === "play" && this.run === r) {
        this.hudT -= dt;
        if (this.hudT <= 0) {
          this.hudT = 0.08;
          this.emitHud();
        }
        this.mapT -= dt;
        if (this.mapT <= 0) {
          this.mapT = 0.1;
          this.drawMinimap();
        }
      }
    }
    this.composer.render();
  };

  private adaptQuality(raw: number) {
    if (raw > 0.5 || document.hidden) return;
    this.frames++;
    this.frameAcc += raw;
    if (this.frameAcc < 3) return;
    const fps = this.frames / this.frameAcc;
    this.frames = 0;
    this.frameAcc = 0;
    if (fps < 40 && this.ratio > 0.75) {
      this.ratio = Math.max(0.75, this.ratio - 0.25);
      this.resize();
    } else if (fps < 24 && this.bloom.enabled) {
      this.bloom.enabled = false;
    }
  }

  private updateAttract(dt: number) {
    const r = this.run!;
    const ctx: EnemyContext = {
      grid: r.city.grid,
      player: { x: 9999, z: 9999 },
      sprinting: false,
      untouchable: true,
      alert: 0,
      spotted: () => {},
      alarm: () => {},
    };
    for (const a of r.agents) a.update(dt, ctx, this.time);
    for (const d of r.drones) d.update(dt, ctx);
  }

  private updatePlay(dt: number) {
    const r = this.run!;
    if (r.done) return;
    if (r.freeze > 0) {
      r.freeze -= dt;
      input.visionQueued = false;
      if (r.freeze <= 0) this.respawn();
      return;
    }
    r.time -= dt;
    if (r.time <= 0) {
      r.time = 0;
      this.loseLife("time");
      return;
    }
    r.invuln = Math.max(0, r.invuln - dt);

    if (input.visionQueued) {
      input.visionQueued = false;
      if (r.visionT <= 0 && r.visionCD <= 0) this.startVision();
    }
    if (r.visionT > 0) {
      r.visionT -= dt;
      if (r.visionT <= 0) this.endVision();
    } else r.visionCD = Math.max(0, r.visionCD - dt);
    const slow = r.visionT > 0 ? 0.4 : 1;

    this.movePlayer(dt);

    const ctx: EnemyContext = {
      grid: r.city.grid,
      player: r.pos,
      sprinting: r.sprinting,
      untouchable: r.invuln > 0,
      alert: r.nodes.filter((n) => n.done).length,
      spotted: () => this.onSpotted(),
      alarm: (at, radius) => this.alarm(at, radius, true),
    };
    for (const a of r.agents) a.update(dt * slow, ctx, this.time);
    for (const d of r.drones) d.update(dt * slow, ctx);

    if (r.invuln <= 0) {
      const caught = r.agents.some((a) => Math.hypot(a.pos.x - r.pos.x, a.pos.z - r.pos.z) < 0.82);
      if (caught) {
        this.loseLife("caught");
        return;
      }
    }

    this.updateItems(dt);
    if (r.done) return;

    r.detection = Math.max(0, ...r.agents.map((a) => a.suspicion), ...r.drones.map((d) => d.suspicion));
    r.chased = r.agents.some((a) => a.state === "chase") || r.drones.some((d) => d.state === "chase");
    audio.setTension(r.chased ? 1 : r.detection > 0.25 ? r.detection * 0.6 : 0);
  }

  private movePlayer(dt: number) {
    const r = this.run!;
    const k = input.keys;
    let ix = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    let iz = (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0) - (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0);
    let analog = 1;
    const jm = Math.hypot(input.joy.x, input.joy.y);
    if (jm > 0.12) {
      ix = input.joy.x;
      iz = input.joy.y;
      analog = Math.max(0.4, Math.min(1, jm * 1.15));
    }
    const len = Math.hypot(ix, iz);
    const moving = len > 0.05;
    const sprint = (k.has("ShiftLeft") || k.has("ShiftRight") || input.sprintHeld) && moving && !r.exhausted;
    if (sprint) {
      r.stamina -= dt * 0.3;
      if (r.stamina <= 0) {
        r.stamina = 0;
        r.exhausted = true;
      }
    } else {
      r.stamina = Math.min(1, r.stamina + dt * 0.2);
      if (r.exhausted && r.stamina > 0.3) r.exhausted = false;
    }
    r.sprinting = sprint;
    if (moving) {
      ix /= len;
      iz /= len;
      const speed = sprint ? 8.3 : 5.3 * analog;
      for (let s = 0; s < 2; s++) {
        r.pos.x += (ix * speed * dt) / 2;
        r.pos.z += (iz * speed * dt) / 2;
        r.city.grid.collide(r.pos, 0.42);
      }
      r.heading = turnTowards(r.heading, Math.atan2(ix, iz), dt * 14);
      r.walk += dt * speed * 2;
    }
    const swing = moving ? Math.sin(r.walk) * 0.65 : 0;
    r.player.legL.rotation.x = swing;
    r.player.legR.rotation.x = -swing;
    r.player.armL.rotation.x = -swing * 0.7;
    r.player.armR.rotation.x = -0.7;
    r.player.body.position.y = moving ? Math.abs(Math.cos(r.walk)) * 0.07 : 0;
    this.syncPlayer();
  }

  private syncPlayer() {
    const r = this.run!;
    r.player.root.position.set(r.pos.x, 0, r.pos.z);
    r.player.root.rotation.y = r.heading;
    const mat = r.player.ring.material as THREE.MeshBasicMaterial;
    mat.opacity = r.invuln > 0 ? 0.3 + Math.abs(Math.sin(this.time * 10)) * 0.7 : 0.75;
  }

  private startVision() {
    const r = this.run!;
    r.visionT = VISION_DUR;
    audio.sfx("vision");
    this.setXray(true);
    (this.scene.fog as THREE.FogExp2).color.set(0x06343c);
    (this.scene.background as THREE.Color).set(0x041e28);
  }

  private endVision() {
    const r = this.run!;
    r.visionT = 0;
    r.visionCD = VISION_CD;
    this.setXray(false);
    (this.scene.fog as THREE.FogExp2).color.set(r.cfg.mood.fog);
    (this.scene.background as THREE.Color).set(r.cfg.mood.fog);
  }

  private setXray(on: boolean) {
    const r = this.run!;
    for (const a of r.agents) a.model.xray.visible = on;
    for (const d of r.drones) d.model.xray.visible = on;
    for (const c of r.clues) {
      c.mesh.sprite.material.depthTest = !on;
      c.mesh.beam.material.depthTest = !on;
    }
  }

  private tintClue(c: ClueItem, color: number) {
    (c.mesh.crystal.material as THREE.MeshBasicMaterial).color.set(color).multiplyScalar(2.4);
    (c.mesh.ring.material as THREE.MeshBasicMaterial).color.set(color);
    (c.mesh.beam.material as THREE.MeshBasicMaterial).color.set(color);
    c.mesh.shell.material.color.set(color);
    c.mesh.halo.material.color.set(color);
  }

  private realLeft() {
    return this.run!.clues.filter((c) => !c.fake && !c.clue.bonus && !c.taken);
  }

  private updateItems(dt: number) {
    const r = this.run!;
    const dist = (p: Vec2) => Math.hypot(p.x - r.pos.x, p.z - r.pos.z);

    // detective vision reveals hidden clues and exposes forgeries
    if (r.visionT > 0) {
      for (const c of r.clues) {
        if (c.taken || dist(c.pos) > REVEAL_R) continue;
        if (c.clue.hidden && !c.revealed) {
          c.revealed = true;
          this.events.toast("Дедукция: обнаружена скрытая улика!", "info");
        }
        if (c.fake && !c.exposed) {
          c.exposed = true;
          c.revealed = true;
          r.score += 150;
          this.tintClue(c, 0xff2f4f);
          this.events.toast("Подделка распознана! +150", "good");
        }
      }
    }

    // examining clues
    r.examine = null;
    let near: ClueItem | null = null;
    let nearD = 1.55;
    for (const c of r.clues) {
      if (c.taken || (c.fake && c.exposed)) continue;
      if (c.clue.hidden && !c.revealed && r.visionT <= 0) continue;
      const d = dist(c.pos);
      if (d < nearD) {
        near = c;
        nearD = d;
      }
    }
    for (const c of r.clues) {
      if (c === near) {
        c.progress += dt / 0.85;
        r.examine = { progress: Math.min(1, c.progress), label: "Осмотр улики…" };
        if (c.progress >= 1) this.collect(c);
      } else c.progress = Math.max(0, c.progress - dt * 1.5);
      setRingProgress(c.mesh.progress, c.progress);
    }

    for (const c of r.coffees) {
      if (!c.taken && dist(c.pos) < 1.05) {
        c.taken = true;
        c.mesh.root.visible = false;
        r.time += 15;
        r.stamina = 1;
        r.exhausted = false;
        r.score += 100;
        audio.sfx("coffee");
        this.events.toast("Крепкий кофе: +15 сек, +100", "good");
      }
    }

    for (const n of r.nodes) {
      if (n.done) continue;
      if (dist(n.pos) < 2.35) {
        n.progress += dt / 2.3;
        r.examine = { progress: Math.min(1, n.progress), label: "Отключение узла…" };
        if (n.progress >= 1) this.disableNode(n);
      } else n.progress = Math.max(0, n.progress - dt * 0.5);
      setRingProgress(n.mesh.progress, n.progress);
    }

    if (r.villain && r.exitOpen && r.city.villain && dist(r.city.villain) < 2.7) {
      if (r.visionT > 0) this.endVision();
      r.done = true;
      r.score += Math.floor(r.time) * 10 + 5000 + (r.ghost ? 1500 : 0);
      audio.sfx("success");
      audio.setTension(0);
      this.emitHud();
      this.events.villain();
      return;
    }

    if (r.city.booth && dist(r.city.booth) < 2.05) {
      if (r.exitOpen) this.complete();
      else if (this.time - r.lastBoothWarn > 4) {
        r.lastBoothWarn = this.time;
        this.events.toast("Макс: «Рано звонить. Сначала собери все улики»", "info");
      }
    }
  }

  private collect(c: ClueItem) {
    const r = this.run!;
    c.taken = true;
    c.mesh.root.visible = false;
    r.examine = null;
    if (c.fake) {
      r.score = Math.max(0, r.score - 300);
      r.ghost = false;
      audio.sfx("fake");
      this.events.clue(c.clue, "fake", -300);
      this.radio("fake");
      this.alarm(c.pos, 34, false);
      return;
    }
    const lvl = Math.min(5, r.cfg.num);
    const points = c.clue.bonus ? 1000 : 100 + lvl * 100 + (c.clue.hidden ? 200 : 0);
    r.score += points;
    audio.sfx("pickup");
    this.events.clue(c.clue, c.clue.bonus ? "bonus" : "real", points);
    if (!r.firstFound) {
      r.firstFound = true;
      this.radio("firstClue");
    }
    if (!r.exitOpen && this.realLeft().length === 0 && r.booth) {
      r.exitOpen = true;
      setBoothOpen(r.booth, true);
      audio.sfx("open");
      this.events.toast("Все улики собраны! Идите к телефонной будке", "good");
      this.radio("allClues");
    }
  }

  private disableNode(n: NodeItem) {
    const r = this.run!;
    n.done = true;
    disableNodeMesh(n.mesh);
    r.score += 600;
    audio.sfx("node");
    this.flash = 0.6;
    const done = r.nodes.filter((x) => x.done).length;
    this.radio(`node${Math.min(4, done)}` as RadioEvent);
    this.events.toast(`Узел отключён: ${done}/${r.nodes.length} · +600`, "good");
    if (done === r.nodes.length && r.villain) {
      r.exitOpen = true;
      r.villain.shield.visible = false;
      (r.villain.ring.material as THREE.MeshBasicMaterial).color.set(0x3dff8b);
      audio.sfx("open");
      for (const a of r.agents) a.reset();
      r.invuln = 3;
    }
  }

  private onSpotted() {
    const r = this.run!;
    r.ghost = false;
    if (this.time - r.lastSpotted > 3) audio.sfx("alarm");
    if (this.time - r.lastSpotted > 14) this.radio("spotted");
    r.lastSpotted = this.time;
  }

  private alarm(at: Vec2, radius: number, chase: boolean) {
    const r = this.run!;
    if (!chase) audio.sfx("alarm");
    for (const a of r.agents) {
      if (Math.hypot(a.pos.x - at.x, a.pos.z - at.z) < radius) a.alert(at, r.city.grid, chase);
    }
  }

  private radio(ev: RadioEvent) {
    const lines = this.run?.cfg.radio[ev];
    if (lines?.length) this.events.radio(lines);
  }

  private loseLife(reason: "caught" | "time") {
    const r = this.run!;
    r.lives -= 1;
    r.ghost = false;
    audio.sfx("caught");
    audio.setTension(0);
    this.events.lifeLost(reason, r.lives);
    if (r.visionT > 0) this.endVision();
    if (r.lives <= 0) {
      r.done = true;
      this.emitHud();
      this.events.gameOver();
      return;
    }
    r.freeze = 1.3;
    r.respawnReason = reason;
    this.emitHud();
  }

  private respawn() {
    const r = this.run!;
    if (r.respawnReason === "caught") {
      r.pos = { ...r.city.spawn };
      r.heading = Math.PI;
      for (const a of r.agents) a.reset();
      for (const d of r.drones) d.reset();
      r.stamina = 1;
      r.exhausted = false;
    } else r.time = 45;
    r.respawnReason = null;
    r.invuln = 2.8;
    r.detection = 0;
    r.chased = false;
    this.syncPlayer();
  }

  private complete() {
    const r = this.run!;
    if (r.visionT > 0) this.endVision();
    r.done = true;
    const timeLeft = Math.floor(r.time);
    const timeBonus = timeLeft * 10;
    const ghostBonus = r.ghost ? 1500 : 0;
    const fakesAvoided = r.clues.filter((c) => c.fake && !c.taken).length;
    const fakeBonus = fakesAvoided * 300;
    const levelBonus = 1000 * Math.min(10, r.cfg.num);
    r.score += timeBonus + ghostBonus + fakeBonus + levelBonus;
    audio.sfx("success");
    audio.setTension(0);
    this.emitHud();
    this.events.complete({
      timeLeft,
      timeBonus,
      ghost: r.ghost,
      ghostBonus,
      fakesAvoided,
      fakeBonus,
      levelBonus,
      score: r.score,
      lives: r.lives,
      clues: r.clues.filter((c) => c.taken && !c.fake).map((c) => c.clue),
    });
  }

  // ---------------------------------------------------------------- visuals

  private animate(dt: number) {
    const r = this.run!;
    const t = this.time;
    for (const c of r.clues) {
      if (c.taken) continue;
      const vision = r.visionT > 0;
      const visible = !c.clue.hidden || c.revealed || vision;
      c.mesh.root.visible = visible;
      c.mesh.crystal.rotation.y += dt * 2;
      c.mesh.crystal.position.y = 0.95 + Math.sin(t * 2.5 + c.pos.x) * 0.12;
      c.mesh.shell.rotation.y -= dt * 1.2;
      c.mesh.shell.position.y = c.mesh.crystal.position.y;
      c.mesh.ring.scale.setScalar(1 + Math.sin(t * 3) * 0.08);
      if (c.fake && c.exposed) c.mesh.root.position.x = c.pos.x + (Math.random() < 0.08 ? (Math.random() - 0.5) * 0.25 : 0);
    }
    for (const c of r.coffees) {
      c.mesh.cup.rotation.y += dt * 1.5;
      c.mesh.cup.position.y = 0.75 + Math.sin(t * 3 + c.pos.z) * 0.1;
    }
    for (const n of r.nodes) n.mesh.torus.rotation.set(Math.PI / 2 + Math.sin(t * 2) * 0.25, 0, t * (n.done ? 0.4 : 2.5));
    if (r.booth && r.exitOpen) r.booth.ring.scale.setScalar(1 + Math.sin(t * 5) * 0.1);
    if (r.villain) {
      r.villain.shield.rotation.y += dt * 0.7;
      r.villain.body.rotation.y =
        this.mode === "cinematic" ? 0 : Math.atan2(r.pos.x - r.villain.root.position.x, r.pos.z - r.villain.root.position.z);
    }

    // objective arrow
    const obj = this.objective();
    if (obj && this.mode === "play" && !r.done) {
      const dx = obj.pos.x - r.pos.x;
      const dz = obj.pos.z - r.pos.z;
      const d = Math.hypot(dx, dz);
      r.arrow.root.visible = d > 3.5;
      r.arrow.root.position.set(r.pos.x, 0, r.pos.z);
      r.arrow.root.rotation.y = Math.atan2(dx, dz);
      r.arrow.mesh.material.color.set(obj.color);
      r.arrow.mesh.position.z = 1.35 + Math.sin(t * 6) * 0.1;
    } else r.arrow.root.visible = false;

    // neon flicker + antenna lights
    r.city.blinkers.forEach((b, i) => (b.visible = Math.sin(t * 2.6 + i * 1.7) > 0.3));
    r.city.flickers.forEach((m, i) => {
      const off = Math.sin(t * 13 + i * 5) > 0.92 || Math.sin(t * 2.2 + i) > 0.985;
      m.color.setScalar(off ? 0.35 : 1.5);
    });

    // rain
    const focus = this.mode === "attract" ? { x: 0, z: 0 } : (this.focus ?? r.pos);
    const attr = this.rain.geometry.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const d = this.drops;
    for (let i = 0; i < d.length / 4; i++) {
      let y = d[i * 4 + 1] - d[i * 4 + 3] * dt;
      if (y < 0) y += 18;
      d[i * 4 + 1] = y;
      const x = focus.x + d[i * 4];
      const z = focus.z + d[i * 4 + 2];
      arr.set([x, y, z, x + 0.09, y + 0.65, z], i * 6);
    }
    attr.needsUpdate = true;

    // lightning
    if (r.cfg.rain > 0.4) {
      this.nextThunder -= dt;
      if (this.nextThunder <= 0) {
        this.nextThunder = 14 + Math.random() * 22;
        this.flash = 1;
        audio.sfx("thunder");
      }
    }
    this.flash = Math.max(0, this.flash - dt * 1.8);
    this.hemi.intensity = 1.25 + (this.flash > 0 ? this.flash * 4 * (Math.sin(this.flash * 30) > -0.3 ? 1 : 0.2) : 0);
  }

  private objective(): { pos: Vec2; color: number } | null {
    const r = this.run!;
    const nearest = (list: Vec2[]) =>
      list.reduce<Vec2 | null>(
        (best, p) =>
          !best || Math.hypot(p.x - r.pos.x, p.z - r.pos.z) < Math.hypot(best.x - r.pos.x, best.z - r.pos.z) ? p : best,
        null,
      );
    if (r.cfg.nodes > 0) {
      const left = nearest(r.nodes.filter((n) => !n.done).map((n) => n.pos));
      if (left) return { pos: left, color: 0xff4060 };
      return r.city.villain ? { pos: r.city.villain, color: 0x3dff8b } : null;
    }
    if (r.exitOpen && r.city.booth) return { pos: r.city.booth, color: 0x3dff8b };
    const visible = r.clues.filter(
      (c) => !c.taken && !c.clue.bonus && !(c.fake && c.exposed) && (!c.clue.hidden || c.revealed),
    );
    if (visible.some((c) => !c.fake)) {
      const p = nearest(visible.map((c) => c.pos));
      return p ? { pos: p, color: 0xffc94a } : null;
    }
    const hidden = nearest(this.realLeft().map((c) => c.pos));
    return hidden ? { pos: hidden, color: 0xa67cff } : null;
  }

  private updateCamera(dt: number) {
    const r = this.run!;
    const pos = new THREE.Vector3();
    const look = new THREE.Vector3();
    if (this.mode === "attract") {
      const a = this.time * 0.06 + 0.6;
      const R = r.city.grid.halfW * 1.15;
      pos.set(Math.sin(a) * R, 15 + Math.sin(this.time * 0.1) * 3, Math.cos(a) * R);
      look.set(0, 2.5, 0);
    } else if (this.mode === "cinematic") {
      const p = this.focus ?? r.pos;
      const a = Math.sin(this.time * 0.18) * 0.9;
      pos.set(p.x + Math.sin(a) * 8.5, 8.6, p.z + Math.cos(a) * 8.5);
      // aim a bit below the subject so it sits above the dialog box
      look.set(p.x, -0.9, p.z + 1.2);
    } else {
      const k = this.camera.aspect < 1 ? 1.12 : 1;
      pos.set(r.pos.x, 18.2 * k, r.pos.z + 10.8 * k);
      look.set(r.pos.x, 0, r.pos.z - 0.6);
      if (r.freeze > 0) pos.x += (Math.random() - 0.5) * r.freeze * 0.5;
    }
    const s = 1 - Math.exp(-dt * (this.mode === "play" ? 5.5 : 2.2));
    this.camera.position.lerp(pos, s);
    this.camLook.lerp(look, s);
    this.camera.lookAt(this.camLook);
  }

  private updateOcclusion(dt: number) {
    const r = this.run!;
    const cam = this.camera.position;
    const vision = r.visionT > 0 && this.mode === "play";
    const p = this.mode === "attract" ? null : (this.focus ?? r.pos);
    const points = p
      ? [
          [p.x, p.z],
          [p.x - 1.5, p.z],
          [p.x + 1.5, p.z],
          [p.x, p.z - 1.6],
        ]
      : [];
    for (const b of r.city.buildings) {
      let blocked = false;
      for (const [x, z] of points) {
        this.ray.origin.set(x, 0.9, z);
        this.ray.direction.set(cam.x - x, cam.y - 0.9, cam.z - z);
        const len = this.ray.direction.length();
        this.ray.direction.divideScalar(len);
        const hit = this.ray.intersectBox(b.box, this.tmp);
        if (hit && hit.distanceTo(this.ray.origin) < len) {
          blocked = true;
          break;
        }
      }
      const target = blocked ? 0.16 : vision ? 0.38 : 1;
      if (b.opacity === target) continue;
      b.opacity += (target - b.opacity) * Math.min(1, dt * 9);
      if (Math.abs(b.opacity - target) < 0.02) b.opacity = target;
      for (const { mat, base } of b.mats) {
        const transparent = mat.userData.transparent || b.opacity < 0.99;
        if (mat.transparent !== transparent) {
          mat.transparent = transparent;
          mat.needsUpdate = true;
        }
        mat.opacity = b.opacity * base;
        mat.depthWrite = b.opacity > 0.6;
      }
    }
  }

  private updateLampLights() {
    const r = this.run;
    if (!r) return;
    const p = this.mode === "attract" ? { x: 0, z: 0 } : (this.focus ?? r.pos);
    const sorted = [...r.city.lamps].sort(
      (a, b) => (a.x - p.x) ** 2 + (a.z - p.z) ** 2 - ((b.x - p.x) ** 2 + (b.z - p.z) ** 2),
    );
    this.lampLights.forEach((l, i) => {
      const s = sorted[i];
      l.intensity = s ? 16 : 0;
      if (s) l.position.copy(s);
    });
  }

  private emitHud() {
    const r = this.run;
    if (!r) return;
    const required = r.clues.filter((c) => !c.fake && !c.clue.bonus);
    this.events.hud({
      score: r.score,
      lives: r.lives,
      time: r.time,
      found: required.filter((c) => c.taken).length,
      required: required.length,
      bonusFound: r.clues.filter((c) => c.clue.bonus && c.taken).length,
      nodesDone: r.nodes.filter((n) => n.done).length,
      nodesTotal: r.nodes.length,
      stamina: r.stamina,
      visionActive: Math.max(0, r.visionT),
      visionCooldown: r.visionT > 0 ? 1 : r.visionCD / VISION_CD,
      detection: r.detection,
      chased: r.chased,
      examine: r.examine,
      exitOpen: r.exitOpen,
      intuition:
        r.visionT <= 0 &&
        r.clues.some(
          (c) => c.clue.hidden && !c.taken && !c.revealed && Math.hypot(c.pos.x - r.pos.x, c.pos.z - r.pos.z) < 9,
        ),
    });
  }

  private drawMinimap() {
    const cv = this.minimap;
    const r = this.run;
    if (!cv || !r) return;
    const g = cv.getContext("2d");
    if (!g) return;
    const grid = r.city.grid;
    const S = cv.width;
    const scale = S / Math.max(grid.w * grid.cell, grid.h * grid.cell);
    const ox = (S - grid.w * grid.cell * scale) / 2;
    const oy = (S - grid.h * grid.cell * scale) / 2;
    const px = (x: number) => ox + (x + grid.halfW) * scale;
    const py = (z: number) => oy + (z + grid.halfH) * scale;
    g.clearRect(0, 0, S, S);
    g.fillStyle = "rgba(10,12,28,0.82)";
    g.fillRect(0, 0, S, S);
    const cs = grid.cell * scale;
    for (let j = 0; j < grid.h; j++) {
      for (let i = 0; i < grid.w; i++) {
        const v = grid.get(i, j);
        if (!v) continue;
        g.fillStyle = v === 1 ? "#343a66" : "#232845";
        g.fillRect(ox + i * cs, oy + j * cs, cs + 0.5, cs + 0.5);
      }
    }
    const u = S / 176;
    const dot = (p: Vec2, color: string, size: number) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(px(p.x), py(p.z), size * u, 0, Math.PI * 2);
      g.fill();
    };
    const diamond = (p: Vec2, color: string) => {
      const x = px(p.x);
      const y = py(p.z);
      const s = 5 * u;
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(x, y - s);
      g.lineTo(x + s, y);
      g.lineTo(x, y + s);
      g.lineTo(x - s, y);
      g.fill();
    };
    const blink = Math.sin(this.time * 6) > 0;
    for (const c of r.coffees) if (!c.taken) dot(c.pos, "#6ff7c8", 2.2);
    for (const c of r.clues) {
      if (c.taken || (c.clue.hidden && !c.revealed && r.visionT <= 0)) continue;
      diamond(c.pos, c.fake && c.exposed ? "#ff3355" : c.clue.hidden ? "#b48cff" : "#ffc94a");
    }
    if (r.city.booth) {
      g.fillStyle = r.exitOpen ? (blink ? "#3dff8b" : "#1b8a4c") : "#6b7288";
      g.fillRect(px(r.city.booth.x) - 4 * u, py(r.city.booth.z) - 4 * u, 8 * u, 8 * u);
    }
    for (const n of r.nodes) {
      g.fillStyle = n.done ? "#38e8ff" : blink ? "#ff2448" : "#a0122c";
      g.fillRect(px(n.pos.x) - 4 * u, py(n.pos.z) - 4 * u, 8 * u, 8 * u);
    }
    if (r.city.villain) dot(r.city.villain, r.exitOpen && blink ? "#3dff8b" : "#e9e9ff", 4);
    for (const d of r.drones) {
      g.strokeStyle = d.state === "chase" ? "#ff1f44" : "#ff9a3d";
      g.lineWidth = 1.5 * u;
      g.beginPath();
      g.arc(px(d.pos.x), py(d.pos.z), 4.5 * u, 0, Math.PI * 2);
      g.stroke();
    }
    for (const a of r.agents) {
      const near = Math.hypot(a.pos.x - r.pos.x, a.pos.z - r.pos.z) < 17;
      if (!near && r.visionT <= 0 && a.state !== "chase") continue;
      dot(a.pos, "#ff3355", 3.4);
    }
    g.save();
    g.translate(px(r.pos.x), py(r.pos.z));
    g.rotate(Math.PI - r.heading);
    g.fillStyle = "#ffffff";
    g.strokeStyle = "#57f0ff";
    g.lineWidth = 1.5 * u;
    g.beginPath();
    g.moveTo(0, -7 * u);
    g.lineTo(5 * u, 5 * u);
    g.lineTo(0, 2 * u);
    g.lineTo(-5 * u, 5 * u);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }
}
