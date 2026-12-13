import type { DryLandingContact, DryLandingSource } from "@scenurgy/settlement-pack";
import type { WalkApproachJob } from "@scenurgy/settlement-pack/specialists";
import { geometryBytes, geometryReply } from "../site/packet";
import { record } from "../site/wire";
import { walkContactBytes, walkGeometryBytes, walkProfile, walkTransferLimit } from "./wire";

type Stream = Float32Array | Uint16Array | Uint32Array;

function owned(v: Stream) {
  return (
    v.buffer instanceof ArrayBuffer &&
    v.byteLength > 0 &&
    v.byteOffset === 0 &&
    v.buffer.byteLength === v.byteLength
  );
}

/** Transfer only current actual output, never an oversized backing view or
 * duplicate handle. Product and independent receiver use the same accounting. */
export function walkBuffers(source: DryLandingSource) {
  const { near, far, contacts } = source;
  if (
    near.detail !== "near" ||
    far.detail !== "far" ||
    geometryBytes(near.batches) > walkGeometryBytes.near ||
    geometryBytes(far.batches) > walkGeometryBytes.far ||
    contacts.reduce((sum, c) => sum + c.positions.byteLength + c.indices.byteLength, 0) >
      walkContactBytes
  )
    throw Error("Walk output budget");
  const buffers = new Set<ArrayBuffer>();
  function add(v: Stream) {
    if (!owned(v) || !(v.buffer instanceof ArrayBuffer) || buffers.has(v.buffer))
      throw Error("Invalid walk output ownership");
    buffers.add(v.buffer);
    if (buffers.size > walkTransferLimit) throw Error("Walk transfer limit");
  }
  for (const mesh of [near, far])
    for (const d of mesh.batches)
      for (const v of [d.positions, d.normals, d.colors, d.indices]) add(v);
  for (const c of contacts) {
    add(c.positions);
    add(c.indices);
  }
  return [...buffers];
}

function contact(v: unknown): v is DryLandingContact {
  return (
    record(v) &&
    Object.keys(v).length === 3 &&
    (v.owner === null || typeof v.owner === "string") &&
    v.positions instanceof Float32Array &&
    (v.indices instanceof Uint16Array || v.indices instanceof Uint32Array) &&
    v.positions.length > 0 &&
    v.positions.length % 3 === 0 &&
    v.indices.length > 0 &&
    v.indices.length % 3 === 0
  );
}

/** Shape, complete owner census, immutable frame and transfer budgets before
 * a result reaches the independent F11 checker. A returned tag is not proof. */
export function readWalkReply(v: unknown, job: WalkApproachJob, hash: string, traceId: string) {
  if (
    !record(v) ||
    Object.keys(v).length !== 8 ||
    v.kind !== "site.walk-approach.result" ||
    v.profile !== walkProfile ||
    v.hash !== hash ||
    v.traceId !== traceId ||
    v.catalog !== job.catalog ||
    v.source !== job.ground.recipe.digest ||
    v.subject !== job.subject.recipe.digest ||
    !record(v.mesh) ||
    Object.keys(v.mesh).length !== 3 ||
    !Array.isArray(v.mesh.contacts) ||
    v.mesh.contacts.length < 2 ||
    v.mesh.contacts.length > 9 ||
    !v.mesh.contacts.every(contact)
  )
    throw Error("Uncorrelated walk output");
  const near = geometryReply(v.mesh.near, walkGeometryBytes.near),
    far = geometryReply(v.mesh.far, walkGeometryBytes.far);
  const { contacts } = v.mesh;
  const owners = new Set<string | null>([null, ...job.plan.placed.map((p) => p.id)]);
  if (
    near === "split" ||
    far === "split" ||
    near.nextSurface !== undefined ||
    far.nextSurface !== undefined ||
    [near, far].some(
      ({ coverage }) =>
        coverage.size !== job.plan.size ||
        coverage.cellSize !== job.plan.cellSize ||
        coverage.firstRow !== 0 ||
        coverage.endRow !== job.plan.size,
    ) ||
    contacts.length !== owners.size ||
    new Set(contacts.map((c) => c.owner)).size !== owners.size ||
    contacts.some((c) => !owners.has(c.owner))
  )
    throw Error("Incomplete walk output");
  const source = { near, far, contacts };
  walkBuffers(source);
  for (const c of contacts) {
    if (!c.positions.every(Number.isFinite) || !c.indices.every((i) => i < c.positions.length / 3))
      throw Error("Invalid walk contact stream");
  }
  return source;
}
