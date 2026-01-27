import * as fs from "fs";
import { AudioContext } from "web-audio-api";
import { calcTempoFromBuffer } from "./bpm.js";

// Get audio file path from command line arguments
const audioFilePath = process.argv[2];

if (!audioFilePath) {
  // eslint-disable-next-line no-console
  console.error("Error: Please provide an audio file path as an argument.");
  // eslint-disable-next-line no-console
  console.error("Usage: npm start -- <path-to-audio-file>");
  process.exit(1);
}

if (!fs.existsSync(audioFilePath)) {
  // eslint-disable-next-line no-console
  console.error(`Error: File not found: ${audioFilePath}`);
  process.exit(1);
}

const data = fs.readFileSync(audioFilePath);
const context = new AudioContext();

context.decodeAudioData(data, onDecoded, onError);

function onDecoded(buffer) {
  try {
    const { tempo } = calcTempoFromBuffer(buffer);
    // eslint-disable-next-line no-console
    console.log(`BPM: ${tempo}`);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error("Error:", error.message);
    process.exit(1);
  }
}

function onError(error) {
  // eslint-disable-next-line no-console
  console.error("Error decoding audio file:", error.message);
  // eslint-disable-next-line no-console
  console.error("Make sure the file is a valid audio format (MP3, WAV, etc.)");
  process.exit(1);
}
