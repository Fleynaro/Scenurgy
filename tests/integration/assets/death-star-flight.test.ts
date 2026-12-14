import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { matchPassageEndpoint, planLevel } from "@scenurgy/levels-pack";
import {
  buildFlightBay,
  buildFlightOverlook,
  buildDeathStarDeck,
  buildLightGallery,
  deathStarFlightCards,
  verifyStation,
} from "@scenurgy/star-wars-pack/levels/death-star/flight";
import starWarsGallery from "@scenurgy/star-wars-pack/gallery";
import { stationCards } from "@scenurgy/star-wars-pack/levels/death-star/station";
import { blocked } from "./triangle-contact-fixture";

type Layout = Awaited<ReturnType<typeof buildDeathStarDeck>>;
const sha = (d: Float32Array | Uint8Array) =>
  createHash("sha256")
    .update(new Uint8Array(d.buffer, d.byteOffset, d.byteLength))
    .digest("hex");
const X: Vec3 = [1, 0, 0],
  Y: Vec3 = [0, 1, 0];

/** Every paired threshold is open in the visible model AND the
 * independently collected contact soup. A short vertical probe on each
 * side also catches floors floating above or below a nominal port. */
function checkThresholds(m: Layout) {
  const nodes = new Map(m.occurrences.map((o) => [o.id, o]));
  for (const tip of [...m.seams.flatMap((link) => [link.a, link.b]), m.entry]) {
    const owner = nodes.get(tip.room);
    if (!owner) throw Error("No occurrence for " + tip.room);
    const solid = [
      {
        positions: m.contact.subarray(owner.firstContact, owner.firstContact + owner.contactLength),
      },
    ];
    const skin = m.complete.slice(owner.firstDraw, owner.firstDraw + owner.draws);
    const [x, y, z] = tip.at,
      ax = Math.cos(tip.yaw),
      az = Math.sin(tip.yaw),
      axis: Vec3 = [ax, 0, az];
    for (const u of [-1.98, 0, 1.98]) {
      const px = x - az * u,
        pz = z + ax * u,
        id = tip.room + "." + tip.via;
      expect(blocked(solid, [px - ax * 0.12, y, pz - az * 0.12], Y, 0.006), id + " landing").toBe(
        true,
      );
      for (const h of [0.1, 1.65, 3.68]) {
        const at: Vec3 = [px, y + h, pz];
        expect(blocked(solid, at, axis, 0.35), id + " contact").toBe(false);
        expect(blocked(skin, at, axis, 0.35), id + " face").toBe(false);
      }
    }
  }
}

/** Each line starts on the real gallery side of the wall. Reject a
 * black card or an opaque backing plane even if the glass slot survives. */
function sightline(m: Layout) {
  const panes = m.complete.filter((d) => d.opacity === 0.16);
  const wall = m.complete.filter((d) => d.opacity === undefined || d.opacity === 1);
  for (const { at, bay, gallery } of m.views) {
    const s = Math.sign(bay[0]),
      y = gallery[1] + 1.74;
    const z = at[2] + (m.c.panes % 2 ? 0 : (m.c.depth * m.c.window) / (2 * m.c.panes));
    const eye: Vec3 = [s * 68, y, z];
    expect(blocked(panes, eye, X, 2.4)).toBe(true);
    expect(blocked(wall, eye, X, 2.4)).toBe(false);
    expect(blocked([{ positions: m.contact }], eye, X, 2.4)).toBe(true);
    const blocker = {
      positions: new Float32Array([
        s * 66.5,
        y - 1,
        z - 1,
        s * 66.5,
        y + 1,
        z - 1,
        s * 66.5,
        y,
        z + 1,
      ]),
    };
    expect(blocked([...wall, blocker], eye, X, 2.4)).toBe(true);
    // Just beyond the opening the solid return, not a halo or trim,
    // must close the sightline. No broad missing side-wall shortcut.
    expect(blocked(wall, [eye[0], y, at[2] + (m.c.depth * m.c.window) / 2 + 0.52], X, 2.4)).toBe(
      true,
    );
  }
  const glass = m.construction.slots.filter((slot) => slot.part.endsWith(".observation"));
  expect(glass).toHaveLength(2);
  for (const g of glass) expect(g.optical).toEqual({ kind: "transmissive", transmittance: 0.84 });
}
function opticalLine(m: Layout) {
  const intervals: number[][] = [];
  for (const mesh of m.complete) {
    for (const r of mesh.surfaces ?? []) {
      if (!r.part.endsWith(".ribbon")) continue;
      const xs = [];
      for (let k = r.firstIndex; k < r.firstIndex + r.indexCount; k++) {
        const i = 3 * (mesh.indices[k] ?? NaN),
          y = mesh.positions[i + 1] ?? NaN,
          z = mesh.positions[i + 2] ?? NaN;
        if (Math.abs(Math.hypot(y + 10, z) - m.c.radius) > 1e-4)
          throw Error("Detached luminous sleeve");
        xs.push(mesh.positions[i] ?? NaN);
      }
      intervals.push([Math.min(...xs), Math.max(...xs)]);
    }
  }
  expect(intervals.sort(([a = 0], [b = 0]) => a - b)).toEqual([
    [-146, -14],
    [-14, 14],
    [14, 146],
  ]);
  expect(blocked([{ positions: m.contact }], [0, -10, 0], X, 145)).toBe(false);
  // The observation insert has no physical beam. The upper transparent
  // bridge must still catch a foot directly above the luminous channel.
  expect(blocked([{ positions: m.contact }], [0, 0, 0], Y, 0.01)).toBe(true);
  expect(blocked([{ positions: m.contact }], [0, -5, 0], Y, 4.8)).toBe(false);
}
it("retains both sightlines, 49 actual joins and a single transverse installation at three LODs", async () => {
  let digest: string | undefined;
  let previous = Infinity;
  for (const lod of [0, 1, 2] as const) {
    const m = await buildDeathStarDeck(lod, { cutaway: lod === 1 });
    expect(m.occurrences).toHaveLength(49);
    expect(m.seams).toHaveLength(49);
    expect(m.facts["Shared images"]).toBe(lod === 2 ? 0 : 1);
    expect(m.facts["Suspension sockets"]).toBe(18);
    expect(m.triangles).toBeLessThan(previous);
    previous = m.triangles;
    digest ??= sha(m.contact);
    expect(sha(m.contact)).toBe(digest);
    expect(m.entry.room).toBe("arrival");
    checkThresholds(m);
    sightline(m);
    opticalLine(m);
  }
}, 20000);
it("fits a changed bay span, lowering, even panes and asymmetric trim without changing walking roles", async () => {
  const m = await buildDeathStarDeck(2, {
    upper: 6.4,
    width: 59.5,
    height: 23,
    depth: 47.5,
    panes: 6,
    sill: 0.9,
    window: 0.82,
    rings: 9,
    bridges: 4,
    seats: 2,
    radius: 0.33,
  });
  expect(m.views[1]?.bay).toEqual([96.75, 0, 46.75]);
  expect(m.facts["Suspension sockets"]).toBe(16);
  checkThresholds(m);
  sightline(m);
  opticalLine(m);
});
it("fits an independent Levels approach, not a connector identified by name", async () => {
  const m = await buildFlightOverlook(2);
  const entry = m.sockets[0];
  if (!entry) throw Error("Missing entry");
  const run = planLevel({
    seed: 318,
    rooms: [
      { id: "receive", shape: "box", at: [0, 0, 0], width: 6, depth: 42, height: 5.6 },
      { id: "lobby", shape: "box", width: 12, depth: 12, height: 5.2 },
    ],
    links: [
      {
        id: "arrive",
        from: "receive",
        to: "lobby",
        bearing: -90,
        run: 10,
        width: 4.2,
        height: 3.8,
        profile: "square",
        door: "none",
      },
    ],
  }).links[0];
  if (!run) throw Error("Missing adapter");
  expect(matchPassageEndpoint(entry, run)).toBe(0);
  expect(() => matchPassageEndpoint({ ...entry, width: 4.19 }, run)).toThrow();
});
it("keeps intrinsic pigment independent of lamp colour and intensity, including a dark corridor", async () => {
  const lit = await buildFlightBay(1, { accent: 0xff0000, intensity: 3 });
  const dark = await buildFlightBay(1, { accent: 0x0000ff, intensity: 0 });
  function diffuse(draws: readonly GalleryMesh[]) {
    return draws.flatMap((d) =>
      d.surfaceMap ? [[d.material, d.color, sha(d.surfaceMap.rgba), sha(d.surfaceMap.uv)]] : [],
    );
  }
  expect(diffuse(lit.complete).length).toBeGreaterThan(0);
  expect(diffuse(lit.complete)).toEqual(diffuse(dark.complete));
  expect(lit.complete.some((d) => (d.emission ?? 0) > 0)).toBe(true);
  expect(dark.complete.every((d) => !d.emission && !d.colors)).toBe(true);
});
it("verifies the uncut structural streams of each card using the independent SDK validator", async () => {
  for (const lod of [0, 1, 2] as const)
    for (const build of [buildFlightBay, buildFlightOverlook, buildLightGallery]) {
      const m = await build(lod, { cutaway: true });
      expect((await verifyStation(m)).triangles).toBe(m.triangles);
      expect(m.meshes.reduce((a, b) => a + b.indices.length / 3, 0)).toBeLessThan(m.triangles);
    }
  expect(deathStarFlightCards).toHaveLength(4);
  await expect(buildFlightBay(1, { seats: 2.5 })).rejects.toThrow();
  await expect(buildFlightOverlook(0, { sill: NaN })).rejects.toThrow();
}, 20000);

it("registers all thirteen interior builders once in the production Models pack", () => {
  const cards = [...deathStarFlightCards, ...stationCards];
  expect(cards).toHaveLength(13);
  for (const card of cards) {
    expect(card.category).toBe("Levels");
    const registered = starWarsGallery.filter(({ id }) => card.id === id);
    expect(registered).toHaveLength(1);
    expect(registered[0]?.fields.slice(0, -1)).toEqual(card.fields);
    expect(registered[0]?.fields.at(-1)?.key).toBe("destructible");
    expect(registered[0]?.presets).toEqual(
      card.presets.map((p) => ({ ...p, values: { ...p.values, destructible: false } })),
    );
  }
  expect(starWarsGallery.some(({ id }) => id === "death-star")).toBe(true);
});
