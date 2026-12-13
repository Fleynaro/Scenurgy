import { readFaces } from "@scenurgy/generation/routes/mesh";
import { assert, expect, it } from "vitest";
import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import { walkableRooms } from "@scenurgy/levels-pack/site-stock";
import {
  inspectThrough,
  materializeThrough,
  verifySite,
  siteFlights,
  siteRangeBehavior,
  type SiteSketch,
  type SiteGeometry,
  type SitePlan,
  type Cell,
} from "@scenurgy/settlement-pack";
import {
  siteOrientationPack,
  portalSitePack,
  throughSitePack,
  contourSitePack,
  siteGeneration,
  installSiteProviders,
  restoreSite,
  siteDraft,
} from "@scenurgy/settlement-pack/specialists";
import { planSite, materializeSite, siteOutputBytes } from "../../../apps/client/compute/site";
import { siteWalker, belongsToSurvey } from "../../../apps/client/rendering/site/native-ground";
import { transport } from "../assets/site-transport";
import { roomCircuit } from "./room-walk";
import { throughCircuit } from "./through-walk";
import { front, route } from "./site-footpath";
import { throughRim } from "./through-rim";
import { withGalleryGround } from "./gallery-walk";

const q = { fallMm: 4260, gradePermille: 238, bowMm: 2550, bedMm: 1330, bank: "either" } as const;
const edition = "opposed/v1";
const packs = [
  siteOrientationPack,
  portalSitePack,
  throughSitePack(q, edition),
  contourSitePack,
  walkableRooms,
];
const signal = new AbortController().signal;
const size = 41;

/** Only one branch leaves the vestibule and the upper turn is a
 * requested leaf. The room provider, not this request, chooses where
 * to put the stairwell, turn, walls and round chamber. */
function graph(ids: string[]) {
  return {
    kind: "graph" as const,
    directed: true,
    nodes: [...new Set(ids.join(""))].sort(),
    edges: ids.map((id) => ({ id, from: id.charAt(0), to: id.charAt(1) })),
  };
}

async function publish(exit: "front" | "rear" | "upper" = "front") {
  const kit = await installSiteProviders(packs);
  const root = {
    world: parseDurableId("test:uplands", ""),
    timeline: parseDurableId("test:shore", ""),
    seed: parseWorldSeed(130751),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const sketch: SiteSketch = {
    size,
    cellSize: 5.75,
    relief: 4,
    vegetation: 0.084,
    rivers: 0,
    lakes: 0,
    style: { hue: 36, period: 0.22, richness: 0.37 },
    items: [
      { id: "lodge", form: "rooms:Interior", floors: 2, pin: [24, 32], facing: "north" },
      { id: "gap", form: "site:Explore", pin: [17, 13], facing: "south" },
      { id: "marker", form: "lamp", pin: [17, 1], facing: "south" },
    ],
    // No surface road can bypass the hill and still reach the light.
    samples: Array.from({ length: size }, (_, x) => ({ at: [x, 13], layer: "road", value: 0 })),
    links: [
      {
        kind: "connect",
        distance: 1,
        from: "lodge",
        to: "gap",
        terminals: [exit === "rear" ? "rear" : "front", "front"],
      },
      { kind: "connect", distance: 1, from: "gap", to: "marker", terminals: ["rear", "front"] },
    ],
  };
  const draft = siteDraft(root, sketch);
  const command = {
    ...draft,
    shapes: { ...draft.shapes, rooms: graph(["ab", "bc", "bd", "ce", "cf"]), turn: graph(["bd"]) },
    constraints: [
      // A raw semantic command can ask for a named elevated port even
      // though the typed Site helper exposes only ground approaches.
      ...draft.constraints.map((c) =>
        exit === "upper" && c.id === "link0"
          ? author.require(
              "link0",
              "portals:connect",
              author.ref("lodge"),
              author.ref("gap"),
              "upper",
              "front",
            )
          : c,
      ),
      author.require("inside", "rooms:circulation", author.ref("lodge"), author.shape("rooms")),
      author.require("bend", "rooms:curveAt", author.ref("lodge"), author.shape("turn")),
    ],
  };
  const telemetry = new Telemetry("test.approaches", false),
    span = telemetry.start("route"),
    trace = telemetry.inject(span);
  const work = transport(telemetry, kit);
  try {
    const host = await siteGeneration(
      journal,
      (r, stop, o) => planSite(work.pool, r, telemetry, trace, stop, o, root.catalog),
      { installation: kit },
    );
    const result = await host.handle(canonicalJson(command), signal);
    expect(work.detached()).toBe(true);
    return { result, journal, root };
  } finally {
    work.pool.dispose();
    span.end();
  }
}

function upperDatum(mesh: SiteGeometry, floor: number) {
  // A legal Grade + Levels rise does not imply a route-kernel datum.
  // Test the real terminal fan, not a rounded survey or the requested step.
  const xyz: number[] = [];
  for (const batch of mesh.batches)
    for (const run of batch.parts) {
      if (run.owner !== "lodge" || run.part !== "cell.n_d.floor.deck") continue;
      expect(siteRangeBehavior(batch, run)).toMatchObject({ solid: true, opaque: true });
      for (const i of batch.indices.subarray(
        run.firstFace * 3,
        (run.firstFace + run.faceCount) * 3,
      ))
        xyz.push(...batch.positions.subarray(i * 3, i * 3 + 3));
    }
  const positions = new Float32Array(xyz);
  const indices = Uint32Array.from({ length: positions.length / 3 }, (_, i) => i);
  assert(indices.length >= 3 && positions.every((v, k) => k % 3 !== 1 || v === floor));
  expect(Number.isInteger(floor * 2000)).toBe(false);
  const x = Number(positions[0]),
    z = Number(positions[2]);
  expect(readFaces({ positions, indices }, [Math.trunc(x) * 2000, 0, Math.trunc(z) * 2000])).toBe(
    "InvalidMesh",
  );
  if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
    console.info("Measured sealed datum in m", floor);
}

function witness(plan: SitePlan, mesh: SiteGeometry) {
  const lodge = plan.placed.find((m) => m.id === "lodge"),
    cave = plan.placed.find((m) => m.id === "gap"),
    light = plan.placed.find((m) => m.id === "marker");
  assert(lodge && cave && light);
  expect(lodge.topology?.selection?.edges).toEqual(["bd"]);
  expect(cave.form).toBe("through:Passage");
  const read = inspectThrough(
    cave,
    materializeThrough(cave, plan.cellSize, plan.seed, 16, q, edition),
    q,
    edition,
  );
  assert(read.kind === "Measured");
  const rim = throughRim(mesh, cave, read.route);
  expect(rim.gap).toBeGreaterThan(1.74);
  expect(rim.delta).toBeLessThan(0.00002);
  expect(Math.min(...read.route.map((p) => p[1]))).toBeCloseTo(-q.fallMm / 1000, 4);
  const last = read.route.at(-1);
  assert(last);
  const street = [front(lodge), ...route(plan, front(lodge), front(cave))];
  const rearCell: Cell = [cave.at[0], cave.at[1] - (cave.depth + 1) / 2];
  const rear = route(plan, rearCell, front(light));
  assert(
    rear.length > 0 && rear.every(([x, z], i) => x === rearCell[0] && z === rearCell[1] - i - 1),
  );
  expect(() => route(plan, front(lodge), front(light))).toThrow("No continuous path");
  const rooms = roomCircuit(plan, mesh, lodge);
  const shaft = throughCircuit(plan, cave, [...read.route.slice(0, -1), [0, 0, last[2] + 1.2]], {
    front: 0,
    rear: rear.length,
  });
  expect(rooms.floor("d")[1] - rooms.floor("a")[1]).toBeCloseTo((31 * 53) / 512, 5);
  upperDatum(mesh, rooms.floor("d")[1]);
  return { street, rooms, shaft };
}

/** There is exactly one reset. A winding consensus path is read from the
 * delivered road before either visit. Each visitor starts and finishes at its
 * own real threshold, without a new ground stamp or invented high outlet. */
async function journey(plan: SitePlan, mesh: SiteGeometry, stops: ReturnType<typeof witness>) {
  const { street, rooms, shaft } = stops;
  const origin = Math.floor(street.length / 2);
  assert(origin > 0 && origin < street.length - 1);
  return withGalleryGround(plan, mesh, (ground, surfaces) => {
    const body = ground.controller;
    const point = (station: number): Cell => {
      const p = street[station];
      assert(p);
      return [
        (p[0] + 0.5 - plan.size / 2) * plan.cellSize,
        (p[1] + 0.5 - plan.size / 2) * plan.cellSize,
      ];
    };
    const [x, z] = point(origin),
      cell = street[origin];
    assert(cell);
    const t = plan.tiles[cell[1] * plan.size + cell[0]];
    assert(t);
    const spawn = body.reset(ground.current(), [x, t.y + 1.15, z]);
    assert(spawn.kind === "Placed", JSON.stringify(spawn));
    const first = ground.current().tick;
    const road = () => {
      const pose = body.snapshot();
      if (
        !pose ||
        pose.support !== "survey:land" ||
        surfaces.inspect(pose.centre, [0, -1, 0], 1.25)?.part !== "path"
      )
        throw Error("Lost paved support " + JSON.stringify(pose));
      return pose;
    };
    let station = origin,
      walked = 0;
    const travel = (to: number) => {
      while (station !== to) {
        station += Math.sign(to - station);
        const [tx, tz] = point(station),
          previous = road();
        const dx = tx - previous.centre[0],
          dz = tz - previous.centre[2];
        const n = Math.ceil(Math.hypot(dx, dz) / siteWalker.stepMetres);
        assert(n > 0 && n < 100);
        for (let i = 0; i < n; i++) {
          ground.advance();
          const action = body.step(ground.current(), [
            dx / (n * siteWalker.stepMetres),
            dz / (n * siteWalker.stepMetres),
          ]);
          if (action.kind !== "Moved")
            throw Error("Road step failed " + JSON.stringify({ action, station, step: i }));
          if (action.pose.support !== "survey:land") throw Error("Borrowed another owner on road");
          walked++;
        }
        const now = road();
        expect(Math.hypot(now.centre[0] - tx, now.centre[2] - tz)).toBeLessThan(0.00001);
      }
    };
    travel(0);
    const stair = rooms.run(ground, surfaces);
    travel(street.length - 1);
    const ridge = shaft.run(ground, surfaces);
    travel(origin);
    expect(belongsToSurvey(ground, plan, mesh)).toBe(true);
    const final = road();
    expect(final.centre[1]).toBeCloseTo(spawn.pose.centre[1], 4);
    const elapsed = ground.current().tick - first;
    // One and only one deliberate blocked step: the closed round upper
    // room is not a surface egress. No unexplained action gaps or resets.
    expect(stair.blocked).toBe(1);
    expect(stair.idle).toBeGreaterThan(0);
    expect(elapsed).toBe(walked + stair.moves + stair.idle + ridge + stair.blocked);
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.info("Merged native journey", { walked, stair, ridge, elapsed });
    return elapsed;
  });
}

it("walks one cold, continuously owned ground across a Level, road and cut ridge", async () => {
  const { root, journal, result } = await publish();
  assert(result.kind === "Committed", JSON.stringify(result).slice(0, 820));
  const saved = journal.captureRootCheckpoint(),
    cold = WorldJournal.recover(root, structuredClone(saved));
  const kit = await installSiteProviders([...packs].reverse());
  for (const role of ["lodge", "gap", "marker"]) {
    const owner = parseDurableId("site:" + role, "");
    expect(result.outcome.bindings[role]).toBe(owner);
    const asset = cold.read().asset(owner);
    assert(asset);
    expect(asset).toEqual(journal.read().asset(owner));
  }

  const telemetry = new Telemetry("test.approaches", false),
    span = telemetry.start("route"),
    trace = telemetry.inject(span);
  const work = transport(telemetry, kit);
  try {
    for (const detail of ["far", "near"] as const) {
      const { request, plan, readback } = await restoreSite(cold, undefined, kit, undefined, {
        detail,
        maxBytes: siteOutputBytes,
        signal,
      });
      expect(verifySite(request, plan, kit.stock)).toBe(true);
      const start = work.packets.length;
      const mesh = await materializeSite(
        work.pool,
        request,
        plan,
        telemetry,
        trace,
        signal,
        detail,
        kit.metadata.lock,
        undefined,
        readback,
      );
      expect(work.detached()).toBe(true);
      const replies = work.packets.slice(start);
      expect(replies.length).toBeGreaterThan(0);
      // These are local survey row pages, not signed frontier parcels.
      // Charge the real transport cap shared with buildSiteRowPage.
      expect(Math.max(...replies)).toBeLessThanOrEqual(siteOutputBytes);
      const stops = witness(plan, mesh);
      if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
        console.info("Joined route", detail, Math.max(...replies), replies.length);
      expect(siteFlights(mesh, plan)?.flights).toMatchObject([{ owner: "lodge", count: 31 }]);
      if (detail === "near") expect(await journey(plan, mesh, stops)).toBeGreaterThan(3000);
    }
  } finally {
    work.pool.dispose();
    span.end();
  }
  expect(cold.captureRootCheckpoint()).toEqual(saved);
}, 30000);

it.each(["upper", "rear"] as const)(
  "refuses a second exterior door (%s) on the sealed modular wing atomically",
  async (exit) => {
    const { journal, result } = await publish(exit);
    expect(result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(journal.head().revision).toBe(0);
    expect(journal.batches(undefined, 1)).toEqual([]);
    expect(journal.read().asset(parseDurableId("site:lodge", ""))).toBeUndefined();
  },
  20000,
);
