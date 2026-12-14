import { expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { MechanismControl } from "@scenurgy/asset-sdk/mechanisms";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { defaults, parameters } from "@scenurgy/vehicles-pack/automobiles/parameters";
import { layout } from "@scenurgy/vehicles-pack/automobiles/layout";
import { axisHit } from "./starship-probes";
import { discover, readSettings } from "../../../apps/client/gallery/catalog";

function must<T>(value: T | undefined): T {
  if (value === undefined) throw Error("Missing fixture value");
  return value;
}
const car = must(gallery.find((c) => c.id === "modern-car"));
const measure = (meshes: readonly GalleryMesh[]) =>
  meshes.reduce((n, m) => n + m.indices.length / 3, 0);

/** Independent geometric probe transforms exactly those indexed ranges that
 * the declared angle addresses; unmoving rows never share their transforms. */
function placed(meshes: readonly GalleryMesh[], control?: MechanismControl, fraction = 0) {
  const owners = new Map(
    control?.outputs.filter((m) => m.kind === "hinge").map((m) => [m.part, m]),
  );
  return meshes.flatMap((m) => {
    const ranges = m.surfaces ?? [{ part: m.part, firstIndex: 0, indexCount: m.indices.length }];
    return ranges.map(({ part, firstIndex, indexCount }) => {
      const indices = m.indices.subarray(firstIndex, firstIndex + indexCount);
      const hinge = owners.get(part);
      const positions = hinge ? m.positions.slice() : m.positions;
      if (hinge && fraction) {
        expect(hinge.axis).toEqual([1, 0, 0]);
        const c = Math.cos(hinge.radians * fraction);
        const s = Math.sin(hinge.radians * fraction);
        const [, y0, z0] = hinge.pivot;
        for (const i of new Set(indices)) {
          const y = must(positions[3 * i + 1]) - y0,
            z = must(positions[3 * i + 2]) - z0;
          positions[3 * i + 1] = y0 + y * c - z * s;
          positions[3 * i + 2] = z0 + y * s + z * c;
        }
      }
      return {
        part,
        appearance: m.material,
        mesh: { positions, indices },
        range: { firstIndex: 0, indexCount },
      };
    });
  });
}

it.each(["near", "mid", "far"])(
  "opens two different cutouts in the generated sedan at %s",
  async (lod) => {
    const p = parameters({ ...defaults, body: "sedan", hoodDetail: "plain" });
    const d = layout(p);
    const model = await car.build({ ...p, seed: 71026, lod });
    const [hood, trunk] = model.mechanisms?.controls ?? [];
    if (!hood || !trunk) throw Error("Missing independent closures");
    expect([hood.id, trunk.id]).toEqual(["hood", "trunk"]);
    const nose = (d.frontBase + d.nose) / 2,
      tail = (d.rearBase + d.tail) / 2;
    const under = (m: ReturnType<typeof placed>, z: number, origin?: number) =>
      axisHit(m, 0.02, z, 1, 1, origin);
    const closed = placed(model.meshes);
    const openHood = placed(model.meshes, hood, 1);
    const openTrunk = placed(model.meshes, trunk, 1);
    const bonnet = must(under(closed, nose));
    const boot = must(under(closed, tail));
    expect(bonnet.part).toBe("bonnet");
    expect(boot.part).toBe("boot");
    // Start just above the original sheet: one can inspect the bay from
    // underneath a raised lid even if it still overhangs part of the well.
    expect(under(openHood, nose, bonnet.height + 0.03)?.part).toMatch(/^engineBay\.engine/);
    expect(under(openHood, tail)).toEqual(boot);
    expect(under(openTrunk, tail, boot.height + 0.03)?.part).toMatch(/^cargoWell/);
    expect(under(openTrunk, nose)).toEqual(bonnet);
    expect(measure(model.meshes)).toBeLessThan(
      lod === "near" ? 50000 : lod === "mid" ? 22000 : 9000,
    );
  },
);

it("carries the rear glass only with the hatch, and gives a pickup a genuine open bed", async () => {
  const [wagon, truck] = await Promise.all(
    (["wagon", "pickup"] as const).map((body) =>
      car.build({ ...defaults, body, spoiler: "wing", seed: 71026, lod: "mid" }),
    ),
  );
  const controls = must(wagon).mechanisms?.controls ?? [];
  const hatch = controls.find((c) => c.id === "trunk");
  expect(hatch?.outputs.map((x) => x.part)).toEqual(
    expect.arrayContaining([
      "boot",
      "cabin.backlight",
      "cabin.backlight.frame",
      "cabin.backlight.seal",
    ]),
  );
  expect(
    controls.find((c) => c.id === "hood")?.outputs.some((x) => x.part.startsWith("cabin")),
  ).toBe(false);
  expect(placed(must(wagon).meshes).some((draw) => draw.part === "spoiler")).toBe(true);
  expect(hatch?.outputs.some((x) => x.part.startsWith("spoiler"))).toBe(false);
  expect(must(truck).mechanisms?.controls.map((c) => c.id)).toEqual(["hood"]);
  expect(placed(must(truck).meshes).some((draw) => draw.part === "bed")).toBe(true);
});

it("preserves old settings while engine layouts and liner depth affect actual stock", async () => {
  const { catalog } = await discover({
    "./vehicles/gallery.ts": () => Promise.resolve({ default: [car] }),
  });
  expect(catalog.warnings).toEqual([]);
  const item = must(catalog.items[0]);
  const p = { ...defaults, body: "sedan", seed: 2, lod: "mid" } as const;
  const resized = readSettings(item, { builder: item.key, version: 1, values: p });
  expect(resized.powerUnit).toBe("inline");
  const [vee, empty, ev] = await Promise.all([
    car.build({ ...resized, powerUnit: "vee", engineMount: "longitudinal", cargoDepth: 20 }),
    car.build({ ...resized, powerUnit: "empty", cargoDepth: 100 }),
    car.build({ ...resized, powerUnit: "electric" }),
  ]);
  const owners = (mesh: readonly GalleryMesh[]) => new Set(placed(mesh).map((d) => d.part));
  expect(owners(vee.meshes).has("engineBay.engine.cover1")).toBe(true);
  expect(owners(empty.meshes).has("engineBay.engine")).toBe(false);
  expect(owners(ev.meshes).has("engineBay.engine.manifold")).toBe(false);
  expect(owners(ev.meshes).has("engineBay.services")).toBe(true);
  const floor = (m: readonly GalleryMesh[]) => {
    const d = layout(parameters({ ...defaults, body: "sedan" }));
    return axisHit(
      placed(m).filter(({ part }) => part === "cargoWell"),
      0,
      (d.rearBase + d.tail) / 2,
      1,
      1,
    )?.height;
  };
  expect(must(floor(empty.meshes))).toBeLessThan(must(floor(vee.meshes)));
});
