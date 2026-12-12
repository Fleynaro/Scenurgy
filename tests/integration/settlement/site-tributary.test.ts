import { expect, it } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  checkDistricts,
  planSiteFrontier,
  tributaryShape,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import {
  installSiteProviders,
  foothillSitePack,
  regionalSitePack,
  tributarySitePack,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import { siteReply } from "../../../apps/client/compute/site/packet";
import { castSpring, coldSpring, springScope, blindSprings } from "./tributary-fixture";
import { signedJob, signedPage } from "./tributary-worker";

/** @param field - Independent reopened signed spring.
 * @param base - Same retained survey without the optional branch.
 * @param course - Explicit path in signed coordinates.
 * @returns Total changed dry station count, maximum lift and a
 * station-area-weighted height sum (not a volume integral). */
function compareBanks(field: SiteFrontier, base: SiteFrontier, course: readonly Cell[]) {
  const changed = new Set<string>();
  let peak = 0,
    sum = 0;
  const permitted = new Map<string, Cell>();
  for (const c of course.slice(1))
    for (let i = -3; i <= 3; i++)
      for (let j = -3; j <= 3; j++) {
        const p: Cell = [c[0] + i, c[1] + j];
        permitted.set(p.join(":"), p);
      }
  for (const [id, p] of permitted) {
    const t = field.sample(...p),
      source = base.sample(...p);
    if (t.water || t.y === source.y) continue;
    expect(source).toMatchObject({ water: false, road: false, bridge: false, excluded: false });
    expect(source.port).toBeUndefined();
    const d = t.y - source.y;
    expect(d).toBeGreaterThan(0);
    expect(t).toEqual({ ...source, y: t.y });
    peak = Math.max(peak, d);
    sum += d;
    changed.add(id);
  }
  const count = changed.size;
  expect(count).toBeGreaterThan(0);
  // Adjacent 7-by-7 footprints add at most one new column per step.
  expect(count).toBeLessThanOrEqual(49 + 7 * (course.length - 2));
  return { count, peak, weighted: sum * field.plan.cellSize ** 2 };
}

it.each([false, true])(
  "adds a measured upstream confluence without replacing the inlet or either continuing arm (transpose %s)",
  async (transpose) => {
    const { field, root, request, kit, run, plan } = await coldSpring(transpose);
    const plain = await installSiteProviders([regionalSitePack, foothillSitePack]);
    const { tributary, ...prior } = plan;
    const original = planSiteFrontier(request, prior, plain.stock, plain);
    if (original.kind !== "Planned" || !tributary) throw Error("Missing original boundary");
    const reply = siteReply(
      await signedJob(kit, { op: "plan", catalog: root.catalog, request }),
      request,
      kit,
      root.catalog,
    );
    if (reply.kind !== "Witness") throw Error(reply.detail);
    expect(reply.plan).toEqual(plan);
    // Exact pilot courses were frozen before changing how the dry
    // freeboard was lifted. A repair must not choose an easier spring.
    const captured = [
      [
        [-15, 20],
        [-15, 19],
        [-15, 18],
        [-16, 18],
        [-17, 18],
        [-18, 18],
        [-18, 17],
        [-18, 16],
        [-18, 15],
        [-18, 14],
        [-18, 13],
        [-18, 12],
        [-18, 11],
        [-18, 10],
        [-18, 9],
        [-18, 8],
        [-18, 7],
      ],
      [
        [22, -23],
        [23, -23],
        [24, -23],
        [25, -23],
        [26, -23],
        [26, -24],
        [27, -24],
        [27, -25],
        [28, -25],
        [28, -26],
        [29, -26],
      ],
    ];
    expect(run.cells).toEqual(captured[Number(transpose)]);
    expect(checkDistricts(request, reply.plan, kit)).toBe(true);
    expect(reply.work).toBeLessThanOrEqual(20000000);
    expect(plain.metadata.lock).not.toBe(root.catalog);
    expect(field.ports).toEqual(original.ports);
    const lift = compareBanks(field, original, run.cells);
    // Both frozen cold controls have pre-recorded maximum/area-weighted
    // earthwork. A thicker ridge cannot solve a native mesh discrepancy.
    expect(lift.peak).toBeLessThan(3.25);
    expect(lift.weighted).toBeLessThan(250);
    expect(field.plan.tiles).toEqual(prior.tiles);
    const entry = plan.rivers[0]?.[0];
    const inlet = original.ports.find((p) => p.feature === "beryl" && p.id === run.port);
    if (!entry || !inlet) throw Error("Missing requested river inlet");
    expect(inlet.at).toEqual(entry);
    const [dx, dz] = inlet.out,
      { cellSize: pitch } = plan;
    const grant = springScope(transpose),
      mouth = run.cells[0],
      tip = run.cells.at(-1);
    if (!mouth || !tip) throw Error("Incomplete tributary sequence");
    const delta = (p: Cell, q: Cell) => [p[0] - q[0], p[1] - q[1]] as const;
    const outward = ([x, z]: Cell) => dx * x + dz * z;
    const transverse = ([x, z]: Cell) => dz * x - dx * z;
    const across = transverse(delta(tip, mouth)) * pitch;
    expect(Math.abs(across)).toBeGreaterThanOrEqual(grant.reachM);
    if (transpose) expect(across).toBeLessThan(0);
    expect(field.sample(...mouth)).toEqual(original.sample(...mouth));
    expect(field.sample(...mouth).y).toBe(inlet.y);
    expect(field.sample(...tip).y * 1000).toBe(grant.springMm);
    expect(new Set(run.cells.map((p) => p.join(":"))).size).toBe(run.cells.length);
    // Every previous parent water station through this licence remains
    // exactly as admitted. Its exterior bank may acquire the joining lip.
    for (let depth = 0; depth <= 64; depth++)
      for (let v = -3; v <= 3; v++) {
        const p: Cell = [entry[0] + depth * dx + dz * v, entry[1] + depth * dz - dx * v];
        const t = original.sample(...p);
        if (depth <= 5 || t.water) expect(field.sample(...p)).toEqual(t);
      }
    const neighbours = [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ] as const;
    const arms = neighbours.filter(([x, z]) => field.sample(mouth[0] + x, mouth[1] + z).water);
    expect(arms).toHaveLength(3);
    for (const [i, p] of run.cells.entries()) {
      const along = outward(delta(p, entry)) * pitch;
      expect(along).toBeGreaterThan(0);
      expect(along).toBeLessThanOrEqual(grant.extentM);
      expect(Math.abs(transverse(delta(p, entry))) * pitch).toBeLessThanOrEqual(grant.extentM);
      if (!i) continue;
      const a = run.cells[i - 1],
        t = field.sample(...p);
      if (!a) throw Error("Lost adjacent tributary station");
      const [x, z] = delta(p, a);
      expect(Math.abs(x) + Math.abs(z)).toBe(1);
      expect(original.sample(...p)).toMatchObject({ road: false, water: false });
      expect(t).toMatchObject({
        port: "spring:beryl",
        water: true,
        road: false,
        bridge: false,
        rock: 0,
        vegetation: 0,
      });
      const head = inlet.y + (grant.springMm / 1000 - inlet.y) * ((i - 1) / (run.cells.length - 2));
      expect(t.y).toBeCloseTo(head, 12);
      const rise = t.y - field.sample(...a).y;
      if (i === 1) expect(rise).toBe(0);
      else expect(rise).toBeGreaterThan(0);
      expect((rise / pitch) * 1000).toBeLessThanOrEqual(grant.gradePermille);
      for (let u = -1; u <= 1; u++)
        for (let v = -1; v <= 1; v++) {
          const bank = field.sample(p[0] + u, p[1] + v);
          if (!bank.water) expect(bank.y).toBeGreaterThanOrEqual(t.y + 0.07);
        }
    }
    const remote: Cell = transpose ? [-2, 2 ** 23] : [-(2 ** 23), 1];
    expect(buildFrontierBlock(field, remote)).toEqual(buildFrontierBlock(original, remote));
  },
  20000,
);

it("checks an exact host-issued source, not a copied kit, wrong permit or unverified occupancy", async () => {
  const scope = springScope(false);
  const offer = tributarySitePack(scope),
    spec = [regionalSitePack, foothillSitePack];
  await expect(installSiteProviders([...spec, { ...offer }])).rejects.toThrow();
  await expect(installSiteProviders([regionalSitePack, offer])).rejects.toThrow();
  await expect(installSiteProviders([foothillSitePack, offer])).rejects.toThrow();
  for (const change of [
    { extentM: 257 },
    { springMm: Infinity },
    { gradePermille: 196 },
    { reachM: 0 },
    { excluded: [{ min: [1, 1] as const, end: [2, 1] as const }] },
  ])
    expect(() => tributarySitePack({ ...scope, ...change })).toThrow();
  const basin = await coldSpring(false),
    { request, run, plan, kit, cold, root } = basin;
  const p = run.cells.at(-1);
  if (!p) throw Error("Missing asserted spring");
  const occupied = await installSiteProviders([
    ...spec,
    tributarySitePack({ ...scope, excluded: [{ min: p, end: [p[0] + 1, p[1] + 1] }] }),
  ]);
  expect(occupied.metadata.lock).not.toBe(root.catalog);
  const hotSwap = await installSiteProviders([
    ...spec,
    tributarySitePack({ ...scope, springMm: scope.springMm + 1 }),
  ]);
  expect(checkDistricts(request, plan, hotSwap)).toBe(false);
  const forged = { ...plan, tributary: { ...run, catalog: occupied.metadata.lock } };
  expect(checkDistricts(request, forged, occupied)).toBe(false);
  await expect(restoreSite(cold, undefined, occupied)).rejects.toThrow();
  for (const impostor of [{ ...kit }, occupied, await installSiteProviders(spec)]) {
    expect(planSiteFrontier(request, plan, impostor.stock, impostor).kind).toBe("Unresolved");
    expect(checkDistricts(request, plan, impostor)).toBe(false);
  }
  expect(planSiteFrontier(request, plan, kit.stock).kind).toBe("Unresolved");
  await expect(
    signedJob(occupied, { op: "plan", request, catalog: root.catalog }),
  ).rejects.toThrow();
  const { tributary, ...without } = plan;
  expect(tributary).toBeDefined();
  const out = { kind: "Witness", plan, work: 654 };
  expect(() => siteReply(out, request)).toThrow();
  expect(() => siteReply(out, request, { ...kit }, root.catalog)).toThrow();
  expect(() => siteReply(out, request, kit, occupied.metadata.lock)).toThrow();
  expect(() => siteReply({ ...out, plan: without }, request, kit, root.catalog)).toThrow();
  expect(planSiteFrontier(request, without, kit.stock, kit).kind).toBe("Unresolved");
  for (const bad of [
    { ...run, port: run.port + ":alias" },
    { ...run, cells: run.cells.filter((_, i) => i !== 3) },
    { ...run, cells: [...run.cells].reverse() },
  ]) {
    const changed = { ...plan, tributary: bad };
    expect(checkDistricts(request, changed, kit)).toBe(false);
    await expect(signedPage(basin, [-1, 0], changed)).rejects.toThrow();
  }
  expect(
    tributaryShape({ ...run, cells: Array.from({ length: 12 }, () => Array<number>(2)) }),
  ).toBe(false);
  expect(tributaryShape({ ...run, sample: true })).toBe(false);
  expect(tributaryShape({ ...run, cells: Array.from({ length: 49 }, () => [0, 0]) })).toBe(false);
  const source = structuredClone({ request, plan });
  const stable = planSiteFrontier(source.request, source.plan, kit.stock, kit);
  if (stable.kind !== "Planned") throw Error("Bound source rejected");
  Object.assign(source.request, { relief: 0 });
  Object.assign(source.plan, { tributary: undefined, tiles: [] });
  expect(canonicalJson(stable.plan)).toBe(canonicalJson(plan));
  expect(stable.sample(...p)).toEqual(basin.field.sample(...p));
}, 20000);

it("leaves no committed survey after a downhill spring, impossible grade, missing inlet or fully occupied reach", async () => {
  const boxed = { min: [-128, -128] as const, end: [128, 128] as const };
  for (const settings of [
    { springMm: 0 },
    { gradePermille: 1 },
    { river: "absent" },
    { excluded: [boxed] },
  ]) {
    const { result, journal } = await castSpring(false, { ...springScope(false), ...settings });
    expect(result.kind).toBe("Unresolved");
    expect(journal.head().revision).toBe(0);
  }
}, 20000);

it.each(blindSprings)(
  "restores a distinct withheld metric spring and rejects an occupied throat ($seed)",
  async (frame) => {
    const { request, run, plan, field } = await coldSpring(frame.transpose, frame);
    const p = run.cells[1],
      last = run.cells.at(-1);
    if (!p || !last) throw Error("Incomplete blind route");
    expect(plan.cellSize).toBe(frame.cellSize);
    expect(field.sample(...last).y).toBe(frame.grant.springMm / 1000);
    const occupied = await installSiteProviders([
      foothillSitePack,
      regionalSitePack,
      tributarySitePack({
        ...frame.grant,
        excluded: [{ min: p, end: [p[0] + 1, p[1] + 1] }],
      }),
    ]);
    expect(
      checkDistricts(
        request,
        { ...plan, tributary: { ...run, catalog: occupied.metadata.lock } },
        occupied,
      ),
    ).toBe(false);
  },
  20000,
);
