import { canonicalHash } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { SubtractiveVolume, TerrainPortal, VolumeBuild } from "@scenurgy/nature-pack";
import type { RockSurvey } from "../reference-surveys/stepped-ground";
import type { PortalDemand } from "./request";

type VolumeRefusal = Exclude<VolumeBuild, { kind: "Built" }>;

/** @param land - Independent complete finite column/protection inventory; no excavation yet.
 * @param demand - Exact path and minimum physical envelope in metres. @returns A possible
 * cardinal opening on the *observed* transition from equal-height open approach to cover.
 * A label cannot invent a cliff or waive the independent final rock/clearance readback. */
export async function placePassage(
  land: RockSurvey,
  demand: PortalDemand,
): Promise<{ kind: "Placed"; grant: SubtractiveVolume; passage: TerrainPortal } | VolumeRefusal> {
  const cellM = land.cellMm / 1000,
    dim = land.size;
  const refusal = { kind: "Unknown", reason: "ProfileScope" } as const;
  const sx = (demand.from[0] - land.originMm[0] / 1000) / cellM,
    sz = (demand.from[1] - land.originMm[2] / 1000) / cellM;
  const ex = (demand.to[0] - land.originMm[0] / 1000) / cellM,
    ez = (demand.to[1] - land.originMm[2] / 1000) / cellM;
  if ((sx === ex) === (sz === ez)) return refusal;
  const axis = sz === ez ? "x" : "z",
    a = axis === "x" ? 0 : 2,
    b = a === 0 ? 2 : 0;
  const start = a === 0 ? sx : sz,
    finish = a === 0 ? ex : ez,
    centre = a === 0 ? sz : sx,
    dir = finish > start ? 1 : -1;
  const width = demand.widthM / cellM,
    height = demand.headroomM / cellM,
    across = centre - width / 2,
    run = Math.abs(finish - start);
  if (
    ![start, finish, width, height, across].every(Number.isSafeInteger) ||
    width <= 0 ||
    height <= 0 ||
    height >= dim[1] ||
    Math.min(start, finish) < 0 ||
    Math.max(start, finish) > dim[a] ||
    across < 1 ||
    across + width >= dim[b] ||
    run < 2
  )
    return refusal;
  const index = (step: number) => (dir === 1 ? start + step : start - 1 - step);
  const column = (i: number, t: number) =>
    land.columns[a === 0 ? index(i) + dim[0] * t : t + dim[0] * index(i)];
  const floor = column(0, across);
  if (floor == null || floor < 1) return { kind: "Unknown", reason: "UnknownColumns" };
  let transition = 0;
  for (; transition < run; transition++) {
    const heights = Array.from({ length: width }, (_, j) => column(transition, across + j));
    if (heights.some((h) => h == null)) return { kind: "Unknown", reason: "UnknownColumns" };
    if (heights.some((h) => h !== floor)) break;
  }
  if (transition === 0 || transition === run || floor + height >= dim[1]) return refusal;
  const gate = start + dir * transition;
  const point = (s: number, y: number, t: number): Vec3 => (a === 0 ? [s, y, t] : [t, y, s]);
  // Only the demanded clear rectangle *inside* the observed transition is authorized for removal.
  // Do not grow the cut until a test happens to pass; cover and protections can make it ineligible.
  const cut = {
    min: point(Math.min(gate, finish), floor, across),
    max: point(Math.max(gate, finish), floor + height, across + width),
  };
  const passage: TerrainPortal = {
    axis,
    direction: dir,
    gate,
    outsideCells: transition,
    insideCells: run - transition,
    widthCells: width,
    headroomCells: height,
    floor,
    acrossMin: across,
  };
  return {
    kind: "Placed",
    grant: {
      ...land,
      sourcePin: await canonicalHash(["rock.cut.v1", land.sourcePin, cut]),
      voids: [cut],
    },
    passage,
  };
}
