import { pavedTop, type Footway } from "./footway";
import { buildRefugePavement, type RefugeProfile } from "./refuge-crossing";
import { priorityTableProfile, type PriorityTableEnd, type PriorityTableProfile } from "./priority-table";
import { channelSector, type guidewayCutters } from "./interchange/motor-bands";
import { droppedCrossings, type DriveCut } from "./dropped-crossings";
import { cross, dot, offset, routeFrame, shift, sub } from "../core/index";
import type { Point, RouteFrame, RoutePath } from "../core/index";
import type { RouteSkin } from "../core/skin";
import { prism, stations } from "../core/sweep";
import { admitRoad, roadSection } from "./section";
import type { RoadSettings } from "./section";
import {
  fillRutWater,
  repair,
  treatment,
  wearInset,
  type roadExposure,
  type RutTreatment,
} from "./exposure";

/** @param head - Deterministic input. @param lane - Lane address.
 * @param bay - Section address. @param salt - Mutually independent purpose.
 * @returns Stable [0,1). No global random stream or LOD-dependent consumption. */
function noise(head: number, lane: number, bay: number, salt: number) {
  let x =
    head ^
    Math.imul(lane + 1, 0x85ebca6b) ^
    Math.imul(bay + 1, 0x27d4eb2d) ^
    Math.imul(salt + 1, 0xc2b2ae35);
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
/** @param a - Lower sample. @param b - Upper sample. @param t - Interpolation.
 * @returns Position exactly on a polygon edge, not an unrelated analytic arc. */
const mix = (a: Point, b: Point, t: number) => shift(a, sub(b, a), t);
/**
 * One route skin in its local road section. Horizontal coordinates are
 * centre-line metres (not normalized UVs). A single station array is reused
 * for every edge, pavement, paint clip, trim and collision face.
 */
export class Pavement {
  readonly frames: readonly RouteFrame[];
  readonly section: ReturnType<typeof roadSection>;
  readonly step: number;
  readonly bays: number;
  readonly damaged = new Set<number>();
  readonly table: PriorityTableProfile | undefined;
  private readonly levelFrames: readonly RouteFrame[] | undefined;
  private rutFits = 0;
  private repairFits = 0;
  /** @param skin - Receiver. @param id - Edge address. @param path -
   * Finished alignment. @param p - Validated dimensions. @param verticalDepth -
   * Exact two-station planar slab with vertical, rather than normal, depth.
   * The caller must have admitted a straight constant-grade one-bay section.
   * @param tableEnd - Optional planner-owned flat, isolated feeder crossing. */
  constructor(
    readonly skin: RouteSkin,
    readonly id: string,
    readonly path: RoutePath,
    readonly p: RoadSettings,
    readonly verticalDepth?: true,
    readonly exposure?: ReturnType<typeof roadExposure>,
    readonly cuts?: readonly DriveCut[],
    readonly footway?: Footway,
    tableEnd?: PriorityTableEnd,
    readonly refuge?: RefugeProfile,
  ) {
    admitRoad(path, p);
    if (
      verticalDepth &&
      (path.bend || path.bank || path.easing || p.walkLeft || p.walkRight || p.holes)
    )
      throw new RangeError("Vertical grade strip requires one straight intact slab");
    // A constant-grade plane needs no extra stations; intermediate Float32
    // rounding would otherwise kink an exact foundation/support interface.
    const base = verticalDepth ? [routeFrame(path, 0), routeFrame(path, 1)] : stations(path);
    this.step = path.length / (base.length - 1);
    if (tableEnd && (verticalDepth || path.bend || path.rise || path.bank || cuts?.length ||
        !footway || footway.postfit || p.crossing || p.holes || exposure ||
        Math.min(p.walkLeft,p.walkRight) < 1.25))
      throw new RangeError("Priority table is not an independently admitted level crossing");
    this.table = tableEnd ? priorityTableProfile(path.length,tableEnd,p.curb,base.length-1) : undefined;
    // Move only the wearing stripe's datum. A pedestrian stays at the old
    // sidewalk height; the kerb tapers away into the road at the flush top.
    this.levelFrames = this.table?.stations.map(s=>routeFrame(path,s/path.length));
    this.frames = this.levelFrames?.map((frame,i)=>{
      const lift=this.table!.lift(this.table!.stations[i]!);
      return lift ? {...frame,center:shift(frame.center,[0,1,0],lift)} : frame;
    }) ?? base;
    this.bays = this.frames.length - 1;
    this.section = roadSection(p);
  }
  /** @param i - Inclusive frame index. @returns Actual structural cross-section. */
  frame(i: number) {
    const f = this.frames[i];
    if (!f) throw new RangeError("Station outside section");
    return f;
  }
  /** @param i - Inclusive station index. @returns Station before local elevation. */
  station(i: number) { return this.table?.stations[i] ?? i*this.step; }
  /** @param i - Bay index. @returns Real cut length, preserving ordinary grid arithmetic. */
  span(i: number) { return this.table ? this.station(i+1)-this.station(i) : this.step; }
  /** @param s - A signed path station. @returns The containing road bay index. */
  private bay(s: number) {
    let low=0, high=this.bays;
    while (high-low>1) {
      const n=(low+high)>>>1;
      if(this.station(n)<=s) low=n;
      else high=n;
    }
    return low;
  }
  /** @param i - Inclusive station index. @returns Undisturbed sidewalk datum. */
  private walkFrame(i: number) { return this.levelFrames?.[i] ?? this.frame(i); }
  /** @param s - Length coordinate. @param x - Signed lateral position.
   * @param h - Normal height. @returns Chord-interpolated point; decorative
   * strips must meet the same piecewise support as the driving surface. */
  point(s: number, x: number, h = 0): Point {
    if(this.table) {
      const q=Math.max(0,Math.min(s,this.path.length)), i=this.bay(q);
      return mix(offset(this.frame(i),x,h),offset(this.frame(i+1),x,h),(q-this.station(i))/this.span(i));
    }
    const u = Math.max(0, Math.min(this.bays, s / this.step));
    const index = Math.min(this.bays - 1, Math.floor(u));
    return mix(offset(this.frame(index), x, h), offset(this.frame(index + 1), x, h), u - index);
  }
  /**
   * @param name - Stable occurrence. @param material - Palette slot.
   * @param s0 - Start. @param s1 - End. @param x0 - Left. @param x1 - Right.
   * @param h - Optical overlay offset. @param skipDamage - Keep joints off
   * the shell above real crater openings. Intersect every touched bay
   * independently; the final short dash cannot run into the next hub.
   */
  ribbon(
    name: string,
    material: string,
    s0: number,
    s1: number,
    x0: number,
    x1: number,
    h: number,
    skipDamage = false,
  ) {
    const first = this.table ? this.bay(s0) : Math.max(0, Math.floor(s0 / this.step));
    const stop = this.table ? this.bay(s1)+1 : Math.min(this.bays, Math.ceil(s1 / this.step));
    for (let i = first; i < stop; i++) {
      if (skipDamage && this.damaged.has(i)) continue;
      const start = Math.max(s0,this.station(i)), end = Math.min(s1,this.station(i+1));
      if (end - start < 1e-5) continue;
      this.skin.quad(
        this.id + "." + name,
        material,
        this.point(start, x0, h),
        this.point(end, x0, h),
        this.point(end, x1, h),
        this.point(start, x1, h),
      );
    }
  }
  /** @param lane - Stable zero-based lane. @param i - Structural bay.
   * @param x - Left lane boundary. @param name - Slab label.
   * A damaged bay replaces its entire intact top, not a disk laid over it.
   * Connect a rectangular outer ring to a smaller irregular elliptical rim,
   * then erode inwards to the floor. The tyre and optical triangles coincide. */
  crater(lane: number, i: number, x: number, name: string, look?: RutTreatment) {
    const p = this.p,
      rand = look?.random ?? ((j: number) => noise(p.seed, lane, i, j));
    const s0 = this.station(i), sw = this.span(i);
    const w = p.laneWidth,
      inset = look ? wearInset(p, this.exposure) : 0,
      cx = look
        ? x + inset + (w - 2 * inset) * (0.36 + 0.28 * rand(7))
        : x + w * (0.36 + 0.28 * rand(7)),
      cs = s0 + sw * (0.36 + 0.28 * rand(9));
    const suggested = Math.min(sw, w) * 0.29 * (look?.scale ?? p.holeSize);
    const radius = look
      ? Math.min(suggested, Math.min(cx - x - inset, x + w - cx - inset) * 0.94)
      : suggested;
    const depth = look?.depth ?? p.holeDepth * (0.55 + 0.45 * rand(8));
    const floor = this.point(cs, cx, -depth);
    const edge: Point[] = [],
      rim: Point[] = [],
      base: Point[] = [];
    for (let k = 0; k < 8; k++) {
      // Begin at (-X,-Z) and proceed towards -X,+Z, counterclockwise from above.
      const angle = (-3 * Math.PI) / 4 - (k * Math.PI) / 4;
      const u = Math.cos(angle),
        v = Math.sin(angle),
        r = radius * (0.75 + 0.25 * rand(20 + k));
      edge.push(
        this.point(
          s0 + (sw * (1 + Math.round(v * 1.2))) / 2,
          x + (w * (1 + Math.round(u * 1.2))) / 2,
        ),
      );
      rim.push(this.point(cs + r * v, cx + r * u));
      base.push(this.point(cs + r * 0.58 * v, cx + r * 0.58 * u, -depth * 0.82));
    }
    const id = name + (look ? ".rut." : ".pothole.") + String(i);
    for (let k = 0; k < 8; k++) {
      const j = (k + 1) % 8;
      const a = edge[k],
        b = edge[j],
        c = rim[j],
        d = rim[k],
        e = base[k],
        f = base[j];
      if (!a || !b || !c || !d || !e || !f) throw new RangeError("Incomplete erosion ring");
      this.skin.quad(name, "road", a, b, c, d, true);
      // Only legacy gallery holes use non-routing chip stock. Every
      // real tyre witness of the installed depression remains routes:road.
      this.skin.quad(id + ".rim", look ? "road" : "chip", d, c, f, e, true);
      this.skin.tri(id + ".basin", look ? "road" : "chip", e, f, floor, true);
      if (look && this.skin.lod < 2) {
        const lift = (p: Point) => shift(p, [0, 1, 0], 0.0012);
        this.skin.quad(id + ".aggregate", "fracture", lift(d), lift(c), lift(f), lift(e));
        this.skin.tri(id + ".aggregate", "fracture", lift(e), lift(f), lift(floor));
      }
    }
    if (look) fillRutWater(this, id + ".water", rim, base, floor, look);
    else this.damaged.add(i);
  }
  /** @param lane - Zero-based running strip.
   * @param limits - Signed lateral metre bounds of a measured tram-side
   * lane, when different from the ordinary road's inferred paint section.
   * Its whole width is one physical wearing strip for wheel and spawn
   * observers. Like other tram stock it does not get independent erosion. */
  lane(lane: number, limits?: readonly [number, number]) {
    const { p, section, skin } = this;
    const l = limits?.[0] ?? -section.running + lane * p.laneWidth,
      r = limits?.[1] ?? l + p.laneWidth;
    const name = this.id + ".lane." + String(lane);
    for (let i = 0; i < this.bays; i++) {
      const a = this.frame(i),
        b = this.frame(i + 1);
      const rand = (salt: number) => noise(p.seed, lane, i, salt);
      const start = this.station(i), step = this.span(i);
      const table = this.table && start < this.table.end && start + step > this.table.start;
      const reserved = !!limits || table ||
        (p.crossing & 1 && start < p.crossDepth + 1) ||
        (p.crossing & 2 && start + step > this.path.length - p.crossDepth - 1);
      if (!reserved && rand(0) < p.holes) {
        this.crater(lane, i, l, name);
        continue;
      }
      const exposure = this.exposure;
      const style =
        exposure &&
        !reserved &&
        treatment(this, exposure, i, l, skin.lod < 2 && this.repairFits < exposure.repairLimit);
      // Only the structural rut counter can exhaust the physical budget.
      // Far omits aggregate caps/repair islands; its tyre plane cannot change.
      if (style && style.kind === "rut" && this.rutFits < exposure.rutLimit) {
        this.crater(lane, i, l, name, style.rut);
        this.rutFits++;
        continue;
      }
      const A = offset(a, l),
        B = offset(b, l),
        C = offset(b, r),
        D = offset(a, r);
      // Reject a folded swept profile before printing an upward-facing label
      // on a triangle that actually faces into the roadbed.
      if (
        dot(cross(sub(B, A), sub(C, A)), a.up) <= 0 ||
        dot(cross(sub(C, A), sub(D, A)), b.up) <= 0
      )
        throw new RangeError("Folded lane surface");
      const top = table && start >= this.table!.plateauStart-1e-7 && start+step <= this.table!.plateauEnd+1e-7;
      skin.quad(table ? name+(top ? ".priority-table.plateau" : ".priority-table.ramp") : name,
        "road", A, B, C, D, true);
      if (style && style.kind === "repair") {
        repair(this, l, i, style.random, name + ".repair." + String(i));
        this.repairFits++;
      }
      if (skin.lod === 0 && !reserved && rand(1) < p.crackDensity) {
        const id = name + ".crack." + String(i);
        let x = l + p.laneWidth * (0.21 + 0.15 * rand(2)),
          s = start + 0.13 * step;
        for (let j = 0; j < 4; j++) {
          const y = l + p.laneWidth * (0.28 + 0.13 * j + 0.11 * rand(30 + j)),
            end = s + 0.18 * step;
          const thickness = 0.009 + 0.019 * rand(40 + j);
          skin.quad(
            id,
            "chip",
            this.point(s, x, 0.003),
            this.point(end, y, 0.003),
            this.point(end, y + thickness, 0.003),
            this.point(s, x + thickness, 0.003),
          );
          x = y;
          s = end;
        }
      }
    }
  }
  /** @param leftSide - true for negative local X. @param start - Close
   * terminal back face. @param end - Close front face. Sidewalk strips are
   * continuous solid raised paths, not collisions approximated by road width. */
  side(leftSide: boolean, start: boolean, end: boolean) {
    const { skin, p, section } = this;
    const { half, running } = section;
    const w = leftSide ? p.walkLeft : p.walkRight;
    const tag = leftSide ? "left" : "right";
    const x0 = leftSide ? -half - w : half,
      x1 = x0 + w;
    const l = leftSide ? -half : running,
      r = leftSide ? -running : half;
    const name = this.id + "." + tag;
    const lowered = droppedCrossings(this, leftSide ? -1 : 1, start, end);
    const stock = this.footway;
    // Straight, level pavement is a single plane even across many bays.
    // Keep the measured support per bay. Merge at most four consecutive
    // bays in the visible layer to keep the drive sampler's grid compact.
    // Bends, changes of grade and subsequent height-field fits require
    // every original chord on both the pavement and the kerb.
    const flat = !this.path.bend && !this.path.rise && !this.path.bank && !stock?.postfit;
    for (let i = 0; i < this.bays; i++) {
      const a = this.frame(i),
        b = this.frame(i + 1);
      if (p.shoulder)
        skin.quad(
          name + ".shoulder",
          "verge",
          offset(a, l),
          offset(b, l),
          offset(b, r),
          offset(a, r),
          true,
        );
      if (!w || lowered) continue;
      const u=this.walkFrame(i), v=this.walkFrame(i+1);
      if (p.curb) {
        // Only the inside face approaches the raised wearing surface. Do
        // not move the bank or dispatch a degenerate collider at the crest.
        const a0 = offset(leftSide ? u : a, x0),
          a1 = offset(leftSide ? a : u, x1),
          b0 = offset(leftSide ? v : b, x0),
          b1 = offset(leftSide ? b : v, x1);
        const A = offset(u, x0, p.curb),
          B = offset(v, x0, p.curb),
          C = offset(v, x1, p.curb),
          D = offset(u, x1, p.curb);
        const left = name + (leftSide ? ".fascia" : ".kerb");
        const right = name + (leftSide ? ".kerb" : ".fascia");
        if (!this.table || leftSide || B[1]-b0[1]>1e-6) skin.tri(left,"kerb",a0,b0,B,true);
        if (!this.table || leftSide || A[1]-a0[1]>1e-6) skin.tri(left,"kerb",a0,B,A,true);
        if (!this.table || !leftSide || D[1]-a1[1]>1e-6) skin.tri(right,"kerb",a1,D,C,true);
        if (!this.table || !leftSide || C[1]-b1[1]>1e-6) skin.tri(right,"kerb",a1,C,b1,true);
        if (!i && start) skin.quad(name + ".endcap.start", "kerb", a0, A, D, a1, true);
        if (i === this.bays - 1 && end) skin.quad(name + ".endcap.end", "kerb", b0, b1, C, B, true);
      }
      if (stock) {
        skin.contactQuad(
          offset(u, x0, p.curb), offset(v, x0, p.curb),
          offset(v, x1, p.curb), offset(u, x1, p.curb),
        );
        if (flat && i % 4) continue;
        const next = flat ? this.walkFrame(Math.min(this.bays, i + 4)) : v;
        const from = leftSide ? u : next, to = leftSide ? next : u;
        const edge = leftSide ? x1 : x0, outside = leftSide ? x0 : x1;
        pavedTop(
          skin, name + ".sidewalk", stock,
          offset(from, edge, p.curb), offset(from, outside, p.curb),
          offset(to, outside, p.curb), offset(to, edge, p.curb),
        );
        continue;
      }
      skin.quad(
        name + ".sidewalk",
        "walk",
        offset(a, x0, p.curb),
        offset(b, x0, p.curb),
        offset(b, x1, p.curb),
        offset(a, x1, p.curb),
        true,
      );
    }
    if (!w || lowered || stock) return;
    if (skin.lod < 2) {
      const a = leftSide ? x1 - 0.12 : x0;
      this.ribbon(tag + ".edging", "kerb", 0, this.path.length, a, a + 0.12, p.curb + 0.002);
      if (!skin.lod)
        for (let i = 1; i * p.walkPitch < this.path.length; i++) {
          const s = i * p.walkPitch;
          this.ribbon(
            tag + ".joint." + String(i),
            "joint",
            s - 0.009,
            s + 0.009,
            x0,
            x1,
            p.curb + 0.004,
          );
        }
    }
  }
  /** @param start - Exposed start. @param end - Exposed end.
   * @param reserve - Half of a certified central non-motor guideway (m), or zero.
   * @param curve - Shared guideway cuts for the short level throats of a
   * bend only. This stock matches the cut in the neighbouring hub fan.
   * @returns Number of bays containing actual cut-outs. The coarse
   * representation omits hardware, not raised surfaces or holes. */
  build(start = true, end = true, reserve = 0, curve?: ReturnType<typeof guidewayCutters>) {
    const { p, skin, section } = this;
    for (let i = 0; i < this.bays; i++) {
      prism(
        skin,
        this.id + ".foundation",
        "base",
        this.walkFrame(i),
        this.walkFrame(i + 1),
        section.left,
        section.right,
        -p.thickness,
        0,
        {
          solid: true,
          noTop: true,
          start: !i && start,
          end: i === this.bays - 1 && end,
          ...(this.verticalDepth && { verticalDepth: true }),
        },
      );
    }
    if (this.refuge) {
      buildRefugePavement(this,this.refuge);
    } else if (reserve && curve) {
      // The original route boundary is authoritative. Clip its existing
      // wearing width to the same guideway curve as the fan, rather than
      // retrying a different curve at a second artificial internal seam.
      for (let i = 0; i < this.bays; i++) {
        const a = this.frame(i), b = this.frame(i + 1);
        const left = offset(a, -section.running), leftEnd = offset(b, -section.running);
        const right = offset(a, section.running), rightEnd = offset(b, section.running);
        channelSector(skin, this.id, [left, leftEnd, rightEnd], curve);
        channelSector(skin, this.id, [left, rightEnd, right], curve);
      }
    } else if (reserve) {
      // Preserve the outside shoulder and pavement. When the survey
      // widens a lane from the centre, build it as one contiguous stock
      // width. An extra sliver would seed a false third driving strip.
      const reallocated = section.running - p.laneWidth - reserve > 1e-8;
      this.lane(0, reallocated ? [-section.running, -reserve] : undefined);
      this.lane(p.lanes - 1, reallocated ? [reserve, section.running] : undefined);
      for (let i = 0; i < this.bays; i++) {
        const a = this.frame(i), b = this.frame(i + 1);
        skin.quad(this.id + ".guideway", "guideway", offset(a, -reserve),
          offset(b, -reserve), offset(b, reserve), offset(a, reserve), true);
      }
    } else for (let lane = 0; lane < p.lanes; lane++) this.lane(lane);
    this.side(true, start, end);
    this.side(false, start, end);
    return this.damaged.size;
  }
}
