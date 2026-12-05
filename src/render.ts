import { gapCenterAt, playerFitsGap } from "./sim.ts";
import type { Band, World } from "./sim.ts";

export interface Frame {
  viewW: number;
  viewH: number;
  x: number;
  w: number;
  h: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  r: number;
  colour: string;
  shape: "circle" | "square";
  spin: number;
  angle: number;
}

interface Floater {
  x: number;
  y: number;
  life: number;
  text: string;
}

interface Ring {
  x: number;
  y: number;
  life: number;
}

const INK = "#241447";
const CREAM = "#fff4d8";
const BRAND = ["#ff3b5c", "#ffe14a", "#3ddc97", "#ff8a3d", "#c44dff", "#3d8bff"];

const HUES = [
  { h: 348, s: 100, l: 61 },
  { h: 48, s: 100, l: 62 },
  { h: 152, s: 68, l: 48 },
  { h: 24, s: 100, l: 60 },
  { h: 286, s: 78, l: 62 },
  { h: 218, s: 100, l: 60 },
];

function hsl(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  return `hsl(${hue} ${s}% ${l}%)`;
}

function lerpHue(a: number, b: number, t: number): number {
  const delta = ((b - a + 540) % 360) - 180;
  return a + delta * t;
}

function bandPaint(index: number, score: number): { fill: string; edge: string } {
  const swatch = HUES[((index % 6) + 6) % 6]!;
  const hue = swatch.h + score * 8;
  return {
    fill: hsl(hue, swatch.s, swatch.l),
    edge: hsl(hue, Math.min(100, swatch.s), Math.max(26, swatch.l - 24)),
  };
}

function skyAt(amount: number): { top: string; bottom: string } {
  const hues = [42, 152, 200, 286, 348, 22];
  const t = amount / 3.5;
  const i = Math.floor(t) % hues.length;
  const f = t - Math.floor(t);
  const hue = lerpHue(hues[i]!, hues[(i + 1) % hues.length]!, f);
  return {
    top: hsl(hue, 92, 88),
    bottom: hsl(hue + 18, 84, 73),
  };
}

export function frameFor(viewW: number, viewH: number): Frame {
  let w = viewW;
  if (viewW > viewH) {
    w = Math.min(viewW, 460, Math.max(280, viewH * 0.62));
  }
  w = Math.min(w, viewW);
  return { viewW, viewH, x: (viewW - w) / 2, w, h: viewH };
}

export class Stage {
  reduced = false;
  private particles: Particle[] = [];
  private floaters: Floater[] = [];
  private rings: Ring[] = [];
  private trail: { x: number; y: number }[] = [];
  private shake = 0;
  private bloom = 0;
  private bloomColour = "#ffffff";
  private flash = 0;
  private shown = 0;
  private clock = 0;

  constructor(reduced: boolean) {
    this.reduced = reduced;
  }

  reset(): void {
    this.particles = [];
    this.floaters = [];
    this.rings = [];
    this.trail = [];
    this.shake = 0;
    this.bloom = 0;
    this.flash = 0;
  }

  onHop(x: number, y: number): void {
    this.rings.push({ x, y, life: 0.28 });
  }

  onScore(x: number, y: number, colourIndex: number, big: boolean, score: number): void {
    const paint = bandPaint(colourIndex, score);
    const count = this.reduced ? 10 : big ? 30 : 22;
    this.burst(x, y, count, [paint.fill, ...BRAND]);
    this.bloom = 1;
    this.bloomColour = paint.fill;
    this.floaters.push({ x, y: y - 20, life: 0.7, text: "+1" });
  }

  onDie(x: number, y: number): void {
    this.burst(x, y, this.reduced ? 12 : 36, BRAND);
    this.shake = this.reduced ? 0 : 7;
    this.flash = this.reduced ? 0.2 : 0.55;
  }

  update(dt: number, score: number, phase: World["phase"]): void {
    this.clock += dt;
    const target = phase === "ready" ? this.clock * 0.18 : score;
    this.shown += (target - this.shown) * Math.min(1, dt * 2.2);
    this.shake = Math.max(0, this.shake - dt * 28);
    this.bloom = Math.max(0, this.bloom - dt * 1.7);
    this.flash = Math.max(0, this.flash - dt * 1.4);

    for (const particle of this.particles) {
      particle.vy += 520 * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.life -= dt;
      particle.angle += particle.spin * dt;
    }
    this.particles = this.particles.filter((particle) => particle.life > 0);

    for (const floater of this.floaters) floater.life -= dt;
    this.floaters = this.floaters.filter((floater) => floater.life > 0);

    for (const ring of this.rings) ring.life -= dt;
    this.rings = this.rings.filter((ring) => ring.life > 0);
  }

  skyColour(): string {
    return skyAt(Math.max(0, this.shown)).top;
  }

  draw(ctx: CanvasRenderingContext2D, world: World, frame: Frame): void {
    const sky = skyAt(Math.max(0, this.shown));
    const gradient = ctx.createLinearGradient(0, 0, 0, frame.viewH);
    gradient.addColorStop(0, sky.top);
    gradient.addColorStop(1, sky.bottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, frame.viewW, frame.viewH);

    if (frame.x > 6) {
      this.drawStripes(ctx, 0, frame.x, frame.viewH);
      this.drawStripes(ctx, frame.x + frame.w, frame.viewW - frame.x - frame.w, frame.viewH);
    }

    ctx.save();
    if (this.shake > 0) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }
    ctx.beginPath();
    ctx.rect(frame.x, 0, frame.w, frame.h);
    ctx.clip();
    ctx.translate(frame.x, 0);

    this.drawBlobs(ctx, world);
    for (const band of world.bands) this.drawGapGlow(ctx, world, band);
    for (const band of world.bands) this.drawBand(ctx, world, band);
    this.drawDanger(ctx, world);
    this.drawBloom(ctx, world);
    this.drawRings(ctx, world);
    this.drawTrail(ctx, world);
    this.drawCharacter(ctx, world);
    this.drawParticles(ctx);
    this.drawFloaters(ctx);

    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${this.flash * 0.28})`;
      ctx.fillRect(0, 0, world.w, world.h);
    }
    ctx.restore();
  }

  private burst(x: number, y: number, count: number, colours: string[]): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = 90 + Math.random() * 260;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 80,
        life: 0.45 + Math.random() * 0.35,
        max: 0.8,
        r: 4 + Math.random() * 6,
        colour: colours[i % colours.length]!,
        shape: i % 3 === 0 ? "square" : "circle",
        spin: Math.random() * 8 - 4,
        angle: Math.random() * 6,
      });
    }
    if (this.particles.length > 220) {
      this.particles.splice(0, this.particles.length - 220);
    }
  }

  private drawStripes(ctx: CanvasRenderingContext2D, x: number, width: number, height: number): void {
    if (width <= 0) return;
    const count = BRAND.length;
    const stripe = width / count;
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = BRAND[i]!;
      ctx.fillRect(x + i * stripe, 0, stripe + 0.5, height);
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      ctx.fillRect(x + i * stripe, 0, stripe * 0.18, height);
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    if (x <= 0) {
      ctx.moveTo(width, 0);
      ctx.lineTo(width, height);
    } else {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    ctx.stroke();
  }

  private drawBlobs(ctx: CanvasRenderingContext2D, world: World): void {
    const spots = [
      { x: 0.18, y: 0.22, r: 0.28 },
      { x: 0.84, y: 0.48, r: 0.22 },
      { x: 0.3, y: 0.78, r: 0.24 },
    ];
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    const drift = this.reduced ? 0 : this.clock;
    for (const spot of spots) {
      const x = world.w * spot.x + Math.sin(drift * 0.35 + spot.y * 8) * 12;
      const y = world.h * spot.y + Math.cos(drift * 0.28 + spot.x * 6) * 16;
      ctx.beginPath();
      ctx.arc(x, y, Math.min(world.w, world.h) * spot.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawGapGlow(ctx: CanvasRenderingContext2D, world: World, band: Band): void {
    if (band.y > world.h || band.y + band.h < -20) return;
    const gc = gapCenterAt(band, world.time, world.w);
    const fits = playerFitsGap(band, world.time, world.w, world.player.r);
    const near = Math.abs(band.y + band.h / 2 - world.player.y) < world.h * 0.28;
    const alpha = fits ? (near ? 0.55 : 0.28) : 0.08;
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    const left = gc - band.gapW / 2;
    ctx.beginPath();
    ctx.roundRect(left + 4, band.y - 4, Math.max(0, band.gapW - 8), band.h + 8, 14);
    ctx.fill();
  }

  private drawBand(ctx: CanvasRenderingContext2D, world: World, band: Band): void {
    if (band.y > world.h + 10 || band.y + band.h < -30) return;
    const paint = bandPaint(band.colourIndex, world.phase === "ready" ? this.shown * 2 : world.score);
    this.traceBand(ctx, band, world.time, world.w);
    ctx.fillStyle = paint.fill;
    ctx.fill();

    ctx.save();
    this.traceBand(ctx, band, world.time, world.w);
    ctx.clip();
    ctx.fillStyle = "rgba(255,255,255,0.3)";
    const stripe = 20;
    const speed = this.reduced ? 0 : 52 + world.score * 1.5;
    const shift = (world.time * speed) % (stripe * 2);
    for (let x = -band.h - stripe * 2 + shift; x < world.w + band.h; x += stripe * 2) {
      ctx.beginPath();
      ctx.moveTo(x, band.y);
      ctx.lineTo(x + 11, band.y);
      ctx.lineTo(x + 11 + band.h, band.y + band.h);
      ctx.lineTo(x + band.h, band.y + band.h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = "rgba(255,255,255,0.38)";
    ctx.fillRect(0, band.y, world.w, Math.max(5, band.h * 0.22));
    ctx.restore();

    this.traceBand(ctx, band, world.time, world.w);
    ctx.lineWidth = 5;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  private traceBand(ctx: CanvasRenderingContext2D, band: Band, time: number, fieldW: number): void {
    const gc = gapCenterAt(band, time, fieldW);
    const left = gc - band.gapW / 2;
    const right = gc + band.gapW / 2;
    const radius = Math.min(16, band.h / 2);
    ctx.beginPath();
    if (left > 1) {
      const r = Math.min(radius, left / 2, band.h / 2);
      const inner = Math.min(10, r);
      ctx.roundRect(0, band.y, left, band.h, [r, inner, inner, r]);
    }
    const rightW = fieldW - right;
    if (rightW > 1) {
      const r = Math.min(radius, rightW / 2, band.h / 2);
      const inner = Math.min(10, r);
      ctx.roundRect(right, band.y, rightW, band.h, [inner, r, r, inner]);
    }
  }

  private drawDanger(ctx: CanvasRenderingContext2D, world: World): void {
    if (world.phase !== "playing") return;
    const start = world.h * 0.78;
    const danger = Math.max(0, Math.min(1, (world.player.y - start) / (world.h * 0.2)));
    if (danger <= 0) return;
    const fade = ctx.createLinearGradient(0, start, 0, world.h);
    fade.addColorStop(0, "rgba(255, 59, 92, 0)");
    fade.addColorStop(1, `rgba(255, 59, 92, ${danger * 0.38})`);
    ctx.fillStyle = fade;
    ctx.fillRect(0, start, world.w, world.h - start);
  }

  private drawBloom(ctx: CanvasRenderingContext2D, world: World): void {
    if (this.bloom <= 0) return;
    const radius = world.w * 0.55;
    const glow = ctx.createRadialGradient(
      world.player.x,
      world.player.y,
      10,
      world.player.x,
      world.player.y,
      radius,
    );
    glow.addColorStop(0, hexAlpha(this.bloomColour, 0.45 * this.bloom));
    glow.addColorStop(1, hexAlpha(this.bloomColour, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, world.w, world.h);
  }

  private drawRings(ctx: CanvasRenderingContext2D, world: World): void {
    for (const ring of this.rings) {
      const t = 1 - ring.life / 0.28;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, world.player.r + t * world.player.r * 1.6, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,255,255,${(1 - t) * 0.8})`;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  }

  private drawTrail(ctx: CanvasRenderingContext2D, world: World): void {
    if (this.reduced) return;
    const point = { x: world.player.x, y: this.characterY(world) };
    this.trail.unshift(point);
    if (this.trail.length > 7) this.trail.pop();
    for (let i = this.trail.length - 1; i >= 1; i--) {
      const dot = this.trail[i]!;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, world.player.r * (0.35 - i * 0.03), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 244, 216, ${0.18 - i * 0.02})`;
      ctx.fill();
    }
  }

  private characterY(world: World): number {
    if (world.phase !== "dead") return world.player.y;
    return Math.min(world.player.y, world.h * 0.48);
  }

  private drawCharacter(ctx: CanvasRenderingContext2D, world: World): void {
    const player = world.player;
    const x = player.x;
    const y = this.characterY(world);
    const r = player.r;
    const stretch = clamp(1 - player.vy / 1700, 0.78, 1.26);
    const sx = 1 / Math.sqrt(stretch);
    const dizzy = world.phase === "dead";
    const starHue = (world.phase === "ready" ? this.clock * 40 : world.score * 48) % 360;

    ctx.save();
    ctx.translate(x, y);

    ctx.save();
    ctx.scale(1.15, 0.32);
    ctx.beginPath();
    ctx.arc(0, r * 5.2, r * 0.72, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(36, 20, 71, 0.14)";
    ctx.fill();
    ctx.restore();

    ctx.scale(sx, stretch);

    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = CREAM;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-r * 0.32, -r * 0.38, r * 0.26, r * 0.16, -0.6, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(4, r * 0.16);
    ctx.strokeStyle = INK;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, r * 0.34, r * 0.48, r * 0.36, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#ff7b59";
    ctx.fill();

    ctx.fillStyle = "rgba(255, 70, 110, 0.5)";
    ctx.beginPath();
    ctx.arc(-r * 0.46, r * 0.08, r * 0.15, 0, Math.PI * 2);
    ctx.arc(r * 0.46, r * 0.08, r * 0.15, 0, Math.PI * 2);
    ctx.fill();

    const look = clamp(-player.vy / 900, -1, 1);
    if (dizzy) {
      crossEye(ctx, -r * 0.28, -r * 0.16, r);
      crossEye(ctx, r * 0.28, -r * 0.16, r);
    } else if (Math.sin(world.time * 1.6) > 0.97) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(3, r * 0.08);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-r * 0.44, -r * 0.16);
      ctx.lineTo(-r * 0.14, -r * 0.16);
      ctx.moveTo(r * 0.14, -r * 0.16);
      ctx.lineTo(r * 0.44, -r * 0.16);
      ctx.stroke();
    } else {
      eye(ctx, -r * 0.28, -r * 0.18, r, look);
      eye(ctx, r * 0.28, -r * 0.18, r, look);
    }

    ctx.beginPath();
    ctx.lineWidth = Math.max(3, r * 0.08);
    ctx.lineCap = "round";
    ctx.strokeStyle = INK;
    if (dizzy) {
      ctx.arc(0, r * 0.22, r * 0.14, 0, Math.PI * 2);
    } else {
      ctx.arc(0, r * 0.05, r * 0.3, 0.18 * Math.PI, 0.82 * Math.PI);
    }
    ctx.stroke();

    ctx.save();
    ctx.translate(0, -r * 0.98);
    star(ctx, r * 0.34, hsl(starHue, 95, 62));
    ctx.restore();

    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const particle of this.particles) {
      const alpha = Math.max(0, particle.life / particle.max);
      ctx.save();
      ctx.translate(particle.x, particle.y);
      ctx.rotate(particle.angle);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = particle.colour;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      if (particle.shape === "square") {
        ctx.beginPath();
        ctx.roundRect(-particle.r, -particle.r, particle.r * 2, particle.r * 2, 3);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, particle.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  private drawFloaters(ctx: CanvasRenderingContext2D): void {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.font = "700 30px Fredoka, sans-serif";
    for (const floater of this.floaters) {
      const alpha = Math.max(0, floater.life / 0.7);
      const y = floater.y - (1 - floater.life / 0.7) * 36;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 7;
      ctx.strokeStyle = INK;
      ctx.strokeText(floater.text, floater.x, y);
      ctx.fillStyle = "#fffdf6";
      ctx.fillText(floater.text, floater.x, y);
    }
    ctx.globalAlpha = 1;
  }
}

function eye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  look: number,
): void {
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.2, r * 0.24, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.lineWidth = Math.max(2.5, r * 0.07);
  ctx.strokeStyle = INK;
  ctx.stroke();
  const px = x + look * r * 0.06;
  const py = y + look * r * 0.05;
  ctx.beginPath();
  ctx.arc(px, py, r * 0.09, 0, Math.PI * 2);
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(px + r * 0.03, py - r * 0.04, r * 0.035, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
}

function crossEye(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const s = r * 0.15;
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(3, r * 0.08);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - s, y - s);
  ctx.lineTo(x + s, y + s);
  ctx.moveTo(x + s, y - s);
  ctx.lineTo(x - s, y + s);
  ctx.stroke();
}

function star(ctx: CanvasRenderingContext2D, r: number, colour: string): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.42;
    const angle = -Math.PI / 2 + (i * Math.PI) / 4;
    const x = Math.cos(angle) * rad;
    const y = Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.22);
  ctx.strokeStyle = INK;
  ctx.lineJoin = "round";
  ctx.stroke();
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

function hexAlpha(colour: string, alpha: number): string {
  const hex = colour.replace("#", "");
  if (hex.length !== 6) return `rgba(255,255,255,${alpha})`;
  const r = Number.parseInt(hex.slice(0, 2), 16);
  const g = Number.parseInt(hex.slice(2, 4), 16);
  const b = Number.parseInt(hex.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
