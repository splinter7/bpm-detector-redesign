import { test } from "node:test";
import assert from "node:assert/strict";
import { packRadius } from "../src/tape.js";

test("the tape on the two reels always adds up to one full reel", () => {
  const area = (share) => packRadius(share) ** 2 - packRadius(0) ** 2;
  for (const played of [0, 0.25, 0.5, 0.9, 1]) {
    assert.ok(Math.abs(area(played) + area(1 - played) - area(1)) < 1e-6);
  }
});

test("the reels never touch", () => {
  for (let played = 0; played <= 1; played += 0.05) {
    assert.ok(packRadius(played) + packRadius(1 - played) < 950 - 425);
  }
});
