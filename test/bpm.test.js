import { test } from "node:test";
import assert from "node:assert/strict";
import { calcTempoFromSamples } from "../src/bpm.js";

// A click on every beat: a short decaying 1 kHz burst in silence.
function clickTrack(bpm, sampleRate, seconds = 30) {
  const samples = new Float32Array(sampleRate * seconds);
  const beat = (60 / bpm) * sampleRate;
  for (let start = 0; start < samples.length; start += beat) {
    const from = Math.round(start);
    for (let i = 0; i < sampleRate * 0.02 && from + i < samples.length; i += 1) {
      samples[from + i] = Math.sin((2 * Math.PI * 1000 * i) / sampleRate) * Math.exp(-i / (sampleRate * 0.004));
    }
  }
  return samples;
}

for (const sampleRate of [44100, 48000]) {
  for (const bpm of [120, 124]) {
    test(`${bpm} BPM click track at ${sampleRate} Hz reads ${bpm}`, () => {
      const { tempo, beats } = calcTempoFromSamples(clickTrack(bpm, sampleRate), sampleRate);
      assert.ok(Math.abs(tempo - bpm) <= 1, `read ${tempo}`);
      assert.ok(beats[0] < 3 && beats[beats.length - 1] > 27, `beats span ${beats[0]} to ${beats[beats.length - 1]}`);
    });
  }
}
