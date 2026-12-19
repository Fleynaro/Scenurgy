import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryModel,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import cards from "@scenurgy/star-wars-pack/gallery";
import { discover, readSettings } from "../../../apps/client/gallery/catalog";

// Deliberately enumerate reviewed identities rather than looking for the new
// field: dropping a registration must make this test fail. The pre-existing
// Venator has its own native structural kit and dedicated regression tests.
const ships = [
  "arclight-cruiser",
  "invisible-hand",
  "millennium-falcon",
  "death-star",
  "laat-gunship",
  "munificent",
  "star-destroyer",
  "hmp-droid-gunship",
  "cr90",
  "mc80",
  "mc75",
  "ef76-nebulon-b",
  "acclamator",
  "lucrehulk",
  "eta-2-jedi-starfighter",
  "alpha3-vwing",
  "a-wing",
  "delta-7",
  "tie-fighter",
  "tie-interceptor",
  "tie-bomber",
  "lambda",
  "droid-tri-fighter",
  "arc-170",
  "slave-i",
  "v19-torrent",
  "x-wing",
  "y-wing",
  "vulture-droid",
  "naboo-royal-starship",
  "naboo-n1-starfighter",
];
function inspect(id: string) {
  const card: GalleryBuilder | undefined = cards.find((c) => c.id === id);
  const preset = card?.presets[0];
  if (!card || !preset) throw Error("No spacecraft: " + id);
  const build = (patch: GalleryValues = {}) =>
    card.build(checkedGalleryValues(card, { ...preset.values, destructible: true, ...patch }));
  return { card, build, values: preset.values };
}

function geometry(model: GalleryModel) {
  // Survey aliases may split an owner, but no extra draw or vertex is
  // allowed. Hash the source buffers rather than serialising millions of
  // floats into slow equality matchers.
  const hash = createHash("sha256");
  for (const m of model.meshes)
    hash.update(m.part).update(m.material).update(m.positions).update(m.indices);
  return hash.digest("hex");
}

it("discovers every opt-in and restores pre-flight presets without changing their controls", async () => {
  const { catalog } = await discover({
    "./star-wars/gallery.ts": () => Promise.resolve({ default: cards }),
  });
  expect(catalog.warnings).toEqual([]);
  for (const id of ships) {
    const { card } = inspect(id);
    const item = catalog.items.find((c) => c.key === "star-wars/" + id);
    if (!item) throw Error(id);
    for (const { values } of card.presets) {
      const { destructible, ...previous } = values;
      expect(destructible).toBe(false);
      expect(readSettings(item, { version: 1, builder: item.key, values: previous })).toEqual(
        values,
      );
    }
  }
});

it.each(ships)(
  "%s: indexed stock covers every flight draw, independently at each detail level",
  async (id) => {
    const { card, build, values } = inspect(id);
    for (const lod of typeof values.lod === "number" ? [0, 1, 2] : ["near", "mid", "far"]) {
      const model = await build({ lod });
      const mounted = model.fracture;
      if (!mounted) throw Error(id);
      const ids = new Set(model.meshes.flatMap((m) => m.surfaces?.map((r) => r.part) ?? [m.part]));
      expect(new Set(mounted.components.map((c) => c.part))).toEqual(ids);
      expect(mounted.components.some((c) => c.structure === "root")).toBe(true);
      expect(createGalleryDamageSession(model).scale).toBeGreaterThan(0);
      if (lod === "near") {
        // These two ships use different handedness vocabularies even
        // between kits on the same assembly. Links must use real bindings.
        const structural = new Set(
          mounted.components.filter((c) => c.structure === "carrier").map((c) => c.part),
        );
        if (id === "eta-2-jedi-starfighter") {
          for (const part of ["port.tine", "starboard.upper.hinge", "left.pod", "right.pod"])
            expect(structural.has(part), part).toBe(true);
        }
        if (id === "arc-170") {
          for (const part of ["left.side", "right.side", "port.wing", "starboard.wing"])
            expect(structural.has(part), part).toBe(true);
        }
      }
      if (lod === "far" || lod === 2) {
        const dry = await card.build({ ...values, lod });
        expect(dry.fracture).toBeUndefined();
        expect(geometry(dry)).toBe(geometry(model));
      }
    }
  },
  20000,
);

it.each(["near", "mid", "far"])(
  "TIE %s: disconnects the actual foil frame and leaves the opposite array attached",
  async (lod) => {
    const model = await inspect("tie-fighter").build({ lod });
    const session = createGalleryDamageSession(model);
    const rim = (x: number) => session.pick([x, 5.1, 0.43], [-Math.sign(x), 0, 0], 2);
    expect(rim(4)?.part).toMatch(/^starboard\./u);
    expect(rim(-4)?.part).toMatch(/^port\./u);
    const member = session.pick([2.1, 9, 0], [0, -1, 0]);
    if (!member) throw Error("Missing spar");
    expect(member.part).toMatch(/^starboard\.spar/u);
    const cut = session.impact(member, 1, 1.8);
    expect(rim(4)).toBeUndefined();
    expect(rim(-4)?.part).toMatch(/^port\./u);
    expect(
      cut.detached?.some(
        (group) =>
          Math.hypot(...group.velocity) > 0 && group.meshes.some((m) => m.indices.length > 300),
      ),
    ).toBe(true);
    // Probe beyond a single ray: no decorative grids or mount bolts on the
    // released side may still be selectable as part of the original hull.
    const owners = session.meshes.flatMap(
      (m) => m.surfaces?.map((r) => r.part) ?? (m.indices.length ? [m.part] : []),
    );
    expect(
      owners.filter((part) => /^starboard\.(?:edge|inner|outer|panel|mount)/u.test(part)),
    ).toEqual([]);
  },
  19000,
);

it("keeps cockpit glass brittle and translucent, with a private damaged instance", async () => {
  const model = await inspect("tie-fighter").build();
  const s = createGalleryDamageSession(model);
  const old = geometry(model);
  const hit = s.pick([0, 4.2, 5], [0, 0, -1]);
  if (!hit) throw Error("No glazing");
  expect(hit.part).toBe("window.centre");
  expect(s.deform(hit, 0.65)).toMatchObject({ reason: "rigid", changed: [] });
  const result = s.impact(hit, 0.25, 0.7);
  const pane = model.meshes[hit.mesh];
  if (!pane) throw Error("Lost glazing");
  expect(pane.opacity).toBeLessThan(1);
  const shards = result.debris.filter((d) => d.mesh.material === pane.material);
  expect(shards.length).toBeGreaterThan(0);
  expect(shards.every((d) => d.mesh.opacity === pane.opacity)).toBe(true);
  expect(geometry(model)).toBe(old);
  expect(createGalleryDamageSession(model).pick([0, 4.2, 5], [0, 0, -1])).toEqual(hit);
}, 15000);

it("splits a mixed legacy wing without reclassifying its metal as glazing", async () => {
  const { build, card, values } = inspect("laat-gunship");
  const model = await build();
  expect(geometry(model)).toBe(geometry(await card.build(values)));
  const stock = new Map(model.fracture?.components.map((c) => [c.part, c]));
  expect(stock.get("portWing")).toMatchObject({
    coreKind: "metal",
    solid: true,
    structure: "carrier",
  });
  expect(stock.get("portWing#pane")).toMatchObject({ coreKind: "glass", breakaway: true, dent: 0 });
  expect(stock.get("forward.pane")?.coreKind).toBe("glass");
}, 15000);

it("opens the paired keel of a large cruiser, generating inner stock and moving debris", async () => {
  const model = await inspect("invisible-hand").build({ lod: "mid" });
  const s = createGalleryDamageSession(model);
  const hit = s.pick([22, -70.35, -268.73], [-1, 0, 0]);
  if (!hit) throw Error("Keel missing");
  expect(hit.part).toBe("keel");
  const cut = s.impact(hit, 0.8, 1);
  expect(cut.removed).toBeGreaterThan(0);
  expect(cut.detached?.some((group) => Math.hypot(...group.velocity) > 0)).toBe(true);
  expect(s.meshes[model.meshes.length]?.indices.length).toBeGreaterThan(0);
}, 15000);

it("derives span and roots from the real ring or the independent core, not a preset name", async () => {
  const { build } = inspect("lucrehulk");
  const core = await build({ ring: false, core: true, lod: "mid" });
  const ring = await build({ ring: true, core: false, lod: "mid" });
  const roots = (m: GalleryModel) =>
    m.fracture?.components.filter((c) => c.structure === "root").map((c) => c.part);
  expect(roots(core)).toEqual(["core"]);
  expect(roots(ring)).toEqual(["carrier"]);
  expect(createGalleryDamageSession(core).scale).toBeLessThan(
    createGalleryDamageSession(ring).scale * 0.5,
  );
}, 15000);

// A separated wing may look convincing while leaving narrow rails or
// films behind. Inspect the original, surviving and moving index ranges
// independently. Neither a puff of chips nor disappearance is a release.
function arrayOwners(meshes: GalleryModel["meshes"], side: string) {
  const ids = meshes.flatMap(
    (mesh) => mesh.surfaces?.map((range) => range.part) ?? (mesh.indices.length ? [mesh.part] : []),
  );
  // The cut itself crosses the spar, so both halves may retain part of it.
  // Adjacent cockpit controls (e.g. portBank) do not belong to the array.
  return new Set(
    ids.filter(
      (id) => (id === side || id.startsWith(side + ".")) && !id.startsWith(side + ".spar"),
    ),
  );
}

it.each(["near", "mid", "far"])(
  "canted collectors at %s: carry the mitred braces and stand-off skins without taking the opposite side",
  async (lod) => {
    // Mirror the contact with a different fold, opening and conductor count.
    // The Bomber's second pod is offset; its inner attachment is not mirrored
    // about the pilot origin. All probes hit the fitted structural crossbar.
    for (const { id, side, x, patch } of [
      { id: "tie-interceptor", side: "starboard", x: 2.48, patch: {} },
      {
        id: "tie-interceptor",
        side: "port",
        x: -2.48,
        patch: { cant: 19, notch: 1.67, channels: 17, parked: true },
      },
      { id: "tie-bomber", side: "port", x: -2.05, patch: {} },
      {
        id: "tie-bomber",
        side: "starboard",
        x: 4.87,
        patch: { upperFold: 47, lowerFold: 69, ribStation: 51, channels: 21 },
      },
    ] as const) {
      const model = await inspect(id).build({ lod, ...patch });
      const session = createGalleryDamageSession(model);
      const interceptor = id === "tie-interceptor";
      const opposite = side === "starboard" ? "port" : "starboard";
      // Approach from above the notch or through the open fore gap.
      const hit = interceptor
        ? session.pick([x, 9, 0], [0, -1, 0])
        : session.pick([x, 2.41, 9], [0, 0, -1]);
      if (!hit || !hit.part.startsWith(side + ".spar")) throw Error(id + ": missing spar");
      const cut = session.impact(hit, 1, 1.8);
      expect(arrayOwners(session.meshes, side), id).toEqual(new Set());
      const kept = arrayOwners(model.meshes, opposite);
      expect(kept.size).toBeGreaterThan(0);
      expect(arrayOwners(session.meshes, opposite), id).toEqual(kept);

      // The complete upper and lower detail must move on ONE transform.
      // Components at the hub can be partly cut away; the remote folded
      // panels and diagonal rails must not be silently dropped instead.
      const moving = cut.detached?.find((group) =>
        arrayOwners(group.meshes, side).has(side + (interceptor ? ".upper.brace" : ".upper")),
      );
      if (!moving) throw Error(id + ": no moving array");
      expect(Math.hypot(...moving.velocity)).toBeGreaterThan(0);
      const remote = (meshes: GalleryModel["meshes"]) =>
        new Set(
          [...arrayOwners(meshes, side)].filter(
            (part) => part.startsWith(side + ".upper") || part.startsWith(side + ".lower"),
          ),
        );
      expect(remote(moving.meshes), id).toEqual(remote(model.meshes));
    }
  },
  20000,
);
