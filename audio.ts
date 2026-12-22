/** Tiny procedural noir soundtrack + SFX using the Web Audio API (no asset files). */
export type Sfx =
  | "click"
  | "pickup"
  | "fake"
  | "alarm"
  | "caught"
  | "vision"
  | "success"
  | "fail"
  | "radio"
  | "node"
  | "thunder"
  | "coffee"
  | "open";

const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

const CHORDS = [
  { bass: 45, pad: [57, 60, 64, 71] },
  { bass: 41, pad: [57, 60, 64, 69] },
  { bass: 38, pad: [57, 60, 65, 64] },
  { bass: 40, pad: [56, 59, 62, 68] },
];
const MELODY = [69, 71, 72, 76, 77, 80, 81, 84];

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private fx!: GainNode;
  private echo!: DelayNode;
  private rainGain!: GainNode;
  private noiseBuf!: AudioBuffer;
  private nextBar = 0;
  private nextBeat = 0;
  private bar = 0;
  private tension = 0;
  private rain = 0.5;
  muted = false;

  unlock() {
    if (!this.ctx) {
      const AC =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(ctx.destination);
      this.music = ctx.createGain();
      this.music.gain.value = 0.55;
      this.music.connect(this.master);
      this.fx = ctx.createGain();
      this.fx.gain.value = 0.8;
      this.fx.connect(this.master);
      this.echo = ctx.createDelay(1);
      this.echo.delayTime.value = 0.375;
      const fb = ctx.createGain();
      fb.gain.value = 0.38;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 2200;
      this.echo.connect(lp).connect(fb).connect(this.echo);
      lp.connect(this.music);
      this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      // rain loop
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 500;
      const lp2 = ctx.createBiquadFilter();
      lp2.type = "lowpass";
      lp2.frequency.value = 5200;
      this.rainGain = ctx.createGain();
      this.rainGain.gain.value = this.rain * 0.06;
      src.connect(hp).connect(lp2).connect(this.rainGain).connect(this.master);
      src.start();
      this.nextBar = ctx.currentTime + 0.1;
      this.nextBeat = ctx.currentTime + 0.1;
      window.setInterval(() => this.schedule(), 180);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
  }

  setRain(v: number) {
    this.rain = v;
    if (this.ctx) this.rainGain.gain.setTargetAtTime(v * 0.06, this.ctx.currentTime, 0.6);
  }

  setTension(v: number) {
    this.tension = v;
  }

  private tone(
    freq: number,
    at: number,
    dur: number,
    vol: number,
    type: OscillatorType,
    bus: AudioNode,
    attack = 0.01,
    slide?: number,
  ) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(bus);
    o.start(at);
    o.stop(at + dur + 0.05);
  }

  private noise(at: number, dur: number, vol: number, type: BiquadFilterType, freq: number, attack = 0.01) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(f).connect(g).connect(this.fx);
    s.start(at, Math.random());
    s.stop(at + dur + 0.05);
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    const now = ctx.currentTime;
    if (this.nextBar < now - 1) this.nextBar = now;
    if (this.nextBeat < now - 1) this.nextBeat = now;
    while (this.nextBar < now + 0.6) {
      const t = this.nextBar;
      const chord = CHORDS[this.bar % CHORDS.length];
      for (const n of chord.pad) {
        this.tone(midi(n), t, 4.6, 0.035, "triangle", this.music, 1.4);
        this.tone(midi(n) * 1.004, t, 4.6, 0.018, "sine", this.music, 1.6);
      }
      this.tone(midi(chord.bass), t, 1.8, 0.16, "sine", this.music, 0.04);
      this.tone(midi(chord.bass + 7), t + 2, 1.6, 0.09, "sine", this.music, 0.04);
      for (let k = 0; k < 4; k++) {
        if (Math.random() < 0.42) {
          const n = MELODY[Math.floor(Math.random() * MELODY.length)];
          const at = t + k + (Math.random() < 0.3 ? 0.5 : 0);
          this.tone(midi(n), at, 1.3, 0.05, "triangle", this.echo, 0.008);
          this.tone(midi(n), at, 0.9, 0.045, "sine", this.music, 0.008);
        }
      }
      // brushed jazz hats
      for (let k = 0; k < 8; k++) this.noise(t + k * 0.5, k % 2 ? 0.07 : 0.12, k % 2 ? 0.012 : 0.02, "highpass", 6000);
      this.bar++;
      this.nextBar += 4;
    }
    while (this.nextBeat < now + 0.3) {
      if (this.tension > 0.2) {
        const v = Math.min(0.5, this.tension * 0.45);
        this.tone(62, this.nextBeat, 0.16, v, "sine", this.fx, 0.01, 40);
        this.tone(55, this.nextBeat + 0.17, 0.14, v * 0.7, "sine", this.fx, 0.01, 36);
      }
      this.nextBeat += this.tension > 0.8 ? 0.42 : 0.75;
    }
  }

  sfx(name: Sfx) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    const t = ctx.currentTime;
    const fx = this.fx;
    switch (name) {
      case "click":
        this.tone(620, t, 0.07, 0.12, "sine", fx, 0.005, 920);
        break;
      case "pickup":
        [84, 88, 91, 96].forEach((n, i) => this.tone(midi(n), t + i * 0.07, 0.35, 0.14, "sine", fx));
        break;
      case "coffee":
        [79, 83, 86].forEach((n, i) => this.tone(midi(n), t + i * 0.05, 0.2, 0.12, "triangle", fx));
        break;
      case "fake":
        this.tone(220, t, 0.6, 0.18, "sawtooth", fx, 0.01, 90);
        this.tone(233, t, 0.6, 0.14, "sawtooth", fx, 0.01, 95);
        break;
      case "alarm":
        for (let i = 0; i < 3; i++) {
          this.tone(880, t + i * 0.24, 0.12, 0.09, "square", fx);
          this.tone(622, t + i * 0.24 + 0.12, 0.12, 0.09, "square", fx);
        }
        break;
      case "caught":
        this.tone(160, t, 1, 0.5, "sine", fx, 0.01, 35);
        this.noise(t, 0.7, 0.35, "lowpass", 700);
        break;
      case "vision":
        this.tone(220, t, 0.7, 0.1, "sine", fx, 0.05, 1500);
        this.tone(330, t, 0.9, 0.05, "triangle", this.echo, 0.1, 990);
        break;
      case "success":
        [69, 72, 76, 81, 84].forEach((n, i) => this.tone(midi(n), t + i * 0.1, 0.7, 0.13, "triangle", fx));
        break;
      case "fail":
        this.tone(midi(52), t, 0.45, 0.18, "sawtooth", fx, 0.02);
        this.tone(midi(46), t + 0.22, 0.7, 0.16, "sawtooth", fx, 0.02);
        break;
      case "radio":
        this.noise(t, 0.12, 0.08, "bandpass", 2400);
        this.tone(1250, t + 0.1, 0.07, 0.05, "square", fx);
        break;
      case "node":
        this.tone(720, t, 1.3, 0.14, "sawtooth", fx, 0.01, 45);
        this.noise(t, 1.1, 0.16, "lowpass", 1200);
        break;
      case "open":
        [76, 83, 88].forEach((n, i) => this.tone(midi(n), t + i * 0.12, 0.8, 0.12, "sine", fx));
        break;
      case "thunder":
        this.noise(t + 0.25, 2.8, 0.45, "lowpass", 220, 0.15);
        this.noise(t + 0.3, 1.2, 0.25, "lowpass", 500, 0.05);
        break;
    }
  }
}

export const audio = new AudioEngine();
