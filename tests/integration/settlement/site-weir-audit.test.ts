import { expect, it } from "vitest";
import { canonicalHash, canonicalJson } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import { observeRiverSpans, type Cell, type SitePlacement } from "@scenurgy/settlement-pack";
import {
  installedConnector,
  planSiteFrontier,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import {
  installSiteProviders,
  siteGeneration,
  restoreSite,
  type SiteRecord,
} from "@scenurgy/settlement-pack/specialists";
import { planSite } from "../../../apps/client/compute/site";
import { transport } from "../assets/site-transport";
import { altered } from "./site-source";
import { oldWeir, weirStock, inquiries } from "./weir-fixture";

// This is the previously published edition from the Twin Cut baseline.
// The two observations are never sent as new operator names to that edition.
const lock = "b14be9b6110cd433040f144584d45a2ac77ca269db74631123c1f2c3aabbb314";
const cardinals = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;
const key = (p: Cell) => p.join(":");

/** @param p - Actual oriented recipient, with odd depth in stations.
 * @returns First exterior station on its positive local Z axis. A centre
 * or even an adjacent side street does not certify entrance access. */
function door(p: SitePlacement): Cell {
  expect(p).toMatchObject({ entrance: true, support: "land" });
  const [dx, dz] = cardinals[p.turn];
  const cells = (p.depth + 1) / 2;
  return [p.at[0] + dx * cells, p.at[1] + dz * cells];
}

/** Flood *from a real local entrance*. Stay on its own dry bank. In the
 * signed bands an arm must keep its identity through every bend; crossing
 * the retained rim requires the literal rim port and its inward station.
 * @param field - Unmodified cold terrain and verified signed apron projection.
 * @param start - Dry local approach, in global station coordinates.
 * @param cut - Omit just this rim connection, not the whole neighborhood.
 * @returns Membership in the surviving bank component, not a native walk. */
function connected(field: SiteFrontier, start: Cell, cut?: string) {
  const n = field.plan.size;
  const local = ([, z]: Cell) => z >= 0 && z < n;
  // Only the two licensed strips and 26 local columns are admissible.
  // No excursions through a far corner may join opposite banks.
  const road = ([x, z]: Cell) => {
    if (x < 0 || x >= n || z < -26 || z >= 52) return;
    const t = field.sample(x, z);
    return t.road && !t.water && !t.excluded && !t.bridge ? t : undefined;
  };
  expect(road(start)).toBeDefined();
  const reached = new Set([key(start)]);
  const wave: Cell[] = [start];
  for (const p of wave) {
    const a = road(p);
    if (!a) throw Error("Missing station");
    for (const [dx, dz] of cardinals) {
      const q: Cell = [p[0] + dx, p[1] + dz];
      if (reached.has(key(q))) continue;
      const b = road(q);
      if (!b) continue;
      if (!local(p)) {
        if (!a.port || a.port !== b.port || a.y !== b.y) continue;
      } else if (!local(q)) {
        const seam = field.ports.find((t) => t.kind === "road" && t.id === b.port);
        if (
          !seam ||
          seam.id === cut ||
          key(seam.at) !== key(p) ||
          key(seam.out) !== key([dx, dz]) ||
          a.y !== b.y ||
          b.y !== seam.y ||
          !road([p[0] - dx, p[1] - dz])
        )
          continue;
      }
      reached.add(key(q));
      wave.push(q);
    }
  }
  expect(wave.length).toBeLessThanOrEqual(26 * 78);
  return (p: Cell) => reached.has(key(p));
}

it("checks every Old Weir frontage across the named span without changing the admitted ticket", async () => {
  const sender = await installSiteProviders(weirStock);
  const recipient = await installSiteProviders([...weirStock].reverse());
  expect(sender).not.toBe(recipient);
  for (const kit of [sender, recipient]) expect(installedConnector(kit, lock)).toBe(true);
  const { head, sketch, draft } = oldWeir(lock);
  expect(draft.constraints.some((c) => c.op === "precinct:serveAll")).toBe(false);
  const journal = new WorldJournal(head);
  const before = journal.captureRootCheckpoint();
  const log = new Telemetry("audit.weir", false);
  const event = log.start("audit.weir.publish");
  const client = transport(log, recipient);
  const outcomes: string[] = [];
  let published = false;
  try {
    const host = await siteGeneration(
      journal,
      async (request, stop, old) => {
        const outcome = await planSite(
          client.pool,
          request,
          log,
          log.inject(event),
          stop,
          old,
          lock,
          sender,
        );
        outcomes.push(
          outcome.kind === "Witness" ? "Witness" : outcome.reason + ": " + outcome.detail,
        );
        return outcome;
      },
      { installation: sender },
    );
    const answer = await host.handle(canonicalJson(draft), new AbortController().signal);
    expect(await canonicalHash(draft)).toBe(
      "d9f3463688a008d95165c17da8aaf9f34755a8a70cd159ee205ee8b4884aa997",
    );
    if (answer.kind !== "Committed") {
      expect(journal.head()).toEqual(before.head);
      expect(journal.batches(undefined, 1)).toEqual([]);
      expect(journal.commandReceipts(0, 1)).toEqual([]);
      throw Error(canonicalJson(answer));
    }
    published = true;
    expect(outcomes).toEqual(["Witness"]);
    expect(client.sent).toHaveLength(1);
    expect(client.detached()).toBe(true);
  } finally {
    client.pool.dispose();
    log.finish(event, published ? "ok" : "error");
  }
  const saved = journal.captureRootCheckpoint();
  const ticket = saved.batches[0];
  if (!ticket) throw Error("No genesis batch");
  expect(saved.batches).toHaveLength(1);
  expect(saved.receipts).toHaveLength(1);
  const source = ticket.events.find(
    (e) => e.kind === "Asset.Bind" && e.binding.recipe.outputType === "site:Surface",
  );
  if (!source || source.kind !== "Asset.Bind") throw Error("No retained survey");
  const retained = source.binding.recipe.construction as SiteRecord;
  if (!retained.siteSource) throw Error("No typed origin");
  expect(await canonicalHash(retained.siteSource.ir)).toBe(ticket.outcome.hash);
  expect(
    retained.siteSource.ir.constraints.some(
      (c) => c.expression.kind === "call" && c.expression.op === "precinct:serveAll",
    ),
  ).toBe(false);
  const replay = WorldJournal.recover(head, structuredClone(saved));
  const { request, plan } = await restoreSite(replay, undefined, recipient);
  expect(request).toEqual(retained.request);
  expect(plan).toEqual(retained.plan);
  expect(request.frontages).toEqual(sketch.frontages);
  const field = planSiteFrontier(request, plan, recipient.stock, recipient);
  if (field.kind !== "Planned") throw Error(field.detail);
  const measured = observeRiverSpans(request, plan)?.get(inquiries[0].deck);
  if (!measured || !plan.districts) throw Error("Missing real deck or districts");
  expect(plan.feeders).toHaveLength(2);
  expect(plan.placed).toHaveLength(2);
  expect(request.links).toMatchObject([
    { from: "plaza", to: "arcade", via: "cobbles", kind: "connect" },
  ]);
  expect(plan.avenue).toBeUndefined();
  expect(measured).toMatchObject({ river: "sluice", routes: 1 });
  const reach = measured.stations;
  const first = reach[0],
    last = reach.at(-1);
  if (!first || !last || reach.length < 3) throw Error("Empty span");
  expect(plan.rivers[0]?.some((c) => key(c) === key(measured.channel))).toBe(true);
  const at = ([x, z]: Cell) => z * 26 + x;
  for (const [i, p] of reach.entries()) {
    const wet = i !== 0 && i < reach.length - 1;
    expect(plan.tiles[at(p)]).toMatchObject({ road: true, water: wet, bridge: wet });
    expect(request.crossings?.[0]?.allowedCells).toContain(at(p));
    const prev = reach[i - 1];
    if (prev) expect(Math.abs(p[0] - prev[0]) + Math.abs(p[1] - prev[1])).toBe(1);
  }
  const pages = new Set<string>();
  const checkCuts: number[] = [at(first), at(last), at(measured.channel)];
  for (const inquiry of inquiries) {
    const here = plan.placed.find((p) => p.id !== inquiry.target);
    const there = plan.placed.find((p) => p.id === inquiry.target);
    const zone = request.frontages?.find((z) => z.id === inquiry.zone);
    if (!here || !there || !zone) throw Error("No opposite receiver");
    const entries = plan.districts.filter((d) => d.zone === zone.id);
    expect(entries.length).toBeGreaterThanOrEqual(zone.count[0]);
    // The historical reading placed its optional second receiver too.
    // Checking only the minimum would hide loss of the other approach.
    expect(entries).toHaveLength(zone.count[1]);
    const dry = connected(field, door(here));
    const other = connected(field, door(there));
    expect(dry(first)).not.toBe(dry(last));
    expect(other(first)).toBe(dry(last));
    expect(other(last)).toBe(dry(first));
    for (const { item, front, port } of entries) {
      const type = recipient.stock.form(item.form)?.type;
      expect(type && recipient.metadata.isSubtype(type, zone.type)).toBe(true);
      const page: Cell = [Math.floor(item.at[0] / 8), Math.floor(item.at[1] / 8)];
      expect(pages.has(key(page))).toBe(false);
      pages.add(key(page));
      expect(field.growth?.at(page)?.item).toEqual(item);
      expect(door(item)).toEqual(front);
      expect(dry(front)).toBe(true);
      expect(other(front)).toBe(false);
      expect(connected(field, door(here), port)(front)).toBe(false);
      const outlet = field.ports.find((p) => p.id === port);
      if (!outlet) throw Error("Missing signed street");
      const south = zone.id === "docks";
      expect(outlet.out).toEqual([0, south ? 1 : -1]);
      expect(outlet.at[0]).toBeGreaterThanOrEqual(south ? 14 : 3);
      expect(outlet.at[0]).toBeLessThanOrEqual(south ? 22 : 11);
      checkCuts.push(at(outlet.at));
    }
  }
  expect(pages.size).toBe(plan.districts.length);
  // Two different outlets, two bearings, one wet station. Rebuild
  // the recipe digest after each individual cut, not the receipt.
  expect(new Set(checkCuts).size).toBe(5);
  for (const i of new Set(checkCuts)) {
    const cut = await altered(saved, (r) => ({
      ...r,
      plan: { ...r.plan, tiles: r.plan.tiles.map((t, k) => (k === i ? { ...t, road: false } : t)) },
    }));
    const broken = WorldJournal.recover(head, cut);
    await expect(restoreSite(broken, undefined, recipient)).rejects.toThrow();
  }
  expect(replay.captureRootCheckpoint()).toEqual(saved);
  expect(journal.captureRootCheckpoint()).toEqual(saved);
}, 12_000);
