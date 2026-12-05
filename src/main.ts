import "@fontsource/fredoka/latin-600.css";
import "@fontsource/fredoka/latin-700.css";
import "@fontsource/titan-one/latin-400.css";
import "./style.css";
import { Sfx } from "./audio.ts";
import { Stage, frameFor } from "./render.ts";
import type { Frame } from "./render.ts";
import { beginRun, createWorld, hop, layoutWorld, step } from "./sim.ts";
import { loadBest, loadMuted, saveBest, saveMuted } from "./storage.ts";

function must<T extends Element>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (!node) throw new Error(`Zing is missing ${selector}.`);
  return node;
}

const canvas = must<HTMLCanvasElement>("#game");
const startScreen = must<HTMLElement>("#start-screen");
const overScreen = must<HTMLElement>("#over-screen");
const hudScore = must<HTMLElement>("#hud-score");
const scoreEl = must<HTMLElement>("#score");
const hudBest = must<HTMLElement>("#hud-best");
const startBest = must<HTMLElement>("#start-best");
const kicker = must<HTMLElement>("#kicker");
const finalScore = must<HTMLElement>("#final-score");
const overBest = must<HTMLElement>("#over-best");
const tip = must<HTMLElement>("#tip");
const playButton = must<HTMLButtonElement>("#play");
const againButton = must<HTMLButtonElement>("#again");
const muteButton = must<HTMLButtonElement>("#mute");
const iconOn = must<SVGElement>("#icon-on");
const iconOff = must<SVGElement>("#icon-off");
const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');

const drawing = canvas.getContext("2d");
if (!drawing) throw new Error("This browser cannot draw Zing.");
const ctx: CanvasRenderingContext2D = drawing;

const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
const stage = new Stage(motion.matches);
motion.addEventListener("change", () => {
  stage.reduced = motion.matches;
});

const audio = new Sfx();
let best = loadBest();
let bestAtStart = best;
let shownScore = -1;
let lockUntil = 0;
let restartGuard = false;
let paused = false;
let frameBox: Frame = frameFor(window.innerWidth, window.innerHeight);
const world = createWorld(frameBox.w, frameBox.h);

audio.setMuted(loadMuted());
syncMute();
showReady();
resize();

playButton.addEventListener("click", () => startRun());
againButton.addEventListener("click", () => startRun());
muteButton.addEventListener("click", () => toggleMute());

window.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  audio.unlock();
  const target = event.target;
  if (!(target instanceof Element)) return;
  if (target.closest("button")) return;
  if (world.phase === "playing") doHop();
});

window.addEventListener("keydown", (event) => {
  if (event.repeat) return;
  const key = event.key.toLowerCase();
  if (key === "m") {
    event.preventDefault();
    toggleMute();
    return;
  }
  const hopKey = key === " " || key === "arrowup" || key === "w";
  const startKey = key === " " || key === "enter";
  if (world.phase === "playing" && hopKey) {
    event.preventDefault();
    audio.unlock();
    doHop();
    return;
  }
  if (world.phase !== "playing" && startKey) {
    event.preventDefault();
    audio.unlock();
    startRun();
  }
});

window.addEventListener("resize", resize);
document.addEventListener("visibilitychange", () => {
  paused = document.hidden;
  last = performance.now();
});
window.addEventListener("contextmenu", (event) => event.preventDefault());

let last = performance.now();
requestAnimationFrame(loop);

function loop(now: number): void {
  requestAnimationFrame(loop);
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!paused) {
    const tick = step(world, dt);
    if (tick.points > 0) {
      for (const burst of tick.bursts) {
        stage.onScore(burst.x, burst.y, burst.colourIndex, burst.big, world.score);
        audio.score(world.score);
      }
      if (world.score > best) {
        best = world.score;
        saveBest(best);
      }
      syncHud(true);
    }
    if (tick.died) endRun();
  }
  stage.update(dt, world.score, world.phase);
  const sky = stage.skyColour();
  if (theme && theme.content !== sky) theme.content = sky;
  stage.draw(ctx, world, frameBox);
}

function startRun(): void {
  if (world.phase !== "playing" && performance.now() < lockUntil) return;
  if (restartGuard) return;
  restartGuard = true;
  window.setTimeout(() => {
    restartGuard = false;
  }, 280);
  audio.unlock();
  bestAtStart = best;
  beginRun(world);
  stage.reset();
  stage.onHop(world.player.x, world.player.y);
  audio.hop();
  shownScore = -1;
  showPlaying();
  syncHud(false);
}

function doHop(): void {
  if (!hop(world)) return;
  stage.onHop(world.player.x, world.player.y);
  audio.hop();
}

function endRun(): void {
  const score = world.score;
  const copy = resultCopy(score, bestAtStart);
  const y = Math.min(world.player.y, world.h * 0.48);
  stage.onDie(world.player.x, y);
  if (score > bestAtStart && score > 0) audio.best();
  else audio.die();
  lockUntil = performance.now() + 420;
  kicker.textContent = copy.kicker;
  kicker.className = copy.kind;
  finalScore.textContent = String(score);
  overBest.textContent = best > 0 ? `Best ${best}` : "No best yet";
  tip.textContent = copy.tip;
  hudScore.hidden = true;
  startScreen.classList.add("hidden");
  overScreen.classList.remove("hidden");
  const panel = overScreen.querySelector(".panel");
  if (panel) {
    panel.classList.remove("pop");
    void (panel as HTMLElement).offsetWidth;
    panel.classList.add("pop");
  }
  window.setTimeout(() => {
    if (world.phase === "dead") againButton.focus({ preventScroll: true });
  }, 430);
}

function showReady(): void {
  startBest.textContent = best > 0 ? `Best ${best}` : "No best yet";
  startScreen.classList.remove("hidden");
  overScreen.classList.add("hidden");
  hudScore.hidden = true;
}

function showPlaying(): void {
  startScreen.classList.add("hidden");
  overScreen.classList.add("hidden");
  hudScore.hidden = false;
}

function syncHud(bump: boolean): void {
  if (shownScore !== world.score) {
    scoreEl.textContent = String(world.score);
    if (bump) {
      scoreEl.classList.remove("bump");
      void scoreEl.offsetWidth;
      scoreEl.classList.add("bump");
    }
    shownScore = world.score;
  }
  if (world.score > bestAtStart) {
    hudBest.textContent = "New best!";
    hudBest.classList.add("hot");
  } else {
    hudBest.textContent = `Best ${bestAtStart}`;
    hudBest.classList.remove("hot");
  }
}

function toggleMute(): void {
  audio.setMuted(!audio.muted);
  saveMuted(audio.muted);
  syncMute();
}

function syncMute(): void {
  const muted = audio.muted;
  muteButton.setAttribute("aria-pressed", muted ? "true" : "false");
  muteButton.setAttribute("aria-label", muted ? "Unmute sound" : "Mute sound");
  iconOn.toggleAttribute("hidden", muted);
  iconOff.toggleAttribute("hidden", !muted);
}

function resize(): void {
  frameBox = frameFor(window.innerWidth, window.innerHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(frameBox.viewW * dpr);
  canvas.height = Math.round(frameBox.viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  layoutWorld(world, frameBox.w, frameBox.h);
}

interface Copy {
  kicker: string;
  kind: "best" | "good" | "try";
  tip: string;
}

function resultCopy(score: number, previousBest: number): Copy {
  const howTo = "Tap to hop, and slip through the open gap.";
  if (score > previousBest && score > 0) {
    return { kicker: "New best!", kind: "best", tip: "Saved on this phone." };
  }
  if (score > 0 && score === previousBest) {
    return { kicker: "Still your best!", kind: "good", tip: score < 3 ? howTo : "" };
  }
  if (score >= 16) return { kicker: "Absolutely zinging!", kind: "good", tip: "" };
  if (score >= 8) return { kicker: "What a run!", kind: "good", tip: "" };
  if (score >= 3) return { kicker: "Lovely hopping!", kind: "good", tip: "" };
  if (score > 0) return { kicker: "Nice try!", kind: "try", tip: howTo };
  return { kicker: "Have another go!", kind: "try", tip: howTo };
}
