import { assetRecipeLimits, sealAssetRecipe, validatePreparedAsset } from "@scenurgy/asset-sdk";
import type {
  AssetConstruction,
  AssetPart,
  AttachmentPort,
  ColliderRecipe,
  GalleryMesh,
  GalleryModel,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import { canonicalHash, canonicalJson, parseLocalId } from "@scenurgy/contracts";
import type { GenerationIR, GenerationDraft, LocalId, Vec3 } from "@scenurgy/contracts";
import type { MechanismOutput } from "@scenurgy/asset-sdk/mechanisms";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import type { WorldHead } from "@scenurgy/world";
import { planLevel } from "../plan/search";
import type { LevelIntent } from "../plan/spec";
import { limits } from "../plan/spec";
import { address, fingerprint, levelModel, sockets, staticPose } from "../shell/assembly";
import { inspectionGrain } from "../shell/surface";
import { resolveLevelSeed } from "./input";
import { gateInventory } from "./interactions";
import { levelsEdition, levelsIds, levelsScope, levelsWorldForCatalog } from "./catalog";

type Birth = Pick<
  WorldHead,
  "world" | "timeline" | "catalog" | "seed" | "revision" | "writerEpoch" | "nextSequence"
>;
/** Provisional whole-building worker. Its result is always independently
 * checked against the pinned compiler or an already verified birth digest. */
export type LevelsMaterializer = (
  values: GalleryValues,
  signal: AbortSignal,
) => Promise<GalleryModel>;

/** @param ir - Admitted command. @param layout - Unchanged hard operand.
 * @returns Minimal retained source. A replay must preserve original seed
 * presence, constraint spelling and host identity even on a new timeline. */
function retain(ir: GenerationIR, layout: LevelIntent) {
  const role = ir.entities[0],
    constraint = ir.constraints[0];
  if (!role || !constraint) throw new TypeError("Missing architectural command");
  const command: GenerationDraft = {
    schemaVersion: 1,
    op: ir.op,
    world: ir.world,
    timeline: ir.timeline,
    commandId: ir.commandId,
    catalog: ir.catalog,
    ...(ir.seed === undefined ? {} : { seed: ir.seed }),
    expectedRevision: 0,
    context: ir.context,
    scope: { ...ir.scope, unit: "m" },
    commit: ir.commit,
    entities: [{ id: role.id, type: role.type, reuse: "new" }],
    constraints: [
      {
        id: constraint.id,
        op: levelsIds.operation,
        strength: "hard",
        args: [{ ref: role.id }, canonicalJson(layout, limits)],
      },
    ],
  };
  return canonicalJson(command);
}

/** @param array - Worker-owned typed view. @returns Hash of exactly its
 * visible bytes, not an arbitrary larger backing store or metadata count. */
function digest(array: Float32Array | Uint16Array | Uint32Array) {
  if (!(array.buffer instanceof ArrayBuffer)) throw new TypeError("Shared level storage");
  return fingerprint(new Uint8Array(array.buffer, array.byteOffset, array.byteLength));
}

/** Full-sized, conservative oriented boxes of actual rigid plates. A sliding
 * iris has wedge leaves; a bounding box would obstruct its open aperture.
 * Those wedges, and purely visual fittings, are not advertised as contact. */
function leafBounds(
  plan: ReturnType<typeof planLevel>,
  outputs: ReadonlyMap<string, MechanismOutput>,
) {
  const bounds = new Map<
    string,
    {
      readonly yaw: number;
      readonly lo: [number, number, number];
      readonly hi: [number, number, number];
    }
  >();
  for (const run of plan.links) {
    if (run.door === "none" || run.door === "iris") continue;
    const owner = address(run) + ".door." + run.door + ".leaf";
    for (const part of run.door === "split" ? [owner + ".left", owner + ".right"] : [owner]) {
      const output = outputs.get(part);
      if (!output) continue;
      // +Y capsule convention is opposite Levels' +X-to-+Z heading.
      const yaw = run.a.yaw - (run.open && output.kind === "hinge" ? output.radians : 0);
      bounds.set(part, {
        yaw,
        lo: [Infinity, Infinity, Infinity],
        hi: [-Infinity, -Infinity, -Infinity],
      });
    }
  }
  return bounds;
}

/** @param plan - Spatial assignment chosen from the exact demand.
 * @param model - Indexed output at the installed sampling level.
 * @param signal - Abort fence. @returns Compact construction and independent
 * evidence. Reconstruct collision faces by their stable stream offsets
 * rather than by material order. Every contact vertex must actually occur
 * in a visible structural face. This path does not consume Gallery facts. */
async function survey(
  plan: ReturnType<typeof planLevel>,
  model: GalleryModel,
  signal: AbortSignal,
  interactive: boolean,
) {
  const batches = new Map<string, GalleryMesh[]>(),
    parts: AssetPart[] = [],
    colliders: ColliderRecipe[] = [],
    attachments: AttachmentPort[] = [];
  const measurements = [];
  const manifest = interactive ? model.mechanisms : undefined;
  // A perfectly well-formed worker response can still describe another
  // aperture or omit one. Reject before committing any contact inventory.
  if (
    interactive &&
    canonicalJson(manifest ?? null, assetRecipeLimits) !==
      canonicalJson(gateInventory(plan) ?? null, assetRecipeLimits)
  ) {
    throw new RangeError("Gate inventory disagrees with installed apertures");
  }
  const moving = new Map(
    manifest?.controls.flatMap((control) =>
      control.outputs.map((output) => [output.part, output] as const),
    ),
  );
  const leafBoxes = leafBounds(plan, moving);
  const staticContacts: { part: LocalId; triangles: Float32Array<ArrayBuffer> }[] = [];
  const movingColliders: ColliderRecipe[] = [];
  const observedMoving = new Map<string, string>();
  let triangles = 0,
    bytes = 0;
  const min: [number, number, number] = [Infinity, Infinity, Infinity],
    max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  if (
    !Array.isArray(model.meshes) ||
    !model.meshes.length ||
    model.meshes.length > levelsEdition.maxModules * 16
  )
    throw new RangeError("Invalid level draw budget");
  for (const m of model.meshes as readonly GalleryMesh[]) {
    if (
      !(m.positions instanceof Float32Array) ||
      !(m.normals instanceof Float32Array) ||
      !(m.indices instanceof Uint16Array || m.indices instanceof Uint32Array) ||
      m.positions.length !== m.normals.length ||
      m.indices.length === 0 ||
      m.indices.length % 3 !== 0 ||
      m.positions.length !== m.indices.length * 3 ||
      !Array.isArray(m.surfaces) ||
      m.surfaces.length > m.indices.length / 3
    )
      throw new TypeError("Invalid level buffer");
    triangles += m.indices.length / 3;
    bytes += m.positions.byteLength + m.normals.byteLength + m.indices.byteLength;
    if (triangles > levelsEdition.maxTriangles || bytes > levelsEdition.maxBytes)
      throw new RangeError("Level mesh budget exceeded");
    const row = batches.get(m.part) ?? [];
    row.push(m);
    batches.set(m.part, row);
  }
  for (const module of [...plan.rooms, ...plan.links]) {
    signal.throwIfAborted();
    const key = address(module),
      id = parseLocalId(key, "");
    const draws = batches.get(key);
    if (!draws?.length) throw new RangeError("Unmaterialized level member");
    batches.delete(key);
    const count = draws.reduce((sum, d) => sum + d.indices.length / 3, 0);
    const physical = new Float32Array(count * 9),
      occupied = new Uint8Array(count);
    let contactFaces = 0;
    const surfaces = [];
    for (const draw of draws) {
      signal.throwIfAborted();
      const { part, positions, normals, indices, surfaces: ranges, ...material } = draw;
      // The Gallery transport may supply the near-only mineral grain.
      // It was never part of the signed shell. Normalize ONLY the precise
      // approved display hint; any other material edit remains hashed and
      // must fail comparison with the independent construction.
      const grain = inspectionGrain(material.material);
      if (
        grain &&
        material.detail &&
        material.detail.kind === grain.kind &&
        material.detail.strength === grain.strength &&
        Object.keys(material.detail).length === 2
      )
        delete material.detail;
      if (!normals || !ranges || !normals.every(Number.isFinite))
        throw new TypeError("Missing level normals");
      let cursor = 0;
      for (const s of ranges) {
        if (
          !Number.isSafeInteger(s.indexCount) ||
          !s.indexCount ||
          s.indexCount % 3 !== 0 ||
          s.firstIndex !== cursor ||
          s.indexCount > indices.length - cursor ||
          !s.part.startsWith(part + ".")
        )
          throw new RangeError("Bad surface ownership");
        const offset = "contactOffset" in s ? s.contactOffset : undefined;
        if (moving.has(s.part)) {
          if (offset !== undefined) throw new RangeError("Moving part included in static contacts");
          observedMoving.set(s.part, part);
        }
        if (
          offset !== undefined &&
          (typeof offset !== "number" ||
            !Number.isSafeInteger(offset) ||
            offset % 9 !== 0 ||
            offset < 0 ||
            offset + s.indexCount * 3 > physical.length)
        )
          throw new RangeError("Bad contact scope");
        const box = leafBoxes.get(s.part),
          c = Math.cos(box?.yaw ?? 0),
          sn = Math.sin(box?.yaw ?? 0);
        for (let j = 0; j < s.indexCount; j++) {
          const vi = indices[cursor + j];
          if (vi === undefined || vi * 3 >= positions.length)
            throw new RangeError("Bad triangle index");
          if (offset !== undefined && j % 3 === 0) {
            const face = (offset + 3 * j) / 9;
            if (occupied[face]) throw new RangeError("Repeated contact face");
            occupied[face] = 1;
            contactFaces++;
          }
          for (const k of [0, 1, 2] as const) {
            const v = positions[3 * vi + k] ?? NaN;
            if (!Number.isFinite(v) || v < levelsScope.min[k] || v > levelsScope.max[k])
              throw new RangeError("Level exceeds scope");
            if (offset !== undefined) physical[offset + 3 * j + k] = v;
            min[k] = Math.min(min[k], v);
            max[k] = Math.max(max[k], v);
          }
          if (box) {
            const x = positions[vi * 3] ?? NaN,
              y = positions[vi * 3 + 1] ?? NaN,
              z = positions[vi * 3 + 2] ?? NaN;
            const local = [c * x + sn * z, y, -sn * x + c * z] as const;
            for (const k of [0, 1, 2] as const) {
              box.lo[k] = Math.min(box.lo[k], local[k]);
              box.hi[k] = Math.max(box.hi[k], local[k]);
            }
          }
        }
        cursor += s.indexCount;
      }
      if (cursor !== indices.length) throw new RangeError("Missing level face");
      surfaces.push(
        await Promise.all([
          digest(positions),
          digest(normals),
          digest(indices),
          canonicalHash([part, ranges, material], assetRecipeLimits),
        ]),
      );
    }
    if (!contactFaces || !occupied.subarray(0, contactFaces).every((x) => x === 1))
      throw new RangeError("Missing structural contact");
    const contactTriangles = physical.subarray(0, contactFaces * 9);
    const contact = await digest(contactTriangles);
    if (interactive) staticContacts.push({ part: id, triangles: contactTriangles });
    const room = "outline" in module,
      origin = room ? module.at : module.a.at;
    const local = (a: Vec3): Vec3 => [a[0] - origin[0], a[1] - origin[1], a[2] - origin[2]];
    parts.push({
      id,
      type: room ? levelsIds.room : levelsIds.link,
      pose: { ...staticPose, position: origin },
    });
    // Contact hashes are of common-frame bytes; compensate for the part
    // origin exactly once. Attachment positions are also part-local.
    colliders.push({
      id: parseLocalId(key + ".contact", ""),
      part: id,
      response: "solid",
      pose: { ...staticPose, position: local([0, 0, 0]) },
      shape: { kind: "mesh", digest: contact },
    });
    for (const port of sockets(key, room ? module.ports : [module.a, module.b], !room))
      attachments.push({ ...port, pose: { ...port.pose, position: local(port.pose.position) } });
    measurements.push({
      id,
      origin,
      contact,
      contactFaces,
      triangles: count,
      surfaces: await canonicalHash(surfaces),
    });
  }
  if (batches.size) throw new RangeError("Unrequested geometry");
  if (manifest) {
    validateMechanismManifest(manifest, new Set(observedMoving.keys()));
    const occurrenceIds = new Set(plan.links.map((module) => address(module)));
    for (const control of manifest.controls) {
      const path = control.path ?? [];
      const [kind, id, part] = path;
      if (
        path.length !== 3 ||
        kind !== "link" ||
        part !== "gate" ||
        id === undefined ||
        !occurrenceIds.has(`link.${id}`) ||
        control.outputs.some((output) => observedMoving.get(output.part) !== `link.${id}`)
      )
        throw new RangeError("Mechanism output does not belong to its occurrence");
    }
    const origins = new Map(parts.map((part) => [part.id, part.pose.position] as const));
    for (const [part, parent] of observedMoving) {
      const id = parseLocalId(part, ""),
        parentId = parseLocalId(parent, "");
      const origin = origins.get(parentId);
      if (!origin) throw new RangeError("Missing gate mounting frame");
      const box = leafBoxes.get(part);
      if (box) {
        const [x, y, z] = [0, 1, 2].map((i) => ((box.hi[i] ?? NaN) + (box.lo[i] ?? NaN)) / 2) as [
          number,
          number,
          number,
        ];
        const c = Math.cos(box.yaw),
          sn = Math.sin(box.yaw);
        movingColliders.push({
          id: parseLocalId(part + ".contact", ""),
          part: id,
          response: "solid",
          pose: {
            position: [c * x - sn * z, y, sn * x + c * z],
            rotation: [0, -Math.sin(box.yaw / 2), 0, Math.cos(box.yaw / 2)],
          },
          shape: {
            kind: "box",
            size: [box.hi[0] - box.lo[0], box.hi[1] - box.lo[1], box.hi[2] - box.lo[2]],
          },
        });
      }
      parts.push({
        id,
        type: levelsIds.link,
        parent: parentId,
        // Plate geometry and motion data use the assembly frame. The
        // structural module has a local origin; compensate here once.
        pose: { ...staticPose, position: [-origin[0], -origin[1], -origin[2]] },
      });
    }
  }
  // The saved envelope is a map of stable modules and interfaces. Detailed
  // optical ranges stay in the resident builds, pinned by the draw hashes.
  const construction: AssetConstruction = {
    schemaVersion: 1,
    bounds: { min, max },
    accuracy: "conservative",
    body: { kind: "static" },
    parts,
    slots: [],
    colliders: [...colliders, ...movingColliders],
    supports: [],
    attachments,
    fracture: { kind: "none", reason: levelsIds.staticShell },
    lods: [0, 1, 2].map((level) => ({
      level,
      deviation: level === 0 ? 0 : level === 1 ? 0.8 : 3.5,
      maxBytes: levelsEdition.maxBytes,
      maxTriangles: levelsEdition.maxTriangles,
      exactParts: parts.map((p) => p.id),
      ports: attachments.map((p) => p.id),
    })),
  };
  return { construction, measurements, triangles, bytes, manifest, staticContacts };
}

/** @param head - Publication or verified birth address. @param ir - Admitted
 * command. @param authored - Raw sparse graph. @param signal - Host fence.
 * @param worker - Candidate only. Verification deliberately invokes the
 * installed compiler independently and recovery compares original evidence.
 * @returns Immutable binding proposal and the measured projection separately. */
export async function measureLevels(
  head: Birth,
  ir: GenerationIR,
  authored: LevelIntent,
  signal: AbortSignal,
  worker?: LevelsMaterializer,
) {
  signal.throwIfAborted();
  const installation = await levelsWorldForCatalog(head.catalog);
  if (!installation) throw new RangeError("Uninstalled Levels catalog");
  const { catalog, packageDigest, edition, recipeVersion, kind } = installation;
  const interactive = kind === "interactive";
  if (
    head.catalog !== catalog ||
    head.revision !== 0 ||
    ir.effectiveSeed !== head.seed ||
    ir.world !== head.world ||
    ir.timeline !== head.timeline ||
    ir.catalog !== catalog
  )
    throw new RangeError("Foreign level address");
  const source = retain(ir, authored);
  const seed = await resolveLevelSeed(authored, edition.version, head.seed);
  const layout = { ...authored, seed };
  const plan = planLevel(layout);
  const model = worker
    ? await worker(
        // Strict Gallery transport requires every field. Damage never enters the signed layout.
        {
          layout: canonicalJson(layout, limits),
          lod: levelsEdition.lod,
          cut: 1,
          destructible: false,
          gateMotion: interactive,
        },
        signal,
      )
    : await levelModel(plan, levelsEdition.lod, undefined, signal, interactive);
  signal.throwIfAborted();
  const { construction, measurements, triangles, bytes, manifest, staticContacts } = await survey(
    plan,
    model,
    signal,
    interactive,
  );
  const dependencyFingerprint = await canonicalHash(
    [
      packageDigest,
      seed,
      measurements,
      triangles,
      bytes,
      ...(interactive ? [manifest ?? null] : []),
    ],
    assetRecipeLimits,
  );
  const { world, timeline, revision, writerEpoch, nextSequence } = head;
  const witness = await canonicalHash(
    [
      edition.version,
      world,
      timeline,
      catalog,
      revision,
      writerEpoch,
      nextSequence,
      dependencyFingerprint,
      construction,
      await canonicalHash(ir),
    ],
    assetRecipeLimits,
  );
  const recipe = await sealAssetRecipe({
    provider: levelsIds.provider,
    outputType: levelsIds.type,
    recipeVersion,
    packageDigest,
    catalog,
    dependencyFingerprint,
    construction,
    source,
    worldSeed: head.seed,
    measurements,
    ...(manifest === undefined ? {} : { mechanisms: manifest }),
    witness,
  });
  validatePreparedAsset(recipe);
  signal.throwIfAborted();
  return {
    witness,
    layout,
    plan,
    model,
    staticContacts,
    measurements,
    binding: {
      schemaVersion: 1 as const,
      owner: levelsIds.owner,
      frame: levelsIds.frame,
      pose: staticPose,
      recipe,
    },
  };
}
export type MeasuredLevels = Awaited<ReturnType<typeof measureLevels>>;
