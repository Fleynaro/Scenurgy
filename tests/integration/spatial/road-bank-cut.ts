import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Cell } from "@scenurgy/settlement-pack";
import { roadSection } from "@scenurgy/settlement-pack/frontier";
import type { RoadStockMember } from "@scenurgy/settlement-pack/transport/road-stock";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { pitch, type Survey } from "./frontier-road-source";

/** @param deck - Original sealed member. @returns An engine-only replacement:
 * same World pose, bounds, opposite deck half and complete visual. */
export function cutDeck(deck: RoadStockMember) {
  const { collision, pose } = deck;
  const positions = collision.positions.map((value, i) => value + Number(pose.position[i % 3]));
  const vertex = (i: number) => Vector3.FromArray(positions, 3 * Number(collision.indices[i]));
  const centre = (i: number) =>
    vertex(i)
      .add(vertex(i + 1))
      .add(vertex(i + 2))
      .scale(1 / 3);
  return {
    owner: deck.owner,
    positions,
    indices: collision.indices.slice(3),
    hole: centre(0),
    kept: centre(3),
  };
}

/** @param survey - Real measured inlet. @param id - Expected certified land.
 * @param out - Signed direction of travel off the retained pavement.
 * @returns Remove only a lateral triangle; the road's centre is unchanged.
 * Use an independently observed rim, not a new interpolation of the terrain. */
export function cutRim(survey: Survey, id: string, out: Cell) {
  const { pathHalf } = roadSection(pitch);
  const [dx, dz] = out;
  const [a, y, b] = survey.mouth.exteriorRim[1];
  const alongside = (pitch / 2 - pathHalf) / 2;
  const kept = new Vector3(a + dx * alongside, y, b + dz * alongside);
  const hole = kept.add(new Vector3(dz, 0, -dx).scale(pathHalf - siteWalker.skinMetres));
  const { positions, indices } = survey.land.collision;
  const vertex = (i: number) => Vector3.FromArray(positions, 3 * Number(indices[i]));
  const edges = (p: Vector3, q: Vector3) =>
    (q.x - p.x) * (hole.z - p.z) - (q.z - p.z) * (hole.x - p.x);
  for (let i = 0; i < indices.length; i += 3) {
    const u = vertex(i),
      v = vertex(i + 1),
      w = vertex(i + 2);
    if (u.y !== y || v.y !== y || w.y !== y) continue;
    const signs = [edges(u, v), edges(v, w), edges(w, u)];
    if (signs.every((t) => t < 0) || signs.every((t) => t > 0))
      return {
        owner: id,
        positions,
        indices: indices.filter((_, j) => j < i || j >= i + 3),
        hole,
        kept,
      };
  }
  throw Error("No lateral triangle");
}
