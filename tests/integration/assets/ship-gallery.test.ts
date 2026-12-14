import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import vehicles from "@scenurgy/vehicles-pack/gallery";
import { defaults } from "@scenurgy/vehicles-pack/ships";
import { createThumbnail } from "../../../apps/client/gallery/rendering/thumbnail";

const ships = vehicles.find(({ id }) => id === "procedural-ships");
if (!ships) throw Error("Missing vessel entry");
const levels = ["near", "mid", "far"] as const;

/** @param model - Audited gallery buffers. @returns Opaque silhouette hash.
 * No colour information is used, so a hull repaint cannot masquerade as
 * another vessel. Ignore translucent ground shadow and treat glazing as solid. */
function shape(model: GalleryModel) {
  const pixels = createThumbnail({ meshes: model.meshes.map((m) => ({ ...m, opacity: 1 })) })(
      0,
      192,
      112,
    ),
    mask = new Uint8Array(pixels.length / 4);
  for (let i = 0; i < mask.length; i++) mask[i] = Number(Number(pixels[i * 4 + 3]) > 128);
  expect(mask.includes(1)).toBe(true);
  return createHash("sha256").update(mask).digest("hex");
}

/** @param model - One real level. @param name - Recipe under inspection.
 * @returns Ownership and storage measured from emitted buffers. A part may
 * have multiple finishes; a range may never borrow a neighbouring owner. */
function inspect(model: GalleryModel, name: string) {
  const owners = new Set<string>(),
    buffers = new Set<ArrayBufferLike>();
  let triangles = 0,
    vertices = 0;
  for (const m of model.meshes) {
    if (
      !m.part ||
      !m.indices.length ||
      m.indices.length % 3 ||
      m.normals?.length !== m.positions.length
    )
      throw Error(name + " missing indexed surface");
    buffers.add(m.positions.buffer).add(m.normals.buffer).add(m.indices.buffer);
    if (m.colors) buffers.add(m.colors.buffer);
    triangles += m.indices.length / 3;
    vertices += m.positions.length / 3;
    if (!m.surfaces) {
      owners.add(m.part);
      continue;
    }
    let end = 0;
    const finish = m.material.slice("ships:finish-".length);
    for (const p of m.surfaces) {
      if (
        !p.part ||
        p.firstIndex !== end ||
        p.indexCount <= 0 ||
        p.indexCount % 3 ||
        p.slot !== p.part + "." + finish
      )
        throw Error(name + " invalid ownership " + p.slot);
      end += p.indexCount;
      owners.add(p.part);
    }
    if (end !== m.indices.length) throw Error(name + " missing range " + m.material);
  }
  expect(owners.size, name).toBeLessThanOrEqual(Number(model.facts?.Parts));
  const bytes = Array.from(buffers).reduce((n, b) => n + b.byteLength, 0);
  return { owners, triangles, vertices, bytes, draws: model.meshes.length };
}

/** @param name - Tested design. @param values - All editable controls.
 * @returns Near profile and the semantic identities visible at each level.
 * Keep only small evidence across requests, never a fleet's worth of geometry. */
async function build(name: string, values: GalleryValues) {
  if (!ships) throw Error("Unknown provider");
  const visible: Set<string>[] = [];
  let previous: ReturnType<typeof inspect> | undefined,
    first: GalleryModel["facts"],
    profile = "";
  for (const [level, lod] of levels.entries()) {
    const model = await ships.build({ ...values, lod });
    expect(model.facts, name).toMatchObject({ Provider: "ships:watercraft", LOD: level });
    const stats = inspect(model, name);
    if (!first) {
      first = model.facts;
      profile = shape(model);
    } else
      for (const k of ["Parts", "Supports", "Attachments", "Colliders"])
        expect(model.facts?.[k], name + " " + k).toBe(first[k]);
    expect(stats.triangles, name).toBeLessThanOrEqual([34000, 21000, 2800][level] ?? 0);
    expect(stats.draws, name).toBeLessThanOrEqual(24);
    if (previous) {
      for (const key of ["triangles", "bytes", "vertices"] as const)
        expect(stats[key], name + " " + lod + " " + key).toBeLessThan(previous[key]);
      for (const owner of stats.owners)
        if (!previous.owners.has(owner)) throw Error(name + " changed owner " + owner);
    }
    expect(
      Array.from(stats.owners).some((s) => s.startsWith("vessel.house.room.")),
      name + " " + lod,
    ).toBe(level === 0 && values.interior === true);
    visible.push(stats.owners);
    previous = stats;
  }
  return { visible, profile };
}

it("renders 48 different opaque hull and rig profiles with bounded, successively cheaper representations", async () => {
  expect(ships.presets).toHaveLength(48);
  expect(ships.presetSheet?.columns).toBe(6);
  const profiles = new Set<string>(),
    keys = ships.fields.map((f) => f.key).sort();
  expect(keys).toEqual([...Object.keys(defaults), "seed", "lod", "destructible"].sort());
  for (const { name, values } of ships.presets) {
    expect(Object.keys(values).sort(), name).toEqual(keys);
    const { profile } = await build(name, values);
    expect(profiles.has(profile), name + " duplicates a silhouette").toBe(false);
    profiles.add(profile);
  }
}, 180_000);

it("combines wind wings and independently addressed freight stacks on a through-door trimaran", async () => {
  // Deliberately not in the showroom. A new duty must not erase the rig, a
  // change of hull count must not change door ownership, and the empty deck
  // cabin must disappear before medium without hiding the large working load.
  const { visible } = await build("Wing-assisted freight", {
    ...defaults,
    seed: 1729,
    lod: "near",
    length: 94,
    beam: 19,
    housePosition: 5,
    houseLength: 22,
    rig: "wing",
    hulls: "trimaran",
    mastHeight: 32,
    cargo: "containers",
    entrance: "through",
    doorBias: 35,
    cranes: 1,
  });
  for (const owners of visible) {
    for (const id of [
      "house.fore.head",
      "house.aft.head",
      "mast0.foil",
      "mast1.foil",
      "load.bay0x0x0",
      "load.bay1x0x0",
    ])
      expect(owners.has("vessel." + id), id).toBe(true);
  }
}, 30_000);
