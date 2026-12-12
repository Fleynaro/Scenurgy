import { expect, it } from "vitest";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Telemetry } from "@scenurgy/telemetry";
import { canonicalJson } from "@scenurgy/contracts";
import {
  buildSiteGeometry,
  type Cell,
  type SiteGeometry,
  type SitePlan,
} from "@scenurgy/settlement-pack";
import {
  supportsDryApproaches,
  planSiteFrontier,
  frontierSide as side,
} from "@scenurgy/settlement-pack/frontier";
import { installSiteProviders } from "@scenurgy/settlement-pack/specialists";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { prepareFrontierSolids } from "../../../apps/client/rendering/site/frontier-contact";
import { materializeSite, openFrontierReader } from "../../../apps/client/compute/site";
import { native } from "../physics/static-contact-scene";
import { cutShoulder } from "../settlement/dry-cuts";
import { connectorLinks, connectorTransfer } from "./connector-transfer";
import { blockOf } from "./site-avenue-world";
import { transport } from "./site-transport";

const signal = new AbortController().signal;

/** @param mesh - Actual local or signed packet from the pool.
 * @param survey - Independently issued owners and coverage, not an asserted road.
 * @returns Only the ground indices supplied to Havok. */
async function earth(mesh: SiteGeometry, survey: Pick<SitePlan, "placed" | "size" | "cellSize">) {
  const surface = await readSiteSurfaces(mesh, survey, signal);
  const ground = surface?.contacts.find((c) => c.owner === null);
  if (!ground) throw Error("Missing native approach ground");
  return ground;
}

it.each([false, true])(
  "requires every original half-arm up to the new two-ended street (south=%s)",
  async (south) => {
    const { root, kit, request, field, feeder } = await connectorTransfer(south, 4);
    const { plan } = field;
    const n = plan.size;
    const at = (i: number): Cell => [i % n, Math.floor(i / n)];
    const route = feeder.cells.map(at);
    const port = field.ports.find((p) => p.id === feeder.port);
    if (!port || route.length < 5) throw Error("The requested inset needs a longer approach");
    expect(route.at(-1)).toEqual(port.at);
    const mouth: Cell = [port.at[0] + port.out[0], port.at[1] + port.out[1]];
    const cell = blockOf(mouth);
    const worker = await installSiteProviders([...connectorLinks].reverse());
    const telemetry = new Telemetry("test.connector", false),
      span = telemetry.start("test.connector.support"),
      trace = telemetry.inject(span);
    const channel = transport(telemetry, worker);
    let ok = false;
    try {
      const base = await materializeSite(
        channel.pool,
        request,
        plan,
        telemetry,
        trace,
        signal,
        "near",
        root.catalog,
        kit,
      );
      const read = await openFrontierReader(
        channel.pool,
        request,
        field,
        telemetry,
        trace,
        root.catalog,
        undefined,
        kit,
      );
      const block = (await read(cell, signal)).geometry;
      if (!block) throw Error("Missing signed outlet");
      expect(channel.detached()).toBe(true);
      const plot = field.growth?.at(cell);
      const coverage = { placed: plot ? [plot.item] : [], size: side, cellSize: plan.cellSize };
      const original = await earth(base, plan);
      const remote = await earth(block, coverage);
      expect(supportsDryApproaches(field, base, original)).toBe(true);
      expect(supportsDryApproaches(field, block, remote, cell)).toBe(true);
      const damage = (i: number, j: number) => {
        const a = route.at(i),
          b = route.at(j);
        if (!a || !b) throw Error("No ordered local link");
        return cutShoulder(base, a, [b[0] - a[0], b[1] - a[1]], 0.000125);
      };
      // In particular the penultimate station owes an arm BACK to the
      // interior as well as the arm out to the newly opened mouth.
      const missing = damage(-2, -3);
      expect(supportsDryApproaches(field, missing, original)).toBe(false);
      expect(supportsDryApproaches(field, base, await earth(missing, plan))).toBe(false);
      for (let j = 1; j < route.length; j++)
        for (const [a, b] of [
          [j, j - 1],
          [j - 1, j],
        ] as const) {
          const cut = damage(a, b);
          expect(supportsDryApproaches(field, cut, original)).toBe(false);
          expect(supportsDryApproaches(field, base, await earth(cut, plan))).toBe(false);
        }
      const cut = cutShoulder(
        block,
        [mouth[0] - side * cell[0], mouth[1] - side * cell[1]],
        [-port.out[0], -port.out[1]],
        0.000125,
      );
      expect(supportsDryApproaches(field, cut, remote, cell)).toBe(false);
      expect(supportsDryApproaches(field, block, await earth(cut, coverage), cell)).toBe(false);
      await native(async (scene, physics) => {
        const previous = await prepareFrontierSolids(scene, field, base, signal);
        try {
          const next = await prepareFrontierSolids(scene, field, block, signal, cell);
          try {
            await expect(prepareFrontierSolids(scene, field, missing, signal)).rejects.toThrow(
              "Missing indexed avenue support",
            );
            await expect(prepareFrontierSolids(scene, field, cut, signal, cell)).rejects.toThrow(
              "Missing indexed avenue support",
            );
            expect(previous.solids.length).toBeGreaterThan(0);
            expect(next.solids.length).toBeGreaterThan(0);
            expect([...previous.solids, ...next.solids].every((s) => s.shape.live)).toBe(true);
            expect(physics.getBodies()).toHaveLength(0);
          } finally {
            next.dispose();
          }
        } finally {
          previous.dispose();
        }
      });
      ok = true;
    } finally {
      channel.pool.dispose();
      telemetry.finish(span, ok ? "ok" : "error");
    }
  },
  30000,
);

it("retains one frozen field, not caller-owned station arrays or copied approval", async () => {
  const { kit, request, plan, feeder } = await connectorTransfer(false);
  const source = structuredClone({ request, plan });
  const issued = planSiteFrontier(source.request, source.plan, kit.stock, kit);
  if (issued.kind !== "Planned") throw Error(issued.detail);
  expect(issued.plan).not.toBe(source.plan);
  const port = issued.ports.find((p) => p.id === feeder.port);
  const at = source.plan.avenue?.cells[1],
    cells = source.plan.feeders?.[0]?.cells;
  if (!port || !at || !cells) throw Error("No original dependency");
  const tip: Cell = [...at];
  const original = canonicalJson([
    issued.plan,
    issued.ports,
    issued.sample(...tip),
    issued.sample(...port.at),
  ]);
  expect(Object.isFrozen(issued)).toBe(true);
  expect(Object.isFrozen(issued.growth)).toBe(true);
  expect(Object.isFrozen(port.out)).toBe(true);
  expect(Object.isFrozen(issued.plan.feeders?.[0]?.cells)).toBe(true);
  expect(Reflect.set(issued.plan, "feeders", [])).toBe(false);
  expect(Reflect.set(issued.plan.avenue?.cells ?? [], 1, [0, 0])).toBe(false);
  expect(Reflect.set(at, 0, 1234)).toBe(true);
  expect(Reflect.set(cells, 0, 0)).toBe(true);
  expect(Reflect.set(source.request, "seed", 0)).toBe(true);
  // A returned station must not expose the recovery reader's scratch
  // tile, even where that tile was unpaved during inversion.
  Reflect.set(issued.sample(...port.at), "road", false);
  Reflect.set(issued.sample(...tip), "road", false);
  expect(
    canonicalJson([issued.plan, issued.ports, issued.sample(...tip), issued.sample(...port.at)]),
  ).toBe(original);
  expect(planSiteFrontier(source.request, source.plan, kit.stock, kit).kind).toBe("Unresolved");
  expect(planSiteFrontier(request, plan, kit.stock, Object.freeze({ ...kit })).kind).toBe(
    "Unresolved",
  );
  const mesh = buildSiteGeometry(issued.plan, "near", 0, plan.size, undefined, kit.stock);
  const contact = await earth(mesh, issued.plan);
  expect(supportsDryApproaches(issued, mesh, contact)).toBe(true);
  expect(supportsDryApproaches(Object.freeze({ ...issued }), mesh, contact)).toBe(false);
  const extra = { ...plan, ignored: "x".repeat(1048577) };
  expect(planSiteFrontier(request, extra, kit.stock, kit).kind).toBe("Unresolved");
});

it.each([false, true])("isolates both penultimate streams (south=%s)", async (south) => {
  const { kit, field, feeder } = await connectorTransfer(south, 4);
  const { plan } = field,
    n = plan.size;
  const a = feeder.cells.at(-2),
    b = feeder.cells.at(-3);
  if (a === undefined || b === undefined) throw Error("Missing inward lane");
  const base = buildSiteGeometry(plan, "near", 0, n, undefined, kit.stock);
  const at: Cell = [a % n, Math.floor(a / n)];
  const cut = cutShoulder(base, at, [(b % n) - at[0], Math.floor(b / n) - at[1]], 0.000125, true);
  const original = await earth(base, plan),
    other = await earth(cut, plan);
  expect([
    supportsDryApproaches(field, base, original),
    supportsDryApproaches(field, cut, original),
    supportsDryApproaches(field, base, other),
  ]).toEqual([true, false, false]);
});
