import type { SiteGeometry, SiteItem } from "@scenurgy/settlement-pack";
import { sitePedestrian, siteRangeBehavior } from "@scenurgy/settlement-pack";
import { curved, fans, reachable } from "./branches";
import { edgeId, nodeId, rooted } from "./circulation";
import { datum, storey } from "./plan";
import { point, radius, tolerance, verifyWing } from "./readback";

export const circulationOperation = "rooms:circulation";

/** @param mesh - Actual transferred triangles. @param id - Authored stair edge.
 * @param start - End of the bottom platform (-Z). @param end - Upper lip (+Z).
 * @returns Exact transverse coverage and ordered vertical progress of all
 * named treads. verifyWing separately measures continuous shoulder cuts and
 * the ceiling. An arbitrary staircase in a neighbouring branch is not proof. */
function flight(mesh: SiteGeometry, id: string, start: number, end: number) {
  const steps = Math.ceil(storey / (sitePedestrian.stepMetres - 0.001));
  const covered = new Set<string>();
  for (const batch of mesh.batches)
    for (const range of batch.parts) {
      if (!range.part.endsWith(".tread.deck")) continue;
      const match = /^link\.([^.]+)\.bay\.(\d+)\.tread\.deck$/u.exec(range.part);
      if (match?.[1] !== id || range.faceCount !== 2 || covered.has(range.part)) return false;
      covered.add(range.part);
      const i = Number(match[2]);
      if (!Number.isInteger(i) || String(i) !== match[2] || i < 0 || i >= steps) return false;
      const high = start + ((end - start) * i) / steps,
        low = start + ((end - start) * (i + 1)) / steps;
      let left = Infinity,
        right = -Infinity,
        nearest = -Infinity,
        farthest = Infinity;
      for (let k = 3 * range.firstFace; k < 3 * (range.firstFace + range.faceCount); k++) {
        const [x, y, z] = point(batch, k);
        if (Math.abs(y - datum - (storey * i) / steps) > tolerance) return false;
        left = Math.min(left, x);
        right = Math.max(right, x);
        nearest = Math.max(nearest, z);
        farthest = Math.min(farthest, z);
      }
      if (
        left > -radius ||
        right < radius ||
        Math.abs(nearest - high) > tolerance ||
        Math.abs(farthest - low) > tolerance
      )
        return false;
    }
  return covered.size === steps;
}

/** @param item - Durable named obligations, not a solved placement.
 * @param mesh - Single owner's independently indexed detail.
 * @returns The observed floor graph, rejoined by stable endpoints, covers
 * every named edge. No assignment solver, seed or plans are used here. */
export function verifyCirculation(item: SiteItem, mesh: SiteGeometry) {
  const topology = item.topology;
  if (topology?.operation !== circulationOperation) return false;
  const tree = rooted(topology.graph);
  if (!tree) return false;
  const measured = fans(mesh, /^cell\.((?!core\.)[^.]+)\.floor\.deck$/u);
  const first = measured?.get(nodeId(tree.root));
  if (
    !measured ||
    measured.size !== tree.order.length ||
    !first ||
    Math.abs(first.at[0]) > tolerance ||
    Math.abs(first.at[1] - datum) > tolerance ||
    first.at[2] >= 0
  )
    return false;
  // A face without a physical support slot cannot discharge an edge. The
  // named floor inventory also rules out an extra, unrequested shortcut.
  const spans = new Set(["stem", "entry", ...topology.graph.edges.map((e) => edgeId(e.id))]);
  for (const batch of mesh.batches)
    for (const range of batch.parts) {
      if (!range.part.endsWith(".floor.deck") && !range.part.endsWith(".tread.deck")) continue;
      const { solid, opaque } = siteRangeBehavior(batch, range);
      if (!solid || !opaque) return false;
      if (range.part.startsWith("link.")) {
        const id = /^link\.([^.]+)\.bay\.\d+\.(?:tread|floor)\.deck$/u.exec(range.part)?.[1];
        if (!id || !spans.has(id)) return false;
      }
    }
  if (!reachable("stem", [0, datum, 0], first.at, mesh, "core", nodeId(tree.root))) return false;
  let drums = 0;
  for (const id of tree.order) {
    const fan = measured.get(nodeId(id)),
      shape = fan && curved(fan);
    if (shape === undefined || (shape && tree.outgoing.get(id)?.length)) return false;
    if (shape) drums++;
  }
  const mouths = new Set<string>([nodeId(tree.root) + "/2"]);
  let top: string | undefined;
  for (const edge of topology.graph.edges) {
    const from = nodeId(edge.from),
      to = nodeId(edge.to),
      id = edgeId(edge.id);
    const a = measured.get(from),
      b = measured.get(to);
    if (!a || !b) return false;
    const x = b.at[0] - a.at[0],
      z = b.at[2] - a.at[2];
    const axis =
      Math.abs(z) < tolerance ? Math.sign(x) : Math.abs(x) < tolerance ? 2 * Math.sign(z) : 0;
    const p = from + "/" + String(axis),
      q = to + "/" + String(-axis);
    if (!axis || mouths.has(p) || mouths.has(q)) return false;
    mouths.add(p);
    mouths.add(q);
    const dy = b.at[1] - a.at[1];
    if (Math.abs(dy) <= tolerance) {
      if (!reachable(id, a.at, b.at, mesh, from, to)) return false;
    } else {
      if (
        top ||
        edge.from !== tree.root ||
        Math.abs(dy - storey) > tolerance ||
        axis !== -2 ||
        !flight(mesh, id, Math.min(...a.rim.map((v) => v[2])), Math.max(...b.rim.map((v) => v[2])))
      )
        return false;
      top = to;
    }
  }
  return (
    drums === 1 &&
    (item.floors === 2) === (top !== undefined) &&
    verifyWing(true, item, mesh, top ?? nodeId(tree.root))
  );
}
