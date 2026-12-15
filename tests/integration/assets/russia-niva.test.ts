import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { applyPose, checkedGalleryValues, type GalleryModel } from "@scenurgy/asset-sdk";
import { canonicalHash, parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import { decodeLadaNiva, russiaPack } from "@scenurgy/russia-pack";
import gallery from "@scenurgy/russia-pack/automobiles/gallery";
import { vehicleChassis } from "@scenurgy/vehicles-pack/motion";
import { expect, it } from "vitest";
import { measure } from "../../../apps/client/gallery/catalog";
import { resolveRoadCard } from "../../../apps/client/games/drive/providers";

/** @param value - Indexed geometry or semantic address under test.
 * @returns The required value, failing explicitly on missing stock. */
function present<T>(value: T | undefined | null): T {
  if (value === undefined || value === null) throw Error("Missing Niva stock or address");
  return value;
}
const card = resolveRoadCard("russia/lada-niva");
if (!card.buildGeometry) throw Error("Niva missing from garage");
const build = card.buildGeometry.bind(card);
const basic = checkedGalleryValues(card, card.presets[0]?.values);
type Pt = readonly [number, number, number];

/** @param model - Full renderer output.
 * @returns Only the parts referenced by the selected LOD. */
function inventory(model: GalleryModel) {
  const parts = new Map<string, Pt[]>();
  for (const m of model.meshes)
    for (const q of m.surfaces ?? [{ part: m.part, firstIndex: 0, indexCount: m.indices.length }]) {
      const points = parts.get(q.part) ?? [];
      for (let i = q.firstIndex; i < q.firstIndex + q.indexCount; i++) {
        const j = present(m.indices[i]) * 3;
        points.push([
          present(m.positions[j]),
          present(m.positions[j + 1]),
          present(m.positions[j + 2]),
        ]);
      }
      parts.set(q.part, points);
    }
  return parts;
}

it("resolves Niva in both model routes without accepting another body assignment", () => {
  expect(gallery.filter((c) => c.id === "lada-niva").map((c) => c.fields)).toEqual([card.fields]);
  expect(card.presets).toHaveLength(6);
  expect(() => decodeLadaNiva({ tail: "wagon" })).toThrow();
  expect(() => decodeLadaNiva({ frontShare: 1 })).toThrow();
  expect(() => decodeLadaNiva({ ride: -55 })).toThrow();
});
it.each(card.presets)(
  "Niva: checks complete LOD budgets, gates and rolling gear in $name",
  async ({ values }) => {
    let preceding = Infinity;
    for (const lod of ["near", "mid", "far"]) {
      const v = await build(checkedGalleryValues(card, { ...values, lod }), {
        geometryQuality: "ultra",
      });
      const count = measure(v).triangles;
      expect(count).toBeLessThan(preceding);
      expect(count).toBeLessThan(lod === "near" ? 65000 : lod === "mid" ? 30000 : 12000);
      preceding = count;
      const parts = inventory(v);
      const rig = vehicleChassis(v);
      const controls = v.mechanisms?.controls;
      if (!rig || !controls) throw Error("Missing Niva rolling gear");
      expect(rig.seats).toHaveLength(4);
      expect(rig.seats.find((s) => s.steering)?.entryDoor).toBe("leftFrontDoor");
      expect(rig.wheels).toHaveLength(4);
      for (const w of rig.wheels) {
        expect(w.driveShare).toBe(0.25);
        expect(w.stroke).toBeGreaterThan(0.02);
        const tyre = present(parts.get(w.station + ".tyre.tread"));
        expect(Math.min(...tyre.map((t) => t[1]))).toBeCloseTo(0, 5);
        expect(
          controls
            .find((c) => c.id === "roll")
            ?.outputs.find((o) => o.part === w.station + ".tyre"),
        ).toMatchObject({ kind: "hinge", pivot: [w.x, w.radius, w.z] });
      }
      expect(rig.deformation?.closures).toHaveLength(4);
      for (const leaf of present(rig.deformation?.closures)) {
        const out = controls.flatMap((c) => c.outputs).find((o) => o.part === leaf.parts[0]);
        expect(out).toMatchObject({ kind: "hinge", pivot: leaf.pivot, axis: leaf.axis });
      }
      const gate = present(controls.find((c) => c.id === "trunk")).outputs.map((o) => o.part);
      expect(gate).toContain("boot.glass");
      expect(gate.includes("boot.lower")).toBe(values.tail === "low");
      expect(gate.includes("boot.plate")).toBe(values.tail === "low");
      expect(gate.includes("boot.shoulders")).toBe(values.tail === "classic");
      expect(parts.has("tailPanel.sill")).toBe(values.tail === "classic");
      for (const side of ["left", "right"]) {
        const door = side + "FrontDoor";
        const owners = present(controls.find((c) => c.id === door)).outputs.map((o) => o.part);
        expect(owners).toEqual(expect.arrayContaining([door, door + ".glass", door + ".card"]));
        expect(owners.includes(door + ".mirror")).toBe(
          side === "left" || values.mirrorPair === true,
        );
      }
    }
  },
  20000,
);

it("Niva: lifts both service leaves, retaining the spare on the vehicle and clearing the upper wing", async () => {
  const model = await build(basic, { geometryQuality: "standard" });
  const parts = inventory(model);
  if (!model.mechanisms) throw Error("Niva closure state missing");
  const state = createMechanismState(model.mechanisms);
  for (const c of model.mechanisms.controls)
    if (["hood", "trunk", "leftFrontDoor", "rightFrontDoor"].includes(c.id))
      state.setTarget(c, 1, 0);
  const frame = state.poses(90);
  function transformed(id: string) {
    const pose = present(frame.find((q) => q.part === id));
    return present(parts.get(id)).map((pt) =>
      applyPose(pt, { position: pose.translation, rotation: pose.rotation }),
    );
  }
  expect(Math.max(...transformed("bonnet").map((p) => p[1]))).toBeGreaterThan(1.74);
  expect(Math.min(...transformed("boot.lower").map((p) => p[1]))).toBeGreaterThan(1.47);
  expect(Math.max(...transformed("leftFrontDoor.glass").map((p) => p[0]))).toBeGreaterThan(1.43);
  expect(Math.min(...transformed("rightFrontDoor.glass").map((p) => p[0]))).toBeLessThan(-1.43);
  expect(frame.some((q) => q.part === "engineBay.spare")).toBe(false);
  const spare = present(parts.get("engineBay.spare"));
  expect(Math.min(...spare.map((p) => p[1]))).toBeGreaterThan(0.833);
  expect(Math.max(...spare.map((p) => p[0]))).toBeLessThan(0.659);
  const lid = present(parts.get("bonnet"));
  // Shoot vertical rays through all actual vertices of the spare, including
  // the retaining strap. A hole, an inverted datum or paint clipping fails.
  for (const [x, y, z] of spare) {
    let roof = -Infinity;
    for (let j = 0; j < lid.length; j += 3) {
      const a = present(lid[j]),
        b = present(lid[j + 1]),
        c = present(lid[j + 2]);
      const u = b[0] - a[0],
        v = b[2] - a[2],
        w = c[0] - a[0],
        r = c[2] - a[2],
        det = u * r - v * w;
      if (Math.abs(det) < 1e-12) continue;
      const s = ((x - a[0]) * r - (z - a[2]) * w) / det,
        t = ((z - a[2]) * u - (x - a[0]) * v) / det;
      if (s >= -1e-7 && t >= -1e-7 && s + t <= 1.0000001)
        roof = Math.max(roof, a[1] + s * (b[1] - a[1]) + t * (c[1] - a[1]));
    }
    expect(roof - y).toBeGreaterThan(0.011);
  }
});
it("Niva: checks the four independent curve budgets and a custom AWD distribution", async () => {
  const counts: number[] = [];
  for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
    const m = await build(
      checkedGalleryValues(card, {
        ...basic,
        frontShare: 0.6,
        spokes: 12,
        tread: "trail",
        diameter: 710,
        tyreWidth: 205,
        fogLights: true,
        brakes: "ceramic",
        rack: "basket",
        toolkit: true,
      }),
      { geometryQuality },
    );
    counts.push(measure(m).triangles);
    const rig = present(vehicleChassis(m));
    for (const w of rig.wheels) expect(w.driveShare).toBeCloseTo(w.z > 0 ? 0.3 : 0.2);
    expect(rig.finishDamage?.assemblies.filter((a) => a.kind === "bumper")).toHaveLength(2);
    expect(m.emissionControls?.map((c) => c.path?.[1])).toEqual(
      expect.arrayContaining([
        "left",
        "right",
        "rear",
        "headlights",
        "reverse",
        "instruments",
        "fog",
      ]),
    );
  }
  expect([...new Set(counts)].sort((a, b) => a - b)).toEqual(counts);
  expect(Math.max(...counts)).toBeLessThan(65000);
});
it("Niva: uses shared fracture stock when destructive preview is requested", async () => {
  const v = await build(checkedGalleryValues(card, { ...basic, destructible: true }), {
    geometryQuality: "high",
  });
  expect(v.fracture).toBeDefined();
  expect(createGalleryDamageSession(v).scale).toBe(v.fracture?.scale);
}, 15000);

it("Niva: validates the installed recipe, cancellation, geometry lease and source identity", async () => {
  const { manifest, link } = russiaPack.current;
  const digest = await canonicalHash(manifest);
  const installed = link({ namespace: manifest.namespace, version: manifest.version, digest }).find(
    (entry) => entry.id === "russia:ladaNiva",
  );
  if (!installed) throw Error("The Russia pack does not register its Niva");
  const operation = installed.open();
  const frame = parseDurableId("niva:workshop", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    branch: parseLocalId("test", ""),
    job: parseLocalId("niva", ""),
    revision: 0,
    writerEpoch: 1,
  };
  const budget = { work: 128, bytes: 16 * 1024 * 1024, triangles: 100000 };
  const control = { signal: new AbortController().signal };
  const prepared = await operation.prepare(
    {
      params: decodeLadaNiva({ paint: 0x743d38, tail: "classic", ride: 15, radio: false }),
      frame,
      seed: parseWorldSeed(2121),
      scope: { min: [-3, -3, -3], max: [3, 3, 3] },
      reads: [],
      dependencyFingerprint: await canonicalHash([]),
      catalog: await canonicalHash(["test", digest]),
      feature: installed.id,
      token,
      budget,
    },
    control,
  );
  if (prepared.kind !== "Witness") throw Error("No sealed Niva");
  const request = { prepared: prepared.value, level: 0, token, budget };
  const refused = await operation.build(
    { ...request, budget: { ...budget, triangles: 8 } },
    control,
  );
  expect(refused.kind).toBe("Unknown");
  const aborted = new AbortController();
  aborted.abort(new Error("cancelled Niva"));
  await expect(operation.build(request, { signal: aborted.signal })).rejects.toThrow(
    "cancelled Niva",
  );
  const bad = { ...prepared.value, digest: await canonicalHash(["different recipe"]) };
  await expect(operation.build({ ...request, prepared: bad }, control)).rejects.toThrow();
  const result = await operation.build(request, control);
  if (result.kind !== "Witness") throw Error("No Niva geometry");
  expect(result.value.recipe).toEqual(prepared.value.digest);
  const tris = result.value.geometry.reduce((sum, g) => sum + g.indices.length / 3, 0);
  const bytes = result.value.geometry.reduce(
    (sum, g) => sum + g.indices.byteLength + g.normals.byteLength + g.positions.byteLength,
    0,
  );
  expect(bytes).toBeLessThan(3_540_000);
  expect(tris).toBeLessThan(60_000);
});
