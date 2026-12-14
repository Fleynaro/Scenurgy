import { expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { MechanismControl } from "@scenurgy/asset-sdk/mechanisms";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { defaults, parameters } from "@scenurgy/vehicles-pack/automobiles/parameters";
import { layout } from "@scenurgy/vehicles-pack/automobiles/layout";
import { axisHit } from "./starship-probes";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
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
        const side = hinge.axis[1] === 1;
        expect(hinge.axis).toEqual(side ? [0, 1, 0] : [1, 0, 0]);
        const c = Math.cos(hinge.radians * fraction);
        const s = Math.sin(hinge.radians * fraction);
        // The lid moves in YZ, the door in ZX. Both ordered pairs
        // implement positive right-handed rotation about the omitted axis.
        const a = side ? 2 : 1,
          b = side ? 0 : 2;
        const u = hinge.pivot[a],
          v = hinge.pivot[b];
        for (const i of new Set(indices)) {
          const x = must(positions[3 * i + a]) - u,
            y = must(positions[3 * i + b]) - v;
          positions[3 * i + a] = u + x * c - y * s;
          positions[3 * i + b] = v + x * s + y * c;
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
  expect(
    must(truck)
      .mechanisms?.controls.filter((c) => !("drive" in c))
      .map((c) => c.id)
      .sort(),
  ).toEqual(["hood", "leftFrontDoor", "leftRearDoor", "rightFrontDoor", "rightRearDoor"]);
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

it.each(["near", "mid", "far"])(
  "opens each real car side aperture independently at %s and preserves its material owners",
  async (lod) => {
    const p = parameters({ ...defaults, body: "sedan", doors: "four", sideVents: true });
    const d = layout(p);
    const values = { ...p, seed: 71026, lod };
    const model = await car.build(values);
    const dry = bindMechanisms(model);
    const armed = bindMechanisms(await car.build({ ...values, destructible: true }));
    expect(armed.mechanisms).toEqual(dry.mechanisms);
    const closed = placed(model.meshes);
    const controls = must(model.mechanisms).controls.filter((c) => !("drive" in c));
    expect(controls).toHaveLength(6);
    for (const sign of [-1, 1] as const) {
      const side = sign < 0 ? "left" : "right";
      const opposite = sign < 0 ? "right" : "left";
      const otherSign = sign < 0 ? 1 : -1;
      for (const row of ["Rear", "Front"]) {
        const id = side + row + "Door";
        const leaf = must(controls.find((c) => c.id === id));
        const owned = new Set(leaf.outputs.map((o) => o.part));
        const glass = "cabin." + side + "." + row.toLowerCase();
        const trim = "cabin.interior." + side + (row === "Rear" ? "Door1" : "Door2");
        expect(owned.size).toBe(leaf.outputs.length);
        for (const part of [id, id + ".liner", glass, glass + ".seal", glass + ".moulding"])
          expect(owned.has(part)).toBe(true);
        expect(owned.has("cabin." + side + ".mirror.arm")).toBe(row === "Front");
        expect(owned.has(id + ".handle")).toBe(lod !== "far");
        expect(owned.has(trim)).toBe(lod !== "far");
        expect(owned.has(trim + ".armrest")).toBe(lod === "near");
        expect(owned.has("cabin." + side + ".pillarB")).toBe(false);
        const open = placed(model.meshes, leaf, 1);
        const half = placed(model.meshes, leaf, 0.5);
        const extent = (draws: typeof closed, axis: 0 | 2, direction: number) => {
          let maximum = -Infinity;
          for (const { part, mesh } of draws)
            if (part === id)
              for (const i of mesh.indices)
                maximum = Math.max(maximum, direction * must(mesh.positions[3 * i + axis]));
          return maximum;
        };
        expect(extent(half, 0, sign)).toBeGreaterThan(extent(closed, 0, sign) + 0.2);
        expect(extent(open, 0, sign)).toBeGreaterThan(extent(half, 0, sign) + 0.15);
        // Probe the actual triangles at a quarter of the leaf length.
        // Starting at the wing skips the opened leaf itself and sees any
        // static skin, liner, glazing, or tub wall left across the aperture.
        const z = 0.25 * extent(closed, 2, 1) - 0.75 * extent(closed, 2, -1);
        for (const [dy, part] of [
          [-0.112, id],
          [0.11, glass],
        ] as const) {
          const hit = (draws: typeof closed, s: 1 | -1) =>
            axisHit(draws, d.belt + dy, z, 0, s, s * (d.half + 0.04));
          expect(hit(closed, sign)?.part).toBe(part);
          expect(sign * must(hit(open, sign)).height).toBeLessThan(d.glassWidth - 0.04);
          expect(hit(open, otherSign)).toEqual(hit(closed, otherSign));
          expect(hit(closed, otherSign)?.part).toContain(opposite);
        }
        // Liner metal, rubber and polymer have separate physical identities
        // on arming, but each draw must still move as a single leaf.
        const liner = armed.meshes
          .flatMap((m) => m.surfaces ?? [])
          .filter((s) => s.sourcePart === id + ".liner");
        expect(liner.length).toBeGreaterThan(0);
        for (const m of armed.meshes) {
          const flags = new Set(
            m.surfaces?.map((s) => owned.has(s.sourcePart ?? s.part)) ?? [owned.has(m.part)],
          );
          expect(flags.size).toBe(1);
          expect(flags.has(true)).toBe(owned.has(m.part));
        }
      }
    }
  },
);

it.each(["sedan", "hatchback", "wagon", "coupe", "suv", "offroad", "pickup", "supercar", "van"])(
  "keeps the rear glass fixed with two doors and no decorative fittings on a %s",
  async (body) => {
    const model = await car.build({
      ...defaults,
      body,
      doors: "two",
      cabinDetails: false,
      handles: "hidden",
      mirrors: "camera",
      sideVents: true,
      lod: "mid",
      seed: 17,
    });
    const controls = must(model.mechanisms).controls.filter((c) => !("drive" in c));
    expect(controls.map((c) => c.id).sort()).toEqual([
      "hood",
      "leftFrontDoor",
      "rightFrontDoor",
      ...(body === "pickup" ? [] : ["trunk"]),
    ]);
    for (const side of ["left", "right"]) {
      const leaf = must(controls.find((c) => c.id === side + "FrontDoor"));
      const parts = leaf.outputs.map((o) => o.part);
      expect(parts).toContain("cabin." + side + ".front");
      expect(parts).toContain("cabin." + side + ".mirror.insert");
      expect(parts).not.toContain("cabin." + side + ".rear");
      expect(parts.every((p) => !p.endsWith(".handle") && !p.startsWith("cabin.interior."))).toBe(
        true,
      );
    }
  },
);
