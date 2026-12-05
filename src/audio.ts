export class Sfx {
  muted = false;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private failed = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.85;
  }

  unlock(): void {
    const ctx = this.ensure();
    if (ctx && ctx.state === "suspended") void ctx.resume();
  }

  hop(): void {
    this.blip(430, 0.09, "sine", 0.2, 720);
  }

  score(step: number): void {
    const base = 523 * 2 ** ((step % 7) / 12);
    this.blip(base, 0.13, "triangle", 0.18, base * 1.25);
    this.blip(base * 1.5, 0.16, "sine", 0.09, base * 1.9, 0.045);
  }

  die(): void {
    this.blip(340, 0.28, "sawtooth", 0.07, 78);
    this.blip(190, 0.2, "square", 0.04, 55, 0.03);
  }

  best(): void {
    const notes = [523, 659, 784, 1047];
    for (let i = 0; i < notes.length; i++) {
      const note = notes[i]!;
      this.blip(note, 0.18, "triangle", 0.14, note * 1.01, i * 0.07);
    }
  }

  private blip(
    freq: number,
    dur: number,
    type: OscillatorType,
    gain: number,
    slide: number,
    delay = 0,
  ): void {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, slide), start + dur);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(amp);
    amp.connect(this.master);
    osc.start(start);
    osc.stop(start + dur + 0.03);
  }

  private ensure(): AudioContext | null {
    if (this.failed) return null;
    if (this.ctx) return this.ctx;
    try {
      const ctx = new AudioContext();
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.85;
      master.connect(ctx.destination);
      this.ctx = ctx;
      this.master = master;
      return ctx;
    } catch {
      this.failed = true;
      return null;
    }
  }
}
