import { beam } from "../core/sweep";
import type { Pavement } from "./paving";
import { zebraInset } from "./dropped-crossings";

/**
 * @param row - A single directed arc; increasing station means forward.
 * @param start - First usable station (m), after any zebra and its buffer.
 * @param end - Last usable station (m), before any exit crossing.
 * Repeat the direction cue near both mouths and on long intervening runs.
 * Clip each head at the very same bay boundaries as the lane. A triangle
 * spanning several bays can disappear into a convex crest or float above a
 * sag. Paint has no wheel contact and uses the existing line batch at all LODs.
 */
function flowArrows(row: Pavement, start: number, end: number) {
  const { p, section, step, skin } = row;
  const half = Math.min(1, 0.24 * p.laneWidth);
  const length = Math.min(5, 6 * half);
  const available = end - start;
  if (available < length + 2) return;
  const inset = Math.min(8, available / 2);
  const between = available - 2 * inset;
  const count = between < 12 ? 1 : 1 + Math.ceil(between / 42);
  for (let i = 0; i < count; i++) {
    const center = start + inset + (count === 1 ? 0 : (between * i) / (count - 1));
    const tail = center - length / 2;
    const tip = center + length / 2;
    const neck = tip - 0.42 * length;
    // A damaged bay must never leave a free-floating or misleading half arrow.
    let broken = false;
    for (let j = Math.floor(tail / step); j < Math.ceil(tip / step); j++)
      if (row.damaged.has(j)) broken = true;
    if (broken) continue;
    for (let lane = 0; lane < p.lanes; lane++) {
      const x = -section.running + (lane + 0.5) * p.laneWidth;
      const tag = "forward." + String(lane) + "." + String(i);
      row.ribbon(tag, "paint", tail, neck, x - 0.25 * half, x + 0.25 * half, 0.012);
      for (let j = Math.floor(neck / step); j < Math.ceil(tip / step); j++) {
        const a = Math.max(neck, j * step);
        const b = Math.min(tip, (j + 1) * step);
        const baseHalf = (half * (tip - a)) / (tip - neck);
        const tipHalf = (half * (tip - b)) / (tip - neck);
        // The terminal quad tapers to one triangle; the skin drops the
        // zero-area half at the tip rather than adding a fake cap.
        skin.quad(
          row.id + "." + tag,
          "paint",
          row.point(a, x - baseHalf, 0.012),
          row.point(b, x - tipHalf, 0.012),
          row.point(b, x + tipHalf, 0.012),
          row.point(a, x + baseHalf, 0.012),
        );
      }
    }
  }
}

/** @param row - Surveyed wearing course. Surface subdivision and markings
 * are independent. Tiled clay can carry modern luminous paint, while a new
 * concrete surface can be deliberately unmarked.
 * @param oneWay - Direction comes from the network, never from visual width. */
export function markings(row: Pavement, oneWay = false) {
  const { p, path, section, skin } = row;
  const { running, half } = section;
  const length = path.length;
  const start = p.crossing & 1 ? p.crossDepth + 1 : 0,
    end = length - (p.crossing & 2 ? p.crossDepth + 1 : 0);
  const line = p.stripe;
  // Lower levels remove micro-seams, not the shape or position of the deck.
  if (p.jointPitch && skin.lod < 2) {
    for (let j = 1; j * p.jointPitch < length; j++) {
      const s = j * p.jointPitch;
      row.ribbon(
        "transverse." + String(j),
        "joint",
        s - 0.011,
        s + 0.011,
        -running,
        running,
        0.002,
        true,
      );
    }
    if (!skin.lod) {
      const count = p.lanes * p.jointColumns;
      for (let i = 1; i < count; i++) {
        const x = running * ((2 * i) / count - 1);
        row.ribbon("course." + String(i), "joint", 0, length, x - 0.009, x + 0.009, 0.0025, true);
      }
    }
  }
  // An exterior paint line can be present on a single lane; it is not
  // automatically a median. Set stripe to zero to disable all paint.
  if (line) {
    if (oneWay) flowArrows(row, start, end);
    const divider = Math.round(p.opposing * p.lanes);
    const period = p.dash + p.gap;
    for (let i = 1; i < p.lanes; i++) {
      const x = -running + i * p.laneWidth;
      const id = "boundary." + String(i);
      if (i === divider) {
        for (const sign of p.doubleLine ? [-1, 1] : [0]) {
          const left = x + (sign * 0.9 - 0.5) * line;
          row.ribbon(
            id + ".median." + String(sign + 1),
            "divider",
            start,
            end,
            left,
            left + line,
            0.009,
          );
        }
      } else if (p.gap === 0)
        row.ribbon(id + ".continuous", "paint", start, end, x - line / 2, x + line / 2, 0.009);
      else
        for (let n = 0, s = -(p.phase % period); s < end; s += period, n++) {
          row.ribbon(
            id + ".dash." + String(n),
            "paint",
            Math.max(s, start),
            Math.min(s + p.dash, end),
            x - line / 2,
            x + line / 2,
            0.009,
          );
        }
    }
    if (p.edgeLine)
      for (const sign of [-1, 1]) {
        const x = sign * (running - line * 0.65);
        row.ribbon(
          sign < 0 ? "left.edge" : "right.edge",
          "paint",
          start,
          end,
          x - line / 2,
          x + line / 2,
          0.009,
        );
      }
    for (const choice of [1, 2])
      if (p.crossing & choice) {
        const s = choice === 1 ? zebraInset : length - zebraInset - p.crossDepth;
        // Keep symmetrical margins after rounding to a whole number of bars.
        const count = Math.max(2, Math.floor((2 * running) / 0.8)),
          w = (2 * running) / count;
        for (let i = 0; i < count; i++) {
          const x = -running + (i + 0.22) * w;
          row.ribbon(
            "crossing." + String(choice) + ".stripe." + String(i),
            "paint",
            s,
            s + p.crossDepth,
            x,
            x + 0.56 * w,
            0.01,
          );
        }
      }
  }
  if (!skin.lod && p.reflectorPitch) {
    for (const side of [-1, 1]) {
      const x = side * (half - Math.min(0.1, Math.max(0.06, p.shoulder / 2)));
      for (let i = 1; i * p.reflectorPitch < end - 0.12; i++) {
        const s = i * p.reflectorPitch;
        if (s < start + 0.12) continue;
        // A profiled stud rises above paint but is not a separate wheel obstacle.
        beam(
          skin,
          row.id + ".stud." + String(side + 1) + "." + String(i),
          "stud",
          row.point(s - 0.065, x, 0.018),
          row.point(s + 0.065, x, 0.018),
          0.095,
          0.035,
        );
      }
    }
  }
}
