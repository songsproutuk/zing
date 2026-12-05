export type Phase = "ready" | "playing" | "dead";

export interface Player {
  x: number;
  y: number;
  vy: number;
  r: number;
}

export interface Band {
  id: number;
  y: number;
  h: number;
  /** Gap centre before the sideways sway is applied. */
  base: number;
  gapW: number;
  driftAmp: number;
  driftSpeed: number;
  phase: number;
  colourIndex: number;
  scored: boolean;
}

export interface Burst {
  x: number;
  y: number;
  colourIndex: number;
  big: boolean;
}

export interface World {
  phase: Phase;
  w: number;
  h: number;
  time: number;
  score: number;
  hops: number;
  player: Player;
  bands: Band[];
  nextId: number;
  hitBandId: number | null;
  hitColour: number;
}

export interface Tick {
  points: number;
  died: boolean;
  bursts: Burst[];
}

export interface Tune {
  gravity: number;
  hopV: number;
  scroll: number;
  bandH: number;
  gapW: number;
  spacing: number;
  driftAmp: number;
  driftSpeed: number;
}

export function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function radiusFor(w: number, h: number): number {
  return clamp(Math.min(w, h) * 0.08, 24, 36);
}

export function hitRadius(playerR: number): number {
  return playerR * 0.8;
}

export function difficulty(score: number, w: number, h: number): Tune {
  const t = clamp(score / 16, 0, 1);
  const s = h / 800;
  const r = radiusFor(w, h);
  return {
    gravity: lerp(1500, 1780, t) * s,
    hopV: -lerp(790, 880, t) * s,
    scroll: h * lerp(0.21, 0.4, t),
    bandH: clamp(h * 0.052, 30, 48),
    gapW: clamp(w * lerp(0.62, 0.4, t), r * 2 + 86, w - 22),
    spacing: h * lerp(0.42, 0.33, t),
    driftAmp: w * lerp(0.04, 0.24, t),
    driftSpeed: lerp(1.05, 2.45, t),
  };
}

export function gapCenterAt(band: Band, time: number, fieldW: number): number {
  const half = band.gapW / 2;
  const raw = band.base + Math.sin(time * band.driftSpeed + band.phase) * band.driftAmp;
  return clamp(raw, half + 2, Math.max(half + 2, fieldW - half - 2));
}

/** Seconds in each sway during which a centred player fits through the gap. */
export function openWindow(band: Band, fieldW: number, playerR: number): number {
  const period = (Math.PI * 2) / Math.max(0.2, band.driftSpeed);
  const samples = 96;
  let open = 0;
  const reach = hitRadius(playerR);
  for (let i = 0; i < samples; i++) {
    const gc = gapCenterAt(band, (i / samples) * period, fieldW);
    if (Math.abs(gc - fieldW / 2) + reach <= band.gapW / 2) open++;
  }
  return (open / samples) * period;
}

export function playerFitsGap(
  band: Band,
  time: number,
  fieldW: number,
  playerR: number,
): boolean {
  const gc = gapCenterAt(band, time, fieldW);
  return Math.abs(gc - fieldW / 2) + hitRadius(playerR) <= band.gapW / 2;
}

export function circleIntersectsRect(
  cx: number,
  cy: number,
  r: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
): boolean {
  if (rw <= 0 || rh <= 0 || r <= 0) return false;
  const x = clamp(cx, rx, rx + rw);
  const y = clamp(cy, ry, ry + rh);
  const dx = cx - x;
  const dy = cy - y;
  return dx * dx + dy * dy < r * r;
}

export function overlapsBand(
  px: number,
  py: number,
  pr: number,
  band: Band,
  time: number,
  fieldW: number,
): boolean {
  const gc = gapCenterAt(band, time, fieldW);
  const leftW = gc - band.gapW / 2;
  const rightX = gc + band.gapW / 2;
  if (circleIntersectsRect(px, py, pr, 0, band.y, leftW, band.h)) return true;
  if (circleIntersectsRect(px, py, pr, rightX, band.y, fieldW - rightX, band.h)) return true;
  return false;
}

export function createBand(world: World, y: number): Band {
  const d = difficulty(world.score, world.w, world.h);
  const id = world.nextId++;
  let gapW = d.gapW;
  let speed = d.driftSpeed * (0.86 + (id % 5) * 0.07);

  if (id === 0) {
    gapW = Math.min(world.w - 12, Math.max(gapW, world.w * 0.76));
    speed = 0.7;
  }

  const safe = Math.max(10, gapW / 2 - hitRadius(world.player.r));
  const tightness = clamp((world.score + (id === 0 ? 0 : 1)) / 10, 0, 1);
  let amp = Math.min(d.driftAmp, safe * lerp(0.42, 1.42, tightness));
  if (id === 0) amp = Math.min(amp, world.w * 0.015);

  const slots = [0, 0.45, -0.4, 0.7, -0.62, 0.25, -0.85, 0.55, -0.2, 0.8];
  const off = id === 0 ? 0 : slots[id % slots.length]! * amp * 0.42;
  const half = gapW / 2;
  const base = clamp(world.w / 2 + off, half + 2, Math.max(half + 2, world.w - half - 2));

  return {
    id,
    y,
    h: d.bandH,
    base,
    gapW,
    driftAmp: amp,
    driftSpeed: speed,
    phase: id * 1.37,
    colourIndex: id % 6,
    scored: false,
  };
}

function emptyTick(): Tick {
  return { points: 0, died: false, bursts: [] };
}

export function createWorld(w: number, h: number): World {
  const world: World = {
    phase: "ready",
    w,
    h,
    time: 0,
    score: 0,
    hops: 0,
    player: { x: w / 2, y: h * 0.42, vy: 0, r: radiusFor(w, h) },
    bands: [],
    nextId: 0,
    hitBandId: null,
    hitColour: 0,
  };
  dressReady(world);
  return world;
}

function dressReady(world: World): void {
  world.bands = [];
  world.nextId = 0;
  const spots = [0.56, 0.2, -0.16, -0.52];
  for (const spot of spots) {
    world.bands.push(createBand(world, world.h * spot));
  }
}

export function beginRun(world: World): void {
  world.phase = "playing";
  world.time = 0.2;
  world.score = 0;
  world.hops = 0;
  world.nextId = 0;
  world.hitBandId = null;
  world.hitColour = 0;
  world.player.r = radiusFor(world.w, world.h);
  world.player.x = world.w / 2;
  world.player.y = world.h * 0.6;
  world.player.vy = 0;
  world.bands = [];
  const spacing = difficulty(0, world.w, world.h).spacing;
  const first = world.h * 0.16;
  for (let i = 0; i < 6; i++) {
    world.bands.push(createBand(world, first - i * spacing));
  }
  hop(world);
}

export function hop(world: World): boolean {
  if (world.phase !== "playing") return false;
  world.player.vy = difficulty(world.score, world.w, world.h).hopV;
  world.hops += 1;
  return true;
}

export function layoutWorld(world: World, w: number, h: number): void {
  if (w === world.w && h === world.h) return;
  if (world.w <= 0 || world.h <= 0) {
    world.w = w;
    world.h = h;
    world.player.r = radiusFor(w, h);
    world.player.x = w / 2;
    return;
  }
  const sx = w / world.w;
  const sy = h / world.h;
  world.player.y *= sy;
  world.player.r = radiusFor(w, h);
  world.player.x = w / 2;
  for (const band of world.bands) {
    band.y *= sy;
    band.h = clamp(band.h * sy, 26, 56);
    band.base *= sx;
    band.gapW *= sx;
    band.driftAmp *= sx;
  }
  world.w = w;
  world.h = h;
}

function die(world: World, band: Band | null): void {
  world.phase = "dead";
  world.player.vy = 0;
  world.hitBandId = band ? band.id : null;
  world.hitColour = band ? band.colourIndex : 3;
}

function idle(world: World, dt: number): void {
  world.time += dt;
  const bob = Math.sin(world.time * 2.2);
  world.player.x = world.w / 2;
  world.player.y = world.h * 0.42 + bob * world.h * 0.012;
  world.player.vy = Math.cos(world.time * 2.2) * 90;
  for (const band of world.bands) band.y += 32 * dt;
  let minY = Infinity;
  for (const band of world.bands) minY = Math.min(minY, band.y);
  for (const band of world.bands) {
    if (band.y > world.h + 50) {
      band.y = minY - world.h * 0.36;
      band.scored = false;
      minY = band.y;
    }
  }
}

function pruneAndSpawn(world: World): void {
  const spacing = difficulty(world.score, world.w, world.h).spacing;
  world.bands = world.bands.filter((band) => band.y < world.h + band.h + 40);
  for (let guard = 0; guard < 4; guard++) {
    if (world.bands.length === 0) {
      world.bands.push(createBand(world, -spacing));
      continue;
    }
    let minY = Infinity;
    for (const band of world.bands) minY = Math.min(minY, band.y);
    if (minY <= 8) break;
    world.bands.push(createBand(world, minY - spacing));
  }
}

function advance(world: World, dt: number, tick: Tick): boolean {
  world.time += dt;
  const tune = difficulty(world.score, world.w, world.h);
  const player = world.player;
  player.vy += tune.gravity * dt;
  const terminal = tune.gravity * 0.42;
  if (player.vy > terminal) player.vy = terminal;
  player.y += player.vy * dt;
  player.x = world.w / 2;

  const ceiling = Math.max(player.r + 8, world.h * 0.2);
  if (player.y < ceiling) {
    player.y = ceiling;
    if (player.vy < 0) player.vy = 0;
  }

  for (const band of world.bands) band.y += tune.scroll * dt;

  const reach = hitRadius(player.r);
  for (const band of world.bands) {
    if (overlapsBand(player.x, player.y, reach, band, world.time, world.w)) {
      die(world, band);
      tick.died = true;
      return false;
    }
  }

  if (player.y - player.r > world.h) {
    die(world, null);
    tick.died = true;
    return false;
  }

  for (const band of world.bands) {
    if (band.scored || band.y <= player.y + player.r) continue;
    band.scored = true;
    world.score += 1;
    tick.points += 1;
    const gc = gapCenterAt(band, world.time, world.w);
    tick.bursts.push({
      x: player.x,
      y: player.y,
      colourIndex: band.colourIndex,
      big: Math.abs(gc - player.x) < band.gapW * 0.14,
    });
  }

  pruneAndSpawn(world);
  return true;
}

export function step(world: World, dt: number): Tick {
  const tick = emptyTick();
  if (world.phase === "dead") return tick;
  const capped = clamp(dt, 0, 0.05);
  if (world.phase === "ready") {
    idle(world, capped);
    return tick;
  }

  let left = capped;
  const slice = 1 / 120;
  while (left > 0) {
    const d = Math.min(slice, left);
    if (!advance(world, d, tick)) break;
    left -= d;
  }
  return tick;
}
