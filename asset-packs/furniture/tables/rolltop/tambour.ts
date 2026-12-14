import type { Inputs, V } from "../../catalog/stock";
import { legs, apron } from "../../catalog/joints";
import { row, side, sides, type JointOperation, type Workshop } from "../../catalog/workshop";
import type { controls } from "./controls";

/** Closed-form centreline of the two returns, parameterized by travel
 * distance (not chord count). From back to front: up the rear pocket,
 * 90° bend, flat top, 90° bend, down to the writing plane.
 * @param h - Guide crown in metres.
 * @param lower - Height of the closing edge above the floor.
 * @param rear - Centreline depth of the hidden vertical return.
 * @param front - Centreline depth of the front curtain.
 * @param backR - Hidden bend radius.
 * @param frontR - Visible bend radius.
 */
function guide(
  h: number,
  lower: number,
  rear: number,
  front: number,
  backR: number,
  frontR: number,
) {
  const crown = Math.PI * 0.5 * backR;
  const lip = crown + front - rear - backR - frontR;
  const drop = lip + Math.PI * 0.5 * frontR;
  const end = drop + h - lower - frontR;
  const stroke = end - lip;

  function point(offset: number) {
    if (offset < 0) return { y: h - backR + offset, z: rear, pitch: -Math.PI / 2 };
    if (offset < crown) {
      const a = offset / backR;
      return {
        y: h - backR + backR * Math.sin(a),
        z: rear + backR - backR * Math.cos(a),
        pitch: a - Math.PI / 2,
      };
    }
    if (offset < lip) return { y: h, z: rear + backR + (offset - crown), pitch: 0 };
    if (offset < drop) {
      const a = (offset - lip) / frontR;
      return {
        y: h - frontR + frontR * Math.cos(a),
        z: front - frontR + frontR * Math.sin(a),
        pitch: a,
      };
    }
    return { y: h - frontR - (offset - drop), z: front, pitch: Math.PI / 2 };
  }

  // Clip each slat's own travel against the tangent points. Pivot and
  // velocity are continuous at a change of segment. All other slats use
  // different phases of the same shared closure, not separate controls.
  function motion(open: number): JointOperation[] {
    const phases = [
      0,
      ...[0, crown, lip, drop].map((s) => (s - open) / stroke).filter((t) => t > 0 && t < 1),
      1,
    ];
    const operations: JointOperation[] = [];
    let start = 0;
    for (const stop of phases.slice(1)) {
      const mid = open + (start + stop) * 0.5 * stroke;
      const distance = (stop - start) * stroke;
      const phase = [start, stop] as const;
      if (mid < 0) operations.push({ kind: "translate", phase, delta: [0, distance, 0] });
      else if (mid < crown)
        operations.push({
          kind: "hinge",
          phase,
          pivot: [0, h - backR, rear + backR],
          axis: [1, 0, 0],
          radians: distance / backR,
        });
      else if (mid < lip) operations.push({ kind: "translate", phase, delta: [0, 0, distance] });
      else if (mid < drop)
        operations.push({
          kind: "hinge",
          phase,
          pivot: [0, h - frontR, front - frontR],
          axis: [1, 0, 0],
          radians: distance / frontR,
        });
      else operations.push({ kind: "translate", phase, delta: [0, -distance, 0] });
      start = stop;
    }
    return operations;
  }
  // Fixed rails need only a few chords per turn. The path for moving
  // stock is the actual circle, independent of the rail tessellation.
  const stations = [Math.min(0, crown - stroke), 0];
  if (stations[0] === 0) stations.shift();
  for (let i = 1; i <= 7; i++) stations.push((crown * i) / 7);
  for (let i = 0; i <= 9; i++) stations.push(lip + ((drop - lip) * i) / 9);
  stations.push(end);
  return { stations, point, motion, stroke, crown, length: end - crown };
}

/** The shutter stays fully resident, including its hidden return behind
 * the pigeonholes. Only its bind pose and the writing shelf's bind depth
 * vary with the original construction dials.
 * @param b - Interactively installed workshop, +Y up and +Z forward.
 * @param p - Admitted cabinet dimensions, stock and starting positions.
 */
export function movableSecretary(b: Workshop, p: Inputs<typeof controls>) {
  const { width: w, height: h, depth: d } = p;
  const t = Math.min(w, h, d) * 0.046,
    y = h * p.deck;
  const lower = y + 1.25 * t;
  const rear = -0.4 * d,
    front = 0.37 * d,
    backR = 0.17 * d;
  // Even the shortest, deepest cabinet needs both a straight crown
  // between bends and a closing edge above the extended writing board.
  const minR = 0.14 * d;
  const maxR = Math.min(0.51 * d, 0.86 * (h - lower));
  const frontR = minR + ((maxR - minR) * (p.radius - 0.28)) / (0.9 - 0.28);
  const rail = guide(h, lower, rear, front, backR, frontR);

  // Reserve a real slot through the desktop. Full-height hidden guides
  // pass behind the rear pair of legs, not through a sealed solid desk.
  legs(b, p, [w * 0.87, y - t, d * 0.5], t);
  apron(b, w * 0.87, y - t, d * 0.5, t * 2.6, t);
  b.board("top.desk", "wood", [0, y - t / 2, 0.08 * d], [w, t, 0.84 * d]);
  const bottom = Math.min(y - t, h - backR + rail.crown - rail.stroke - 2 * t);
  b.board("back.panel", "wood", [0, (h + bottom) / 2, -0.5 * d + 0.5 * t], [w, h - bottom, t]);
  const cover = h - 0.12 * d;
  b.board(
    "back.pocket",
    "wood",
    [0, (cover + bottom) / 2, -0.34 * d + 0.5 * t],
    [w - 2 * t, cover - bottom, t],
  );
  const sideH = (h - y) * 0.39;
  const inside = w - 2.3 * t;
  b.board("shelf.mail", "inset", [0, y + sideH, -0.2 * d], [inside, t, 0.19 * d]);
  row(p.cells + 1, (inside - 0.55 * t) / 2, (x, i) => {
    b.board(
      "divider." + String(i),
      "wood",
      [x, y + sideH / 2, -0.2 * d],
      [t * 0.51, sideH, 0.19 * d],
    );
  });
  for (const sign of sides) {
    const edge = rail.stations.map((s): V => {
      const { y, z } = rail.point(s);
      return [sign * (w / 2 - 0.55 * t), y, z];
    });
    b.bend("track." + side(sign), "wood", edge, 0.6 * t);
    const top = h - frontR;
    b.board(
      "cheek." + side(sign),
      "wood",
      [(sign * (w - t)) / 2, (top + y) * 0.5, -0.06 * d],
      [t, top - y, 0.86 * d],
    );
  }

  // The work surface is below the closing edge, so either order of use is
  // valid. Retain the front of the fixed desk under it even when extended.
  b.moving(
    {
      id: "extend",
      path: ["writing", "shelf"],
      label: "Writing shelf",
      durationTicks: 48,
      initial: p.pullout / 0.45,
      motion: { kind: "translate", delta: [0, 0, 0.45 * d] },
    },
    () => {
      b.board(
        "shelf.writing",
        "inset",
        [0, y + t * 0.25, d * (0.18 + p.pullout)],
        [w * 0.88, t * 0.49, d * 0.55],
      );
    },
  );

  const initial = (p.closure - 0.18) / (1 - 0.18);
  const pitch = rail.length / p.bars;
  const thickness = 0.42 * t;
  // Inner edges describe a smaller radius, so reserve the largest pitch
  // reduction demanded by either bend instead of overlapping adjacent slats.
  const length = pitch * (0.993 - thickness / (2 * Math.min(frontR, backR)));
  const strokes = new Map<string, readonly JointOperation[]>();
  b.moving(
    {
      id: "close",
      path: ["tambour"],
      label: "Tambour shutter",
      durationTicks: 100,
      initial,
      motion: strokes,
    },
    () => {
      for (let i = 0; i < p.bars; i++) {
        const id = "shutter." + String(i);
        const open = rail.crown + (i + 0.5) * pitch - rail.stroke;
        const { y, z, pitch: angle } = rail.point(open + initial * rail.stroke);
        const chain = rail.motion(open);
        strokes.set(id, chain);
        b.board(id, "inset", [0, y, z], [inside, thickness, length], [angle, 0, 0]);
        if (i === p.bars - 1) {
          // The pull is a separate semantic and physical part mounted on
          // the last slat. Sharing that chain keeps its offset through bends.
          const grip = 0.7 * t;
          strokes.set("handle.pull", chain);
          b.board(
            "handle.pull",
            "metal",
            [0, y + grip * Math.cos(angle), z + grip * Math.sin(angle)],
            [w * 0.25, t, Math.min(0.74 * length, t * 1.4)],
            [angle, 0, 0],
          );
        }
      }
    },
  );
  b.mount("work", [0, y + t * 0.5, d * (0.34 + p.pullout)]);
}
