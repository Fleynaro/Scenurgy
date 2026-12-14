import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import vehicles from "@scenurgy/vehicles-pack/gallery";
import { defaults } from "@scenurgy/vehicles-pack/aircraft/parameters";
import { createThumbnail } from "../../../apps/client/gallery/rendering/thumbnail";

const gallery = vehicles.find((builder) => builder.id === "civil-aircraft");
if (!gallery) throw Error("Missing aircraft in the vehicle gallery");
const levels = ["near", "mid", "far"] as const;

/** @param model - Real editor output.
 * @returns A monochrome alpha mask fingerprint from the same projection as
 * the gallery cards. Glazing is opaque here and a half-opacity threshold
 * excludes the soft contact shadow. Paint, weathering and cabin tint cannot
 * make duplicate airframes appear distinct. */
function silhouette(model: GalleryModel) {
  const render = createThumbnail({ meshes: model.meshes.map((m) => ({ ...m, opacity: 1 })) });
  const pixels = render(0, 192, 112),
    mask = new Uint8Array(pixels.length / 4);
  for (let i = 0; i < mask.length; i++) mask[i] = Number(Number(pixels[i * 4 + 3]) > 128);
  expect(mask.includes(1)).toBe(true);
  return createHash("sha256").update(mask).digest("hex");
}

/** @param model - One level already checked by the production SDK.
 * @param name - Design for a failed measurement.
 * @returns Counts from live buffers and a set of visible semantic identities.
 * A merged draw's common ancestor cannot stand in for the individual owners.
 * Single-surface gallery draws store the owner directly on the mesh. */
function measure(model: GalleryModel, name: string) {
  const owners = new Set<string>(),
    buffers = new Set<ArrayBufferLike>();
  let triangles = 0,
    vertices = 0;
  for (const m of model.meshes) {
    if (
      !m.part ||
      m.normals?.length !== m.positions.length ||
      !m.indices.length ||
      m.indices.length % 3
    )
      throw Error(name + " has incomplete gallery streams");
    buffers.add(m.positions.buffer).add(m.indices.buffer).add(m.normals.buffer);
    if (m.colors) buffers.add(m.colors.buffer);
    triangles += m.indices.length / 3;
    vertices += m.positions.length / 3;
    if (!m.surfaces) {
      owners.add(m.part);
      continue;
    }
    const role = m.material.slice("aircraft:finish-".length);
    let cursor = 0;
    for (const range of m.surfaces) {
      // Index intervals must form an exact triangle-aligned partition.
      // Also verify the *specific* owner and finish on this shared draw.
      if (
        range.firstIndex !== cursor ||
        range.indexCount <= 0 ||
        range.indexCount % 3 ||
        !range.part ||
        range.slot !== range.part + "." + role
      )
        throw Error(name + " invalid aircraft surface " + range.slot);
      cursor += range.indexCount;
      owners.add(range.part);
    }
    if (cursor !== m.indices.length)
      throw Error(name + " incomplete range coverage in " + m.material);
  }
  const bytes = Array.from(buffers).reduce((sum, b) => sum + b.byteLength, 0);
  expect(owners.size, name).toBeGreaterThan(model.meshes.length);
  expect(owners.size, name).toBeLessThanOrEqual(Number(model.facts?.Parts));
  return { triangles, vertices, bytes, draws: model.meshes.length, owners };
}

/** @param name - Card label or independent case label.
 * @param values - Complete editable design.
 * @param inspect - Consumes this level without retaining any typed buffers.
 * @returns A promise fulfilled after all three requests and cross-level checks.
 * Only identities, dimensions and counts survive a level transition. */
async function levelsOf(
  name: string,
  values: GalleryValues,
  inspect: (model: GalleryModel, stats: ReturnType<typeof measure>, level: number) => void,
) {
  if (!gallery) throw Error("Missing aircraft in the vehicle gallery");
  let previous: ReturnType<typeof measure> | undefined, first: GalleryModel["facts"];
  for (const [level, lod] of levels.entries()) {
    const model = await gallery.build({ ...values, lod });
    expect(model.facts, name).toMatchObject({ Provider: "aircraft:civilAircraft", LOD: level });
    if (!first) first = model.facts;
    else
      for (const key of ["Parts", "Supports", "Attachments", "Colliders"])
        expect(model.facts?.[key], name).toBe(first[key]);
    const stats = measure(model, name);
    if (previous) {
      for (const k of ["triangles", "vertices", "bytes"] as const)
        expect(stats[k], name + " " + lod + " " + k).toBeLessThan(previous[k]);
      for (const owner of stats.owners)
        if (!previous.owners.has(owner))
          throw Error(name + " introduced a new owner at " + lod + " " + owner);
    }
    inspect(model, stats, level);
    previous = stats;
  }
}

it("builds 48 distinct opaque aircraft silhouettes with stable parts and smaller buffers across all levels", async () => {
  expect(gallery.presets).toHaveLength(48);
  expect(gallery.presetSheet?.columns).toBe(6);
  const keys = gallery.fields.map((f) => f.key).sort(),
    profiles = new Map<string, string>(),
    names = new Set<string>();
  // Collect scalar costs only. The optional report is useful when updating
  // the builder documentation after changing sampling density or presets.
  const costs = levels.map(() => ({
    triangles: [Infinity, 0],
    vertices: [Infinity, 0],
    bytes: [Infinity, 0],
    draws: [Infinity, 0],
    visibleParts: [Infinity, 0],
    parts: [Infinity, 0],
  }));
  for (const { name, values } of gallery.presets) {
    expect(Object.keys(values).sort(), name).toEqual(keys);
    expect(values.lod, name).toBe("near");
    names.add(name);
    await levelsOf(name, values, (model, stats, level) => {
      if (level === 0) {
        const key = silhouette(model);
        expect(profiles.get(key), name + " repeats an opaque profile").toBeUndefined();
        profiles.set(key, name);
      }
      const current = costs[level];
      if (!current) throw Error("Unexpected gallery detail");
      const { owners, ...dimensions } = stats;
      for (const [k, n] of Object.entries({
        ...dimensions,
        visibleParts: owners.size,
        parts: Number(model.facts?.Parts),
      })) {
        const span = current[k as keyof typeof current];
        span[0] = Math.min(Number(span[0]), n);
        span[1] = Math.max(Number(span[1]), n);
      }
    });
  }
  expect(profiles.size).toBe(48);
  expect(names.size).toBe(48);
  if (process.env.SCENURGY_GALLERY_METRICS === "1")
    console.info("Aircraft gallery ranges", JSON.stringify(costs));
}, 240_000);

it("combines a braced three-plane float carrier with a modern counter-rotating electric drive", async () => {
  // No showroom values enter the mixed designs. The middle and upper wings
  // must survive omission of the fine tension wires at lower resolutions.
  const values = {
    ...defaults,
    seed: 371,
    lod: "near",
    era: "pioneer",
    length: 9,
    width: 1.52,
    height: 1.84,
    span: 11.5,
    wingLayout: "triplane",
    wingShape: "rectangular",
    wingtip: "plain",
    sweep: 0,
    dihedral: 0,
    struts: "crossed",
    rigging: true,
    gear: "floats",
    propulsion: "electric",
    engineMount: "nose",
    engineDiameter: 0.95,
    engineLength: 1.34,
    propDiameter: 2.1,
    propBlades: 3,
    contraProp: true,
    cockpit: "open",
    interior: "empty",
    windows: 0,
    doors: 0,
  };
  await levelsOf("Three-plane float carrier", values, (_model, { owners }) => {
    for (const id of [
      "floatL",
      "floatR",
      "leftwing.tier1",
      "rightwing.tier2",
      "enginecentre.prop1.blade2",
    ])
      expect(owners.has(id), id).toBe(true);
    expect([...owners].filter((id) => /^enginecentre\.prop[01]\.blade\d+$/u.test(id))).toHaveLength(
      6,
    );
    expect([...owners].some((id) => id.includes(".axle") || id.includes("Window"))).toBe(false);
  });
}, 30_000);

it("fits a six-pod tilt freighter with twin booms and a working cargo ramp opening", async () => {
  const values = {
    ...defaults,
    seed: 913,
    lod: "near",
    family: "tiltrotor",
    length: 16,
    width: 2.7,
    height: 2.9,
    span: 24,
    wingHeight: 76,
    wingtip: "plain",
    tailType: "twinBoom",
    propulsion: "none",
    liftCount: 6,
    liftDuct: true,
    liftDiameter: 2.8,
    liftTilt: 41,
    liftStagger: 16,
    liftBlades: 4,
    gear: "skids",
    ramp: true,
    rampOpen: 36,
    interior: "freight",
    cargoRows: 3,
    doors: 1,
    windows: 0,
  };
  await levelsOf("Six-pod freighter", values, (_model, { owners }, level) => {
    for (const id of ["skidL", "skidR", "lefttail.boom", "righttail.boom", "body.aft.ramp"])
      expect(owners.has(id), id).toBe(true);
    const ids = [...owners];
    expect(ids.filter((id) => /^pod\d+\.motor\.duct$/u.test(id))).toHaveLength(6);
    expect(ids.filter((id) => /^pod\d+\.motor\.rotor\.blade\d+$/u.test(id))).toHaveLength(24);
    expect(ids.filter((id) => /\.pallet\d+\.load$/u.test(id))).toHaveLength(level === 2 ? 0 : 3);
    expect(ids.some((id) => id.startsWith("engine"))).toBe(false);
  });
}, 30_000);
