import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { PageResult, ProjectedMesh } from "../contracts";
type Range = NonNullable<GalleryMesh["surfaces"]>[number];
const own = Object.hasOwn;
// Every candidate is compared, including the presence of optional values.
// A lookup collision never changes a field or shares a new typed buffer.
function exact(a: object, b: object): boolean {
  if (a === b) return true;
  const x = a as Readonly<Record<string, unknown>>,
    y = b as Readonly<Record<string, unknown>>;
  const keys = Object.keys(x);
  return (
    keys.length === Object.keys(y).length &&
    keys.every(
      (k) =>
        (x[k] === null || typeof x[k] !== "object") &&
        own(y, k) &&
        Object.is(x[k], y[k]),
    )
  );
}
function put<K, V>(map: Map<K, V[]>, key: K, v: V): V[] {
  const found = map.get(key);
  if (found) return found;
  const bucket = [v];
  map.set(key, bucket);
  return bucket;
}
/** @param input - Final native exterior page after admission.
 * @returns Equivalent output sharing only equal readonly scalar metadata.
 * Lookups are local to this page; no planner or mesh template is mutated.
 * Vertex streams, textures, placements and pick ranges are unchanged.
 */
export function shareWireStock(input: PageResult): PageResult {
  const ranges = new Map<string, Map<number, Range[]>>();
  const lists = new Map<Range, Map<number, (readonly Range[])[]>>();
  const surfaceMemo = new Map<readonly Range[], readonly Range[]>();
  const colors = new Map<string, GalleryMesh["color"]>();
  const params = new Map<string, object[]>();
  const details = new Map<string, object[]>();
  const projected = new WeakMap<ProjectedMesh, ProjectedMesh>();
  const same = (
    key: string,
    item: object,
    byKey: Map<string, object[]>,
  ): object => {
    const row = put(byKey, key, item);
    for (const old of row) if (exact(old, item)) return old;
    if (row.length < 8) row.push(item);
    return item;
  };
  const range = (r: Range): Range => {
    let group = ranges.get(r.part);
    if (!group) {
      group = new Map();
      ranges.set(r.part, group);
    }
    const row = put(group, r.firstIndex, r);
    for (const old of row) if (exact(old, r)) return old;
    if (row.length < 8) row.push(r);
    return r;
  };
  function list(orig: readonly Range[]): readonly Range[] {
    const cached = surfaceMemo.get(orig);
    if (cached) return cached;
    const first = orig[0];
    if (!first) return orig;
    let draft: Range[] | undefined;
    for (let i = 0; i < orig.length; i++) {
      const r = orig[i]!,
        v = range(r);
      if (v !== r) {
        (draft ??= orig.slice())[i] = v;
      }
    }
    const next = draft ?? orig;
    let group = lists.get(next[0]!);
    if (!group) {
      group = new Map();
      lists.set(next[0]!, group);
    }
    const row = put(group, next.length, next);
    for (const old of row) {
      if (old === next || old.every((r, i) => r === next[i])) {
        surfaceMemo.set(orig, old);
        return old;
      }
    }
    if (row.length < 8) row.push(next);
    surfaceMemo.set(orig, next);
    return next;
  }

  function draw(mesh: ProjectedMesh): ProjectedMesh {
    const cached = projected.get(mesh);
    if (cached) return cached;
    const surfaces = mesh.surfaces && list(mesh.surfaces);
    const key = mesh.color.join("/");
    const pigment = colors.get(key);
    if (!pigment) colors.set(key, mesh.color);
    const color = pigment?.every((v, i) => Object.is(v, mesh.color[i]))
      ? pigment
      : mesh.color;
    const detail =
      mesh.detail &&
      (same(
        mesh.detail.kind + "/" + mesh.detail.strength,
        mesh.detail,
        details,
      ) as typeof mesh.detail);
    const result =
      surfaces === mesh.surfaces &&
      color === mesh.color &&
      detail === mesh.detail
        ? mesh
        : {
            ...mesh,
            color,
            ...(surfaces && { surfaces }),
            ...(detail && { detail }),
          };
    projected.set(mesh, result);
    return result;
  }
  const instances = input.instances.map((i) => {
    const values =
      i.params &&
      (same(
        i.providerId + "/" + JSON.stringify(i.params),
        i.params,
        params,
      ) as typeof i.params);
    const meshes = i.meshes.map(draw);
    return values === i.params && meshes.every((m, j) => m === i.meshes[j])
      ? i
      : { ...i, meshes, ...(values && { params: values }) };
  });
  return instances.every((i, j) => i === input.instances[j])
    ? input
    : { ...input, instances };
}
