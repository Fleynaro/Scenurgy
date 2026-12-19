import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { isWindowRoom, type GalleryMesh } from "@scenurgy/asset-sdk";
import { createResolver, LIMITS, openVectorGeneration, type Lod } from "@scenurgy/generation-pack";
import { buildWalkUpWorld } from "@scenurgy/russia-pack/urban";
import { windowChart } from "../../../apps/client/gallery/rendering/window-chart";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";

const address = JSON.stringify(["streets", "River-town", "parcel", -1, -1, "n", 1]);
const wallFront = /^front\.s\d+\.f1\.(?:left|right)\d+\.window\.pane$/;
const lods = [0, 1, 2] as const;
const room = 11;

function needed<T>(value: T | undefined): T {
  if (value === undefined) throw Error("Missing native witness");
  return value;
}

/** Hash actual material metadata, semantic ranges and geometry bytes, not just counts.
 * The private presentation code alone may differ from the untreated building. */
function fingerprint(meshes: readonly GalleryMesh[], original = false): string {
  const h = createHash("sha256");
  for (const m of meshes) {
    const { positions, normals, indices, colors, surfaces, ...style } = m;
    for (const a of [positions, normals, indices, colors])
      if (a) h.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
    const ranges = original ? surfaces?.map(s => s.windowRoom === room ? { ...s, windowRoom: 1 } : s) : surfaces;
    h.update(JSON.stringify([style, ranges]));
  }
  return h.digest("hex");
}

/** Check the shader-facing chart of every changed range using its actual final
 * indexed front quad, not only a semantic assertion about the ground floor. */
function covers(meshes: readonly GalleryMesh[]) {
  const opted = new Map<string, number>();
  const ordinary = new Map<string, number>();
  const balconies: number[] = [];
  const stairs: number[] = [];
  for (const m of meshes) {
    const chart = windowChart(m);
    for (const s of m.surfaces ?? []) {
      if (s.partType === "russia:BalconyGlazing") {
        expect(s.windowOpening).toBeUndefined();
        expect(m.opacity).toBeLessThan(1);
        balconies.push(s.windowRoom ?? 0);
      }
      if (s.windowRoom === 8) stairs.push(s.windowRoom);
      if (!s.windowOpening) continue;
      const w = needed(chart?.[4 * needed(m.indices[s.firstIndex + s.indexCount - 1]) + 3]);
      expect(Math.floor(w / 2), s.part).toBe(s.windowRoom);
      if (s.windowRoom === room) {
        expect(m.opacity ?? 1).toBe(1);
        expect(s.part).toMatch(wallFront);
        expect(s.partType).toBe("russia:WindowPane");
        expect(w - 2 * room).toBeCloseTo(s.windowOpening / 16777216, 5);
        opted.set(s.part, s.windowOpening);
      } else ordinary.set(s.part, s.windowRoom ?? 0);
    }
  }
  return { opted, ordinary, balconies, stairs };
}

it("streams the same sealed street-side rooms through the exact signed River-town owner", async () => {
  const example = needed(russiaWorldExamples.find(e => e.map.seed === 23041 && e.map.context?.winter === 1));
  const session = openVectorGeneration(example.map);
  const page = { x: -1, z: -1 };
  const keys: Array<ReturnType<typeof covers>["opted"]> = [];
  for (const lod of lods) {
    const result = await session.page({ page, lod });
    const stamp = { page, lod, epoch: 1, revision: 1 };
    const bytes = packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp));
    expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
    const i = needed(result.instances.find(i => i.id === address));
    expect(i.providerId).toBe("russia.khrushchyovka");
    expect(i.at.x).toBeCloseTo(-83.08682397, 3);
    expect(i.at.z).toBeCloseTo(-31.14155514, 3);
    const found = covers(i.meshes);
    expect(found.opted.size).toBeGreaterThanOrEqual(4);
    expect(found.ordinary.get("front.s0.f2.left1.window.pane")).toBe(1);
    expect(found.stairs.length).toBeGreaterThan(0);
    expect(new Set(found.opted.values()).size).toBe(found.opted.size);
    keys.push(found.opted);
    console.log("Sealed domestic programme", lod, bytes, [...found.opted]);
  }
  expect(keys[0]).toEqual(keys[1]);
  expect(keys[1]).toEqual(keys[2]);
}, 21000);

it("retains geometry, finishes and unique panes in an independent brick walk-up", async () => {
  const pins = { sections: 2, floors: 5, bays: 2, bayWidth: 2.8, finish: "brick",
    frontRate: 1, rearRate: 0.57, enclosure: 1, startFloor: 1, interval: 2, offset: 0,
    frame: 0.11, reveal: 0.24, openingWidth: 1.12, openingHeight: 1.68 } as const;
  for (const local of [true, false]) {
    const [a, b, again] = await Promise.all([
      buildWalkUpWorld(pins, 668, local, false),
      buildWalkUpWorld(pins, 668, local, true),
      buildWalkUpWorld(pins, 668, local, true),
    ]);
    const found = covers(b.meshes);
    expect(found.opted.size).toBe(4);
    expect(found.balconies.length).toBeGreaterThan(0);
    expect(new Set(found.balconies)).toEqual(new Set([0]));
    expect(found.opted.has("front.s0.f1.left1.window.pane")).toBe(false); // same-floor balcony
    expect(found.ordinary.get("front.s0.f1.left1.window.pane")).toBe(1);
    expect(found.ordinary.get("front.s0.f2.core.window.pane")).toBe(8);
    expect(found.ordinary.get("rear.s0.f1.left2.window.pane")).toBe(1);
    expect(fingerprint(b.meshes, true)).toBe(fingerprint(a.meshes));
    expect(fingerprint(again.meshes)).toBe(fingerprint(b.meshes));
  }
}, 17000);

it("excludes authored stock, non-Russian context and public ground use", async () => {
  expect(isWindowRoom(room)).toBe(true);
  expect(isWindowRoom(12)).toBe(false);
  const resolve = createResolver([], { domain: "exterior" });
  const common = { id: "walk-up-privacy-control", seed: 399, lod: 1 as Lod, classId: "apartment",
    providerId: "russia.khrushchyovka", params: { sections: 2, floors: 5, bays: 2, frontRate: 0 } };
  const controls = [
    { context: { region: "russia", era: "modern" } as const },
    { context: { region: "american", era: "modern" } as const, frontage: "private" as const },
    { context: { region: "russia", era: "modern" } as const, frontage: "retail" as const },
  ];
  for (const control of controls) {
    const result = await resolve({ ...common, ...control });
    if (!result.asset) throw Error(result.issue.message);
    const found = covers(result.asset.meshes);
    expect(found.opted.size).toBe(0);
    expect(found.ordinary.get("front.s0.f1.left1.window.pane")).toBe(1);
  }
  const market = await resolve({id:"shop-pane-control",seed:434,lod:1,classId:"commercial",
    providerId:"buildings.commercial",frontage:"retail",context:{region:"russia",era:"modern"},
    params:{purpose:"office",groundUse:"retail",storefront:0.9,interior:false,glassOpacity:1}});
  if (!market.asset) throw Error(market.issue.message);
  const found = covers(market.asset.meshes);
  expect(found.opted.size).toBe(0);
  expect([...found.ordinary.values()].some(use => use === 3 || use === 10)).toBe(true);
}, 13000);
