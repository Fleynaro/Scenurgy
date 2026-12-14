import { galleryFlowStride } from "@scenurgy/asset-sdk";
import { finiteTriple } from "./geometry";
import type { FractureComponent, FractureRecipe, GalleryMesh } from "@scenurgy/asset-sdk";
const structure = new Set<string>(["root", "carrier", "trim"]);
const coreKinds = new Set<string>([
  "metal",
  "wood",
  "masonry",
  "glass",
  "polymer",
  "machinery",
  "bundles",
  "honeycomb",
]);
const enabled = (value: unknown) => value === true;
const bodyModes = new Set<string>(["anchored"]);
const normalized = (v: number) => Number.isFinite(v) && v >= 0 && v <= 1;
/** @param recipe - Optional transient capability. @returns Indexed descriptors.
 * A malformed or cyclic graph must not fabricate support. */
export function profilesFor(recipe: FractureRecipe) {
  const profiles = new Map<string, FractureComponent>();
  const dependents = new Map<string, string[]>();
  if (!(recipe.scale > 0) || !Number.isFinite(recipe.scale) || recipe.components.length > 32768)
    throw new RangeError("Invalid fracture scale or component budget");
  if (recipe.body !== undefined && !bodyModes.has(recipe.body ?? ""))
    throw new RangeError("Invalid fracture body motion");
  const { section } = recipe;
  if (section !== undefined) {
    if (
      typeof section !== "object" ||
      Object.is(section, null) ||
      (section.composite !== undefined && !enabled(section.composite)) ||
      !Number.isFinite(section.pitch) ||
      section.pitch < recipe.scale * 1e-6 ||
      section.pitch > recipe.scale
    )
      throw new RangeError("Invalid fracture section");
    const boxes = section.clearances;
    if (boxes !== undefined) {
      const malformed = (box: (typeof boxes)[number]) => {
        const { min, max } = box;
        return (
          !finiteTriple(min) ||
          !finiteTriple(max) ||
          min[0] >= max[0] ||
          min[1] >= max[1] ||
          min[2] >= max[2]
        );
      };
      if (!Array.isArray(boxes) || boxes.length > 32 || boxes.some(malformed))
        throw new RangeError("Invalid fracture clearance");
    }
  }
  let links = 0,
    contactMounts = 0;
  const waiting = new Map<string, number>(),
    queue: string[] = [];
  for (const c of recipe.components) {
    if (
      typeof c.part !== "string" ||
      !c.part ||
      c.part.length > 512 ||
      profiles.has(c.part) ||
      !normalized(c.toughness) ||
      (c.fixture !== undefined &&
        (typeof c.fixture !== "string" ||
          !c.fixture ||
          c.fixture.length > 512 ||
          recipe.body !== "anchored" ||
          !recipe.surfaceWindows ||
          c.recessDepth !== undefined ||
          c.structure !== undefined ||
          c.contactMount ||
          c.solid ||
          c.fixed ||
          c.supports !== undefined)) ||
      (c.solid !== undefined && (typeof c.solid !== "boolean" || (c.solid && !section))) ||
      (c.lateralStock !== undefined &&
        (!enabled(c.lateralStock) || !c.solid || !section?.composite)) ||
      (c.structure !== undefined && !structure.has(c.structure)) ||
      (c.coreKind !== undefined &&
        (!coreKinds.has(c.coreKind) ||
          ((c.coreKind === "machinery" || c.coreKind === "bundles" || c.coreKind === "honeycomb") &&
            !section))) ||
      (c.fixed !== undefined &&
        (!enabled(c.fixed) ||
          recipe.body !== "anchored" ||
          c.structure !== "root" ||
          c.breakaway ||
          c.solid ||
          c.recessDepth !== undefined ||
          c.contactMount ||
          c.supports?.length)) ||
      (c.recessDepth !== undefined &&
        (!Number.isFinite(c.recessDepth) ||
          c.recessDepth <= recipe.scale * 1e-6 ||
          c.recessDepth >= c.thickness ||
          c.solid ||
          c.breakaway ||
          c.contactMount ||
          c.supports?.length ||
          (c.structure !== undefined && c.structure !== "trim") ||
          c.coreKind === "glass")) ||
      (c.dent !== undefined && !normalized(c.dent)) ||
      !normalized(c.roughness) ||
      !Number.isFinite(c.thickness) ||
      c.thickness < 0 ||
      c.thickness > recipe.scale ||
      (c.coreColor && (!finiteTriple(c.coreColor) || !c.coreColor.every(normalized))) ||
      (c.breakaway !== undefined && typeof c.breakaway !== "boolean")
    )
      throw new RangeError("Invalid fracture response");
    profiles.set(c.part, c);
    const supports = c.supports ?? [];
    links += supports.length;
    if (
      c.contactMount !== undefined &&
      (!enabled(c.contactMount) || !supports.length || ++contactMounts > 64)
    )
      throw new RangeError("Invalid fracture contact mount");
    if (supports.length > 32 || links > 65536 || new Set(supports).size !== supports.length)
      throw new RangeError("Invalid fracture support fanout");
    if (supports.length) waiting.set(c.part, supports.length);
    else queue.push(c.part);
    for (const support of supports) {
      const children = dependents.get(support) ?? [];
      children.push(c.part);
      dependents.set(support, children);
    }
  }
  // Iterative validation keeps stack usage flat even for deep chains.
  for (const owner of queue) {
    for (const child of dependents.get(owner) ?? []) {
      const n = (waiting.get(child) ?? 0) - 1;
      waiting.set(child, n);
      if (!n) queue.push(child);
    }
  }
  if (queue.length !== profiles.size) throw new RangeError("Missing or cyclic fracture supports");
  return { profiles, dependents };
}
/** @param recipe - Validated builder bindings.
 * @returns Whether the static finish itself is rooted. Even one carrier,
 * support or moving mount requires the ordinary structural survey. */
export function independentAnchored(recipe: FractureRecipe) {
  return (
    recipe.body === "anchored" &&
    recipe.section === undefined &&
    recipe.components.every(
      (c) =>
        c.structure === undefined &&
        !c.solid &&
        !c.fixed &&
        !c.contactMount &&
        c.supports === undefined,
    )
  );
}
// The same editable input ceiling applies to a full model or one live
// neighborhood of a larger immutable display.
export const editFaces = 300000,
  editVertices = 1000000;
export const revisedFaces = 450000,
  revisedVertices = 1500000;
/** @param meshes - Actual input geometry. @returns Nothing. The preview
 * profile is rigid; changing skinned vertices requires an updated pose. */
export function admitDraws(meshes: readonly GalleryMesh[]) {
  let faces = 0,
    vertices = 0;
  if (!meshes.length || meshes.length > 4096) throw new RangeError("Invalid damage draw count");
  for (const m of meshes) {
    const n = m.positions.length / 3;
    faces += m.indices.length / 3;
    vertices += n;
    // The inspection renderer also displays very large assemblies. Do not
    // silently replace the selected geometry or treat a valid dry preview as
    // malformed; the user can explicitly select a cheaper representation.
    if (faces > editFaces || vertices > editVertices)
      throw new RangeError("Damage geometry exceeds the preview budget. Try Mid or Far LOD.");
    if (
      !Number.isInteger(n) ||
      m.indices.length % 3 ||
      m.skin ||
      (m.normals && m.normals.length !== 3 * n) ||
      (m.colors && m.colors.length !== 4 * n) ||
      (m.surfaceMap && m.surfaceMap.uv.length !== 2 * n) ||
      (m.flow &&
        (m.flow.length !== galleryFlowStride(m.detail) * n || !m.flow.every(Number.isFinite)))
    )
      throw new RangeError("Invalid rigid fracture draw");
  }
}
