import type { GalleryMesh } from "@scenurgy/asset-sdk";
import {
  MECHANISM_TICKS_PER_SECOND,
  type MechanismManifest,
  type MechanismOutput,
} from "@scenurgy/asset-sdk/mechanisms";
import type { VenatorLiftControls as Lift } from "./controls";

/** Fit a telescoping gate entirely inside the existing return. A very wide
 * portal on a narrow car cannot swallow a full-width leaf. Place leaves on
 * separate depth tracks instead of shrinking the visible door or allowing
 * it to project through the side of the car. All coordinates are metres.
 * @param c - The checked fabrication settings.
 * @param cabin - Car returns are narrower than the landing jambs.
 * @returns Blade tracks from meeting edge to jamb, in one half-opening. */
export function gateTracks(c: Lift, cabin: boolean) {
  const half = c.portalWidth / 2;
  const pocket = c.width / 2 - (cabin ? 0.82 : 0.16) - half;
  const count = Math.ceil(half / (pocket - 0.025));
  const width = half / count;
  const pitch = (cabin ? 0.14 : 0.1) / count;
  return Array.from({ length: count }, (_, i) => ({
    name: "track" + String(i),
    width,
    depth: pitch - 0.005,
    inset: pitch * (i + 0.5),
    closed: width * (i + 0.5),
    travel: half - width * i + 0.008,
  }));
}

/** The same stroke works in reverse and after an interrupted trip. Both
 * thresholds must close before the chassis moves and only the destination
 * may open afterwards. Nothing here is tied to a viewport or a frame rate.
 * @param c - As-built stop and shaft dimensions.
 * @param meshes - Retained physical faces; a survey cut may omit a wall.
 * @returns A portable, normalized two-stop trip in lift-local coordinates. */
export function liftTravel(c: Lift, meshes: readonly GalleryMesh[]): MechanismManifest {
  const owners = new Set<string>();
  for (const m of meshes) {
    if (m.surfaces?.length) for (const s of m.surfaces) owners.add(s.sourcePart ?? s.part);
    else owners.add(m.part);
  }
  const slide = new Map<string, MechanismOutput>();
  // 0.8 s per door cycle regardless of shaft height. 4 m/s travel is a
  // presentation rate, not a promise of physics, occupancy or navigation.
  const doorTicks = 48;
  const durationTicks = 2 * doorTicks + Math.ceil((c.rise * MECHANISM_TICKS_PER_SECOND) / 4);
  const a = doorTicks / durationTicks;
  for (const upper of [false, true]) {
    const landing = "lift." + (upper ? "upper" : "lower");
    const car = "lift.car." + (upper ? "fore" : "aft");
    for (const side of [-1, 1]) {
      for (const cabin of [false, true]) {
        const id = cabin
          ? car + (side > 0 ? ".r" : ".l") + ".gate."
          : landing + (side > 0 ? ".right" : ".left") + ".leaf.";
        for (const blade of gateTracks(c, cabin)) {
          slide.set(id + blade.name, {
            kind: "translate",
            part: id + blade.name,
            delta: [side * (upper ? 1 : -1) * blade.travel, 0, 0],
            phase: upper ? [1 - a, 1] : [0, a],
          });
        }
      }
    }
  }
  const outputs: MechanismOutput[] = [];
  for (const part of owners) {
    const gate = slide.get(part.split(/\.(?:line|belt|bead|field|status)\b/u, 1)[0] ?? part);
    // The structural blade and each retained bead, field and signal have
    // different semantic IDs but one physical stroke. Preserve phase order
    // for the SDK's swept-envelope compiler too, not just the final pose.
    if (gate && gate.phase?.[0] === 0) outputs.push({ ...gate, part });
    if (part.startsWith("lift.car."))
      outputs.push({ part, kind: "translate", phase: [a, 1 - a], delta: [0, c.rise, 0] });
    if (gate && gate.phase?.[1] === 1) outputs.push({ ...gate, part });
  }
  return {
    schemaVersion: 1,
    controls: [
      {
        id: "floor",
        path: ["lift"],
        label: "Bridge turbolift",
        durationTicks,
        initial: c.parkedAt === "lower" ? 0 : 1,
        stops: [
          { id: "lower", label: "Lower deck", value: 0 },
          { id: "upper", label: "Bridge", value: 1 },
        ],
        outputs,
      },
    ],
  };
}

/** Update only moving triangles in a host collision buffer. This lift uses
 * translations exclusively. Read bind points instead of accumulating frame
 * differences so interrupted trips, replays and restores have no drift.
 * @param source - Intact lift or assembly with occurrence-relative float spans.
 * @param poses - Current mechanism state poses in the same model frame.
 * @param target - Reusable copy of source.contact; never the signed source.
 * @returns Posed contact buffer; the host owns any spatial-index refit. */
export function poseLiftContacts(
  source: {
    readonly contact: Float32Array;
    readonly movingContacts: readonly { part: string; start: number; end: number }[];
  },
  poses: readonly {
    readonly part: string;
    readonly translation: readonly [number, number, number];
  }[],
  target = source.contact.slice(),
) {
  if (target.buffer === source.contact.buffer || target.length !== source.contact.length)
    throw RangeError("Use a separate matching lift contact buffer");
  const offsets = new Map(poses.map(({ part, translation }) => [part, translation]));
  for (const { part, start, end } of source.movingContacts) {
    const v = offsets.get(part);
    if (!v) throw Error("Missing moving lift contact: " + part);
    for (let i = start; i < end; i += 3)
      for (const axis of [0, 1, 2] as const)
        target[i + axis] = Number(source.contact[i + axis]) + v[axis];
  }
  return target;
}
