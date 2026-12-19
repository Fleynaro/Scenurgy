import { expect, it } from "vitest";
import { parseDurableId, type Vec3 } from "@scenurgy/contracts";
import {
  buildMustafar,
  buildMustafarPart,
  components,
  verifyMustafar,
  verifyMustafarPart,
  read,
  survey,
  mustafarCards,
  type Edits,
} from "@scenurgy/star-wars-pack/levels/mustafar";
import { createGroundedTraversal } from "../../../apps/client/physics/traversal";
import { withNativeContacts } from "../physics/native-contact-chamber";
import { blocked } from "./triangle-contact-fixture";

const tiers = [0, 1, 2] as const;
const changed: Edits = {
  chamberWidth: 23,
  chamberDepth: 19.8,
  gateDepth: 2,
  seats: 10,
  spacing: 1.4,
  conferenceWidth: 9.4,
  tableWidth: 3.2,
  padRadius: 20,
  passageDepth: 20,
  passageWidth: 5.4,
  fixturePitch: 1.5,
  reach: 53.5,
  pipeRadius: 2.2,
  rockSeed: 187,
  relief: 1.6,
  lavaDrop: 6,
  consoleBanks: 3,
  gantryRise: 5,
  drum: 32,
  spires: 6,
  stageCount: 8,
};
it.each(components)(
  "validates the intact %s at every mesh tier; a material or camera edit cannot move a socket",
  async (kind) => {
    const models = await Promise.all(tiers.map((lod) => buildMustafarPart(kind, lod)));
    const first = models[0];
    if (!first) throw Error("Missing assembly");
    for (const m of models) {
      await verifyMustafarPart(m);
      expect(m.sockets).toEqual(first.sockets);
      expect(m.contact.length).toBeGreaterThan(0);
      expect(m.triangles).toBeLessThanOrEqual(first.triangles);
    }
    const last = models.at(-1);
    expect(last?.triangles).toBeLessThan(first.triangles);
  },
  30000,
);

type Site = Awaited<ReturnType<typeof buildMustafar>>;
function check(t: Site) {
  expect(t.joins.length).toBe(32);
  expect(t.occurrences.length).toBe(32);
  expect(t.hazard.length).toBeGreaterThan(0);
  expect(t.mechanisms.controls).toHaveLength(4);
  // Each portal has its own two independently scoped leaves, never a global
  // "open all doors" transform on an entire room or its contact.
  const moving = t.mechanisms.controls.flatMap((c) => c.outputs.map((o) => o.part));
  expect(new Set(moving).size).toBe(moving.length);
  for (const { a, b } of t.joins) {
    const [x, y, z] = a.socket.at;
    const n: Vec3 = [Math.cos(a.socket.yaw), 0, Math.sin(a.socket.yaw)];
    expect(Math.cos(a.socket.yaw - b.socket.yaw)).toBeCloseTo(-1, 6);
    for (const mesh of [t.complete, [{ positions: t.contact }]]) {
      for (const h of [0.31, 1.55])
        expect(blocked(mesh, [x, y + h, z], n, 0.43), a.id + "/" + b.id).toBe(false);
      for (const d of [-0.14, 0.14])
        expect(
          blocked(mesh, [x + n[0] * d, y, z + n[2] * d], [0, 1, 0], 0.055),
          a.id + "/" + b.id,
        ).toBe(true);
    }
  }
}
it("uses mating faces of actual castings, including a changed pad chord and the river-bank dock", async () => {
  const near = await buildMustafar(0, changed);
  await verifyMustafar(near);
  check(near);
  const far = await buildMustafar(2, { ...changed, cutaway: true });
  await verifyMustafar(far);
  check(far);
  expect(far.triangles).toBeLessThan(near.triangles * 0.5);
  expect(far.joins).toEqual(near.joins);
  expect(far.contact.length).toBe(near.contact.length);
  expect(far.meshes.reduce((n, m) => n + m.indices.length, 0)).toBeLessThan(far.triangles * 3);
}, 20000);

it("builds every standalone preset and all site viewpoints from admitted settings", async () => {
  expect(new Set(mustafarCards.map((m) => m.id)).size).toBe(components.length + 1);
  for (const card of mustafarCards)
    for (const p of card.presets) {
      const m = await card.build(p.values);
      expect(m.meshes.length, card.id).toBeGreaterThan(0);
    }
}, 30000);

// Use a single reset on the pad. Every metre of the return trip, including
// both sides of every joined threshold, uses production grounded movement.
async function traverse(edits: Edits) {
  const p = read(1, edits),
    s = survey(p),
    t = await buildMustafar(1, p);
  const frame = parseDurableId("walk:mustafar", "");
  const bodies = t.occurrences.map((o) => {
    const positions = t.contact.subarray(o.firstContact, o.firstContact + o.contactLength);
    return {
      owner: parseDurableId("walk:" + o.id, ""),
      contact: {
        positions,
        indices: Uint32Array.from({ length: positions.length / 3 }, (_, i) => i),
      },
    };
  });
  const actor = {
    height: 1.8,
    radius: 0.35,
    stepMetres: 0.1,
    maxGrade: 0.5,
    skinMetres: 0.02,
    groundSearchMetres: 0.3,
    endpointError: 0.0005,
  };
  return withNativeContacts(
    {
      frame,
      bodies,
      covered: { min: [-150, -80, -150], max: [150, 120, 150] },
      profile: { ...actor, maxDistance: 3 },
    },
    (_, { scene, domain }) => {
      let tick = 0,
        distance = 0;
      const current = () => ({ ...domain, tick });
      const w = createGroundedTraversal(scene, current, actor);
      const seen = new Set<string>();
      function pose() {
        const v = w.snapshot();
        if (!v) throw Error("Lost walker");
        seen.add(v.support);
        return v;
      }
      function go(k: 0 | 2, target: number) {
        for (let i = 0; i < 1200; i++) {
          const prev = pose(),
            d = target - prev.centre[k];
          if (Math.abs(d) < 1e-4) return;
          const u = Math.max(-1, Math.min(1, d / actor.stepMetres));
          tick++;
          const r = w.step(current(), k === 0 ? [u, 0] : [0, u]);
          const next = pose().centre;
          distance += Math.hypot(
            next[0] - prev.centre[0],
            next[1] - prev.centre[1],
            next[2] - prev.centre[2],
          );
          if (r.kind !== "Idle" && r.kind !== "Moved")
            throw Error(JSON.stringify({ prev, target, k, r }));
        }
        throw Error("No progress on the route");
      }
      try {
        expect(w.reset(current(), [0, 1, s.pad])).toMatchObject({ kind: "Placed" });
        const start = pose().centre;
        const entry = s.north + s.d + 1.21;
        go(2, s.landingZ);
        go(0, s.controlX - 1.25);
        go(0, 0);
        go(2, entry);
        go(0, 3.34);
        go(2, 2 * s.conference - entry - 0.72);
        go(2, entry);
        go(0, 0);
        go(2, 0);
        go(0, s.gallery);
        go(2, s.branch);
        go(0, p.reach - 3.26);
        // Circumnavigate the solid scanner instead of passing through its body.
        // A rectangular bypass would clip the rail. Two diagonal chords stay
        // inside the annular footway until both feet are back over the conduit.
        for (const sign of [-1, 1]) {
          const from = sign < 0 ? 0 : 16;
          for (let i = 1; i <= 16; i++) {
            const a = Math.PI * ((from + i) / 32);
            go(0, p.reach - 3.26 * Math.cos(a));
            go(2, s.branch + 3.26 * Math.sin(a));
          }
        }
        go(0, s.plantX);
        go(2, s.landingZ);
        expect(pose().centre[1]).toBeCloseTo(start[1] + p.gantryRise, 2);
        go(0, 0);
        go(2, 0);
        go(0, s.gallery);
        go(2, s.branch);
        go(2, s.returnZ);
        go(0, s.bankX);
        go(2, s.bankZ + 4);
        expect(pose().centre[1]).toBeCloseTo(start[1] - 2, 2);
        expect(seen).toEqual(new Set(bodies.map((b) => b.owner)));
        go(2, s.returnZ);
        go(0, s.gallery);
        go(2, 0);
        go(0, 0);
        go(2, s.pad);
        // Include the return legs. A shortcut, skipped branch or accidental
        // extra teleport must not silently shorten this to a bounds check.
        expect(distance).toBeCloseTo(p.gantryRise === 4 ? 646.87 : 661.9, 1);
        expect(tick).toBeGreaterThan(6400);
        for (const i of [0, 1, 2] as const) expect(pose().centre[i]).toBeCloseTo(start[i], 3);
      } finally {
        w.dispose();
      }
    },
  );
}
it("walks every dry occurrence and climbs back without a teleport on native Havok", async () => {
  await traverse({});
  await traverse(changed);
}, 60000);

it("admits all ten physical camera hints and preserves terrain and independent door controls at each material grade", async () => {
  const { default: cards } = await import("@scenurgy/star-wars-pack/gallery");
  const { createGalleryDamageSession } = await import("@scenurgy/asset-runtime");
  const { admittedStage } = await import("../../../apps/client/gallery/rendering/quality");
  const card = cards.find((m) => m.id === "mustafar-facility");
  if (!card?.buildInspection) throw Error("No connected site in Models");
  const cameras = new Set<string>(),
    byteCounts: number[] = [];
  const grades = ["eco", "standard", "hd", "ultra"] as const;
  for (const [i, p] of card.presets.entries()) {
    const m = await card.buildInspection(p.values, grades[i] ?? "hd");
    const stage = admittedStage(m.stage);
    if (!stage?.camera) throw Error("Invalid stage or default orbit at " + p.name);
    cameras.add(JSON.stringify(stage.camera));
    expect(m.mechanisms?.controls.length).toBe(4);
    expect(m.meshes.some((k) => !!k.stock)).toBe(true);
    byteCounts.push(Math.max(...m.meshes.map((k) => k.surfaceMap?.rgba.byteLength ?? 0)));
  }
  expect(cameras.size).toBe(10);
  expect(new Set(byteCounts).size).toBeGreaterThanOrEqual(3);
  for (const row of cards.filter((m) => m.id.startsWith("mustafar-") && m.category === "Levels")) {
    const v = row.presets[0]?.values;
    if (!v) throw Error("Missing defaults");
    const baked = await row.build({ ...v, destructible: true });
    expect(baked.fracture?.body, row.id).toBe("anchored");
    if (row.id === "mustafar-conference") {
      // Probe opposite seats through one shared draw; picking the nearest
      // layer tests the backrests face outward, not through the table.
      const session = createGalleryDamageSession(baked);
      for (const side of [-1, 1] as const) {
        const wing = side < 0 ? "west" : "east";
        const seat = session.pick([side * 1.79, 1.12, 0.575], [side, 0, 0], 0.5);
        expect(seat?.part).toMatch(new RegExp("^" + wing + "[.]seat[.]4[.]"));
        const pane = session.pick([side * 4, 1.85, 0], [side, 0, 0], 2);
        expect(pane?.part).toBe(wing + ".3.glass");
      }
      expect(session.pick([0, 1.5, 0.575], [0, -1, 0], 1)?.part).toBe("council.line.4");
    }
  }
}, 60000);
