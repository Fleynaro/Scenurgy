import { expect, it } from "vitest";
import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import { compileSeatedContact } from "@scenurgy/animations-pack/kinematics";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import { mechanismAddressKey } from "@scenurgy/asset-sdk/mechanisms";
import { compileDirectMechanismRig } from "@scenurgy/asset-runtime/mechanisms";
import { decodeZil, russiaPack } from "@scenurgy/russia-pack";
import { compileVehicleDrive, vehicleChassis } from "@scenurgy/vehicles-pack/motion";
import { measure } from "../../../apps/client/gallery/catalog";
import { resolveRoadCard } from "../../../apps/client/games/drive/providers";
import { calibrate } from "../../../apps/client/games/drive/physics-contract";
import { buildDriveVehicle } from "../../../apps/client/games/drive/vehicle";
import { canonicalHash, parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";

const card = resolveRoadCard("russia/zil");
if (!card.buildGeometry) throw Error("Missing ZIL builder");
const build = card.buildGeometry.bind(card);
const basic = checkedGalleryValues(card, card.presets[0]?.values);

it("admits independent ZIL controls, not a recipe switch for locked fleets", () => {
  expect(card.presets).toHaveLength(16);
  expect(
    decodeZil({ grille: "ladder", axles: 3, bodyKind: "fire", cluster: "binnacle" }),
  ).toMatchObject({ grille: "ladder", axles: 3, bodyKind: "fire" });
  expect(() => decodeZil({ axles: 5 })).toThrow();
  expect(() => decodeZil({ grille: "ZIL-130" })).toThrow();
  expect(() => decodeZil({ radius: 1 })).toThrow();
});

it.each(card.presets)(
  "ZIL: $name, working axle ports, live latches and three native LOD",
  async ({ values }) => {
    let before = Infinity;
    for (const lod of ["near", "mid", "far"]) {
      const model = await build(checkedGalleryValues(card, { ...values, lod }), {
        geometryQuality: "ultra",
      });
      const { triangles } = measure(model);
      expect(triangles).toBeLessThan(before);
      before = triangles;
      expect(triangles).toBeLessThan(lod === "near" ? 100000 : lod === "mid" ? 40000 : 16000);
      const rig = vehicleChassis(model),
        manifest = model.mechanisms;
      if (!rig || !manifest) throw Error("Missing chassis");
      expect(calibrate(rig, {}).massKg).toBe(values.massKg);
      expect(rig.wheels).toHaveLength(Number(values.axles) * 2);
      expect(rig.wheels.reduce((x, w) => x + Number(w.driveShare), 0)).toBeCloseTo(1);
      expect(rig.wheels.filter((w) => w.driveShare)).toHaveLength(
        values.drive === "all" ? Number(values.axles) * 2 : (Number(values.axles) - 1) * 2,
      );
      expect(rig.seats).toHaveLength(values.crew ? 4 : 2);
      expect(rig.deformation?.closures).toHaveLength(values.crew ? 5 : 3);
      expect(rig.finishDamage?.assemblies.filter((v) => v.kind === "lamp")).toHaveLength(4);
      expect(model.emissionControls?.map((l) => l.path?.[1])).toEqual(
        expect.arrayContaining(["left", "right", "headlights", "rear", "reverse"]),
      );
      const ids = manifest.controls.map((v) => v.id);
      expect(ids).toEqual(
        expect.arrayContaining([
          "bonnet",
          "leftFrontDoor",
          "rightFrontDoor",
          "roll",
          "steer",
          "compress",
        ]),
      );
      if (values.bodyKind === "dump") expect(ids).toContain("tip");
      if (values.bodyKind === "fire") expect(ids).toContain("leftLocker0");
      if (values.bodyKind === "dropside") expect(ids).toContain("gate");
      if (values.bodyKind === "van") expect(ids).toContain("leftBarn");
      const drive = compileVehicleDrive(manifest);
      expect(drive.stations.size).toBe(rig.wheels.length);
      const wheel = rig.wheels[0];
      if (!wheel) throw Error("Missing steering axle");
      const motion = compileDirectMechanismRig(manifest, model.motionParents);
      const sampled = motion.sample(
        drive.sample({
          distanceMetres: 1,
          steering: 0.72,
          compressionMetres: { [wheel.station]: wheel.stroke },
        }),
      );
      expect(sampled.length).toBeGreaterThan(4);
    }
  },
);
it("fits a real driver, passengers and the crew cab using their steering and boarding mounts", async () => {
  const v = await buildDriveVehicle(
    { ...basic, axles: 3, drive: "all", dual: false, crew: true, bodyKind: "fire", lod: "far" },
    "high",
    3,
    "russia/zil",
    true,
  );
  expect(v.crew).toHaveLength(4);
  expect(v.boardingDoor).toBe("leftFrontDoor");
  const driver = v.crew[0];
  if (!driver) throw Error("No driver");
  const contact = compileSeatedContact(driver.actor.rig, driver.actor.crown, driver.seat);
  for (let i = -10; i <= 10; i++) expect(contact.sample(i / 10).residual).toBeLessThan(0.022);
}, 15000);
it("combines non-preset stock and geometry tiers and projects its damage stock", async () => {
  const counts = [];
  for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
    const v = await build(
      checkedGalleryValues(card, {
        ...basic,
        axles: 3,
        shell: "early",
        bodyKind: "tarp",
        crew: true,
        guards: true,
        beacons: 2,
        grille: "wide",
        lampMount: "bumper",
        dirt: 84,
        destructible: geometryQuality === "high",
      }),
      { geometryQuality },
    );
    counts.push(measure(v).triangles);
    if (geometryQuality === "high") {
      expect(v.fracture).toBeDefined();
      expect(createGalleryDamageSession(v).scale).toBe(v.fracture?.scale);
    }
  }
  expect([...new Set(counts)].sort((a, b) => a - b)).toEqual(counts);
}, 15000);
it("Zil: validates the installed recipe, cancellation, geometry lease and source identity", async () => {
  const { manifest, link } = russiaPack.current;
  const digest = await canonicalHash(manifest);
  const installed = link({ namespace: manifest.namespace, version: manifest.version, digest }).find(
    (entry) => entry.id === "russia:zil",
  );
  if (!installed) throw Error("The Russia pack does not register its Zil");
  const operation = installed.open();
  const frame = parseDurableId("zil:workshop", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    branch: parseLocalId("test", ""),
    job: parseLocalId("zil", ""),
    revision: 0,
    writerEpoch: 1,
  };
  const budget = { work: 128, bytes: 16 * 1024 * 1024, triangles: 100000 };
  const control = { signal: new AbortController().signal };
  const prepared = await operation.prepare(
    {
      params: decodeZil({ shell: "early", axles: 3, crew: true, bodyKind: "fire", radio: true }),
      frame,
      seed: parseWorldSeed(2121),
      scope: { min: [-10, -3, -16], max: [10, 10, 3] },
      reads: [],
      dependencyFingerprint: await canonicalHash([]),
      catalog: await canonicalHash(["test", digest]),
      feature: installed.id,
      token,
      budget,
    },
    control,
  );
  if (prepared.kind !== "Witness") throw Error("No sealed Zil");
  const request = { prepared: prepared.value, level: 0, token, budget };
  const refused = await operation.build(
    { ...request, budget: { ...budget, triangles: 8 } },
    control,
  );
  expect(refused.kind).toBe("Unknown");
  const aborted = new AbortController();
  aborted.abort(new Error("cancelled Zil"));
  await expect(operation.build(request, { signal: aborted.signal })).rejects.toThrow(
    "cancelled Zil",
  );
  const bad = { ...prepared.value, digest: await canonicalHash(["different recipe"]) };
  await expect(operation.build({ ...request, prepared: bad }, control)).rejects.toThrow();
  const result = await operation.build(request, control);
  if (result.kind !== "Witness") throw Error("No Zil geometry");
  expect(result.value.recipe).toEqual(prepared.value.digest);
  const tris = result.value.geometry.reduce((sum, g) => sum + g.indices.length / 3, 0);
  const bytes = result.value.geometry.reduce(
    (sum, g) => sum + g.indices.byteLength + g.normals.byteLength + g.positions.byteLength,
    0,
  );
  expect(bytes).toBeLessThan(8_400_000);
  expect(tris).toBeLessThan(100_000);
});

it("calibrates 131 wheels and cab to the detached-chassis survey", async () => {
  const values = checkedGalleryValues(card, { ...card.presets[1]?.values, bodyKind: "none" });
  for (const lod of ["near", "mid", "far"]) {
    const model = await build(checkedGalleryValues(card, { ...values, lod }), {
      geometryQuality: "high",
    });
    const rig = vehicleChassis(model);
    if (!rig || !model.mechanisms) throw Error("Missing installed geometry");
    expect(rig.wheels).toHaveLength(6);
    for (const wheel of rig.wheels) {
      const i = Number(/axle(\d)/u.exec(wheel.station)?.[1]) - 1;
      expect(Math.abs(wheel.x)).toBeCloseTo(0.883, 2);
      expect(wheel.radius).toBeCloseTo(0.59, 2);
      const station = [1.108, 4.579, 5.818][i];
      if (station === undefined) throw Error("Unknown survey axle");
      expect(3.48 - wheel.z).toBeCloseTo(station, 2);
    }
    expect(model.mechanisms.controls.some((c) => c.id === "gate")).toBe(false);
    expect(model.meshes.some((m) => m.part.startsWith("truck.body"))).toBe(false);
    let height = -Infinity;
    for (const m of model.meshes) {
      const exact = (m.surfaces ?? []).filter((s) => s.part === "truck.cab.roof");
      const ranges = exact.length
        ? exact
        : m.part === "truck.cab.roof"
          ? [{ firstIndex: 0, indexCount: m.indices.length }]
          : [];
      for (const range of ranges) {
        for (let j = range.firstIndex; j < range.firstIndex + range.indexCount; j++) {
          const index = m.indices[j];
          if (index === undefined) throw Error("Missing roof index");
          const y = m.positions[3 * index + 1];
          if (y === undefined) throw Error("Missing roof height");
          height = Math.max(height, y);
        }
      }
    }
    expect(height).toBeCloseTo(2.465, 2);
  }
});

/** Trace through the actual front triangle stream, not attachment positions.
 * Compare the disk with the complete front envelope and record the occluder. */
it("exposes the ZIL-131 lamp glass through the wing and guard at every LOD", async () => {
  const points = [
    [0, 0],
    [-0.45, 0],
    [0.45, 0],
    [0, -0.45],
    [0, 0.45],
    [-0.5, 0.48],
    [0.5, 0.48],
    [-0.5, -0.5],
    [0.5, -0.5],
  ];
  for (const lod of ["near", "mid", "far"])
    for (const guards of [false, true]) {
      const model = await build(
        checkedGalleryValues(card, {
          ...card.presets[1]?.values,
          lod,
          guards,
          powered: false,
        }),
        { geometryQuality: "standard" },
      );
      type Pt = readonly [number, number, number];
      type Face = { a: Pt; b: Pt; c: Pt; part: string };
      const faces: Face[] = [];
      for (const m of model.meshes) {
        const pt = (index: number): Pt => {
          const at = index * 3;
          return [m.positions[at] ?? NaN, m.positions[at + 1] ?? NaN, m.positions[at + 2] ?? NaN];
        };
        for (const s of m.surfaces ?? [
          { part: m.part, firstIndex: 0, indexCount: m.indices.length },
        ]) {
          if (!s.part.startsWith("truck.cab")) continue;
          for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i += 3)
            faces.push({
              part: s.part,
              a: pt(m.indices[i] ?? -1),
              b: pt(m.indices[i + 1] ?? -1),
              c: pt(m.indices[i + 2] ?? -1),
            });
        }
      }
      for (const side of ["left", "right"]) {
        const lens = "truck.cab." + side + ".lamp.lens";
        const disk = faces.filter((f) => f.part === lens).flatMap((f) => [f.a, f.b, f.c]);
        expect(disk.length).toBeGreaterThan(0);
        const xlo = Math.min(...disk.map((p) => p[0])),
          xhi = Math.max(...disk.map((p) => p[0]));
        const ylo = Math.min(...disk.map((p) => p[1])),
          yhi = Math.max(...disk.map((p) => p[1]));
        const winners = points.map(([u = 0, v = 0]) => {
          const x = (xhi + xlo + u * (xhi - xlo)) * 0.5;
          const y = (yhi + ylo + v * (yhi - ylo)) * 0.5;
          let last = -Infinity,
            winner = "";
          for (const { a, b, c, part } of faces) {
            const ux = b[0] - a[0],
              uy = b[1] - a[1],
              vx = c[0] - a[0],
              vy = c[1] - a[1];
            const qx = x - a[0],
              qy = y - a[1],
              d = ux * vy - uy * vx;
            if (Math.abs(d) < 1e-10) continue;
            const j = (qx * vy - qy * vx) / d,
              k = (ux * qy - uy * qx) / d;
            if (j < -1e-6 || k < -1e-6 || j + k > 1 + 1e-6) continue;
            const z = a[2] + j * (b[2] - a[2]) + k * (c[2] - a[2]);
            if (z > last) {
              last = z;
              winner = part;
            }
          }
          return winner;
        });
        console.info(
          "ZIL headlamp rays",
          lod,
          guards,
          side,
          winners.map((x) => x.replace("truck.cab.", "")),
        );
        expect(winners.filter((p) => p === lens).length).toBeGreaterThanOrEqual(guards ? 4 : 8);
        expect(winners.filter((p) => p !== lens).every((p) => guards && p.endsWith(".cage"))).toBe(
          true,
        );
      }
    }
});

it("keeps headlamps physically present when unpowered and uses the existing power control", async () => {
  const buildStock = (powered: boolean) =>
    build(checkedGalleryValues(card, { ...card.presets[1]?.values, lod: "near", powered }), {
      geometryQuality: "standard",
    });
  const [off, on] = [await buildStock(false), await buildStock(true)];
  const lamps = (m: Awaited<ReturnType<typeof build>>) =>
    m.meshes.filter(
      (x) =>
        x.part.endsWith(".lamp.lens") || x.surfaces?.some((s) => s.part.endsWith(".lamp.lens")),
    );
  const cold = lamps(off),
    lit = lamps(on);
  expect(cold.length).toBeGreaterThan(0);
  expect(lit.length).toBe(cold.length);
  cold.forEach((mesh, i) => {
    expect(mesh.emission ?? 0).toBe(0);
    expect(lit[i]?.emission ?? 0).toBeGreaterThan(0);
    expect(mesh.positions).toEqual(lit[i]?.positions);
    expect(mesh.indices).toEqual(lit[i]?.indices);
  });
});

it("straddles the fixed painted mirror posts on both sides, independent of doors and LOD", async () => {
  const variants = [
    { shell: "sloping", mirror: "vertical", crew: false, cabBreadth: 1.84, crown: 1.26 },
    { shell: "sloping", mirror: "wide", crew: true, cabBreadth: 2.17, crown: 1.66 },
    { shell: "early", mirror: "round", crew: false, cabBreadth: 1.84, crown: 1.26 },
    { shell: "rounded", mirror: "vertical", crew: true, cabBreadth: 2.17, crown: 1.66 },
    { shell: "square", mirror: "wide", crew: false, cabBreadth: 2.17, crown: 1.26 },
  ] as const;
  type P = readonly [number, number, number];
  type Face = readonly [P, P, P];
  const bounds = (faces: readonly Face[]) => {
    const v = faces.flat();
    if (!v.length) throw Error("Missing actual mirror or support triangles");
    return {
      x0: Math.min(...v.map((p) => p[0])),
      x1: Math.max(...v.map((p) => p[0])),
      y0: Math.min(...v.map((p) => p[1])),
      y1: Math.max(...v.map((p) => p[1])),
      z0: Math.min(...v.map((p) => p[2])),
      z1: Math.max(...v.map((p) => p[2])),
    };
  };
  const overlaps = (a: ReturnType<typeof bounds>, b: ReturnType<typeof bounds>) =>
    Math.min(a.x1, b.x1) >= Math.max(a.x0, b.x0) &&
    Math.min(a.y1, b.y1) >= Math.max(a.y0, b.y0) &&
    Math.min(a.z1, b.z1) >= Math.max(a.z0, b.z0);
  for (const params of variants)
    for (const lod of ["near", "mid", "far"]) {
      const model = await build(
        checkedGalleryValues(card, { ...card.presets[1]?.values, ...params, lod }),
        { geometryQuality: "standard" },
      );
      const slots = new Map<string, Face[]>();
      for (const m of model.meshes) {
        const xyz = (index: number): P => [
          m.positions[index * 3] ?? NaN,
          m.positions[index * 3 + 1] ?? NaN,
          m.positions[index * 3 + 2] ?? NaN,
        ];
        for (const { part, firstIndex, indexCount } of m.surfaces ?? [
          { part: m.part, firstIndex: 0, indexCount: m.indices.length },
        ]) {
          if (!part.includes(".mirror") && part !== "truck.cab.screen.trim") continue;
          const list = slots.get(part) ?? [];
          for (let i = firstIndex; i < firstIndex + indexCount; i += 3)
            list.push([
              xyz(m.indices[i] ?? -1),
              xyz(m.indices[i + 1] ?? -1),
              xyz(m.indices[i + 2] ?? -1),
            ]);
          slots.set(part, list);
        }
      }
      const trim = slots.get("truck.cab.screen.trim") ?? [];
      const manifest = model.mechanisms;
      if (!manifest) throw Error("Missing cab mechanisms");
      const motion = compileDirectMechanismRig(manifest, model.motionParents);
      for (const side of ["left", "right"]) {
        const root = "truck.cab." + side + ".mirror",
          body = bounds(slots.get(root) ?? []);
        const door = manifest.controls.find((c) => c.id === side + "FrontDoor");
        if (!door) throw Error("Missing adjacent door control");
        expect(door.outputs.length).toBeGreaterThan(0);
        expect(
          door.outputs.some(
            (out) => out.part.startsWith(root) || out.part === "truck.cab.screen.trim",
          ),
        ).toBe(false);
        const address = mechanismAddressKey(door);
        const closed = motion.sample(new Map([[address, 0]]));
        const open = motion.sample(new Map([[address, 1]]));
        expect(open).not.toEqual(closed);
        expect(
          open.filter(
            (pose) => pose.part.startsWith(root) || pose.part === "truck.cab.screen.trim",
          ),
        ).toEqual(
          closed.filter(
            (pose) => pose.part.startsWith(root) || pose.part === "truck.cab.screen.trim",
          ),
        );
        for (const level of ["lower", "upper"]) {
          const rod = bounds(slots.get(root + "." + level) ?? []);
          const shoe = bounds(slots.get(root + "." + level + ".shoe") ?? []);
          expect(overlaps(shoe, rod)).toBe(true);
          expect(overlaps(rod, body)).toBe(true);
          const y = (shoe.y0 + shoe.y1) / 2,
            z = (shoe.z0 + shoe.z1) / 2;
          const inside = trim.some(([a, b, c]) => {
            const uy = b[1] - a[1],
              uz = b[2] - a[2],
              vy = c[1] - a[1],
              vz = c[2] - a[2];
            const qy = y - a[1],
              qz = z - a[2],
              det = uy * vz - uz * vy;
            if (Math.abs(det) < 1e-10) return false;
            const u = (qy * vz - qz * vy) / det,
              v = (uy * qz - uz * qy) / det;
            const x = a[0] + u * (b[0] - a[0]) + v * (c[0] - a[0]);
            return u >= 0 && v >= 0 && u + v <= 1 && x > shoe.x0 + 0.005 && x < shoe.x1 - 0.005;
          });
          expect(inside, JSON.stringify({ side, lod, params, level, shoe })).toBe(true);
        }
      }
    }
});
