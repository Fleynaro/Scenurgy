import { assert, expect, it } from "vitest";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import {
  canonicalJson,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
  type DurableId,
  type Vec3,
} from "@scenurgy/contracts";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierSide,
  planSiteFrontier,
  promenadeFrame,
  visitPad,
} from "@scenurgy/settlement-pack/frontier";
import { restoreSite, siteDraft } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { sidewalkVergeGroupCatalog } from "../../../apps/client/composition/site/sidewalk-fixtures.edition";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import {
  reviewSidewalkFixtures,
  restoreSidewalkFixtures,
  sidewalkFixtureGeneration,
} from "../../../apps/client/composition/transport/sidewalk-fixtures";
import {
  placeSidewalkFixtureDraft,
  type FixtureCommand,
  type FixturePlacement,
} from "../../../apps/client/composition/transport/sidewalk-fixtures/contract";
import {
  openSidewalkRead,
  type SidewalkMeasurement,
} from "../../../apps/client/composition/transport/sidewalk-receiver";
import { readPlayerSiteCompanions } from "../../../apps/client/player/capabilities/site.player";
import { upload } from "../../../apps/client/rendering/site/batch-upload";
import {
  planCompanionField,
  prepareCompanionPage,
} from "../../../apps/client/rendering/site/companion-page";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { withNativeContacts } from "../physics/native-contact-chamber";
import { continueSaved } from "./signed-companion-continue";

const id = (s: string) => parseDurableId("signed-verge-group:" + s, "");
const up = ([x, y, z]: Vec3, dy: number): Vec3 => [x, y + dy, z];
interface Choice {
  readonly placement: FixturePlacement;
  readonly measured: SidewalkMeasurement;
  readonly allowance: number;
}
const specifications = [
  {
    role: "bed",
    capability: "street-fixtures:PlantingBed",
    output: "street-fixtures:Planter",
    widthMm: 1040,
  },
  {
    role: "rail",
    capability: "street-fixtures:Fence",
    output: "street-fixtures:Fence",
    widthMm: 400,
  },
  {
    role: "dial",
    capability: "civic-fixtures:PublicClock",
    output: "civic-fixtures:Clock",
    widthMm: 650,
  },
] as const;

type Box = FixtureCommand["bounds"];
function enclosing(list: readonly Choice[]): Box {
  const points = list.flatMap(({ measured: m }) => {
    const [x, z] = m.source.pageOrigin;
    return [m.clearance, m.oppositeClearance, m.vergeBounds].flatMap((v) =>
      v ? [v.min, v.max].map(([a, b, c]): Vec3 => [x + a, b, z + c]) : [],
    );
  });
  const at = (side: "min" | "max"): Vec3 => {
    const m = side === "min" ? -0.14 : 0.14;
    const op = side === "min" ? Math.min : Math.max;
    const axis = (i: 0 | 1 | 2) => op(...points.map((p) => p[i])) + m;
    return [axis(0), axis(1), axis(2)];
  };
  return { min: at("min"), max: at("max") };
}

/** A ray aims at a measured triangle of the emitted contact, never at a
 * nominal placeholder location or unverified role-provided world pose. */
function solidTop(positions: Float32Array, indices: Uint16Array | Uint32Array) {
  let best: Vec3 | undefined;
  for (let k = 0; k < indices.length; k += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => 3 * Number(indices[k + j]));
    if (a === undefined || b === undefined || c === undefined) continue;
    const v = (p: number, t: number) => Number(positions[p + t]);
    const y = v(a, 1);
    const area =
      (v(b, 0) - v(a, 0)) * (v(c, 2) - v(a, 2)) - (v(c, 0) - v(a, 0)) * (v(b, 2) - v(a, 2));
    if (
      Math.abs(area) < 0.00001 ||
      Math.max(Math.abs(y - v(b, 1)), Math.abs(y - v(c, 1))) > 1e-6 ||
      (best && y <= best[1])
    )
      continue;
    best = [(v(a, 0) + v(b, 0) + v(c, 0)) / 3, y, (v(a, 2) + v(b, 2) + v(c, 2)) / 3];
  }
  if (!best) throw Error("Missing indexed solid crown or top plate");
  return best;
}

it("places mixed planted and civic stock densely beside an independently retained open street", async () => {
  const signal = new AbortController().signal;
  const [kit, host] = await Promise.all([
    siteForLock(sidewalkVergeGroupCatalog),
    sidewalkFixtureGeneration(),
  ]);
  const genesis = {
    catalog: sidewalkVergeGroupCatalog,
    world: parseDurableId("player:world-61a3ce75-0000-4000-8000-530e8615c8dd", ""),
    timeline: parseDurableId("player:root-61a3ce75-0000-4000-8000-530e8615c8dd", ""),
    seed: parseWorldSeed(1627),
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  };
  const survey = new WorldJournal(genesis);
  const box = { min: [-70, -31] as const, end: [-4, 45] as const };
  const input: SiteSketch = {
    size: 23,
    cellSize: 7.5,
    relief: 0,
    vegetation: 0.1,
    lakes: 0,
    rivers: 0,
    items: [{ id: "beacon", form: "lamp", pin: [2, 6] }],
    links: [],
    samples: [],
    style: { period: 0.75, hue: 192, richness: 0.4 },
    courses: [
      {
        id: "road",
        layer: "road",
        vertices: [
          [0, 11],
          [22, 11],
        ],
      },
    ],
    frontages: [
      {
        ...box,
        id: "homes",
        type: "built:Dwelling",
        floors: [1, 2],
        count: [4, 4],
        promenade: [
          [-50, -19],
          [-10, -13],
        ],
      },
      {
        ...box,
        id: "residents",
        type: "built:MultiFamily",
        floors: [3, 7],
        count: [4, 4],
        walkWidth: 1.18,
        subdivide: true,
      },
    ],
  };
  const initial = await host.handle(survey, siteDraft(genesis, input), signal);
  if (initial.kind !== "Committed") throw Error(canonicalJson(initial));
  const source = survey.captureRootCheckpoint();
  const { request, plan } = await restoreSite(survey, undefined, kit);
  expect(plan.districts).toHaveLength(8);
  const field = planSiteFrontier(request, plan, kit.stock, kit),
    street = plan.blockStreets?.[0],
    frame = promenadeFrame(street?.promenade);
  if (field.kind !== "Planned" || !street || !frame)
    throw Error("Missing authorized compact promenade");
  expect(street.walkWidth).toBe(1.18);
  const candidates = await openSidewalkRead(survey, signal);
  if (!candidates) throw Error("Missing signed native materializations");

  const measured = new Map<string, ReadonlyArray<Choice>[]>();
  let selected: readonly Choice[] | undefined;
  for (let along = frame.last - 3; along >= frame.first + 3; along--) {
    const across = Math.round(frame.start + ((along - frame.first - 2) * frame.rise) / frame.run);
    const at: Cell = frame.axis === 0 ? [along, across] : [across, along];
    const page: Cell = [Math.floor(at[0] / frontierSide), Math.floor(at[1] / frontierSide)];
    if (
      field.growth?.plots(page).length ||
      plan.districts?.some(
        ({ item, front }) =>
          (front[0] === at[0] && front[1] === at[1]) ||
          !visitPad(item, (x, z) => x !== at[0] || z !== at[1]),
      )
    )
      continue;
    for (const side of ["negative", "positive"] as const) {
      const address = { zone: street.zone, at, side };
      const lease = await candidates(address);
      if (!lease?.freePageBytes) continue;
      const options = specifications.flatMap(({ role, capability, widthMm }): Choice[] => {
        const placement = {
          role: parseLocalId(role, ""),
          capability,
          address,
          seed: 3281,
          clearWidthMm: 1180,
          headroomMm: 2200,
          edgeInsetMm: 20,
          verge: { widthMm, gapMm: 20 },
        };
        const footprint = lease.measure(placement);
        return footprint?.vergeEvidence
          ? [{ placement, measured: footprint, allowance: lease.freePageBytes }]
          : [];
      });
      if (options.length !== specifications.length) continue;
      const key = [...page, side].join(":");
      const group = measured.get(key) ?? [];
      group.push(options);
      measured.set(key, group);
      if (group.length === specifications.length) {
        selected = group.flatMap((station, i) => station[i] ?? []);
        break;
      }
    }
    if (selected) break;
  }
  assert(selected?.length === 3, "Three separate native footprints have to fit on one actual page");
  const plain = selected[2];
  assert(plain);
  const page = plain.measured.source.page;
  expect(selected.every(({ measured: m }) => m.source.page.join(":") === page.join(":"))).toBe(
    true,
  );

  const issue = async (world: WorldJournal, name: string, input: FixtureCommand) => {
    const command = canonicalJson(placeSidewalkFixtureDraft(world.head(), id(name), input));
    const review = await reviewSidewalkFixtures(world, command, signal);
    return { command, review };
  };
  const apply = async (name: string, list: readonly Choice[]) => {
    const target = WorldJournal.recover(genesis, structuredClone(source));
    const { command, review } = await issue(target, name, {
      bounds: enclosing(list),
      placements: list.map(({ placement }) => placement),
    });
    assert(review, "Actual independent F11 review refused " + name);
    const result = await host.handle(target, command, signal, review);
    assert(result.kind === "Committed", canonicalJson(result));
    const saved = target.captureRootCheckpoint();
    expect(saved.batches[0]).toStrictEqual(source.batches[0]);
    const cold = await continueSaved(saved);
    const reconstructed = await restoreSidewalkFixtures(cold.journal, signal);
    assert(reconstructed);
    return { saved, cold, reconstructed };
  };
  const list = selected;
  const single = await apply("plain-clock", [plain]);
  const other = await apply("mixed-native", [...list].reverse());
  expect(single.reconstructed).toHaveLength(1);
  expect(other.reconstructed).toHaveLength(3);
  expect(other.saved.batches[1]?.events.map(({ kind }) => kind)).toEqual([
    "Entity.Genesis",
    "Asset.Bind",
    "Entity.Genesis",
    "Asset.Bind",
    "Entity.Genesis",
    "Asset.Bind",
  ]);
  const plainClock = single.reconstructed[0];
  const mixedClock = other.reconstructed.find(
    ({ asset }) => asset.recipe.outputType === "civic-fixtures:Clock",
  );
  assert(plainClock && mixedClock);
  expect(plainClock.asset.pose).toEqual(mixedClock.asset.pose);
  expect(plainClock.measured.native.near.geometry).toEqual(
    mixedClock.measured.native.near.geometry,
  );
  expect(plainClock.measured.native.far.geometry).toEqual(mixedClock.measured.native.far.geometry);
  const plant = other.reconstructed.find(
    ({ asset }) => asset.recipe.outputType === specifications[0].output,
  );
  assert(plant);
  const ids = new Set(other.reconstructed.map(({ asset }) => asset.owner));
  expect(ids.size).toBe(3);
  expect(new Set(other.reconstructed.map(({ asset }) => asset.recipe.outputType))).toEqual(
    new Set(specifications.map(({ output }) => output)),
  );
  expect(other.reconstructed.reduce((n, row) => n + row.chargedBytes, 0)).toBeLessThan(
    plain.allowance,
  );
  for (const { asset, measured: m } of other.reconstructed) {
    expect(canonicalJson(other.cold.journal.read().asset(asset.owner))).toBe(canonicalJson(asset));
    expect(m.widthM).toBe(1.18);
  }
  const noWrites = WorldJournal.recover(genesis, structuredClone(source));
  const valid = list.map(({ placement }) => placement);
  const first = valid[0];
  assert(first);
  const scope = enclosing(list);
  const second = valid[1];
  assert(second);
  const overlap = [first, { ...first, role: parseLocalId("competing-bed", "") }, second];
  expect(
    (await issue(noWrites, "overlapping-claims", { bounds: scope, placements: overlap })).review,
  ).toBeUndefined();
  expect(
    (
      await issue(noWrites, "needs-more-public-width", {
        bounds: scope,
        placements: [{ ...first, clearWidthMm: 1181 }, ...valid.slice(1)],
      })
    ).review,
  ).toBeUndefined();
  expect(
    (
      await issue(noWrites, "pad-too-small", {
        bounds: scope,
        placements: [{ ...first, verge: { widthMm: 200, gapMm: 20 } }, ...valid.slice(1)],
      })
    ).review,
  ).toBeUndefined();
  const shortened: Box = {
    min: scope.min,
    max: [(scope.min[0] + scope.max[0]) / 2, scope.max[1], scope.max[2]],
  };
  expect(
    (await issue(noWrites, "outside-author-scope", { bounds: shortened, placements: valid }))
      .review,
  ).toBeUndefined();
  expect(noWrites.captureRootCheckpoint()).toStrictEqual(source);

  const snapshot = other.cold.journal.snapshot();
  const projected = await readPlayerSiteCompanions(
    other.cold.capability,
    other.cold.journal,
    signal,
  );
  assert(projected);
  expect(new Set(projected.members.map(({ asset }) => asset.owner))).toEqual(ids);
  const signed = planCompanionField(projected, kit);
  assert(signed.kind === "Planned");
  const radius = (frontierSide * plan.cellSize) / 2;
  const near = buildFrontierBlock(signed, page).geometry;
  assert(near);
  // Both fixture tiers are checked against the same independently verified
  // terrain collision. A distant draw does not replace its ground.
  const native = await readSiteSurfaces(
    near,
    { cellSize: plan.cellSize, size: frontierSide, placed: [] },
    signal,
  );
  assert(native);
  for (const tier of ["near", "far"] as const) {
    const original = buildFrontierBlock(signed, page, tier).geometry;
    assert(original);
    const prepared = await prepareCompanionPage(signed, page, original, plain.allowance, signal);
    assert(prepared);
    expect(await prepared.verify()).toBe(true);
    expect(
      new Set(prepared.display.flatMap(({ parts }) => parts.map(({ owner }) => owner))),
    ).toEqual(ids);
    expect(
      prepared.display.some(({ parts }) =>
        parts.some(({ owner, part }) => owner === plant.asset.owner && part.includes("plant.")),
      ),
    ).toBe(true);
    const supports: { owner: DurableId; point: Vec3 }[] = prepared.contacts.map(
      ({ owner, contact }) => ({
        owner,
        point: solidTop(contact.positions, contact.indices),
      }),
    );
    await withNativeContacts(
      {
        frame: plant.asset.frame,
        covered: { min: [-radius, -64, -radius], max: [radius, 256, radius] },
        bodies: [
          ...native.contacts.map((contact) => ({ owner: projected.source, contact })),
          ...prepared.contacts,
        ],
        profile: { radius: 0.24, height: 2, maxDistance: 30, endpointError: 1e-5 },
      },
      ({ ray, sweep }, { scene }) => {
        const materials = new Map<string, PBRMaterial>();
        for (const batch of prepared.display) {
          let mat = materials.get(batch.material);
          if (!mat) {
            mat = new PBRMaterial(batch.material, scene);
            materials.set(batch.material, mat);
          }
          const model = new Mesh("retained-world-stock", scene);
          upload(model, batch, mat);
          expect(model.getTotalIndices()).toBe(batch.indices.length);
        }
        for (const { owner, point } of supports)
          expect(ray(up(point, 0.13), up(point, -0.08))).toMatchObject({ kind: "Hit", owner });
        // Continuously inspect both public passages across all three
        // addresses, including the connecting native sections between claims.
        for (const side of ["passage", "oppositePassage"] as const) {
          const axis = frame.axis === 0 ? 0 : 2;
          const ends = other.reconstructed
            .flatMap(({ measured: m }) => m[side] ?? [])
            .sort((a, b) => a[axis] - b[axis]);
          const [a, b] = [ends[0], ends.at(-1)];
          assert(a && b);
          expect(sweep(up(a, 1.24), up(b, 1.24))).toMatchObject({ kind: "Clear" });
          expect(sweep(up(b, 1.24), up(a, 1.24))).toMatchObject({ kind: "Clear" });
          for (let i = 0; i <= 32; i++) {
            const at = (axis: 0 | 1 | 2) => a[axis] + ((b[axis] - a[axis]) * i) / 32;
            const point: Vec3 = [at(0), at(1), at(2)];
            const contact = ray(up(point, 0.12), up(point, -0.04));
            expect(contact).toMatchObject({ kind: "Hit", owner: projected.source });
            if (contact.kind === "Hit") expect(contact.position[1]).toBeCloseTo(point[1], 3);
          }
        }
      },
    );
  }
  expect(other.cold.journal.snapshot()).toStrictEqual(snapshot);
  expect(survey.captureRootCheckpoint()).toStrictEqual(source);
}, 65_000);
