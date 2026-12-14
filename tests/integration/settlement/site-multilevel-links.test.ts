import { assert, expect, it } from "vitest";
import {
  author,
  canonicalHash,
  canonicalJson,
  defaultInputLimits,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { furnishApartments } from "@scenurgy/buildings-pack/shared-fit-out";
import { partitions } from "@scenurgy/levels-pack/fit-out";
import { vertical } from "@scenurgy/levels-pack/stack-fit-out";
import { steppedCells } from "@scenurgy/levels-pack/shared-fit-out";
import furniture from "@scenurgy/furniture-pack/site-stock";
import homeware from "@scenurgy/indoor-props-pack/site-stock";
import publicSpace from "@scenurgy/public-space-pack/site-stock";
import {
  buildSiteGeometry,
  siteFlights,
  siteRangeBehavior,
  verifySite,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteGeneration,
  siteOrientationPack,
  type SiteRecord,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { altered } from "./site-source";
import { apartmentWalk } from "./apartment-walk";
import { walkSteps } from "./walk-steps";
import { excursion, front, route } from "./site-footpath";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";

const steps = 18;
const packs = [
  furnishApartments(partitions, vertical, steppedCells(steps)),
  siteOrientationPack,
  furniture,
  homeware,
  publicSpace,
];
const signal = new AbortController().signal;
const id = (s: string) => parseDurableId("rooms:" + s, "");
const apart = 20;
const sketch: SiteSketch = {
  size: 41,
  cellSize: 3.15,
  relief: 0.12,
  vegetation: 0,
  rivers: 0,
  lakes: 0,
  style: { period: 0.72, richness: 0.42, hue: 184 },
  samples: [],
  items: [
    { id: "host", form: "built:MultiFamily", floors: 2, pin: [17, 19], facing: "east" },
    { id: "visitor-clock", form: "civic-fixtures:PublicClock", pin: [36, 23], facing: "west" },
    { id: "ground", form: "furnish:LinenChest" },
    { id: "upper", form: "props:Hamper" },
  ],
  links: [
    { from: "host", to: "visitor-clock", kind: "connect", distance: 1 },
    { from: "host", to: "visitor-clock", kind: "apart", distance: apart },
  ],
};
type Trial = "valid" | "network" | "wrong-owner" | "wrong-storey";

/** @param mode - Authored choices under the same installed policy and exact world/frame.
 * @returns The real Site publication result, not a worker-side proposed plan. */
async function publish(mode: Trial = "valid") {
  const kit = await installSiteProviders(packs);
  const root = {
    world: id("portal"),
    timeline: id("origin"),
    seed: parseWorldSeed(912613),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const before = journal.snapshot();
  const network = mode === "network";
  const draft = siteDraft(
    root,
    network ? { ...sketch, links: sketch.links.filter((l) => l.kind !== "connect") } : sketch,
  );
  const surveyed = {
    kind: "graph",
    directed: false,
    nodes: ["host", "visitor-clock"],
    edges: [{ id: "road", from: "host", to: "visitor-clock" }],
  };
  const wire = {
    ...draft,
    shapes: { ...draft.shapes, ...(network && { surveyed }) },
    constraints: [
      ...draft.constraints,
      ...(network ? [author.require("walk", "site:network", author.shape("surveyed"))] : []),
      ...(["ground", "upper"] as const).flatMap((role, index) => [
        author.require("service." + role, "site:servedBy", author.ref("host"), author.ref(role)),
        author.require(
          "room." + role,
          "built:inUnit",
          author.ref(mode === "wrong-owner" && index ? "visitor-clock" : "host"),
          author.ref(role),
          String(mode === "wrong-storey" && index ? 3 : 1 + index) + ".left.1",
        ),
      ]),
    ],
  };
  const writer = await siteGeneration(journal, undefined, { installation: kit });
  const result = await writer.handle(canonicalJson(wire), signal);
  return { result, root, journal, before, kit };
}

it("cold-recovers an ordinary dry civic route and genuine native bodies on both storeys", async () => {
  const { result, root, journal } = await publish();
  expect(result, canonicalJson(result)).toMatchObject({ kind: "Committed" });
  const save = journal.captureRootCheckpoint();
  const cold = WorldJournal.recover(root, structuredClone(save));
  const reinstalled = await installSiteProviders([...packs].reverse());
  expect(reinstalled.metadata.lock).toBe(
    "f179499311309c64a97ea351b2b3ab238e535c13eccdd722d2c25e2bf319ece6",
  );
  expect(reinstalled.metadata.lock).toBe(root.catalog);
  expect(await canonicalHash(save, { ...defaultInputLimits, maxBytes: 8 * 1024 * 1024 })).toBe(
    "73fd81910edb612f28c028fdc1189824a96f47fffaeff7f355d21d6578febdcf",
  );
  for (const detail of ["near", "far"] as const) {
    const { request, plan, readback } = await restoreSite(cold, undefined, reinstalled, undefined, {
      signal,
      detail,
      maxBytes: 8 * 1024 * 1024,
    });
    expect(request.links).toEqual(expect.arrayContaining([...sketch.links]));
    const find = (id: string) => {
      const p = plan.placed.find((part) => part.id === id);
      assert(p);
      return p;
    };
    const host = find("host"),
      clock = find("visitor-clock");
    expect(host).toMatchObject({
      at: [17, 19],
      form: "built:CommonApartments",
      floors: 2,
      turn: 1,
    });
    expect(clock).toMatchObject({ at: [36, 23], form: "civic-fixtures:Clock", turn: 3 });
    const road = route(plan, front(clock), front(host));
    expect(road.length).toBeGreaterThan(10);
    for (const [x, z] of road)
      expect(plan.tiles[x + z * plan.size]).toMatchObject({
        road: true,
        water: false,
        bridge: false,
      });
    const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, reinstalled.stock);
    const receipt = readback?.open(request, plan, cold.head().catalog, detail, signal);
    assert(receipt);
    receipt.accept(0, mesh);
    expect(receipt.finish(mesh)).toBeGreaterThan(0);
    const parts = mesh.batches.flatMap((batch) =>
      batch.parts.filter((p) => p.faceCount > 0).map((p) => [p.owner, p.part]),
    );
    expect(parts.some(([owner, part]) => owner === clock.id && part?.includes("dial"))).toBe(true);
    const flights = siteFlights(mesh, plan)?.flights;
    assert(flights && flights.length === 1 && flights[0]);
    const flight = flights[0];
    expect(flight).toMatchObject({ owner: host.id, count: steps });
    const ground = find("ground"),
      upper = find("upper");
    expect(upper.at).toEqual(ground.at);
    for (const [piece, layer, material, form] of [
      [ground, 0, "stone", "furnish:LinenChest"],
      [upper, 1, "floor", "props:Hamper"],
    ] as const) {
      expect(piece).toMatchObject({
        form,
        socket: { owner: host.id, name: String(layer + 1) + ".left.1" },
      });
      const b = mesh.owners.find((body) => body.id === piece.id)?.bounds;
      assert(b);
      expect(b.min[1]).toBeCloseTo(flight.first[1] + layer * flight.rise * flight.count, 5);
      expect(b.max[1]).toBeGreaterThan(b.min[1] + 0.2);
      const plates = mesh.batches.flatMap((batch) =>
        batch.parts.flatMap((p) =>
          p.owner === host.id && p.part === "w0.f" + String(layer) + ".slab." + material
            ? [siteRangeBehavior(batch, p)]
            : [],
        ),
      );
      expect(plates.length).toBeGreaterThan(0);
      expect(plates.every((p) => p.solid && p.opaque)).toBe(true);
    }
    // Run a genuine walk over the paved link, then reuse that exact venue
    // approach for the stock stair and upstairs room on the same cold mesh.
    if (detail === "near") {
      const surfaces = await readSiteSurfaces(mesh, plan, signal);
      assert(surfaces);
      const start = front(clock);
      const ticks = await excursion(plan, surfaces, signal, start, 0, (walk) => {
        for (const cell of [...road, ...road.slice(0, -1).reverse(), start]) {
          walk.move(walk.point(cell));
          const stance = walk.pose();
          expect(stance.support).toBe("survey:land");
          expect(surfaces.inspect(stance.centre, [0, -1, 0], 1.3)).toMatchObject({ part: "path" });
        }
      });
      expect(ticks).toBeGreaterThan(2 * road.length);
      const path = apartmentWalk(plan, mesh, host, 4).map((p) => p.point);
      const stairs = await walkSteps(plan, mesh, host, path, steps, ["upper"]);
      expect(stairs).toBeGreaterThan(450);
      if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
        console.info("Cold civic route and room flight", {
          stations: road.length + 1,
          ticks,
          stairs,
          risers: flight.count,
        });
    }
  }
  expect(cold.captureRootCheckpoint()).toEqual(save);
}, 12000);

it("does not detach a hard planar relation from the original typed socket birth", async () => {
  const { result, root, kit, journal } = await publish();
  expect(result).toMatchObject({ kind: "Committed" });
  const save = journal.captureRootCheckpoint();
  const changes = [
    (r: SiteRecord) => r.request.links.filter((l) => l.kind !== "apart"),
    (r: SiteRecord) =>
      r.request.links.map((l) => (l.kind === "apart" ? { ...l, distance: apart - 1 } : l)),
    // These two dry ports are physically reachable in both directions. That
    // alone cannot replace the recorded direction of the original witness.
    (r: SiteRecord) =>
      r.request.links.map((l) => (l.kind === "connect" ? { ...l, from: l.to, to: l.from } : l)),
  ];
  for (const change of changes) {
    const fixture = await altered(save, (r) => {
      const request = { ...r.request, links: change(r) };
      expect(verifySite(request, r.plan, kit.stock)).toBe(true);
      return { ...r, request };
    });
    const checked = await restoreSite(WorldJournal.recover(root, fixture), undefined, kit).then(
      () => "Accepted",
      (error: unknown) => (error instanceof Error ? error.message : "Invalid refusal"),
    );
    expect(checked).toBe("RejectedAssignment");
  }
}, 12000);

it("keeps the declared network's exact endpoints, not an equivalent reversed projection", async () => {
  const { result, root, kit, journal } = await publish("network");
  expect(result).toMatchObject({ kind: "Committed" });
  const save = journal.captureRootCheckpoint();
  const valid = await restoreSite(
    WorldJournal.recover(root, structuredClone(save)),
    undefined,
    kit,
  );
  expect(valid.request.links).toContainEqual(sketch.links[0]);
  const fixture = await altered(save, (r) => {
    const links = r.request.links.map((l) =>
      l.kind === "connect" ? { ...l, from: l.to, to: l.from } : l,
    );
    expect(verifySite({ ...r.request, links }, r.plan, kit.stock)).toBe(true);
    return { ...r, request: { ...r.request, links } };
  });
  const checked = await restoreSite(WorldJournal.recover(root, fixture), undefined, kit).then(
    () => "Accepted",
    (error: unknown) => (error instanceof Error ? error.message : "Invalid refusal"),
  );
  expect(checked).toBe("RejectedAssignment");
}, 12000);

it.each(["wrong-owner", "wrong-storey"] as const)(
  "keeps the independent civic and furnishing packs unpublished after %s",
  async (mode) => {
    const { result, journal, before } = await publish(mode);
    expect(result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(journal.head()).toBe(before.head);
    expect(journal.read()).toBe(before.view);
    expect(journal.batches(undefined, 1)).toEqual([]);
    expect(journal.commandReceipts(undefined, 1)).toEqual([]);
  },
);
