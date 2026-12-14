---
status: established
---

# Audio BPM Detector

**Audience:** people who have a track and want its tempo (DJs, producers, drummers, dancers), and visitors coming from Stewart Small's portfolio.

**Purpose:** drop in an audio file, get its BPM, check it by ear and eye: play the track, watch the metronome, see the detected beats on the waveform.

**Constraints:**
- Files are analysed in the browser. Server analysis (4 MB limit) stays working where offered, and the UI says when waveform and beats are not available from it.
- No staged progress percentages. Progress is real or indeterminate.
- Keyboard operable, visible focus, `prefers-reduced-motion` stops reels and needle but not playback.
- Vanilla JS with Vite.
