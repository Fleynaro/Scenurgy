import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { FractureRecipe, GalleryMesh } from "@scenurgy/asset-sdk";
import {
  buildVenatorInspection as inspect,
  venatorInspectionCard,
} from "@scenurgy/star-wars-pack/levels/venator/installation";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import { discover, measure, readSettings } from "../../../apps/client/gallery/catalog";
import { buildPreview, discoverWardrobe } from "../../../apps/client/gallery/wardrobe-registry";

function profile(recipe: FractureRecipe | undefined, part: string) {
  const component = recipe?.components.find((c) => c.part === part);
  if (!component) throw Error("Missing response for " + part);
  return component;
}

// Hash the exact render packet, including draw order, owner ranges, atlas
// bytes and PBR finishes. Do not allocate JS numbers for every vertex.
function fingerprint(meshes: readonly GalleryMesh[]) {
  const digest = createHash("sha256");
  digest.update(
    JSON.stringify(meshes, (_key, value: unknown) => {
      if (!ArrayBuffer.isView(value)) return value;
      digest.update(new Uint8Array(value.buffer, value.byteOffset, value.byteLength));
      return [value.constructor.name, value.byteLength];
    }),
  );
  return digest.digest("hex");
}

it("reads both generations of Venator settings without silently enabling a simulation", async () => {
  const { catalog } = await discover({
    "./star-wars/gallery.ts": () => Promise.resolve({ default: [venatorInspectionCard] }),
  });
  expect(catalog.warnings).toEqual([]);
  const item = catalog.items[0];
  if (!item) throw Error("Missing Venator");
  const original = {
    lod: "mid",
    length: 1050,
    beam: 97,
    bridgeHeight: 105,
    bayOpening: 78,
    panelDensity: 50,
    runningLights: false,
    engineGlow: 45,
    insignia: false,
    livery: "graphite",
    seed: 195,
  };
  const refit = {
    ...original,
    doorRibs: 12,
    ventralRecess: 7,
    keelMarkings: false,
    includeInteriors: true,
  };
  const settings = (values: unknown) =>
    readSettings(item, { builder: item.key, version: 1, values });
  expect(settings(original)).toMatchObject({
    ...original,
    includeInteriors: false,
    destructible: false,
  });
  expect(settings(refit)).toEqual({ ...refit, destructible: false });
  const live = { ...refit, destructible: true };
  expect(settings(live)).toEqual(live);
  expect(() => settings({ ...live, destructible: 1 })).toThrow();
  await expect(inspect({ destructible: "false" })).rejects.toThrow();
  expect(item.presets.every(({ values }) => values.destructible === false)).toBe(true);
});

it("adds no render buffers or triangles and omits all fracture data by default", async () => {
  const ordinary = await inspect();
  const enabled = await inspect({ destructible: true });
  expect("fracture" in ordinary).toBe(false);
  expect("Fracture components" in ordinary.facts).toBe(false);
  expect(ordinary.facts["Mounted rooms"]).toBe(0);
  expect(enabled.facts["Mounted rooms"]).toBe(0);
  expect(ordinary.facts).toMatchObject({ Triangles: 41874, Draws: 73 });
  expect(enabled.facts).toMatchObject(ordinary.facts);
  expect(fingerprint(ordinary.meshes)).toBe(fingerprint(enabled.meshes));
  expect(enabled.fracture?.components.length).toBe(28);
  expect(Buffer.byteLength(JSON.stringify(enabled.fracture))).toBeLessThan(4096);
}, 30000);

it.each(["near", "mid", "far"])(
  "covers every actual merged surface exactly once at %s without phantom room supports",
  async (lod) => {
    const values = {
      includeInteriors: true,
      lod,
      bayOpening: 64,
      bridgeHeight: 105,
      seed: 997,
      panelDensity: 16,
      runningLights: false,
    };
    const { meshes, fracture } = await inspect({ ...values, destructible: true });
    if (!fracture) throw Error("Missing recipe");
    const { components } = fracture;
    const owners = new Set(meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]));
    const index = new Map(components.map((c) => [c.part, c]));
    expect(index.size).toBe(components.length);
    expect(index.size).toBe(owners.size);
    expect([...owners].every((id) => index.has(id))).toBe(true);
    expect(
      components.every(
        ({ part, thickness, roughness, toughness, supports }) =>
          part.length <= 512 &&
          thickness > 0 &&
          thickness < fracture.scale * 0.02 &&
          roughness >= 0 &&
          roughness <= 1 &&
          toughness >= 0 &&
          toughness <= 1 &&
          (!supports || supports.every((p) => index.has(p) && p !== part)),
      ),
    ).toBe(true);
    expect(Buffer.byteLength(JSON.stringify(fracture))).toBeLessThan(1024 * 1024);
    // Verify that each load path reaches the same hull, including small
    // mounted fittings. A cycle would leave free-floating parts after loss.
    for (const component of components) {
      let next = component;
      const seen = new Set<string>();
      while (next.part !== "hull") {
        if (seen.has(next.part)) throw Error("Cyclic mount: " + next.part);
        seen.add(next.part);
        const parent = index.get(next.supports?.[0] ?? "");
        if (!parent) throw Error("No load path: " + next.part);
        next = parent;
      }
    }
    const off = await inspect({ ...values, destructible: false });
    expect("fracture" in off).toBe(false);
    expect(fingerprint(off.meshes)).toBe(fingerprint(meshes));
    if (lod === "far") {
      expect([...owners].some((id) => id.includes("."))).toBe(false);
    } else {
      const pane = profile(fracture, "bridgeDeck.bridge.visor.bay.0.pane");
      expect(pane.breakaway).toBe(true);
      expect(pane.supports).toEqual(["starboardPod"]);
      expect(pane.thickness).toBeLessThan(profile(fracture, "forebay.deck.base").thickness);
      expect(profile(fracture, "aftbay.gate.field").toughness).toBeLessThan(pane.toughness);
      expect(pane.toughness).toBeLessThan(profile(fracture, "aftbay.deck.base").toughness);
    }
  },
  30000,
);

it("keeps the two pylon and shutter chains distinct; structural edits affect only matching stock", async () => {
  const [short, long, painted] = await Promise.all([
    inspect({ destructible: true, length: 850, doorRibs: 6, lod: "mid" }),
    inspect({ destructible: true, length: 1450, doorRibs: 48, lod: "mid" }),
    inspect({
      destructible: true,
      length: 850,
      doorRibs: 6,
      lod: "mid",
      livery: "scarlet",
      runningLights: false,
      seed: 211,
    }),
  ]);
  expect(short.fracture).toEqual(painted.fracture);
  const part = (id: string) => profile(short.fracture, id);
  expect(short.fracture?.scale).toBe(850);
  expect(long.fracture?.scale).toBe(1450);
  expect(profile(long.fracture, "hull").thickness / part("hull").thickness).toBeCloseTo(
    1450 / 850,
    6,
  );
  expect(part("hull").toughness).toBe(profile(long.fracture, "hull").toughness);
  expect(part("engines").roughness).toBeGreaterThan(part("hull").roughness);
  expect(part("engines").breakaway).not.toBe(true);
  for (const side of ["port", "starboard"]) {
    expect(part(side + "Pod").supports).toEqual([side + "Pylon"]);
    expect(part(side + "Visor").supports).toEqual([side + "Pod"]);
    expect(part(side + "Visor").toughness).toBeLessThan(part(side + "Pod").toughness);
    expect(part(side + "Ribs").supports).toEqual([side + "Leaf"]);
    expect(part(side + "Leaf").toughness).toBeLessThan(
      profile(long.fracture, side + "Leaf").toughness,
    );
    expect(part(side + "Ribs").thickness).toBeLessThan(part(side + "Wing").thickness);
  }
}, 30000);

it("cuts the live Gallery refit, picks through the opening and releases only the mounted bridge", async () => {
  const registry = await discoverWardrobe(
    discover({
      "./star-wars/gallery.ts": () => Promise.resolve({ default: [venatorInspectionCard] }),
    }),
    {},
  );
  const key = "star-wars/venator";
  const preset = registry.builders.get(key)?.presets[0];
  if (!preset) throw Error("Missing registered carrier");
  const values = { ...preset.values, includeInteriors: true, destructible: true };
  const model = await buildPreview(registry, key, { key, values, outfit: [] });
  expect(measure(model).triangles).toBeGreaterThan(80000);
  const original = fingerprint(model.meshes);
  const session = createGalleryDamageSession(model);
  // Fixed probes in the default carrier's local frame, not the centroid
  // of a triangle fetched from the mesh under test.
  function below(x: number, z: number) {
    const hit = session.pick([x, 400, z], [0, -1, 0]);
    if (!hit) throw Error("No surface under probe");
    return hit;
  }
  const first = below(80, 44);
  expect(first.part).toBe("starboardWing");
  const breach = session.impact(first, 0.88, 1.25);
  expect(breach.debris.length).toBeGreaterThan(0);
  expect(breach.changed.length).toBeLessThan(model.meshes.length);
  const lower = below(80, 44);
  expect(lower.distance).toBeGreaterThan(first.distance + 40);
  expect(session.impact(lower, 0.88, 1.25).removed).toBeGreaterThan(0);

  const pod = below(25, -184);
  expect(pod.part).toBe("starboardPod");
  const release = session.impact(pod, 0.88, 1.25);
  expect(release.removed).toBeGreaterThan(0);
  expect(below(25, -184).part).toBe("starboardPylon");
  expect(below(-30, -190).part).toBe("portPod");
  expect(
    session.meshes.some((m) => m.surfaces?.some((r) => r.part.startsWith("bridgeDeck."))),
  ).toBe(false);
  for (const { mesh } of release.changed) {
    expect(mesh.positions.every(Number.isFinite)).toBe(true);
    expect(mesh.indices.every((i) => 3 * i < mesh.positions.length)).toBe(true);
    if (mesh.surfaceMap) expect(mesh.surfaceMap.uv.length * 3).toBe(mesh.positions.length * 2);
  }
  expect(fingerprint(model.meshes)).toBe(original);
  expect(fingerprint(session.meshes)).not.toBe(original);
  expect(createGalleryDamageSession(model).pick([80, 400, 44], [0, -1, 0])).toEqual(first);
}, 30000);
