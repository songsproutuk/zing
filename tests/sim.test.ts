import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  beginRun,
  circleIntersectsRect,
  createBand,
  createWorld,
  gapCenterAt,
  hitRadius,
  hop,
  openWindow,
  overlapsBand,
  step,
} from "../src/sim.ts";
import type { Band, World } from "../src/sim.ts";
import { parseBest } from "../src/storage.ts";

function band(partial: Partial<Band> & Pick<Band, "y" | "base" | "gapW">): Band {
  return {
    id: 1,
    h: 36,
    driftAmp: 0,
    driftSpeed: 1,
    phase: 0,
    colourIndex: 0,
    scored: false,
    ...partial,
  };
}

describe("collision", () => {
  it("misses a circle sitting in the gap", () => {
    const obstacle = band({ y: 200, h: 40, base: 180, gapW: 140 });
    assert.equal(overlapsBand(180, 220, 16, obstacle, 0, 360), false);
  });

  it("hits a circle on the coloured slab", () => {
    const obstacle = band({ y: 200, h: 40, base: 300, gapW: 80 });
    assert.equal(overlapsBand(40, 220, 16, obstacle, 0, 360), true);
  });

  it("ignores a circle clear above the band", () => {
    const obstacle = band({ y: 200, h: 40, base: 40, gapW: 60 });
    assert.equal(overlapsBand(40, 120, 16, obstacle, 0, 360), false);
  });

  it("treats a corner touch as outside the rectangle", () => {
    assert.equal(circleIntersectsRect(10, 10, 5, 16, 16, 20, 20), false);
  });
});

describe("a run", () => {
  it("does not hop until the round has started", () => {
    const world = createWorld(390, 800);
    assert.equal(hop(world), false);
    beginRun(world);
    assert.ok(world.player.vy < 0);
    world.player.vy = 0;
    assert.equal(hop(world), true);
    assert.ok(world.player.vy < 0);
  });

  it("scores a pass through an open gap", () => {
    const world = createWorld(360, 640);
    beginRun(world);
    world.player.y = 400;
    world.player.vy = 0;
    world.bands = [
      band({
        y: 330,
        base: world.w / 2,
        gapW: 260,
        h: 32,
      }),
    ];
    let scored = false;
    for (let i = 0; i < 120 && !scored; i++) {
      world.player.y = 400;
      world.player.vy = 0;
      const tick = step(world, 1 / 60);
      scored = tick.points > 0;
      assert.equal(tick.died, false);
    }
    assert.equal(scored, true);
    assert.equal(world.phase, "playing");
  });

  it("ends the run when the character meets a slab", () => {
    const world = createWorld(360, 640);
    beginRun(world);
    world.player.y = 320;
    world.player.vy = 0;
    world.score = 0;
    world.bands = [band({ y: 300, h: 40, base: 30, gapW: 70 })];
    const tick = step(world, 1 / 120);
    assert.equal(tick.died, true);
    assert.equal(world.phase, "dead");
    assert.equal(world.score, 0);
  });

  it("ends the run if the character drops off the bottom", () => {
    const world = createWorld(360, 640);
    beginRun(world);
    world.player.y = world.h + 80;
    world.bands = [];
    const tick = step(world, 1 / 60);
    assert.equal(tick.died, true);
    assert.equal(world.score, 0);
  });

  it("lets a steady hopper clear the opening bands", () => {
    const world = createWorld(390, 844);
    beginRun(world);
    let frames = 0;
    while (world.score < 2 && world.phase === "playing" && frames < 60 * 12) {
      if (world.player.vy > 20 && world.player.y > world.h * 0.48) hop(world);
      step(world, 1 / 60);
      frames++;
    }
    assert.equal(world.phase, "playing");
    assert.ok(world.score >= 2);
  });

  it("ends a run that never hops again", () => {
    const world = createWorld(390, 844);
    beginRun(world);
    let time = 0;
    while (time < 6 && world.phase === "playing") {
      step(world, 1 / 60);
      time += 1 / 60;
    }
    assert.equal(world.phase, "dead");
  });

  it("keeps the attract mode harmless", () => {
    const world = createWorld(390, 844);
    for (let i = 0; i < 180; i++) step(world, 1 / 60);
    assert.equal(world.phase, "ready");
    assert.equal(world.score, 0);
  });
});

describe("fair gaps", () => {
  const sizes = [
    [320, 640],
    [390, 844],
    [460, 900],
  ] as const;

  for (const [w, h] of sizes) {
    it(`keeps an open window on a ${w}×${h} playfield`, () => {
      for (const score of [0, 4, 8, 12, 18, 28]) {
        const world: World = createWorld(w, h);
        world.score = score;
        world.nextId = 0;
        for (let i = 0; i < 8; i++) {
          const made = createBand(world, -100);
          const window = openWindow(made, world.w, world.player.r);
          assert.ok(
            window >= 0.45,
            `score ${score} band ${made.id} only opens for ${window.toFixed(2)}s`,
          );
          const gc = gapCenterAt(made, 0, world.w);
          const half = made.gapW / 2;
          assert.ok(gc - half >= -0.5 && gc + half <= world.w + 0.5);
        }
      }
    });
  }
});

describe("saved scores", () => {
  it("reads a whole number and ignores rubbish", () => {
    assert.equal(parseBest(null), 0);
    assert.equal(parseBest(""), 0);
    assert.equal(parseBest("nope"), 0);
    assert.equal(parseBest("-4"), 0);
    assert.equal(parseBest("0"), 0);
    assert.equal(parseBest("12.8"), 12);
    assert.equal(parseBest("10000"), 9999);
  });
});
