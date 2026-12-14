import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { applyPose, type GalleryMesh, type GalleryBuilder } from "@scenurgy/asset-sdk";
import type { Socket } from "@scenurgy/levels-pack";
import type { Vec3 } from "@scenurgy/contracts";
import {
  buildTempleLift,
  templeLiftCard,
  planTempleLift,
} from "@scenurgy/star-wars-pack/levels/jedi-temple/lift";
import { verifyJediHall } from "@scenurgy/star-wars-pack/levels/jedi-temple/halls";
import gallery from "@scenurgy/star-wars-pack/gallery";
import pack from "@scenurgy/star-wars-pack/manifest";
import {
  buildTempleAssembly,
  templeAssemblyCard,
  templeBudget,
  templeControls,
  verifyTempleAssembly,
  matchTempleDoors,
  reserveTempleModules,
  type TempleDoor,
  type TempleJoin,
  type TempleModule,
} from "@scenurgy/star-wars-pack/levels/jedi-temple/assembly";
type Temple = Awaited<ReturnType<typeof buildTempleAssembly>>;

interface Stream {
  readonly positions: Float32Array;
  readonly indices?: GalleryMesh["indices"];
}
/** Barycentric coordinates on the plane perpendicular to a principal
 * axis. Supports both the collision soup and indexed optical geometry.
 * Relative distances may be negative: this line straddles a doorway. */
function crosses(streams: readonly Stream[], at: Vec3, k: 0 | 1 | 2, tolerance: number) {
  const u = (k + 1) % 3,
    v = (k + 2) % 3;
  for (const { positions: p, indices: t } of streams) {
    for (let i = 0; i < (t?.length ?? p.length / 3); i += 3) {
      const a = 3 * (t?.[i] ?? i),
        b = 3 * (t?.[i + 1] ?? i + 1),
        c = 3 * (t?.[i + 2] ?? i + 2);
      const x = p[a + k] ?? NaN,
        y = p[b + k] ?? NaN,
        z = p[c + k] ?? NaN;
      if (Math.min(x, y, z) > at[k] + tolerance || Math.max(x, y, z) < at[k] - tolerance) continue;
      const au = p[a + u] ?? NaN,
        av = p[a + v] ?? NaN;
      const bu = (p[b + u] ?? NaN) - au,
        bv = (p[b + v] ?? NaN) - av;
      const cu = (p[c + u] ?? NaN) - au,
        cv = (p[c + v] ?? NaN) - av;
      const du = (at[u] ?? NaN) - au,
        dv = (at[v] ?? NaN) - av;
      const area = bu * cv - bv * cu;
      if (Math.abs(area) < 1e-10) continue;
      const f = (du * cv - dv * cu) / area,
        g = (bu * dv - bv * du) / area;
      if (
        f >= -1e-6 &&
        g >= -1e-6 &&
        f + g <= 1.000001 &&
        Math.abs(x + (y - x) * f + (z - x) * g - at[k]) <= tolerance
      )
        return true;
    }
  }
  return false;
}
/** Actual tread and clear aperture, in placed coordinates. The three
 * lateral rays stay well outside any allowed stair nosing or door jamb. */
function physicalChecks(t: Temple) {
  let steps = 0;
  for (const m of t.modules) {
    const o = t.occurrences.find((o) => o.id === m.id);
    if (!o) throw Error("Missing occurrence " + m.id);
    const solid = [
      { positions: t.contact.subarray(o.firstContact, o.firstContact + o.contactLength) },
    ];
    const visible = t.complete.slice(o.firstDraw, o.firstDraw + o.draws);
    for (const socket of m.sockets) {
      const [x, y, z] = socket.at,
        dx = Math.cos(socket.yaw),
        dz = Math.sin(socket.yaw);
      for (const lateral of [-1.06, 0, 1.06]) {
        const u = x - lateral * dz,
          v = z + lateral * dx;
        const station: Vec3 = [u - 0.09 * dx, y, v - 0.09 * dz];
        for (const group of [solid, visible]) {
          if (!crosses(group, station, 1, 1e-4))
            throw Error("Unfinished floor: " + m.id + "/" + socket.via);
          for (const h of [0.1, 1.47, 2.69])
            if (crosses(group, [u, y + h, v], Math.abs(dx) > 0.5 ? 0 : 2, 0.09))
              throw Error("Doorway obstructed: " + m.id + "/" + socket.via);
        }
      }
    }
    function tread(local: Vec3) {
      const point = applyPose(local, m.pose);
      if (!crosses(solid, point, 1, 1e-4) || !crosses(visible, point, 1, 1e-4))
        throw Error("Missing optical or collision tread: " + m.id + " " + point.join(","));
      steps++;
    }
    if (m.stair)
      for (const bay of m.stair.bays) {
        const { riser, tread: going } = m.stair.c;
        for (let i = 0; i < bay.steps; i++)
          tread([0, bay.y + (i + 1) * riser, bay.end + (i + 0.5) * going]);
      }
    // The main stair and the theatre return are built inside their owners,
    // not invented by the assembly's socket graph. Inspect their actual steps.
    if (m.id === "skylight")
      for (let i = 0; i < 15; i++)
        tread([
          0,
          ((i + 1) * t.settings.terrace) / 15,
          t.settings.hallDepth / 2 - 8.2 + ((i + 0.5) * 5.15) / 15,
        ]);
    if (m.id === "briefing")
      for (let i = 0; i < 12; i++) tread([0, (-i * 1.95) / 12, -8.8 + 1 + ((i + 0.5) * 4) / 12]);
  }
  return steps;
}
/** Neither multi-storey room has an internal path between its two doors
 * at different heights. Treat them as separate components. A false
 * adjacency from grouping just by module ID would make this test pass
 * after removal of the only route up a storey. */
function reached(entrance: TempleDoor, joins: readonly TempleJoin[]) {
  const node = ({ id, socket }: TempleDoor) =>
    id === "council-lift"
      ? id + "." + socket.via
      : id === "procession" || id === "archives"
        ? id + (socket.via.endsWith("-high") ? ".high" : ".low")
        : id;
  const connected = new Set([node(entrance)]);
  for (let count = -1; count !== connected.size; ) {
    count = connected.size;
    for (const pair of joins) {
      const u = node(pair.a),
        v = node(pair.b);
      if (connected.has(u) || connected.has(v)) {
        connected.add(u);
        connected.add(v);
      }
    }
  }
  return connected;
}
function moduleNamed(t: Temple, id: string): TempleModule {
  const item = t.modules.find((m) => m.id === id);
  if (!item) throw Error("Missing space: " + id);
  return item;
}
/** Read occupied envelopes reconstructed from whole collision and optical
 * streams. Merely being higher is not enough: both plans must overlap. */
function checkLayout(t: Temple) {
  const room = (id: string) => moduleNamed(t, id);
  const top = room("skylight").bounds,
    base = room("procession").bounds;
  expect(top.min[1]).toBeGreaterThan(base.max[1]);
  for (const k of [0, 2] as const) {
    expect(Math.min(top.max[k], base.max[k]) - Math.max(top.min[k], base.min[k])).toBeGreaterThan(
      30,
    );
    expect(room("skylight").pose.position[k]).toBeCloseTo(room("procession").pose.position[k]);
  }
  expect(room("archives").bounds.max[0]).toBeLessThan(top.min[0]);
  expect(room("hangar").bounds.max[2]).toBeLessThan(top.min[2]);
  expect(room("stack").bounds.min[2]).toBeGreaterThan(base.max[2]);
  expect(room("rotunda").bounds.max[0]).toBeLessThan(base.min[0]);
  expect(room("rotunda").bounds.min[2]).toBeGreaterThan(base.max[2]);
  expect(room("council").pose.position[1]).toBeGreaterThan(room("archives").pose.position[1]);
  expect(room("council").bounds.min[0]).toBeGreaterThan(room("hangar").bounds.max[0]);
  const seen = reached(t.entrance, t.joins);
  expect(seen.size).toBe(t.modules.length + (t.transfer ? 1 : 2));
  if (t.transfer) {
    expect(seen.has("council")).toBe(false);
    const high = t.joins.flatMap((j) => [j.a, j.b]).find((d) => d.id === "council");
    if (!high) throw Error("Missing link to Council");
    expect([...reached(high, t.joins)].sort()).toEqual(["council", "council-lift.upper"]);
    expect(t.transfer.mode).toBe("static");
    const bank = room(t.transfer.id);
    for (const s of t.transfer.stops) {
      const at = bank.sockets.find((d) => d.via === s.id)?.at;
      expect(at).toEqual(applyPose(s.mouth.at, bank.pose));
    }
  }
  expect(seen.size).toBe(36);
  for (const id of [
    "archives.low",
    "archives.high",
    "procession.low",
    "procession.high",
    t.transfer ? "council-lift.lower" : "council",
    "rotunda",
    "stack",
    "beacon",
    "briefing",
    "laboratory",
    "hangar",
    "skylight",
  ])
    expect(seen.has(id), id).toBe(true);
  for (const [outage, target] of [
    ["west-lower", "procession.high"],
    ["east-upper", "skylight"],
    ["library-upper", "archives.high"],
    t.transfer
      ? (["council-approach", "council-lift.lower"] as const)
      : (["ascent", "council"] as const),
  ] as const) {
    const broken = t.joins.filter((j) => j.a.id !== outage && j.b.id !== outage);
    expect(reached(t.entrance, broken).has(target), outage).toBe(false);
  }
  expect(t.sockets).toEqual([t.entrance.socket]);
  expect(t.construction.attachments.filter((p) => p.contract === "levels:Passage")).toHaveLength(
    2 * t.joins.length + 1,
  );
  for (const { a, b } of t.joins) {
    expect(a.socket.at[1]).toBeCloseTo(b.socket.at[1], 6);
    expect(Math.cos(a.socket.yaw - b.socket.yaw)).toBeCloseTo(-1, 6);
  }
}
it("mates and inspects every real threshold, step, optical owner and deck at three LODs", async () => {
  const symbols = new Set<string>((await pack.assets()).current.manifest.symbols.map((s) => s.id));
  const physical = new Set<string>();
  let previous = Infinity;
  for (const lod of [0, 1, 2] as const) {
    const t = await buildTempleAssembly(lod, { cutaway: lod !== 1 });
    checkLayout(t);
    expect(physicalChecks(t)).toBe(163);
    expect((await verifyTempleAssembly(t)).triangles).toBe(t.triangles);
    expect(t.triangles).toBeLessThan(previous);
    previous = t.triangles;
    expect(t.bytes).toBeLessThan(templeBudget.maxBytes);
    expect(t.construction.parts.every((p) => symbols.has(p.type))).toBe(true);
    expect(
      t.construction.slots.every((s) => symbols.has(s.substance) && symbols.has(s.appearance)),
    ).toBe(true);
    expect(t.meshes.length < t.complete.length).toBe(lod !== 1);
    physical.add(
      createHash("sha256")
        .update(t.contact)
        .update(
          JSON.stringify([
            t.joins,
            t.construction.attachments,
            t.construction.supports,
            t.construction.colliders,
          ]),
        )
        .digest("hex"),
    );
  }
  expect(physical.size).toBe(1);
}, 60000);

it("resolves the shared gallery registration, including empty and partly occupied hangars", async () => {
  const card: GalleryBuilder | undefined = gallery.find((b) => b.id === templeAssemblyCard.id);
  if (!card) throw Error("Missing assembly in Models");
  expect(card.presets).toHaveLength(3);
  for (const [i, p] of card.presets.entries()) {
    const view = await card.build({ ...p.values, lod: 2 });
    expect(view.facts?.["Parked LAAT/i"]).toBe(2 - i);
    expect(view.facts?.["Fitted thresholds"]).toBe(36);
    expect(view.meshes.length).toBeGreaterThan(200);
  }
}, 30000);

it("admits a non-preset high crossing and a short, wide Council ascent", async () => {
  const t = await buildTempleAssembly(2, {
    westRiser: 0.17,
    eastRiser: 0.18,
    hallDepth: 42,
    stairWidth: 5.6,
    councilStairs: true,
    towerFlights: 5,
    towerSteps: 13,
    terrace: 2,
    returnLength: 26,
    stacks: 3,
    galleryBays: 7,
    west: false,
    crystal: 0xaf2711,
  });
  checkLayout(t);
  expect(physicalChecks(t)).toBe(228);
  expect(moduleNamed(t, "council").pose.position[1]).toBeCloseTo(6.8 + 10.8 + 2 + 65 * 0.18);
}, 30000);
it("rejects incompatible elevations, duplicate reservations, gaps and reversed normals", () => {
  expect(() => templeControls(1, { eastRiser: 0.15, westRiser: 0.14 })).toThrow(/overlapping/i);
  expect(() => templeControls(1, { towerFlights: 6.5 })).toThrow();
  const s: Socket = {
    at: [1, 2, 3],
    width: 2.4,
    height: 2.8,
    profile: "square",
    via: "test",
    yaw: 0,
  };
  for (const other of [
    s,
    { ...s, width: 2.5, yaw: Math.PI },
    { ...s, at: [1, 2.01, 3] as const, yaw: Math.PI },
  ]) {
    expect(() => {
      matchTempleDoors(s, other);
    }).toThrow();
  }
  const bounds = { min: [-1, 0, -1] as const, max: [1, 2, 1] as const };
  expect(() => {
    reserveTempleModules([
      { id: "a", bounds },
      { id: "b", bounds },
    ]);
  }).toThrow(/overlapping/i);
});

it("keeps the original high Council datum and all unrelated room poses", async () => {
  const [current, old] = await Promise.all([
    buildTempleAssembly(2),
    buildTempleAssembly(2, { councilStairs: true }),
  ]);
  expect(current.transfer?.parkedAt).toBe("lower");
  expect(old.transfer).toBeUndefined();
  expect(current.facts["Council rise (m)"]).toBeCloseTo(37.5);
  for (const m of old.modules) {
    if (m.id === "ascent") continue;
    const { pose } = moduleNamed(current, m.id);
    for (const k of [0, 1, 2] as const) expect(pose.position[k]).toBeCloseTo(m.pose.position[k], 6);
    // A quaternion and its negation describe exactly the same bearing.
    const dot = pose.rotation.reduce((a, x, i) => a + x * (m.pose.rotation[i] ?? NaN), 0);
    expect(Math.abs(dot)).toBeCloseTo(1, 8);
  }
}, 30000);

it("guards the lift well with physical, visible landing and car leaves at both parking poses and all LODs", async () => {
  const card: GalleryBuilder | undefined = gallery.find((b) => b.id === templeLiftCard.id);
  if (!card) throw Error("Missing lift in Models");
  expect(card.presets).toHaveLength(3);
  for (const p of card.presets) {
    // Models alone owns the transient inspection switch. Keep the strict
    // physical provider free of preview-only controls at every LOD.
    const { destructible, ...construction } = p.values;
    expect(destructible).toBe(false);
    expect(construction).toEqual(templeLiftCard.presets.find((q) => q.name === p.name)?.values);
    const hashes = new Set<string>();
    let count = Infinity;
    for (const lod of [0, 1, 2] as const) {
      const t = await buildTempleLift(lod, construction);
      expect((await verifyJediHall(t)).triangles).toBe(t.facts.Triangles);
      expect(t.facts.Triangles).toBeLessThan(count);
      count = t.facts.Triangles;
      hashes.add(createHash("sha256").update(t.contact).digest("hex"));
      const doors = t.transfer.stops;
      const parked = doors.filter((s) => s.parked);
      expect(parked).toHaveLength(1);
      const cab = t.construction.parts.find((m) => m.id === t.transfer.plug.part);
      expect(cab?.pose).toEqual(parked[0]?.receiver.pose);
      expect(t.transfer.plug.pose.position).toEqual([0, 0, 0]);
      const { well, carZ, end, c } = t.plan;
      for (const s of doors) {
        const approach = s.side;
        expect(s.closed).toBe(!s.parked || !c.openParked);
        expect(s.receiver.contract).toBe(t.transfer.plug.contract);
        for (const group of [[{ positions: t.contact }], t.complete]) {
          for (const x of [-0.64, 0.31, 0.64]) {
            for (const y of [0.21, 1.18, 2.07]) {
              const eye = s.floor + y;
              expect(crosses(group, [x, eye, approach * (well + 0.04)], 2, 0.036)).toBe(s.closed);
              if (s.parked) {
                expect(crosses(group, [x, eye, approach * (carZ - 0.1)], 2, 0.038)).toBe(s.closed);
                // A through-car has a rear door even where no landing exists.
                expect(crosses(group, [x, eye, -approach * (carZ - 0.1)], 2, 0.038)).toBe(true);
                if (!s.closed)
                  expect(crosses(group, [x, eye, (approach * end) / 2], 2, end / 2)).toBe(false);
              }
            }
            // Probe the sill on both sides of the metal joint as well as
            // the full span of the flight-free cabin approach.
            if (!s.closed)
              for (const z of [
                end - 0.01,
                (end + well) / 2,
                well + 0.01,
                well - 0.01,
                well - 0.09,
                carZ + 0.01,
                carZ - 0.01,
                0,
              ]) {
                expect(crosses(group, [x, s.floor, approach * z], 1, 0.0001)).toBe(true);
              }
          }
        }
      }
    }
    expect(hashes.size).toBe(1);
  }
  expect(() => planTempleLift(0, { landing: 1.5 })).toThrow();
  expect(() => planTempleLift(2, { rise: 4.7 })).toThrow();
}, 30000);
