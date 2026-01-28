import { calcTempoFromBuffer } from "./bpm.js";
import { createAudioVisualizer } from "./audio-visualizer.js";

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
const resultRow = document.getElementById("resultRow");
const result = document.getElementById("result");
const resultBpm = document.getElementById("resultBpm");
const resultBeats = document.getElementById("resultBeats");
const resultDuration = document.getElementById("resultDuration");
const resultSampleRate = document.getElementById("resultSampleRate");
const resultChannels = document.getElementById("resultChannels");
const statusEl = document.getElementById("status");
const errorEl = document.getElementById("error");
const progressContainer = document.getElementById("progressContainer");
const progressBar = document.getElementById("progressBar");
const progressFill = document.getElementById("progressFill");
const progressStatus = document.getElementById("progressStatus");
const audioVisualizerMount = document.getElementById("audioVisualizerMount");

const audioVisualizer = createAudioVisualizer(audioVisualizerMount, {
  barColor: "#a78bfa",
  durationEl: resultDuration,
});

function setProgress(percent, statusText) {
  const pct = Math.min(100, Math.max(0, percent));
  progressFill.style.width = `${pct}%`;
  progressBar.setAttribute("aria-valuenow", Math.round(pct));
  if (statusText != null) progressStatus.textContent = statusText;
}

function formatDuration(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return "—";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function showProgressBar() {
  progressContainer.hidden = false;
  statusEl.hidden = true;
  errorEl.hidden = true;
  resultRow.hidden = true;
  setProgress(0, "Processing…");
}

function hideProgressBar() {
  progressContainer.hidden = true;
}

function showStatus(msg) {
  progressContainer.hidden = true;
  statusEl.textContent = msg;
  statusEl.hidden = false;
  errorEl.hidden = true;
  resultRow.hidden = true;
}

function showError(msg) {
  errorEl.textContent = msg;
  errorEl.hidden = false;
  statusEl.hidden = true;
  resultRow.hidden = true;
  progressContainer.hidden = true;
}

function showResult(tempo, beats = [], meta = {}) {
  resultBpm.textContent = Math.round(tempo);
  resultBeats.textContent =
    beats.length > 0 ? `${beats.length} beats detected` : "";
  resultDuration.textContent = formatDuration(meta.duration);
  resultSampleRate.textContent =
    meta.sampleRate != null
      ? `${Number(meta.sampleRate).toLocaleString()} Hz`
      : "—";
  resultChannels.textContent =
    meta.numberOfChannels != null ? meta.numberOfChannels : "—";
  resultRow.hidden = false;
  statusEl.hidden = true;
  errorEl.hidden = true;
  progressContainer.hidden = true;
  audioVisualizer.setDuration(meta.duration);
}

function clearMessages() {
  statusEl.hidden = true;
  errorEl.hidden = true;
}

function validateFile(file) {
  const type = file.type?.toLowerCase();
  const allowed =
    type &&
    ALLOWED_TYPES.some((t) => type.includes(t.split("/")[1]) || type === t);
  if (!allowed && !file.name.match(/\.(mp3|wav|webm|ogg|flac|m4a)$/i)) {
    showError(
      "Unsupported file type. Please use MP3, WAV, WebM, OGG, or FLAC.",
    );
    return false;
  }
  if (file.size > MAX_SIZE_BYTES) {
    showError(
      `File is larger than ${MAX_SIZE_MB} MB. Use a shorter clip for stability.`,
    );
    return false;
  }
  return true;
}

function processFileOnServer(file) {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("audio", file);
    const xhr = new XMLHttpRequest();

    xhr.upload.addEventListener("progress", (e) => {
      if (e.lengthComputable) {
        const pct = Math.round((e.loaded / e.total) * 80);
        setProgress(pct, "Uploading…");
      } else {
        setProgress(40, "Uploading…");
      }
    });

    xhr.addEventListener("load", () => {
      setProgress(85, "Analyzing on server…");
      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) {
          setProgress(100, "Done");
          resolve({
            bpm: data.bpm,
            duration: data.duration,
            sampleRate: data.sampleRate,
            numberOfChannels: data.numberOfChannels,
          });
        } else {
          reject(new Error(data.error || "Server error"));
        }
      } catch {
        reject(new Error("Invalid server response"));
      }
    });

    xhr.addEventListener("error", () => reject(new Error("Network error")));
    xhr.addEventListener("abort", () => reject(new Error("Upload cancelled")));

    xhr.open("POST", "/api/detect-bpm");
    xhr.send(form);
  });
}

async function processFile(file) {
  const useServer = useServerCheckbox?.checked ?? false;
  if (!validateFile(file, useServer)) return;
  clearMessages();
  resultRow.hidden = true;
  audioVisualizer.setFile(file);
  showProgressBar();
  dropPrompt.textContent = file.name;

  try {
    if (useServer) {
      const data = await processFileOnServer(file);
      showResult(data.bpm, [], {
        duration: data.duration,
        sampleRate: data.sampleRate,
        numberOfChannels: data.numberOfChannels,
      });
      return;
    }

    setProgress(5, "Reading file…");
    const arrayBuffer = await file.arrayBuffer();
    setProgress(25, "Decoding audio…");

    const context = new (window.AudioContext || window.webkitAudioContext)();
    const buffer = await context.decodeAudioData(arrayBuffer);
    setProgress(70, "Detecting BPM…");

    const { tempo, beats } = calcTempoFromBuffer(buffer);
    setProgress(100, "Done");
    showResult(tempo, beats, {
      duration: buffer.duration,
      sampleRate: buffer.sampleRate,
      numberOfChannels: buffer.numberOfChannels,
    });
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
