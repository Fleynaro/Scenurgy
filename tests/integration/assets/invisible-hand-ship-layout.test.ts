import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  auditShipLayout,
  buildInvisibleHandLayout,
  shipLayoutBudget,
  shipLayoutDefaults,
  shipLayoutFields,
  shipLayoutGallery,
  shipLayoutPresets,
  type ShipLayoutControls,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/ship-layout";

type Deck = Awaited<ReturnType<typeof buildInvisibleHandLayout>>;
type Join = Deck["joins"][number];
const digest = (s: Deck) => createHash("sha256").update(s.contact).digest("hex");

/** Inspect both owners' installed triangle buffers. An intact decorative cap
 * can cover an otherwise valid contact aperture; a hidden collider can block
 * an optically open one. Neither the survey mask nor port names are evidence. */
function checkOpening(s: Deck, { owner, via, socket }: Join) {
  const k = Math.abs(Math.cos(socket.yaw)) > 0.5 ? 0 : 2;
  const across = k === 0 ? 2 : 0;
  const u = socket.at[across],
    v = socket.at[1],
    d = socket.at[k];
  for (const key of [owner, via]) {
    const o = s.occurrences.find((x) => x.id === key);
    if (!o) throw Error("missing " + key);
    const solids = s.contact.subarray(o.firstContact, o.firstContact + o.contactLength);
    const optics = s.complete.slice(o.firstDraw, o.firstDraw + o.draws);
    for (const { positions: p, indices: i } of [
      ...optics,
      { positions: solids, indices: undefined },
    ]) {
      const count = i?.length ?? p.length / 3;
      for (let t = 0; t < count; t += 3) {
        const a = 3 * (i?.[t] ?? t),
          b = 3 * (i?.[t + 1] ?? t + 1),
          c = 3 * (i?.[t + 2] ?? t + 2);
        const az = (p[a + k] ?? NaN) - d,
          bz = (p[b + k] ?? NaN) - d,
          cz = (p[c + k] ?? NaN) - d;
        if (Math.min(az, bz, cz) > 0.2 || Math.max(az, bz, cz) < -0.2) continue;
        const ax = (p[a + across] ?? NaN) - u,
          ay = (p[a + 1] ?? NaN) - v;
        const ux = (p[b + across] ?? NaN) - u - ax,
          uy = (p[b + 1] ?? NaN) - v - ay;
        const vx = (p[c + across] ?? NaN) - u - ax,
          vy = (p[c + 1] ?? NaN) - v - ay;
        const det = ux * vy - uy * vx;
        if (Math.abs(det) < 1e-10) continue;
        for (const x of [-0.32, 0, 0.32])
          for (const y of [0.25, 0.98, 1.75]) {
            const r = ((x - ax) * vy - (y - ay) * vx) / det,
              h = ((y - ay) * ux - (x - ax) * uy) / det;
            if (r < -1e-7 || h < -1e-7 || r + h > 1.0000001) continue;
            if (Math.abs(az + (bz - az) * r + (cz - az) * h) < 0.2)
              throw Error(
                (i ? "Optical" : "Contact") + " blockage on " + key + " at " + owner + "/" + via,
              );
          }
      }
    }
  }
}

/** A static lift is not a traversable shortcut. Split its landings and
 * verify independent flight-deck and upper-deck connected components. */
function checkFitting(s: Deck) {
  expect(s.occurrences).toHaveLength(22);
  expect(s.joins).toHaveLength(23);
  const ports = s.construction.attachments.filter((p) => p.contract === "levels:Passage");
  const used = s.joins.flatMap((j) => [j.roomPort.id, j.corridorPort.id]);
  expect(used.sort()).toEqual(ports.map((p) => p.id).sort());
  expect(new Set(used).size).toBe(46);
  const graph = new Map<string, Set<string>>();
  for (const j of s.joins) {
    const { owner, via, socket } = j;
    checkOpening(s, j);
    const name = (id: string) => (id === "shaft" ? (socket.at[1] > 1 ? "top" : "base") : id);
    for (const [a, b] of [
      [name(owner), name(via)],
      [name(via), name(owner)],
    ] as const) {
      const links = graph.get(a) ?? new Set<string>();
      links.add(b);
      graph.set(a, links);
    }
  }
  const group = (start: string) => {
    const seen = new Set([start]);
    for (const id of seen) for (const next of graph.get(id) ?? []) seen.add(next);
    return seen;
  };
  expect(group("bridge").size).toBe(20);
  expect(group("bridge").has("base")).toBe(true);
  expect(group("top")).toEqual(new Set(["quarters", "upper-transfer", "top"]));
  expect(graph.get("hangar")?.size).toBe(4);
  expect(graph.get("bridge")).toEqual(new Set(["pods"]));
  expect(graph.get("pods")).toEqual(new Set(["bridge", "bridge-link"]));
  expect(s.layout.hangar).toEqual([0, 0, 0]);
  expect(s.layout.bridge[2]).toBeGreaterThan(55);
  expect(s.layout.quarters[2]).toBeLessThan(0);
  expect(s.layout.upper[0]).toBeCloseTo(s.layout.lower[0], 5);
  expect(s.layout.upper[2]).toBeCloseTo(s.layout.lower[2], 5);
  expect(s.layout.quarters[1]).toBeCloseTo(s.layout.upper[1] - 2.6, 5);
  expect(s.layout.car.motion).toBe("static");
}

it("fits every crew mouth, clears both shell layers and audits the intact ship at all LODs", async () => {
  let previous = Infinity;
  const contacts = new Set<string>();
  for (const lod of [0, 1, 2] as const) {
    const s = await buildInvisibleHandLayout(lod);
    checkFitting(s);
    expect(s.layout.upper[1]).toBeCloseTo(52, 5);
    const result = await auditShipLayout(s);
    expect(result.triangles).toBe(s.triangles);
    expect(s.bytes).toBeGreaterThanOrEqual(result.bytes);
    expect(s.bytes).toBeLessThanOrEqual(shipLayoutBudget.maxBytes);
    expect(s.triangles).toBeLessThan(previous);
    expect(s.triangles).toBeLessThanOrEqual(shipLayoutBudget.maxTriangles);
    expect(s.complete.length).toBeLessThanOrEqual(shipLayoutBudget.maxDraws);
    contacts.add(digest(s));
    previous = s.triangles;
  }
  expect(contacts.size).toBe(1);
}, 60_000);

it("re-solves asymmetric bends, tapered sections and an off-axis room without a false vertical edge", async () => {
  const edits: Partial<ShipLayoutControls> = {
    foreOffset: 2.9,
    aftOffset: -2.7,
    deckRise: 69.7,
    upperLink: 12.3,
    crewWidth: 5.6,
    crewHeight: 3.5,
    portalX: -1.7,
    wells: 3,
    dockedLevel: 2,
    dockedOpen: false,
    hatchOpening: 0.45,
    podPairs: 3,
  };
  const s = await buildInvisibleHandLayout(2, edits);
  checkFitting(s);
  expect(s.layout.bridge[0]).toBeCloseTo(2.9, 5);
  expect(s.layout.lower[0]).toBeCloseTo(-2.7, 5);
  expect(s.layout.upper[1]).toBeCloseTo(69.7, 5);
  expect(s.layout.hatches).toBe(6);
  expect(s.layout.car).toEqual({ landing: 2, open: false, motion: "static" });
  const t = await buildInvisibleHandLayout(2, { ...edits, cutaway: false });
  expect(digest(t)).toEqual(digest(s));
  expect(t.joins).toEqual(s.joins);
  expect(t.meshes).toBe(t.complete);
  expect(s.meshes.length).toBeLessThan(t.meshes.length);
  const slots = new Set(s.construction.slots.map((x) => x.id));
  const parts = new Set<string>(s.construction.parts.map((x) => x.id));
  expect(
    s.meshes.every(
      (m) =>
        m.surfaces?.length &&
        m.surfaces.every((x) => parts.has(x.part) && slots.has(x.slot)) &&
        m.surfaces.reduce((n, r) => n + r.indexCount, 0) === m.indices.length,
    ),
  ).toBe(true);
}, 30_000);

it("builds every editable gallery preset through the public entry point", async () => {
  expect(shipLayoutFields).toHaveLength(Object.keys(shipLayoutDefaults).length + 1);
  for (const { values } of shipLayoutPresets) {
    const { facts, meshes } = await shipLayoutGallery.build(values);
    expect(facts?.["Vertical rise (m)"]).toBe(values.deckRise);
    expect(facts?.["Verified Levels seams"]).toBe(23);
    expect(facts?.["Capsule hatches"]).toBe(Number(values.podPairs) * 2);
    expect(meshes.length).toBeGreaterThan(0);
  }
}, 30_000);

it("rejects invalid controls before installing rooms", async () => {
  for (const patch of [
    { deckRise: NaN },
    { pitch: 2.9 },
    { podPairs: 2.5 },
    { crewWidth: 6.1 },
    { lod: 1 },
    { unknown: true },
  ]) {
    await expect(
      buildInvisibleHandLayout(0, patch as Partial<ShipLayoutControls>),
    ).rejects.toThrow();
  }
});
