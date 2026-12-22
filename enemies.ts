import * as THREE from "three";
import { additive, createAgent, createDrone, markTextures } from "./models";
import { angleDiff, turnTowards, type Grid, type Vec2 } from "./nav";

export interface EnemyContext {
  grid: Grid;
  player: Vec2;
  sprinting: boolean;
  untouchable: boolean;
  alert: number;
  spotted(): void;
  alarm(at: Vec2, radius: number): void;
}

export interface AgentParams {
  patrolSpeed: number;
  chaseSpeed: number;
  viewRange: number;
  viewAngle: number; // radians
  detectTime: number;
}

type AgentState = "patrol" | "investigate" | "chase" | "search" | "return";

const SEG = 24;

export class Agent {
  readonly model = createAgent();
  readonly cone: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  pos: Vec2;
  heading = 0;
  state: AgentState = "patrol";
  suspicion = 0;
  private routeIdx = 1;
  private path: Vec2[] = [];
  private repath = 0;
  private lost = 0;
  private timer = 0;
  private lastSeen: Vec2;
  private bob = Math.random() * 10;
  private spin = Math.random() < 0.5 ? 1 : -1;

  constructor(
    private route: Vec2[],
    private p: AgentParams,
    parent: THREE.Object3D,
  ) {
    this.pos = { ...route[0] };
    this.lastSeen = { ...this.pos };
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array((SEG + 2) * 3), 3));
    const colors = new Float32Array((SEG + 2) * 3).fill(0.32);
    colors.set([1, 1, 1], 0);
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const index: number[] = [];
    for (let k = 0; k < SEG; k++) index.push(0, k + 1, k + 2);
    geo.setIndex(index);
    this.cone = new THREE.Mesh(geo, additive(0xff3a4a, 0.2, { vertexColors: true }));
    this.cone.frustumCulled = false;
    this.cone.position.y = 0.08;
    parent.add(this.cone, this.model.root);
    this.faceRoute();
  }

  private faceRoute() {
    const n = this.route[this.routeIdx % this.route.length];
    this.heading = Math.atan2(n.x - this.pos.x, n.z - this.pos.z);
  }

  reset() {
    this.pos = { ...this.route[0] };
    this.routeIdx = 1 % this.route.length;
    this.state = "patrol";
    this.suspicion = 0;
    this.path = [];
    this.timer = 0;
    this.faceRoute();
  }

  alert(at: Vec2, grid: Grid, chase: boolean) {
    this.lastSeen = { ...at };
    if (chase) {
      this.state = "chase";
      this.suspicion = 1;
      this.lost = 0;
      this.repath = 0;
    } else if (this.state !== "chase") {
      this.state = "investigate";
      this.path = grid.path(this.pos, at);
      this.timer = 8;
      this.suspicion = Math.max(this.suspicion, 0.35);
    }
  }

  private moveToward(t: Vec2, speed: number, dt: number) {
    const dx = t.x - this.pos.x;
    const dz = t.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.12) return true;
    const step = Math.min(d, speed * dt);
    this.pos.x += (dx / d) * step;
    this.pos.z += (dz / d) * step;
    this.heading = turnTowards(this.heading, Math.atan2(dx, dz), dt * 8);
    return d - step < 0.12;
  }

  private moveAlong(speed: number, dt: number) {
    if (!this.path.length) return true;
    if (this.moveToward(this.path[0], speed, dt)) this.path.shift();
    return this.path.length === 0;
  }

  update(dt: number, ctx: EnemyContext, time: number) {
    const { grid, player } = ctx;
    const chasing = this.state === "chase";
    const range = this.p.viewRange * (chasing ? 1.25 : 1);
    const dx = player.x - this.pos.x;
    const dz = player.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    let sees = false;
    if (!ctx.untouchable && dist < range) {
      const half = (this.p.viewAngle / 2) * (chasing ? 1.6 : 1);
      if ((Math.abs(angleDiff(Math.atan2(dx, dz), this.heading)) < half || dist < 1.2) && grid.los(this.pos, player))
        sees = true;
    }
    const hears = !ctx.untouchable && !sees && ctx.sprinting && dist < 3.8;

    if (sees) this.suspicion += (dt / this.p.detectTime) * Math.max(0.5, 1.7 - dist / range) * (1 + ctx.alert * 0.1);
    else if (hears) this.suspicion += dt * 0.65;
    else this.suspicion -= dt * (chasing ? 0.12 : 0.4);
    this.suspicion = Math.max(0, Math.min(1, this.suspicion));
    if (sees || hears) this.lastSeen = { x: player.x, z: player.z };

    if (this.suspicion >= 1 && this.state !== "chase") {
      this.state = "chase";
      this.lost = 0;
      this.repath = 0;
      ctx.spotted();
    }

    switch (this.state) {
      case "patrol": {
        if (this.suspicion > 0.45 && (sees || hears)) {
          this.state = "investigate";
          this.path = grid.path(this.pos, this.lastSeen);
          this.timer = 5;
        } else if (this.suspicion > 0.12 && sees) {
          this.heading = turnTowards(this.heading, Math.atan2(dx, dz), dt * 2);
        } else if (this.timer > 0) {
          this.timer -= dt;
          this.heading += dt * this.spin * 1.4;
        } else if (this.moveToward(this.route[this.routeIdx], this.p.patrolSpeed, dt)) {
          this.routeIdx = (this.routeIdx + 1) % this.route.length;
          if (Math.random() < 0.16) this.timer = 0.6 + Math.random() * 0.9;
        }
        break;
      }
      case "investigate": {
        this.timer -= dt;
        if (this.moveAlong(this.p.patrolSpeed * 1.2, dt) || this.timer <= 0) {
          this.state = "search";
          this.timer = 2.4;
        }
        break;
      }
      case "chase": {
        this.lost = sees ? 0 : this.lost + dt;
        const speed = this.p.chaseSpeed * (1 + ctx.alert * 0.04);
        let arrived = false;
        if (sees && dist < 3.2) {
          this.moveToward(player, speed, dt);
          this.path = [];
        } else {
          this.repath -= dt;
          if (this.repath <= 0) {
            this.path = grid.path(this.pos, sees ? player : this.lastSeen);
            this.repath = 0.35;
          }
          arrived = this.moveAlong(speed, dt);
        }
        if (!sees && (this.lost > 3.5 || (arrived && this.lost > 0.7))) {
          this.state = "search";
          this.timer = 2.8;
          this.suspicion = 0.5;
        }
        break;
      }
      case "search": {
        this.timer -= dt;
        this.heading += dt * this.spin * 2.3;
        if (this.timer <= 0) {
          this.state = "return";
          this.path = grid.path(this.pos, this.route[this.routeIdx]);
        }
        break;
      }
      case "return": {
        if (this.suspicion > 0.45 && (sees || hears)) {
          this.state = "investigate";
          this.path = grid.path(this.pos, this.lastSeen);
          this.timer = 5;
        } else if (this.moveAlong(this.p.patrolSpeed * 1.15, dt)) this.state = "patrol";
        break;
      }
    }
    grid.collide(this.pos, 0.4);
    this.draw(grid, time, range);
  }

  draw(grid: Grid, time: number, range = this.p.viewRange) {
    const m = this.model;
    m.root.position.set(this.pos.x, 0, this.pos.z);
    m.body.rotation.y = this.heading;
    m.body.position.y = 0.06 + Math.sin(time * 4 + this.bob) * 0.06;

    const attr = this.cone.geometry.attributes.position as THREE.BufferAttribute;
    const half = this.p.viewAngle / 2;
    attr.setXYZ(0, 0, 0, 0);
    for (let k = 0; k <= SEG; k++) {
      const a = this.heading - half + (k * this.p.viewAngle) / SEG;
      const sx = Math.sin(a);
      const sz = Math.cos(a);
      const r = grid.raycast(this.pos.x, this.pos.z, sx, sz, range);
      attr.setXYZ(k + 1, sx * r, 0, sz * r);
    }
    attr.needsUpdate = true;
    this.cone.position.set(this.pos.x, 0.08, this.pos.z);

    const mat = this.cone.material;
    if (this.state === "chase") {
      mat.color.set(0xff0d2e);
      mat.opacity = 0.46 + Math.sin(time * 14) * 0.08;
    } else if (this.state === "investigate" || this.state === "search" || this.suspicion > 0.1) {
      mat.color.set(0xffa51e);
      mat.opacity = 0.34;
    } else {
      mat.color.set(0xff2f55);
      mat.opacity = 0.26;
    }

    const tex = markTextures();
    if (this.state === "chase") {
      m.mark.visible = true;
      m.mark.material.map = tex.alarm;
      m.mark.scale.setScalar(1.05 + Math.sin(time * 12) * 0.08);
    } else if (this.suspicion > 0.08 || this.state === "investigate" || this.state === "search") {
      m.mark.visible = true;
      m.mark.material.map = tex.question;
      m.mark.scale.setScalar(0.6 + this.suspicion * 0.45);
    } else m.mark.visible = false;
  }
}

export class Drone {
  readonly model;
  pos: Vec2;
  state: "patrol" | "chase" = "patrol";
  suspicion = 0;
  private target: Vec2;
  private lost = 0;
  private alarmT = 0;
  private t = Math.random() * 10;
  private home: Vec2;
  private spot: Vec2;

  constructor(
    home: Vec2,
    private pickTarget: () => Vec2,
    private radius: number,
    private p: { speed: number; chaseSpeed: number; detectTime: number },
    parent: THREE.Object3D,
  ) {
    this.home = { ...home };
    this.pos = { ...home };
    this.spot = { ...home };
    this.target = pickTarget();
    this.model = createDrone(radius);
    parent.add(this.model.root);
    this.draw(0);
  }

  reset() {
    this.pos = { ...this.home };
    this.spot = { ...this.home };
    this.state = "patrol";
    this.suspicion = 0;
    this.target = this.pickTarget();
  }

  update(dt: number, ctx: EnemyContext) {
    this.t += dt;
    const sweep = this.state === "patrol" ? 1.3 : 0;
    this.spot = { x: this.pos.x + Math.sin(this.t * 1.1) * sweep, z: this.pos.z + Math.cos(this.t * 0.8) * sweep };
    const inLight =
      !ctx.untouchable && Math.hypot(ctx.player.x - this.spot.x, ctx.player.z - this.spot.z) < this.radius - 0.1;
    this.suspicion += inLight ? dt / (this.p.detectTime * 0.9 + 0.2) : -dt * 0.55;
    this.suspicion = Math.max(0, Math.min(1, this.suspicion));

    const goal = this.state === "chase" ? ctx.player : this.target;
    const speed = this.state === "chase" ? this.p.chaseSpeed : this.p.speed * (inLight ? 0.35 : 1);
    const dx = goal.x - this.pos.x;
    const dz = goal.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.05) {
      const step = Math.min(d, speed * dt);
      this.pos.x += (dx / d) * step;
      this.pos.z += (dz / d) * step;
    }

    if (this.state === "patrol") {
      if (d < 0.6) this.target = this.pickTarget();
      if (this.suspicion >= 1) {
        this.state = "chase";
        this.lost = 0;
        this.alarmT = 1.4;
        ctx.spotted();
        ctx.alarm(ctx.player, 13 + ctx.alert * 2);
      }
    } else {
      this.lost = inLight ? 0 : this.lost + dt;
      this.alarmT -= dt;
      if (inLight && this.alarmT <= 0) {
        ctx.alarm(ctx.player, 11 + ctx.alert * 2);
        this.alarmT = 1.6;
      }
      if (this.lost > 2.4) {
        this.state = "patrol";
        this.target = this.pickTarget();
        this.suspicion = 0.3;
      }
    }
    this.draw(dt);
  }

  draw(dt: number) {
    const m = this.model;
    m.root.position.set(this.spot.x, 0, this.spot.z);
    m.craft.position.y = 5 + Math.sin(this.t * 2.4) * 0.15;
    m.craft.rotation.y += dt * 0.6;
    for (const r of m.rotors) r.rotation.y += dt * 30;
    m.blink.visible = Math.sin(this.t * 9) > 0.4;
    const disc = m.disc.material as THREE.MeshBasicMaterial;
    const chase = this.state === "chase";
    disc.opacity = chase ? 0.3 + Math.sin(this.t * 12) * 0.06 : 0.12 + this.suspicion * 0.22;
    disc.color.set(chase ? 0xff0a30 : this.suspicion > 0.1 ? 0xff9a1f : 0xff1e46);
    (m.ring.material as THREE.MeshBasicMaterial).color.copy(disc.color);
    (m.cone.material as THREE.MeshBasicMaterial).color.copy(disc.color);
  }
}
