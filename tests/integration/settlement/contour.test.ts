import { surveyPigment } from "./survey-pigment";
import { expect, it } from "vitest";
import {
  solveSite,
  buildSiteGeometry,
  type SiteRequest,
  type SiteGeometry,
  type Cell,
} from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  planSiteFrontier,
  frontierPacketBytes,
  fitFrontierBlocks,
  frontierHeaderBytes,
  frontierSide,
} from "@scenurgy/settlement-pack/frontier";
import { frontierReply } from "../../../apps/client/compute/site/packet";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import {
  contourSitePack,
  plumeSitePack,
  runnelSitePack,
  beddedSitePack,
  shoulderSitePack,
  restoreSite,
  installSiteProviders,
  cavernSitePack,
  karstSitePack,
  cleftSitePack,
} from "@scenurgy/settlement-pack/specialists";
import { survey } from "./forest-work";
import { matchingFaces, substrate } from "./contour-measure";
import { natureBrief } from "../player/p20-nature-input";
import { withGalleryGround } from "./gallery-walk";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { fingerprint } from "./wet-rim";
import { walkDescent } from "./descent-walk";

// Unmodified 1.7 transferred streams, not just the old station records.
const archived = {
  737341: {
    near: "7a7917e3353ed6a02591bb94dcf4be91b46b871b9c50e306333d6ac3d902dfea:8231833e24ffe5629efa60e8877c144e7421a6b9935ed73a95f5e6a17161c0ab",
    far: "b1241d5a0f118bf82aa5695f4f7ef07d42c636bb50f86a5eba7c9bcd0f80c07d:c56b48a8b85bae91797d4d0517f0a3f727d5f026a581ce5140093747aade9c6b",
  },
  812439: {
    near: "8630fe9240acafeecc2ec32d2a54d3f72fba4e2739efdbc6d5b23ee48e1c738f:a667de37b7537914d0f8da28dcdb97e59b1bb38d292da72982110bda6d781f4b",
    far: "a9216ba93f632a63e1d4248b7e51f0051d2bcdce89c80185d76b4e857ec98d5d:12c9d800814f7e325b471c00fe92aa33dd26b93f07cbb94b8efdba6918f96216",
  },
};

it.each([
  [737341, 0.94, 4.57, 34.25],
  [812439, 0.52, 3.83, 28.4],
] as const)(
  "refines a real cold dry ridge at both LODs without moving any boundary or standing a tree in air, seed %i",
  async (seed, density, pitch, relief) => {
    const input = natureBrief(density, pitch, relief);
    const old = await survey(seed, input, plumeSitePack);
    const next = await survey(seed, input, contourSitePack);
    await expect(restoreSite(old.cold, undefined, next.kit)).rejects.toThrow(
      "Unsupported site edition",
    );
    expect(next.plan).toEqual(old.plan);
    for (const tier of ["near", "far"] as const) {
      const a = old[tier],
        b = next[tier];
      expect(surveyPigment(a.mesh)).toBe(archived[seed][tier]);
      expect(b.packets.length).toBe(a.packets.length);
      expect(b.draws).toBe(a.draws);
      expect(b.bytes).toBeLessThan(a.bytes);
      expect(b.wire).toBeLessThan(a.wire);
      expect(b.triangles).toBeGreaterThan(a.triangles);
      expect(b.triangles - a.triangles).toBeLessThan(a.triangles * 0.025);
    }
    // Index reuse pays for two more faces, not the same physical surface.
    expect(next.contact).not.toBe(old.contact);
    expect(next.charge).toBeLessThanOrEqual(old.charge);
    expect(next.near.bytes + next.charge).toBeLessThan(old.near.bytes + old.charge);
    const prior = substrate(old.near.mesh),
      near = substrate(next.near.mesh),
      far = substrate(next.far.mesh);
    expect(near.fixed).toBe(prior.fixed);
    expect(near.residual).toEqual(prior.residual);
    expect(near.area).toBeCloseTo(prior.area, 5);
    expect(near.ground).toBe(far.ground);
    const contact = next.surfaces.contacts.find((c) => c.owner === null);
    if (!contact) throw Error("Lost native ground");
    expect(matchingFaces(near, contact)).toBe(near.facets.length);
    let jitter = 0,
      worst = 0;
    for (const [id, a] of near.feet) {
      const b = far.feet.get(id),
        c = prior.feet.get(id);
      if (!b || !c) throw Error("Lost trunk");
      const y = near.at(a.x, a.z);
      if (y === undefined) throw Error("Unseated stem " + id);
      worst = Math.max(
        worst,
        Math.abs(y - a.y),
        Math.abs(y - b.y),
        Math.hypot(a.x - b.x, a.z - b.z),
        Math.hypot(a.x - c.x, a.z - c.z),
      );
      if (Math.abs(a.y - c.y) > 0.002) ++jitter;
    }
    expect(near.feet.size).toBeGreaterThan(250);
    expect(worst).toBeLessThan(0.00025);
    expect(jitter).toBeGreaterThan(25);
    const size = next.plan.size;
    const x = (25.5 - size / 2) * pitch,
      z = (3.5 - size / 2) * pitch;
    expect(near.at(x, z)).toBeCloseTo(0.93125 * relief, 4);
    // The sole displaced vertex per fan is the centre: each new facet
    // lies in one old plane, so the vertex bound holds over its interior.
    let peak = 0;
    for (const { a, b, c } of near.facets)
      for (const point of [a, b, c]) {
        const y = prior.at(point.x, point.z);
        if (y === undefined) throw Error("New dry ground beyond prior support");
        peak = Math.max(peak, Math.abs(y - point.y));
      }
    expect(peak).toBeGreaterThan(0.1);
    expect(peak).toBeLessThan(pitch * 0.19 + 0.0001);
    let mismatch = 0;
    // Find a material change independently using a ray against the previous
    // grade. On both halves of a lifted and lowered patch, the measured
    // triangle is opaque ground and the very same point catches a native ray.
    const seen = await withGalleryGround(next.plan, next.near.mesh, (ground, surfaces, scene) => {
      const ray = createSolidRayQuery(scene, () => ground.current(), 5, siteWalker.endpointError);
      let up = 0,
        down = 0;
      for (const { a, b, c } of near.facets) {
        const q = a
          .add(b)
          .add(c)
          .scale(1 / 3);
        const oldY = prior.at(q.x, q.z);
        if (oldY === undefined || Math.abs(q.y - oldY) < 0.08) continue;
        const rise = q.y > oldY;
        if (rise ? up === 16 : down === 16) continue;
        const from = [q.x, q.y + 0.055, q.z] as const,
          to = [q.x, q.y - 0.052, q.z] as const;
        const visible = surfaces.inspect(from, [0, -1, 0], 0.107);
        expect(visible?.part).toBe("ground");
        const hit = ray({ ...ground.current(), from, to });
        if (hit.kind !== "Hit") throw Error("Missing support");
        expect(hit.owner).toBe("survey:land");
        mismatch = Math.max(mismatch, Math.abs(hit.position[1] - q.y));
        expect(Math.abs(hit.distance - 0.055)).toBeLessThan(0.004);
        if (rise) ++up;
        else ++down;
        if (up === 16 && down === 16) break;
      }
      return up + down;
    });
    expect(seen).toBe(32);
    // The cooked native hits, unlike the exact contact input tested above,
    // are measured in metres under the same 4 mm budget as ray distance.
    expect(mismatch).toBeLessThan(0.004);
  },
  45000,
);

it.each([
  { current: contourSitePack, previous: plumeSitePack },
  { current: runnelSitePack, previous: shoulderSitePack },
  { current: beddedSitePack, previous: runnelSitePack },
] as const)(
  "keeps the dry cave throat open, including the actual return walk in $current.version",
  async ({ current: alternate, previous: baseline }) => {
    const next = await survey(
      88031,
      {
        size: 24,
        cellSize: 4,
        relief: 21,
        vegetation: 0.32,
        rivers: 1,
        lakes: 0,
        style: { period: 0.37, hue: 77, richness: 0.65 },
        items: [{ id: "deep", form: "rift:NarrowDescent" }],
        samples: [],
        links: [],
      },
      alternate,
      [cavernSitePack, karstSitePack, cleftSitePack],
    );
    const prior = await installSiteProviders([
      baseline,
      cavernSitePack,
      karstSitePack,
      cleftSitePack,
    ]);
    const old = buildSiteGeometry(next.plan, "near", 0, next.plan.size, undefined, prior.stock);
    const direct = buildSiteGeometry(
      next.plan,
      "near",
      0,
      next.plan.size,
      undefined,
      next.kit.stock,
    );
    expect(substrate(direct).fixed).toBe(substrate(old).fixed);
    if (alternate === beddedSitePack) expect(substrate(direct).ground).toBe(substrate(old).ground);
    else expect(substrate(direct).ground).not.toBe(substrate(old).ground);
    expect(
      await walkDescent(next.plan, next.near.mesh, {
        fallMm: 4500,
        gradePermille: 205,
        bank: "either",
        throatMm: 4850,
        talus: 38,
      }),
    ).toBeGreaterThan(1000);
  },
  30000,
);

it("seals the contour pressure rather than trusting an uncatalogued render switch", async () => {
  const proposal = contourSitePack.landscape;
  if (!proposal) throw Error("No contour installation");
  const fresh = (contour: number) =>
    installSiteProviders([{ ...contourSitePack, landscape: { ...proposal, contour } }]);
  for (const value of [NaN, Infinity, -0.1, 1.05])
    await expect(fresh(value)).rejects.toThrow("Invalid site terrain contract");
  const full = await fresh(1),
    mid = await fresh(0.49),
    zero = await fresh(0);
  expect(full.metadata.lock).not.toBe(mid.metadata.lock);
  const solved = solveSite(input, { stock: full.stock });
  if (solved.kind !== "Witness") throw Error("Lost dry ground");
  const project = (kit: typeof full) =>
    buildSiteGeometry(solved.plan, "near", 0, input.size, undefined, kit.stock);
  const base = project(zero);
  expect(fingerprint(base)).toBe(fingerprint(project(await installSiteProviders([plumeSitePack]))));
  const prior = substrate(base),
    partial = substrate(project(mid)),
    after = substrate(project(full));
  let checked = 0;
  for (const { c } of after.facets) {
    const y = prior.at(c.x, c.z);
    if (y === undefined || Math.abs(c.y - y) < 0.02) continue;
    expect(partial.at(c.x, c.z)).toBeCloseTo(y + 0.49 * (c.y - y), 4);
    checked++;
  }
  expect(checked).toBeGreaterThan(20);
});

const input: SiteRequest = {
  size: 22,
  cellSize: 3.25,
  relief: 36.7,
  vegetation: 0.73,
  seed: 6119033,
  style: { period: 0.31, richness: 0.7, hue: 58 },
  rivers: 0,
  lakes: 0,
  items: [],
  links: [],
  samples: [],
};

/** @param mesh - Independent signed read. @param side - Coordinate axis.
 * @param last - High versus low station line. @returns All attributes on
 * that edge, excluding just the local coordinate perpendicular to it. */
function line(mesh: SiteGeometry, side: 0 | 2, last: boolean) {
  const skin = new Set<string>();
  const edge = (((last ? 1 : -1) * frontierSide) / 2 + 0.5) * mesh.coverage.cellSize;
  for (const b of mesh.batches)
    for (const p of b.parts) {
      if (p.owner || p.part !== "ground") continue;
      for (let k = 3 * p.firstFace; k < 3 * (p.firstFace + p.faceCount); k++) {
        const i = Number(b.indices[k]);
        if (b.positions[i * 3 + side] !== edge) continue;
        skin.add(
          [
            b.positions[3 * i + 2 - side],
            b.positions[3 * i + 1],
            ...b.normals.subarray(i * 3, i * 3 + 3),
            ...b.colors.subarray(i * 4, i * 4 + 4),
          ].join(","),
        );
      }
    }
  return skin;
}

it("recovers distant crossed block edges in either arrival order with the same metre support and pigment", async () => {
  const active = await installSiteProviders([contourSitePack]),
    prior = await installSiteProviders([plumeSitePack]);
  const result = solveSite(input, { stock: active.stock });
  if (result.kind !== "Witness") throw Error("Missing signed origin");
  const source = planSiteFrontier(input, result.plan, active.stock),
    archive = planSiteFrontier(input, result.plan, prior.stock);
  if (source.kind !== "Planned" || archive.kind !== "Planned") throw Error("Unverified surface");
  const signal = new AbortController().signal;
  const ceiling = 1536 * 1024;
  const read = (cell: Cell) => {
    const [block] = fitFrontierBlocks(source, [cell], ceiling - frontierHeaderBytes, signal) ?? [];
    if (!block) throw Error("Signed block overflow");
    const mesh = frontierReply(block, source, cell, ceiling).geometry;
    if (!mesh) throw Error("Missing signed substrate");
    return mesh;
  };
  const pitch = input.cellSize,
    extent = frontierSide * pitch;
  const at = (x: number, z: number): Cell => [-71_875_123 + x, 432_107_912 + z];
  const halves = new Map<string, string>();
  const range = [];
  let gained = 0,
    peak = 0,
    checked = 0,
    shared = 0;
  for (let z = 0; z < 3; z++)
    for (let x = 0; x < 3; x++) {
      const cell = at(x, z),
        mesh = read(cell);
      halves.set(cell.join(":"), fingerprint(mesh));
      const old = buildFrontierBlock(archive, cell).geometry,
        far = buildFrontierBlock(source, cell, "far").geometry;
      if (!old || !far) throw Error("Missing signed witness");
      const near = substrate(mesh, x * extent, z * extent),
        then = substrate(old, x * extent, z * extent);
      expect(near.residual).toEqual(then.residual);
      expect(near.ground).toBe(substrate(far).ground);
      gained += near.facets.length - then.facets.length;
      const support = await readSiteSurfaces(
        mesh,
        { size: frontierSide, cellSize: pitch, placed: [] },
        signal,
      );
      if (!support) throw Error("No signed contacts");
      const native = support.contacts.reduce(
        (v, c) => v + c.positions.byteLength + c.indices.byteLength,
        0,
      );
      const paid = frontierPacketBytes(mesh) + native;
      expect(paid).toBeLessThanOrEqual(ceiling);
      peak = Math.max(peak, paid);
      range.push({ mesh, near, x, z });
    }
  for (const { mesh, near, x, z } of [...range].reverse()) {
    const cell = at(x, z);
    expect(fingerprint(read(cell))).toBe(halves.get(cell.join(":")));
    for (const axis of [0, 2] as const) {
      const pair = range.find(
        (m) => m.x === x + Number(axis === 0) && m.z === z + Number(axis === 2),
      );
      if (!pair) continue;
      const seam = line(mesh, axis, true);
      expect(seam.size).toBe(9);
      expect(seam).toEqual(line(pair.mesh, axis, false));
      shared++;
    }
    // The first row and column of a page may root on its neighbour's
    // final triangle. Check every such occurrence on complete pages.
    if (x > 0 && z > 0)
      for (const a of near.feet.values()) {
        const y = range.map(({ near }) => near.at(a.x, a.z)).find((v) => v !== undefined);
        if (y === undefined) throw Error("Uncovered remote collar");
        if (Math.abs(y - a.y) > 0.00025) throw Error("Remote collar missed the actual ground");
        checked++;
      }
  }
  expect(peak).toBeLessThan(ceiling);
  expect(shared).toBe(12);
  expect(checked).toBeGreaterThan(25);
  expect(gained).toBeGreaterThan(0);
}, 20000);

it("holds measured ramps, decks and water edges fixed across a new pitch and a required crossing", async () => {
  const current = await installSiteProviders([contourSitePack]),
    prior = await installSiteProviders([plumeSitePack]);
  const request: SiteRequest = {
    ...input,
    cellSize: 4.119,
    seed: 303115,
    relief: 21,
    rivers: 1,
    features: [
      {
        id: "ford",
        kind: "river",
        crossing: true,
        allowedCells: Array.from({ length: input.size ** 2 }, (_, i) => i),
      },
    ],
  };
  const result = solveSite(request, { stock: current.stock });
  if (result.kind !== "Witness") throw Error("Missing crossing");
  const { plan } = result;
  expect(plan.tiles.some((t) => t.bridge && t.road && t.water)).toBe(true);
  for (const tier of ["near", "far"] as const) {
    const read = (kit: typeof current) =>
      substrate(buildSiteGeometry(plan, tier, 0, request.size, undefined, kit.stock));
    const a = read(prior),
      b = read(current);
    expect(b.ground).not.toBe(a.ground);
    expect(b.fixed).toBe(a.fixed);
    expect(b.residual).toEqual(a.residual);
  }
}, 15000);
