/** Authored, texture-free physical kit. One requested representation at a time. */
export type Point = [number, number, number];
export type Face = [number, number, number];
export type Coat =
  | "hull" | "shell" | "liner" | "foil" | "bearing" | "glass" | "frame"
  | "cushion" | "collar" | "lamp" | "amber" | "glow";
export interface KitIsland {
  /** Original primitive and semantic island identities, not array offsets. */
  readonly i: number;
  readonly g: number;
  readonly owner: string;
  readonly coat: Coat;
  /** Same ordered faces and independent normal corners as the local prototype. */
  readonly F: readonly Face[];
  readonly points: readonly Point[];
  readonly n: Float32Array;
}
interface Packed {
  readonly packed: string;
  readonly bytes: number;
  readonly sha256: string;
}
export interface Kit {
  readonly kits: readonly KitIsland[];
  readonly outline: readonly Point[];
}

const tiers = [
  () => import("./near"),
  () => import("./mid"),
  () => import("./far"),
] as const;
const cache = new Map<0|1|2, Promise<Kit>>();
const sizes = [865000, 485000, 225000] as const;
// The Near chair retains its small original semantic components. The
// existing Mid/Far envelopes are unchanged; no budget is raised there.
const indexLimits = [49200, 45600, 45600] as const;
const coatNames = new Set<string>([
  "hull", "shell", "liner", "foil", "bearing", "glass", "frame",
  "cushion", "collar", "lamp", "amber", "glow",
]);

/**
 * @param level - Computed from the stable near/mid/far inspector setting.
 * @returns Shared immutable working stock, never transferred to Babylon.
 */
export function loadKit(level: 0|1|2): Promise<Kit> {
  const prior = cache.get(level);
  if (prior) return prior;
  const request = tiers[level]().then((blob) => decodeKit(blob, level)).catch((reason: unknown) => {
    cache.delete(level);
    throw reason;
  });
  cache.set(level, request);
  return request;
}

/**
 * @param data - Generated immutable single-member gzip, no URLs or loaded strings.
 * @param level - Requested bake level, included in the signed content.
 * @returns Admitted geometry and local semantic data after exact bound checks.
 */
async function decodeKit(data: Packed, level: 0|1|2): Promise<Kit> {
  const { packed, bytes, sha256 } = data;
  if (!Number.isSafeInteger(bytes) || bytes <= 8 || bytes > sizes[level] ||
      packed.length > sizes[level] * 2) throw Error("Eta-2 kit size");
  const compressed = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0));
  // Limit the total expansion before aggregating into one contiguous byte buffer.
  const reader = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  const body = new Uint8Array(bytes);
  let written = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      if (next.value.length > bytes - written) throw Error("Eta-2 kit expanded beyond its budget");
      body.set(next.value, written);
      written += next.value.length;
    }
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    reader.releaseLock();
  }
  const check = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", body)),
    (n) => n.toString(16).padStart(2, "0")).join("");
  if (written !== bytes || check !== sha256) throw Error("Eta-2 kit checksum");
  const view = new DataView(body.buffer);
  if (view.getUint32(0, false) !== 0x45325639 ||
      view.getUint8(4) !== level || view.getUint8(5) !== 16) throw Error("Eta-2 kit edition");
  const n = view.getUint16(6, true);
  if (n < 4 || n > 500) throw Error("Eta-2 fit island count");
  let cursor = 8;
  const text = new TextDecoder("utf-8", { fatal: true });
  /** @param length - Number of local bytes. @returns Checked offset and advances cursor. */
  const take = (length: number) => {
    if (!Number.isSafeInteger(length) || length < 0 || length > bytes - cursor)
      throw Error("Eta-2 kit array outside its member");
    const at = cursor;
    cursor += length;
    return at;
  };
  /** @returns Exact original Float32 tuple after finite-value admission. */
  const point = (): Point => {
    const at = take(12);
    const p: Point = [view.getFloat32(at, true), view.getFloat32(at+4, true), view.getFloat32(at+8, true)];
    if (!p.every(Number.isFinite)) throw Error("Invalid Eta-2 vector");
    return p;
  };
  const outline = Array.from({ length: 16 }, point);
  const kits: KitIsland[] = [];
  const identities = new Set<string>();
  let total = 0;
  for (let k = 0; k < n; k++) {
    const h = take(12);
    const i = view.getUint8(h), g = view.getUint16(h+1, true);
    const ownerBytes = view.getUint8(h+3), coatBytes = view.getUint8(h+4);
    const vertices = view.getUint16(h+6, true), indices = view.getUint32(h+8, true);
    const identity = i + ":" + g;
    if (![0, 1, 3, 4].includes(i) || identities.has(identity) ||
        !vertices || !indices || indices % 3 || vertices > indices || total + indices > indexLimits[level])
      throw Error("Invalid compact Eta-2 island");
    identities.add(identity);
    total += indices;
    const owner = text.decode(body.subarray(take(ownerBytes), cursor));
    const coat = text.decode(body.subarray(take(coatBytes), cursor));
    if (!/^[a-z.]{2,32}$/u.test(owner) || !coatNames.has(coat))
      throw Error("Unexpected Eta-2 material/owner");
    const points = Array.from({ length: vertices }, point);
    const normals = new Float32Array(vertices * 3);
    for (let j = 0; j < vertices; j++) normals.set(point(), j * 3);
    const F: Face[] = [];
    const base = take(indices * 2);
    for (let j = 0; j < indices; j += 3) {
      const at = base + j * 2;
      const a = view.getUint16(at, true), b = view.getUint16(at+2, true), c = view.getUint16(at+4, true);
      if (Math.max(a,b,c) >= vertices || a === b || b === c || a === c)
        throw Error("Invalid Eta-2 triangle index");
      F.push([a,b,c]);
    }
    kits.push({ i, g, owner, coat: coat as Coat, F, points, n: normals });
  }
  if (cursor !== bytes) throw Error("Trailing data in Eta-2 fit kit");
  return { kits, outline };
}

