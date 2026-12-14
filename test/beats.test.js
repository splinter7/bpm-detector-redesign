import { test } from "node:test";
import assert from "node:assert/strict";
import { gridFor, evenGrid, beatPosition, firstBeatFrom, markerStride } from "../src/beats.js";

const beats = [0, 1, 2, 3, 4];

test("double and half change the number of beats", () => {
  assert.deepEqual(gridFor(beats, 2), [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4]);
  assert.deepEqual(gridFor(beats, 0.5), [0, 2, 4]);
  assert.deepEqual(gridFor(beats, 1), beats);
  assert.equal(gridFor(beats, 4).length, 17);
});

test("beat position follows the grid and extends past its ends", () => {
  assert.equal(beatPosition(beats, 2.5), 2.5);
  assert.equal(beatPosition(beats, -1), -1);
  assert.equal(beatPosition(beats, 6), 6);
  assert.equal(beatPosition([], 6), 0);
  assert.equal(firstBeatFrom(beats, 2.1), 3);
});

test("even grid and marker stride", () => {
  assert.deepEqual(evenGrid(60, 2), [0, 1, 2]);
  assert.equal(markerStride(458, 400), 16);
  assert.equal(markerStride(10, 400), 1);
});
