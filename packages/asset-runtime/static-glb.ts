import { applyPose, composePoses, rotateVector, validateLocalPose } from "@scenurgy/asset-sdk";
import type {
  AssetPart,
  GeometryBatch,
  LocalPose,
  ProviderControl,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { ContractFault, parseLocalId } from "@scenurgy/contracts";
import type { LocalId, Vec3 } from "@scenurgy/contracts";
import { readPinnedGlb } from "./glb-container";
import { glbArray, glbIndex, glbRecord, glbVector, invalidGlb } from "./glb-fields";
import { GlbGeometryReader } from "./glb-geometry";
import type { GlbGeometryLimits } from "./glb-geometry";

/** Exact approved structural bindings for one authored model representation. */
export interface StaticGlbDesign {
  /** GLB artifact hash for the selected representation. */ readonly digest: string;
  /** Approved parent chain and source-frame transforms keyed by exact node names. */ readonly parts: readonly AssetPart[];
  /** Construction slots, with glTF materials referenced by their local name. */ readonly slots: readonly SurfaceSlot[];
}

/** Host work, allocation and diagnostic controls for approved static geometry. */
export interface StaticGlbOptions extends GlbGeometryLimits {
  /** Upper bound on original embedded resource bytes. */ readonly modelBytes: number;
  /** Cooperative worker cancellation. */ readonly signal: AbortSignal;
  /** Host telemetry context for worker-side artifact verification and import. */
  readonly observe?: ProviderControl["observe"];
}

/** Reference transform of the single authored scene. */
const identity: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
const transformEpsilon = 1e-6;
const maxNodes = 512;

/**
 * Materialize a pinned static authored scene in the right-handed asset
 * frame. The asset's separately authored part contract checks the source
 * names, hierarchy, actual local transforms and per-part material attribution.
 * @param source - Original GLB bytes from trusted artifact storage.
 * @param design - Independently approved part and slot bindings plus the exact artifact hash.
 * @param options - Worker lifetime and owned output budget.
 * @returns Actual indexed geometry in the shared SDK transfer format.
 */
export async function importStaticGlb(
  source: Uint8Array | undefined,
  design: StaticGlbDesign,
  options: StaticGlbOptions,
): Promise<readonly GeometryBatch[]> {
  let span: ReturnType<NonNullable<ProviderControl["observe"]>> | undefined;
  let geometry: readonly GeometryBatch[] | undefined;
  try {
    span = options.observe?.("asset.authored.import");
  } catch {
    /* The artifact contract is independent of telemetry availability. */
  }
  let classification = "InternalError";
  try {
    geometry = await readGeometry(source, design, options);
    classification = "Imported";
    return geometry;
  } catch (error) {
    if (error instanceof ContractFault) classification = error.code;
    throw error;
  } finally {
    try {
      span?.finish(
        options.signal.aborted ? "cancelled" : geometry === undefined ? "error" : "ok",
        options.signal.aborted ? "Cancelled" : classification,
        geometry === undefined
          ? undefined
          : { "scenurgy.asset.authored_primitives": geometry.length },
      );
    } catch {
      /* Preserve the decoded asset or the original validation fault. */
    }
  }
}

/**
 * @param source - Raw artifact from the caller's exact resource store.
 * @param design - Separately approved semantic binding.
 * @param options - Work envelope shared by all decoded primitives.
 * @returns Bounded SDK geometry in the asset frame.
 */
async function readGeometry(
  source: Uint8Array | undefined,
  design: StaticGlbDesign,
  options: StaticGlbOptions,
): Promise<readonly GeometryBatch[]> {
  options.signal.throwIfAborted();
  if (design.parts.length > maxNodes || design.slots.length > 2048)
    throw new ContractFault("BudgetExceeded", "/design", "Authored part or slot table exceeds budget");
  // Capture the approved sidecar along with the byte snapshot. A later
  // caller edit cannot change which transforms that request approved.
  const approvedDesign = structuredClone(design);
  const { metadata, binary } = await readPinnedGlb(source, approvedDesign.digest, options.modelBytes);
  options.signal.throwIfAborted();
  const root = glbRecord(metadata, "");
  if (
    glbRecord(root.asset, "/asset").version !== "2.0" ||
    root.extensionsRequired !== undefined ||
    root.extensionsUsed !== undefined ||
    root.animations !== undefined ||
    root.skins !== undefined ||
    root.images !== undefined ||
    root.textures !== undefined
  )
    invalidGlb("", "Expected a static, embedded glTF 2.0 scene with no extension dependencies");
  const scenes = glbArray(root.scenes, "/scenes", 1);
  if (root.scene !== undefined && root.scene !== 0)
    invalidGlb("/scene", "Expected one default authored scene");
  const roots = glbArray(glbRecord(scenes[0], "/scenes/0").nodes, "/scenes/0/nodes", maxNodes);
  const nodes = glbArray(root.nodes, "/nodes", maxNodes);
  const meshes = glbArray(root.meshes, "/meshes", maxNodes);
  const materials = glbArray(root.materials, "/materials", 2048);
  const geometry = new GlbGeometryReader(root, binary, options);
  const parts = new Map(approvedDesign.parts.map((part) => [part.id, part]));
  const slots = new Map(approvedDesign.slots.map((slot) => [slot.id, slot.part]));
  if (
    parts.size !== approvedDesign.parts.length ||
    slots.size !== approvedDesign.slots.length ||
    parts.size !== nodes.length
  )
    invalidGlb("/nodes", "Authored scene and approved identity counts differ");
  const visitedNodes = new Set<number>(),
    visitedParts = new Set<LocalId>();
  const pending: { readonly index: number; readonly parent?: LocalId; readonly pose: LocalPose }[] =
    [];
  const result: GeometryBatch[] = [];
  const enqueue = (raw: unknown, parent: LocalId | undefined, pose: LocalPose) => {
    const index = glbIndex(raw, "/nodes");
    if (index >= nodes.length || visitedNodes.has(index))
      invalidGlb("/nodes", "Missing node or repeated child in the authored scene");
    // Track nodes when scheduled so a cycle or shared node cannot grow
    // the stack or introduce two world transforms for one stable part.
    visitedNodes.add(index);
    pending.push({ index, ...(parent === undefined ? {} : { parent }), pose });
  };
  for (const index of [...roots].reverse()) enqueue(index, undefined, identity);
  while (pending.length > 0) {
    options.signal.throwIfAborted();
    const next = pending.pop();
    if (next === undefined) throw new Error("Expected scheduled GLB node");
    const path = "/nodes/" + String(next.index);
    const node = glbRecord(nodes[next.index], path);
    const id = modelKey(node.name, path + "/name");
    const approved = parts.get(id);
    if (approved === undefined || approved.parent !== next.parent || visitedParts.has(id))
      invalidGlb(path, "Authored node does not match its approved part or parent");
    visitedParts.add(id);
    const local = nodePose(node, path);
    checkPlacement(approved.pose, local, path);
    // The transformed geometry uses the measured artifact pose. The
    // approved placement is a verifier input and never repairs a mismatch.
    const pose = composePoses(next.pose, local);
    if (node.mesh !== undefined) {
      const mesh = glbRecord(meshes[glbIndex(node.mesh, path + "/mesh")], path + "/mesh");
      const primitives = glbArray(mesh.primitives, path + "/mesh/primitives", 128);
      if (primitives.length === 0) invalidGlb(path, "Mesh has no authored triangle primitives");
      for (const [ordinal, raw] of primitives.entries()) {
        options.signal.throwIfAborted();
        const primitive = geometry.primitive(raw, path + "/mesh/primitives/" + String(ordinal));
        const material = glbRecord(
          materials[primitive.material],
          "/materials/" + String(primitive.material),
        );
        const slot = modelKey(material.name, "/materials/" + String(primitive.material) + "/name");
        if (slots.get(slot) !== id)
          invalidGlb(path, "Material slot is not approved for this semantic part");
        transformVectors(primitive.positions, pose, true);
        transformVectors(primitive.normals, pose, false);
        result.push({
          id: modelKey(id + ".mesh." + String(ordinal), path),
          positions: primitive.positions,
          normals: primitive.normals,
          indices: primitive.indices,
          mapping: { kind: "triplanar", metresPerUnit: 1 },
          surfaces: [{ firstIndex: 0, indexCount: primitive.indices.length, slot }],
        });
      }
    }
    if (node.children !== undefined)
      for (const child of [...glbArray(node.children, path + "/children", maxNodes)].reverse())
        enqueue(child, id, pose);
  }
  if (visitedParts.size !== parts.size || result.length === 0)
    invalidGlb("/nodes", "Approved scene contains unreachable parts or no visible geometry");
  return result;
}

/** @param value - glTF node or material name. @param path - Source pointer. @returns Stable local model ID. */
function modelKey(value: unknown, path: string): LocalId {
  try {
    return parseLocalId(value, "/model" + path);
  } catch (error) {
    if (!(error instanceof ContractFault)) throw error;
    return invalidGlb(path, "Expected an authored local identity");
  }
}

/** @param node - Detached glTF node. @param path - Node path. @returns A proper rigid pose in the parent's metre frame. */
function nodePose(node: Readonly<Record<string, unknown>>, path: string): LocalPose {
  if (
    node.matrix !== undefined ||
    node.skin !== undefined ||
    node.camera !== undefined ||
    node.weights !== undefined ||
    node.extensions !== undefined
  )
    invalidGlb(path, "Approved node requires static rigid TRS without scale");
  if (node.scale !== undefined && glbVector(node.scale, path + "/scale").some((axis) => axis !== 1))
    invalidGlb(path, "Approved node scale must be identity");
  const translation =
    node.translation === undefined
      ? identity.position
      : glbVector(node.translation, path + "/translation");
  const raw =
    node.rotation === undefined
      ? identity.rotation
      : glbArray(node.rotation, path + "/rotation", 4);
  const [x, y, z, w] = raw;
  if (
    typeof x !== "number" ||
    typeof y !== "number" ||
    typeof z !== "number" ||
    typeof w !== "number"
  )
    invalidGlb(path + "/rotation", "Expected an XYZW quaternion");
  const pose: LocalPose = { position: translation, rotation: [x, y, z, w] };
  validateLocalPose(pose, "/model" + path);
  const length = Math.hypot(x, y, z, w);
  // A source quaternion can be rounded in JSON. Normalizing after the
  // unit check prevents harmless storage drift accumulating in a chain.
  return { position: translation, rotation: [x / length, y / length, z / length, w / length] };
}

/**
 * @param expected - Placement approved by the exact design sidecar.
 * @param actual - Placement independently extracted from the pinned artifact.
 * @param path - Source node path.
 */
function checkPlacement(expected: LocalPose, actual: LocalPose, path: string): void {
  validateLocalPose(expected, "/design" + path);
  const xyz = [0, 1, 2] as const;
  const xyzw = [0, 1, 2, 3] as const;
  // Both q and -q represent the same proper orientation. Compare the
  // closest component representation after reconciling that sign.
  const dot = xyzw.reduce<number>((sum, i) => sum + expected.rotation[i] * actual.rotation[i], 0);
  const sign = dot < 0 ? -1 : 1;
  if (
    xyz.some((i) => Math.abs(expected.position[i] - actual.position[i]) > transformEpsilon) ||
    xyzw.some((i) => Math.abs(expected.rotation[i] - sign * actual.rotation[i]) > transformEpsilon)
  )
    invalidGlb(path, "Authored node transform differs from its approved part placement");
}

/**
 * @param buffer - Newly owned XYZ data overwritten in place.
 * @param pose - Resolved node-to-asset transform.
 * @param position - Add translation to points. Preserve normal directions under rotation only.
 */
function transformVectors(buffer: Float32Array, pose: LocalPose, position: boolean): void {
  for (let i = 0; i < buffer.length; i += 3) {
    const value: Vec3 = [buffer[i] ?? NaN, buffer[i + 1] ?? NaN, buffer[i + 2] ?? NaN];
    const [x, y, z] = position ? applyPose(value, pose) : rotateVector(value, pose.rotation);
    const px = Math.fround(x),
      py = Math.fround(y),
      pz = Math.fround(z);
    if (![px, py, pz].every(Number.isFinite))
      invalidGlb("/nodes", "Rigid transform overflows packed coordinates");
    buffer[i] = px;
    buffer[i + 1] = py;
    buffer[i + 2] = pz;
  }
}
