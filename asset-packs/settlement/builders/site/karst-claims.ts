import type { SiteGeometry, SitePoint } from "./stream";
import { column, type Triangle } from "./cavern-check";

/** @param geometry - Complete, isolated survey stream. @param faces -
 * Measured triangles in exactly the same material and index order.
 * @returns References, not copies, grouped by the actual optical slots.
 * A complete set of part names cannot prove correct attribution if someone
 * swaps a leaf, points at no faces or changes its stone to transparent glass. */
export function passageClaims(geometry: SiteGeometry, faces: readonly Triangle[]) {
  const groups = new Map<string, Triangle[]>();
  let first = 0;
  for (const batch of geometry.batches) {
    let next = 0;
    for (const slot of batch.parts) {
      const { part, firstFace, faceCount } = slot;
      if (
        next !== firstFace ||
        !Number.isSafeInteger(faceCount) ||
        faceCount < 1 ||
        firstFace + faceCount > batch.indices.length / 3
      )
        return;
      const earth =
        part === "approach" || part === "floor" || part === "mantle" || part.endsWith(":floor");
      if (batch.material !== (earth ? "earth" : "stone")) return;
      let group = groups.get(part);
      if (!group) groups.set(part, (group = []));
      for (let j = 0; j < faceCount; j++) {
        const tri = faces[first + next++];
        if (!tri) return;
        group.push(tri);
      }
    }
    if (3 * next !== batch.indices.length) return;
    first += next;
  }
  if (first !== faces.length) return;
  return groups;
}

/** @param groups - Actual emitted surface claims. @param path - Terminal ID inferred
 * from the visible tree. @param point - Independently measured standing position.
 * @param step - Axial pitch of one logical reach.
 * @returns Whether the same owner and path really provide floor, roof and inward
 * facing back wall. A closed passage with two exchanged labels is unsafe for vision. */
export function terminalClaim(
  groups: ReadonlyMap<string, readonly Triangle[]>,
  path: string,
  point: SitePoint,
  step: number,
) {
  const name = "passage:" + path + ":";
  const [x, y, z] = point,
    eye = y + 0.85;
  const below = column(groups.get(name + "floor") ?? [], x, z, eye);
  const above = column(groups.get(name + "vault") ?? [], x, z, eye);
  if (Math.abs(y - below.floor) > 0.00002 || !Number.isFinite(above.ceiling)) return false;
  // Project the blind end along -Z. Compare only positive-Z oriented
  // triangles: these are real inner faces, not the outside of a closed rock.
  const area = (a: SitePoint, b: SitePoint) =>
    (a[0] - x) * (b[1] - eye) - (a[1] - eye) * (b[0] - x);
  for (const [a, b, c] of groups.get(name + "endwall") ?? []) {
    const i = area(b, c),
      j = area(c, a),
      k = area(a, b),
      total = i + j + k;
    if (total < 1e-9 || Math.min(i, j, k) < -1e-6 * total) continue;
    const range = z - (i * a[2] + j * b[2] + k * c[2]) / total;
    if (range >= step - 0.00002 && range <= 2 * step + 0.00002) return true;
  }
  return false;
}
