import { expect, it } from "vitest";
import { checkedGalleryValues, type GalleryMesh, type GalleryValues } from "@scenurgy/asset-sdk";
import { decodeHistoric, surveyHistoric } from "@scenurgy/russia-pack";
import gallery from "@scenurgy/russia-pack/gallery";
import {
  openVectorGeneration,
  type Instance,
  type Lod,
  type ProjectedMesh,
} from "@scenurgy/generation-pack";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import {
  packetBytes,
  readPacket,
  streetFrontFits,
} from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";

const card = gallery.find((c) => c.id === "historic");
if (!card)
  throw Error("Native mansion model is required for shopfront contact");
const historic = card;
const first = historic.presets[0];
if (!first) throw Error("Missing native historic reference preset");
const value = checkedGalleryValues(historic, {
  ...first.values,
  seed: 71,
  bays: 5,
  bayWidth: 3.7,
  depth: 11,
  groundHeight: 4.1,
  openingHeight: 2.2,
  groundRise: 0.2,
  frame: 0.074,
  reveal: 0.16,
  groundWidth: 0.44,
  streetUse: "retail",
  upperUse: "residential",
  missing: 0,
  shattered: 0,
  boards: 0,
  displayWidth: 0,
});

type Aabb = { lo: number[]; hi: number[] };
type Member = {
  part: string;
  box: Aabb;
  vertices: number[];
  triangles: number;
};
const axis = [0, 1, 2] as const;

/** Read the indexed native draw ranges, including legal singleton material batches. */
function members(
  ms: readonly (GalleryMesh | ProjectedMesh)[],
  choose: (part: string) => boolean,
): Member[] {
  return ms.flatMap((m) =>
    (m.surfaces?.length
      ? m.surfaces
      : [{ part: m.part ?? "", firstIndex: 0, indexCount: m.indices.length }]
    )
      .filter((s) => choose(s.part))
      .map((s) => {
        const vertices: number[] = [];
        const lo = [Infinity, Infinity, Infinity],
          hi = [-Infinity, -Infinity, -Infinity];
        for (let j = s.firstIndex; j < s.firstIndex + s.indexCount; j++)
          for (const a of axis) {
            const x = m.positions[m.indices[j]! * 3 + a]!;
            lo[a] = Math.min(lo[a]!, x);
            hi[a] = Math.max(hi[a]!, x);
            vertices.push(x);
          }
        return {
          part: s.part,
          box: { lo, hi },
          vertices,
          triangles: s.indexCount / 3,
        };
      }),
  );
}
const insert = (part: string) => part.includes(".win.display.");
const portal = (part: string) => part.includes(".portal.");
const fixed = (part: string) => !/^main\.s0\.b\d+\.f0\.(?!portal\.)/.test(part);

/** Test the actual repeated façade basis of the street; side views are controls. */
function contact(box: Member[], width: number, front: number) {
  expect(box).toHaveLength(9);
  const need = (part: string) => {
    const found = box.find((member) =>
      member.part.endsWith(".display." + part),
    );
    if (!found) throw Error("Display member missing " + part);
    return found.box;
  };
  const eps = 0.00001,
    lower = need("lower.pane"),
    left = need("upper-left.pane"),
    right = need("upper-right.pane"),
    tx = need("transom"),
    mullion = need("upper-mullion");
  const leftJ = need("left"),
    rightJ = need("right");
  expect(rightJ.hi[0]! - leftJ.lo[0]!).toBeCloseTo(width, 5);
  expect(lower.hi[0]! - lower.lo[0]!).toBeGreaterThan(width - 0.25);
  // Three actual panes, no hidden duplicate sheet or missing/transom holes.
  const touch = (a: number, b: number) =>
    expect(Math.abs(a - b)).toBeLessThan(eps);
  touch(lower.hi[1]!, tx.lo[1]!);
  touch(left.lo[1]!, tx.hi[1]!);
  touch(right.lo[1]!, tx.hi[1]!);
  touch(mullion.lo[1]!, tx.hi[1]!);
  touch(left.hi[0]!, mullion.lo[0]!);
  touch(right.lo[0]!, mullion.hi[0]!);
  touch(leftJ.hi[0]!, lower.lo[0]!);
  touch(rightJ.lo[0]!, lower.hi[0]!);
  expect(box.every((q) => q.box.hi[2]! <= front - 0.03)).toBe(true);
  expect(lower.hi[2]! >= tx.lo[2]! - eps).toBe(true);
}

it("fits actual storefront panes without altering the masonry beyond the opening or the entry mechanism", async () => {
  for (const lod of ["near", "mid", "far"] as const) {
    const plain = await historic.build({ ...value, lod });
    const built = await historic.build({ ...value, displayWidth: 2.15, lod });
    // Every rear/return, every upper storey and the actual door remains intact.
    const unchanged = (m: readonly GalleryMesh[]) =>
      members(m, fixed)
        .map((q) => JSON.stringify([q.part, q.vertices]))
        .sort();
    const before = unchanged(plain.meshes),
      after = unchanged(built.meshes);
    const only = (l: readonly string[], r: readonly string[]) => {
      const set = new Set(r);
      return l
        .filter((v) => !set.has(v))
        .slice(0, 4)
        .map((v) => (JSON.parse(v) as [string, unknown])[0]);
    };
    expect(only(before, after)).toEqual([]);
    expect(only(after, before)).toEqual([]);
    expect(after).toEqual(before);
    expect(members(built.meshes, portal).length).toBeGreaterThan(0);
    const oldControl = bindMechanisms(plain).mechanisms?.controls;
    expect(
      oldControl?.some((c) => c.outputs.some((o) => o.part.endsWith(".right"))),
    ).toBe(true);
    expect(bindMechanisms(built).mechanisms?.controls).toEqual(oldControl);
    const slits = members(built.meshes, insert);
    expect(slits.length).toBeGreaterThan(0);
    expect(slits.every((s) => /^main\.s0\.b\d+\.f0\.win\./.test(s.part))).toBe(
      true,
    );
    expect(members(plain.meshes, insert)).toHaveLength(0);
    const scopes = [...new Set(slits.map((s) => s.part.split(".display.")[0]))];
    for (const key of scopes)
      contact(
        slits.filter((s) => s.part.startsWith(key + ".display.")),
        2.15,
        5.5,
      );
  }
}, 20_000);

it("retains narrow, short, nonretail, and damaged masonry bays", () => {
  const legacy = decodeHistoric({ streetUse: "retail", displayWidth: 0 });
  expect(Object.hasOwn(legacy, "displayWidth")).toBe(false);
  for (const policy of [
    { bayWidth: 2.7 },
    { openingHeight: 1.5, groundRise: 1 },
    { streetUse: "civic" },
    { missing: 1 },
    { shattered: 1 },
  ] as const) {
    const source: GalleryValues = { ...value, ...policy };
    // Gallery-only values must not enter the signed native recipe.
    const { seed: _, lod: __, destructible: ___, ...pins } = source;
    const base = decodeHistoric(pins);
    for (const lod of [0, 1, 2]) {
      const retained = surveyHistoric(base, 71, lod, true).d;
      const active = surveyHistoric(
        decodeHistoric({ ...pins, displayWidth: 2.15 }),
        71,
        lod,
        true,
      ).d;
      expect(active.shapes).toEqual(retained.shapes);
    }
  }
});

it("adapts the real broad residential ground-floor lease but not a nearby civic or incomplete shop", async () => {
  const example = russiaWorldExamples.find((e) => e.map.seed === 176);
  if (!example) throw Error("District fixture removed");
  const world = openVectorGeneration(example.map);
  const loadPage = async (x: number, z: number, lod: Lod) => {
    const page = { x, z };
    const stamp = { page, lod, epoch: 1, revision: 1 };
    const wire = (result: Awaited<ReturnType<typeof world.page>>) => ({
      stamp,
      result,
      elapsedMs: 0,
    });
    const result = await world.page({
      page,
      lod,
      admitStreetFront: (base, next) => streetFrontFits(wire(base), wire(next)),
    });
    expect(result.issues).toEqual([]);
    expect(packetBytes(readPacket(wire(result), stamp))).toBeLessThan(
      16 * 1024 * 1024,
    );
    return result;
  };
  const byAddress = (
    items: readonly Instance[],
    x: number,
    z: number,
    provider: string,
  ) => {
    const item = items.find(
      (i) =>
        i.providerId === provider && Math.hypot(i.at.x - x, i.at.z - z) < 0.1,
    );
    if (!item)
      throw Error("Lost exact Panel Estates context at " + x + "/" + z);
    return item;
  };
  for (const lod of [0, 1, 2] as const) {
    const page = await loadPage(0, -1, lod);
    const shop = byAddress(page.instances, 3.443, -15.314, "russia.historic");
    expect(shop.params?.displayWidth).toBe(2.15);
    expect(shop.params?.upperUse).toBe("residential");
    expect(shop.params?.streetUse).toBe("retail");
    expect(members(shop.meshes, insert).length).toBeGreaterThan(0);
    expect(members(shop.meshes, portal).length).toBeGreaterThan(0);
  }
  const control = await loadPage(-1, -1, 1);
  const civic = byAddress(
    control.instances,
    -51.914,
    -18.175,
    "russia.historic",
  );
  expect(civic.params?.streetUse).toBe("retail");
  expect(civic.params?.upperUse).toBe("civic");
  expect(civic.params?.displayWidth).toBeUndefined();
  expect(members(civic.meshes, insert)).toHaveLength(0);
  const narrow = byAddress(
    control.instances,
    -94.325,
    -66.141,
    "russia.historic",
  );
  expect(narrow.params?.upperUse).toBe("residential");
  expect(narrow.params?.displayWidth).toBeUndefined();
  expect(members(narrow.meshes, insert)).toHaveLength(0);
  const other = await loadPage(1, -1, 1);
  const building = byAddress(
    other.instances,
    147.712,
    -108.767,
    "buildings.apartments",
  );
  expect(building.params?.unfinished).toBe(0.36);
  expect(members(building.meshes, insert)).toHaveLength(0);
}, 45_000);
