import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { VehicleChassis } from "@scenurgy/vehicles-pack/motion";
import type { DriveDamageHit } from "./physics-damage";

type Skin = NonNullable<VehicleChassis["deformation"]>;
const unit = (t: number) => Math.min(1, Math.max(0, t));

/** @param definitions - Welded leaf memberships and their real service hinges.
 * @returns One bounded latch state per leaf. Resolved on impact only, never
 * part of the wheel tick. A closed latch costs no new draw or scene node. */
export function damageClosures(definitions: Skin["closures"]) {
  const leaves = (definitions ?? []).map((spec, i) => {
    const pin = Vector3.FromArray(spec.pivot);
    const axis = Vector3.FromArray(spec.axis).normalize();
    const lever = Vector3.FromArray(spec.latch).subtractInPlace(pin);
    axis.scaleAndAddToRef(-Vector3.Dot(axis, lever), lever);
    return {
      spec,
      pin,
      axis,
      tag: i + 1,
      travel: 0,
      lever: lever.scaleInPlace(1 / Math.max(0.01, lever.lengthSquared())),
    };
  });
  const owners = new Map<string, number>();
  for (const leaf of leaves) for (const part of leaf.spec.parts) owners.set(part, leaf.tag);
  const sample = new Vector3(),
    q = Quaternion.Identity();
  /** @param source - One rigid paint batch, possibly covering several doors.
   * @returns Exact per-corner membership only where a leaf exists. */
  function bind(source: GalleryMesh) {
    let tags: Uint16Array | undefined;
    if (source.surfaces?.length) {
      for (const range of source.surfaces) {
        const tag = owners.get(range.sourcePart ?? range.part);
        if (!tag) continue;
        tags ??= new Uint16Array(source.positions.length / 3);
        for (let k = range.firstIndex; k < range.firstIndex + range.indexCount; k++)
          tags[Number(source.indices[k])] = tag;
      }
    } else {
      const tag = owners.get(source.part);
      if (tag) tags = new Uint16Array(source.positions.length / 3).fill(tag);
    }
    return tags;
  }
  let receiver: (typeof leaves)[number] | undefined;
  /** @param tag - One-based membership, zero for fixed stock.
   * @param rest - Undamaged metre positions. @param i - Corner offset.
   * @returns Stiffen both sides of a struck hinge, including nearby rails.
   * A released lip isn't still pinned against the obstacle. Limit the
   * inward fold there so the hinge can pull it free of its jamb. */
  function compliance(tag: number, rest: Float32Array, i: number) {
    const leaf = leaves[tag - 1] ?? receiver;
    if (!leaf) return 1;
    Vector3.FromArrayToRef(rest, i, sample);
    sample.subtractInPlace(leaf.pin);
    leaf.axis.scaleAndAddToRef(-Vector3.Dot(sample, leaf.axis), sample);
    const bearing = unit((sample.length() - 0.036) / 0.19);
    if (!tag) return bearing;
    // The coarse padded card and fine shoulder have different tessellation.
    // Stiffen the narrow belt and carry the glass on the hinge, otherwise a
    // strongly folded outer sheet exposes the inner card through the paint.
    const belt = leaf.spec.belt;
    const flex = belt ? unit((belt[1] - Number(rest[i + 1])) / (belt[1] - belt[0])) : 1;
    const tip = unit((Vector3.Dot(sample, leaf.lever) - 0.57) / 0.38);
    return bearing * flex * leaf.spec.compliance * (1 - 0.81 * tip);
  }
  /** @param hit - Actual strike, not vehicle speed. @param n - Unit inward normal.
   * @returns A delta on the best-aligned receiver. A front hit does not
   * unlatch the side; a strike on a door seam does not open both doors. */
  function contact(hit: DriveDamageHit, n: Vector3) {
    let winner: (typeof leaves)[number] | undefined;
    let response = 0;
    for (const leaf of leaves) {
      const { outward, centre, half, yield: threshold } = leaf.spec;
      const direct = -(n.x * outward[0] + n.y * outward[1] + n.z * outward[2]);
      if (direct <= 0.35) continue;
      const gap = Math.hypot(
        Math.max(0, Math.abs(hit.x - centre[0]) - half[0]),
        Math.max(0, Math.abs(hit.y - centre[1]) - half[1]),
        Math.max(0, Math.abs(hit.z - centre[2]) - half[2]),
      );
      const load = direct * hit.severity * unit(1 - gap / (hit.radius * 0.42));
      const amount = unit((load - threshold) / (1 - threshold));
      if (amount > response) {
        winner = leaf;
        response = amount;
      }
    }
    receiver = winner;
    if (!winner) return;
    const step = (1 - winner.travel) * Math.pow(response, 0.8);
    if (step < 0.0001) return;
    winner.travel += step;
    const { pin, axis, spec, lever, tag } = winner;
    const angle = spec.radians * step;
    Quaternion.RotationAxisToRef(axis, angle, q);
    return {
      tag,
      apply(rest: Float32Array, tags: Uint16Array, positions: Float32Array, normals: Float32Array) {
        for (let i = 0; i < positions.length; i += 3) {
          if (tags[i / 3] !== tag) continue;
          if (spec.fold) {
            // Buckle sheet metal between the anchored hinge and released
            // latch. Sample rest space so repeated contacts and paint seams
            // cannot drift apart; rigid glazed leaves opt out of this fold.
            Vector3.FromArrayToRef(rest, i, sample);
            const u = unit(Vector3.Dot(sample.subtractInPlace(pin), lever));
            const ridge = 1 - Math.abs(2 * u - 1);
            Quaternion.RotationAxisToRef(axis, angle * (1 + spec.fold * ridge * ridge), q);
          }
          Vector3.FromArrayToRef(positions, i, sample);
          sample.subtractInPlace(pin).rotateByQuaternionToRef(q, sample);
          sample.addInPlace(pin).toArray(positions, i);
          Vector3.FromArrayToRef(normals, i, sample);
          sample.rotateByQuaternionToRef(q, sample).toArray(normals, i);
        }
      },
    };
  }
  return {
    bind,
    compliance,
    contact,
    repair() {
      for (const leaf of leaves) leaf.travel = 0;
    },
  };
}
