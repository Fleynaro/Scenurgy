import { it, expect } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  buildSiteGeometry,
  type SiteSketch,
  type Cell,
  type SiteGeometry,
  type SitePlacement,
  type SitePlan,
  type SitePoint,
  sitePedestrian,
} from "@scenurgy/settlement-pack";
import { restoreSite, siteDraft } from "@scenurgy/settlement-pack/specialists";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { withNativeContacts } from "../physics/native-contact-chamber";
const signal = new AbortController().signal;
/** Real declarations and cold replay; neither the card title nor a provider
 * identifier is an input. The holdout also rotates and renames every pin.
 * @param seed - Fresh world seed. @param step - Metres per station.
 * @param alt - Place the same service mix on a different survey.
 * @param alone - No network requirement for the isolated parking space. */
async function layout(seed: number, step: number, alt: boolean, alone = false) {
  const kit = await bundledSite();
  const registry = await installedWorldGeneration();
  const root = {
    world: parseDurableId("oracle:fronts", ""),
    timeline: parseDurableId("oracle:line", ""),
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const pin = (x: number, z: number): Cell => (alt ? [26 - z, x + 1] : [x, z]);
  const [w, l, c, b, h, t] = alt
    ? (["mill", "bay", "bakery", "public", "estate", "park"] as const)
    : (["works", "loading", "cafe", "coach", "home", "tenant"] as const);
  const input: SiteSketch = {
    size: alt ? 28 : 26,
    cellSize: step,
    style: { period: 0.58, richness: 0.53, hue: 197 },
    relief: 1,
    vegetation: 0.13,
    rivers: 0,
    lakes: 0,
    samples: [],
    items: [
      { id: w, form: "built:Industry", uses: ["built:use.Production"], pin: pin(6, 7) },
      { id: l, form: "move:Freight", uses: ["move:use.Road"], pin: pin(12, 7) },
      { id: c, form: "built:Business", uses: ["built:use.Retail"], pin: pin(19, 7) },
      { id: b, form: "move:Transit", uses: ["move:use.Road"], pin: pin(7, 15) },
      { id: h, form: "built:Housing", floors: 4, pin: pin(16, 17) },
      { id: t, form: "move:Private", uses: ["move:use.Road"], pin: pin(21, 18) },
    ],
    links: (
      [
        [w, l],
        [l, c],
        [w, b],
        [b, h],
        [h, t],
        [h, c],
      ] as const
    ).map(([from, to]) => ({ kind: "connect", from, to, distance: 1 })),
  };
  const writer = new WorldJournal(root);
  const request = alone
    ? { ...input, items: input.items.filter((item) => item.id === t), links: [] }
    : input;
  const result = await registry.handle(writer, canonicalJson(siteDraft(root, request)), signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const cold = WorldJournal.recover(root, structuredClone(writer.captureRootCheckpoint()));
  const { plan } = await restoreSite(cold, undefined, kit);
  return { plan, kit };
}
type Triangle = readonly [SitePoint, SitePoint, SitePoint];
const epsilon = 0.00002;
const roadHeight = 0.045;
const half = sitePedestrian.radius + sitePedestrian.skinMetres + sitePedestrian.lateralMarginM;

/** Intersect one upward triangle in the owner's lateral/front frame. A seam at
 * either of the two barycentric edges is allowed; a back face is not a floor.
 * @param face - Three independently decoded indexed vertices.
 * @param x - Lateral station. @param z - Distance out of the front of the owner. */
function surface([a, b, c]: Triangle, x: number, z: number) {
  const u = b[0] - a[0],
    v = b[2] - a[2],
    s = c[0] - a[0],
    t = c[2] - a[2];
  const d = v * s - u * t;
  if (d <= 0) return;
  const r = ((z - a[2]) * s - (x - a[0]) * t) / d;
  const q = ((x - a[0]) * v - (z - a[2]) * u) / d;
  if (Math.min(r, q, 1 - r - q) < -epsilon) return;
  return a[1] + r * (b[1] - a[1]) + q * (c[1] - a[1]);
}

/** Inspect the final whole-site batches. Door leaves and the industrial shutter
 * guides matter, not the silhouette of the roof or an arbitrary overhang.
 * @param plan - Recovered placement. @param o - Actual occupant. @param mesh - Whole visible tier. */
function frontage(plan: SitePlan, o: SitePlacement, mesh: SiteGeometry) {
  const step = plan.cellSize;
  const [dx, dz] = (
    [
      [0, 1],
      [1, 0],
      [0, -1],
      [-1, 0],
    ] as const
  )[o.turn];
  const cx = (o.at[0] + 0.5 - plan.size / 2) * step,
    cz = (o.at[1] + 0.5 - plan.size / 2) * step;
  const world = (x: number, y: number, z: number): SitePoint => [
    cx + x * dz + z * dx,
    o.y + y,
    cz + z * dz - x * dx,
  ];
  const end = (o.depth * step) / 2;
  const bay = o.form.startsWith("move:");
  const mouth: SitePoint[] = [],
    walk: Triangle[] = [],
    road: Triangle[] = [];
  for (const batch of mesh.batches)
    for (const run of batch.parts) {
      const path = run.owner === null && run.part === "path";
      const paving = run.owner === o.id && run.part === "frontage.walk";
      const feature =
        run.owner === o.id &&
        (bay
          ? run.part === "bay.paving"
          : /\.f0\..*\.entry\.(?:(?:left|right)\.(?:glass|panel|wood)|jamb[AB]\.dark)$/.test(
              run.part,
            ));
      if (!path && !paving && !feature) continue;
      const read = (i: number): SitePoint => {
        const k = 3 * Number(batch.indices[i]);
        const x = Number(batch.positions[k]) - cx,
          y = Number(batch.positions[k + 1]) - o.y,
          z = Number(batch.positions[k + 2]) - cz;
        if (!Number.isFinite(x + y + z)) throw Error("Invalid indexed site triangle");
        return [x * dz - z * dx, y, x * dx + z * dz];
      };
      for (let i = run.firstFace * 3; i < (run.firstFace + run.faceCount) * 3; i += 3) {
        const face: Triangle = [read(i), read(i + 1), read(i + 2)];
        if (feature) mouth.push(...face);
        if (paving) walk.push(face);
        if (path && face.some(([x, , z]) => Math.abs(z - end) < epsilon && Math.abs(x) < step / 2))
          road.push(face);
      }
    }
  expect(mouth.length).toBeGreaterThan(0);
  expect(walk).toHaveLength(2);
  expect(road.length).toBeGreaterThan(0);
  const depth = mouth.map((v) => v[2]);
  const start = bay ? Math.max(...depth) : Math.min(...depth);
  const lift = bay ? Math.max(...mouth.map((v) => v[1])) : roadHeight;
  const top = (z: number) => lift + ((roadHeight - lift) * (z - start)) / (end - start);
  expect(start).toBeGreaterThan(0);
  expect(end - start).toBeGreaterThan(0.2);
  const points = (faces: Triangle[]) =>
    faces
      .flat()
      .filter((v) => Math.abs(v[2] - end) < epsilon)
      .map((v) => v[0]);
  const sides = points(road),
    outer = points(walk);
  expect(Math.min(...outer)).toBeCloseTo(Math.min(...sides), 4);
  expect(Math.max(...outer)).toBeCloseTo(Math.max(...sides), 4);
  // Whole-width seams in both tiers, not just a centreline or total mesh extent.
  for (const x of [-half, 0, half]) {
    for (const [faces, z] of [
      [road, end],
      [walk, end],
      [walk, start],
    ] as const)
      expect(
        faces.some((face) => Math.abs((surface(face, x, z) ?? Infinity) - top(z)) < epsilon),
      ).toBe(true);
  }
  return { start, end, world, top, id: o.id };
}

const owner = (key: string | null) => parseDurableId("stock:" + (key ?? "road"), "");
it.each([
  [50301, 4, false],
  [9029, 4.25, true],
] as const)(
  "matches the physical entrances after a cold, mixed-site load: %i",
  async (seed, step, alt) => {
    const { plan, kit } = await layout(seed, step, alt);
    expect(plan.placed).toHaveLength(6);
    const build = (tier: "near" | "far") =>
      buildSiteGeometry(plan, tier, 0, plan.size, undefined, kit.stock);
    const near = build("near"),
      far = build("far");
    const profiles = plan.placed.map((item) => {
      const a = frontage(plan, item, near),
        b = frontage(plan, item, far);
      expect(a.start).toBeCloseTo(b.start, 4);
      return a;
    });
    const real = await readSiteSurfaces(near, plan, signal);
    if (!real) throw Error("Missing full physical view");
    await withNativeContacts(
      {
        frame: parseDurableId("site:approaches", ""),
        covered: { min: [-70, -10, -70], max: [70, 80, 70] },
        bodies: real.contacts.map((contact) => ({ owner: owner(contact.owner), contact })),
        profile: {
          radius: sitePedestrian.radius,
          height: sitePedestrian.height,
          maxDistance: 16,
          endpointError: 1e-5,
        },
      },
      ({ ray, sweep }) => {
        for (const { start, end, world, top, id } of profiles) {
          for (const x of [-0.3, 0, 0.3]) {
            const sample = (z: number, y: number, key: string | null) => {
              // The full landscape contact shape quantizes local vertices.
              // Use the native terrain test's 2 mm tolerance, well below the
              // 18 mm bay and 45 mm pavement lifts over the soil.
              const hit = ray(world(x, y + 0.012, z), world(x, y - 0.012, z));
              if (
                hit.kind !== "Hit" ||
                hit.owner !== owner(key) ||
                Math.abs(hit.position[1] - world(x, y, z)[1]) > 0.002
              )
                throw Error(JSON.stringify({ seed, id, x, y, z, hit }));
            };
            sample(end + 0.025, roadHeight, null);
            sample(end - 0.025, top(end - 0.025), id);
            for (let z = start + 0.04; z < end; z += 0.1) sample(z, top(z), id);
          }
          // Closed doors and parked vehicles remain solid: stop outside the mouth
          // rather than claiming that a driveway authorizes indoor passage.
          const centre = sitePedestrian.height / 2 + sitePedestrian.skinMetres;
          const from = world(0, roadHeight + centre, end + 0.25);
          const to = world(0, top(start + 0.5) + centre, start + 0.5);
          expect(sweep(from, to), id).toMatchObject({ kind: "Clear" });
          expect(sweep(to, from), id).toMatchObject({ kind: "Clear" });
        }
      },
    );
  },
  60000,
);

it("does not pave a fictitious link for an isolated bay", async () => {
  const { plan, kit } = await layout(914, 4, false, true);
  expect(plan.placed).toHaveLength(1);
  expect(plan.tiles.some((tile) => tile.road)).toBe(false);
  for (const tier of ["near", "far"] as const) {
    const mesh = buildSiteGeometry(plan, tier, 0, plan.size, undefined, kit.stock);
    const parts = new Set(mesh.batches.flatMap((batch) => batch.parts.map((run) => run.part)));
    expect(parts.has("bay.paving")).toBe(true);
    expect(parts.has("frontage.walk")).toBe(false);
  }
}, 30000);
