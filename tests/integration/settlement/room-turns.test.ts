import { expect, it } from "vitest";
import {
  author,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  parseLocalId,
  type Vec3,
} from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import rooms, { turningRooms } from "@scenurgy/levels-pack/site-stock";
import {
  buildSiteGeometry,
  siteRangeBehavior,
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

const signal = new AbortController().signal;
const base = nativeStandardPins.filter(([namespace]) => namespace !== "rooms");
const install = (extension = turningRooms) => installPinnedSiteProviders(base, [extension]);

// A vestibule forks into two lower wings and one raised net containing
// two loops sharing a span. Nothing supplies an angle, positions, names
// of openings, a choice of terminal or the route through the junctions.
const links = "ab ac ad be bf bg eh gh fi gi cj fk";
async function generate(
  text = links,
  floors = 2,
  sweep = true,
  seed = 84671,
  extension = turningRooms,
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
  const graph = {
    kind: "graph",
    directed: true,
    nodes: [...new Set(text.replaceAll(" ", ""))].sort(),
    edges: text
      .split(" ")
      .sort()
      .map((id) => ({ id, from: id.charAt(0), to: id.charAt(1) })),
  };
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
    shapes: { ...sketch.shapes, graph },
    constraints: [
      ...sketch.constraints,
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
    bends.push({ id, path });
  }
  const [bend] = bends;
  if (!bend || bends.length !== 1) throw Error("Missing unique curved span");
  return { ...bend, nodes: nodes.size, straight: bays.size - 1, steps: climbs.size };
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
    const route = trace(mesh);
    expect(route).toMatchObject({ nodes: 11, straight: 10, steps: 31 });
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
    for (const fault of ["seam", "ceiling"]) {
      const copy = structuredClone(original);
      const slot =
        "link." + String(span) + ".bay.1." + (fault === "seam" ? "floor.deck" : "ceiling.wall");
      let n = 0;
      for (const batch of copy.batches)
        for (const range of batch.parts) {
          if (range.part !== slot) continue;
          for (let i = range.firstFace * 3; i < (range.firstFace + range.faceCount) * 3; i++) {
            const k = 3 * Number(batch.indices[i]) + (fault === "seam" ? 0 : 1);
            batch.positions[k] = Number(batch.positions[k]) + (fault === "seam" ? 0.035 : -1.32);
            n++;
          }
        }
      expect(n).toBeGreaterThan(0);
      expect(verify(item, copy)).toBe(false);
    }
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
