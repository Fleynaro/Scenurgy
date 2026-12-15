import { expect, it } from "vitest";
import buildings from "@scenurgy/buildings-pack/gallery";
import russia from "@scenurgy/russia-pack/gallery";
import type { GalleryModel, GalleryValues, WindowRoom } from "@scenurgy/asset-sdk";
import { windowChart } from "../../../apps/client/gallery/rendering/window-chart";

/** Use real gallery cards rather than assuming that a builder emits glass for every setting. */
async function build(id: string, changes: GalleryValues = {}) {
  const card = [...buildings, ...russia].find((b) => b.id === id);
  const v = card?.presets[0]?.values;
  if (!card || !v) throw Error("Missing preset " + id);
  return card.build({
    ...v,
    lod: "mid",
    ...("interior" in v ? { interior: false } : {}),
    ...changes,
  });
}

function inspect(model: GalleryModel) {
  const rooms = new Map<number, WindowRoom>();
  let count = 0;
  for (const mesh of model.meshes) {
    const chart = windowChart(mesh);
    for (const {
      windowOpening: key,
      windowRoom: use,
      firstIndex,
      indexCount,
      part,
    } of mesh.surfaces ?? []) {
      if (!key) {
        if (use !== undefined) throw Error("Room without a sealed opening");
        continue;
      }
      if (!use) throw Error("Opening without a declared use");
      if (rooms.has(key) && rooms.get(key) !== use) throw Error("Sash spans two uses");
      // Check the real outward face. An ignored range or e.g. mismatched stock
      // would otherwise appear to pass by inspecting only provider metadata.
      const index = mesh.indices[firstIndex + indexCount - 1];
      const code = index !== undefined ? chart?.[4 * index + 3] : undefined;
      if (code === undefined || Math.floor(code / 2) !== use)
        throw Error("Unmapped pane: " + String(part));
      rooms.set(key, use);
      count++;
    }
  }
  return { rooms, count, uses: [...new Set(rooms.values())].sort() };
}

const cases: readonly [string, GalleryValues, readonly WindowRoom[]][] = [
  ["houses", {}, [1]],
  ["apartments", {}, [1]],
  ["industrial", {}, [4]],
  ["commercial", { purpose: "office", storefront: 1 }, [2, 3]],
  ["khrushchyovka", {}, [1, 8]],
  ["brezhnevka", { annexDepth: 2 }, [1, 3, 8]],
  ["stalinka", { shopRate: 1 }, [1, 3]],
  ["izba", {}, [1]],
  ["historic", {}, [1]],
  ["church", {}, [7]],
  ["shopping-centre", {}, [3]],
  ["tv-tower", { pod: 2 }, [4]],
  ["theatre", {}, [6]],
  ["civic-commercial", {}, [2, 3]],
];

it.each(cases)(
  "projects the occupied facade of %s across all three LODs",
  async (id, pins, expected) => {
    for (const lod of ["near", "mid", "far"]) {
      const { uses, count, rooms } = inspect(await build(id, { ...pins, lod }));
      expect(uses, lod).toEqual(expected);
      if (id === "houses" || id === "industrial") expect(count).toBeGreaterThan(rooms.size);
    }
  },
  15000,
);

it("puts restaurants and service counters below private rooms, even when upper glass is compact", async () => {
  for (const lod of ["near", "mid", "far"]) {
    for (const [groundUse, role] of [
      ["hospitality", 9],
      ["retail", 10],
    ] as const) {
      const model = await build("commercial", {
        purpose: "hotel",
        groundUse,
        storefront: 0.84,
        glassOpacity: 1,
        lod,
        abandonment: 0,
        floors: 4,
      });
      const { uses } = inspect(model);
      expect(uses).toContain(role);
      expect(uses).toContain(5);
      expect(uses).not.toContain(3);
    }
  }
}, 15000);

it("takes commercial rooms from purpose, independently of displayed labels", async () => {
  for (const [purpose, room] of Object.entries({
    office: 2,
    bank: 2,
    mall: 3,
    shop: 3,
    hotel: 5,
    civic: 6,
    museum: 6,
    market: 3,
    station: 6,
    library: 6,
    exhibition: 6,
    theatre: 6,
    laboratory: 4,
  })) {
    const model = await build("commercial", {
      purpose,
      storefront: 0,
      width: 22,
      depth: 18,
      towers: 1,
      floors: 2,
    });
    expect(inspect(model).uses, purpose).toEqual([room]);
  }
}, 15000);

it.each(["historic", "civic-commercial"])(
  "rezones %s without changing openings, seed or mesh buffers",
  async (id) => {
    const a = await build(id, { streetUse: "retail", upperUse: "hotel", missing: 0, shattered: 0 });
    const b = await build(id, { streetUse: "civic", upperUse: "office", missing: 0, shattered: 0 });
    const before = inspect(a),
      after = inspect(b);
    expect(before.uses).toEqual([3, 5]);
    expect(after.uses).toEqual([2, 6]);
    expect([...after.rooms.keys()]).toEqual([...before.rooms.keys()]);
    for (const [key, room] of before.rooms) {
      if (after.rooms.get(key) !== (room === 3 ? 6 : 2)) throw Error("Changed room zone");
    }
    const buffers = (model: GalleryModel) =>
      model.meshes.map(({ positions, indices }) => [positions, indices]);
    expect(buffers(a)).toEqual(buffers(b));
  },
  15000,
);

it("leaves shattered glass, real openings and damage views alone", async () => {
  expect(inspect(await build("historic", { shattered: 1 })).count).toBe(0);
  expect(inspect(await build("church", { broken: 1 })).count).toBe(0);
  expect(inspect(await build("khrushchyovka", { destructible: true })).count).toBe(0);
  const garden = await build("apartments", { annex: "wintergarden" });
  const lights = garden.meshes
    .flatMap((m) => m.surfaces ?? [])
    .filter((s) => s.part.startsWith("annex.") && s.part.endsWith(".pane"));
  expect(lights.length).toBeGreaterThan(0);
  expect(lights.some((s) => s.windowRoom !== undefined || s.windowOpening !== undefined)).toBe(
    false,
  );
  expect(inspect(garden).uses).toEqual([1]);
}, 15000);
