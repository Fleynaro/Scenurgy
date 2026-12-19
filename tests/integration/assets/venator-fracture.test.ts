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
  });
  const live = { ...refit, destructible: true };
  expect(settings(live)).toEqual({ ...live, frameDensity: 0 });
  const framed = { ...live, frameDensity: 65 };
  expect(settings(framed)).toEqual({ ...framed });
  const stripped = { ...framed, compartments: false };
  expect(settings(stripped)).toEqual(framed);
  expect(settings({ ...stripped, compartments: true })).toEqual(framed);
  expect(() => settings({ ...stripped, compartments: "true" })).toThrow();
  expect(item.fields.map((f) => f.key)).not.toContain("compartments");
  await expect(inspect({ compartments: "true" })).rejects.toThrow();
  expect(() => settings({ ...live, destructible: 1 })).toThrow();
  await expect(inspect({ destructible: "false" })).rejects.toThrow();
  expect(item.presets.every(({ values }) => values.destructible === false)).toBe(true);
});

it("adds no render buffers or triangles and omits all fracture data by default", async () => {
  const ordinary = await inspect();
  const enabled = await inspect({ destructible: true });
  expect("fracture" in ordinary).toBe(false);
  expect("Fracture components" in ordinary.facts).toBe(false);
  expect(ordinary.facts["Mounted rooms"]).toBe(2);
  expect(enabled.facts["Mounted rooms"]).toBe(2);
  // Each earlier shallow apron is replaced by one full-depth room. The
  // paired bays share their plate recipes but each has its own owner ranges.
  for (const prefix of ["aftbay.", "portAftbay."]) {
    const bay = ordinary.meshes.filter((m) => m.part.startsWith(prefix));
    expect(bay).toHaveLength(13);
    expect(bay.reduce((n, m) => n + m.indices.length / 3, 0)).toBe(4966);
  }
  expect(enabled.facts).toMatchObject(ordinary.facts);
  expect(fingerprint(ordinary.meshes)).toBe(fingerprint(enabled.meshes));
  const recipe = enabled.fracture;
  if (!recipe) throw Error("Missing Venator response");
  const shoulder = /^(port|starboard)(Turret|Light)[1-4]$/u;
  const additions = recipe.components.filter((item) => shoulder.test(item.part));
  const child = /^(port|starboard)Turret[1-4](Tilt|Slide)$/u;
  const nested = recipe.components.filter((item) => child.test(item.part));
  expect(nested).toHaveLength(16);
  for (const item of nested) {
    expect(item.supports).toEqual([
      item.part.endsWith("Tilt") ? item.part.slice(0, -4) : item.part.slice(0, -5) + "Tilt",
    ]);
  }
  const components = recipe.components.filter(
    (item) =>
      !/^(?:aftbay\.|portAftbay\.|sideGate|portSideGate)/u.test(item.part) &&
      !shoulder.test(item.part) &&
      !child.test(item.part),
  );
  // Keep the original 39-owner budget intact. Each rigid shoulder fitting
  // has its own small response and can only depend on the adjacent wing.
  expect(components).toHaveLength(39);
  const sideDoors = recipe.components.filter((c) => c.part.startsWith("sideGate"));
  expect(sideDoors).toHaveLength(4);
  expect(sideDoors.every((c) => c.supports?.[0] === "starboardWing")).toBe(true);
  const portDoors = recipe.components.filter((c) => c.part.startsWith("portSideGate"));
  expect(portDoors).toHaveLength(4);
  expect(portDoors.every((c) => c.supports?.[0] === "portWing")).toBe(true);
  expect(Buffer.byteLength(JSON.stringify({ ...recipe, components }))).toBeLessThan(6700);
  expect(additions).toHaveLength(16);
  for (const item of additions) {
    expect(item.supports).toEqual([item.part.startsWith("port") ? "portWing" : "starboardWing"]);
    expect(Buffer.byteLength(JSON.stringify(item))).toBeLessThan(180);
  }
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
    const owners = new Set(
      meshes
        .filter((m) => !m.nonSolid && !m.fractureStatic && !m.background)
        .flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]),
    );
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
    // Keep the original hull/hangars bounded independently of the two new
    // optional installations. Each full owner table is capped, and so is
    // their aggregate; no contact or pick range is omitted to pass.
    const bytes = (table: unknown) => Buffer.byteLength(JSON.stringify(table));
    const inPort = (part: string) => part.startsWith("portBridgeDeck.");
    const inStarboard = (part: string) => part.startsWith("bridgeDeck.");
    expect(
      bytes({
        ...fracture,
        components: components.filter(({ part }) => !inPort(part) && !inStarboard(part)),
      }),
    ).toBeLessThan(1024 * 1024);
    expect(bytes(components.filter(({ part }) => inPort(part)))).toBeLessThan(1280 * 1024);
    expect(bytes(components.filter(({ part }) => inStarboard(part)))).toBeLessThan(1280 * 1024);
    expect(bytes(fracture)).toBeLessThan(3 * 1024 * 1024);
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
      expect(
        [...owners]
          .filter((id) => id.includes("."))
          .every((id) => /^(aftbay|portAftbay)\./u.test(id)),
      ).toBe(true);
      expect(owners.has("aftbay.deck.base")).toBe(true);
      expect(owners.has("portAftbay.deck.base")).toBe(true);
    } else {
      const pane = profile(fracture, "bridgeDeck.bridge.shell.visor.centre.glass");
      const twinPane = profile(fracture, "portBridgeDeck.bridge.shell.visor.centre.glass");
      expect(pane.breakaway).toBe(true);
      expect(pane.dent ?? 0).toBe(0);
      expect(pane.supports).toEqual(["starboardPod"]);
      expect(twinPane.supports).toEqual(["portPod"]);
      expect(pane.thickness).toBeLessThan(profile(fracture, "forebay.deck.base").thickness);
      expect(index.has("aftbay.gate.field")).toBe(false);
      expect(index.has("portAftbay.gate.field")).toBe(false);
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
  expect(
    session.meshes.some((m) => m.surfaces?.some((r) => r.part.startsWith("portBridgeDeck."))),
  ).toBe(true);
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
  const live = await inspect({ frameDensity: 65, destructible: true });
  expect("fracture" in preview).toBe(false);
  expect(fingerprint(preview.meshes)).toBe(fingerprint(live.meshes));
  const session = createGalleryDamageSession(live);
  const probe = (x: number) => session.pick([x, 400, 44], [0, -1, 0]);
  const skin = probe(80);
  if (!skin) throw Error("No hull surface");
  expect(skin.part).toBe("starboardWing");
  session.impact(skin, 0.88, 1.25);
  // The flatter sheet leaves a sliver of the diagonal brace on the
  // centre ray. Check it as well as the continuous lower chord beside it.
  const brace = probe(80);
  expect(brace?.part).toBe("venatorFrame.starboardWing.0.outboard");
  expect(brace?.distance).toBeGreaterThan(skin.distance + 40);
  const rib = probe(86);
  if (!rib) throw Error("Missing structure behind breach");
  expect(rib.part).toBe("venatorFrame.starboardWing.0.lower");
  expect(rib.distance).toBeGreaterThan(skin.distance + 40);
  expect(profile(live.fracture, rib.part).supports).toEqual(["starboardWing"]);
  const give = (id: string) => profile(live.fracture, id).dent ?? 0;
  expect(give(rib.part)).toBeLessThan(give("starboardWing"));
  expect(give(rib.part)).toBeLessThan(give("venatorFrame.starboardWing.-2.service"));
  const repeated = session.impact(rib, 0.88, 1.25);
  expect(repeated.changed.some(({ mesh }) => mesh.part === "venatorFrame")).toBe(true);
  expect(probe(86)?.part).not.toBe(rib.part);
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

// Arming never installs hidden rooms or geometry. The indexed packet
// is byte-identical, including the full fitted modules when requested.
it.each(["near", "mid", "far"])(
  "activates a single exposed-stock draw at %s only after contact",
  async (lod) => {
    const opts = { lod, includeInteriors: true, bayOpening: 100 };
    const idle = await inspect(opts);
    const active = await inspect({ ...opts, destructible: true });
    expect(fingerprint(active.meshes)).toBe(fingerprint(idle.meshes));
    expect(active.fracture?.section?.pitch).toBeGreaterThan(0);
    expect(profile(active.fracture, "starboardWing").solid).toBe(true);
    expect(profile(active.fracture, "portVisor").solid).toBeUndefined();
    const s = createGalleryDamageSession(active);
    const fire = () => {
      const hit = s.pick([80, 400, 44], [0, -1, 0]);
      if (!hit) throw new Error("Section missed");
      return s.impact(hit, 0.88, 1.25);
    };
    fire();
    const index = active.meshes.length;
    expect(s.meshes.length).toBe(index + 1);
    const m = s.meshes[index];
    if (!m?.normals || !m.flow) throw new Error("Missing live section chart");
    expect(m.indices.length / 3).toBeLessThan(5000);
    expect(m.flow.length).toEqual(m.positions.length);
    expect(m.flow.every(Number.isFinite)).toBe(true);
    expect(m.emission).toBeUndefined();
    expect(m.detail?.kind).toBe("laminate");
    // Keep the actual uploaded section neutral even on mixed material cuts.
    // This is not a screenshot white balance: the intact paint must survive.
    const rgba = m.colors;
    if (!rgba || rgba.length !== (m.positions.length / 3) * 4) throw Error("Missing stock pigment");
    expect(
      rgba.every((v, i) => (i % 4 === 3 ? v === 1 : v === rgba[i - (i % 4)] && v > 0 && v < 1)),
    ).toBe(true);
    for (let i = 0; i < m.normals.length; i += 3) {
      const [x = 0, y = 0, z = 0] = m.normals.subarray(i, i + 3);
      if (Math.abs(Math.hypot(x, y, z) - 1) > 0.00001) throw Error("Malformed section normal");
    }
    // The next hit must come from the section, not a slab added to the
    // intact ship. With enough depth, the *second* contact passes through.
    expect(s.pick([80, 400, 44], [0, -1, 0])?.mesh).toEqual(index);
    expect(fire().removed).toBeGreaterThan(0);
    expect(s.pick([80, 400, 44], [0, -1, 0])).toBeUndefined();
    expect(s.meshes.length).toBe(index + 1);
    expect(fingerprint(active.meshes)).toBe(fingerprint(idle.meshes));
  },
  30000,
);

it("preserves the dorsal well and lateral entrances even when a cut reaches across them", async () => {
  const active = await inspect({
    destructible: true,
    includeInteriors: true,
    bayOpening: 100,
    length: 1000,
    beam: 100,
  });
  for (const [x, z] of [
    [30, 65],
    [50, -119],
  ] as const) {
    const session = createGalleryDamageSession(active);
    const hit = session.pick([x, 400, z], [0, -1, 0]);
    if (!hit) throw Error("Expected a roof");
    session.impact(hit, 0.95, 1.6);
    const section = session.meshes.slice(active.meshes.length);
    expect(section.length).toBe(1);
    for (const z of [35, 58, 77, 94]) {
      for (const x of [-17, -3, 9, 17])
        expect(blocked(section, [x, 3, z], [0, 1, 0], 42)).toBe(false);
    }
    for (const z of [-140, -118, -97]) {
      for (const sign of [-1, 1])
        for (const y of [3.5, 11, 18.4])
          expect(blocked(section, [sign * 94, y, z], [sign, 0, 0], 25)).toBe(false);
    }
  }
}, 30000);

// A recessed service belt also closes the volume between the two armour
// lips. The *far* wall from inside the model must never be the first thing
// visible beside a notch. This is deliberately nowhere near a hangar.
it.each(["near", "mid", "far"])(
  "joins the swept stern belt to the cut on both sides at %s",
  async (lod) => {
    const m = await inspect({ destructible: true, length: 1000, lod });
    for (const sign of [-1, 1]) {
      const s = createGalleryDamageSession(m);
      const hit = s.pick([sign * 148, 0, -440], [0, 0, 1]);
      if (!hit) throw Error("Missing sloped belt");
      expect(hit.part).toMatch(/ServiceBank$/u);
      expect(Math.abs(hit.normal[0])).toBeGreaterThan(0.35);
      expect(hit.point[2]).toBeLessThan(-348);
      s.impact(hit, 0.75, 1.1);
      const ray = (x: number, y: number) => s.pick([sign * x, y, -440], [0, 0, 1]);
      const center = ray(148, 0);
      if (!center) throw Error("Missing primary contact wall");
      expect(center.mesh).toBe(m.meshes.length);
      expect(center.point[2]).toBeGreaterThan(-340);
      // Across the taper and back out to intact plate. Even a single ray
      // through to the far edge of this wing would be a visible light leak.
      for (let x = 145.25; x < 209; x += 1.5)
        for (const y of [-6.7, 0.22, 6.5]) {
          const z = ray(x, y)?.point[2] ?? Infinity;
          if (z > -273)
            throw Error(`Open stern seam at ${String(sign * x)},${String(y)}: ${String(z)}`);
        }
      s.impact(center, 0.65, 1);
      const second = ray(148, 0);
      expect(second?.mesh).toBe(m.meshes.length);
      expect(second?.distance).toBeGreaterThan(center.distance);
      expect(second?.point[2]).toBeLessThan(-260);
    }
  },
  30000,
);

it("keeps the recessed stock behind a departing lip instead of assigning loose wall triangles to it", async () => {
  const m = await inspect({ destructible: true });
  const s = createGalleryDamageSession(m);
  const first = s.pick([80, 400, 44], [0, -1, 0]);
  if (!first) throw Error("Missing upper shoulder");
  const change = s.impact(first, 0.88, 1.25);
  expect(change.detached?.length).toBeGreaterThan(0);
  // The triangular patches around this crease straddle hull, wing and
  // keel. Closest-centre assignment used to remove 184 surviving faces,
  // exposing intact bright underside at y ~ -41 through the fresh stock.
  // Independent views from the recess, not an owner-tag assertion.
  // Keep the original six sightlines fixed. The contact normal and
  // height changed with the upper plane, so the new expected stock Y is
  // independent of the point used to aim each ray.
  for (const [x, y, z, stockY] of [
    [56, -11, 43, -8],
    [55, -9, 42, -7],
    [54, -3, 28, -1],
    [58, -10, 54, -6],
    [52, -4, 58, -1],
    [44, 3, 61, 5],
  ] as const) {
    const depth = s.pick([109, 139, 148], [x - 109, y - 139, z - 148]);
    expect(depth?.mesh).toBe(m.meshes.length);
    expect(Math.abs((depth?.point[1] ?? Infinity) - stockY)).toBeLessThan(1);
  }
  const second = s.pick([80, 400, 44], [0, -1, 0]);
  if (!second) throw Error("Missing recess");
  s.impact(second, 0.88, 1.25);
  expect(s.pick([80, 400, 44], [0, -1, 0])).toBeUndefined();
}, 30000);

// The lower pylon and its optically separate command pod share a real edge
// at the neck. A side cut can remove that edge without consuming the foot.
// Pick the surviving roof from above, independently of semantic page counts.
it.each(["near", "mid", "far"])(
  "releases the whole starboard command pod after its neck is severed at %s",
  async (lod) => {
    const model = await inspect({ destructible: true, lod });
    const owners = (meshes: readonly GalleryMesh[], part: string) =>
      meshes.some((m) =>
        m.surfaces
          ? m.surfaces.some((r) => r.part === part && r.indexCount > 0)
          : m.part === part && m.indices.length > 0,
      );
    const side = [95, 118, -255] as const,
      inboard = [-1, 0, 0] as const;
    const below = [0, -1, 0] as const,
      starboard = [28, 400, -228] as const,
      port = [-28, 400, -228] as const;

    const intact = createGalleryDamageSession(model);
    const superficial = intact.pick(side, inboard);
    if (!superficial) throw Error("Missing pylon");
    expect(intact.pick(starboard, below)?.part).toBe("starboardPod");
    const restrained = intact.impact(superficial, 0.38);
    expect(restrained.detached?.some((p) => owners(p.meshes, "starboardPod"))).not.toBe(true);
    expect(intact.pick(starboard, below)?.part).toBe("starboardPod");

    const damaged = createGalleryDamageSession(model);
    const neck = damaged.pick(side, inboard);
    if (!neck) throw Error("Missing pylon");
    expect(neck.part).toBe("starboardPylon");
    const severed = damaged.impact(neck, 0.85, 1.3);
    // The pod doesn't just vanish: it is removed from picking and uploaded
    // as one detached body with an impulse that does not require gravity.
    const groups = severed.detached?.filter((p) => owners(p.meshes, "starboardPod")) ?? [];
    expect(groups).toHaveLength(1);
    expect(Math.hypot(...(groups[0]?.velocity ?? [0, 0, 0]))).toBeGreaterThan(0);
    expect(owners(damaged.meshes, "starboardPod")).toBe(false);
    expect(damaged.pick(starboard, below)?.part).not.toBe("starboardPod");
    expect(owners(damaged.meshes, "starboardPylon")).toBe(true);
    expect(damaged.pick(port, below)?.part).toBe("portPod");
    expect(severed.detached?.some((p) => owners(p.meshes, "portPod"))).toBe(false);
  },
  30000,
);

it.each(["near", "mid", "far"])(
  "separates the outer engine's aft shell without releasing the opposite drive at %s",
  async (lod) => {
    const model = await inspect({ destructible: true, lod });
    const session = createGalleryDamageSession(model);
    const target = "starboardOuterDrive",
      twin = "portOuterDrive";
    const count = (meshes: readonly GalleryMesh[], part: string) =>
      meshes.reduce(
        (total, mesh) =>
          total +
          (mesh.surfaces
            ? mesh.surfaces.reduce((n, r) => n + (r.part === part ? r.indexCount / 3 : 0), 0)
            : mesh.part === part
              ? mesh.indices.length / 3
              : 0),
        0,
      );
    const x = 107 * 1.137;
    const y = -4 * 1.137;
    const aft = [x, y, -550] as const,
      fore = [0, 0, 1] as const;
    expect(session.pick(aft, fore, 72)?.part).toBe(target);
    const impact = session.pick([123 * 1.137, 150, -391 * 1.137], [0, -1, 0]);
    if (!impact) throw Error("Missing starboard shaft");
    expect(impact.part).toBe(target);
    const edit = session.impact(impact, 0.83);
    const pieces = edit.detached?.filter((p) => count(p.meshes, target) > 0) ?? [];
    expect(pieces).toHaveLength(1);
    expect(Math.hypot(...(pieces[0]?.velocity ?? [0, 0, 0]))).toBeGreaterThan(0);
    expect(session.pick(aft, fore, 72)?.part).not.toBe(target);
    expect(count(session.meshes, target)).toBeLessThan(count(model.meshes, target) * 0.2);
    expect(count(session.meshes, twin)).toBe(count(model.meshes, twin));
    expect(edit.detached?.some((p) => count(p.meshes, twin) > 0)).toBe(false);
    expect(count(session.meshes, "starboardMainDrive")).toBeGreaterThan(0);
  },
  30000,
);

it.each(["near", "mid", "far"])(
  "releases a drive which the builder never marked as a support member at %s",
  async (lod) => {
    const model = await inspect({ destructible: true, lod });
    const recipe = model.fracture;
    if (!recipe) throw Error("Missing recipe");
    const target = "starboardOuterDrive";
    const session = createGalleryDamageSession({
      ...model,
      fracture: {
        ...recipe,
        components: recipe.components.map((part) => {
          if (part.part !== target) return part;
          // Exercise the actual same gallery model with the omitted setup that
          // previously left a bell floating. Do not move, join or replace a mesh.
          const { supports, structure, contactMount, ...plain } = part;
          expect(supports?.length).toBeGreaterThan(0);
          expect(structure).toBe("carrier");
          expect(contactMount).toBe(true);
          return plain;
        }),
      },
    });
    const nearAft = [107 * 1.137, -4 * 1.137, -550] as const,
      forward = [0, 0, 1] as const;
    const farAft = [-nearAft[0], nearAft[1], nearAft[2]] as const;
    expect(session.pick(nearAft, forward, 72)?.part).toBe(target);
    const hit = session.pick([123 * 1.137, 150, -391 * 1.137], [0, -1, 0]);
    if (!hit) throw Error("Missing shaft");
    expect(hit.part).toBe(target);
    const result = session.impact(hit, 0.83);
    const found = result.detached?.find((piece) =>
      piece.meshes.some(
        (mesh) => mesh.surfaces?.some((range) => range.part === target) ?? mesh.part === target,
      ),
    );
    expect(Math.hypot(...(found?.velocity ?? [0, 0, 0]))).toBeGreaterThan(0);
    expect(session.pick(nearAft, forward, 72)?.part).not.toBe(target);
    expect(session.pick(farAft, forward, 72)?.part).toBe("portOuterDrive");
  },
  30000,
);

it.each(["near", "mid", "far"])(
  "releases the isolated central stern beam without pulling the outer engine at %s",
  async (lod) => {
    const model = await inspect({ destructible: true, lod });
    const session = createGalleryDamageSession(model);
    const scale = 1.137,
      down = [0, -1, 0] as const;
    const beamRay = [0, 220, -465 * scale] as const;
    const engineRay = [-107 * scale, -4 * scale, -550] as const;
    const ahead = [0, 0, 1] as const;
    const intactBeam = session.pick(beamRay, down);
    if (!intactBeam || intactBeam.point[1] < 28) throw Error("Missing intact aft beam stock");
    const intactEngine = session.pick(engineRay, ahead, 72);
    expect(intactEngine?.part).toBe("portOuterDrive");

    const shallow = createGalleryDamageSession(model);
    const scratch = shallow.pick([0, 240, -367 * scale], down);
    if (!scratch) throw Error("Missing shallow-contact surface");
    shallow.impact(scratch, 0.32, 0.8);
    expect(shallow.pick(beamRay, down)?.part).toBe(intactBeam.part);

    // Dorsal hit ahead of the aft beam. Measuring several separate cross
    // sections independently confirmed the original cut already left a
    // continuous gap; the aft piece nonetheless stayed in the original draw.
    const hit = session.pick([0, 240, -367 * scale], down);
    if (!hit) throw Error("Missing stern cut surface");
    const edit = session.impact(hit, 0.92, 1.45);
    expect(session.pick(beamRay, down)).toBeUndefined();
    const hasOriginalBeam = (group: NonNullable<typeof edit.detached>[number]) =>
      group.meshes.some((m) => {
        const [dx, dy, dz] = group.position;
        for (let i = 0; i + 2 < m.positions.length; i += 3) {
          const x = dx + (m.positions[i] ?? Infinity),
            y = dy + (m.positions[i + 1] ?? Infinity),
            z = dz + (m.positions[i + 2] ?? Infinity);
          if (Math.abs(x) < 22 * scale && y > 23 * scale && z < -450 * scale) return true;
        }
        return false;
      });
    const beamPieces = edit.detached?.filter(hasOriginalBeam) ?? [];
    expect(beamPieces.length).toBeGreaterThan(0);
    expect(beamPieces.some((part) => Math.hypot(...part.velocity) > 0)).toBe(true);
    expect(session.pick(engineRay, ahead, 72)?.part).toBe("portOuterDrive");
  },
  30000,
);
