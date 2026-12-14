// The tape wound on each reel: it moves from the left reel to the right as the track plays.

const CORE = 152; // radius of an empty reel, in cassette drawing units
const FULL = 300;
const CENTRE_Y = 400;

/** Radius of a pack holding `share` (0 to 1) of the tape. Tape keeps its area, not its radius. */
export function packRadius(share) {
  return Math.sqrt(CORE ** 2 + share * (FULL ** 2 - CORE ** 2));
}

// The loose run of tape from a pack down to its guide.
const REELS = {
  L: { x: 425, sign: 1, guideX: 98, guideY: 700, tail: "C100 730 112 748 130 760" },
  R: { x: 950, sign: -1, guideX: 1282, guideY: 690, tail: "C1280 724 1266 744 1248 756" },
};

export function drawTape(played) {
  const share = Math.min(1, Math.max(0, played));
  for (const [side, reel] of Object.entries(REELS)) {
    const r = packRadius(side === "L" ? 1 - share : share);
    const set = (id, value) => document.getElementById(id + side).setAttribute("r", value.toFixed(1));
    set("clipCircle", r);
    set("pack", r);
    set("band", CORE + (r - CORE) / 2);
    set("edge", r - 7);

    const angle = ((-90 - reel.sign * 28) * Math.PI) / 180;
    const x = reel.x + r * Math.cos(angle);
    const y = CENTRE_Y + r * Math.sin(angle);
    document
      .getElementById(`tape${side}`)
      .setAttribute(
        "d",
        `M${x.toFixed(1)} ${y.toFixed(1)}C${(x - reel.sign * r * 0.55).toFixed(1)} ${(y + r * 0.28).toFixed(1)} ` +
          `${reel.guideX} ${reel.guideY - 190} ${reel.guideX} ${reel.guideY}${reel.tail}`,
      );
  }
}
