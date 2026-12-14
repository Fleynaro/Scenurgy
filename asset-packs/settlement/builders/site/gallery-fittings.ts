import { siteGalleryModel } from "./gallery-model";
import { boatRig } from "./gallery-rig";
import { galleryLightRig, type GalleryModel } from "@scenurgy/asset-sdk";
import {
  validateMechanismManifest,
  type MechanismControl,
  type MechanismOutput,
} from "@scenurgy/asset-sdk/mechanisms";
import { beam, column } from "./solids";
import { Extent, mix, type SiteMesh, type SitePoint, Stock } from "./stream";

/** The physical site recipes have no retained mechanisms. Only the private,
 * origin-centred stock inspection projects these additional fittings. Observe
 * the named construction datums at source, before material batching, rather
 * than searching the scene for a suitably coloured neighbour. */
export function inspectionFittings(mesh: SiteMesh, owner: string) {
  const stock = new Stock(mesh, owner, [0, 0, 0]);
  const controls: MechanismControl[] = [];
  const rig = owner === "boat" ? boatRig(stock) : undefined;
  const shaft = new Extent(),
    lens = new Extent();
  let pigment: number | undefined;
  let spindleColor: number | undefined;
  const frame = new Stock(
    {
      detail: mesh.detail,
      face(id, part, material, color, points, shading, tints) {
        if (rig?.observe(part, points, color)) return;
        if (owner === "well") {
          // The survey has a short, fixed line down the axle centre. Replace
          // only that proxy in Models: two ropes would betray the moving bail.
          if (part === "rope") return;
          if (part === "windlass") {
            // Square survey stock is as thick as its posts. A rotating square
            // clips through those faces and flickers at each quarter-turn.
            // Preserve the measured ends but turn a narrower round spindle.
            for (const p of points) shaft.add(p);
            spindleColor = color;
            return;
          }
        }
        if (owner === "tent" && part === "door-flap") {
          // The authored storm flap runs ridge → eave → hem → entrance toe.
          // Either side can be drawn back without disturbing its neighbour.
          const ridge = points[0],
            toe = points[3];
          if (!ridge || !toe || points.length !== 4) throw Error("Missing tent entrance seam");
          controls.push(gather(stock, ridge, toe, color));
        }
        if (owner === "lamp" && part === "lens" && material === "light") {
          for (const p of points) lens.add(p);
          pigment = color;
        }
        mesh.face(id, part, material, color, points, shading, tints);
      },
    },
    owner,
    [0, 0, 0],
  );
  return {
    frame,
    /** @returns The same physical stock plus its occurrence-local fittings.
     * Fully emit new surfaces before sealing the original batch streams. */
    finish() {
      if (rig) controls.push(...rig.finish());
      if (owner === "well") {
        if (spindleColor === undefined) throw Error("Missing well spindle material");
        controls.push(windlass(stock, shaft, spindleColor));
      }
      const model = siteGalleryModel(mesh.finish({ size: 1, cellSize: 1, firstRow: 0, endRow: 1 }));
      if (pigment !== undefined) return lantern(model, lens, pigment);
      if (!controls.length) return model;
      const mechanisms = { schemaVersion: 1, controls } as const;
      validateMechanismManifest(mechanisms, new Set(model.meshes.map((m) => m.part)));
      return { ...model, mechanisms, ...(rig && { stage: rig.stage() }) };
    },
  };
}

/** @param s - Origin-centred open shelter, entry on +Z.
 * @param apex - Fixed top of the sloping seam in asset metres.
 * @param toe - Fixed bottom of the same seam.
 * @param color - Dyed canvas swatch of the adjoining storm flap.
 * @returns One independent cloth draw. The gathered section follows
 * the sloping edge rather than slipping straight through the pitched roof.
 * Each pleat runs to the same apex; do not collapse it to a singular plane. */
function gather(s: Stock, apex: SitePoint, toe: SitePoint, color: number): MechanismControl {
  const span = toe[0] - apex[0],
    height = apex[1] - toe[1];
  if (!Number.isFinite(span + height) || !span || height <= 0)
    throw Error("Degenerate tent entrance");
  const side = span < 0 ? "left" : "right",
    part = side + "-leaf";
  // This perpendicular is orthogonal to the actual (span, -height)
  // boundary, so even a small bivouac keeps both seam endpoints fixed.
  const axis: SitePoint = [height, span, 0];
  const folds = 6;
  const point = (i: number): SitePoint => [
    apex[0] + (span * i) / folds,
    toe[1],
    toe[2] + (i % 2) * Math.abs(span) * 0.023,
  ];
  for (let i = 0; i < folds; i++) {
    const a = point(i),
      b = point(i + 1);
    s.face(part, "cloth", mix(color, 0xe5d7bd, 0.055), apex, span < 0 ? b : a, span < 0 ? a : b);
  }
  return {
    id: "open",
    path: ["entry", side],
    label: side === "left" ? "Left canvas flap" : "Right canvas flap",
    initial: 0,
    durationTicks: 48,
    outputs: [
      {
        kind: "axialScale",
        part: "tent / " + part,
        axis,
        anchor: apex,
        initialScale: 1,
        finalScale: 0.055,
      },
    ],
  };
}

/** Emit a closed turned member along X. Keep the centreline shared
 * while the unequal spindle ends leave space for the crank.
 * @param s - Measured local stock.
 * @param pivot - Centre of the axle.
 * @param radius - Outer timber radius.
 * @param ends - Axial limits of this part.
 * @param part - Retained mechanical owner.
 * @param color - Timber swatch from the same build. */
function spool(
  s: Stock,
  pivot: SitePoint,
  radius: number,
  ends: readonly [number, number],
  part: string,
  color: number,
) {
  const n = s.fine ? 16 : 8;
  const ring = (x: number) =>
    Array.from({ length: n }, (_, i): SitePoint => {
      const a = (i * 2 * Math.PI) / n;
      return [x, pivot[1] + Math.cos(a) * radius, pivot[2] + Math.sin(a) * radius];
    });
  const a = ring(ends[0]),
    b = ring(ends[1]);
  s.face(part, "wood", color, ...a.slice().reverse());
  s.face(part, "wood", color, ...b);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const p = a[i],
      q = a[j],
      r = b[j],
      t = b[i];
    if (p && q && r && t) s.face(part, "wood", mix(color, 0xad8055, (i % 3) * 0.27), p, q, r, t);
  }
}

/** @param s - Shaft-local stock. @param u - Scale of the built timberwork.
 * @param z - Tangent of the hanging line. @param bail - Y of the rope knot.
 * A hollow tapered pail: stave walls, their top lips and a bottom below
 * the waterline. Leave the mouth open; no water simulation is implied. */
function bucket(s: Stock, u: number, z: number, bail: number) {
  const n = s.fine ? 12 : 8;
  const vertex = (i: number, top: boolean, inside: boolean): SitePoint => {
    const a = (i * 2 * Math.PI) / n,
      r = ((top ? 0.157 : 0.128) - (inside ? 0.013 : 0)) * u;
    return [Math.cos(a) * r, (top ? 0.325 : 0.09) * u, z + Math.sin(a) * r];
  };
  for (let i = 0; i < n; i++) {
    const a = vertex(i, false, false),
      b = vertex(i + 1, false, false);
    const c = vertex(i, true, false),
      d = vertex(i + 1, true, false);
    const e = vertex(i, false, true),
      f = vertex(i + 1, false, true);
    const g = vertex(i, true, true),
      h = vertex(i + 1, true, true);
    const tint = i % 2 ? 0x99623e : 0xb78555;
    s.face("pail", "wood", tint, a, c, d, b);
    s.face("pail", "wood", tint, e, f, h, g);
    s.face("pail", "wood", 0xc09764, c, g, h, d);
  }
  column(s, "pail", "wood", 0x845a31, [0, 0.09 * u, z], 0.014 * u, 0.128 * u, 0.13 * u, n);
  for (const sign of [-1, 1])
    beam(s, "bail", "metal", 0x685e55, [sign * 0.15 * u, 0.302 * u, z], [0, bail, z], 0.019 * u);
}

/** @param s - Standalone well. @param shaft - Actual indexed timber bounds.
 * @param color - Timber swatch from the original axle.
 * @returns One geared hoist, not separate sliders which could detach the
 * vessel from its cable. A full turn takes up exactly one pitch circumference. */
function windlass(s: Stock, shaft: Extent, color: number): MechanismControl {
  const y = (shaft.min[1] + shaft.max[1]) / 2;
  // One construction unit is the length of 0.15 m stock at full size.
  // Derive it from the cross-section, not the (potentially capped) footprint.
  const u = (shaft.max[1] - shaft.min[1]) / 0.15;
  if (!Number.isFinite(u) || u <= 0) throw Error("Missing well spindle");
  const pivot: SitePoint = [0, y, 0],
    r = 0.12 * u,
    line = 0.024 * u,
    z = r + line / 2;
  const bail = 0.48 * u,
    rise = 2 * Math.PI * z;
  if (bail + rise >= y - r) throw Error("Pail cannot clear spindle");
  spool(s, pivot, 0.055 * u, [shaft.min[0], shaft.max[0]], "windlass", color);
  spool(s, pivot, r, [-0.17 * u, 0.17 * u], "drum", 0x996b45);
  const x = shaft.max[0] - 0.043 * u;
  beam(s, "crank", "metal", 0x675c50, [x, y, 0], [x, y - 0.212 * u, 0], 0.048 * u);
  beam(
    s,
    "grip",
    "wood",
    0xad794e,
    [x, y - 0.212 * u, 0],
    [x + 0.177 * u, y - 0.212 * u, 0],
    0.043 * u,
  );
  beam(s, "rope", "cloth", 0xa38d62, [0, y, z], [0, bail, z], line);
  bucket(s, u, z, bail);
  const rotations = ["windlass", "crank", "drum", "grip"].map(
    (part): MechanismOutput => ({
      kind: "hinge",
      part: "well / " + part,
      axis: [1, 0, 0],
      pivot,
      radians: -2 * Math.PI,
    }),
  );
  return {
    id: "hoist",
    path: ["windlass"],
    label: "Draw bucket",
    initial: 0,
    durationTicks: 108,
    outputs: [
      ...rotations,
      {
        part: "well / rope",
        kind: "axialScale",
        anchor: pivot,
        axis: [0, 1, 0],
        initialScale: 1,
        finalScale: 1 - rise / (y - bail),
      },
      { part: "well / pail", kind: "translate", delta: [0, rise, 0] },
      { part: "well / bail", kind: "translate", delta: [0, rise, 0] },
    ],
  };
}

/** @param model - Standalone post with a single real lens.
 * @param lens - Bounds measured from the installed lens before batching.
 * @param color - Lens colour from the physical lamp, not a lighting bake.
 * @returns One switch for the authored lens and co-located point light. */
function lantern(model: GalleryModel, lens: Extent, color: number): GalleryModel {
  const at: SitePoint = [
    (lens.max[0] + lens.min[0]) / 2,
    (lens.max[1] + lens.min[1]) / 2,
    (lens.max[2] + lens.min[2]) / 2,
  ];
  const emission = 1.2,
    owner = "lamp / lens";
  // Rating follows the inverse square law at the ground, not vertex count.
  const { lights, lightControls } = galleryLightRig([
    {
      id: "lantern",
      lens: owner,
      label: "Lantern power",
      on: true,
      at,
      color,
      emission,
      range: at[1] * 2.3,
      intensity: at[1] * at[1] * 3.6,
    },
  ]);
  return {
    ...model,
    stage: { profile: "landscape", lights },
    lightControls,
    meshes: model.meshes.map((m) => {
      if (m.part !== owner) return m;
      // The retained PBR path derives luminous colour from material albedo.
      // This uniform lens used a white material and vertex tint; transfer its
      // swatch once rather than whitening the emission or applying it twice.
      const draw = { ...m };
      delete draw.colors;
      return {
        ...draw,
        emission,
        color: [(color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255] as const,
      };
    }),
  };
}
