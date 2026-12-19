import type { SourcePart } from "./native-types";
import { parts } from "./geometry";
type Triple = readonly [number, number, number];
/** Full occurrence hierarchy: body region > source assembly > semantic triangle owner.
 * The occurrence that owns its own range is represented once, never as its own child.
 * @param scale - Positive stature ratio relative to the native metre-based reference.
 * @returns Pickable leaf owners and group datums in the model's rest frame. */
export function semanticGraph(scale: number) {
  const result = new Map<
    string,
    {
      id: string;
      type: string;
      parent: string | null;
      at: Triple;
      substance?: string;
      attachment?: string;
    }
  >();
  result.set("trooper", {
    id: "trooper",
    type: "Character",
    parent: null,
    at: [0, 0.91 * scale, 0],
  });
  const group = (id: string) => {
    if (!result.has(id))
      result.set(id, { id, type: "BodyRegion", parent: "trooper", at: [0, 0, 0] });
  };
  const centre = (p: SourcePart, start: number, end: number): Triple => {
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    for (let i = start; i < end; i++) {
      const j = p.i[i]! * 3;
      for (let ax = 0; ax < 3; ax++) {
        const v = p.p[j + ax]!;
        lo[ax] = Math.min(lo[ax]!, v);
        hi[ax] = Math.max(hi[ax]!, v);
      }
    }
    return [0, 1, 2].map((n) => (lo[n]! + hi[n]!) * 0.5 * scale) as unknown as Triple;
  };
  for (const p of parts) {
    group(p.parent);
    result.set(p.id, {
      id: p.id,
      type: p.kind,
      parent: p.parent,
      at: centre(p, 0, p.i.length),
      substance: p.finish,
      attachment: p.rigid,
    });
    for (const [id, type, first, count] of p.ranges)
      result.set(id, {
        id,
        type,
        parent: id === p.id ? p.parent : p.id,
        at: centre(p, first, first + count),
        substance: p.finish,
        attachment: p.rigid,
      });
  }
  // Group pivots use the mean of their actual children, not an arbitrary scene origin.
  for (const node of result.values())
    if (node.type === "BodyRegion") {
      const child = [...result.values()].filter((c) => c.parent === node.id),
        n = child.length || 1;
      node.at = [0, 1, 2].map(
        (k) => child.reduce((sum, c) => sum + c.at[k]!, 0) / n,
      ) as unknown as Triple;
    }
  return [...result.values()];
}
