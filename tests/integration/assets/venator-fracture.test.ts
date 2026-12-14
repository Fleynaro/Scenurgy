import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { FractureRecipe, GalleryMesh } from "@scenurgy/asset-sdk";
import {
  buildVenatorInspection as inspect,
  venatorInspectionCard,
} from "@scenurgy/star-wars-pack/levels/venator/installation";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import { blocked } from "./triangle-contact-fixture";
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

it("reads all four earlier generations of Venator settings without silently enabling a simulation", async () => {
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
  expect(settings(refit)).toEqual({
    ...refit,
    destructible: false,
    frameDensity: 0,
    compartments: true,
  });
  const live = { ...refit, destructible: true };
  expect(settings(live)).toEqual({ ...live, frameDensity: 0, compartments: true });
  const framed = { ...live, frameDensity: 65 };
  expect(settings(framed)).toEqual({ ...framed, compartments: true });
  const stripped = { ...framed, compartments: false };
  expect(settings(stripped)).toEqual(stripped);
  await expect(inspect({ compartments: "true" })).rejects.toThrow();
  expect(() => settings({ ...live, destructible: 1 })).toThrow();
  await expect(inspect({ destructible: "false" })).rejects.toThrow();
  expect(item.presets.every(({ values }) => values.destructible === false)).toBe(true);
});

it("adds no render buffers or triangles and omits all fracture data by default", async () => {
  const ordinary = await inspect();
  const enabled = await inspect({ destructible: true, compartments: false });
  expect("fracture" in ordinary).toBe(false);
  expect("Fracture components" in ordinary.facts).toBe(false);
  expect(ordinary.facts["Mounted rooms"]).toBe(0);
  expect(enabled.facts["Mounted rooms"]).toBe(0);
  expect(ordinary.facts).toMatchObject({ Triangles: 42010, Draws: 73 });
  expect(enabled.facts).toMatchObject(ordinary.facts);
  expect(fingerprint(ordinary.meshes)).toBe(fingerprint(enabled.meshes));
  expect(enabled.fracture?.components.length).toBe(30);
  expect(Buffer.byteLength(JSON.stringify(enabled.fracture))).toBeLessThan(4480);
}, 30000);

it.each(["near", "mid", "far"])(
  "covers every actual merged surface exactly once at %s without phantom room supports",
  async (lod) => {
    const values = {
      includeInteriors: true,
      compartments: false,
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
        ({ part, thickness, roughness, toughness, dent = 0, supports }) =>
          part.length <= 512 &&
          thickness > 0 &&
          thickness < fracture.scale * 0.02 &&
          dent >= 0 &&
          dent <= 1 &&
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
      expect(pane.dent ?? 0).toBe(0);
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
  const give = (id: string) => part(id).dent ?? 0;
  expect(give("hull")).toBeGreaterThan(give("keel"));
  for (const side of ["port", "starboard"]) {
    expect(part(side + "Pod").supports).toEqual([side + "Pylon"]);
    expect(part(side + "Visor").supports).toEqual([side + "Pod"]);
    expect(part(side + "Visor").toughness).toBeLessThan(part(side + "Pod").toughness);
    expect(part(side + "Roll").supports).toEqual([side + "Leaf"]);
    expect(part(side + "Ribs").supports).toEqual([side + "Leaf"]);
    expect(give(side + "Visor")).toBe(0);
    expect(give(side + "Wing")).toBeGreaterThan(give("hull"));
    expect(give(side + "Ribs")).toBeGreaterThan(0);
    expect(give(side + "Ribs")).toBeLessThan(give(side + "Leaf"));
    expect(give(side + "Leaf")).toBeGreaterThan(profile(long.fracture, side + "Leaf").dent ?? 0);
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

it("keeps zero-density geometry and damage payloads identical to the original inspection", async () => {
  const original = await inspect({ destructible: true });
  const zero = await inspect({ destructible: true, frameDensity: 0 });
  expect(zero.fracture).toEqual(original.fracture);
  expect(zero.facts).toEqual(original.facts);
  expect("Frame triangles" in zero.facts).toBe(false);
  expect(fingerprint(zero.meshes)).toBe(fingerprint(original.meshes));
  for (const value of [-1, 3.5, 101])
    await expect(inspect({ frameDensity: value })).rejects.toThrow();
}, 30000);

it.each([
  ["near", 7200, 3],
  ["mid", 2600, 2],
  ["far", 700, 1],
] as const)(
  "retains real supported members within %s budgets and clear of both hangars",
  async (lod, maxFaces, maxDraws) => {
    let previous = new Set<string>();
    let count = 0;
    for (const frameDensity of [1, 65, 100]) {
      const model = await inspect({
        frameDensity,
        lod,
        length: 1000,
        beam: 100,
        bayOpening: 100,
        destructible: true,
        includeInteriors: frameDensity === 100,
      });
      const stock = model.meshes.filter((m) => m.part === "venatorFrame");
      const faces = stock.reduce((sum, m) => sum + m.indices.length / 3, 0);
      expect(stock.length).toBeGreaterThan(0);
      expect(stock.length).toBeLessThanOrEqual(maxDraws);
      expect(faces).toEqual(model.facts["Frame triangles"]);
      expect(faces).toBeGreaterThanOrEqual(count);
      expect(faces).toBeLessThanOrEqual(maxFaces);
      const names = stock.flatMap((m) => m.surfaces?.map((s) => s.part) ?? []);
      const current = new Set(names);
      expect(current.size).toBeGreaterThan(0);
      expect(current.size).toEqual(names.length);
      expect([...previous].every((id) => current.has(id))).toBe(true);
      const structural = model.fracture?.components.filter((c) =>
        c.part.startsWith("venatorFrame."),
      );
      expect(structural?.length).toBe(current.size);
      expect(
        structural?.every(
          (c) =>
            current.has(c.part) &&
            c.supports?.length === 1 &&
            c.supports[0] === c.part.split(".")[1],
        ),
      ).toBe(true);
      // Probe actual stock from the flight deck and the broadside gallery,
      // including both corners of the clear bay and the full waist opening.
      for (const x of [-25, 0, 25]) {
        expect(blocked(stock, [x, -8, 218], [0, 0, 1], 200)).toBe(false);
        expect(blocked(stock, [x, 21, 218], [0, 1, 0], 29)).toBe(false);
      }
      for (const z of [-150, -119, -88]) {
        expect(blocked(stock, [0, 1, z], [1, 0, 0], 125)).toBe(false);
      }
      previous = current;
      count = faces;
    }
  },
  30000,
);

it("exposes an existing lower rib through a cut, then cuts the rib itself", async () => {
  const preview = await inspect({ frameDensity: 65 });
  const live = await inspect({ frameDensity: 65, destructible: true, compartments: false });
  expect("fracture" in preview).toBe(false);
  expect(fingerprint(preview.meshes)).toBe(fingerprint(live.meshes));
  const session = createGalleryDamageSession(live);
  const probe = () => session.pick([80, 400, 44], [0, -1, 0]);
  const skin = probe();
  if (!skin) throw Error("No hull surface");
  expect(skin.part).toBe("starboardWing");
  session.impact(skin, 0.88, 1.25);
  const rib = probe();
  if (!rib) throw Error("Missing structure behind breach");
  expect(rib.part).toBe("venatorFrame.starboardWing.0.lower");
  expect(rib.distance).toBeGreaterThan(skin.distance + 40);
  expect(profile(live.fracture, rib.part).supports).toEqual(["starboardWing"]);
  const give = (id: string) => profile(live.fracture, id).dent ?? 0;
  expect(give(rib.part)).toBeLessThan(give("starboardWing"));
  expect(give(rib.part)).toBeLessThan(give("venatorFrame.starboardWing.-2.service"));
  const repeated = session.impact(rib, 0.88, 1.25);
  expect(repeated.changed.some(({ mesh }) => mesh.part === "venatorFrame")).toBe(true);
  expect(probe()?.part).not.toBe(rib.part);
}, 30000);

// The three probes below use fixed local-space rays, independent of
// profile declarations and of which triangles happen to cover their tips.
it("presses the actual exterior sheet inward, then cuts through that revised sheet", async () => {
  const model = await inspect({ destructible: true, frameDensity: 65 });
  const original = fingerprint(model.meshes);
  const session = createGalleryDamageSession(model);
  const above = (x: number, z: number) => {
    const hit = session.pick([x, 400, z], [0, -1, 0]);
    if (!hit) throw Error("Missing test surface under witness ray");
    return hit;
  };
  const centre = above(80, 44);
  expect(centre.part).toBe("starboardWing");
  const sample = () => [above(80, 44), above(80, 70), above(-80, 44)] as const;
  const before = sample();
  const change = session.deform(centre, 0.65, 1);
  expect(change.removed).toBe(0);
  expect(change.debris).toEqual([]);
  expect(change.changed.some((row) => row.index === centre.mesh)).toBe(true);
  expect(change.changed.length).toBeLessThan(model.meshes.length);
  expect(session.meshes.length).toBe(model.meshes.length);
  // A dent is neither a decal above the shell nor a hole through to the
  // lower skin. The entire witness line still intersects the same wing.
  const after = sample();
  const depth = after[0].distance - before[0].distance;
  expect(after[0].part).toEqual(centre.part);
  expect(depth).toBeGreaterThan(change.radius * 0.02);
  expect(depth).toBeLessThan(change.radius * 0.6);
  expect(after[1].part).toEqual(centre.part);
  expect(after[1].distance).toBeGreaterThan(before[1].distance);
  expect(after[1].distance - before[1].distance).toBeLessThan(depth);
  expect(after[2].distance).toBeCloseTo(before[2].distance, 4);
  expect(session.impact(after[0], 0.88, 1.25).removed).toBeGreaterThan(0);
  // The tear can reveal a deeper rib or continue through the opposite
  // skin. Neither a stale surface nor a synthetic cap may mask the cut.
  expect(session.pick([80, 400, 44], [0, -1, 0], after[0].distance + 10)).toBeUndefined();
  expect(fingerprint(model.meshes)).toBe(original);
}, 30000);

it("changes contact area independently of strength on a continuous portion of the carrier", async () => {
  const model = await inspect({ destructible: true });
  function press(strength: number, area: number) {
    const session = createGalleryDamageSession(model);
    const sample = (x: number) => {
      const hit = session.pick([x, 400, -49], [0, -1, 0]);
      if (!hit) throw Error("No plate under the initial view");
      return hit;
    };
    const hit = sample(-34),
      edge = sample(17);
    expect(hit.part).toBe("hull");
    const change = session.deform(hit, strength, area);
    const indented = sample(-34);
    expect(indented.part).toBe("hull");
    return {
      radius: change.radius,
      depth: indented.distance - hit.distance,
      shoulder: sample(17).distance - edge.distance,
    };
  }
  const small = press(0.65, 0.25);
  const wide = press(0.65, 1);
  const stronger = press(0.95, 1);
  expect(wide.radius).toBeCloseTo(2 * small.radius, 5);
  expect(small.shoulder).toBeCloseTo(0, 3);
  expect(wide.shoulder).toBeGreaterThan(0.01);
  expect(stronger.radius).toEqual(wide.radius);
  expect(stronger.depth).toBeGreaterThan(wide.depth);
}, 30000);

// The Gallery worker can add small new draws, but must never have to
// retransmit or re-index a previous model to arm a flight session.
it.each([
  ["near", 10500, 5],
  ["mid", 1750, 2],
  ["far", 350, 1],
] as const)(
  "appends only the real compartment drawings at %s and leaves the fitted bays clear",
  async (lod, triangles, draws) => {
    for (const frameDensity of [0, 100]) {
      const settings = {
        lod,
        length: 1000,
        beam: 100,
        ventralRecess: 14,
        frameDensity,
        includeInteriors: frameDensity === 100,
        bayOpening: 100,
      };
      const idle = await inspect(settings);
      const live = await inspect({ ...settings, destructible: true });
      expect("Compartment triangles" in idle.facts).toBe(false);
      expect(fingerprint(live.meshes.slice(0, idle.meshes.length))).toBe(fingerprint(idle.meshes));
      const annex = live.meshes.slice(idle.meshes.length);
      expect(annex.length).toBeGreaterThan(0);
      expect(annex.length).toBeLessThanOrEqual(draws);
      expect(annex.every((m) => m.part === "venatorCompartment")).toBe(true);
      const faces = annex.reduce((n, m) => n + m.indices.length / 3, 0);
      expect(faces).toBeLessThanOrEqual(triangles);
      expect(faces).toBe(live.facts["Compartment triangles"]);
      const owners = annex.flatMap((m) => m.surfaces?.map((s) => s.part) ?? []);
      expect(new Set(owners).size).toBe(owners.length);
      const recipe = live.fracture;
      if (!recipe) throw Error("No live compartment stock");
      const index = new Map(recipe.components.map((row) => [row.part, row]));
      expect(index.get("hull")?.structure).toBe("root");
      expect(index.get("starboardWing")?.structure).toBe("carrier");
      // No decorative beam or lamp may form a second attachment path
      // across damage. Every compartment must ultimately reach its own hull.
      for (const id of owners) {
        const owner = index.get(id);
        if (!owner || owner.structure || !owner.supports) throw Error("Unbound cabin part: " + id);
        let next = owner;
        for (let depth = 0; depth < 4 && !next.structure; depth++) {
          const support = index.get(next.supports?.[0] ?? "");
          if (!support) throw Error("Missing support on " + id);
          next = support;
        }
        expect(next.part).toBe(id.split(".")[1]);
      }
      expect(Buffer.byteLength(JSON.stringify(recipe))).toBeLessThan(1200 * 1024);
      for (const x of [-25, 0, 25]) {
        expect(blocked(annex, [x, 2, 218], [0, 0, 1], 200)).toBe(false);
        expect(blocked(annex, [x, 20, 218], [0, 1, 0], 29)).toBe(false);
      }
      for (const z of [-150, -119, -88]) {
        expect(blocked(annex, [80, 1, z], [1, 0, 0], 40)).toBe(false);
        expect(blocked(annex, [-80, 1, z], [1, 0, 0], 40)).toBe(false);
      }
    }
  },
  30000,
);

it("has a continuous corridor with true side doorways, overhead lintels and multiple occupied decks", async () => {
  const model = await inspect({ destructible: true, length: 1000, beam: 100 });
  const annex = model.meshes.filter((mesh) => mesh.part === "venatorCompartment");
  for (const y of [-18, -6, 6, 18, 30]) {
    expect(blocked(annex, [0, y, -64], [0, 1, 0], 0.4)).toBe(true);
    expect(blocked(annex, [0, y + 3, -143], [0, 0, 1], 155)).toBe(false);
    expect(blocked(annex, [0, y + 3, -61.4], [1, 0, 0], 10)).toBe(false);
    expect(blocked(annex, [0, y + 3, -72], [1, 0, 0], 10)).toBe(true);
    expect(blocked(annex, [0, y + 9, -61.4], [1, 0, 0], 10)).toBe(true);
  }
  expect(
    annex
      .filter((m) => m.emission)
      .every((m) => m.surfaces?.every((s) => s.part.endsWith(".lamp"))),
  ).toBe(true);
  expect(annex.some((m) => m.emission)).toBe(true);
  const unlit = await inspect({ destructible: true, runningLights: false });
  expect(unlit.meshes.some((m) => m.part === "venatorCompartment" && m.emission)).toBe(false);
}, 30000);

it("reveals a pre-existing deck beneath the tower, then reaches farther inside the same opening", async () => {
  const model = await inspect({ destructible: true });
  const sim = createGalleryDamageSession(model);
  const through = () => sim.pick([-4, 400, -64], [0, -1, 0]);
  const top = through();
  if (!top) throw Error("No tower above spine");
  expect(top.part).toBe("bridge");
  sim.impact(top, 0.85, 1.2);
  const inside = through();
  if (!inside) throw Error("Empty section");
  expect(inside.part).toMatch(/^venatorCompartment\.hull\./);
  expect(inside.distance).toBeGreaterThan(top.distance + 35);
  expect(profile(model.fracture, inside.part).supports).toEqual(["hull"]);
  const cut = sim.impact(inside, 0.86, 0.65);
  expect(cut.changed.some(({ mesh }) => mesh.part === "venatorCompartment")).toBe(true);
  expect(through()?.part).not.toBe(inside.part);
}, 30000);

it("releases one real multipart bow only when a cut severs it from the main carrier", async () => {
  const model = await inspect({ destructible: true });
  const idle = fingerprint(model.meshes);
  const moderate = createGalleryDamageSession(model);
  const central = moderate.pick([-34, 400, -49], [0, -1, 0]);
  if (!central) throw Error("Cannot probe the ordinary centre deck hit");
  expect(moderate.impact(central, 0.85, 1.3).detached ?? []).toEqual([]);

  const flight = createGalleryDamageSession(model);
  const strike = flight.pick([0, 400, 365], [0, -1, 0]);
  if (!strike) throw Error("Cannot probe the bow separation line");
  const intact = flight.pick([0, 400, 500], [0, -1, 0]);
  expect(intact).toBeDefined();
  const result = flight.impact(strike, 1, 2);
  expect(result.detached).toHaveLength(1);
  const bow = result.detached?.[0];
  if (!bow) throw Error("The severed bow is missing");
  expect(bow.position[2]).toBeGreaterThan(365);
  expect(bow.velocity[2]).toBeGreaterThan(0);
  expect(new Set(bow.meshes.map(({ material }) => material)).size).toBeGreaterThan(3);
  expect(bow.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0)).toBeGreaterThan(1_500);
  expect(flight.pick([0, 400, 500], [0, -1, 0])).toBeUndefined();
  expect(fingerprint(model.meshes)).toBe(idle);
}, 30000);
