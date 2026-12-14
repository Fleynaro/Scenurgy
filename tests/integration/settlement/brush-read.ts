import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Ray } from "@babylonjs/core/Culling/ray";
import { siteRangeBehavior, type Cell, type SiteGeometry } from "@scenurgy/settlement-pack";
import type { SiteContactSource } from "../../../apps/client/rendering/site/physical-surfaces";
import { fingerprint } from "./wet-rim";
import type { projection } from "./slope-evidence";

type Plot = { mesh: SiteGeometry; offset: Cell };
type Shoot = { current: Vector3[]; prior: Vector3[] };
type Shrub = { key: string; shoots: Map<string, Shoot>; changed: boolean };

/** @param a - Submitted closed cane, stock, or open blade surface.
 * @param b - Incident parent patch.
 * @returns Whether a real edge intersects an actual triangle of the other patch.
 * A name match or coincident axis-aligned boxes are not a mechanical joint. */
function crosses(a: Vector3[], b: Vector3[]) {
  for (let i = 0; i < a.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const start = a[i + k],
        end = a[i + ((k + 1) % 3)];
      if (!start || !end) throw Error("Incomplete shrub edge");
      const d = end.subtract(start),
        length = d.length();
      const ray = new Ray(start, d.normalize(), length, 1e-7);
      for (let j = 0; j < b.length; j += 3) {
        const u = b[j],
          v = b[j + 1],
          w = b[j + 2];
        if (!u || !v || !w) throw Error("Incomplete shrub face");
        const hit = ray.intersectsTriangle(u, v, w);
        if (hit && hit.distance <= length + 1e-7 && hit.distance >= -1e-7) return true;
      }
    }
  return false;
}

/** @param before - Independent archived packet. @param mesh - Current packet.
 * @param allow - Independent membership of an uncut dry station.
 * @param support - Near contact source only: the far packet must never
 * authorize ground. @returns Full addressed specimens in owner metres.
 * Restore only changed shrub vertices into scratch buffers for a byte
 * comparison of everything else, including ownership and topology. */
function read(
  before: SiteGeometry,
  mesh: SiteGeometry,
  allow: (id: string) => boolean,
  support?: SiteContactSource,
) {
  const shrubs = new Map<string, Shrub>();
  let cursor = 0;
  const batches = mesh.batches.map((batch, bi) => {
    const old = before.batches[bi];
    if (!old) throw Error("Changed woodland batching");
    const positions = batch.positions.slice(),
      normals = batch.normals.slice(),
      colors = batch.colors.slice();
    for (const p of batch.parts) {
      const behavior = siteRangeBehavior(batch, p);
      const start = 3 * p.firstFace,
        end = start + 3 * p.faceCount,
        contact = cursor;
      if (behavior.solid) cursor += end - start;
      if (!p.part.includes(":shrub:") || !allow(p.part)) continue;
      const key = p.part.slice(0, p.part.lastIndexOf(":"));
      let shrub = shrubs.get(key);
      if (!shrub) {
        shrub = { key, shoots: new Map(), changed: false };
        shrubs.set(key, shrub);
      }
      if (!behavior.opaque || behavior.solid === p.part.includes("-leaf-"))
        throw Error("Wrong shrub ownership");
      let part = shrub.shoots.get(p.part);
      if (!part) {
        part = { current: [], prior: [] };
        shrub.shoots.set(p.part, part);
      }
      for (let i = start; i < end; i++) {
        const index = Number(batch.indices[i]),
          v = 3 * index,
          c = 4 * index;
        const a = Vector3.FromArray(old.positions, v),
          b = Vector3.FromArray(batch.positions, v);
        if (!a.equals(b)) shrub.changed = true;
        if (
          behavior.solid &&
          support &&
          !b.equals(
            Vector3.FromArray(support.positions, 3 * Number(support.indices[contact + i - start])),
          )
        )
          throw Error("Unbound native branch");
        part.current.push(b);
        part.prior.push(a);
        positions.set(old.positions.subarray(v, v + 3), v);
        normals.set(old.normals.subarray(v, v + 3), v);
        colors.set(old.colors.subarray(c, c + 4), c);
      }
    }
    return { ...batch, positions, normals, colors };
  });
  if (support && cursor !== support.indices.length) throw Error("Extraneous native contacts");
  if (fingerprint({ ...mesh, batches }) !== fingerprint(before))
    throw Error("Non-shrub packet changed");
  return shrubs;
}

/** @param pts - Actual closed stock faces. @returns Its centre from
 * opposite poles, independent of the number of radial samples. */
function collar(pts: Vector3[]) {
  const sorted = [...pts].sort((a, b) => a.y - b.y);
  const low = sorted[0],
    high = sorted.at(-1);
  if (!low || !high) throw Error("No exposed stock");
  return low.add(high).scale(0.5);
}

/** @param prior - Cold 1.17. @param page - Same owner and tier, 1.18.
 * @param ground - Received terrain triangles including adjacent pages.
 * @param eligible - Independent wet/pad/split policy at this station.
 * @param support - Exact native receiver output, if authorized.
 * @returns Contact and geometric response measured in metres. */
export function brushRead(
  prior: SiteGeometry,
  page: Plot,
  ground: ReturnType<typeof projection>,
  eligible: (key: string) => boolean,
  support?: SiteContactSource,
) {
  const {
    mesh,
    offset: [dx, dz],
  } = page;
  const records = [];
  function gap(p: Vector3) {
    const hit = ground(p.x + dx, p.z + dz);
    if (!hit || hit.part !== "ground") throw Error("Missing dry soil");
    return p.y - hit.y;
  }
  for (const { key, shoots, changed } of read(prior, mesh, eligible, support).values()) {
    const stock = shoots.get(key + ":stock");
    if (!stock) throw Error("No stock");
    const root = collar(stock.current);
    if (Vector3.Distance(root, collar(stock.prior)) > 0.00001) throw Error("Moved woody root");

    if (Math.abs(gap(root)) > 0.00002)
      throw Error("Unseated collar: " + key + " " + String(gap(root)));
    let top = 0,
      priorTop = 0,
      radius = 0,
      priorRadius = 0;
    for (const { current, prior: old } of shoots.values()) {
      for (const v of current) {
        top = Math.max(top, v.y - root.y);
        radius = Math.max(radius, Math.hypot(v.x - root.x, v.z - root.z));
      }
      for (const v of old) {
        priorTop = Math.max(priorTop, v.y - root.y);
        priorRadius = Math.max(priorRadius, Math.hypot(v.x - root.x, v.z - root.z));
      }
    }
    if (
      Math.abs(top - priorTop) > 0.00002 ||
      radius > priorRadius + 0.00002 ||
      radius < 0.25 * priorRadius - 0.00002
    )
      throw Error("Changed reserved height or exceeded spread bounds: " + key);
    let low = Infinity,
      oldLow = Infinity,
      hidden = "",
      links = 0,
      across = false;
    let leaves = 0;
    for (const [id, { current, prior: old }] of shoots) {
      if (id.endsWith(":stock")) continue;
      const leaf = id.includes("-leaf-");
      const parent = leaf ? id.slice(0, id.indexOf("-leaf-")) : key + ":stock";
      const cane = shoots.get(parent)?.current;
      if (!cane || (!crosses(current, cane) && !crosses(cane, current)))
        throw Error("Loose growth: " + id);
      links++;
      if (!leaf) continue;
      leaves++;
      const high = Math.max(...old.map(gap));
      if (high < -0.02) hidden = id;
      oldLow = Math.min(oldLow, ...old.map(gap));
      // Sample all actual vertices and interior face sites. The reader
      // deliberately does not reimplement the generator's gradient bound.
      for (let i = 0; i < current.length; i += 3) {
        const a = current[i],
          b = current[i + 1],
          c = current[i + 2];
        if (!a || !b || !c) throw Error("Incomplete optical leaf");
        low = Math.min(
          low,
          gap(
            a
              .add(b)
              .add(c)
              .scale(1 / 3),
          ),
        );
      }
      for (const p of current) {
        low = Math.min(low, gap(p));
        if (Math.min(p.x, p.z) < -0.5 * (mesh.coverage.size - 1) * mesh.coverage.cellSize)
          across = true;
      }
    }
    records.push({ key, root, changed, low, oldLow, hidden, links, leaves, across, mesh, shoots });
  }
  return records;
}
