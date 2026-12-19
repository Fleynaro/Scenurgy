import type {
  FractureComponent,
  FractureRecipe,
  GalleryMesh,
  GalleryModel,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";

// A span is the *rendered* long dimension, not an assumed keel length.
// A spherical core can be inspected without its ring and a parked shuttle
// can be taller than it is long. These numbers are visual ratios, not a
// mechanical model. The scale is measured only for a requested flight.
function span(meshes: readonly GalleryMesh[]) {
  let x = Infinity,
    y = Infinity,
    z = Infinity,
    X = -Infinity,
    Y = -Infinity,
    Z = -Infinity;
  for (const { positions: p, indices } of meshes) {
    // A one-appearance draw can be just a view into a larger shared buffer.
    // Only indexed positions are evidence for the visible stock.
    for (const id of indices) {
      const k = id * 3,
        a = p[k],
        b = p[k + 1],
        c = p[k + 2];
      if (a === undefined || b === undefined || c === undefined)
        throw Error("Invalid ship surface");
      x = Math.min(x, a);
      X = Math.max(X, a);
      y = Math.min(y, b);
      Y = Math.max(Y, b);
      z = Math.min(z, c);
      Z = Math.max(Z, c);
    }
  }
  const size = Math.max(X - x, Y - y, Z - z);
  if (!(size > 0) || !Number.isFinite(size)) throw Error("Missing airframe geometry");
  return size;
}

// Gauge is given in thousandths of the current span, then converted to
// model units. A 10 m fighter exposes a 35 mm bent spar and 6 mm glass;
// large carriers represent entire stacked courses instead of giant panes.
type Sheet = readonly [
  resistance: number,
  gauge: number,
  roughness: number,
  give: number,
  color: NonNullable<FractureComponent["coreColor"]>,
];
const primary: Sheet = [0.84, 6.2, 0.46, 0.63, [0.31, 0.31, 0.32]];
const shell: Sheet = [0.72, 4.7, 0.54, 0.78, [0.34, 0.35, 0.36]];
const spar: Sheet = [0.76, 3.5, 0.42, 0.35, [0.27, 0.28, 0.29]];
const machinery: Sheet = [0.52, 2.6, 0.83, 0.34, [0.24, 0.23, 0.22]];
const fitting: Sheet = [0.41, 1.3, 0.71, 0.52, [0.28, 0.29, 0.3]];
const vinyl: Sheet = [0.28, 1.4, 0.83, 0.91, [0.24, 0.22, 0.2]];
const pane: Sheet = [0.13, 0.6, 0.98, 0, [0.54, 0.64, 0.68]];
const lens: Sheet = [0.18, 0.25, 0.94, 0, [0.4, 0.46, 0.48]];
const foil: Sheet = [0.35, 0.98, 0.62, 0.88, [0.21, 0.22, 0.25]];

export interface Airframe {
  /** Optional Flight-only refinement of legacy single-owner batches. */
  readonly survey?: (model: GalleryModel, values: GalleryValues) => GalleryModel;
  /** Stable semantic owners, never appearance names or a mesh index. An
   * independently inspectable pod can be a second, disconnected root. */
  readonly roots: readonly string[];
  /** Only paired outer skins of actual filled volumes belong here. Never
   * put a hollow cockpit, opening, hinge or an entire seating area here. */
  readonly solid?: readonly string[];
  /** Compound silhouettes may contain overlapping closed outer members. */
  readonly composite?: true;
  /** Closed-sided uprights whose buried end has no redundant plate. */
  readonly uprights?: readonly string[];
  /** Explicit empty bays, in physical units after applying current controls. */
  readonly clearances?: (
    values: GalleryValues,
  ) => NonNullable<FractureRecipe["section"]>["clearances"];
  /** Section texture in relative units, never selected by asset or mesh name. */
  readonly machinery?: {
    readonly kind: "machinery" | "bundles" | "honeycomb";
    readonly pitch: number;
  };
  /** Inlaid panes share the metal's semantic ID until the flight survey. */
  readonly inlays?: readonly string[];
  /** Load paths, including members with intentionally hollow interiors. */
  readonly members?: readonly string[];
  readonly drives?: readonly string[];
  /** Exposed *solid* courses with a different internal construction. A
   * cable trunk and a machinery room share the same continuous chart,
   * but not its finish. Never remap a window or an applied surface. */
  readonly courses?: ReadonlyMap<
    string,
    {
      readonly kind: NonNullable<Airframe["machinery"]>["kind"];
      readonly color: NonNullable<FractureComponent["coreColor"]>;
    }
  >;
  /** Air-gapped surface layer → precise local panel. Render separation for
   * depth precision is not a mechanical gap. Neither ID may be inferred. */
  readonly laminates?: ReadonlyMap<string, string>;
  /** Same mapping generated once per inspection from a variable drawing. */
  readonly laminateDrawing?: (values: GalleryValues) => ReadonlyMap<string, string>;
  /** Family-local SDK appearance IDs. The same finish can occur in many
   * draws. Never deduce a material from RGB, transparency or a text search. */
  readonly panels?: readonly string[];
  readonly glass?: readonly string[];
  readonly optics?: readonly string[];
  readonly padding?: readonly string[];
}
type Surface = "metal" | "foil" | "pane" | "lens" | "vinyl";
const special = { pane, lens, foil, vinyl };
function metal(main: boolean, drive: boolean, solid: boolean, strut: boolean) {
  if (main) return primary;
  if (drive) return machinery;
  if (solid) return shell;
  return strut ? spar : fitting;
}
const single = parseLocalId("stock", "/airframe");
const residentOptics = new Set([
  "star-wars:droid.finish.optic",
  "star-wars:droid.finish.signal",
  "star-wars:hand.finish.lamp",
]);
const coat = (plan: Airframe, material: string): Surface => {
  // Removable residents retain their own optical fittings when present.
  if (residentOptics.has(material)) return "lens";
  if (plan.glass?.includes(material)) return "pane";
  if (plan.optics?.includes(material)) return "lens";
  if (plan.padding?.includes(material)) return "vinyl";
  if (plan.panels?.includes(material)) return "foil";
  return "metal";
};
/** @param model - Real current inspection build; geometry is shared, never
 * pre-sliced. Only requested LOD owners are allowed to contribute.
 * @param frame - Construction-owned stock and independent load paths.
 * @returns A flight-only projection; same dry draw order and transfer bytes. */
export function fractureShip(
  model: GalleryModel,
  frame: Airframe,
  values: GalleryValues = {},
): GalleryModel {
  model = frame.survey?.(model, values) ?? model;
  const scale = span(model.meshes);
  const components = new Map<string, FractureComponent>();
  const roots = new Set(frame.roots),
    bulk = new Set(frame.solid);
  const members = new Set(frame.members),
    drives = new Set(frame.drives);
  // A legacy coarse part may carry metal, a glazed viewport and instrument
  // lenses simultaneously. Split just their *survey ranges*: the Gallery
  // worker checks the original draw prefix, and batches must remain shared.
  const media = new Map<string, Surface>();
  const mixed = new Set<string>();
  const hosts = new Set<string>();
  const laminates = frame.laminateDrawing?.(values) ?? frame.laminates;
  const finishes = model.meshes.map((mesh) => {
    const kind = coat(frame, mesh.material);
    if (mesh.nonSolid || mesh.fractureStatic) return kind;
    const remember = (id: string) => {
      if (kind === "metal" && frame.inlays?.includes(id)) hosts.add(id);
      const old = media.get(id);
      if (old && old !== kind) mixed.add(id);
      media.set(id, kind);
    };
    if (mesh.surfaces) for (const r of mesh.surfaces) remember(r.part);
    else remember(mesh.part);
    return kind;
  });
  function register(id: string, kind: Surface) {
    // The source semantic IDs exclude '#'. This reserved suffix exists
    // only in a transient hit and cannot collide with any builder part.
    const part = kind === "metal" || !mixed.has(id) ? id : id + "#" + kind;
    if (components.has(part)) return part;
    const rigid = kind === "metal",
      main = rigid && roots.has(id),
      solid = rigid && bulk.has(id);
    const drive = rigid && drives.has(id),
      strut = rigid && members.has(id);
    const glass = kind === "pane" || kind === "lens";
    const sheet = kind !== "metal" ? special[kind] : metal(main, drive, solid, strut);
    const [toughness, gauge, roughness, dent, coreColor] = sheet;
    const course = solid && frame.machinery ? frame.courses?.get(id) : undefined;
    const substrate = laminates?.get(id) ?? (glass && hosts.has(id) ? id : undefined);
    const profile: FractureComponent = {
      part,
      toughness,
      thickness: (gauge * scale) / 1000,
      roughness,
      dent,
      coreColor: course?.color ?? coreColor,
      coreKind: glass
        ? "glass"
        : kind === "vinyl"
          ? "polymer"
          : rigid && frame.machinery
            ? (course?.kind ?? frame.machinery.kind)
            : "metal",
      ...(solid && { solid: true }),
      ...(solid && frame.uprights?.includes(id) && { lateralStock: true }),
      ...(substrate && { supports: [substrate] }),
      ...(main
        ? { structure: "root" }
        : solid || strut || drive
          ? { structure: "carrier" }
          : !rigid
            ? { structure: "trim" }
            : {}),
      ...(glass && { breakaway: true }),
    };
    // Remaining fittings are unmarked passengers: measurements determine
    // authentic seams, and no guessed parent can hold a torn remnant aloft.
    components.set(part, profile);
    return part;
  }
  const meshes = model.meshes.map((mesh, i) => {
    if (mesh.nonSolid || mesh.fractureStatic) return mesh;
    const kind = finishes[i];
    if (!kind) throw Error("Missing airframe binding");
    if (!mesh.surfaces) {
      const part = register(mesh.part, kind);
      return part === mesh.part
        ? mesh
        : {
            ...mesh,
            surfaces: [
              {
                part,
                sourcePart: mesh.part,
                firstIndex: 0,
                indexCount: mesh.indices.length,
                slot: single,
              },
            ],
          };
    }
    let ranges: (typeof mesh.surfaces)[number][] | undefined;
    for (const [j, r] of mesh.surfaces.entries()) {
      const part = register(r.part, kind);
      if (part === r.part) continue;
      ranges ??= mesh.surfaces.slice();
      ranges[j] = { ...r, part, sourcePart: r.part };
    }
    return ranges ? { ...mesh, surfaces: ranges } : mesh;
  });
  const profiles = Array.from(components.values());
  if (!profiles.some((p) => p.structure === "root"))
    throw Error("Inspection lost its structural shell");
  const clearances = frame.clearances?.(values);
  // Use a single metre-scaled chart for exposed stock; no
  // backing polyhedra or UVs are allocated for an undamaged airframe.
  return {
    ...model,
    meshes,
    fracture: {
      scale,
      components: profiles,
      section: {
        pitch: scale * (frame.machinery?.pitch ?? 0.006),
        ...(frame.composite && { composite: true }),
        ...(clearances && { clearances }),
      },
    },
    facts: { ...model.facts, "Fracture components": profiles.length },
  };
}
