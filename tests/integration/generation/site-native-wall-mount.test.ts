import { assert, expect, it } from "vitest";
import {
  applyPose,
  sealAssetRecipe,
  type LocalPose,
  type PreparedAsset,
  type VerticalMountCandidate,
} from "@scenurgy/asset-sdk";
import { fitDwelling } from "@scenurgy/buildings-pack/fit-out";
import { canonicalJson, parseDurableId, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import { tabletopFurniture } from "@scenurgy/furniture-pack/site-tabletop";
import { InstalledLayoutRegistry, measureVerticalMount } from "@scenurgy/generation";
import {
  nativeSconceMountStock,
  nativeSconceSeatStock,
  prepareWallSconceSeat,
  prepareWallSconceMount,
  wallSconceMountMaterializer,
} from "@scenurgy/indoor-props-pack/wall-sconce-mount";
import { partitions } from "@scenurgy/levels-pack/fit-out";
import {
  inspectSiteWallMount,
  inspectSeatedSiteWall,
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteLayoutCapability,
  type SiteWallMountDemand,
  type SiteWallSeatDemand,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal, type WorldGenesis } from "@scenurgy/world";
import { captureTriangles } from "../../../apps/client/perception/geometry";
import { intersect } from "../../../apps/client/perception/intersections";

const key = (v: string) => parseDurableId(v, "");
const signal = new AbortController().signal;
const installed = installSiteProviders([
  fitDwelling(partitions),
  tabletopFurniture,
  nativeSconceMountStock,
]);
const installedSeat = installSiteProviders([
  fitDwelling(partitions),
  tabletopFurniture,
  nativeSconceSeatStock,
]);
const short = {
  size: 0.86,
  plateWidth: 97,
  plateHeight: 203,
  reach: 113,
  branches: 1,
  shade: 37,
  rise: 143,
  brightness: 0,
  paint: 0x49453a,
};
const broad = {
  size: 1.18,
  plateWidth: 279,
  plateHeight: 305,
  reach: 219,
  branches: 4,
  spacing: 142,
  shade: 44,
  rise: 208,
  brightness: 1.17,
  lightColor: 0x86bbe5,
};

/** @returns The ordinary World at its exact first durable fitted interior,
 * before any unauthorised wall or lighting recipient could exist. */
async function fixture(seated = false) {
  const kit = await (seated ? installedSeat : installed);
  const pin = kit.metadata.packPin("wall-fixtures");
  assert(pin);
  const root: WorldGenesis = {
    world: key("workshop:retained-wall"),
    timeline: key("workshop:main"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed("813113"),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const world = new WorldJournal(root);
  const native = await new InstalledLayoutRegistry([siteLayoutCapability(kit)]).handle(
    world,
    canonicalJson(
      siteDraft(root, {
        size: 23,
        cellSize: 2.4,
        relief: 0.06,
        vegetation: 0,
        rivers: 0,
        lakes: 0,
        style: { period: 0.69, richness: 0.57, hue: 177 },
        samples: [],
        items: [
          {
            id: "fitted",
            form: "built:Housing",
            uses: ["built:use.Habitable"],
            pin: [8, 11],
            floors: 1,
          },
          { id: "bench", form: "furnish:Counter" },
        ],
        links: [{ from: "fitted", to: "bench", kind: "servedBy" }],
      }),
    ),
    signal,
  );
  assert(native.kind === "Committed", canonicalJson(native));
  const home = world.read().asset(key("site:fitted"));
  assert(home);
  expect(home.recipe.outputType).toBe("built:OpenHouse");
  const demand: SiteWallMountDemand = {
    owner: home.owner,
    part: "front.f0.pier0.wall",
    // Explicit interior face of the left native pier, not an AABB or
    // receiver-derived guess. The original lot itself is turned south.
    origin: [-5.28, 1.67, 6.443999767303467],
    turn: 2,
    scope: { frame: home.frame, min: [0, 0, 0], max: [55, 8, 55] },
    keepClear: [{ min: [-0.24, -0.75, 0.55], max: [-0.06, 0.1, 0.9] }],
  };
  return { world, root, kit, pin, home, demand };
}

it("observes two real native sconce mounts on an authenticated wall without publishing an owner or a scene light", async () => {
  const { world, root, kit, pin, home, demand } = await fixture();
  const before = world.captureRootCheckpoint();
  const recovered = WorldJournal.recover(root, structuredClone(before));
  expect(
    (await restoreSite(recovered, undefined, kit)).plan.placed.find((p) => p.id === "fitted")?.turn,
  ).toBe(2);
  for (const [edits, request] of [
    [short, demand],
    [broad, { ...demand, part: "front.f0.pier2.wall", origin: [1.69, 1.72, demand.origin[2]] }],
  ] as const) {
    const plate = await prepareWallSconceMount(pin, kit.metadata.lock, edits);
    const native = await measureVerticalMount(plate, signal);
    assert(native.kind === "Witness", canonicalJson(native));
    expect(native.part).toBe("plate.back");
    expect(native.centre[2]).toBeCloseTo(edits.size * -0.0085, 8);
    expect(native.body.min[2]).toBe(0);
    const mounted = await inspectSiteWallMount(world, kit, request, plate, { signal });
    assert(mounted.kind === "Witness", canonicalJson(mounted));
    expect(mounted).toMatchObject({
      source: home.owner,
      sourceDigest: home.recipe.digest,
      revision: 1,
      part: request.part,
      recipe: plate.recipe.digest,
      turn: 0,
    });
    expect(mounted.thickness).toBeCloseTo(0.24, 5);
    expect(mounted.body.min[2]).toBe(mounted.plane[2]);
    expect(mounted.body.max[2]).toBeGreaterThan(mounted.plane[2]);
    expect(mounted.keepClear[0]?.min[2]).toBeGreaterThan(mounted.body.max[2]);
    expect(await inspectSiteWallMount(recovered, kit, request, plate, { signal })).toEqual(mounted);
    expect(await inspectSiteWallMount(world, kit, request, plate, { signal, maxWork: 1 })).toEqual({
      kind: "Unresolved",
      reason: "BudgetExceeded",
    });
  }
  expect(world.captureRootCheckpoint()).toEqual(before);
  expect(recovered.captureRootCheckpoint()).toEqual(before);
}, 45_000);

it("refuses actual glazing, a doorway, displaced backing, near-only plates and obstructed use volume", async () => {
  const { world, kit, pin, demand } = await fixture();
  const before = world.captureRootCheckpoint(),
    observer = world.read();
  const plate = await prepareWallSconceMount(pin, kit.metadata.lock, short);
  for (const query of [
    // Coincident with the *actual solid glass* plane, not a nearby blank wall.
    { ...demand, part: "front.f0.window0.pane0r0.glass", origin: [-4.24, 1.2, 6.578000068664551] },
    // Open central doorway below the real lintel.
    { ...demand, part: "front.f0.header1.wall", origin: [0, 1.43, demand.origin[2]] },
    { ...demand, origin: [demand.origin[0], demand.origin[1], demand.origin[2] - 0.002] },
    { ...demand, keepClear: [{ min: [0.38, -0.4, 0.21], max: [0.65, 0.6, 0.55] }] },
  ] as const) {
    const result = await inspectSiteWallMount(world, kit, query, plate, { signal });
    expect(result, canonicalJson(query)).toMatchObject({
      kind: "Unresolved",
      reason: "RejectedAssignment",
    });
  }

  /** @param construction - A deliberately counterfeit same-namespace shape.
   * @returns Re-sealed data, still not an authentic geometric witness. */
  async function reseal(
    construction: PreparedAsset["construction"],
  ): Promise<VerticalMountCandidate> {
    const { digest: _old, ...kept } = plate.recipe;
    const recipe = await sealAssetRecipe({ ...kept, construction });
    expect(recipe.digest).not.toBe(_old);
    return {
      ...plate,
      recipe,
      near: { ...plate.near, recipe: recipe.digest },
      far: { ...plate.far, recipe: recipe.digest },
    };
  }
  const boxedOnly = await reseal({
    ...plate.recipe.construction,
    colliders: plate.recipe.construction.colliders.filter((r) => r.part !== "plate.back"),
  });
  expect(await measureVerticalMount(boxedOnly, signal)).toMatchObject({
    kind: "Refused",
    reason: "MissingContact",
  });

  const shifted = await reseal({
    ...plate.recipe.construction,
    attachments: plate.recipe.construction.attachments.map((r) => ({
      ...r,
      pose: {
        ...r.pose,
        position: [r.pose.position[0], r.pose.position[1], r.pose.position[2] + 0.003] as const,
      },
    })),
  });
  expect(await measureVerticalMount(shifted, signal)).toMatchObject({
    kind: "Refused",
    reason: "MissingContact",
  });

  const far = plate.far.geometry.map((batch) => {
    const plateSlots = batch.surfaces.filter((slot) => slot.slot === "plate.back");
    if (!plateSlots.length) return batch;
    const positions = batch.positions.slice();
    const vertices = new Set<number>();
    for (const { firstIndex, indexCount } of plateSlots)
      for (let i = firstIndex; i < firstIndex + indexCount; i++)
        vertices.add(Number(batch.indices[i]));
    for (const v of vertices) positions[v * 3 + 2] = Number(positions[v * 3 + 2]) + 0.004;
    return { ...batch, positions };
  });
  const nearOnly = { ...plate, far: { ...plate.far, geometry: far } };
  expect(await measureVerticalMount(nearOnly, signal)).toMatchObject({
    kind: "Refused",
    reason: "MissingContact",
  });
  for (const candidate of [boxedOnly, shifted, nearOnly]) {
    expect(await inspectSiteWallMount(world, kit, demand, candidate, { signal })).toMatchObject({
      kind: "Unresolved",
      reason: "RejectedAssignment",
    });
  }
  expect(world.read()).toBe(observer);
  expect(world.captureRootCheckpoint()).toEqual(before);
}, 45_000);

it("reopens exact native recipes and checks the asset origins and opaque indexed surfaces on opposed sidewalls", async () => {
  const { world, root, kit, pin, home, demand } = await fixture(true);
  const original = await installed;
  const oldPin = original.metadata.packPin("wall-fixtures");
  assert(oldPin);
  const old = await prepareWallSconceMount(oldPin, original.metadata.lock, short);
  const oldNative = await wallSconceMountMaterializer(oldPin, original.metadata.lock).reopen(
    old.recipe,
    signal,
  );
  assert(oldNative);
  expect((await measureVerticalMount(oldNative, signal)).kind).toBe("Witness");
  // The old wide, valid LOD1/2 rear seat actually falls over LOD0's bevel.
  expect(
    await measureVerticalMount(oldNative, signal, {
      reference: oldNative.reference,
      frame: home.frame,
    }),
  ).toEqual({
    kind: "Refused",
    reason: "MissingContact",
  });
  const checkpoint = world.captureRootCheckpoint();
  const recovered = WorldJournal.recover(root, structuredClone(checkpoint));
  const reader = wallSconceMountMaterializer(pin, kit.metadata.lock);
  const { world: id, timeline, catalog, revision, writerEpoch, commandCursor } = world.head();
  const before = { world: id, timeline, catalog, revision, writerEpoch, commandCursor };
  const positive: SiteWallSeatDemand[] = [];
  for (const [name, side, donorTurn, edits] of [
    ["left", -1, 1, short],
    ["right", 1, 3, broad],
  ] as const) {
    const recipe = (await prepareWallSconceSeat(pin, kit.metadata.lock, edits)).recipe;
    const material = await reader.reopen(recipe, signal);
    assert(material);
    const native = await measureVerticalMount(material, signal, {
      reference: material.reference,
      frame: home.frame,
    });
    assert(native.kind === "Witness", canonicalJson(native));

    // These are the actual native side-pier interior faces of the stored
    // doorway/webbed façade, picked before creating either recipient.
    const wall: SiteWallMountDemand = {
      ...demand,
      part: name + ".f0.pier0.wall",
      turn: donorTurn,
      origin: [side * 5.443999767303467, side === -1 ? 1.63 : 1.88, side * 6.04],
      keepClear: [{ min: [-0.16, -0.6, 0.65], max: [0.17, 0.06, 0.95] }],
    };
    const [x, y, z] = home.pose.position;
    // Stored building yaw = 180°; the two outward asset normals face
    // opposite directions in the common frame. The origin compensates the
    // real (negative) rear plate offset, not the asset's visual centre.
    const plane: Vec3 = [x - wall.origin[0], y + wall.origin[1], z - wall.origin[2]];
    const pose: LocalPose = {
      position: [
        plane[0] - side * native.centre[2],
        plane[1] - native.centre[1],
        plane[2] + side * native.centre[0],
      ],
      rotation: [0, side * Math.SQRT1_2, 0, Math.SQRT1_2],
    };
    const request: SiteWallSeatDemand = {
      version: 1,
      before,
      wall,
      sourceRecipe: home.recipe.digest,
      proposed: {
        schemaVersion: 1,
        owner: key("workshop:provisional." + name),
        frame: home.frame,
        pose,
        recipe,
      },
    };
    positive.push(request);
    const seated = await inspectSeatedSiteWall(world, kit, request, reader, { signal });
    if (seated.kind !== "Witness") throw Error(canonicalJson(seated));
    expect(seated.contact.plane).toEqual(plane);
    expect(seated.contact.thickness).toBeCloseTo(0.24, 5);
    expect(seated.contact.source).toBe(home.owner);
    expect(seated.contact.recipe).toBe(recipe.digest);
    expect(seated.proposed.owner).not.toBe(home.owner);
    expect(world.read().asset(seated.proposed.owner)).toBeUndefined();
    const portWorld = applyPose(native.centre, seated.proposed.pose);
    for (const axis of [0, 1, 2] as const) expect(portWorld[axis]).toBeCloseTo(plane[axis], 10);
    expect(seated.reference.level).toBe(0);
    expect(
      await inspectSeatedSiteWall(recovered, kit, structuredClone(request), reader, { signal }),
    ).toEqual(seated);

    // Isolated CPU facet evidence from the exact mounted recipient. Do not
    // grant complete World visibility or substitute the stock collider.
    const triangles = captureTriangles([
      {
        id: seated.proposed.owner,
        prepared: seated.prepared,
        built: seated.reference,
        pose: seated.proposed.pose,
        thinSheets: [],
      },
    ]);
    const ray = {
      origin: [
        plane[0] + side * 0.04,
        plane[1] + 0.013,
        plane[2] - side * ((0.4 * edits.size * edits.plateWidth) / 1000),
      ],
      direction: [-side, 0, 0],
      length: 0.05,
    } as const;
    const rear = triangles.flatMap((face) => {
      if (face.face.part !== "plate.back") return [];
      const hit = intersect(ray, face);
      return hit && !hit.uncertain && Math.abs(hit.distance - 0.04) < 1e-7 ? [hit] : [];
    });
    expect(
      rear.map(({ triangle }) => ({ face: triangle.face, response: triangle.response })),
    ).toContainEqual({
      face: { instance: seated.proposed.owner, part: "plate.back", slot: "plate.back" },
      response: { kind: "opaque" },
    });
  }
  const left = positive[0],
    right = positive[1];
  assert(left && right);
  const pose = left.proposed.pose;
  for (const [request, reason] of [
    [
      {
        ...left,
        proposed: { ...left.proposed, pose: { ...pose, rotation: right.proposed.pose.rotation } },
      },
      "RejectedAssignment",
    ],
    [{ ...left, wall: right.wall }, "RejectedAssignment"],
    [
      {
        ...left,
        proposed: { ...left.proposed, pose: { ...pose, rotation: [0, 0.5, 0, Math.sqrt(0.75)] } },
      },
      "RejectedAssignment",
    ],
    [
      {
        ...left,
        proposed: {
          ...left.proposed,
          pose: {
            ...pose,
            position: [pose.position[0] + 0.001, pose.position[1], pose.position[2]],
          },
        },
      },
      "RejectedAssignment",
    ],
    [{ ...left, proposed: { ...left.proposed, owner: home.owner } }, "IncompleteContext"],
    [
      { ...left, sourceRecipe: world.read().asset(key("site:bench"))?.recipe.digest ?? "" },
      "IncompleteContext",
    ],
    [
      { ...left, before: { ...left.before, commandCursor: left.before.commandCursor + 1 } },
      "Stale",
    ],
  ] as const) {
    expect(await inspectSeatedSiteWall(world, kit, request, reader, { signal })).toEqual({
      kind: "Unresolved",
      reason,
    });
  }
  // Same legitimate mounting orientation and exact rear datum, moved onto
  // the actual fitted divider where it would hit a real return lining.
  expect(
    await inspectSeatedSiteWall(
      world,
      kit,
      {
        ...left,
        wall: {
          ...left.wall,
          part: "left.f0.pier1.wall",
          origin: [left.wall.origin[0], left.wall.origin[1], -2.18],
        },
        proposed: {
          ...left.proposed,
          pose: {
            ...pose,
            position: [pose.position[0], pose.position[1], home.pose.position[2] + 2.18],
          },
        },
      },
      reader,
      { signal },
    ),
  ).toMatchObject({
    kind: "Unresolved",
    reason: "RejectedAssignment",
    obstruction: { owner: home.owner, part: "cell.core.face.0.return.0.0.lining.wall" },
  });
  // A valid hash and real rear seat do not excuse an enlarged whole-article
  // solid or let an untrusted reconstruction pretend to be native stock.
  const real = await reader.reopen(left.proposed.recipe, signal);
  assert(real);
  const { digest: oldDigest, ...payload } = real.recipe;
  const forged = await sealAssetRecipe({
    ...payload,
    construction: {
      ...real.recipe.construction,
      colliders: real.recipe.construction.colliders.map((c) =>
        c.response === "solid" && c.id === "envelope"
          ? {
              ...c,
              pose: {
                ...c.pose,
                position: [
                  c.pose.position[0],
                  c.pose.position[1],
                  c.pose.position[2] - 0.035,
                ] as const,
              },
            }
          : c,
      ),
    },
  });
  expect(forged.digest).not.toBe(oldDigest);
  const sameMeshes = {
    ...real,
    recipe: forged,
    near: { ...real.near, recipe: forged.digest },
    far: { ...real.far, recipe: forged.digest },
    reference: { ...real.reference, recipe: forged.digest },
  };
  expect((await measureVerticalMount(sameMeshes, signal)).kind).toBe("Witness");
  expect(
    await measureVerticalMount(sameMeshes, signal, {
      reference: sameMeshes.reference,
      frame: home.frame,
    }),
  ).toEqual({
    kind: "Refused",
    reason: "MissingContact",
  });
  expect(
    await inspectSeatedSiteWall(
      world,
      kit,
      {
        ...left,
        proposed: { ...left.proposed, recipe: forged },
      },
      reader,
      { signal },
    ),
  ).toEqual({ kind: "Unresolved", reason: "RejectedAssignment" });
  expect(world.captureRootCheckpoint()).toEqual(checkpoint);
  expect(recovered.captureRootCheckpoint()).toEqual(checkpoint);
}, 45_000);
