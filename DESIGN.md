---
status: established
colors:
  paper: "#fafaf7"
  surface: "#ffffff"
  ink: "#16161a"
  body: "#3f3f46"
  muted: "#66666e"
  hairline: "#d4d4cd"
  cobalt: "#2b4eff"
  rust: "#c2431f"
  reel-orange: "#f8954a"
  tape: "#c9c6cc"
  cobalt-deep: "#1d3bd6"
  rust-deep: "#9c3315"
  ink-raised: "#33333a"
typography:
  display: "Bricolage Grotesque, Inter, system-ui, sans-serif"
  body: "Inter, system-ui, sans-serif"
  handwritten: "Kalam, cursive"
rounded:
  card: "8px"
  panel: "14px"
  pill: "999px"
---

# Design: BPM Detector

## Overview

A cassette drawn in ink on clean paper is the player; a metronome and a large bold number are the result. Minimal retro with a touch of advanced tech.

**Chosen direction: Line drawing** (user's choice, with the tape pack made lighter). It follows the cassette illustration the user supplied.

Rejected:
- Quiet signal: the cassette lost the charm of the reference image.
- Mixtape print: less light and airy than the portfolio, and unlike the line art.

`design-system/bpm-detector/MASTER.md` is generated background. Where it differs from this file, this file wins.

**References:** the user's cassette illustration, and Zajno's "Retro-Futuristic Website Concept for a Cassette Player" (Dribbble shot 25961667) for thin instrument rules, pointed marks, condensed spec lettering, an accent tab and oversized type. Elements only: no copied text, art or colours.

## Layout

- **Wide screens (over 900px):** one centred group about 736px wide, with no scrolling needed at 650px of height or more. The cassette (up to 440px) and the ink tempo panel sit side by side at the same height; below them the file data, then the player docked in the flow, then the analysis note.
- **Narrow screens:** one column (cassette, tempo, data, note) with the player pinned to the bottom.
- The cassette stays the largest object. It shrinks in short windows.
- The player is one slim rounded bar modelled on the user's playlist app: transport, waveform with beat dots, volume and replace. On narrow screens the waveform takes its own row.
- A file error is a Sonner toast at the top of the screen; it stays until dismissed or another file is chosen.

**Chosen layout** (user's choice, from static mockups): side by side with the docked player bar.

Rejected: a single 500px column (put the BPM below the fold and made the cassette dominate); a floating player on wide screens (looked disconnected); a two-row player and a larger 920px page (the user wanted it sleeker and smaller).

## Rules

- Ink outlines, flat fills. No decorative gradients, grain or sparkles. Only floating things have a shadow: the player bar, the volume popup, file error toasts and the replace dialog.
- Cobalt marks action and liveness: primary button, played part of the waveform, focus ring.
- Rust marks the beat: metronome needle and beat dots.
- Reel orange is a fill only: inside the cassette drawing, the metronome weight and the loading bar. Never text.
- Handwritten type appears only on the cassette label.
- Graffiti lettering appears only as "BPM" in the title, in ink, 40px tall. It is traced artwork, not a font; its licence must be confirmed before publishing.
- Portfolio type: Bricolage Grotesque for headings and the BPM number (tabular figures), Inter elsewhere.
- Buttons are pills at least 44px tall. Fields and cards have 8px corners and an ink border.
- Copy is plain and in sentence case. No eyebrow labels above headings.
- Spec readouts (file data, units) may use condensed uppercase (Bricolage Grotesque at 75% width). Every readout shows real data: no decorative serial numbers or fake labels.
- No decorative rules or marks beyond the four viewfinder corners framing the screen (hairline grey, 1px, static, never clickable). Otherwise the cassette and metronome drawings are the only ornament.
- The cassette follows the supplied illustration: clear shell, low label across the reels, long tape curves, fine mesh, finely wound tape in pale grey. Side A. No third-party brand names.

## Behaviour

- Choosing or dropping a new track while one is playing asks first, in a blocking dialog in the middle of the screen: "Keep playing" (focused) or "Replace". It waits for an answer; Escape keeps playing. While paused, nothing is asked.

- Changing content eases in (a short fade, with a small rise in the tempo panel); the metronome glides between sizes. With reduced motion, fades only.
- Every control shares one hover feel: it eases in over 0.2s and out over 0.35s, and dips slightly when pressed. Nothing snaps. New controls follow it.
- Reels turn at a constant speed while playing, the right (take-up) reel faster. They do not scale with BPM.
- Tape winds from the left reel to the right with playback position, including when seeking.
- The beat dot the needle last reached is enlarged.
- The needle swings at the displayed tempo. ½ and 2× change number and swing.
- A click track is optional and off by default.
- Duration and playback position are separate values.
