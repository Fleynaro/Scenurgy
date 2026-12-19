import { openVectorGeneration, type Area, type Context, type Instance, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { expect, it } from "vitest";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { address } from "../../../asset-packs/generation/urban/metric";

function rectangle(x0: number, z0: number, x1: number, z1: number): readonly XZ[] {
  return [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];
}
function paint(context: Context, points = rectangle(-64, -80, -31, -1)): Area {
  return { id: "Author-Land-Use", kind: "area", role: "context", priority: 9, points, context };
}
function add(map: VectorMap, ...features: VectorMap["features"]): VectorMap {
  return { ...map, features: [...map.features, ...features] };
}
function dwelling(instance: Instance) {
  return instance.classId === "house" || instance.classId === "apartment" ||
    instance.params?.upperUse === "residential";
}
const mixedPage = { x: -1, z: -1 };
const mixed = russiaWorldExamples.find(e => e.map.seed === 30691)?.map;
const south = address("Border-towns", "parcel", -1, -1, "s", 1);
const north = address("Border-towns", "parcel", -1, -2, "n", 0);
const cornerStore = address("Border-towns", "parcel", -1, -1, "s", 0);
const postalNeighbours = [
  address("Border-towns", "parcel", -1, -2, "n", 1),
  address("Border-towns", "parcel", -2, -2, "e", 1),
];
const parcelMembers = (items: readonly Instance[], key: string) =>
  items.filter(i => i.id === key || i.id.startsWith(key + ":"));

it("keeps numeric industrial strength mixed, but excludes automatic housing and its related frontage with an exclusive authored use", async () => {
  if (!mixed) throw Error("Missing original, editable mixed city");
  const draft = (context: Context) =>
    openVectorGeneration(add(mixed, paint({ industry: 0.92, ...context }))).page({ page: mixedPage, lod: 1 });
  const numeric = await draft({});
  expect(numeric.issues).toEqual([]);
  const aboveShop = numeric.instances.find(i => i.id === south);
  expect(aboveShop).toMatchObject({ classId: "commercial", providerId: "russia.historic", params: { upperUse: "residential" } });
  expect(numeric.instances.find(i => i.id === north)).toMatchObject({ classId: "apartment", providerId: "russia.khrushchyovka" });
  const explicitMixed = await draft({ landUse: "mixed" });
  expect(explicitMixed.issues).toEqual([]);
  for (const key of [south, north, ...postalNeighbours]) {
    const snapshot = (items: readonly Instance[]) =>
      parcelMembers(items, key).map(({ id, at, providerId, params }) => ({ id, at, providerId, params }));
    expect(snapshot(explicitMixed.instances)).toEqual(snapshot(numeric.instances));
  }
  for (const landUse of ["industrial", "service"] as const) {
    const result = await draft({ landUse });
    expect(result.issues).toEqual([]);
    for (const key of [south, north]) expect(parcelMembers(result.instances, key)).toEqual([]);
    for (const key of postalNeighbours) {
      const actual = numeric.instances.find(i => i.id === key);
      expect(actual && dwelling(actual)).toBe(true);
      expect(result.instances.find(i => i.id === key)).toMatchObject({
        at: actual?.at, providerId: actual?.providerId,
      });
    }
    expect(result.instances.find(i => i.id === cornerStore)?.params?.purpose).toBe("shop");
    const roads = (items: readonly Instance[]) =>
      items.filter(i => i.classId === "road" || i.classId === "junction").map(i => [i.id, i.at, i.yaw]);
    expect(roads(result.instances)).toEqual(roads(numeric.instances));
  }
}, 50_000);

it("rejects a private subdivision when a short authored strip crosses the compound, without leaking its fence or approach", async () => {
  const witness = russiaWorldExamples.find(e => e.map.seed === 138 && !e.map.features.length)?.map;
  if (!witness) throw Error("Missing native reference private sector");
  const page = { x: 1, z: 0 };
  const parent = address("~auto:0:0:region", "parcel", 1, 1, "w", 0);
  const stock = await openVectorGeneration(witness).page({ page, lod: 1 });
  expect(stock.issues).toEqual([]);
  const children = parcelMembers(stock.instances, parent);
  expect(children.filter(dwelling)).toHaveLength(2);
  expect(children.find(i => i.classId === "fence")).toBeDefined();
  expect(children.find(i => i.classId === "public-paving")).toBeDefined();
  const strip = rectangle(215.05, 78.28, 215.29, 80.08);
  expect(children.filter(dwelling).every(i =>
    !(i.at.x >= 215.05 && i.at.x <= 215.29 && i.at.z >= 78.28 && i.at.z <= 80.08))).toBe(true);
  const restricted = await openVectorGeneration(add(witness, paint({ landUse: "service" }, strip))).page({ page, lod: 1 });
  expect(restricted.issues).toEqual([]);
  expect(parcelMembers(restricted.instances, parent)).toEqual([]);
  expect(restricted.instances.some(i => !i.id.startsWith(parent + ":") && dwelling(i))).toBe(true);
}, 25_000);

it("does not silently delete a manually placed house", async () => {
  if (!mixed) throw Error("Missing original, editable mixed city");
  const authored = add(mixed, paint({ landUse: "industrial" }), {
    id: "Keep-Authored-House", kind: "point", role: "object", at: { x: -41, z: -20 },
    need: { classId: "house", params: { width: 10, depth: 9, floors: 1 } },
  });
  const result = await openVectorGeneration(authored).page({ page: mixedPage, lod: 1 });
  expect(result.issues).toEqual([]);
  const authoredHouse = result.instances.find(i => i.source === "Keep-Authored-House");
  expect(authoredHouse).toMatchObject({ classId: "house", at: { x: -41, z: -20 } });
}, 25_000);
