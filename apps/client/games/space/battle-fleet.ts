import { battleFormation, type Battle, type Part } from "./battle";
import { hullMarks } from "./instruments/hull-marks";
import { roster } from "./battle-roster";
import { flightFormation, type Vec3 } from "./formation";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { fromCarrier } from "./boarding";
import { centreFixtures } from "./fixtures/ledger";
import { occurrence } from "./signals";
import type { Hull } from "./fleet";
import type { SpaceRequest } from "../space-launch";

/** @param hull - Immutable worker-built visual.
 * @returns A real indexed vertex on a major surface of the drawing. A fixed
 * sample count per source avoids expensive scans. This point anchors a
 * decorative spark on each repeated NPC turn; player interactions continue
 * to use the exact triangle picked through the viewport. */
function marking(hull: Hull): Vec3 {
  const [cx, cy, cz] = hull.center;
  const [sx, sy, sz] = hull.half;
  let best: Vec3 | undefined,
    high = -Infinity;
  for (const mesh of hull.meshes) {
    const { positions, indices } = mesh;
    if (indices.length < 3) continue;
    const step = Math.max(1, Math.ceil(indices.length / 32));
    for (let j = 0; j < indices.length; j += step) {
      const k = (indices[j] ?? 0) * 3;
      const x = (positions[k] ?? NaN) - cx,
        y = (positions[k + 1] ?? NaN) - cy,
        z = (positions[k + 2] ?? NaN) - cz;
      // The most useful anchor lies on the upper hull near midships, not
      // at an arbitrary distant mast or the empty centre of a ring.
      const value =
        (y / sy) * 0.35 -
        Math.abs(x / sx) * 0.4 -
        Math.abs(z / sz) * 0.46 +
        Math.min(indices.length / 5000, 1) * 0.6;
      if (value > high) {
        high = value;
        best = { x, y, z };
      }
    }
  }
  if (!best) throw RangeError("No fleet presentation surface.");
  return best;
}

/** @param request - Scalar launch recipe. @param hulls - Actual provider output.
 * @returns Runtime-independent acting data without retaining the build graph.
 * A provider returning a different identity must fail before an era can leak. */
export function castBattle(request: SpaceRequest, hulls: readonly Hull[]): Battle | undefined {
  const { battle, seed } = request;
  if (!battle) return;
  const cards = roster(battle, seed, request.pilot);
  if (cards.length !== hulls.length) throw RangeError("Incomplete flight roster.");
  const survey = new Map<Hull,ReturnType<typeof hullMarks>>();
  const parts: Part[] = hulls.map((hull, i) => {
    const card = cards[i];
    if (!card || hull.profile.id !== card.id)
      throw RangeError("Fleet identity does not match the era.");
    const socket = hull.groups?.[0]?.anchors[0];
    let marks=survey.get(hull);
    if(card.role==="fighter" && !marks) {marks=hullMarks(hull);survey.set(hull,marks);}
    return {
      ally: card.side === battle.side,
      capital: card.role === "capital",
      duty: card.duty,
      mark: marking(hull),
      ...(marks?.length && {hullMarks:marks}),
      ...(socket && {
        light: {
          x: socket[0] - hull.center[0],
          y: socket[1] - hull.center[1],
          z: socket[2] - hull.center[2],
        },
      }),
    };
  });
  return { parts, seed, ...(battle.observe && {observe:true}), difficulty: battle.difficulty, scale: battle.scale };
}

/** @param ships - Player first. @param seed - Same salt as the worker.
 * @param battle - Optional scripted mode. @returns Identical poses for the
 * LOD survey and first game frame, without loosening the legacy body limit. */
export function deployment(ships: readonly Hull[], seed: number, battle?: Battle, approach?: true) {
  const frames = ships.map(({ profile, center, half, hits, contactShell }, i) => ({
    id: occurrence(i),
    ...(contactShell && { contactShell }),
    profile,
    center,
    half,
    hits,
  }));
  if (!battle) {
    const normal = flightFormation(frames, seed);
    if (!approach) return normal;
    const player = normal[0], carrier = normal[1], ship = ships[1];
    const gate = ship?.boarding?.find((g) => g.open && g.outward[0] > 0);
    const orientation = carrier?.rotation;
    if (!player || !carrier || !ship || !orientation || !gate)
      throw RangeError("No open training hangar.");
    const { x, y, z, w } = orientation;
    const heading = new Quaternion(x, y, z, w).multiply(
      Quaternion.RotationAxis(Vector3.Up(), -Math.PI / 2));
    const [gx, gy, gz] = gate.threshold;
    const position = fromCarrier({ position: carrier.position, rotation: orientation }, ship.center,
      [gx + 18, gy, gz]);
    return [{ ...player, position, rotation: heading }, ...normal.slice(1)];
  }
  const bodies = battleFormation(battle, frames, (ship) => {
    const body = flightFormation([ship], seed)[0];
    if (!body) throw Error("Missing fleet occurrence.");
    return body;
  });
  return bodies.map((body, i) => {
    const source = ships[i];
    if (!source?.fixtures?.length || !battle.parts[i]?.capital) return body;
    return { ...body, fixtures: centreFixtures(source.fixtures, source.center) };
  });
}
