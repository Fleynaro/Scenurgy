import { expect, it } from "vitest";
import { createHash } from "node:crypto";
import {
  author,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  parseLocalId,
  type Vec3,
} from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import rooms, {
  turningRooms,
  directedRooms,
  walkableRooms,
} from "@scenurgy/levels-pack/site-stock";
import {
  buildSiteGeometry,
  siteRangeBehavior,
  siteFlights,
  siteStockRegistry,
  stockExtents,
  verifySite,
  parcelCells,
  type SiteGeometry,
  type SiteBatch,
} from "@scenurgy/settlement-pack";
import { materializeMeasuredPlacedStock } from "@scenurgy/settlement-pack/frontier";
import { restoreSite, siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { installPinnedSiteProviders } from "../../../apps/client/composition/site-installation";
import { nativeStandardPins } from "../../../apps/client/composition/site/native-connect.edition";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { withGalleryGround } from "./gallery-walk";
import { walkRooms } from "./room-walk";

const signal = new AbortController().signal;
const base = nativeStandardPins.filter(([namespace]) => namespace !== "rooms");
const install = (extension = turningRooms) => installPinnedSiteProviders(base, [extension]);

// A vestibule forks into two lower wings and one raised net containing
// two loops sharing a span. Nothing supplies an angle, positions, names
// of openings, a choice of terminal or the route through the junctions.
const links = "ab ac ad be bf bg eh gh fi gi cj fk";
function named(text: string) {
  return {
    kind: "graph" as const,
    directed: true,
    nodes: [...new Set(text.replaceAll(" ", ""))].sort(),
    edges: text
      .split(" ")
      .sort()
      .map((id) => ({ id, from: id.charAt(0), to: id.charAt(1) })),
  };
}
async function generate(
  text = links,
  floors = 2,
  sweep = true,
  seed = 84671,
  extension = turningRooms,
  selected?: ReturnType<typeof named>,
) {
  const kit = await install(extension);
  const root = {
    world: parseDurableId("test:sweep", ""),
    timeline: parseDurableId("test:origin", ""),
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const graph = named(text);
  const sketch = siteDraft(root, {
    size: 31,
    cellSize: 3,
    style: { period: 0.68, richness: 0.45, hue: 129 },
    samples: [],
    vegetation: 0,
    relief: 0,
    rivers: 0,
    lakes: 0,
    items: [
      {
        id: "courts",
        form: "rooms:Interior",
        floors,
        pin: [13, 15],
        facing: "east",
        ...(sweep && { uses: ["rooms:use.Curved"] }),
      },
      { id: "books", form: "furnish:Bookcase" },
      { id: "water", form: "well", pin: [28, 15] },
    ],
    links: [{ from: "courts", to: "water", kind: "connect", distance: 1 }],
  });
  const command = {
    ...sketch,
    shapes: { ...sketch.shapes, graph, ...(selected && { selected }) },
    constraints: [
      ...sketch.constraints,
      ...(selected
        ? [author.require("focus", "rooms:curveAt", author.ref("courts"), author.shape("selected"))]
        : []),
      author.require("span", "rooms:circulation", author.ref("courts"), author.shape("graph")),
      author.require("inside", "site:servedBy", author.ref("courts"), author.ref("books")),
    ],
  };
  const runner = await siteGeneration(journal, undefined, { installation: kit });
  return { root, journal, graph, result: await runner.handle(canonicalJson(command), signal) };
}

function point(batch: SiteBatch, offset: number): Vec3 {
  const i = batch.indices[offset];
  if (i === undefined) throw Error("Broken corner");
  return [
    Number(batch.positions[i * 3]),
    Number(batch.positions[i * 3 + 1]),
    Number(batch.positions[i * 3 + 2]),
  ];
}
const centre = (a: Vec3, b: Vec3): Vec3 => [
  (a[0] + b[0]) / 2,
  (a[1] + b[1]) / 2,
  (a[2] + b[2]) / 2,
];

/** @param mesh - Rotated World geometry, not local solver output.
 * @returns Every named floor centre and actual approach chord in both
 * directions. The off-axis terminal is detected only from its displacement. */
function trace(mesh: SiteGeometry) {
  const nodes = new Map<string, Vec3>();
  const bays = new Map<string, { i: number; start: Vec3; end: Vec3 }[]>();
  const climbs = new Set<string>();
  for (const batch of mesh.batches)
    for (const range of batch.parts) {
      if (range.owner !== "courts" || !/(?:floor|tread)\.deck$/u.test(range.part)) continue;
      expect(siteRangeBehavior(batch, range)).toMatchObject({ solid: true, opaque: true });
      const i = range.firstFace * 3;
      const node = /^cell\.n_(\w+)\.floor/u.exec(range.part)?.[1];
      if (node) nodes.set(node, point(batch, i));
      const arc = /^link\.e_(\w+)\.bay\.(\d+)\.floor/u.exec(range.part);
      if (arc?.[1]) {
        expect(range.faceCount).toBe(2);
        const rows = bays.get(arc[1]) ?? [];
        rows.push({
          i: Number(arc[2]),
          start: centre(point(batch, i), point(batch, i + 1)),
          end: centre(point(batch, i + 2), point(batch, i + 5)),
        });
        bays.set(arc[1], rows);
      }
      if (range.part.endsWith(".tread.deck")) climbs.add(range.part);
    }
  const bends = [];
  for (const [id, rows] of bays) {
    const a = nodes.get(id.charAt(0)),
      b = nodes.get(id.charAt(1));
    if (!a || !b) throw Error("Unknown endpoint");
    const shift = Math.min(Math.abs(a[0] - b[0]), Math.abs(a[2] - b[2]));
    if (shift < 0.001) continue;
    expect(shift).toBeGreaterThanOrEqual(1.599);
    expect(shift).toBeLessThanOrEqual(2.101);
    rows.sort((u, v) => u.i - v.i);
    const last = rows.at(-1);
    if (!last) throw Error("No landing");
    const path = [a, ...rows.map((r) => r.start), last.end, b];
    const bearing = (u: Vec3, v: Vec3) => Math.atan2(v[2] - u[2], v[0] - u[0]);
    const angle = bearing(last.end, b) - bearing(a, rows[0]?.start ?? a);
    expect(Math.abs(Math.sin(angle))).toBeGreaterThan(0.18);
    expect(Math.abs(Math.cos(angle))).toBeGreaterThan(0.75);
    const entry = path[1];
    if (!entry) throw Error("Missing approach");
    const dist = Math.hypot(last.end[0] - entry[0], last.end[2] - entry[2]);
    bends.push({ id, path, radius: dist / (2 * Math.abs(Math.sin(angle / 2))) });
  }
  return { bends, nodes: nodes.size, straight: bays.size - bends.length, steps: climbs.size };
}

it("binds two raised loops, several forks and an oblique terminal to one furnished street entrance", async () => {
  const { result, journal, root, graph } = await generate();
  expect(result, JSON.stringify(result).slice(0, 600)).toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  await expect(restoreSite(cold, undefined, await install(rooms))).rejects.toThrow();
  const kit = await install();
  const paths = [];
  for (const detail of ["near", "far"] as const) {
    const { plan, request, readback } = await restoreSite(cold, undefined, kit, undefined, {
      detail,
      signal,
      maxBytes: 8 * 1024 * 1024,
    });
    const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
    const proof = readback?.open(request, plan, root.catalog, detail, signal);
    if (!proof) throw Error("Missing joined receipt");
    proof.accept(0, mesh);
    expect(proof.finish(mesh)).toBeGreaterThan(0);
    const host = plan.placed.find((p) => p.id === "courts");
    if (!host) throw Error("No host");
    expect(host).toMatchObject({
      form: "rooms:Swept",
      at: [13, 15],
      turn: 1,
      floors: 2,
      topology: { operation: "rooms:circulation", graph },
    });
    expect(plan.placed.find((p) => p.id === "books")?.bay?.owner).toBe(host.id);
    expect(plan.tiles.some((p) => p.road)).toBe(true);
    const traced = trace(mesh);
    expect(traced).toMatchObject({ nodes: 11, straight: 10, steps: 31 });
    const [route] = traced.bends;
    if (!route || traced.bends.length !== 1) throw Error("Missing unique curved span");
    paths.push(route);
    if (detail !== "near") continue;
    expect(
      verifySite(
        request,
        { ...plan, placed: plan.placed.map((p) => (p === host ? { ...p, turn: 0 } : p)) },
        kit.stock,
      ),
    ).toBe(false);
    const ticks = await withGalleryGround(plan, mesh, (ground, surfaces) => {
      const first = route.path[0];
      if (!first) throw Error("No avenue");
      const c = ground.controller;
      expect(c.reset(ground.current(), [first[0], first[1] + 1, first[2]]).kind).toBe("Placed");
      let steps = 0;
      const walked = new Set<string>();
      for (const [x, , z] of [...route.path, ...route.path.slice(0, -1).reverse()]) {
        for (;;) {
          const p = c.snapshot();
          if (!p || steps > 500) throw Error("Incomplete bend");
          const dx = x - p.centre[0],
            dz = z - p.centre[2],
            n = Math.hypot(dx, dz);
          if (n < 0.0001) break;
          ground.advance();
          const scale = Math.max(n, siteWalker.stepMetres);
          const move = c.step(ground.current(), [dx / scale, dz / scale]);
          if (move.kind !== "Moved") throw Error("Blocked: " + JSON.stringify({ p, move }));
          const hit = surfaces.inspect(move.pose.centre, [0, -1, 0], 1);
          if (hit?.owner !== host.id) throw Error("Lost real deck");
          walked.add(hit.part);
          steps++;
        }
      }
      for (let i = 0; i < route.path.length - 3; i++)
        expect(walked.has("link.e_" + route.id + ".bay." + String(i) + ".floor.deck")).toBe(true);
      return steps;
    });
    expect(ticks).toBeGreaterThan(50);
  }
  expect(paths[0]).toEqual(paths[1]);
}, 30000);

it("a hard turn cannot consume a closed ring or the only stair; removing it leaves the original admissible network", async () => {
  const ring = "ab bc cd da";
  const control = await generate(ring, 1, false, 29640);
  expect(control.result.kind).toBe("Committed");
  const { plan } = await restoreSite(control.journal, undefined, await install());
  expect(plan.placed.find((p) => p.id === "courts")?.form).toBe("rooms:Circulation");
  for (const [text, n] of [
    [ring, 1],
    ["ab bc cd de eb", 2],
  ] as const) {
    const r = await generate(text, n, true, 29640);
    expect(r.result.kind).toBe("Unresolved");
    expect(r.journal.head().revision).toBe(0);
  }
}, 25000);

/** Change positions alone, retaining the indexed slot receipt, neighbours
 * and every other face. Opening a gap or lowering a soffit must fail even
 * if the second route and the rest of this span remain completely legal. */
function damage(original: SiteGeometry, span: string, fault: "seam" | "ceiling") {
  const slot = "link." + span + ".bay.1." + (fault === "seam" ? "floor.deck" : "ceiling.wall");
  let n = 0;
  const batches = original.batches.map((batch) => {
    const ranges = batch.parts.filter((range) => range.part === slot);
    if (!ranges.length) return batch;
    const positions = batch.positions.slice();
    const touched = new Set<number>();
    for (const range of ranges) {
      for (let i = range.firstFace * 3; i < (range.firstFace + range.faceCount) * 3; i++) {
        const k = 3 * Number(batch.indices[i]) + (fault === "seam" ? 0 : 1);
        if (touched.has(k)) continue;
        touched.add(k);
        positions[k] = Number(positions[k]) + (fault === "seam" ? 0.035 : -1.32);
        n++;
      }
    }
    return { ...batch, positions };
  });
  expect(n).toBeGreaterThan(0);
  return { ...original, batches };
}

it("measures the actual free chord and every shared edge independently of the installed planner", () => {
  const row = turningRooms.recipes.find((r) => r.type === "rooms:Curved");
  const verify = row?.verify;
  if (!row || !verify) throw Error("Missing contract");
  const name = (x: string) => parseLocalId(x, "");
  // Different names, leaf count, era, direction and pitch, with no cycle.
  const graph = {
    kind: "graph" as const,
    directed: true,
    nodes: ["Ash", "B", "Dawn", "Fenn", "J", "T"].map(name),
    edges: [
      ["B", "Ash", "Fenn"],
      ["C", "Ash", "T"],
      ["D", "Fenn", "J"],
      ["G", "Fenn", "Dawn"],
      ["H", "Fenn", "B"],
    ].map(([id, from, to]) => ({
      id: name(String(id)),
      from: name(String(from)),
      to: name(String(to)),
    })),
  };
  const pitch = 2.7;
  const item = {
    id: "archive",
    form: row.form,
    topology: { operation: "rooms:circulation", graph },
    ...parcelCells(row, pitch),
    support: "land" as const,
    style: { period: 0.1, richness: 0.92, hue: 33 },
    floors: 1,
    entrance: true,
  };
  const versions: SiteGeometry[] = [];
  const registry = siteStockRegistry([
    {
      ...row,
      verify(i, m) {
        versions.push(m);
        return verify(i, m);
      },
    },
  ]);
  expect(stockExtents(item, pitch, 18727, undefined, registry)).toBeDefined();
  expect(versions.map((v) => v.detail)).toEqual(["near", "far"]);
  for (const original of versions) {
    const arc = original.batches
      .flatMap((b) => b.parts)
      .find((p) => /^link\.e_\w+\.bay\.2\.floor\.deck$/u.test(p.part));
    if (!arc) throw Error("A bend must have more than two rings on a short pitch");
    // Ordinary straight passages on this 8 m pitch need at most two bays.
    const span = arc.part.split(".")[1];
    for (const fault of ["seam", "ceiling"] as const)
      expect(verify(item, damage(original, String(span), fault))).toBe(false);
  }
  const strict = siteStockRegistry([row]);
  const drawn = materializeMeasuredPlacedStock(item, pitch, 18727, strict, "far", 8 * 1024 * 1024);
  expect(drawn).toHaveProperty("geometry");
});

it("requires actual slot policies before both publication and placement, not stone-coloured geometry", async () => {
  const row = turningRooms.recipes.find((r) => r.verifySlots);
  if (!row) throw Error("No slot reader");
  const { verifySlots: flag, ...nominal } = row;
  expect(flag).toBe("native/v1");
  const substitute = (edition: typeof row) => ({
    ...turningRooms,
    recipes: turningRooms.recipes.map((r) => (r === row ? edition : r)),
  });
  expect((await install(substitute(nominal))).metadata.lock).not.toEqual(
    (await install()).metadata.lock,
  );
  for (const fault of ["ghost", "glass", "absent"] as const) {
    let touched = 0;
    const bad: typeof row = {
      ...row,
      version: row.version + "." + fault,
      build(frame, ...args) {
        const mesh = frame.mesh,
          write = mesh.face.bind(mesh);
        if (frame.fine === (fault === "glass"))
          mesh.face = (...params) => {
            if (/^link\.e_\w+\.bay\.0\.floor\.deck$/u.test(params[1])) {
              if (fault === "absent") params.pop();
              else if (fault === "ghost") params[9] = false;
              else params[8] = { kind: "transmissive", transmittance: 0.9 };
              touched++;
            }
            write(...params);
          };
        try {
          row.build(frame, ...args);
        } finally {
          mesh.face = write;
        }
      },
    };
    const { journal, result } = await generate("ab ac", 1, true, 109, substitute(bad));
    expect(touched, fault).toBeGreaterThan(0);
    expect(result.kind, fault).toBe("Unresolved");
    expect(journal.head().revision).toBe(0);
    const n = (s: string) => parseLocalId(s, "");
    const graph = {
      kind: "graph" as const,
      directed: true,
      nodes: ["a", "b", "c"].map(n),
      edges: ["b", "c"].map((k) => ({ id: n("a" + k), from: n("a"), to: n(k) })),
    };
    const item = {
      id: "courts",
      form: bad.form,
      topology: { operation: "rooms:circulation", graph },
      ...parcelCells(bad, 3),
      support: "land" as const,
      style: { period: 1, richness: 0.2, hue: 48 },
      floors: 1,
      entrance: true,
    };
    touched = 0;
    expect(
      materializeMeasuredPlacedStock(
        item,
        3,
        109,
        siteStockRegistry([bad]),
        fault === "glass" ? "near" : "far",
        8 * 1024 * 1024,
      ),
    ).toBeUndefined();
    expect(touched).toBeGreaterThan(0);
  }
}, 25000);

const raised = "ab ac ad be bf eg fg eh cj fk";

it("walks the complete furnished flight and two directed bends from a street and returns", async () => {
  const { journal, root, result, graph } = await generate(
    raised,
    2,
    false,
    9171,
    walkableRooms,
    named("fk cj"),
  );
  expect(result, JSON.stringify(result).slice(0, 360)).toMatchObject({ kind: "Committed" });
  const kit = await install(walkableRooms);
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  await expect(restoreSite(cold, undefined, await install(directedRooms))).rejects.toThrow();
  const routes = [];
  let ticks = 0;
  for (const [world, detail] of [
    [journal, "near"],
    [cold, "near"],
    [cold, "far"],
  ] as const) {
    const { request, plan, readback } = await restoreSite(world, undefined, kit, undefined, {
      detail,
      signal,
      maxBytes: 8 * 1024 * 1024,
    });
    const host = plan.placed.find((p) => p.id === "courts");
    if (!host?.topology) throw Error("Missing named circuit");
    expect(host).toMatchObject({
      turn: 1,
      at: [13, 15],
      floors: 2,
      topology: { graph, selection: { operation: "rooms:curveAt", edges: ["cj", "fk"] } },
    });
    expect(plan.placed.find((p) => p.id === "books")?.bay?.owner).toBe(host.id);
    const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
    const proof = readback?.open(request, plan, root.catalog, detail, signal);
    if (!proof) throw Error("No joined readback");
    proof.accept(0, mesh);
    expect(proof.finish(mesh)).toBeGreaterThan(0);
    const route = trace(mesh);
    expect(route).toMatchObject({ nodes: 10, straight: 7, steps: 31 });
    const [low, high] = route.bends.map((b) => Number(b.path[0]?.[1])).sort((a, b) => a - b);
    expect(Number(high) - Number(low)).toBeCloseTo((31 * 53) / 512, 5);
    routes.push(route);
    const flight = siteFlights(mesh, plan);
    expect(flight?.flights).toMatchObject([
      { owner: host.id, axis: "x", direction: -1, count: 31 },
    ]);
    expect(flight?.flights[0]?.rise).toBeCloseTo(53 / 512, 6);
    if (detail === "near") {
      const actual = await walkRooms(plan, mesh, host);
      if (ticks) expect(actual).toBe(ticks);
      ticks = actual;
      continue;
    }
    // A valid range ledger is not permission to move a labelled corner
    // after inspection, even when that tier is not used for traversal.
    const part = "link.e_ab.bay.15.tread.deck";
    const batch = mesh.batches.find((b) => b.parts.some((r) => r.part === part));
    const run = batch?.parts.find((r) => r.part === part);
    if (!batch || !run) throw Error("No measured tread");
    const offset = Number(batch.indices[3 * run.firstFace]) * 3 + 1;
    batch.positions[offset] = Number(batch.positions[offset]) + 0.018;
    expect(() => siteFlights(mesh, plan)).toThrow("Displaced stair contact");
  }
  expect(ticks).toBeGreaterThan(2200);
  expect(routes[0]).toEqual(routes[1]);
  expect(routes[1]).toEqual(routes[2]);
}, 60000);

it("keeps the physical role independent of the name and fails closed on a bad far flight", async () => {
  const row = walkableRooms.recipes.find((r) => r.stepSlots);
  if (!row) throw Error("No named stair reader");
  const amend = (edit: typeof row) => ({
    ...walkableRooms,
    recipes: walkableRooms.recipes.map((r) => (r === row ? edit : r)),
  });
  const { stepSlots: flag, ...older } = row;
  expect(flag).toBe("named-fans/v1");
  expect((await install(amend(older))).metadata.lock).not.toEqual(
    (await install(walkableRooms)).metadata.lock,
  );
  // The one-storey option of the same recipe has no flight to mint.
  const flat = await generate("ab ac", 1, true, 109, walkableRooms);
  expect(flat.result.kind).toBe("Committed");
  for (const fault of ["misbound", "reversed", "air"] as const) {
    let hit = false;
    const bad: typeof row = {
      ...row,
      version: row.version + "." + fault,
      build(frame, ...args) {
        const emit = frame.mesh.face.bind(frame.mesh);
        if (!frame.fine)
          frame.mesh.face = (...params) => {
            if (params[10] === "stride.0.riser.7") {
              hit = true;
              if (fault === "misbound") params[10] = "stride.0.tread.7";
              else if (fault === "reversed") params[4] = [...params[4]].reverse();
              else params[9] = false;
            }
            emit(...params);
          };
        try {
          row.build(frame, ...args);
        } finally {
          frame.mesh.face = emit;
        }
      },
    };
    const { result, journal } = await generate("ab ac", 2, true, 109, amend(bad));
    expect(hit, fault).toBe(true);
    expect(result.kind, fault).toBe("Unresolved");
    expect(journal.head().revision).toBe(0);
  }
}, 30000);

it("recovers two pinned turns with independent end frames, not two arbitrary leaves", async () => {
  const target = named("fk cj");
  target.edges.reverse();
  const { journal, root, result, graph } = await generate(
    raised,
    2,
    false,
    9171,
    directedRooms,
    target,
  );
  expect(result, JSON.stringify(result).slice(0, 360)).toMatchObject({ kind: "Committed" });
  const kit = await install(directedRooms);
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  await expect(restoreSite(cold, undefined, await install())).rejects.toThrow();
  const paths = [];
  for (const detail of ["near", "far"] as const) {
    const { request, plan, readback } = await restoreSite(cold, undefined, kit, undefined, {
      detail,
      signal,
      maxBytes: 8 * 1024 * 1024,
    });
    const host = plan.placed.find((i) => i.id === "courts");
    if (!host?.topology) throw Error("Missing named circuit");
    const selection = { operation: "rooms:curveAt", edges: ["cj", "fk"] };
    expect(host).toMatchObject({
      at: [13, 15],
      turn: 1,
      floors: 2,
      topology: { operation: "rooms:circulation", graph, selection },
    });
    const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
    const proof = readback?.open(request, plan, root.catalog, detail, signal);
    if (!proof) throw Error("No joined readback");
    proof.accept(0, mesh);
    expect(proof.finish(mesh)).toBeGreaterThan(0);
    const route = trace(mesh);
    expect(route).toMatchObject({ nodes: 10, straight: 7, steps: 31 });
    expect(route.bends.map((b) => b.id).sort()).toEqual(selection.edges);
    const [left, right] = route.bends;
    if (!left || !right) throw Error("Lost turn");
    expect(left.path[0]).not.toEqual(right.path[0]);
    expect(Math.abs(left.radius - right.radius)).toBeGreaterThan(0.01);
    paths.push(route);
    const local = materializeMeasuredPlacedStock(
      host,
      plan.cellSize,
      request.seed,
      kit.stock,
      detail,
      8 * 1024 * 1024,
    );
    const verify = kit.stock.form(host.form)?.verify;
    if (!local || local === "BudgetExceeded" || !verify) throw Error("Missing local proof");
    expect(verify(host, local.geometry)).toBe(true);
    for (const id of selection.edges)
      for (const fault of ["seam", "ceiling"] as const)
        expect(
          verify(host, damage(local.geometry, "e_" + id, fault)),
          detail + "/" + id + "/" + fault,
        ).toBe(false);
    const swap = {
      ...host,
      topology: { ...host.topology, selection: { ...selection, edges: ["eh", "fk"] } },
    };
    expect(verify(swap, local.geometry)).toBe(false);
    expect(
      verifySite(
        request,
        { ...plan, placed: plan.placed.map((p) => (p === host ? swap : p)) },
        kit.stock,
      ),
    ).toBe(false);
  }
  expect(paths[0]).toEqual(paths[1]);
}, 30000);

it("rejects changed identities, reversed endpoints, spare nodes and excess targets atomically", async () => {
  const swapped = named("cj");
  swapped.edges = [{ id: "cj", from: "j", to: "c" }];
  const renamed = named("fk");
  renamed.edges = [{ id: "alt", from: "f", to: "k" }];
  const loose = named("cj");
  loose.nodes.push("k");
  for (const target of [swapped, renamed, loose, named("cj fk eh"), named("be")]) {
    const { journal, result } = await generate(raised, 2, false, 9171, directedRooms, target);
    expect(result, JSON.stringify(target)).toMatchObject({ kind: "Unresolved" });
    expect(journal.head().revision).toBe(0);
  }
  const row = directedRooms.recipes.find((r) => r.graphSelection);
  if (!row?.graphSelection) throw Error("No selector");
  const { operation } = row.graphSelection;
  for (const graphSelection of [
    { operation, maxEdges: 0 },
    { operation, maxEdges: 23 },
    { operation: "other:branch", maxEdges: 1 },
    { operation: "rooms:circulation", maxEdges: 1 },
  ])
    expect(() => siteStockRegistry([{ ...row, graphSelection }])).toThrow("Unbound graph selector");
  await expect(
    install({
      ...directedRooms,
      recipes: directedRooms.recipes.map((r) =>
        r === row ? { ...row, graphSelection: { operation: "rooms:use.Curved", maxEdges: 1 } } : r,
      ),
    }),
  ).rejects.toThrow();
}, 25000);

it("refits conflicting neighbours and refuses two separately valid but interfering halves in either order", async () => {
  const target = named("ac bd");
  const row = directedRooms.recipes.find((r) => r.graphSelection);
  const verify = row?.verify;
  if (!row || !verify) throw Error("Missing selector");
  // The two branches would independently swing toward each other. The
  // joint planner must reverse one hand without altering either edge.
  const ok = await generate("ab ac bd", 1, false, 175, directedRooms, target);
  expect(ok.result.kind).toBe("Committed");
  const kit = await install(directedRooms);
  const { request, plan } = await restoreSite(ok.journal, undefined, kit);
  const earlier = await install();
  const host = plan.placed.find((p) => p.id === "courts");
  if (!host?.topology) throw Error("Missing fitted room");
  for (const edges of [[], ["bd", "ac"], ["ac", "ac"], ["ac", "invented"]]) {
    const topology = { ...host.topology, selection: { operation: "rooms:curveAt", edges } };
    expect(
      stockExtents({ ...host, topology }, plan.cellSize, request.seed, undefined, kit.stock),
    ).toBeUndefined();
  }
  for (const edges of [["ac"], ["bd"], ["ac", "bd"]]) {
    const topology = { ...host.topology, selection: { operation: "rooms:curveAt", edges } };
    expect(
      stockExtents({ ...host, topology }, plan.cellSize, request.seed, undefined, kit.stock),
    ).toBeDefined();
    expect(
      stockExtents({ ...host, topology }, plan.cellSize, request.seed, undefined, earlier.stock),
    ).toBeUndefined();
  }

  for (const reverse of [false, true]) {
    const centres = new Map<string, Vec3>();
    // Model a supplier that forgets its joint agreement at ONE tier.
    // Rebuild each half with the same public projection, choosing each
    // preferred hand in isolation. No fake floor triangles or mocked
    // verdicts: both complete surveyed single-bend variants passed above.
    const denials = new Set<string>();
    const broken: typeof row = {
      ...row,
      verify(item, mesh) {
        const valid = verify(item, mesh);
        if (!valid) denials.add(mesh.detail);
        return valid;
      },
      build(frame, item, ...args) {
        const topology = item.topology;
        if (!topology || !topology.selection || frame.fine === reverse) {
          row.build(frame, item, ...args);
          return;
        }
        const mesh = frame.mesh,
          write = mesh.face.bind(mesh);
        try {
          for (const edge of reverse ? ["bd", "ac"] : ["ac", "bd"]) {
            mesh.face = (...face) => {
              const slot = face[1];
              const right = /^(?:outer\.)?(?:link\.e_bd|cell\.n_[bd])\./u.test(slot);
              if (right !== (edge === "bd")) return;
              if (/^cell\.n_[cd]\.floor\.deck$/u.test(slot) && face[4][0])
                centres.set(edge, face[4][0]);
              write(...face);
            };
            row.build(
              frame,
              {
                ...item,
                topology: { ...topology, selection: { ...topology.selection, edges: [edge] } },
              },
              ...args,
            );
          }
        } finally {
          mesh.face = write;
        }
      },
    };
    const dishonest = {
      ...directedRooms,
      recipes: directedRooms.recipes.map((r) => (r === row ? broken : r)),
    };
    const { result, journal } = await generate("ab ac bd", 1, false, 175, dishonest, target);
    const a = centres.get("ac"),
      b = centres.get("bd");
    if (!a || !b) throw Error("Missing measured terminals");
    expect(Math.hypot(a[0] - b[0], a[2] - b[2])).toBeLessThan(4.6);
    expect([...denials]).toEqual([reverse ? "far" : "near"]);
    expect(result.kind).toBe("Unresolved");
    expect(journal.head().revision).toBe(0);
  }
}, 30000);

it("retains the exact archived survey and native slot streams without a subgraph", async () => {
  const previous = await install();
  // Captured before introducing graph selection, on the same pinned base.
  expect(previous.metadata.lock).toEqual(
    "99138dd051fd2fa1b1a476bcceac2f909a6c5b4a88c04713556f06a778bb7700",
  );
  const id = (v: string) => parseLocalId(v, "");
  const g = named("ab ac bd be");
  const graph = {
    ...g,
    nodes: g.nodes.map(id),
    edges: g.edges.map((e) => ({ id: id(e.id), from: id(e.from), to: id(e.to) })),
  };
  for (const pack of [turningRooms, directedRooms]) {
    const row = pack.recipes.find((r) => r.verifySlots),
      verify = row?.verify;
    if (!row || !verify) throw Error("Missing installed sweep");
    const hash = createHash("sha256");
    const item = {
      id: "archive",
      form: row.form,
      topology: { operation: "rooms:circulation", graph },
      ...parcelCells(row, 3),
      support: "land" as const,
      style: { period: 0.44, richness: 0.79, hue: 240 },
      floors: 2,
      entrance: true,
    };
    const stock = siteStockRegistry([
      {
        ...row,
        verify(i, g) {
          for (const b of g.batches) {
            hash.update(
              JSON.stringify([b.material, b.parts.map((r) => [r, siteRangeBehavior(b, r)])]),
            );
            for (const k of [b.positions, b.normals, b.colors, b.indices]) hash.update(k);
          }
          return verify(i, g);
        },
      },
    ]);
    expect(stockExtents(item, 3, 7095, undefined, stock)).toBeDefined();
    expect(hash.digest("hex")).toBe(
      "5478b27efc514f0818601978686432f8e1919068e0acb6a93f79b109b3fd06df",
    );
  }
});
