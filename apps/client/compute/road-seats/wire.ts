import {
  canonicalJson,
  ContractFault,
  decodeStrictJson,
  parseDurableId,
} from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import type {
  RoadBearingSurvey,
  UnfixedBearingSeat,
} from "@scenurgy/settlement-pack/transport/bearing";
import type { TraceCarrier } from "@scenurgy/telemetry";
import { isWorkerTrace } from "../compute-protocol";

type Land = RoadBearingSurvey["foundation"];
interface Foot {
  readonly seat: UnfixedBearingSeat;
  readonly foundation: Land;
}
/** Detached plan operands only. Neither a source token nor a World writer is serializable here. */
export interface RoadSeatBatch {
  readonly catalog: string;
  readonly survey: string;
  readonly capsMm: readonly number[];
  readonly feet: readonly Foot[];
}
/** Advisory ground plane, measured miss, or per-trial computation limit. */
export type RoadSeat = number | null | "BudgetExceeded";
export type RoadSeatRows = readonly (readonly RoadSeat[])[];

export interface RoadSeatWork {
  readonly kind: "road-seats.work";
  readonly version: 1;
  readonly packet: ArrayBuffer;
  readonly hash: string;
  readonly trace: TraceCarrier;
}

// One small edition's transfer limit. Route readers may still inspect greater
// budgets independently, but cannot make this job retain unbounded coverage input.
const maxBytes = 128 * 1024;
const maxRows = 256;
export const roadSeatReserveBytes = 1024 * 1024;
export const isRoadSeatDigest = (s: unknown): s is string =>
  typeof s === "string" && /^[a-f0-9]{64}$/u.test(s);
const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const lattice = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n % 125 === 0 && Math.abs(n) <= 64000;
const vec = (v: unknown): v is Vec3 =>
  Array.isArray(v) && v.length === 3 && [0, 1, 2].every((k) => lattice(v[k]));
const count = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n > 0 && n <= maxRows;
const align = (n: number) => Math.ceil(n / 4) * 4;
const invalid = (): never => {
  throw new Error("Invalid detached road seat packet");
};
const budget = (): never => {
  throw new ContractFault("BudgetExceeded", "", "Detached footing work exceeded its packet budget");
};

export function isRoadSeatWork(v: unknown): v is RoadSeatWork {
  return (
    record(v) &&
    v.kind === "road-seats.work" &&
    v.version === 1 &&
    v.packet instanceof ArrayBuffer &&
    v.packet.byteLength >= 8 &&
    v.packet.byteLength <= maxBytes &&
    isRoadSeatDigest(v.hash) &&
    isWorkerTrace(v.trace)
  );
}

/** Three positions/indices per vertex/face. The index width is explicit because
 * reinterpreting a malformed U32 entry as U16 could hide an out-of-range index. */
interface MeshLayout {
  readonly vertices: number;
  readonly faces: number;
  readonly indexWidth: 2 | 4;
}

function layout({ positions, indices }: RouteMesh): MeshLayout {
  const vertices = positions.length / 3,
    faces = indices.length / 3;
  if (vertices > maxRows || faces > maxRows) budget();
  if (
    !(positions instanceof Float32Array) ||
    !(indices instanceof Uint16Array || indices instanceof Uint32Array) ||
    !count(vertices) ||
    !count(faces)
  )
    return invalid();
  return { vertices, faces, indexWidth: indices.BYTES_PER_ELEMENT === 2 ? 2 : 4 };
}

function validatedLayout(v: unknown): MeshLayout {
  if (
    !record(v) ||
    Object.keys(v).length !== 3 ||
    !count(v.vertices) ||
    !count(v.faces) ||
    (v.indexWidth !== 2 && v.indexWidth !== 4)
  )
    return invalid();
  return { vertices: v.vertices, faces: v.faces, indexWidth: v.indexWidth };
}

/** One buffer contains canonical metadata and exact indexed samples, so one
 * content digest covers both. Headers and index padding align Float32 views. */
export function encodeRoadSeats({ catalog, survey, capsMm, feet }: RoadSeatBatch): ArrayBuffer {
  if (feet.length > 8 || capsMm.length > 4) budget();
  const streams: RouteMesh[] = [];
  const columns = feet.map(({ seat, foundation }) => {
    if (foundation.id !== seat.foundationId || foundation.frame !== seat.frame) return invalid();
    const { geometry, collision, kind } = foundation;
    streams.push(geometry, collision);
    return { seat, kind, render: layout(geometry), solid: layout(collision) };
  });
  const header = new TextEncoder().encode(canonicalJson({ catalog, survey, capsMm, columns }));
  const first = align(4 + header.byteLength);
  const bytes = streams.reduce(
    (n, mesh) => n + mesh.positions.byteLength + align(mesh.indices.byteLength),
    first,
  );
  if (bytes > maxBytes) budget();
  const packet = new ArrayBuffer(bytes);
  new DataView(packet).setUint32(0, header.byteLength, true);
  const copy = new Uint8Array(packet);
  copy.set(header, 4);
  let offset = first;
  for (const { positions, indices } of streams) {
    copy.set(new Uint8Array(positions.buffer, positions.byteOffset, positions.byteLength), offset);
    offset += positions.byteLength;
    copy.set(new Uint8Array(indices.buffer, indices.byteOffset, indices.byteLength), offset);
    offset += align(indices.byteLength);
  }
  return packet;
}

function readSeat(v: unknown): UnfixedBearingSeat {
  if (
    !record(v) ||
    Object.keys(v).length !== 8 ||
    !vec(v.fromMm) ||
    !vec(v.toMm) ||
    !lattice(v.widthMm) ||
    v.widthMm < 750 ||
    v.widthMm > 16000 ||
    (v.kind !== "column" && v.kind !== "abutment")
  )
    return invalid();
  return {
    id: parseDurableId(v.id, "/id"),
    frame: parseDurableId(v.frame, "/frame"),
    foundationId: parseDurableId(v.foundationId, "/foundationId"),
    deckId: parseDurableId(v.deckId, "/deckId"),
    fromMm: v.fromMm,
    toMm: v.toMm,
    widthMm: v.widthMm,
    kind: v.kind,
  };
}

/** Read views into the one Worker-owned packet. The stock solver still checks
 * every numeric sample and index; the packet cannot testify to physical contact. */
export function decodeRoadSeats(packet: ArrayBuffer): RoadSeatBatch {
  if (packet.byteLength < 8 || packet.byteLength > maxBytes) return invalid();
  const size = new DataView(packet).getUint32(0, true);
  let offset = align(4 + size);
  if (!size || offset > packet.byteLength) return invalid();
  const wire = new Uint8Array(packet);
  const header = decodeStrictJson(
    new TextDecoder("utf-8", { fatal: true }).decode(wire.subarray(4, 4 + size)),
  );
  const zeroPadding = (from: number, to: number) => wire.subarray(from, to).every((v) => v === 0);
  if (
    !zeroPadding(4 + size, offset) ||
    !record(header) ||
    Object.keys(header).length !== 4 ||
    !isRoadSeatDigest(header.catalog) ||
    !isRoadSeatDigest(header.survey) ||
    !Array.isArray(header.capsMm) ||
    header.capsMm.length < 1 ||
    header.capsMm.length > 4 ||
    !header.capsMm.every(lattice) ||
    new Set(header.capsMm).size !== header.capsMm.length ||
    !Array.isArray(header.columns) ||
    header.columns.length < 1 ||
    header.columns.length > 8
  )
    return invalid();
  const mesh = (v: unknown): RouteMesh => {
    const { vertices, faces, indexWidth } = validatedLayout(v);
    const indicesAt = offset + vertices * 12,
      last = indicesAt + faces * 3 * indexWidth,
      next = align(last);
    if (next > packet.byteLength || !zeroPadding(last, next)) return invalid();
    const positions = new Float32Array(packet, offset, 3 * vertices);
    const indices =
      indexWidth === 2
        ? new Uint16Array(packet, indicesAt, 3 * faces)
        : new Uint32Array(packet, indicesAt, 3 * faces);
    offset = next;
    return { positions, indices };
  };
  const feet = header.columns.map((column: unknown) => {
    if (
      !record(column) ||
      Object.keys(column).length !== 4 ||
      (column.kind !== "soil" && column.kind !== "foundation")
    )
      return invalid();
    const seat = readSeat(column.seat);
    return {
      seat,
      foundation: {
        id: seat.foundationId,
        frame: seat.frame,
        kind: column.kind,
        geometry: mesh(column.render),
        collision: mesh(column.solid),
      },
    } satisfies Foot;
  });
  if (offset !== packet.byteLength || new Set(feet.map(({ seat }) => seat.id)).size !== feet.length)
    return invalid();
  return { catalog: header.catalog, survey: header.survey, capsMm: header.capsMm, feet };
}

export async function roadSeatPacketHash(packet: ArrayBuffer) {
  const hash = await crypto.subtle.digest("SHA-256", packet);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Outcomes are scalar hints. Stable row order belongs to the exact checked
 * packet; a missing, oversized or wrongly typed reply is not a survey miss. */
export function decodeRoadSeatRows(v: unknown, feet: number, caps: number): RoadSeatRows {
  if (!Array.isArray(v) || v.length !== feet) return invalid();
  return Object.freeze(
    Array.from(v, (row: unknown) => {
      if (!Array.isArray(row) || row.length !== caps) return invalid();
      return Object.freeze(
        Array.from(row, (seat: unknown) => {
          if (seat === null || seat === "BudgetExceeded" || lattice(seat)) return seat;
          return invalid();
        }),
      );
    }),
  );
}
