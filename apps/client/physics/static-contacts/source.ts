import { validatePreparedAsset } from "@scenurgy/asset-sdk";
import type { GeometryBatch, LocalPose } from "@scenurgy/asset-sdk";
import { canonicalHash, ContractFault, parseDurableId } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import { sealNumericMeshBuffer } from "@scenurgy/generation";
import type { AssetBinding } from "@scenurgy/world";

/** One asset owner's independently retained contact pin. The candidate never nominates its digest. */
export interface StaticContactPin {
  readonly owner: DurableId;
  readonly frame: DurableId;
  /** SHA-256 of the qualified positions and indices envelopes, in their original element widths. */
  readonly digest: string;
}

/** Only the independently produced collision stream is eligible; normals, visible indices and LOD are irrelevant. */
export interface StaticContactPayload {
  readonly owner: DurableId;
  readonly frame: DurableId;
  readonly collision: Pick<GeometryBatch, "positions" | "indices">;
}

export const staticContactLimits = Object.freeze({
  bodies: 16,
  totalBytes: 2 * 1024 * 1024,
  elementsPerBuffer: 40_000,
  absoluteMetres: 16_384,
});
const identity = (p: LocalPose) =>
  p.position.every((v) => v === 0) &&
  p.rotation[0] === 0 &&
  p.rotation[1] === 0 &&
  p.rotation[2] === 0 &&
  Math.abs(p.rotation[3]) === 1;

/** @param binding - Already validated/retained World binding from a trusted host read, not an arbitrary worker proposal.
 * @returns The original framed pin if a single solid collision mesh is already in the local metric frame.
 * Reject other constructions instead of dropping compound children, reusing a render batch, or applying an asset transform twice. */
export function retainedStaticContactPin(binding: AssetBinding): StaticContactPin {
  const c = validatePreparedAsset(binding.recipe).construction,
    part = c.parts[0],
    collider = c.colliders[0];
  if (
    c.body.kind !== "static" ||
    !identity(binding.pose) ||
    c.parts.length !== 1 ||
    !part ||
    part.parent !== undefined ||
    !identity(part.pose) ||
    c.colliders.length !== 1 ||
    !collider ||
    collider.part !== part.id ||
    collider.response !== "solid" ||
    !identity(collider.pose) ||
    collider.shape.kind !== "mesh"
  )
    throw new ContractFault(
      "UnsupportedOperation",
      "/physics/static/pin",
      "Expected one frame-local, solid static mesh",
    );
  return Object.freeze({
    owner: parseDurableId(binding.owner, "/physics/owner"),
    frame: parseDurableId(binding.frame, "/physics/frame"),
    digest: collider.shape.digest,
  });
}

/** @returns Detached typed arrays in bounded native metres, keyed by the independent authority.
 * Validate before copying/hashing so malformed input cannot trigger unlimited allocation; test
 * shape topology before passing the bytes to Babylon. A valid mesh still need not be the pinned one. */
export function captureContacts(
  frame: DurableId,
  pins: readonly StaticContactPin[],
  candidates: readonly StaticContactPayload[],
) {
  if (!pins.length || pins.length > staticContactLimits.bodies || candidates.length !== pins.length)
    throw new ContractFault(
      "BudgetExceeded",
      "/physics/static/bodies",
      "Expected the complete bounded solid set",
    );
  const expected = new Map<DurableId, string>();
  for (const pin of pins) {
    parseDurableId(pin.owner, "/physics/static/owner");
    if (pin.frame !== frame || !/^[0-9a-f]{64}$/u.test(pin.digest) || expected.has(pin.owner))
      throw new ContractFault(
        "InvalidAsset",
        "/physics/static/pins",
        "Invalid, duplicate or foreign contact pin",
      );
    expected.set(pin.owner, pin.digest);
  }
  let total = 0;
  const sources = candidates.map(({ owner, frame: actual, collision }) => {
    const digest = expected.get(owner);
    if (actual !== frame || digest === undefined)
      throw new ContractFault(
        "InvalidAsset",
        "/physics/static/bodies",
        "Unexpected frame, duplicate or unbound body",
      );
    expected.delete(owner);
    const { positions: p, indices: i } = collision;
    if (
      !(p instanceof Float32Array) ||
      !(i instanceof Uint16Array || i instanceof Uint32Array) ||
      !(p.buffer instanceof ArrayBuffer) ||
      !(i.buffer instanceof ArrayBuffer) ||
      !p.length ||
      !i.length ||
      p.length % 3 !== 0 ||
      i.length % 3 !== 0
    )
      throw new ContractFault(
        "InvalidAsset",
        "/physics/static/buffers",
        "Expected owned triangle buffers",
      );
    total += p.byteLength + i.byteLength;
    if (
      total > staticContactLimits.totalBytes ||
      p.length > staticContactLimits.elementsPerBuffer ||
      i.length > staticContactLimits.elementsPerBuffer
    )
      throw new ContractFault(
        "BudgetExceeded",
        "/physics/static/buffers",
        "Bounded native collision budget exceeded",
      );
    const positions = new Float32Array(p),
      indices = i instanceof Uint16Array ? new Uint16Array(i) : new Uint32Array(i);
    if (
      !positions.every(
        (v) => Number.isFinite(v) && Math.abs(v) <= staticContactLimits.absoluteMetres,
      ) ||
      !indices.every((v) => v < positions.length / 3)
    )
      throw new ContractFault(
        "InvalidAsset",
        "/physics/static/buffers",
        "Invalid frame metre or vertex index",
      );
    for (let at = 0; at < indices.length; at += 3) {
      const a = 3 * Number(indices[at]),
        b = 3 * Number(indices[at + 1]),
        c = 3 * Number(indices[at + 2]);
      const abx = Number(positions[b]) - Number(positions[a]),
        aby = Number(positions[b + 1]) - Number(positions[a + 1]),
        abz = Number(positions[b + 2]) - Number(positions[a + 2]);
      const acx = Number(positions[c]) - Number(positions[a]),
        acy = Number(positions[c + 1]) - Number(positions[a + 1]),
        acz = Number(positions[c + 2]) - Number(positions[a + 2]);
      if (Math.hypot(aby * acz - abz * acy, abz * acx - abx * acz, abx * acy - aby * acx) === 0)
        throw new ContractFault(
          "InvalidAsset",
          "/physics/static/triangles",
          "Degenerate contact triangle",
        );
    }
    return { owner, digest, positions, indices };
  });
  if (expected.size)
    throw new ContractFault("InvalidAsset", "/physics/static/bodies", "Missing a pinned solid");
  // Array order supplied by a worker/arrival never determines native installation order.
  return sources.sort((a, b) => (a.owner < b.owner ? -1 : 1));
}

/** @param captured - Already detached mechanical bytes, never the viewer's active mutable mesh.
 * @returns Exact same content-address used at physical publication; Uint16 vs Uint32 is significant. */
export async function verifyCapturedContact(
  captured: ReturnType<typeof captureContacts>[number],
): Promise<void> {
  const [positions, indices] = await Promise.all([
    sealNumericMeshBuffer(captured.positions),
    sealNumericMeshBuffer(captured.indices),
  ]);
  if ((await canonicalHash({ positions, indices })) !== captured.digest)
    throw new ContractFault(
      "InvalidAsset",
      "/physics/static/digest",
      "Collision bytes differ from the retained pin",
    );
}
