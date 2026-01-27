import Busboy from "busboy";
import { AudioContext } from "web-audio-api";
import { calcTempoFromBuffer } from "../src/bpm.js";

const MAX_FILE_BYTES = 4 * 1024 * 1024; // 4 MB (under Vercel 4.5 MB limit)
const ALLOWED_MIMES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
  "audio/webm",
  "audio/ogg",
  "audio/flac",
]);

function decodeAudioData(context, buffer) {
  return new Promise((resolve, reject) => {
    context.decodeAudioData(buffer, resolve, reject);
  });
}

function parseMultipartFile(req) {
  return new Promise((resolve, reject) => {
    const contentType = req.headers["content-type"] || "";
    if (!contentType.includes("multipart/form-data")) {
      reject(new Error("Content-Type must be multipart/form-data"));
      return;
    }
    const busboy = Busboy({ headers: req.headers });
    const chunks = [];
    let totalSize = 0;
    let mime = null;

    busboy.on("file", (fieldname, file, info) => {
      const { mimeType } = info;
      mime = mimeType;
      file.on("data", (chunk) => {
        totalSize += chunk.length;
        if (totalSize > MAX_FILE_BYTES) {
          file.resume();
          return;
        }
        chunks.push(chunk);
      });
    });
    busboy.on("finish", () => {
      if (chunks.length === 0) {
        reject(new Error("No file received"));
        return;
      }
      if (totalSize > MAX_FILE_BYTES) {
        reject(new Error(`File larger than ${MAX_FILE_BYTES / 1024 / 1024} MB`));
        return;
      }
      const buffer = Buffer.concat(chunks);
      const allowed =
        mime && (ALLOWED_MIMES.has(mime) || mime.startsWith("audio/"));
      if (!allowed) {
        reject(new Error("Unsupported audio type"));
        return;
      }
      resolve(buffer);
    });
    busboy.on("error", reject);
    req.pipe(busboy);
  });
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  try {
    const buffer = await parseMultipartFile(req);
    const context = new AudioContext();
    const audioBuffer = await decodeAudioData(context, buffer);
    const { tempo } = calcTempoFromBuffer(audioBuffer);
    res.status(200).json({
      bpm: Number(tempo),
      duration: audioBuffer.duration,
      sampleRate: audioBuffer.sampleRate,
      numberOfChannels: audioBuffer.numberOfChannels,
    });
  } catch (err) {
    const message = err.message || "Failed to detect BPM";
    res.status(400).json({ error: message });
  }
}
