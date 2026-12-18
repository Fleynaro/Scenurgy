import { beam } from "../core/sweep";
import type { Pavement } from "./paving";
import { markRefuge } from "./refuge-crossing";
import { zebraInset } from "./dropped-crossings";

/**
 * @param row - A single directed arc; increasing station means forward.
 * @param start - First usable station (m), after any zebra and its buffer.
 * @param end - Last usable station (m), before any exit crossing.
 * @param bands - Only selected lane indices and their signed directions when
 * separating traffic around a physical guideway; otherwise every lane is forward.
 * @param measuredCentre - Actual guideway band's absolute metre offset from
 * the carrier centre when its inferred wearing width was reallocated.
 * Repeat the direction cue near both mouths and on long intervening runs.
 * Clip each head at the very same bay boundaries as the lane. A triangle
 * spanning several bays can disappear into a convex crest or float above a
 * sag. Paint has no wheel contact and uses the existing line batch at all LODs.
 */
function flowArrows(
  row: Pavement, start: number, end: number,
  bands?: readonly { readonly lane: number; readonly sign: number }[],
  measuredCentre?: number,
) {
  const { p, section, step, skin } = row;
  const actualWidth = measuredCentre === undefined ? p.laneWidth : 2 * (section.running - measuredCentre);
  const half = Math.min(1, 0.24 * actualWidth);
  const length = Math.min(5, 6 * half);
  const available = end - start;
  if (available < length + 2) return;
  const inset = Math.min(8, available / 2);
  const between = available - 2 * inset;
  const count = between < 12 ? 1 : 1 + Math.ceil(between / 42);
  for (let i = 0; i < count; i++) {
    const center = start + inset + (count === 1 ? 0 : (between * i) / (count - 1));
    const low = center - length / 2;
    const high = center + length / 2;
    // A damaged bay must never leave a free-floating or misleading half arrow.
    let broken = false;
    for (let j = Math.floor(low / step); j < Math.ceil(high / step); j++)
      if (row.damaged.has(j)) broken = true;
    if (broken) continue;
    const flows = bands ?? Array.from({ length: p.lanes }, (_, lane) => ({ lane, sign: 1 }));
    for (const { lane, sign } of flows) {
      const tail = center - sign * length / 2;
      const tip = center + sign * length / 2;
      const neck = tip - sign * 0.42 * length;
      const a0 = Math.min(tip, neck), b0 = Math.max(tip, neck);
      const x = measuredCentre === undefined
        ? -section.running + (lane + 0.5) * p.laneWidth : sign * measuredCentre;
      const tag = (sign < 0 ? "reverse." : "forward.") + String(lane) + "." + String(i);
      row.ribbon(tag, "paint", Math.min(tail, neck), Math.max(tail, neck),
        x - 0.25 * half, x + 0.25 * half, 0.012);
      for (let j = Math.floor(a0 / step); j < Math.ceil(b0 / step); j++) {
        const a = Math.max(a0, j * step);
        const b = Math.min(b0, (j + 1) * step);
        const baseHalf = (half * (tip - a)) / (tip - neck);
        const tipHalf = (half * (tip - b)) / (tip - neck);
        // The skin drops the zero-area half at the arrow tip.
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
 * @param oneWay - Direction comes from the network, never from visual width.
 * @param reserve - Non-motor inner half-width (m), or zero for ordinary roads.
 * @param curvedGuideway - Short throats share a different support curve;
 * only mark their known outside edges. */
export function markings(row: Pavement, oneWay = false, reserve = 0, curvedGuideway = false) {
  const { p, path, section, skin } = row;
  const { running, half } = section;
  const length = path.length;
  if(row.refuge){markRefuge(row,row.refuge);return;}
  const start = p.crossing & 1 ? p.crossDepth + 1 : 0,
    end = length - (p.crossing & 2 ? p.crossDepth + 1 : 0);
  const line = p.stripe;
  if (reserve) {
    if (!line) return;
    const measured = running - reserve;
    const reallocated = Math.abs(measured - p.laneWidth) > 1e-8;
    flowArrows(row, start, end, [{ lane: 0, sign: -1 }, { lane: p.lanes - 1, sign: 1 }],
      reallocated ? (running + reserve) / 2 : undefined);
    for (const side of [-1, 1]) {
      const inner = side * (reserve + line * 0.65), outer = side * (running - line * 0.65);
      if (!curvedGuideway) row.ribbon("guideway-edge." + String(side + 1), "paint", start, end,
        inner - line / 2, inner + line / 2, 0.009);
      if (p.edgeLine) row.ribbon("road-edge." + String(side + 1), "paint", start, end,
        outer - line / 2, outer + line / 2, 0.009);
    }
    // The central guideway is not a marked pedestrian link. Other streets
    // keep their crossings; an authorized crossing of this rail reserve
    // needs its own supported approach and must not be inferred from stripes.
    return;
  }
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
          const tag = id + ".median." + String(sign + 1);
          if (row.table) {
            row.ribbon(tag,"divider",start,row.table.plateauStart,left,left+line,0.009);
            row.ribbon(tag,"divider",row.table.plateauEnd,end,left,left+line,0.009);
          } else row.ribbon(tag,"divider",start,end,left,left+line,0.009);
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
  // A neighbourhood's unstriped carriageway may still have a signed crossing.
  // This paint belongs to the table programme, never to the lane-divider guard.
  if (row.table) {
    const bars=Math.max(2,Math.floor(2*running/0.8)), width=2*running/bars;
    for(let i=0;i<bars;i++) {
      const x=-running+(i+0.22)*width;
      row.ribbon("priority-table.crossing.stripe."+String(i),"paint",
        row.table.plateauStart+0.15,row.table.plateauEnd-0.15,x,x+0.56*width,0.01);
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
