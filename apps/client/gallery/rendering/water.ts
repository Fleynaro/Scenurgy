import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { GalleryModel, GalleryWater } from "@scenurgy/asset-sdk";
import { mechanismAddressKey } from "@scenurgy/asset-sdk/mechanisms";
import type { InteractionPlayer } from "../interactions/player";

/** Eight pressure samples span a solved ballistic travel interval. Retain the
 * TRUE input history, rather than moving a cut-off along a newly assigned
 * constant: several rapid pump toggles can be airborne simultaneously.
 * A channel marked as shut still has a tail until its last packet lands. */
export class WaterClock {
  readonly pressure = new Float32Array(8);
  readonly jets: Mesh[] = [];
  phase = 0;
  azimuth = 0;
  private value = 1;
  private elapsed = 0;
  private readonly history = new Float32Array(9);
  private readonly interval: number;
  private revision = -1;
  private readonly ring: InteractionPlayer["controls"][number] | undefined;
  private readonly player: InteractionPlayer | undefined;
  /** @param field - Immutable, checked fluid declaration.
   * @param player - Instance-local controls, unnecessary for passive water. */
  constructor(
    readonly field: GalleryWater,
    player?: InteractionPlayer,
  ) {
    const spray = field.spray;
    this.player = player;
    this.interval = (spray?.travel ?? 1) / 7;
    if (!spray) return;
    if (!player) throw Error("Unbound water drive");
    const distributor = spray.distributor;
    this.ring =
      distributor &&
      player.controls.find((c) => mechanismAddressKey(c) === mechanismAddressKey(distributor));
    this.readDrive();
    this.pressure.fill(this.value);
    this.history.fill(this.value);
  }
  /** Only mechanical updates need a new reading. An idle visual time step
   * must not allocate states or invalidate the control panel. */
  private readDrive() {
    const s = this.field.spray,
      p = this.player;
    if (!s || !p || p.revision() === this.revision) return;
    this.revision = p.revision();
    this.value = p.read(s).current;
    this.azimuth = this.ring ? p.read(this.ring).current : s.phase;
  }
  /** @param dt - Seconds since the previous visible paint; discard stalls.
   * @param marks - Borrowed selection overlays, never allowed to outlive a stream.
   * @returns Whether another time sample can affect any live draw. */
  advance(dt: number, marks: ReadonlyMap<Mesh, Mesh>) {
    this.readDrive();
    this.phase = (this.phase + dt) % (64 * Math.PI);
    if (!this.field.spray) return true;
    this.elapsed += dt;
    while (this.elapsed >= this.interval) {
      this.elapsed -= this.interval;
      this.history.copyWithin(1, 0, 8);
      this.history[0] = this.value;
    }
    const weight = this.elapsed / this.interval;
    this.pressure[0] = this.value;
    let visible = this.value > 0;
    for (let i = 1; i < 8; i++) {
      const v = Number(this.history[i]) * (1 - weight) + Number(this.history[i - 1]) * weight;
      this.pressure[i] = v;
      visible ||= v > 0;
    }
    for (const mesh of this.jets) {
      mesh.isVisible = visible;
      const mark = marks.get(mesh);
      if (mark) mark.isVisible = visible;
    }
    return visible;
  }
}

/** Renderer-owned bindings for a single displayed instance. No global
 * interval, shader singleton, or polling of names/colours. */
export class WaterBank {
  private readonly domains = new Map<string, number>();
  private readonly clocks: WaterClock[] = [];
  moving = false;
  /** @param model - Worker-partitioned, independently owned surface domains. */
  install(model: GalleryModel) {
    for (const [index, f] of (model.water ?? []).entries()) {
      for (const part of f.surfaces) this.domains.set(part, 2 * index);
      for (const part of f.spray?.parts ?? []) this.domains.set(part, 2 * index + 1);
    }
  }
  /** @param model - Same projection. @param player - Controls after continuation. */
  bind(model: GalleryModel, player?: InteractionPlayer) {
    for (const field of model.water ?? []) this.clocks.push(new WaterClock(field, player));
  }
  /** @param owner - Exact stable part. @returns One pool or spray domain. */
  domain(owner: string) {
    return this.domains.get(owner);
  }
  /** @param domain - Domain from a retained draw. */
  clock(domain: number) {
    const c = this.clocks[domain >> 1];
    if (!c) throw Error("Unbound water surface");
    return c;
  }
  /** @param seconds - Visible paint delta. @param marks - Selection overlays. */
  step(seconds: number, marks: ReadonlyMap<Mesh, Mesh>) {
    this.moving = false;
    for (const c of this.clocks)
      if (c.advance(Math.max(0, Math.min(seconds, 0.1)), marks)) this.moving = true;
  }
  /** Release renderer and subscriber references on every projection change. */
  clear() {
    this.moving = false;
    this.domains.clear();
    this.clocks.length = 0;
  }
}
