import type { Instance, ProjectedMesh } from "@scenurgy/generation-pack";

type Box = { key: string; min: [number, number, number]; max: [number, number, number] };
type Slab = { mesh: ProjectedMesh; start: number; end: number };
type Station = { slab: Slab; boxes: readonly Box[] };
const registry = new WeakMap<Instance["meshes"], { key: string; stock: Station | undefined }>();
const provider = "streetscape.filling-station";

/** Bind wheel support and collision to semantic triangle ranges from the
 * native station assembly. A generic or partial packet remains governed by
 * the conservative existing asset proxy, rather than punching an invisible
 * opening through a part we did not recognize. */
export function fuelContact(item: Instance): Station | undefined {
  if (item.classId !== "filling-station" || item.providerId !== provider) return;
  const p = item.params;
  const count = p?.islands;
  if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > 4 ||
      typeof p?.kiosk !== "boolean" || typeof p.pylon !== "boolean" || typeof p.paired !== "boolean")
    return;
  const key = String(count) + ":" + Number(p.kiosk) + Number(p.pylon) + Number(p.paired);
  const existing = registry.get(item.meshes);
  if (existing?.key === key) return existing.stock;
  const stock = collect(item.meshes, count, p.paired, p.kiosk, p.pylon);
  registry.set(item.meshes, { key, stock });
  return stock;
}

/** The projected inventory is derived once per resident mesh set and cached
 * weakly; it never owns geometry or expands the world/worker payload.
 */
function collect(meshes: Instance["meshes"], count: number, paired: boolean, kiosk: boolean, pylon: boolean) {
  const floor = "court.floor.slab";
  const groups = new Map([["canopy.roof.soffit", "canopy"]]);
  if (kiosk) groups.set("market.block.box", "kiosk");
  if (pylon) {
    groups.set("prices.base.shoe", "price-totem");
    groups.set("prices.post.blade", "price-totem");
    groups.set("prices.shield.stripe", "price-totem");
  }
  for (let i = 0; i < count; i++) {
    const id = "island." + String(i);
    groups.set(id + ".base.kerb", id + ":kerb");
    groups.set(id + ".post.column", id + ":column");
    for (const face of paired ? [-1, 1] : [1]) {
      const pump = id + ".pump." + String(face);
      groups.set(pump + ".block.cabinet", pump);
      groups.set(pump + ".hood.upper", pump);
    }
  }
  const found = new Set<string>();
  const boxes = new Map<string, Box>();
  let slab: Slab | undefined, tags = 0, reserved = 0;
  for (const mesh of meshes) for (const s of mesh.surfaces ?? []) {
    if (++tags > 1200) return;
    const label = s.part;
    const group = groups.get(label);
    if (label !== floor && group === undefined) continue;
    const start = s.firstIndex, size = s.indexCount, end = start + size;
    if (found.has(label) || !Number.isInteger(start) || start < 0 || start % 3 ||
        !Number.isInteger(size) || size < 3 || size % 3 || end > mesh.indices.length ||
        (reserved += size) > 16_384) return;
    found.add(label);
    const box: Box = group && boxes.get(group) || {
      key: group ?? floor,
      min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity],
    };
    for (let i = start; i < end; i++) {
      const off = Number(mesh.indices[i]) * 3;
      for (const d of [0, 1, 2] as const) {
        const x = Number(mesh.positions[off + d]);
        if (!Number.isFinite(x)) return;
        box.min[d] = Math.min(box.min[d], x);
        box.max[d] = Math.max(box.max[d], x);
      }
    }
    if (box.min.some((n, d) => !(Number(box.max[d]) > n))) return;
    if (label === floor) {
      // Reject any unrelated broad surface incorrectly marked as the pad.
      // The genuine horizontal footprint reaches each physical aisle end.
      if (Math.abs(box.min[2] + 11) > 0.0001 || Math.abs(box.max[2] - 11) > 0.0001 ||
          Math.abs(box.min[1]) > 0.0001 || Math.abs(box.max[1] - 0.12) > 0.0001 ||
          box.min[0] > -6.499 || box.max[0] < 6.499) return;
      slab = { mesh, start, end };
    } else if (group) boxes.set(group, box);
  }
  if (!slab || found.size !== groups.size + 1) return;
  return { slab, boxes: [...boxes.values()] };
}
