import { calcTempoFromBuffer } from "./bpm.js";

const MAX_SIZE_MB = 15;
const MAX_SIZE_BYTES = MAX_SIZE_MB * 1024 * 1024;

const ALLOWED_TYPES = [
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
  "audio/webm",
  "audio/ogg",
  "audio/flac",
];

const dropZone = document.getElementById("dropZone");
const fileInput = document.getElementById("fileInput");
const dropPrompt = document.getElementById("dropPrompt");
const useServerCheckbox = document.getElementById("useServer");
const result = document.getElementById("result");
const resultBpm = document.getElementById("resultBpm");
const resultBeats = document.getElementById("resultBeats");
const statusEl = document.getElementById("status");
const errorEl = document.getElementById("error");

function showStatus(msg) {
  statusEl.textContent = msg;
  statusEl.hidden = false;
  errorEl.hidden = true;
  result.hidden = true;
}

function showError(msg) {
  errorEl.textContent = msg;
  errorEl.hidden = false;
  statusEl.hidden = true;
  result.hidden = true;
}

function showResult(tempo, beats = []) {
  resultBpm.textContent = Math.round(tempo);
  resultBeats.textContent =
    beats.length > 0 ? `${beats.length} beats detected` : "";
  result.hidden = false;
  statusEl.hidden = true;
  errorEl.hidden = true;
}

function clearMessages() {
  statusEl.hidden = true;
  errorEl.hidden = true;
}

function validateFile(file) {
  const type = file.type?.toLowerCase();
  const allowed =
    type && ALLOWED_TYPES.some((t) => type.includes(t.split("/")[1]) || type === t);
  if (!allowed && !file.name.match(/\.(mp3|wav|webm|ogg|flac|m4a)$/i)) {
    showError("Unsupported file type. Please use MP3, WAV, WebM, OGG, or FLAC.");
    return false;
  }
  if (file.size > MAX_SIZE_BYTES) {
    showError(`File is larger than ${MAX_SIZE_MB} MB. Use a shorter clip for stability.`);
    return false;
  }
  return true;
}

async function processFileOnServer(file) {
  const form = new FormData();
  form.append("audio", file);
  const res = await fetch("/api/detect-bpm", {
    method: "POST",
    body: form,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Server error");
  showResult(data.bpm, []);
}

async function processFile(file) {
  const useServer = useServerCheckbox?.checked ?? false;
  if (!validateFile(file, useServer)) return;
  clearMessages();
  showStatus(useServer ? "Sending to server…" : "Processing…");
  dropPrompt.textContent = file.name;

  try {
    if (useServer) {
      await processFileOnServer(file);
      return;
    }
    const arrayBuffer = await file.arrayBuffer();
    const context = new (window.AudioContext || window.webkitAudioContext)();
    const buffer = await context.decodeAudioData(arrayBuffer);

    const { tempo, beats } = calcTempoFromBuffer(buffer);
    showResult(tempo, beats);
  } catch (err) {
    const message =
      err.message ||
      "Could not analyze the audio. Try a file with a clearer beat or a different format.";
    showError(message);
  }
}

// Click to select
dropZone.addEventListener("click", () => fileInput.click());

fileInput.addEventListener("change", () => {
  const file = fileInput.files?.[0];
  if (file) processFile(file);
  fileInput.value = "";
});

// Drag and drop
dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropZone.classList.add("dragover");
});

dropZone.addEventListener("dragleave", () => {
  dropZone.classList.remove("dragover");
});

dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropZone.classList.remove("dragover");
  const file = e.dataTransfer?.files?.[0];
  if (file) processFile(file);
});

dropZone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    fileInput.click();
  }
});
