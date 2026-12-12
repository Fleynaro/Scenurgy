import { author, canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import type { ConstraintDraft, GenerationDraft, Vec3 } from "@scenurgy/contracts";
import type { AssetBounds, LocalPose } from "@scenurgy/asset-sdk";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import { emptyFloorDraft } from "@scenurgy/interior-pack/specialists";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import { furnishing } from "../../../apps/client/player/capabilities/furnishing.player";

/** No poses, chosen sides or access slots. Only one hard directional exception. */
export const desks = [
  { station: "atlas", style: "trestle", wood: "walnut", padded: "reed", ladder: "wave" },
  { station: "folio", style: "apron", wood: "oak", padded: "mist", ladder: "fern" },
] as const;

/** @returns Independently authored goals admitted by the installed Furniture layout Director. */
export async function twoDesks() {
  const context = allocatePlayerDraft(
    parseWorldSeed(79541389),
    "5a7254a9-e567-4c42-b57c-49ee5cc5776b",
  );
  const genesis = await furnishing.genesis(context);
  const entities: GenerationDraft["entities"][number][] = [];
  const constraints: ConstraintDraft[] = [];
  for (const desk of desks) {
    const target = author.ref(desk.station);
    entities.push({ id: desk.station, type: p.station, reuse: "new" });
    constraints.push(
      author.require("finish." + desk.station, p.wood, target, desk.wood),
      author.require("stock." + desk.station, p.style, target, desk.style),
    );
    for (const [id, style] of [
      [desk.padded, "upholstered"],
      [desk.ladder, "ladder"],
    ] as const) {
      const seat = author.ref(id);
      entities.push({ id, type: p.member, reuse: "new" });
      constraints.push(
        author.require("at." + id, p.assigned, target, seat),
        author.require("stock." + id, p.style, seat, style),
        author.require("wood." + id, p.wood, seat, desk.wood),
      );
      if (id === "reed") constraints.push(author.require("turn", p.away, target, seat));
    }
  }
  const source: GenerationDraft = { ...emptyFloorDraft(genesis), entities, constraints };
  return { genesis, request: await furnishing.review(context, canonicalJson(source)) };
}

/**
 * @param chair - Actual assigned chair in the room.
 * @param table - Its actual station, not the closest desk.
 * @returns A horizontal chord 738 mm above the floor, ending 65 mm *inside*
 * the near tabletop edge. The offsets avoid a construction centreline. The
 * cut deliberately removes 0.1 mm of space 80 mm from the eye, before any
 * padding. No selected role, pose or visibility answer is read to retune it.
 */
export function deskRay(
  chair: { pose: LocalPose; bounds: AssetBounds },
  table: { bounds: AssetBounds },
) {
  const separate = ([0, 2] as const).filter(
    (i) => chair.bounds.max[i] < table.bounds.min[i] || chair.bounds.min[i] > table.bounds.max[i],
  );
  const [axis] = separate;
  if (axis === undefined || separate.length !== 1) throw Error("No unique station edge");
  const [x, y, z] = chair.pose.position;
  const from: Vec3 = [x + 0.013, y + 0.738, z + 0.017];
  const ahead = chair.bounds.max[axis] < table.bounds.min[axis];
  const at = (n: number): Vec3 => (axis === 0 ? [n, from[1], from[2]] : [from[0], from[1], n]);
  const to = at(ahead ? table.bounds.min[axis] + 0.065 : table.bounds.max[axis] - 0.065);
  const cut = from[axis] + (ahead ? 0.08 : -0.08);
  return {
    ray: { from, to },
    axis,
    low: ahead ? cut : cut - 0.0001,
    high: ahead ? cut + 0.0001 : cut,
  };
}
