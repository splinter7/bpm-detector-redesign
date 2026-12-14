// Turns detected beat times into the grid that drives the needle, the click and the markers.

/** Beats for the displayed tempo: factor 2 adds in-between beats, 0.5 keeps every other one. */
export function gridFor(beats, factor) {
  let grid = beats;
  for (let f = factor; f >= 2; f /= 2) {
    grid = grid.flatMap((t, i) => (i + 1 < grid.length ? [t, (t + grid[i + 1]) / 2] : [t]));
  }
  for (let f = factor; f <= 0.5; f *= 2) grid = grid.filter((_, i) => i % 2 === 0);
  return grid;
}

/** An even grid, for when only the tempo is known (server analysis). */
export function evenGrid(bpm, duration) {
  const step = 60 / bpm;
  return Array.from({ length: Math.floor(duration / step) + 1 }, (_, i) => i * step);
}

/** Position in beats at time t, e.g. 3.5 is halfway between the fourth and fifth beat. */
export function beatPosition(grid, t) {
  if (grid.length < 2) return 0;
  let low = 0;
  let high = grid.length - 2;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (grid[mid] <= t) low = mid;
    else high = mid - 1;
  }
  // Before the first beat and after the last one, keep the nearest spacing.
  return low + (t - grid[low]) / (grid[low + 1] - grid[low]);
}

/** Index of the first beat at or after t. */
export function firstBeatFrom(grid, t) {
  let low = 0;
  let high = grid.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (grid[mid] < t) low = mid + 1;
    else high = mid;
  }
  return low;
}

/** How many beats one marker stands for, so markers stay at least `gap` pixels apart. */
export function markerStride(count, width, gap = 8) {
  if (width <= 0) return 1;
  let stride = 1;
  while ((count / stride) * gap > width) stride *= 2;
  return stride;
}
