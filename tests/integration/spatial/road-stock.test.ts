import { expect, it } from "vitest";
import {
  applyPose,
  sealAssetRecipe,
  validateBuiltAsset,
  validatePreparedAsset,
} from "@scenurgy/asset-sdk";
import { canonicalHash, canonicalJson, loadCatalog, type Vec3 } from "@scenurgy/contracts";
import { sealMeshLayer } from "@scenurgy/generation";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import { occupiedAssetBounds } from "@scenurgy/world";
import {
  captureRoadChoice,
  recoverRoadChoice,
} from "@scenurgy/settlement-pack/transport/road-choice";
import {
  projectRoadStock,
  roadStockDigest,
  roadStockSymbols,
  type RoadStockMember,
} from "@scenurgy/settlement-pack/transport/road-stock";
import { withNativeContacts } from "../physics/native-contact-chamber";
import { crossing, member } from "./road-stock-crossing";

type Fixture = Awaited<ReturnType<typeof crossing>>;
type Layer = "geometry" | "collision";

/** @returns A test-owned, genuinely linked SDK envelope. This is not a writer grant. */
async function edition() {
  const manifest = {
    namespace: "roads",
    version: "1.0.0",
    schemaVersion: 1,
    dependencies: [],
    symbols: [
      { id: "roads:survey", kind: "setting", label: "Local road survey" },
      ...roadStockSymbols,
    ],
  };
  const pin = {
    namespace: manifest.namespace,
    version: manifest.version,
    digest: await canonicalHash(manifest),
  };
  const source = new TextEncoder().encode(canonicalJson(manifest));
  const catalog = await loadCatalog([pin], { read: () => Promise.resolve(source) });
  return { catalog, packageDigest: pin.digest };
}

/** @param row - One projected stock owner. @param layer - Either independently indexed surface.
 * @returns Its actual frame coordinates. Restore the full SDK transform once
 * rather than assuming a centred page or measuring the producer's envelope. */
function placed(row: RoadStockMember, layer: Layer) {
  const { positions: local, indices } = row[layer];
  const positions = new Float32Array(local.length);
  for (let k = 0; k < local.length; k += 3)
    positions.set(
      applyPose([Number(local[k]), Number(local[k + 1]), Number(local[k + 2])], row.pose),
      k,
    );
  return { positions, indices };
}

/** @param meshes - Frame-space owner surfaces. @returns Extrema over referenced vertices only. */
function extents(...meshes: RouteMesh[]) {
  const axes = [0, 1, 2].map((axis) =>
    meshes.flatMap((m) => Array.from(m.indices, (i) => Number(m.positions[3 * i + axis]))),
  );
  return { min: axes.map((s) => Math.min(...s)), max: axes.map((s) => Math.max(...s)) };
}

/** @param scene - Registered district frame, not a camera-relative offset.
 * @param stock - Cold stock submitted to the native chamber at once.
 * No layer selector, claim or semantic annotation chooses the ray winner. */
async function probes(scene: Fixture, stock: readonly RoadStockMember[]) {
  const { frame, metres: at } = scene;
  for (const layer of ["geometry", "collision"] as const)
    await withNativeContacts(
      {
        frame,
        covered: { min: [-64, -16, -64], max: [64, 16, 64] },
        profile: { radius: 0.2, height: 2.6, maxDistance: 40, endpointError: 1e-5 },
        bodies: stock.map((row) => ({ owner: row.owner, contact: placed(row, layer) })),
      },
      ({ ray, sweep }) => {
        const face = (name: string, target: Vec3, from: Vec3, to: Vec3) => {
          const hit = ray(from, to);
          if (
            hit.kind !== "Hit" ||
            hit.owner !== member(name) ||
            hit.position.some((n, i) => Math.abs(n - Number(target[i])) > 0.001)
          )
            throw Error(JSON.stringify({ name, target, hit, layer }));
        };
        const floor = (name: string, x: number, y: number, z: number) => {
          face(name, at(x, y, z), at(x, y + 0.18, z), at(x, y - 0.18, z));
        };
        // The same horizontal location has two walkable surfaces and a separate
        // overpass underside. The latter sits 625 mm above the ramp's AABB base.
        for (const d of [-1.1, 0, 1.1]) {
          for (let i = -21; i <= 21; i++) floor("cut", -14 + d, 0, i / 2);
          for (let i = -47; i <= -9; i++) floor("rise", i / 2, 5 + (i / 2 + 24) / 16, d);
          floor("plaza", 0, 6.25, d);
          floor("return", d, 6.25, 4.01);
          floor("plaza", d, 6.25, 3.99);
          face("rise", at(-14, 5.125, d), at(-14, 3.5, d), at(-14, 5.5, d));
          const a = at(-14 + d, 1.36, -10.5),
            b = at(-14 + d, 1.36, 10.5);
          expect(sweep(a, b).kind).toBe("Clear");
          expect(sweep(b, a).kind).toBe("Clear");
          expect(sweep(at(-23, 5.0625 + 1.36, d), at(-4, 6.25 + 1.36, d)).kind).toBe("Clear");
        }
        // An abutment fills the lateral half-width. The column necks do not:
        // a union/primitive box would return a 500 mm error on both columns.
        for (const [id, x, z] of [
          ["stem", -21, 0.5],
          ["spur", -7, 0.5],
          ["abutment", 0, 1],
        ] as const)
          face(id, at(x, 2.5, z), at(x, 2.5, 1.8), at(x, 2.5, 0));
      },
    );
}

it.each([false, true])(
  "round-trips independently registered bodies on both levels (turned: %s)",
  async (turned) => {
    const scene = await crossing(turned);
    const { choice, scope, receipt, request, survey } = scene;
    const warm = await projectRoadStock(choice, scope, receipt.digest);
    const choice2 = await recoverRoadChoice(
      canonicalJson(receipt.record),
      receipt.digest,
      request,
      scope,
      { ...survey, candidates: (...args) => [...survey.candidates(...args)].reverse() },
    );
    if (!choice2) throw Error("Lost measured district");
    const stock = await projectRoadStock(choice2, scope, receipt.digest);
    if (!stock) throw Error("Lost cold members");
    expect(stock).toEqual(warm);
    expect(stock.map((row) => row.owner)).toEqual(
      ["abutment", "cut", "plaza", "return", "rise", "spur", "stem"].map(member),
    );
    const { network } = choice.value;
    const foundations = [...choice.supports, ...choice.junctionSupports].flatMap(
      (c) => c.proof.bearings,
    );
    const { catalog, packageDigest } = await edition();
    const hashes = new Set<string>();
    for (const row of stock) {
      const { owner, frame, provider, outputType, pose, construction, geometry, collision } = row;
      const bearing = foundations.find((b) => b.stock.id === owner)?.stock;
      const original =
        bearing ??
        [...network.links, ...(network.junctions ?? [])].find((l) => l.id === owner)?.mesh;
      if (!original) throw Error("Invented stock");
      const kind = bearing ? "bearing" : owner === member("plaza") ? "junction" : "lane";
      expect(row.kind).toBe(kind);
      expect(provider).toBe("roads:build." + kind);
      expect(
        catalog.providersForType(outputType, { setting: "roads:survey" }).map((p) => p.id),
      ).toEqual([provider]);
      expect(outputType).toBe(
        bearing ? "roads:Bearing" : kind === "junction" ? "roads:Junction" : "roads:Lane",
      );
      expect(construction.roadStock).toMatchObject({
        choice: receipt.digest,
        member: owner,
        kind,
        version: 1,
      });
      hashes.add(construction.roadStock.partDigest);
      const recipe = await sealAssetRecipe({
        provider,
        outputType,
        catalog: catalog.lock,
        packageDigest,
        recipeVersion: 1,
        dependencyFingerprint: scope.intent,
        construction,
      });
      const prepared = validatePreparedAsset(recipe);
      const report = validateBuiltAsset(prepared, {
        schemaVersion: 1,
        recipe: recipe.digest,
        level: 0,
        geometry: [geometry],
      });
      expect(report.bounds).toEqual(row.bounds);
      expect(report.triangles).toBe(bearing ? 92 : 12);
      expect(report.bytes).toBe(bearing ? 4968 : 648);
      expect(occupiedAssetBounds({ schemaVersion: 1, owner, frame, pose, recipe })).toEqual(
        extents(original.geometry, original.collision),
      );
      expect(canonicalJson(recipe)).not.toMatch(
        /"(positions|indices|normals|stops|lanes|witness)":/u,
      );
      expect(canonicalJson(recipe).length).toBeLessThan(6144);
      const sealed = await sealMeshLayer({ geometry, collision });
      // Recreate the original durable v1 payload without calling the helper.
      // This catches both accidental schema changes and including a rider
      // (or the exported member's already-localized buffers) in its own hash.
      const { roadStock, ...asset } = construction;
      const frozen = await canonicalHash({
        choice: receipt.digest,
        version: bearing ? "settlement:road-bearing/v1" : "settlement:planar-road-deck/v1",
        binding: { owner, frame, kind, provider, outputType, pose },
        asset,
        mesh: sealed,
      });
      expect(roadStock.partDigest).toBe(frozen);
      expect(await roadStockDigest(receipt.digest, row, construction, sealed)).toBe(frozen);
      expect(construction.colliders).toMatchObject([
        {
          response: "solid",
          shape: { kind: "mesh", digest: await canonicalHash(sealed.collision) },
        },
      ]);
      expect(geometry.indices).not.toEqual(collision.indices);
      for (const stream of ["geometry", "collision"] as const) {
        const rebuilt = placed(row, stream);
        expect(rebuilt.positions).toEqual(original[stream].positions);
        expect(rebuilt.indices).toEqual(original[stream].indices);
        expect(row[stream].indices.buffer).not.toBe(original[stream].indices.buffer);
        expect(row[stream].positions.buffer).not.toBe(original[stream].positions.buffer);
      }
      if (bearing) {
        expect(construction.parts).toEqual(bearing.parts);
        expect(construction.slots).toEqual(bearing.slots);
        expect(
          construction.attachments.map((p) => ({
            ...p,
            pose: { ...p.pose, position: applyPose(p.pose.position, pose) },
          })),
        ).toEqual(bearing.attachments);
      }
    }
    expect(hashes.size).toBe(7);
    await probes(scene, stock);
  },
  20000,
);

it("keeps the retained pin, both indexed streams, material attribution and single-owner identities", async () => {
  const { choice, scope, receipt } = await crossing(false);
  const project = (candidate: Fixture["choice"]) =>
    projectRoadStock(candidate, scope, receipt.digest);
  const other = await crossing(true);
  expect(await projectRoadStock(other.choice, other.scope, receipt.digest)).toBeUndefined();
  expect(await projectRoadStock(choice, other.scope, receipt.digest)).toBeUndefined();
  const alias = await crossing(false, true);
  expect(await projectRoadStock(alias.choice, alias.scope, alias.receipt.digest)).toBeUndefined();

  for (const stream of ["geometry", "collision"] as const) {
    const lost = structuredClone(choice);
    const lower = lost.value.network.links.find((l) => l.id === member("cut"));
    if (!lower) throw Error("Missing lower route");
    // The upper route still covers the crossing. Corrupt only the lower
    // stream, preserving all its positions and exact six coordinate extrema.
    lower.mesh[stream].indices.fill(0, 0, 3);
    expect(await project(lost)).toBeUndefined();
  }
  // The existing root receipt pins the positions and index values, not
  // attribute partitions, index widths or the size of a retained backing
  // allocation. Exercise each mutation on an independent detached copy.
  for (const fault of ["normal", "slot", "width", "view"] as const) {
    const raw = structuredClone(choice);
    const support = raw.supports[0]?.proof.bearings[0]?.stock;
    const first = support?.geometry.surfaces[0],
      second = support?.geometry.surfaces[1];
    if (!support || !first || !second) throw Error("No raised structure");
    const { collision } = support;
    switch (fault) {
      case "normal":
        support.geometry.normals.fill(0, 0, 3);
        break;
      case "slot":
        Object.assign(first, { slot: second.slot });
        break;
      case "width":
        Object.assign(collision, { indices: new Uint32Array(collision.indices) });
        break;
      case "view": {
        const view = new Float32Array(collision.positions.length + 32768).subarray(32768);
        view.set(collision.positions);
        Object.assign(collision, { positions: view });
        break;
      }
    }
    expect((await captureRoadChoice(raw, scope))?.digest).toBe(receipt.digest);
    expect(await project(raw)).toBeUndefined();
  }

  const during = structuredClone(choice);
  const prior = project(during);
  during.value.network.links[0]?.mesh.collision.positions.fill(999);
  expect(await prior).toEqual(await project(choice));
  expect(await project(during)).toBeUndefined();
  const service = new AbortController();
  const waiting = projectRoadStock(choice, scope, receipt.digest, service.signal);
  service.abort();
  await expect(waiting).rejects.toThrow();
}, 20000);
