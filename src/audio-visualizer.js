const DEFAULT_BAR_COLOR = "#a78bfa";
const DEFAULT_GLOW_BLUR = 14;
const DEFAULT_GLOW_COLOR = "#b8a5f0";
const CANVAS_SIZE = 180;
const FREQUENCY_DATA_LENGTH = 256;

/**
 * Create an audio visualizer component and mount it into the given container.
 * @param {HTMLElement} container - DOM element to mount the visualizer into
 * @param {{ barColor?: string, glowBlur?: number, glowColor?: string, durationEl?: HTMLElement }} [props] - Optional: barColor, glowBlur, glowColor (shadow), durationEl
 * @returns {{ setFile: (file: File) => void, setDuration: (seconds: number) => void }}
 */
export function createAudioVisualizer(container, props = {}) {
  const barColor = props.barColor ?? DEFAULT_BAR_COLOR;
  const glowBlur = props.glowBlur ?? DEFAULT_GLOW_BLUR;
  const glowColor = props.glowColor ?? DEFAULT_GLOW_COLOR;
  const durationEl = props.durationEl ?? null;

  let currentObjectUrl = null;
  let durationSeconds = null;
  let audioContext = null;
  let analyser = null;
  let sourceNode = null;
  let visualizerAnimationId = null;
  const frequencyData = new Uint8Array(FREQUENCY_DATA_LENGTH);

  const root = document.createElement("div");
  root.className = "player-container";
  root.hidden = true;

  const wrap = document.createElement("div");
  wrap.className = "visualizer-wrap";

  const canvasWrap = document.createElement("div");
  canvasWrap.className = "visualizer-canvas-wrap";

  const canvas = document.createElement("canvas");
  canvas.className = "visualizer-canvas";
  canvas.width = CANVAS_SIZE;
  canvas.height = CANVAS_SIZE;

  const playPauseBtn = document.createElement("button");
  playPauseBtn.type = "button";
  playPauseBtn.className = "player-btn-center";
  playPauseBtn.setAttribute("aria-label", "Play");
  const icon = document.createElement("span");
  icon.className = "player-btn-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = "▶";
  playPauseBtn.appendChild(icon);

  const audioEl = document.createElement("audio");

  canvasWrap.append(canvas, playPauseBtn);
  wrap.append(canvasWrap);
  root.append(wrap);
  container.appendChild(root);

  function formatCountdown(remainingSeconds) {
    if (
      remainingSeconds == null ||
      !Number.isFinite(remainingSeconds) ||
      remainingSeconds < 0
    )
      return "0:00";
    const s = Math.max(0, Math.floor(remainingSeconds));
    const m = Math.floor(s / 60);
    const secs = s % 60;
    return `${m}:${secs.toString().padStart(2, "0")}`;
  }

  function updateTimer() {
    if (!durationEl) return;
    const duration =
      Number.isFinite(audioEl.duration) && audioEl.duration > 0
        ? audioEl.duration
        : durationSeconds;
    if (duration == null || !Number.isFinite(duration) || duration <= 0) {
      durationEl.textContent =
        durationSeconds != null ? formatCountdown(durationSeconds) : "—";
      return;
    }
    const remaining = duration - audioEl.currentTime;
    durationEl.textContent = formatCountdown(remaining);
  }

  function updatePlayPauseState() {
    const isPaused = audioEl.paused;
    icon.textContent = isPaused ? "▶" : "❚❚";
    playPauseBtn.setAttribute("aria-label", isPaused ? "Play" : "Pause");
  }

  function initAudioGraph() {
    if (audioContext) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audioContext = new Ctx();
    sourceNode = audioContext.createMediaElementSource(audioEl);
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.8;
    sourceNode.connect(analyser);
    analyser.connect(audioContext.destination);
  }

  function drawVisualizer() {
    if (!analyser || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const width = canvas.width;
    const height = canvas.height;
    const cx = width / 2;
    const cy = height / 2;
    analyser.getByteFrequencyData(frequencyData);
    ctx.fillStyle = "#0f0f12";
    ctx.fillRect(0, 0, width, height);
    const barCount = 64;
    const innerRadius = 32;
    const maxBarLength = Math.min(cx, cy) - innerRadius - 6;
    const step = (2 * Math.PI) / barCount;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = glowBlur;
    for (let i = 0; i < barCount; i++) {
      const value = frequencyData[Math.min(i, frequencyData.length - 1)] ?? 0;
      const len = (value / 255) * maxBarLength + 2;
      const angle = i * step - Math.PI / 2;
      const x1 = cx + innerRadius * Math.cos(angle);
      const y1 = cy + innerRadius * Math.sin(angle);
      const x2 = cx + (innerRadius + len) * Math.cos(angle);
      const y2 = cy + (innerRadius + len) * Math.sin(angle);
      ctx.strokeStyle = barColor;
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    visualizerAnimationId = requestAnimationFrame(drawVisualizer);
  }

  function startVisualizer() {
    if (visualizerAnimationId != null) return;
    drawVisualizer();
  }

  async function onPlayPauseClick() {
    initAudioGraph();
    if (audioContext.state === "suspended") await audioContext.resume();
    if (audioEl.paused) {
      await audioEl.play();
      startVisualizer();
    } else {
      audioEl.pause();
    }
    updatePlayPauseState();
  }

  audioEl.addEventListener("timeupdate", updateTimer);
  audioEl.addEventListener("loadedmetadata", updateTimer);
  audioEl.addEventListener("play", updatePlayPauseState);
  audioEl.addEventListener("pause", updatePlayPauseState);
  audioEl.addEventListener("ended", () => {
    updatePlayPauseState();
    updateTimer();
  });

  playPauseBtn.addEventListener("click", () => {
    onPlayPauseClick().catch((err) => {
      if (err?.name !== "AbortError") console.error(err);
    });
  });

  /**
   * Set the current audio file. Revokes any previous object URL, shows the visualizer, and resets playback state.
   * @param {File} file - Audio file to play and visualize
   */
  function setFile(file) {
    if (currentObjectUrl) URL.revokeObjectURL(currentObjectUrl);
    currentObjectUrl = URL.createObjectURL(file);
    audioEl.src = currentObjectUrl;
    root.hidden = false;
    if (durationEl) {
      durationEl.textContent =
        durationSeconds != null ? formatCountdown(durationSeconds) : "—";
    }
    updatePlayPauseState();
  }

  /**
   * Set the track duration (e.g. from BPM analysis). Used for the countdown timer so it matches the result meta.
   * @param {number} seconds - Duration in seconds
   */
  function setDuration(seconds) {
    durationSeconds =
      seconds != null && Number.isFinite(seconds) ? seconds : null;
    updateTimer();
  }

  return { setFile, setDuration };
}
