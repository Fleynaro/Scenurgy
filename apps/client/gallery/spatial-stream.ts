import type { GallerySpatialPlan, GalleryModel, GameCellLod as L } from "@scenurgy/asset-sdk";
type Eye = readonly [number, number, number];
export type Need = { id: string; lod: L; d: number };
const band = { near: 0, mid: 1, far: 2 } as const;
/** Camera and ownership bounds are in native metres. Ignore render FPS: the result is pure and deterministic. */
export function demand(p: GallerySpatialPlan, eye: Eye, previous: ReadonlyMap<string, L>): Need[] {
  const [x, y, z] = eye,
    m = p.hysteresis;
  if (y > p.overviewHeight + (previous.has("overview") ? -m : m)) {
    const within = p.cells.some(
      ({ box: [a, b, c, d] }) =>
        Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - z, 0, z - d)) <= p.far * 4,
    );
    return within ? [{ id: "overview", lod: "far", d: 0 }] : [];
  }
  const out: Need[] = [];
  for (const c of p.cells) {
    const [x0, z0, x1, z1] = c.box,
      hor = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)),
      d = Math.hypot(hor, Math.max(0, y - 7) * 0.65),
      old = previous.get(c.id);
    const bound = (l: L, n: number) => n + (old === undefined ? 0 : band[old] <= band[l] ? m : -m);
    const lod: L | undefined =
      d <= bound("near", p.near)
        ? "near"
        : d <= bound("mid", p.mid)
          ? "mid"
          : d <= bound("far", p.far)
            ? "far"
            : undefined;
    if (lod) out.push({ id: c.id, lod, d });
  }
  return out.sort((a, b) => a.d - b.d || a.id.localeCompare(b.id));
}
type Ready = { lod: L; m: GalleryModel; bytes: number; tris: number };
export interface SpatialStats {
  near: number;
  mid: number;
  far: number;
  overview: boolean;
  triangles: number;
  bytes: number;
  queued: number;
  builds: number;
  milliseconds: number;
  errors: number;
}
const zero = (): SpatialStats => ({
  near: 0,
  mid: 0,
  far: 0,
  overview: false,
  triangles: 0,
  bytes: 0,
  queued: 0,
  builds: 0,
  milliseconds: 0,
  errors: 0,
});
export const emptyStats = zero();
/** Two bounded jobs can fetch independently. No stale result can replace the current LOD or reattach
 * a departed cell. Retain the previous mesh until its replacement is ready. A tiny LRU saves visited
 * LODs only for currently eligible cells; leaving the radius frees their CPU and GPU data. */
export class SpatialSession {
  private live = new Map<string, Ready>();
  private desired = new Map<string, Need>();
  private cache = new Map<string, Ready>();
  private pending = new Map<string, { lod: L; cancel: () => void }>();
  private errors = new Set<string>();
  private dead = false;
  private eye?: Eye;
  private built = 0;
  private ms = 0;
  private bad = 0;
  constructor(
    readonly plan: GallerySpatialPlan,
    readonly request: (
      id: string,
      lod: L,
      done: (model: GalleryModel | undefined, millis: number) => void,
    ) => () => void,
    readonly set: (changes: readonly { id: string; model?: GalleryModel }[]) => void,
    readonly stats: (v: SpatialStats) => void,
    readonly capacity = 2,
  ) {}
  update(x: number, y: number, z: number) {
    if (this.dead || ![x, y, z].every(Number.isFinite)) return;
    if (this.eye && Math.hypot(x - this.eye[0], y - this.eye[1], z - this.eye[2]) < 1) return;
    this.eye = [x, y, z];
    const n = demand(this.plan, this.eye, new Map([...this.desired].map(([id, q]) => [id, q.lod])));
    this.desired = new Map(n.map((q) => [q.id, q]));
    const remove: { id: string }[] = [];
    for (const [id, a] of this.live)
      if (!this.desired.has(id)) {
        this.live.delete(id);
        remove.push({ id });
      }
    if (remove.length) this.set(remove);
    for (const [id, j] of this.pending)
      if (this.desired.get(id)?.lod !== j.lod) {
        this.pending.delete(id);
        j.cancel();
      }
    for (const [k] of this.cache) if (!this.desired.has(k.split("/")[0]!)) this.cache.delete(k);
    this.pump();
  }
  private put(id: string, r: Ready) {
    const old = this.live.get(id);
    if (old) {
      this.cache.set(id + "/" + old.lod, old);
      while (
        this.cache.size > 8 ||
        [...this.cache.values()].reduce((s, q) => s + q.bytes, 0) > 12 * 1024 * 1024
      )
        this.cache.delete(this.cache.keys().next().value!);
    }
    this.live.set(id, r);
    this.set([{ id, model: r.m }]);
  }
  private pump() {
    if (this.dead) return;
    for (const { id, lod } of this.desired.values()) {
      if (this.live.get(id)?.lod === lod || this.pending.has(id) || this.errors.has(id + "/" + lod))
        continue;
      const k = id + "/" + lod,
        r = this.cache.get(k);
      if (r) {
        this.cache.delete(k);
        this.put(id, r);
        continue;
      }
      if (this.pending.size >= this.capacity) break;
      const j = { lod, cancel: () => {} };
      this.pending.set(id, j);
      j.cancel = this.request(id, lod, (m, ms) => {
        if (this.dead || this.pending.get(id) !== j) return;
        this.pending.delete(id);
        if (this.desired.get(id)?.lod === lod) {
          if (m) {
            const bytes = m.meshes.reduce(
                (s, a) =>
                  s + a.positions.byteLength + a.indices.byteLength + (a.normals?.byteLength ?? 0),
                0,
              ),
              tris = m.meshes.reduce((s, a) => s + a.indices.length / 3, 0);
            this.built++;
            this.ms += ms;
            this.put(id, { lod, m, bytes, tris });
          } else {
            this.bad++;
            this.errors.add(k);
          }
        }
        this.pump();
      });
    }
    const s = zero();
    s.builds = this.built;
    s.errors = this.bad;
    s.milliseconds = this.ms;
    for (const [id, r] of this.live) {
      if (id === "overview") s.overview = true;
      else s[r.lod]++;
      s.triangles += r.tris;
      s.bytes += r.bytes;
    }
    s.queued = [...this.desired.values()].filter(
      ({ id, lod }) => this.live.get(id)?.lod !== lod && !this.errors.has(id + "/" + lod),
    ).length;
    this.stats(s);
  }
  close(removeDraws=true) {
    if (this.dead) return;
    this.dead = true;
    for (const p of this.pending.values()) p.cancel();
    this.pending.clear();
    this.cache.clear();
    this.desired.clear();
    if (removeDraws && this.live.size) this.set([...this.live.keys()].map((id) => ({ id })));
    this.live.clear();
  }
}
