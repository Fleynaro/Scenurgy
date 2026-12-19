import { expect, it } from "vitest";
import {
  buildVenatorInspection,
  installRoom,
  venatorInspectionCard,
} from "@scenurgy/star-wars-pack/levels/venator/installation";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { blocked } from "./triangle-contact-fixture";

it("mounts owned triangle and material streams using actual rig-independent transforms", () => {
  const a = Math.sqrt(1 / 3),
    mesh: GalleryMesh = {
      part: "leaf",
      material: "steel",
      color: [0.1, 0.2, 0.3],
      positions: new Float32Array([0, 0, 0, 1, 1, 0, 0, 1, 1]),
      normals: new Float32Array([a, -a, a, a, -a, a, a, -a, a]),
      indices: new Uint16Array([0, 1, 2]),
      surfaces: [{ slot: parseLocalId("port", ""), part: "leaf", firstIndex: 0, indexCount: 3 }],
    };
  const [output] = installRoom([mesh], "aftbay", {
    pose: {
      position: [21, 16, -13],
      rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2],
    },
    localScale: [2, 3, 4],
  });
  if (!output?.normals) throw Error("Missing installed mesh");
  expect([...output.positions]).toEqual([21, 16, -13, 21, 19, -15, 25, 19, -13]);
  const [x, y, z] = output.normals;
  expect(Math.hypot(Number(x), Number(y), Number(z))).toBeCloseTo(1, 6);
  expect(3 * Number(y) - 2 * Number(z)).toBeCloseTo(0, 6);
  expect(4 * Number(x) + 3 * Number(y)).toBeCloseTo(0, 6);
  expect(output.indices).toBe(mesh.indices);
  expect(output.color).toBe(mesh.color);
  expect(output.part).toBe("aftbay.leaf");
  expect(output.surfaces?.[0]).toEqual({
    slot: "aftbay.port",
    part: "aftbay.leaf",
    firstIndex: 0,
    indexCount: 3,
  });
  expect(mesh.positions[3]).toBe(1);
  expect(mesh.part).toBe("leaf");
});

it("keeps both side hangars at every LOD; only optional decks and their cameras switch off", async () => {
  const all = await buildVenatorInspection({
    length: 1060,
    beam: 107,
    bridgeHeight: 112,
    lod: "mid",
    includeInteriors: true,
    bayOpening: 57,
  });
  expect(all.facts["Mounted rooms"]).toBe(5);
  const cameras = all.cameraLocations ?? [];
  expect(cameras.map((camera) => camera.id)).toEqual([
    "forebay",
    "aftbay",
    "aftbay-approach",
    "aftbay-context",
    "portAftbay",
    "portAftbay-approach",
    "portAftbay-context",
    "bridgeDeck",
    "bridgeDeck-bow",
    "bridgeDeck-exterior",
    "portBridgeDeck",
    "portBridgeDeck-bow",
  ]);
  for (const { id, eye, target, owners } of cameras) {
    const [prefix] = id.split("-");
    if (!prefix) throw Error("Missing mounted room owner");
    const parts = all.meshes
      .filter((mesh) => mesh.part.startsWith(prefix + "."))
      .flatMap((mesh) => mesh.surfaces?.map((range) => range.part) ?? []);
    expect(owners).toHaveLength(1);
    expect(parts).toContain(owners[0]);
    expect(eye.every(Number.isFinite) && target.every(Number.isFinite)).toBe(true);
    // Side rooms have opposite outward directions; the approach and context
    // views look back into their respective openings from outside the hull.
    const lateral = /^(aftbay|portAftbay)/u.test(id);
    const bearing = id.startsWith("portAftbay") ? -1 : 1;
    const axis = lateral ? 0 : 2;
    const looksIn = (lateral && id.includes("-")) || id.endsWith("-exterior");
    expect((target[axis] - eye[axis]) * bearing * (looksIn ? -1 : 1)).toBeGreaterThan(0);
  }
  const mounted = all.meshes.filter((m) =>
    /^(forebay|aftbay|portAftbay|bridgeDeck|portBridgeDeck)\./.test(m.part),
  );
  for (const prefix of ["forebay", "aftbay", "portAftbay", "bridgeDeck", "portBridgeDeck"])
    expect(mounted.some((m) => m.part.startsWith(prefix + ".") && m.indices.length > 0)).toBe(true);
  const [plain, far, bareFar] = await Promise.all([
    buildVenatorInspection({ lod: "mid", includeInteriors: false, bayOpening: 57 }),
    buildVenatorInspection({ lod: "far", includeInteriors: true, bayOpening: 57 }),
    buildVenatorInspection({ lod: "far", includeInteriors: false, bayOpening: 57 }),
  ]);
  expect(plain.facts["Mounted rooms"]).toBe(2);
  expect(far.facts["Mounted rooms"]).toBe(2);
  for (const ship of [plain, far]) {
    expect((ship.cameraLocations ?? []).map((c) => c.id)).toEqual([
      "aftbay",
      "aftbay-approach",
      "aftbay-context",
      "portAftbay",
      "portAftbay-approach",
      "portAftbay-context",
    ]);
    expect(
      ship.meshes.filter((m) => /^(forebay|bridgeDeck|portBridgeDeck)\./.test(m.part)),
    ).toHaveLength(0);
    for (const prefix of ["aftbay.", "portAftbay."])
      expect(ship.meshes.filter((m) => m.part.startsWith(prefix)).length).toBeGreaterThan(0);
  }
  expect(far.meshes).toEqual(bareFar.meshes);
  expect(far.facts.Triangles).toBeLessThan(Number(all.facts.Triangles));
  expect(venatorInspectionCard.presets[2]?.values.includeInteriors).toBe(true);
  expect(venatorInspectionCard.previousSettings?.[0]?.additions.includeInteriors).toBe(false);
}, 30000);

it("retains both side hangars on the actual space-sim drawing, without a gallery preset", async () => {
  const { default: drawing } = await import(
    "../../../asset-packs/star-wars/spacecraft/ships/venator/flight"
  );
  const card = await drawing.load();
  const ship = await card.build({ ...card.presets[0]?.values, lod: "far" });
  for (const prefix of ["aftbay", "portAftbay"])
    expect(
      ship.meshes.some((mesh) => mesh.surfaces?.some((r) => r.part === prefix + ".deck.base")),
    ).toBe(true);
  expect(
    ship.meshes.some((mesh) => mesh.surfaces?.some((r) => r.part.startsWith("bridgeDeck."))),
  ).toBe(false);
  for (const prefix of ["aftbay", "portAftbay"])
    expect(
      ship.meshes
        .filter((mesh) => mesh.nonSolid)
        .some((m) => m.surfaces?.every((r) => r.part === prefix + ".gate.field")),
    ).toBe(true);
});

it("looks through the installed dorsal and lateral mouths rather than through hull walls", async () => {
  const [open, closed] = await Promise.all([
    buildVenatorInspection({ length: 1000, lod: "mid", includeInteriors: true, bayOpening: 100 }),
    buildVenatorInspection({ length: 1000, lod: "mid", includeInteriors: true, bayOpening: 0 }),
  ]);
  // These are held-out points in reference ship metres from the documented
  // apertures, not sample points fetched from the occurrence pose under test.
  // Ignore intentional force-field glazing for the open lateral visual path.
  const opaque = (meshes: readonly GalleryMesh[]) =>
    meshes.filter((mesh) => !mesh.background && (mesh.opacity ?? 1) >= 0.93);
  const seen = opaque(open.meshes);
  for (const z of [201.4, 221.5, 256.1]) {
    expect(blocked(seen, [0.7, 25, z], [0, 1, 0], 18)).toBe(false);
    expect(blocked(opaque(closed.meshes), [0.7, 25, z], [0, 1, 0], 18)).toBe(true);
  }
  for (const z of [-127.1, -119.7, -108.3])
    expect(blocked(seen, [115, 12.33, z], [1, 0, 0], 4)).toBe(false);
  // The forward viewport is glazing, not a cosmetic dark hull plate.
  // At this theatre seat height the pane is the only visible obstruction.
  for (const id of ["bridgeDeck", "portBridgeDeck"] as const) {
    const eye = [id === "bridgeDeck" ? 24.12 : -23.88, 162.53, -146.62] as const;
    const glazing = open.meshes.filter(
      (mesh) => mesh.part.startsWith(id + ".") && (mesh.opacity ?? 1) < 0.93,
    );
    expect(blocked(glazing, eye, [0, 0, 1], 1.05)).toBe(true);
    expect(blocked(seen, eye, [0, 0, 1], 1.05)).toBe(false);
  }
  // A lower downward ray still terminates on the independently supplied deck.
  const deck = seen.filter((mesh) => mesh.part.startsWith("forebay."));
  expect(blocked(deck, [1.7, -9, 232.3], [0, -1, 0], 0.12)).toBe(true);
}, 30000);

it("keeps one continuous aperture on both waists with and without the mounted room", async () => {
  // Probe the middle as well as both sides of the old divider. Looking
  // through a missing wall would also pass; verify the sill, reveal back
  // and solid service run on either side as independent positive controls.
  for (const [lod, beam, length, includeInteriors] of [
    ["near", 100, 1137, false],
    ["mid", 90, 1351, false],
    ["far", 110, 850, true],
    ["near", 104, 1073, true],
  ] as const) {
    const ship = await buildVenatorInspection({ lod, beam, length, includeInteriors });
    const surfaces = ship.meshes.filter((m) => (m.opacity ?? 1) >= 0.93);
    const scale = length / 1000,
      transverse = (scale * beam) / 100;
    const ids = new Set(surfaces.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]));
    for (const s of [-1, 1]) {
      const side = s < 0 ? "port" : "starboard";
      expect(ids.has(side + "Guides")).toBe(true);
      expect(ids.has(side + "ServiceBank")).toBe(true);
      expect(ids.has(s < 0 ? "portWaistFrame" : "waistFrame")).toBe(true);
      // Heights relative to the independently measured midpoint of the
      // raised edge and unchanged belly in the 1000 m drawing.
      const centre = (35.86624203821656 - 14) / 2;
      const hit = (x: number, z: number, radius: number, y = 0.73) =>
        blocked(
          surfaces,
          [s * x * transverse, (y + centre) * scale, z * scale],
          [1, 0, 0],
          radius * transverse,
        );
      for (const z of [-138.4, -120.4, -119, -117.6, -99.6])
        for (const y of [-5.3, 0, 5.2]) expect(hit(108, z, 12, y)).toBe(false);
      for (const z of [-151, -87]) expect(hit(116, z, 4)).toBe(true);
      // Same 18 m clear height, with a closed face immediately beyond
      // each edge. An omitted or doubled lower/upper strip fails here.
      for (const sign of [-1, 1]) {
        // The installed room has its own 0.4 m metal trim at the seal.
        expect(hit(116, -119, 4, sign * 8.5)).toBe(false);
        expect(hit(116, -119, 4, sign * 9.57)).toBe(true);
        expect(hit(116, -119, 4, sign * 15)).toBe(true);
      }
      expect(hit(93, -119, 0.7)).toBe(false);
      // Long, held-out samples span the exterior recess, former false back
      // and occupied room. A hole without a floor or bulkhead must also fail.
      for (const z of [-131.1, -119.4, -107.7])
        for (const y of [-3.4, 0.6, 3.2]) expect(hit(94, z, 32, y)).toBe(false);
      const bay = s < 0 ? "portAftbay" : "aftbay";
      const deck = ship.meshes.filter((m) => m.part.startsWith(bay + "."));
      const field = deck.filter((m) => m.surfaces?.some((r) => r.part === bay + ".gate.field"));
      expect(field).toHaveLength(1);
      expect(field[0]?.nonSolid).toBe(true);
      const physical = ship.meshes.filter((m) => !m.background && !m.nonSolid);
      expect(
        blocked(
          physical,
          [s * 94 * transverse, (centre + 1.4) * scale, -119.4 * scale],
          [1, 0, 0],
          32 * transverse,
        ),
      ).toBe(false);
      expect(hit(41, -108.2, 1.7)).toBe(true);
      expect(
        blocked(
          deck,
          [s * 78 * transverse, (centre - 9) * scale, -119 * scale],
          [0, 1, 0],
          0.15 * scale,
        ),
      ).toBe(true);
      expect(
        blocked(deck, [s * 78 * transverse, -9 * scale, -119 * scale], [0, 1, 0], 0.15 * scale),
      ).toBe(false);
    }
  }
}, 30000);

it("keeps cladding batched and bounded at maximum panel and shutter density", async () => {
  // Explicit caps below the SDK lease prevent silently turning a surface
  // improvement into a second high-poly room or one draw per light.
  for (const [lod, cap, draws] of [
    ["near", 44000, 74],
    ["mid", 13000, 41],
    ["far", 4700, 26],
  ] as const) {
    const input = {
      lod,
      seed: 37091,
      panelDensity: 100,
      doorRibs: 48,
      bayOpening: 73,
      runningLights: false,
    };
    const { meshes: complete } = await buildVenatorInspection(input);
    // This budget belongs to ship cladding, not the separately budgeted room.
    const meshes = complete.filter(
      (m) => !/^(?:aftbay\.|portAftbay\.|sideGate|portSideGate)/u.test(m.part),
    );
    expect(meshes.length).toBeLessThanOrEqual(draws);
    expect(meshes.reduce((n, m) => n + m.indices.length / 3, 0)).toBeLessThan(cap);
    const guides = meshes.filter(
      (m) =>
        m.surfaces?.some((r) => r.part.endsWith("Guides") && r.slot.endsWith(".window")) ||
        (m.part.endsWith("Guides") && m.material.endsWith("-glass")),
    );
    expect(guides.length).toBeGreaterThan(0);
    expect(guides.every((m) => !m.emission)).toBe(true);
  }
}, 30000);
