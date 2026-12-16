import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import { checkedGalleryValues, type GalleryModel } from "@scenurgy/asset-sdk";
import { decodeVaz2110, russiaManifest } from "@scenurgy/russia-pack";
import gallery from "@scenurgy/russia-pack/gallery";
import { vehicleChassis, compileVehicleDrive } from "@scenurgy/vehicles-pack/motion";
import { it, expect } from "vitest";
import { measure } from "../../../apps/client/gallery/catalog";
import { resolveRoadCard } from "../../../apps/client/games/drive/providers";
import { buildDriveVehicle } from "../../../apps/client/games/drive/vehicle";

const id = "russia/vaz-2110";
const card = resolveRoadCard(id);
if (!card.buildGeometry) throw Error("Missing Lada 110 family");
const build = card.buildGeometry.bind(card);
const stock = checkedGalleryValues(card, card.presets[0]?.values);

// Damage subdivides a pressed part into different substrates, e.g. the
// metal bonnet skin and its polymer lining. Count ALL of the native owner,
// without accidentally summing accessories such as bonnet.scoop.
const ranges = (m: GalleryModel["meshes"][number]) =>
  m.surfaces?.map(({ part, sourcePart, firstIndex, indexCount }) => ({
    part: sourcePart ?? part,
    firstIndex,
    indexCount,
  })) ?? [{ part: m.part, firstIndex: 0, indexCount: m.indices.length }];

// Inspect the emitted surfaces as well as the chassis metadata; a changed
// bumper return or a mirror specified by its centre would escape a rig check.
/** @param model - Live assembly. @param owner - Exact semantic part.
 * @param axis - Lateral, vertical or longitudinal. @returns Extremes in metres. */
function extent(model: GalleryModel, owner: string, axis: 0 | 1 | 2) {
  let lo = Infinity,
    hi = -Infinity;
  for (const mesh of model.meshes)
    for (const face of ranges(mesh))
      if (face.part === owner) {
        for (let i = face.firstIndex; i < face.firstIndex + face.indexCount; i++) {
          const v = mesh.indices[i];
          if (v === undefined) throw Error("Missing index");
          const x = mesh.positions[3 * v + axis];
          if (x === undefined || !Number.isFinite(x)) throw Error("Invalid vertex");
          lo = Math.min(lo, x);
          hi = Math.max(hi, x);
        }
      }
  if (lo > hi) throw Error("No geometry at " + owner);
  return { lo, hi };
}

it("installs a distinct provider, not one card per rear or a relabelled Samara", () => {
  expect(gallery.find((c) => c.id === "vaz-2110")?.fields).toEqual(card.fields);
  expect(russiaManifest.symbols.filter((s) => s.id === "russia:vaz2110")).toHaveLength(1);
  expect(() => decodeVaz2110({ bodyStyle: "liftback" })).toThrow();
  expect(() => decodeVaz2110({ offset: 16 })).toThrow();
  expect(() => decodeVaz2110({ diameter: 578 })).toThrow();
});

it.each(card.presets)(
  "keeps the wheelbase, envelope and live closures across LOD: $name",
  async ({ values }) => {
    let previous = Infinity;
    const wagon = values.bodyStyle === "wagon",
      sedan = values.bodyStyle === "sedan";
    const half = (wagon ? 4.285 : sedan ? 4.265 : 4.17) / 2;
    for (const lod of ["near", "mid", "far"]) {
      const model = await build(checkedGalleryValues(card, { ...values, lod }), {
        geometryQuality: "ultra",
      });
      const triangles = measure(model).triangles;
      expect(triangles).toBeLessThan(previous);
      previous = triangles;
      const rig = vehicleChassis(model),
        controls = model.mechanisms?.controls;
      if (!rig || !controls) throw Error("No running gear");
      expect(rig.seats).toHaveLength(4);
      expect(rig.seats.find((s) => s.steering)?.entryDoor).toBe("leftFrontDoor");
      expect(rig.deformation?.closures).toHaveLength(values.sideDoors === "two" ? 4 : 6);
      expect(rig.halfLength).toBeCloseTo(half, 6);
      expect(rig.halfWidth).toBeCloseTo(0.84, 6);
      expect(rig.height).toBeCloseTo((wagon ? 1.46 : 1.42) + Number(values.ride) / 1000, 6);
      expect(extent(model, "front", 2).hi).toBeCloseTo(half, 6);
      expect(extent(model, "rear", 2).lo).toBeCloseTo(-half, 6);
      expect(extent(model, "cabin.left.mirror", 0).hi).toBeCloseTo(0.9375, 3);
      expect(extent(model, "cabin.right.mirror", 0).lo).toBeCloseTo(-0.9375, 3);
      expect(rig.wheels).toHaveLength(4);
      for (const w of rig.wheels) {
        const front = w.z > 0;
        expect(w.z).toBeCloseTo(half - 0.829 - (front ? 0 : 2.492), 6);
        expect(Math.abs(w.x)).toBeCloseTo((front ? 0.7 : 0.685) + Number(values.offset) / 1000, 6);
        expect(w.driveShare).toBe(front ? 0.5 : 0);
      }
      const targets = (key: string) =>
        controls.find((c) => c.id === key)?.outputs.map((o) => o.part) ?? [];
      expect(targets("leftFrontDoor")).toEqual(
        expect.arrayContaining(["leftFrontDoor", "cabin.left.front", "cabin.left.mirror"]),
      );
      expect(targets("leftFrontDoor")).not.toContain("cabin.left.rear");
      expect(targets("trunk")).toContain("boot");
      expect(targets("trunk").includes("cabin.backlight")).toBe(!sedan);
      expect(targets("trunk")).toEqual(
        expect.arrayContaining(["boot.reflex", "boot.leftReverse", "boot.rightReverse"]),
      );
      if (values.bodyStyle === "hatchback" && values.spoiler !== "none")
        expect(targets("trunk")).toContain("boot.wing");
      if (values.sideDoors === "four") {
        const rear = extent(model, "leftRearDoor", 2);
        const doorWidth = rear.hi - rear.lo;
        if (sedan) {
          // The source door frame extends beyond its belt bay at both the
          // B-post and arch. Reduced levels quantise the outermost corners.
          const quantisation = lod === "near" ? 0.0002 : lod === "mid" ? 0.026 : 0.066;
          expect(Math.abs(doorWidth - 0.95155)).toBeLessThan(quantisation);
        } else expect(doorWidth).toBeCloseTo(0.89, 2);
      }
      expect(targets("trunk").some((k) => /^(cargoWell|rear|tailPanel)/u.test(k))).toBe(false);
      expect(targets("hood")).toContain("bonnet");
      expect(targets("hood").some((k) => k.startsWith("engineBay"))).toBe(false);
    }
  },
  20000,
);

it("combines independent trim, suspension, tyre and hardware controls without changing families", async () => {
  const values = checkedGalleryValues(card, {
    ...stock,
    bodyStyle: "wagon",
    sideDoors: "two",
    waistStrip: "painted",
    headlamps: "twinRound",
    indicators: "amber",
    bonnetGrille: "mesh",
    ride: -45,
    tyreWidth: 205,
    offset: 15,
    diameter: 560,
    rimInches: 17,
    intake: "sport",
    strutBrace: true,
    toolkit: true,
    spareWheel: true,
    parcelShelf: false,
    rearWiper: false,
    destructible: true,
    fogLights: true,
    powered: true,
  });
  const model = await build(values, { geometryQuality: "ultra" });
  const parts = model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]);
  expect(parts).toEqual(
    expect.arrayContaining([
      "cargoWell.tools",
      "cargoWell.spare",
      "engineBay.gearbox",
      "engineBay.engine.cover",
      "engineBay.brace",
      "engineBay.intake",
      "engineBay.hoses",
      "engineBay.battery",
      "cabin.dash.cluster",
      "leftFrontDoor.moulding",
      "boot.reflex",
    ]),
  );
  expect(parts).not.toContain("cargoWell.shelf");
  expect(parts).not.toContain("boot.wiper");
  expect(model.emissionControls?.map((c) => c.path?.[1])).toEqual(
    expect.arrayContaining([
      "headlights",
      "left",
      "right",
      "rear",
      "reverse",
      "fog",
      "instruments",
    ]),
  );
  expect(createGalleryDamageSession(model).scale).toBe(model.fracture?.scale);
  const counts: number[] = [];
  for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
    const raw = await build(stock, { geometryQuality });
    expect(raw.fracture).toBeUndefined();
    counts.push(measure(raw).triangles);
  }
  expect([...new Set(counts)].sort((a, b) => a - b)).toEqual(counts);
}, 20000);

it.each(["sedan", "wagon", "hatchback"])(
  "boards and binds four occupants to the %s frame",
  async (bodyStyle) => {
    const car = await buildDriveVehicle({ ...stock, bodyStyle }, "eco", 3, id, true);
    expect(car.crew).toHaveLength(4);
    expect(car.boardingDoor).toBe("leftFrontDoor");
    if (!car.model.mechanisms) throw Error("Missing vehicle controls");
    expect(compileVehicleDrive(car.model.mechanisms).stations.size).toBe(4);
    expect(car.rig.wheels.filter((w) => w.driveShare)).toHaveLength(2);
  },
  20000,
);

it("cuts the saloon opening below the glass, with separate optical and latch hardware", async () => {
  const car = await build(
    checkedGalleryValues(card, {
      ...stock,
      spoiler: "wing",
      rearWiper: true,
      spareWheel: true,
      toolkit: true,
    }),
    { geometryQuality: "high" },
  );
  const controls = car.mechanisms?.controls;
  const moving = (id: string) =>
    controls?.find((c) => c.id === id)?.outputs.map((o) => o.part) ?? [];
  expect(moving("trunk")).toEqual(
    expect.arrayContaining([
      "boot",
      "boot.reflex",
      "boot.leftBadge",
      "boot.rightBadge",
      "boot.lock",
      "boot.wing",
      "boot.wing.stop",
      "boot.leftReverse",
      "boot.rightReverse",
    ]),
  );
  expect(moving("trunk")).not.toContain("cabin.backlight.wiper");
  const deck = extent(car, "boot", 1);
  const reflex = extent(car, "boot.reflex", 1);
  // The lower lip is almost flush with the tail lamp flange. It is no
  // longer a full-height cap that runs down behind the bumper.
  expect(deck.lo).toBeCloseTo(0.64372, 4);
  expect(deck.hi).toBeCloseTo(0.99695, 4);
  expect(Math.abs(deck.lo - extent(car, "tailPanel", 1).lo)).toBeLessThan(0.007);
  expect(deck.hi - reflex.hi).toBeGreaterThan(0.15);
  expect(Math.abs(deck.lo - reflex.lo)).toBeLessThan(0.007);
  expect(moving("leftFrontDoor")).toEqual(
    expect.arrayContaining([
      "leftFrontDoor.handle",
      "leftFrontDoor.lock",
      "leftFrontDoor.swage",
      "leftFrontDoor.moulding",
    ]),
  );
  expect(moving("leftFrontDoor")).not.toContain("leftSill");
  expect(moving("leftRearDoor")).not.toContain("leftFrontDoor.handle");
  expect(extent(car, "cargoWell.spare", 1).hi).toBeLessThan(extent(car, "cargoWell.floor", 1).lo);
});

it("separates the indigo body kit from ride, trim and wheel travel on the stock frame", async () => {
  const indigo = card.presets.find((q) => q.name.endsWith("индиго"));
  if (!indigo) throw Error("Missing street kit");
  const compare = (settings: Record<string, number | string | boolean>) =>
    build(checkedGalleryValues(card, { ...stock, ...settings }), { geometryQuality: "standard" });
  const bare = await compare({});
  const mixed = await compare({
    apron: "contrast",
    apronDrop: 50,
    rockerDepth: 20,
    shoulderCrease: 0,
    bootBadges: false,
    rearArchDrop: 0,
    ventSize: 0.12,
  });
  const parts = new Set(mixed.meshes.flatMap((m) => m.surfaces?.map((f) => f.part) ?? [m.part]));
  for (const id of ["boot.leftBadge", "leftFrontDoor.swage", "leftQuarter.return"])
    expect(parts.has(id)).toBe(false);
  const descent = (id: string) => extent(bare, id, 1).lo - extent(mixed, id, 1).lo;
  expect(descent("leftSill")).toBeCloseTo(0.02, 5);
  expect(descent("rear")).toBeCloseTo(0.05, 5);
  expect(descent("front")).toBeCloseTo(0.05, 5);
  expect(descent("leftFrontDoor")).toBeCloseTo(0, 5);
  expect(vehicleChassis(mixed)?.wheels).toEqual(vehicleChassis(bare)?.wheels);
  expect(indigo.values.apron).toBe("contrast");
  expect(indigo.values.waistStrip).toBe("none");
  expect(stock.valveBadge).toBe(false);
  expect(indigo.values.valveBadge).toBe(true);
  expect(extent(bare, "boot.rightBadge", 0).lo).toBeGreaterThan(-0.375);
  expect(stock.apron).toBe("matching");
  expect(stock.waistStrip).toBe("rubber");
  expect(() => decodeVaz2110({ apronDrop: 17 })).toThrow();
  expect(() => decodeVaz2110({ ventSize: 1.1 })).toThrow();
});

// The SDK validates every face during normal production builds. In
// addition, check the sharp cove and arch explicitly in emitted Float32
// data for both extreme profiles and reduced distance budgets.
it.each([
  { bodyStyle: "sedan", plateCove: 0, rockerDepth: 50, ride: 35, diameter: 605 },
  { bodyStyle: "wagon", plateCove: 1, rockerDepth: 0, ride: -45, diameter: 560 },
])(
  "preserves the cove and return winding for a $bodyStyle",
  async (settings) => {
    for (const lod of ["near", "mid", "far"]) {
      const raw = await build(
        checkedGalleryValues(card, { ...stock, ...settings, apronDrop: 50, lod }),
        { geometryQuality: "eco" },
      );
      let min = Infinity,
        count = 0;
      for (const m of raw.meshes)
        for (const range of ranges(m)) {
          if (
            ![
              "front",
              "rear",
              "leftSill",
              "rightSill",
              "leftFrontDoor.swage",
              "leftFender.swage",
              "rightFrontDoor.swage",
              "rightFender.swage",
              "leftQuarter.return",
              "rightQuarter.return",
            ].includes(range.part)
          )
            continue;
          const { positions, normals, indices } = m;
          if (!normals) throw Error("Missing normals");
          const at = (i: number) => {
            const v = indices[i];
            if (v === undefined) throw Error("Missing vertex");
            return 3 * v;
          };
          for (let t = range.firstIndex; t < range.firstIndex + range.indexCount; t += 3) {
            const a = at(t),
              b = at(t + 1),
              c = at(t + 2);
            const d = (p: number, q: number, k: number) =>
              Number(positions[p + k]) - Number(positions[q + k]);
            let dot = 0;
            for (let k = 0; k < 3; k++) {
              const i = (k + 1) % 3,
                j = (k + 2) % 3;
              const area = d(b, a, i) * d(c, a, j) - d(b, a, j) * d(c, a, i);
              dot +=
                area * (Number(normals[a + k]) + Number(normals[b + k]) + Number(normals[c + k]));
            }
            min = Math.min(min, dot);
            count++;
          }
        }
      expect(count).toBeGreaterThan(0);
      expect(min).toBeGreaterThan(0);
    }
  },
  20000,
);

it("mounts measured pressed skins instead of another loft, preserving local optical and damage owners", async () => {
  const model = await build(
    checkedGalleryValues(card, { ...stock, lod: "near", destructible: true }),
    { geometryQuality: "ultra" },
  );
  const triangles = (id: string) =>
    model.meshes.reduce(
      (n, m) =>
        n +
        ranges(m)
          .filter((s) => s.part === id)
          .reduce((a, f) => a + f.indexCount / 3, 0),
      0,
    );
  // Source topology checkpoints (including the hood's separately stamped
  // internal return); a generic box or a retained double skin fails here.
  expect(triangles("bonnet")).toBe(1542);
  expect(triangles("boot")).toBe(616);
  expect(triangles("leftFrontDoor")).toBe(453);
  expect(triangles("rightRearDoor")).toBe(425);
  expect(triangles("front")).toBe(895);
  expect(triangles("rear")).toBe(1261);
  const glass = extent(model, "cabin.windshield", 1);
  expect(glass.hi).toBeCloseTo(1.32988, 3);
  expect(glass.lo).toBeCloseTo(0.94812, 3);
  expect(outerAt(model, 1, 0, 0.74)).toBe("bonnet");
  expect(outerAt(model, 1, 0.031, 0.37)).toBe("front.plate");
  expect(outerAt(model, -1, 0.031, 0.49)).toBe("rear.plate");
  // A missing optical insert exposes the wheel well in the projector socket.
  for (const s of [-1, 1]) {
    expect(outerAt(model, 1, s * 0.553, 0.559)).toBe(s > 0 ? "front.left" : "front.right");
    expect(outerAt(model, 1, s * 0.567, 0.536)).toBe(s > 0 ? "front.left" : "front.right");
  }
  const controls = model.mechanisms?.controls;
  const moved = (id: string) => controls?.find((c) => c.id === id)?.outputs.map((o) => o.part);
  expect(moved("trunk")).toContain("boot.leftReverse");
  expect(moved("trunk")).not.toContain("rear.left");
  expect(moved("hood")).not.toContain("front.left");
  expect(moved("leftFrontDoor")).not.toContain("leftQuarter");
  expect(createGalleryDamageSession(model).scale).toBe(model.fracture?.scale);
  const rig = vehicleChassis(model);
  expect(rig?.deformation?.closures).toHaveLength(6);
}, 20000);
it("projects alternate lenses, opening roof panels and paint bands on the actual four-door stamping", async () => {
  const values = {
    ...stock,
    hoodDetail: "scoop",
    headlamps: "twinRound",
    livery: "stripes",
    bonnetGrille: "fins",
    roof: "sunroof",
    roofGear: "rails",
    bonnetBadge: false,
    bootBadges: false,
    intakeDividers: 6,
    fogLights: true,
    powered: true,
  };
  for (const lod of ["near", "mid", "far"]) {
    const car = await build(checkedGalleryValues(card, { ...values, lod }), {
      geometryQuality: "ultra",
    });
    const ids = new Set(car.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]));
    expect(ids.has("cabin.sunroof")).toBe(true);
    expect(ids.has("cabin.sunroof.seal")).toBe(true);
    expect(ids.has("front.grille.badge")).toBe(false);
    expect(ids.has("boot.leftBadge")).toBe(false);
    expect(ids.has("front.leftFog")).toBe(true);
    expect(
      car.mechanisms?.controls
        .find((q) => q.id === "hood")
        ?.outputs.some((q) => q.part === "bonnet.scoop"),
    ).toBe(true);
  }
}, 20000);
// Check *visible* ownership, not only the presence of objects in a tree.
// The historic frame enclosed the whole donor including its registration
// pockets and clipped through the bonnet despite valid component extents.
function outerAt(model: GalleryModel, side: 1 | -1, x: number, y: number) {
  let projected = 0,
    owner = "";
  for (const mesh of model.meshes) {
    const p = mesh.positions,
      idx = mesh.indices;
    for (const { part, firstIndex, indexCount } of ranges(mesh)) {
      for (let i = firstIndex; i < firstIndex + indexCount; i += 3) {
        const a = 3 * Number(idx[i]),
          b = 3 * Number(idx[i + 1]),
          c = 3 * Number(idx[i + 2]);
        const u = Number(p[a]),
          v = Number(p[a + 1]),
          z = Number(p[a + 2]);
        const ax = Number(p[b]) - u,
          ay = Number(p[b + 1]) - v,
          bx = Number(p[c]) - u,
          by = Number(p[c + 1]) - v;
        const det = ax * by - ay * bx;
        if (Math.abs(det) < 1e-10) continue;
        const s = ((x - u) * by - (y - v) * bx) / det,
          t = ((y - v) * ax - (x - u) * ay) / det;
        if (Math.min(s, t, 1 - s - t) < -0.00001) continue;
        const w = (z + s * (Number(p[b + 2]) - z) + t * (Number(p[c + 2]) - z)) * side;
        if (w > projected) {
          owner = part;
          projected = w;
        }
      }
    }
  }
  return owner;
}
