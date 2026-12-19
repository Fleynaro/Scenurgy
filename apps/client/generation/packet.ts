import { unpackPanelEntry } from "@scenurgy/generation-pack/preview/panel-entry";
import { isGalleryPlumeOutlets } from "@scenurgy/asset-sdk";
import {
  GallerySurfaceMapBudget,
  galleryFlowStride,
  isWindowRoom,
  isGalleryContactResponse,
  validGalleryStock,
} from "@scenurgy/asset-sdk";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import {
  LIMITS,
  pageBounds,
  sectorBounds,
  apronBounds,
  PAGE_SIZE,
} from "@scenurgy/generation-pack/authoring";
import type { Instance, ProjectedMesh, Lod, Page, PageResult, XYZ, XZ } from "@scenurgy/generation-pack";
import { entryAtlasRows } from "@scenurgy/generation-pack/preview/entry-courses";

export interface Stamp {
  readonly revision: number;
  readonly epoch: number;
  readonly page: Page;
  readonly lod: Lod;
  readonly horizon?: true;
  /** Immutable generation-session preference, echoed even on a native-only job. */
  readonly horizonEntries?: true;
  readonly apron?: 3 | 5;
}
export interface PacketSky {
  readonly sun: XYZ;
  readonly intensity: number;
  readonly color: readonly [number, number, number];
  readonly stars: readonly GalleryMesh[];
}
export interface Packet {
  readonly stamp: Stamp;
  readonly result: PageResult;
  readonly elapsedMs: number;
  readonly sky?: PacketSky;
}

const pageKey = (p: Page) => [p.x, p.z].join(":");
const same = (a: XZ, b: XZ) => a.x === b.x && a.z === b.z;
const label = (v: unknown) => typeof v === "string" && v.length > 0;
const point = (p: XYZ) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
const unit = (v: number) => Number.isFinite(v) && v >= 0 && v <= 1;
const tint = (v: readonly number[]) => Array.isArray(v) && v.length === 3 && v.every(unit);
const page = (p: Page | null | undefined) =>
  !!p &&
  Number.isSafeInteger(p.x) &&
  Number.isSafeInteger(p.z) &&
  Math.abs(p.x) <= LIMITS.pageIndex &&
  Math.abs(p.z) <= LIMITS.pageIndex;

function invalid(reason: string): never {
  throw new RangeError("Invalid vector packet: " + reason);
}

type Charge = { bytes: number; transfers: ArrayBuffer[] };
// Cache only measured, read-only packets, not their parts. A postMessage clone
// necessarily has a different object identity and will be rechecked by the host.
const checked = new WeakMap<Packet, Charge>();

/** Exact trusted worker refusal, distinct from other generation budgets. */
export const PAGE_BYTE_BUDGET_MESSAGE = "Invalid vector packet: page byte budget";

/** A short view can hold a much larger allocation alive. Count that allocation
 * exactly once, including maps shared across materials. Estimate metadata in
 * UTF-16 units and reference slots; this is not a measurement of GPU memory. */
function measure(packet: unknown): Charge {
  const memory = new Set<ArrayBuffer>();
  const seen = new Set<object>();
  let bytes = 0;
  function visit(value: unknown, depth: number): void {
    if (depth > 16) invalid("nested metadata");
    if (bytes > LIMITS.pageBytes) invalid("page byte budget");
    if (typeof value === "string") bytes += 2 * value.length;
    else if (typeof value === "number" && !Number.isFinite(value)) invalid("non-finite scalar");
    else if (value === undefined || typeof value === "number" || typeof value === "boolean") return;
    else if (!value || typeof value !== "object") invalid("not portable data");
    else if (!seen.has(value)) {
      seen.add(value);
      bytes += 24;
      if (ArrayBuffer.isView(value)) {
        const store = value.buffer;
        if (!(store instanceof ArrayBuffer) || !store.byteLength)
          invalid("non-transferable buffer");
        if (!memory.has(store)) {
          memory.add(store);
          bytes += store.byteLength;
        }
      } else if (Array.isArray(value)) {
        bytes += value.length * 8;
        if (value.length > LIMITS.pageBytes / 8) invalid("array length");
        for (const item of value) visit(item, depth + 1);
      } else {
        const proto: unknown = Object.getPrototypeOf(value);
        if (proto !== Object.prototype && proto !== null) invalid("non-data object");
        for (const [key, item] of Object.entries(value)) {
          bytes += 8 + 2 * key.length;
          visit(item, depth + 1);
        }
      }
    }
  }
  visit(packet, 0);
  if (bytes > LIMITS.pageBytes) invalid("page byte budget");
  return { bytes, transfers: [...memory] };
}

/** @param packet - Immutable response. @returns Unique, transferable storage, never a cached list exposed for mutation. */
export function buffers(packet: Packet): ArrayBuffer[] {
  return [...(checked.get(packet) ?? measure(packet)).transfers];
}

/** @param packet - Immutable incoming response. @returns Resident CPU charge before upload. */
export function packetBytes(packet: Packet): number {
  return (checked.get(packet) ?? measure(packet)).bytes;
}

/** @param coarse - Original canonical packet from the same signed job.
 * @param detail - Complete optional facade replacement before transfer cloning.
 * @returns Whether the exact transport accounting, including clone flags,
 * leaves room for the optional detail. Never submit an over-budget variant. */
export function streetFrontFits(coarse: Packet, detail: Packet): boolean {
  const maxExtra = 48 * 1024;
  const charge = (p: Packet) => {
    const colored = new Set<GalleryMesh>();
    for (const owner of p.result.instances) for (const mesh of owner.meshes)
      if (mesh.colors && !Object.hasOwn(mesh, "vertexAlpha")) colored.add(mesh);
    for (const mesh of p.sky?.stars ?? [])
      if (mesh.colors && !Object.hasOwn(mesh, "vertexAlpha")) colored.add(mesh);
    // prepareChannels adds exactly one boolean field per distinct coloured
    // mesh. The field key costs 8 + 2 UTF-16 bytes per character; the value
    // is a scalar already charged inside the field's metadata slot.
    return packetBytes(p) + colored.size * (8 + 2 * "vertexAlpha".length);
  };
  try {
    const next = charge(detail), original = charge(coarse);
    return next <= LIMITS.pageBytes && next <= original + maxExtra;
  } catch (error) {
    if (!(error instanceof RangeError && error.message === PAGE_BYTE_BUDGET_MESSAGE)) throw error;
    return false;
  }
}

function floats(array: Float32Array, size: number, full: boolean): void {
  if (!(array instanceof Float32Array) || array.length !== size) invalid("vertex stream length");
  if (full) for (const n of array) if (!Number.isFinite(n)) invalid("non-finite vertex");
}

function checkMesh(
  mesh: ProjectedMesh,
  maps: GallerySurfaceMapBudget,
  full: boolean,
  horizon = false,
  panelHorizon = false,
): boolean {
  const { positions, indices, colors, normals, flow, surfaceMap, surfaces } = mesh;
  if (!validGalleryStock(mesh)) invalid("material stock");
  if (!label(mesh.part) || !label(mesh.material) || !tint(mesh.color)) invalid("material or part");
  if (!(positions instanceof Float32Array) || positions.length < 9 || positions.length % 3)
    invalid("position shape");
  if (
    !(indices instanceof Uint16Array || indices instanceof Uint32Array) ||
    !indices.length ||
    indices.length % 3
  )
    invalid("triangle indices");
  const vertices = positions.length / 3;
  floats(positions, positions.length, full);
  if (normals !== undefined) floats(normals, positions.length, full);
  if (colors !== undefined) floats(colors, 4 * vertices, full);
  const rows = mesh.entryCourses === undefined ? 0 : entryAtlasRows(mesh.entryCourses);
  if (
    mesh.entryCourses !== undefined &&
    (!horizon ||
      mesh.part !== "horizon" ||
      mesh.material !== "survey" ||
      !mesh.courseWidth ||
      !mesh.courseProfile ||
      !rows)
  )
    invalid("entry course atlas");
  let panelTagged = false;
  if (mesh.courseWidth !== undefined) {
    const panel = panelHorizon && mesh.part === "horizon" && mesh.material === "survey" && !!mesh.courseProfile;
    floats(mesh.courseWidth, vertices, false);
    if (
      !surfaceMap?.repeatV ||
      (full &&
        mesh.courseWidth.some((w) => {
          if (w >= 0.25 && w <= 2 || Number.isInteger(w) && w <= -1 && w >= -rows) return false;
          if (panel && unpackPanelEntry(w)) {
            panelTagged = true;
            return false;
          }
          return true;
        }))
    )
      invalid("facade course widths");
  }
  if (mesh.courseProfile !== undefined) {
    floats(mesh.courseProfile, 3 * vertices, false);
    // A course is a normalized 24-bit triplet, decoded once per vertex.
    // The main thread checks shapes only: the worker has scanned each scalar.
    if (
      !mesh.courseWidth ||
      (full && mesh.courseProfile.some((n) => !Number.isInteger(n) || n < 0 || n > 0xffffff))
    )
      invalid("facade course profile");
  }
  if (flow !== undefined) floats(flow, galleryFlowStride(mesh.detail) * vertices, full);
  if (full) {
    if ((rows || panelTagged) && mesh.courseWidth) {
      for (let i = 0; i < indices.length; i += 3) {
        const a = Number(indices[i]),
          b = Number(indices[i + 1]),
          c = Number(indices[i + 2]);
        if (a >= vertices || b >= vertices || c >= vertices) invalid("index outside positions");
        const x = Number(mesh.courseWidth[a]),
          y = Number(mesh.courseWidth[b]),
          z = Number(mesh.courseWidth[c]);
        // A varying between two addresses would read somebody else's wall.
        if (Math.min(x, y, z) < 0 && (x !== y || y !== z)) invalid("mixed entry course ownership");
      }
    } else for (const i of indices) if (i >= vertices) invalid("index outside positions");
  }
  if (surfaceMap !== undefined) {
    if (
      !(surfaceMap.rgba instanceof Uint8Array) ||
      surfaceMap.rgba.length !== 4 * surfaceMap.width * surfaceMap.height
    )
      invalid("texture dimensions");
    floats(surfaceMap.uv, 2 * vertices, false);
    if (full) maps.bytes(surfaceMap, vertices);
  }
  if (surfaces !== undefined) {
    if (!Array.isArray(surfaces)) invalid("surface ranges");
    let offset = 0;
    for (const range of mesh.surfaces ?? []) {
      if (
        !label(range.part) ||
        !label(range.slot) ||
        (range.windowRoom !== undefined &&
          (range.windowOpening === undefined || !isWindowRoom(range.windowRoom))) ||
        (range.windowOpening !== undefined &&
          (mesh.stock !== "glass" ||
            !Number.isInteger(range.windowOpening) ||
            range.windowOpening <= 0 ||
            range.windowOpening > 0xffffff ||
            range.indexCount < 6)) ||
        range.firstIndex !== offset ||
        !Number.isSafeInteger(range.indexCount) ||
        range.indexCount <= 0 ||
        range.indexCount % 3
      )
        invalid("surface ownership");
      offset += range.indexCount;
    }
    if (offset !== indices.length) invalid("incomplete surface ownership");
  }
  return panelTagged;
}

/** @param row - Optional display-only residential estimate from a native job.
 * @returns Whether its quantities are coherent; this never admits more pavement. */
function isParkingReceipt(row: NonNullable<Instance["parking"]>): boolean {
  return !!row && [row.estimatedDwellings, row.targetSpaces, row.capacity, row.placed, row.unmet,
    row.unknownBuildings].every(n => Number.isSafeInteger(n) && n >= 0) &&
    row.placed <= row.capacity && row.unmet === Math.max(0, row.targetSpaces - row.placed) &&
    ["native", "metadata", "mixed", "unknown"].includes(row.confidence);
}

/**
 * @param raw - Worker output, never trusted solely because its TypeScript type matched.
 * @param expected - Stamp saved by the scheduler *before* dispatch, not echoed from raw.
 * @param scan - The worker checks every scalar before transfer. Frame admission repeats
 * the envelope, stream-shape, provenance and byte checks, not a per-vertex scan on the UI.
 * @returns The same packet, without cloning its geometry. Throws before any scene mutation.
 */
export function readPacket(raw: unknown, expected: Stamp, scan: "full" | "frame" = "full"): Packet {
  if (!raw || typeof raw !== "object") invalid("missing response");
  // Narrow the wire format here; the fields are checked before use below.
  const packet = raw as Packet;
  const { stamp, result, sky } = raw as Partial<Packet>;
  if (
    !stamp ||
    !Number.isSafeInteger(stamp.revision) ||
    !Number.isSafeInteger(stamp.epoch) ||
    !page(stamp.page) ||
    ![0, 1, 2].includes(stamp.lod) ||
    stamp.epoch !== expected.epoch ||
    stamp.revision !== expected.revision ||
    !same(stamp.page, expected.page) ||
    stamp.horizon !== expected.horizon ||
    stamp.horizonEntries !== expected.horizonEntries ||
    stamp.apron !== expected.apron ||
    stamp.lod !== expected.lod
  )
    invalid("stale or mismatched job");
  const bounds = expected.apron
    ? apronBounds(expected.page, expected.apron)
    : expected.horizon
      ? sectorBounds(expected.page)
      : pageBounds(expected.page);
  if (
    !result ||
    !Object.is(result.version, 1) ||
    !same(result.page, expected.page) ||
    !same(result.bounds.min, bounds.min) ||
    !same(result.bounds.max, bounds.max) ||
    !Number.isFinite(packet.elapsedMs) ||
    packet.elapsedMs < 0
  )
    invalid("page envelope");
  if (
    !Array.isArray(result.instances) ||
    result.instances.length > LIMITS.instancesPerPage ||
    !Array.isArray(result.issues) ||
    !Array.isArray(result.dependencies) ||
    result.dependencies.length > LIMITS.dependencyPages
  )
    invalid("page collections");
  const charge = measure(packet);
  const pages = new Set([pageKey(expected.page)]);
  for (const dependency of packet.result.dependencies) {
    const id = pageKey(dependency);
    if (!page(dependency) || pages.has(id)) invalid("duplicate or invalid dependency");
    pages.add(id);
  }
  for (const issue of packet.result.issues) {
    if (
      !["invalid", "conflict", "unsupported", "budget", "cancelled", "failed"].includes(
        issue.code,
      ) ||
      !label(issue.message)
    )
      invalid("invalid diagnostic");
  }
  const maps = new GallerySurfaceMapBudget();
  const visited = new Set<GalleryMesh>();
  const panelOwners = new Set<GalleryMesh>();
  function meshes(parts: readonly ProjectedMesh[], horizon = false, panelHorizon = false): void {
    for (const m of parts) {
      if (m.entryCourses !== undefined && !horizon) invalid("non-horizon entry courses");
      if (!panelHorizon && panelOwners.has(m)) invalid("non-horizon panel entry");
      if (visited.has(m)) continue;
      if (checkMesh(m, maps, scan === "full", horizon, panelHorizon)) panelOwners.add(m);
      visited.add(m);
    }
  }
  const ids = new Set<string>();
  for (const item of packet.result.instances) {
    if (
      !label(item.id) ||
      ids.has(item.id) ||
      !label(item.classId) ||
      !label(item.providerId) ||
      !point(item.at) ||
      !Number.isFinite(item.yaw) ||
      (item.contact !== undefined && !isGalleryContactResponse(item.contact)) ||
      (item.outlets !== undefined && !isGalleryPlumeOutlets(item.outlets)) ||
      (item.parking !== undefined && !isParkingReceipt(item.parking)) ||
      !Array.isArray(item.meshes) ||
      !item.meshes.length
    )
      invalid("invalid or duplicate instance");
    ids.add(item.id);
    meshes(
      item.meshes,
      expected.horizon === true &&
        expected.horizonEntries === true &&
        item.providerId === "generation:horizon",
      expected.horizon === true && item.providerId === "generation:horizon",
    );
  }
  if (sky) {
    if (
      !point(sky.sun) ||
      !tint(sky.color) ||
      !Number.isFinite(sky.intensity) ||
      sky.intensity < 0 ||
      !Array.isArray(sky.stars)
    )
      invalid("sky");
    meshes(sky.stars);
  }
  if (expected.apron && !result.issues.length) {
    const item = packet.result.instances[0];
    if (
      sky ||
      stamp.horizon ||
      stamp.lod !== 2 ||
      result.dependencies.length ||
      result.instances.length !== 1 ||
      !item ||
      item.classId !== "survey" ||
      item.providerId !== "generation:apron" ||
      item.at.y !== 0 ||
      item.yaw !== 0 ||
      !same(item.at, bounds.min) ||
      !item.meshes.some((m) => m.part === "terrain")
    )
      invalid("missing or invalid terrain apron");
  }
  if (expected.horizon && !result.issues.length) {
    const cells = new Set<string>();
    if (
      sky ||
      result.dependencies.length ||
      stamp.lod !== 2 ||
      stamp.page.x % 2 ||
      stamp.page.z % 2
    )
      invalid("distant sector envelope");
    for (const i of packet.result.instances) {
      const a = i.at;
      if (
        i.providerId !== "generation:horizon" ||
        i.classId !== "survey" ||
        i.yaw !== 0 ||
        a.y !== 0 ||
        a.x % PAGE_SIZE ||
        a.z % PAGE_SIZE ||
        a.x < bounds.min.x ||
        a.x >= bounds.max.x ||
        a.z < bounds.min.z ||
        a.z >= bounds.max.z ||
        !i.meshes.some((m) => m.part === "terrain")
      )
        invalid("distant owner or missing terrain");
      cells.add(pageKey(a));
    }
    if (
      cells.size !== result.instances.length ||
      cells.size !==
        ((bounds.max.x - bounds.min.x) * (bounds.max.z - bounds.min.z)) / (PAGE_SIZE * PAGE_SIZE)
    )
      invalid("incomplete distant sector");
  }
  checked.set(packet, charge);
  return packet;
}

/** @param meshes - One native occurrence, scoped to the current session.
 * @param full - The compute worker owns linear vertex checks. The host repeats
 * stream and offset checks before allowing the candidate onto the GPU.
 * @returns Unique storage and byte charge including semantic intervals. */
export function measureBuilding(meshes: readonly ProjectedMesh[], full: boolean) {
  const charge = measure(meshes);
  const maps = new GallerySurfaceMapBudget();
  for (const mesh of meshes) {
    if (!mesh.surfaces || mesh.surfaceMap || mesh.flow || mesh.courseWidth || mesh.courseProfile || mesh.entryCourses)
      invalid("unsupported native fracture channels");
    checkMesh(mesh, maps, full);
  }
  return charge;
}
