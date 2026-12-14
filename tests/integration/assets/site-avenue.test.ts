import assert from "node:assert/strict";
import { expect, it } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { solveSite, type SitePlan, type Cell } from "@scenurgy/settlement-pack";
import {
  avenueSitePack,
  regionalSitePack,
  installSiteProviders,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import {
  buildFrontierBlock,
  checkDistricts,
  planDistrictNetwork,
  regionalVersion,
  planSiteFrontier,
  populateDistricts,
} from "@scenurgy/settlement-pack/frontier";
import { openFrontierReader } from "../../../apps/client/compute/site";
import { siteReply } from "../../../apps/client/compute/site/packet";
import { avenueWorld, blockOf } from "./site-avenue-world";
import { transport } from "./site-transport";

const signal = new AbortController().signal;
it("requires separate exact land and transport providers, not just a namespace or a second copy", async () => {
  const ordinary = await installSiteProviders([regionalSitePack]);
  expect(ordinary.avenues).toBeUndefined();
  await expect(installSiteProviders([avenueSitePack])).rejects.toThrow();
  await expect(installSiteProviders([regionalSitePack, { ...avenueSitePack }])).rejects.toThrow();
});
it.each([false, true])(
  "commits through the planner, reopens cold and reconstructs both directions of the real exterior street (far %s)",
  async (far) => {
    const { root, kit, plan, avenue, request, districts, field, original } = await avenueWorld(far);
    expect(kit.metadata.lock).toBe(root.catalog);
    expect(plan).toEqual(original.plan);
    expect(request).toEqual(original.request);
    expect(districts.length).toBeGreaterThanOrEqual(9);
    expect(districts.some((d) => d.port === "avenue:highland")).toBe(true);
    const baseline = solveSite(request, { stock: kit.stock });
    if (baseline.kind !== "Witness") throw Error(baseline.detail);
    const { districts: outside, avenue: road, ...inside } = plan;
    expect(inside).toEqual(baseline.plan);
    expect(outside).toEqual(districts);
    expect(road).toEqual(avenue);
    const retained = populateDistricts(request, baseline, kit, { retained: true, signal });
    expect(retained.kind).toBe("Unresolved");
    const addresses = new Map<string, Cell>();
    for (const p of [...avenue.cells, ...districts.map((d) => d.item.at)]) {
      const at = blockOf(p);
      addresses.set(at.join(":"), at);
    }
    expect(addresses.size).toBeGreaterThan(7);
    const telemetry = new Telemetry("test.avenue.delivery", false),
      span = telemetry.start("test.avenue.stream"),
      trace = telemetry.inject(span);
    const stream = transport(telemetry, kit);
    let ok = false;
    try {
      const visit = async (reverse: boolean) => {
        const read = await openFrontierReader(
          stream.pool,
          request,
          field,
          telemetry,
          trace,
          root.catalog,
        );
        const cells = [...addresses.values()];
        if (reverse) cells.reverse();
        for (const at of cells) {
          const packet = await read(at, signal);
          assert.deepStrictEqual(packet, buildFrontierBlock(field, at));
          if (!packet.geometry) throw Error("Missing exterior construction");
          // Each page containing a routed station must have real indexed
          // path faces, not a claim based on a route ID or ground colour.
          if (avenue.cells.some((c) => blockOf(c).join(":") === at.join(":")))
            expect(
              packet.geometry.batches.some((b) =>
                b.parts.some((p) => p.part === "path" && p.faceCount >= 2),
              ),
            ).toBe(true);
        }
      };
      await visit(false);
      await visit(true);
      // This additive kit is deliberately not worker-registered. The first
      // cell does a full admission. Every compact retry must miss and fall
      // back to another *independent* full proof, in both traversal orders.
      expect(stream.sent.length).toBe(2 * (2 * addresses.size - 1));
      expect(stream.sent.filter((n) => n > 1024)).toHaveLength(2 * addresses.size);
      expect(stream.detached()).toBe(true);
      ok = true;
    } finally {
      stream.pool.dispose();
      telemetry.finish(span, ok ? "ok" : "error");
    }
  },
  30000,
);

it("does not admit a dropped arm, shifted permit, uninstalled projection or forged worker layout", async () => {
  const { root, draft, kit, plan, request, avenue, field } = await avenueWorld(false);
  const old = await installSiteProviders([regionalSitePack]);
  expect(checkDistricts(request, plan, old)).toBe(false);
  expect(checkDistricts(request, plan, { ...old, avenues: true })).toBe(false);
  const want = { kind: "Witness", plan, work: 2 };
  expect(() => siteReply(want)).toThrow();
  expect(siteReply(want, request)).toEqual(want);
  expect(() =>
    siteReply(
      {
        ...want,
        plan: { ...plan, avenue: { ...avenue, cells: Array.from({ length: 257 }, () => [1, 0]) } },
      },
      request,
    ),
  ).toThrow();
  const { avenue: removed, ...discarded } = plan;
  expect(removed).toEqual(avenue);
  expect(checkDistricts(request, discarded, kit)).toBe(false);
  const { frontages, ...closed } = request;
  if (!frontages?.[0]) throw Error("No district");
  expect(checkDistricts(closed, plan, kit)).toBe(false);
  expect(
    checkDistricts({ ...request, frontages: [{ ...frontages[0], min: [-26, -36] }] }, plan, kit),
  ).toBe(false);
  const corrupt: SitePlan = {
    ...plan,
    avenue: { ...avenue, cells: avenue.cells.filter((_, i) => i !== 7) },
  };
  expect(checkDistricts(request, corrupt, kit)).toBe(false);
  expect(
    planDistrictNetwork(
      {
        kit,
        field,
        grant: {
          catalog: kit.metadata.lock,
          generation: regionalVersion,
          min: [-50, -80],
          end: [50, 80],
          excluded: [],
        },
      },
      frontages,
    ),
  ).toEqual({ kind: "Unresolved", reason: "Authority" });
  expect(planSiteFrontier(request, corrupt, kit.stock, kit).kind).toBe("Unresolved");
  const journal = new WorldJournal(root),
    head = journal.head();
  let attempted = 0;
  const host = await siteGeneration(
    journal,
    () => {
      attempted++;
      return Promise.resolve({ kind: "Witness", plan: corrupt, work: 2 });
    },
    { installation: kit },
  );
  const rejected = await host.handle(canonicalJson(draft), signal);
  expect(attempted).toBeGreaterThan(0);
  expect(rejected.kind).not.toBe("Committed");
  expect(journal.head()).toEqual(head);
  const telemetry = new Telemetry("test.avenue.denial", false),
    span = telemetry.start("test.avenue.journal");
  const stream = transport(telemetry, kit);
  try {
    const bad = await openFrontierReader(
      stream.pool,
      request,
      { ...field, plan: corrupt },
      telemetry,
      telemetry.inject(span),
      root.catalog,
    );
    await expect(bad([-3, -3], signal)).rejects.toThrow();
  } finally {
    stream.pool.dispose();
    telemetry.finish(span, "ok");
  }
});
