import { gridFor, evenGrid, beatPosition, firstBeatFrom, markerStride } from "./beats.js";
import { drawTape } from "./tape.js";

const MAX_SIZE_MB = 15;
const SERVER_MAX_SIZE_MB = 4;
const BAR_COUNT = 130;
const BAR_PITCH = 4; // in waveform drawing units
const SEEK_STEP = 5;
const SKIP_SECONDS = 10;
const MIN_WORKING_MS = 700; // long enough for the upload button's animation to read
const DONE_MS = 800; // how long its tick stays before the tempo appears
const LABEL_WIDTH = 960; // in cassette drawing units
const EMPTY_MESSAGE = "Add a track to get its tempo";
const EMPTY_LABEL = window.matchMedia("(pointer: coarse)").matches ? "tap to add a track" : "drop a track here";

const $ = (id) => document.getElementById(id);
const fileInput = $("fileInput");
const cassette = $("cassette");
const label = $("label");
const audio = $("audio");
const seek = $("seek");
const playButton = $("play");
const backButton = $("back");
const forwardButton = $("forward");
const muteButton = $("mute");
const volumeBox = document.querySelector(".volume");
const volumeToggle = $("volumeToggle");
// Touch screens have hardware volume keys, so there the speaker button simply mutes.
const touch = window.matchMedia("(pointer: coarse)");
const volume = $("volume");
const halfButton = $("half");
const doubleButton = $("double");
const clickToggle = $("clickTrack");
const useServer = $("useServer");
const tempoPanel = $("tempo");
const needle = $("needle");
const reels = [
  { node: $("reelLeft"), speed: 90 },
  { node: $("reelRight"), speed: 150 }, // the take-up reel turns faster
];
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

let requestId = 0; // numbers each chosen file; the latest one that can be read wins
let appliedId = 0; // the request now on screen
let failedId = 0; // the latest request that could not be read
let pending = 0; // files still being read
let loadId = 0; // results of analysis for a replaced track are ignored
let worker = null;
let objectUrl = null;
let track = null; // { duration, bpm, beats }
let factor = 1;
let grid = [];
let frame = null;
let clickContext = null;
let clickTimer = null;
let nextClick = 0;
let labelText = EMPTY_LABEL;
let lastVolume = 1;
let markerDots = [];
let markerStep = 1;
let currentDot = null;

const formatTime = (seconds) => {
  if (!Number.isFinite(seconds)) return "0:00";
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};
const duration = () => (Number.isFinite(audio.duration) ? audio.duration : track?.duration ?? 0);

/* ---------- Easing content in ---------- */

/** Fades an element in, so new content does not snap into place. */
function arrive(...elements) {
  for (const element of elements) element.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 400, easing: "ease-out" });
}

function setText(element, text) {
  if (element.textContent === String(text)) return;
  element.textContent = text;
  arrive(element);
}

/* ---------- Cassette label ---------- */

// File names are untrusted, so they only ever go in through textContent.
function setLabel(text) {
  if (text !== labelText) arrive(label);
  labelText = text;
  label.textContent = text;
  let length = text.length;
  while (length > 1 && label.getComputedTextLength() > LABEL_WIDTH) {
    length -= 1;
    label.textContent = `${text.slice(0, length)}…`;
  }
}

/* ---------- Tempo panel ---------- */

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// state: empty | busy | done | result | none
function setPanel(state, message = "") {
  const metronome = document.querySelector(".metronome");
  const before = metronome.getBoundingClientRect();
  applyPanel(state, message);
  glide(metronome, before);
}

/** The metronome changes size between states; move it there instead of jumping. */
function glide(element, before) {
  const after = element.getBoundingClientRect();
  const moved = before.top - after.top;
  const scale = after.height ? before.height / after.height : 1;
  if (reducedMotion.matches || (Math.abs(moved) < 1 && Math.abs(scale - 1) < 0.01)) return;
  element.animate?.(
    [{ transformOrigin: "top center", transform: `translateY(${moved}px) scale(${scale})` }, { transformOrigin: "top center", transform: "none" }],
    { duration: 450, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
  );
}

function applyPanel(state, message) {
  tempoPanel.dataset.state = state;
  setText($("tempoMessage"), message);
  // The upload button carries the progress: its label says what is happening.
  setText($("pickText"), state === "busy" || state === "done" ? message : "Choose a file");
  $("pick").setAttribute("aria-disabled", String(state === "busy" || state === "done"));
  // The tools are about to hide; don't drop keyboard focus with them.
  if (state !== "result" && document.activeElement?.closest(".tools")) $("eject").focus();
  halfButton.disabled = doubleButton.disabled = state !== "result";
  if (state === "busy") $("announce").textContent = message;
  // Set here so the panel already has its final shape when the metronome is measured.
  $("bpm").textContent = state === "result" ? Math.round(track.bpm * factor) : "";
}

function showError(message) {
  if (!message && document.activeElement === $("dismiss")) $("eject").focus();
  // The region stays in the page and only its text changes, so screen readers announce it.
  const box = $("errorBox");
  const height = box.getBoundingClientRect().height;
  $("error").textContent = message;
  // The text goes at once, so hold the box's height open while it closes.
  if (!message && height > 4 && !reducedMotion.matches) {
    box.animate?.(
      [{ height: `${height}px`, marginBottom: "16px", borderWidth: "1.5px", opacity: 1 }, { height: "0px", marginBottom: "0px", borderWidth: "1.5px", opacity: 0 }],
      { duration: 300, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }
}

function showTempo() {
  const bpm = Math.round(track.bpm * factor);
  setText($("bpm"), bpm);
  grid = track.beats.length > 1 ? gridFor(track.beats, factor) : evenGrid(track.bpm * factor, track.duration);
  // aria-disabled, not disabled: the button at its limit keeps keyboard focus.
  halfButton.setAttribute("aria-disabled", String(factor <= 0.25));
  doubleButton.setAttribute("aria-disabled", String(factor >= 4));
  $("announce").textContent = `${bpm} beats per minute`;
  drawMarkers();
  arrive($("markers"));
  resyncClick();
  render();
}

/* ---------- Waveform ---------- */

function drawWaveform(buffer) {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  const size = Math.max(1, Math.floor(buffer.length / BAR_COUNT));
  const peaks = Array.from({ length: BAR_COUNT }, (_, bar) => {
    let peak = 0;
    const end = Math.min(buffer.length, (bar + 1) * size);
    for (const data of channels) {
      for (let i = bar * size; i < end; i += 1) peak = Math.max(peak, Math.abs(data[i]));
    }
    return peak;
  });
  const loudest = peaks.reduce((a, b) => Math.max(a, b), 0) || 1;
  const bars = peaks
    .map((peak, i) => {
      const height = Math.max(2.5, (peak / loudest) * 24);
      return `<rect x="${i * BAR_PITCH}" y="${(28 - height) / 2}" width="2" height="${height}"/>`;
    })
    .join("");
  $("bars").innerHTML = bars; // built from numbers only
  $("barsPlayed").innerHTML = bars;
  arrive($("bars"), $("barsPlayed"));
}

function drawMarkers() {
  const markers = $("markers");
  const total = duration();
  if (!track?.beats.length || !total) {
    markers.replaceChildren();
    markerDots = [];
    currentDot = null;
    $("markerNote").textContent = tempoPanel.dataset.state === "result" ? "Beat markers need in-browser analysis." : "";
    return;
  }
  const stride = markerStride(grid.length, markers.clientWidth);
  markerStep = stride;
  currentDot = null;
  markerDots = grid
    .filter((t, i) => i % stride === 0 && t <= total)
    .map((t) => {
      const dot = document.createElement("i");
      dot.style.left = `${(t / total) * 100}%`;
      return dot;
    });
  markers.replaceChildren(...markerDots);
  $("markerNote").textContent = stride === 1 ? "Each dot is a beat." : `One dot for every ${stride} beats.`;
  markCurrentBeat(audio.currentTime || 0);
}

/** Enlarges the dot for the beat the needle last reached. */
function markCurrentBeat(time) {
  const beat = time > 0 ? firstBeatFrom(grid, time + 0.001) - 1 : -1;
  const dot = beat < 0 ? null : markerDots[Math.floor(beat / markerStep)] ?? null;
  if (dot === currentDot) return;
  currentDot?.classList.remove("now");
  dot?.classList.add("now");
  currentDot = dot;
}

/* ---------- Motion and position ---------- */

function render() {
  const time = audio.currentTime || 0;
  const total = duration();
  const played = total ? (time / total) * 100 : 0;
  $("barsPlayedClip").setAttribute("width", (played / 100) * BAR_COUNT * BAR_PITCH);
  $("playhead").style.left = `${played}%`;
  $("playhead").hidden = !total;
  $("position").textContent = formatTime(time);
  $("length").textContent = formatTime(total);
  seek.max = total || 0;
  seek.value = time;
  seek.setAttribute("aria-valuetext", `${formatTime(time)} of ${formatTime(total)}`);

  drawTape(total ? time / total : 0);
  markCurrentBeat(time);
  // The needle is drawn upright; it rests a little to the right and reaches an end of its swing on each beat.
  const still = reducedMotion.matches;
  const moving = !still && time > 0 && grid.length > 1;
  const swing = moving ? 27 * Math.cos(Math.PI * beatPosition(grid, time)) : 14;
  needle.setAttribute("transform", `rotate(${swing} 108 184)`);
  for (const reel of reels) reel.node.setAttribute("transform", `rotate(${still ? 0 : (time * reel.speed) % 360})`);
}

function loop() {
  render();
  frame = audio.paused ? null : requestAnimationFrame(loop);
}

/* ---------- Click track ---------- */

function playClick(at) {
  const oscillator = clickContext.createOscillator();
  const gain = clickContext.createGain();
  oscillator.frequency.value = 1600;
  gain.gain.setValueAtTime(Math.max(0.001, 0.3 * audio.volume), at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.04);
  oscillator.connect(gain).connect(clickContext.destination);
  oscillator.start(at);
  oscillator.stop(at + 0.05);
}

function scheduleClicks() {
  const now = audio.currentTime;
  while (nextClick < grid.length && grid[nextClick] < now + 0.12) {
    if (grid[nextClick] >= now - 0.02 && !audio.muted && audio.volume > 0) {
      playClick(clickContext.currentTime + Math.max(0, grid[nextClick] - now));
    }
    nextClick += 1;
  }
}

function resyncClick() {
  nextClick = firstBeatFrom(grid, audio.currentTime);
}

function updateClick() {
  clearInterval(clickTimer);
  clickTimer = null;
  if (!clickToggle.checked || audio.paused) return;
  clickContext ??= new AudioContext();
  clickContext.resume();
  resyncClick();
  clickTimer = setInterval(scheduleClicks, 25);
}

/* ---------- Loading a file ---------- */

function setChooseLabel(text) {
  $("choose").textContent = text;
  $("eject").title = text;
}

function setPlayerEnabled(enabled) {
  for (const control of [playButton, backButton, forwardButton, seek]) control.disabled = !enabled;
}

function reset() {
  halfButton.setAttribute("aria-disabled", "false");
  doubleButton.setAttribute("aria-disabled", "false");
  worker?.terminate();
  worker = null;
  audio.pause();
  audio.removeAttribute("src");
  audio.load(); // drops the queued pause event, so update the controls directly
  setPlaying(false);
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = null;
  track = null;
  grid = [];
  factor = 1;
  $("bars").replaceChildren();
  $("barsPlayed").replaceChildren();
  for (const id of ["metaLength", "metaRate", "metaChannels", "metaBeats"]) $(id).textContent = "—";
  $("announce").textContent = "";
  drawMarkers();
  setPlayerEnabled(false);
  showError("");
}

function problemWith(file) {
  if (!file.type.startsWith("audio/") && !/\.(mp3|wav|webm|ogg|flac|m4a)$/i.test(file.name)) {
    return "That is not an audio file. Use MP3, WAV, WebM, OGG, FLAC or M4A.";
  }
  const limit = useServer.checked ? SERVER_MAX_SIZE_MB : MAX_SIZE_MB;
  if (file.size > limit * 1024 * 1024) return `That file is larger than ${limit} MB. Use a shorter clip.`;
  return "";
}

async function decode(file) {
  const context = new AudioContext();
  try {
    return await context.decodeAudioData(await file.arrayBuffer());
  } finally {
    context.close();
  }
}

function mixToMono(buffer) {
  const mono = new Float32Array(buffer.length);
  const count = Math.min(2, buffer.numberOfChannels);
  for (let channel = 0; channel < count; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < data.length; i += 1) mono[i] += data[i] / count;
  }
  return mono;
}

function detectInBrowser(buffer) {
  return new Promise((resolve, reject) => {
    worker = new Worker(new URL("./bpm.worker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => (data.error ? reject(new Error(data.error)) : resolve(data));
    // The worker itself failing to load or run says nothing about the track.
    worker.onerror = () => reject(Object.assign(new Error("Tempo detection stopped unexpectedly."), { failed: true }));
    const samples = mixToMono(buffer);
    worker.postMessage({ samples, sampleRate: buffer.sampleRate }, [samples.buffer]);
  });
}

async function detectOnServer(file) {
  const form = new FormData();
  form.append("audio", file);
  const response = await fetch("/api/detect-bpm", { method: "POST", body: form });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.bpm) throw new Error(data.error || "The server could not analyse this file.");
  return { tempo: data.bpm, beats: [] };
}

async function loadFile(file) {
  const problem = problemWith(file);
  if (problem) {
    showError(problem); // the current track, if any, stays loaded
    return;
  }
  const mine = ++requestId;
  if (document.activeElement === $("pick")) $("eject").focus(); // "pick" is about to hide
  showError("");
  // A loaded track stays on screen, and usable, until the new file has proved readable.
  if (track) {
    $("reading").hidden = false;
    $("announce").textContent = "Reading the file";
  } else {
    setChooseLabel("Reading…");
    setPanel("busy", "Reading the file");
  }

  pending += 1;
  let buffer = null;
  try {
    buffer = await decode(file);
  } catch {
    failedId = Math.max(failedId, mine);
  }
  pending -= 1;
  if (!pending) $("reading").hidden = true;

  if (!buffer) {
    if (mine !== requestId) return;
    showError("This browser could not read that file. Try an MP3 or WAV.");
    // An earlier file may still be on its way; leave the reading state up for it.
    if (!track && !pending) {
      setChooseLabel("Choose file");
      setPanel("empty", EMPTY_MESSAGE);
    }
    return;
  }
  if (mine < appliedId) return; // a file chosen later is already on screen
  appliedId = mine;

  const current = ++loadId;
  const laterError = failedId > mine ? $("error").textContent : "";
  reset();
  showError(laterError);
  setLabel(file.name);
  $("trackName").textContent = `Loaded track: ${file.name}`;
  setChooseLabel("Replace file");
  objectUrl = URL.createObjectURL(file);
  audio.src = objectUrl;
  track = { duration: buffer.duration, bpm: 0, beats: [] };
  drawWaveform(buffer);
  setPlayerEnabled(true);
  setText($("metaLength"), formatTime(buffer.duration));
  setText($("metaRate"), `${(buffer.sampleRate / 1000).toLocaleString()} kHz`);
  $("metaChannels").textContent = { 1: "Mono", 2: "Stereo" }[buffer.numberOfChannels] ?? buffer.numberOfChannels;
  setPanel("busy", "Finding the beat");
  const started = performance.now();

  try {
    const result = useServer.checked ? await detectOnServer(file) : await detectInBrowser(buffer);
    if (current !== loadId) return;
    await pause(MIN_WORKING_MS - (performance.now() - started));
    if (current !== loadId) return;
    setPanel("done", "Done");
    await pause(reducedMotion.matches ? 0 : DONE_MS);
    if (current !== loadId) return;
    track.bpm = result.tempo;
    track.beats = result.beats;
    setText($("metaBeats"), result.beats.length || "—");
    setPanel("result");
    showTempo();
  } catch (error) {
    if (current !== loadId) return;
    let message = "No steady beat found. Try a section with drums, at least 10 seconds long.";
    if (error.failed) message = "The analysis could not run. Reload the page and try again.";
    if (useServer.checked) message = error.message;
    setPanel("none", message);
    $("announce").textContent = message;
    console.info(error.message);
  }
}

/* ---------- Controls ---------- */

// The cassette is a pointer shortcut only; keyboard users have the "Choose file" button.
/* A new track would cut off the one playing, so ask first. */
let warning = null;
const loadWarning = () => {
  warning ??= import("./replace-warning.js").catch((error) => {
    warning = null;
    throw error;
  });
  return warning;
};
function unlessPlaying(proceed) {
  if (audio.paused) {
    proceed();
    return;
  }
  loadWarning().then(
    ({ askToReplace }) => askToReplace(proceed),
    // The warning could not be downloaded; the browser's own question will do.
    () => window.confirm("A song is playing. Replace it with another track?") && proceed(),
  );
}
const chooseFile = () => unlessPlaying(() => fileInput.click());
$("eject").addEventListener("click", chooseFile);
$("pick").addEventListener("click", () => {
  if ($("pick").getAttribute("aria-disabled") !== "true") chooseFile();
});
$("dismiss").addEventListener("click", () => {
  showError("");
  $("eject").focus();
});
cassette.title = "Choose an audio file, or drop one here";
cassette.addEventListener("click", chooseFile);
fileInput.addEventListener("change", () => {
  const file = fileInput.files?.[0];
  fileInput.value = "";
  if (file) loadFile(file);
});

// A file dropped anywhere loads; without this, a near miss would open it in the tab.
let dragDepth = 0;
const hasFile = (event) => event.dataTransfer?.types.includes("Files");
const setDragging = (on) => cassette.classList.toggle("dragover", on);
window.addEventListener("dragenter", (event) => {
  if (!hasFile(event)) return;
  dragDepth += 1;
  setDragging(true);
});
window.addEventListener("dragleave", (event) => {
  if (!hasFile(event)) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) setDragging(false);
});
window.addEventListener("dragover", (event) => {
  if (hasFile(event)) event.preventDefault();
});
window.addEventListener("drop", (event) => {
  if (!hasFile(event)) return;
  event.preventDefault();
  dragDepth = 0;
  setDragging(false);
  const file = event.dataTransfer.files[0];
  if (!file) return;
  // A file that cannot load leaves the song alone, so there is nothing to ask about.
  if (problemWith(file)) loadFile(file);
  else unlessPlaying(() => loadFile(file));
});

playButton.addEventListener("click", () => {
  if (audio.paused) audio.play().catch(() => showError("This browser cannot play that file."));
  else audio.pause();
});

function seekTo(time) {
  audio.currentTime = Math.min(duration(), Math.max(0, time));
  resyncClick();
  render();
}
backButton.addEventListener("click", () => seekTo(audio.currentTime - SKIP_SECONDS));
forwardButton.addEventListener("click", () => seekTo(audio.currentTime + SKIP_SECONDS));
seek.addEventListener("input", () => seekTo(Number(seek.value)));
seek.addEventListener("keydown", (event) => {
  const step = { ArrowLeft: -SEEK_STEP, ArrowDown: -SEEK_STEP, ArrowRight: SEEK_STEP, ArrowUp: SEEK_STEP }[event.key];
  if (!step) return;
  event.preventDefault();
  seekTo(audio.currentTime + step);
});

function toggleMute() {
  if (audio.volume === 0) {
    audio.volume = lastVolume;
    volume.value = Math.round(lastVolume * 100);
    audio.muted = false;
  } else {
    audio.muted = !audio.muted;
  }
}
muteButton.addEventListener("click", toggleMute);

function setVolumeOpen(open) {
  volumeBox.classList.toggle("open", open);
  volumeToggle.setAttribute("aria-expanded", String(open));
}
volumeToggle.addEventListener("click", () => {
  if (touch.matches) toggleMute();
  else setVolumeOpen(!volumeBox.classList.contains("open"));
});
// Closes on a press elsewhere, on Escape, and when focus moves on.
document.addEventListener("pointerdown", (event) => {
  if (!volumeBox.contains(event.target)) setVolumeOpen(false);
});
volumeBox.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !volumeBox.classList.contains("open")) return;
  setVolumeOpen(false);
  volumeToggle.focus();
});
volumeBox.addEventListener("focusout", (event) => {
  if (event.relatedTarget && !volumeBox.contains(event.relatedTarget)) setVolumeOpen(false);
});

/** On touch there is no popup, so the speaker button says what it does there. */
function describeVolumeToggle() {
  const silent = audio.muted || audio.volume === 0;
  setVolumeOpen(false);
  if (touch.matches) {
    volumeToggle.removeAttribute("aria-expanded");
    volumeToggle.setAttribute("aria-label", "Mute");
    volumeToggle.setAttribute("aria-pressed", String(silent));
  } else {
    volumeToggle.removeAttribute("aria-pressed");
    volumeToggle.setAttribute("aria-label", silent ? "Volume, muted" : "Volume");
  }
  volumeToggle.classList.toggle("silent", silent);
}
touch.addEventListener("change", describeVolumeToggle);
describeVolumeToggle();
volume.addEventListener("input", () => {
  audio.volume = volume.value / 100;
  audio.muted = false;
});
// Remember the level from before an adjustment began, not the values it passes on the way down.
const rememberVolume = () => {
  if (volume.value > 0) lastVolume = volume.value / 100;
};
volume.addEventListener("focus", rememberVolume);
volume.addEventListener("pointerdown", rememberVolume);
audio.addEventListener("volumechange", () => {
  const silent = audio.muted || audio.volume === 0;
  muteButton.setAttribute("aria-pressed", String(silent));
  volumeToggle.classList.toggle("silent", silent);
  if (touch.matches) volumeToggle.setAttribute("aria-pressed", String(silent));
  else volumeToggle.setAttribute("aria-label", silent ? "Volume, muted" : "Volume");
  volume.style.setProperty("--level", `${volume.value}%`);
});

function setPlaying(playing) {
  playButton.setAttribute("aria-label", playing ? "Pause" : "Play");
  playButton.classList.toggle("playing", playing);
  updateClick();
  if (playing && !frame) loop();
  else render();
}
audio.addEventListener("play", () => {
  setPlaying(true);
  loadWarning().catch(() => {}); // fetched ahead, so the warning appears at once
});
audio.addEventListener("pause", () => setPlaying(false));
audio.addEventListener("loadedmetadata", () => {
  drawMarkers();
  render();
});
audio.addEventListener("timeupdate", render);

halfButton.addEventListener("click", () => {
  if (factor <= 0.25) return;
  factor /= 2;
  showTempo();
});
doubleButton.addEventListener("click", () => {
  if (factor >= 4) return;
  factor *= 2;
  showTempo();
});
clickToggle.addEventListener("change", updateClick);
reducedMotion.addEventListener("change", render);
new ResizeObserver(() => track && drawMarkers()).observe($("markers"));

document.fonts.ready.then(() => setLabel(labelText));
setLabel(EMPTY_LABEL);
setPanel("empty", EMPTY_MESSAGE);
render();
