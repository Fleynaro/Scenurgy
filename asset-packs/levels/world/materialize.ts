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
import type { GenerationIR, GenerationDraft, Vec3 } from "@scenurgy/contracts";
import type { WorldHead } from "@scenurgy/world";
import { planLevel } from "../plan/search";
import type { LevelIntent } from "../plan/spec";
import { limits } from "../plan/spec";
import { address, fingerprint, levelModel, sockets, staticPose } from "../shell/assembly";
import { inspectionGrain } from "../shell/surface";
import { levelsEdition, levelsIds, levelsScope, levelsWorld } from "./catalog";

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
) {
  const batches = new Map<string, GalleryMesh[]>(),
    parts: AssetPart[] = [],
    colliders: ColliderRecipe[] = [],
    attachments: AttachmentPort[] = [];
  const measurements = [];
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
        if (
          offset !== undefined &&
          (typeof offset !== "number" ||
            !Number.isSafeInteger(offset) ||
            offset % 9 !== 0 ||
            offset < 0 ||
            offset + s.indexCount * 3 > physical.length)
        )
          throw new RangeError("Bad contact scope");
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
    const contact = await digest(physical.subarray(0, contactFaces * 9));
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
  // The saved envelope is a map of stable modules and interfaces. Detailed
  // optical ranges stay in the resident builds, pinned by the draw hashes.
  const construction: AssetConstruction = {
    schemaVersion: 1,
    bounds: { min, max },
    accuracy: "conservative",
    body: { kind: "static" },
    parts,
    slots: [],
    colliders,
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
  return { construction, measurements, triangles, bytes };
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
  const { catalog, packageDigest } = await levelsWorld();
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
  // A World seed is a 128-bit decimal identity. Include all its digits
  // instead of taking Number(seed), which would alias nearby large roots.
  const seed =
    authored.seed ??
    Number.parseInt((await canonicalHash([levelsEdition.version, head.seed])).slice(0, 8), 16);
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
        },
        signal,
      )
    : await levelModel(plan, levelsEdition.lod, undefined, signal);
  signal.throwIfAborted();
  const { construction, measurements, triangles, bytes } = await survey(plan, model, signal);
  const dependencyFingerprint = await canonicalHash(
    [packageDigest, seed, measurements, triangles, bytes],
    assetRecipeLimits,
  );
  const { world, timeline, revision, writerEpoch, nextSequence } = head;
  const witness = await canonicalHash(
    [
      levelsEdition.version,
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
    recipeVersion: 1,
    packageDigest,
    catalog,
    dependencyFingerprint,
    construction,
    source,
    worldSeed: head.seed,
    measurements,
    witness,
  });
  validatePreparedAsset(recipe);
  signal.throwIfAborted();
  return {
    witness,
    layout,
    plan,
    model,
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
