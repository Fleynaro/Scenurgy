import { expect, it } from "vitest";
import { buildFlight } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { GallerySurfaceIndex } from "@scenurgy/asset-runtime";
import { debit, type Part } from "../../../apps/client/games/space/battle";
import { centreFixtures, FixtureLedger } from "../../../apps/client/games/space/fixtures/ledger";
import { driveCircuits, litOutlets } from "../../../apps/client/games/space/fixtures/lights";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";

const carrier: Part = {
  ally: false,
  capital: true,
  duty: "carrier",
  mark: { x: 0, y: 0, z: 0 },
};
const receipt = debit(carrier, 0, 0.22);
const drives = ["MainDrive", "OuterDrive", "InboardAux", "OuterAux"].flatMap((name) =>
  ["starboard" + name, "port" + name],
);
const lamps = ["port", "starboard"].flatMap((side) =>
  [1, 2, 3, 4].map((i) => side + "Turret" + String(i)),
);

it.each(["near", "mid", "far"] as const)(
  "keeps named flight fixtures on their own drawing, child picks and vents at %s",
  async (lod) => {
    const asset = await buildFlight("venator", { lod, geometry: "eco" });
    const labels = asset.fixtures ?? [];
    expect(labels.map((item) => item.id)).toEqual([...drives, ...lamps]);
    const circuits = driveCircuits(asset.engines, labels);
    expect(circuits.map((c) => c.parts[0])).toEqual(drives);
    const { meshes } = bindMechanisms({ meshes: asset.model.meshes, emissionControls: circuits });
    const present = new Set<string>();
    const samples = new Set<string>();
    const wanted = new Map(labels.map((f) => [f.id, f.point]));
    const index = new GallerySurfaceIndex();
    for (const mesh of meshes) {
      index.add(mesh);
      if (mesh.background) continue;
      const inspect = (id: string, start: number, length: number) => {
        present.add(id);
        const point = wanted.get(id);
        if (!point || samples.has(id)) return;
        for (let i = start; i < start + length; i++) {
          const j = mesh.indices[i];
          if (j !== undefined && point.every((v, k) => mesh.positions[j * 3 + k] === v)) {
            samples.add(id);
            return;
          }
        }
      };
      if (mesh.surfaces?.length) {
        for (const s of mesh.surfaces) inspect(s.sourcePart ?? s.part, s.firstIndex, s.indexCount);
      } else inspect(mesh.part, 0, mesh.indices.length);
    }
    expect(samples).toEqual(new Set([...drives, ...lamps]));
    for (const id of lamps)
      for (const rider of ["Slide", "Tilt"]) expect(present.has(id + rider)).toBe(lod !== "far");
    expect(new Set(asset.exhausts.map((e) => e.owner))).toEqual(new Set(drives));
    const states = centreFixtures(labels, asset.center);
    const a = new FixtureLedger(states, 123, 2);
    const b = new FixtureLedger(states, 123, 3);
    // Reuse the existing real-display regression sample from space-cut.
    const owner = index.pick([300, -24, -528], [-1, 0, 0], 620)?.part;
    expect(owner).toBe("starboardMainDrive");
    const shield = debit(carrier, 0.001, 0.22);
    expect(shield).toEqual({ field: true, shield: 0, hull: 0 });
    for (let i = 0; i < 8; i++) a.apply(owner, shield, i);
    const pristine = a.disabled;
    a.apply(owner, receipt, 10);
    a.apply(owner, receipt, 11);
    expect(a.disabled).toBe(pristine);
    expect(a.apply(owner, receipt, 12)).toBe(owner);
    expect(pristine).toEqual([]);
    expect(a.disabled).toEqual([owner]);
    expect(b.disabled).toEqual([]);
    const dark = litOutlets(asset.exhausts, a.disabled);
    expect(dark).toHaveLength(7);
    expect(dark.some((e) => e.owner === owner)).toBe(false);
    expect(litOutlets(asset.exhausts, b.disabled)).toBe(asset.exhausts);
  },
  20000,
);

it("replays paint labels, retires only their own lights, and eases only the final drive", async () => {
  const asset = await buildFlight("venator", { lod: "far", geometry: "eco" });
  const labels = centreFixtures(asset.fixtures ?? [], asset.center);
  const a = new FixtureLedger(labels, 203, 1);
  const replay = new FixtureLedger(labels, 203, 1);
  const cycle = (ledger: FixtureLedger) => Array.from({ length: 24 }, () => ledger.nextMark()?.id);
  const marks = cycle(a);
  expect(marks).toEqual(cycle(replay));
  expect(new Set(marks)).toEqual(new Set([...drives, ...lamps, undefined]));
  expect(cycle(new FixtureLedger(labels, 204, 1))).not.toEqual(marks);
  expect(a.apply("not-an-owner", receipt, 2)).toBeUndefined();
  a.apply("portTurret1Tilt", receipt, 3);
  expect(a.apply("portTurret1Slide", receipt, 4)).toBe("portTurret1");
  expect(a.apply("portTurret1", receipt, 5)).toBeUndefined();
  const live = Array.from({ length: 14 }, () => a.nextLight()?.id);
  expect(new Set(live)).toEqual(new Set(lamps.slice(1)));
  expect(cycle(a)).not.toContain("portTurret1");
  for (const id of lamps.slice(1)) {
    a.apply(id, receipt, 10);
    a.apply(id, receipt, 11);
  }
  expect(a.hasLights).toBe(true);
  expect(a.nextLight()).toBeUndefined();
  for (const id of drives) {
    a.apply(id, receipt, 16);
    a.apply(id, receipt, 17);
    expect(a.coda(17)).toBeUndefined();
    expect(a.apply(id, receipt, 18)).toBe(id);
  }
  expect(a.nextMark()).toBeUndefined();
  expect(a.coda(18)).toEqual({ pace: 1, pitch: 0 });
  expect(a.coda(19)?.pace).toBeGreaterThan(0.99999);
  expect(a.coda(498)?.pace).toBeCloseTo(0.5);
  expect(a.coda(978)?.pace).toBe(0);
  expect(a.coda(978)).toEqual(a.coda(1900));
  expect(replay.coda(1900)).toBeUndefined();
  expect(replay.disabled).toEqual([]);
});
