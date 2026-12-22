export interface Vec2 {
  x: number;
  z: number;
}

/** 0 = street, 1 = building, 2 = low cover (cars, booth, nodes). */
export class Grid {
  readonly data: Uint8Array;
  constructor(
    readonly w: number,
    readonly h: number,
    readonly cell: number,
  ) {
    this.data = new Uint8Array(w * h);
  }

  get halfW() {
    return (this.w * this.cell) / 2;
  }
  get halfH() {
    return (this.h * this.cell) / 2;
  }

  get(i: number, j: number) {
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return 1;
    return this.data[j * this.w + i];
  }
  set(i: number, j: number, v: number) {
    if (i >= 0 && j >= 0 && i < this.w && j < this.h) this.data[j * this.w + i] = v;
  }

  ci(x: number) {
    return Math.floor(x / this.cell + this.w / 2);
  }
  cj(z: number) {
    return Math.floor(z / this.cell + this.h / 2);
  }
  cx(i: number) {
    return (i - this.w / 2 + 0.5) * this.cell;
  }
  cz(j: number) {
    return (j - this.h / 2 + 0.5) * this.cell;
  }
  center(i: number, j: number): Vec2 {
    return { x: this.cx(i), z: this.cz(j) };
  }

  /** Push a circle out of solid cells. Mutates p. */
  collide(p: Vec2, r: number) {
    const c = this.cell;
    for (let iter = 0; iter < 2; iter++) {
      const i0 = this.ci(p.x - r);
      const i1 = this.ci(p.x + r);
      const j0 = this.cj(p.z - r);
      const j1 = this.cj(p.z + r);
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const v = this.get(i, j);
          if (v === 0) continue;
          const inset = v === 2 ? 0.45 : 0;
          const minX = (i - this.w / 2) * c + inset;
          const maxX = (i - this.w / 2 + 1) * c - inset;
          const minZ = (j - this.h / 2) * c + inset;
          const maxZ = (j - this.h / 2 + 1) * c - inset;
          const nx = Math.max(minX, Math.min(p.x, maxX));
          const nz = Math.max(minZ, Math.min(p.z, maxZ));
          const dx = p.x - nx;
          const dz = p.z - nz;
          const d2 = dx * dx + dz * dz;
          if (d2 >= r * r) continue;
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2);
            p.x += (dx / d) * (r - d);
            p.z += (dz / d) * (r - d);
          } else {
            const l = p.x - minX;
            const rr = maxX - p.x;
            const t = p.z - minZ;
            const b = maxZ - p.z;
            const m = Math.min(l, rr, t, b);
            if (m === l) p.x = minX - r;
            else if (m === rr) p.x = maxX + r;
            else if (m === t) p.z = minZ - r;
            else p.z = maxZ + r;
          }
        }
      }
    }
  }

  /** Distance to the first solid cell along a normalized direction (DDA). */
  raycast(x: number, z: number, dx: number, dz: number, max: number) {
    const c = this.cell;
    const gx = x / c + this.w / 2;
    const gz = z / c + this.h / 2;
    let i = Math.floor(gx);
    let j = Math.floor(gz);
    const si = dx > 0 ? 1 : -1;
    const sj = dz > 0 ? 1 : -1;
    const tdx = dx === 0 ? Infinity : Math.abs(c / dx);
    const tdz = dz === 0 ? Infinity : Math.abs(c / dz);
    let tx = dx === 0 ? Infinity : ((dx > 0 ? i + 1 - gx : gx - i) * c) / Math.abs(dx);
    let tz = dz === 0 ? Infinity : ((dz > 0 ? j + 1 - gz : gz - j) * c) / Math.abs(dz);
    for (;;) {
      let t: number;
      if (tx < tz) {
        i += si;
        t = tx;
        tx += tdx;
      } else {
        j += sj;
        t = tz;
        tz += tdz;
      }
      if (t >= max) return max;
      if (this.get(i, j) !== 0) return t;
    }
  }

  los(a: Vec2, b: Vec2) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const d = Math.hypot(dx, dz);
    if (d < 1e-4) return true;
    return this.raycast(a.x, a.z, dx / d, dz / d, d) >= d - 1e-4;
  }

  /** LOS that also respects an agent's width, used to smooth paths. */
  private wideLos(a: Vec2, b: Vec2, r: number) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const d = Math.hypot(dx, dz) || 1;
    const ox = (-dz / d) * r;
    const oz = (dx / d) * r;
    return (
      this.los({ x: a.x + ox, z: a.z + oz }, { x: b.x + ox, z: b.z + oz }) &&
      this.los({ x: a.x - ox, z: a.z - oz }, { x: b.x - ox, z: b.z - oz })
    );
  }

  nearestOpen(i: number, j: number): [number, number] {
    if (this.get(i, j) === 0) return [i, j];
    for (let r = 1; r < Math.max(this.w, this.h); r++) {
      for (let dj = -r; dj <= r; dj++) {
        for (let di = -r; di <= r; di++) {
          if (this.get(i + di, j + dj) === 0) return [i + di, j + dj];
        }
      }
    }
    return [i, j];
  }

  path(from: Vec2, to: Vec2): Vec2[] {
    const [si, sj] = this.nearestOpen(this.ci(from.x), this.cj(from.z));
    const [ti, tj] = this.nearestOpen(this.ci(to.x), this.cj(to.z));
    const W = this.w;
    const start = sj * W + si;
    const goal = tj * W + ti;
    const g = new Float32Array(W * this.h).fill(Infinity);
    const came = new Int32Array(W * this.h).fill(-1);
    const closed = new Uint8Array(W * this.h);
    const heap: [number, number][] = [];
    const push = (node: number, f: number) => {
      heap.push([f, node]);
      let k = heap.length - 1;
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (heap[p][0] <= heap[k][0]) break;
        [heap[p], heap[k]] = [heap[k], heap[p]];
        k = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        let k = 0;
        for (;;) {
          const l = 2 * k + 1;
          const r = l + 1;
          let m = k;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === k) break;
          [heap[m], heap[k]] = [heap[k], heap[m]];
          k = m;
        }
      }
      return top[1];
    };
    g[start] = 0;
    push(start, 0);
    while (heap.length) {
      const cur = pop();
      if (cur === goal) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      const ci = cur % W;
      const cj = Math.floor(cur / W);
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const ni = ci + di;
          const nj = cj + dj;
          if (this.get(ni, nj) !== 0) continue;
          if (di && dj && (this.get(ci + di, cj) !== 0 || this.get(ci, cj + dj) !== 0)) continue;
          const n = nj * W + ni;
          const cost = g[cur] + (di && dj ? 1.414 : 1);
          if (cost < g[n]) {
            g[n] = cost;
            came[n] = cur;
            const hx = Math.abs(ni - ti);
            const hy = Math.abs(nj - tj);
            push(n, cost + Math.max(hx, hy) + 0.414 * Math.min(hx, hy));
          }
        }
      }
    }
    if (came[goal] === -1 && goal !== start) return [];
    const cells: Vec2[] = [];
    for (let n = goal; n !== -1 && n !== start; n = came[n]) cells.push(this.center(n % W, Math.floor(n / W)));
    cells.reverse();
    if (this.get(this.ci(to.x), this.cj(to.z)) === 0 && cells.length) cells[cells.length - 1] = { x: to.x, z: to.z };
    // string-pulling
    const out: Vec2[] = [];
    let anchor: Vec2 = from;
    let k = 0;
    while (k < cells.length) {
      let far = k;
      for (let m = cells.length - 1; m > k; m--) {
        if (this.wideLos(anchor, cells[m], 0.45)) {
          far = m;
          break;
        }
      }
      out.push(cells[far]);
      anchor = cells[far];
      k = far + 1;
    }
    return out;
  }
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Rng = () => number;

export function shuffle<T>(arr: T[], rng: Rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function angleDiff(a: number, b: number) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function turnTowards(current: number, target: number, maxStep: number) {
  const d = angleDiff(target, current);
  if (Math.abs(d) <= maxStep) return target;
  return current + Math.sign(d) * maxStep;
}
