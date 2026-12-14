import { calcTempoFromSamples } from "./bpm.js";

// Tempo detection takes seconds on a long track, so it runs off the main thread.
self.addEventListener("message", ({ data: { samples, sampleRate } }) => {
  try {
    const { tempo, beats } = calcTempoFromSamples(samples, sampleRate);
    self.postMessage({ tempo: Number(tempo), beats });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
});
