import { houseRoofSection } from "@scenurgy/buildings-pack/architecture";
import { shadePortrait, SHADES_PER_OWNER } from "../terrain/shore-silhouette";
import { outline } from "./fortified/outline";
import type { FortifiedPiece } from "./fortified/types";
import { masonryAccess } from "../resolver/masonry";
import { gymPlan } from "@scenurgy/buildings-pack/commercial/gym";
import { marketPlan } from "@scenurgy/buildings-pack/commercial/passage";
import type { StreetGrade } from "./street-lift";
import { tramFrame } from "./transit";
import { courses } from "./courses";
import { packPanelEntry } from "./panel-entry-format";
import { EntryCourses } from "./entry-courses";
import type { treePortrait } from "@scenurgy/nature-pack/trees";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { ProjectedMesh, Context, XYZ, XZ, Values } from "../contracts";
import { corners, offset, interpolate } from "./metric";
import { allocate, finish } from "./projection";
import { wetAsphalt } from "@scenurgy/routes-pack/roadway";
import { regionalAsphalt } from "./street-finish";
import { intervals } from "./network";
import type { RoadPiece } from "./types";
import { turnHeadContours } from "./turn-head";

type Color = readonly [number, number, number];
type Range = NonNullable<GalleryMesh["surfaces"]>[number];

/** @param packed - Native sRGB colour, not irradiance.
 * @returns Linear vertex pigment; Babylon applies the observer light. */
function pigment(packed: number): Color {
  const channel = (shift: number) => (((packed >>> shift) & 255) / 255) ** 2.2;
  return [channel(16), channel(8), channel(0)];
}

// One repeating, neutral window bay. Solid surfaces sample the white
// margin at constant UV. There is no directional shading or stored light.
const side = 16;
const bays = new Uint8Array(side * side * 4).fill(255);
for (let y = 3; y < 13; y++)
  for (let x = 2; x < 14; x++) {
    const i = 4 * (side * y + x);
    if (x === 7 || x === 8) continue;
    bays.set([105, 132, 152], i);
  }
const slot = parseLocalId("massing", "horizon");

/** A bounded page-local draw. Per-occurrence index runs allow a native
 * overhang to displace its *whole* proxy without rebuilding the sector. */
export class Skyline {
  private readonly xyz: number[] = [];
  private readonly rgb: number[] = [];
  private readonly normals: number[] = [];
  private readonly uv: number[] = [];
  private widths?: number[];
  // Allocate only if a real building appears; pure tree/road pages stay lean.
  private profiles?: number[];
  private readonly indices: number[] = [];
  private readonly surfaces: Range[] = [];
  private shades = 0;
  private readonly entries?: EntryCourses;
  /** @param origin - Signed owner page origin. @param entryCharts - Optional front-row survey. */
  constructor(
    private readonly origin: XZ,
    entryCharts = false,
  ) {
    if (entryCharts) this.entries = new EntryCourses();
  }

  /** @param piece - Same signed owner and complete ID as the native passage. */
  enclosure(piece: FortifiedPiece) {
    const start = this.indices.length;
    outline(piece, (a, b, c, d, color) => {
      this.face(a, b, c, d, pigment(color));
    });
    this.record(piece.id, start);
  }

  /** @param id - Deterministic native occurrence key.
   * @param start - Start of this run in the material's triangle list. */
  private record(id: string, start: number) {
    if (this.indices.length > start)
      this.surfaces.push({
        part: id,
        slot,
        firstIndex: start,
        indexCount: this.indices.length - start,
      });
  }
  /** @param a - First corner. @param b - Second corner. @param c - Third
   * corner. @param d - Fourth corner. @param color - Linear pigment.
   * @param u - Repetitions along AB. @param v - Repetitions along AD.
   * @param entry - Optional one-based House table address on an untapered public face.
   * @param panelEntry - Disjoint negative data tag for a verified regional stair core facade.
   * @param span - Top width divided by base width. Only the window grid
   * needs this projective coordinate; opaque stock gets the identity.
   * A flat face owns its vertices; the UI never recalculates normals. */
  private face(
    a: XYZ,
    b: XYZ,
    c: XYZ,
    d: XYZ,
    color: Color,
    u = 0,
    v = 0,
    span = 1,
    profile?: ReturnType<typeof courses>,
    front = false,
    entry = 0,
    panelEntry = 0,
  ) {
    const ax = b.x - a.x,
      ay = b.y - a.y,
      az = b.z - a.z;
    const bx = d.x - a.x,
      by = d.y - a.y,
      bz = d.z - a.z;
    const x = ay * bz - az * by,
      y = az * bx - ax * bz,
      z = ax * by - ay * bx;
    const length = Math.hypot(x, y, z);
    if (length < 1e-9) return;
    const n = this.xyz.length / 3;
    if (n >= 65532) throw RangeError("Distant geometry exceeds the page budget");
    for (const p of [a, b, c, d]) {
      this.xyz.push(p.x - this.origin.x, p.y, p.z - this.origin.z);
      this.normals.push(x / length, y / length, z / length);
      this.rgb.push(...color, 1);
    }
    // Two triangles interpolate the same rectangular chart differently
    // on a trapezoid. Supply the ratio at their corners, not more triangles
    // per floor. Defer allocation entirely for pages without such a face.
    if (span !== 1 || profile) this.widths ??= Array<number>(n).fill(1);
    // Only a straight front receives an address; all four of its vertices
    // restore the identity scale. The House atlas and panel recipes have
    // disjoint signed tags, and neither changes the face or legacy UV.
    const tag = panelEntry || -entry;
    if (tag) this.widths?.push(tag, tag, tag, tag);
    else this.widths?.push(1, 1, span, span);
    if (profile) this.profiles ??= Array<number>(n * 3).fill(0);
    if (this.profiles) {
      const ground = front ? profile?.ground : profile?.back;
      for (let i = 0; i < 4; i++)
        this.profiles.push(profile?.upper ?? 0, ground ?? 0, profile?.glass ?? 0);
    }
    // Keep the existing quad and its linear metre scale. Negative V belongs
    // to the solid foundation before the first floor; never repeat it there.
    const baseV = profile?.baseV ?? 0;
    this.uv.push(0, baseV, u, baseV, u, v, 0, v);
    this.indices.push(n, n + 1, n + 2);
    // The convex terminal fan shares its third corner. Do not send a
    // second degenerate triangle through the opaque batch in that case.
    if (c !== d) this.indices.push(n, n + 2, n + 3);
  }

  /** @param at - Signed footprint centre at base height. @param yaw - Front radians.
   * @param width - Ground span in local X. @param depth - Ground span in local Z.
   * @param height - Height above base. @param top - Fractional roof spans.
   * @param wall - Side pigment. @param roof - Roof pigment.
   * @param floors - Bay count, zero for solid surfaces. */
  private shell(
    at: XYZ,
    yaw: number,
    width: number,
    depth: number,
    height: number,
    top: [number, number],
    wall: Color,
    roof: Color,
    floors = 0,
    profile?: ReturnType<typeof courses>,
    entry = 0,
    panelEntry = 0,
  ) {
    const base = corners(at, yaw, width, depth).map((p) => ({ ...p, y: at.y }));
    const cap = corners(at, yaw, width * top[0], depth * top[1]).map((p) => ({
      ...p,
      y: at.y + height,
    }));
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const a = base[i],
        b = base[j],
        c = cap[j],
        d = cap[i];
      if (a && b && c && d)
        this.face(
          b,
          a,
          d,
          c,
          wall,
          profile
            ? i % 2
              ? profile.depth
              : profile.width
            : floors
              ? Math.max(1, Math.round((i % 2 ? depth : width) / 3.2))
              : 0,
          floors,
          floors ? top[i % 2 ? 1 : 0] : 1,
          profile,
          i === 2, // +Z is the public face before occurrence yaw.
          i === 2 ? entry : 0,
          i === 2 ? panelEntry : 0,
        );
    }
    const [a, b, c, d] = cap;
    if (a && b && c && d) this.face(a, d, c, b, roof);
  }

  /** @param id - Stable frontage or pin. @param at - Approved site in metres.
   * @param yaw - Frontage orientation. @param p - Actual native controls.
   * @param sheetCourses - Inline compact-street stock asks for its native roof section.
   * Uses the provider's dimensions, heights, tint, shoulder and roof rather
   * than extruding a generic rectangle to a new random height on each visit. */
  building(id: string, at: XYZ, yaw: number, p: Values, sheetCourses = false) {
    const start = this.indices.length;
    const width = Number(p.width),
      depth = Number(p.depth);
    if (p.masonry === true) {
      const entry = masonryAccess(p);
      if (!entry) return;
      const stone = pigment(Number(p.stoneColour)),
        clay = pigment(Number(p.roofColour)),
        plaster = pigment(Number(p.wallColour));
      const bearing = (b: {
        x: number;
        z: number;
        width: number;
        depth: number;
        bottom: number;
        top: number;
      }) => {
        const c = offset(at, yaw, b.x, b.z);
        this.shell(
          { ...c, y: at.y + b.bottom },
          yaw,
          b.width,
          b.depth,
          b.top - b.bottom,
          [1, 1],
          stone,
          stone,
        );
      };
      const court = p.kind === "masonry-court";
      const gallery = p.kind === "masonry-loggia";
      if (gallery || court) {
        for (const block of entry.blocks) bearing(block);
        for (const block of entry.treads ?? []) bearing(block);
        if (entry.deck) bearing(entry.deck);
      }
      if (!court) {
        const w = Number(p.bodyWidth),
          d = Number(p.bodyDepth);
        const base = gallery ? Number(p.galleryRise) : 0,
          top = Number(p.eaveHeight);
        const c = offset(
          at,
          yaw,
          Number(p.bodyX),
          (Number(p.bodyFront) + Number(p.bodyBack)) * 0.5,
        );
        // Retain the open gallery bay at a distance, not a closed cube over
        // the steps. Thin window detail belongs to the native material only.
        this.shell({ ...at, y: at.y - 0.25 }, yaw, width, depth, 0.25, [1, 1], stone, stone);
        this.shell({ ...c, y: at.y + base }, yaw, w, d, top - base, [1, 1], plaster, clay);
        const axis = p.ridgeAlongZ ? yaw : yaw + Math.PI / 2;
        const span = (p.ridgeAlongZ ? w : d) / 2 + 0.18,
          run = (p.ridgeAlongZ ? d : w) / 2 + 0.18;
        const ridge = run * (1 - Number(p.hip)),
          lift = Number(p.ridge);
        const e = (x: number, z: number, y = 0) => ({
          ...offset(c, axis, x, z),
          y: at.y + top + y,
        });
        const a = e(-span, -run),
          b = e(span, -run),
          u = e(-span, run),
          v = e(span, run),
          h = e(0, ridge, lift),
          l = e(0, -ridge, lift);
        this.face(a, u, h, l, clay);
        this.face(v, b, l, h, clay);
        const end = ridge < run ? clay : plaster;
        this.face(l, b, e(0, -run), a, end);
        this.face(h, u, e(0, run), v, end);
      }
      this.record(id, start);
      return;
    }
    const floors = Number(p.floors ?? 1);
    const height = floors * Number(p.storeyHeight ?? p.wallHeight ?? 3.15);
    if (![width, depth, floors, height].every((n) => Number.isFinite(n) && n > 0)) return;
    const top = Math.max(0.48, 1 - Number(p.taper ?? 0));
    const wall = pigment(Number(p.wallColour ?? 0xaea69a)),
      roof = pigment(Number(p.roofColour ?? 0x675b55));

    if (p.garageBays) {
      this.shell(at, yaw, width, depth, height, [1, 1], wall, roof);
      const count = Number(p.garageBays), finish = pigment(Number(p.gateColour));
      for (let i = 0; i < count; i++) {
        const mid = (i - (count - 1) / 2) * Number(p.garagePitch);
        const dx = Number(p.gateWidth) / 2, rise = Number(p.gateHeight);
        const gate = (side: number, up: number) => ({
          ...offset(at, yaw, mid + side * dx, depth / 2 + 0.045), y: at.y + 0.04 + up,
        });
        this.face(gate(-1, 0), gate(1, 0), gate(1, rise), gate(-1, rise), finish);
      }
      this.record(id, start);
      return;
    }
    // The farm grant is not a solid village block. Keep the cart passage
    // open even on the horizon and give each surviving roof its own ridge.
    if (p.rural === true) {
      const c = at,
        pitch = yaw,
        span = width / 2 - 0.04,
        run = depth / 2 - 0.03,
        rise = Number(p.ridge);
      this.shell(at, yaw, width - 0.98, depth - 0.72, height, [1, 1], wall, roof);
      const e = (x: number, z: number, h = 0) => ({
        ...offset(c, pitch, x, z),
        y: at.y + height + h,
      });
      const a = e(-span, -run),
        b = e(span, -run),
        u = e(-span, run),
        v = e(span, run),
        l = e(0, -run, rise),
        h = e(0, run, rise);
      this.face(a, u, h, l, roof);
      this.face(v, b, l, h, roof);
      // Put the fourth vertex at the eave midpoint. Splitting the full
      // triangle there seals the exact peak without a zero-area facet.
      this.face(l, b, e(0, -run), a, wall);
      this.face(h, u, e(0, run), v, wall);
      this.record(id, start);
      return;
    }
    // A wall at the inn lease centre would fill the passage. Preserve its
    // offset, actual public wall and ridge direction before the detailed
    // roof arrives. Bake neither a lit window nor a contemporary glass grid.
    if (p.timber === true) {
      const w = Number(p.houseWidth),
        d = Number(p.houseDepth),
        rise = Number(p.ridge);
      const c = offset(at, yaw, Number(p.houseX), Number(p.houseZ));
      const stone = pigment(Number(p.stoneColour)),
        oak = pigment(Number(p.beamColour));
      const foot = Number(p.storeyHeight),
        jetty = Number(p.jetty);
      this.shell({ ...c, y: at.y }, yaw, w, d, foot, [1, 1], stone, oak, 1);
      this.shell(
        { ...c, y: at.y + foot },
        yaw,
        w + 2 * jetty,
        d + 2 * jetty,
        height - foot,
        [1, 1],
        wall,
        oak,
        floors - 1,
      );
      const r = (w + 2 * jetty) / 2 + 0.15,
        s = (d + 2 * jetty) / 2 + 0.15;
      const pitch = p.ridgeAlongZ ? yaw : yaw + Math.PI / 2;
      const span = p.ridgeAlongZ ? r : s,
        run = p.ridgeAlongZ ? s : r;
      const e = (x: number, z: number, h = 0) => ({
        ...offset(c, pitch, x, z),
        y: at.y + height + h,
      });
      const a = e(-span, -run),
        b = e(span, -run),
        u = e(-span, run),
        v = e(span, run),
        l = e(0, -run, rise),
        h = e(0, run, rise);
      this.face(a, u, h, l, roof);
      this.face(v, b, l, h, roof);
      // Put the fourth vertex at the eave midpoint. Splitting the full
      // triangle there seals the exact peak without a zero-area facet.
      this.face(l, b, e(0, -run), a, wall);
      this.face(h, u, e(0, run), v, wall);
      this.record(id, start);
      return;
    }
    // Preserve the actual lower wing, entrance setback, high daylight
    // strip and exact court profile without tessellating distant fixtures.
    const gym = gymPlan(p);
    if (gym) {
      const { lobby, hall, section, sill } = gym;
      const grey = pigment(Number(p.panelColour ?? 0x22434c)),
        light = pigment(Number(p.glassColour ?? 0x476474));
      const point = (x: number, y: number, z: number) => ({
        ...offset(at, yaw, x, z),
        y: at.y + y,
      });
      this.shell(
        point(lobby.x, 0, lobby.z),
        yaw,
        lobby.width,
        lobby.depth,
        lobby.height,
        [1, 1],
        grey,
        roof,
        1,
      );
      this.shell(point(0, 0, hall.z), yaw, hall.width, hall.depth, sill, [1, 1], wall, wall);
      this.shell(
        point(0, sill, hall.z),
        yaw,
        hall.width,
        hall.depth,
        hall.height - sill - 0.08,
        [1, 1],
        light,
        grey,
      );
      const back = hall.z - hall.depth / 2,
        front = hall.z + hall.depth / 2;
      for (let i = 1; i < section.length; i++) {
        const a = section[i - 1],
          b = section[i];
        if (!a || !b) continue;
        const l = point(a[0], a[1], back),
          r = point(a[0], a[1], front),
          u = point(b[0], b[1], front),
          v = point(b[0], b[1], back);
        this.face(l, r, u, v, !gym.vault && a[1] > b[1] ? light : roof);
        const bottom = hall.height - 0.08;
        const end = gym.vault ? light : grey;
        this.face(point(a[0], bottom, front), point(b[0], bottom, front), u, r, end);
        this.face(point(b[0], bottom, back), point(a[0], bottom, back), l, v, end);
      }
      this.record(id, start);
      return;
    }
    // Preserve the covered street, both open axes and the actual folded
    // silhouette even when one batched horizon page stands in for the kit.
    const hall = marketPlan(p);
    if (hall) {
      const fabric = pigment(Number(p.accentColour ?? 0xa35324)),
        frame = pigment(Number(p.panelColour ?? 0x244336));
      for (const row of hall.rows) {
        const centre = offset(at, yaw, row.x, row.z);
        this.shell({ ...centre, y: at.y }, yaw, row.width, row.depth, 2.38, [1, 1], frame, fabric);
        // Keep the outer bearing from each bank. Omitting all roof posts
        // on the horizon leaves the canopy hovering over four boxes. The
        // post ends exactly on the slope, not on a generic ridge datum.
        const x = hall.aisle / 2 + row.width - 0.14;
        const edge = hall.section.at(-1),
          bend = hall.section.at(-2);
        if (!edge || !bend || edge[0] === bend[0]) continue;
        const y = bend[1] + ((x - bend[0]) / (edge[0] - bend[0])) * (edge[1] - bend[1]);
        const axis = offset(at, yaw, row.side * x, row.end * (1.6 + row.depth - 0.15));
        this.shell({ ...axis, y: at.y + 2.38 }, yaw, 0.24, 0.24, y - 2.38, [1, 1], frame, frame);
      }
      for (let i = 1; i < hall.section.length; i++) {
        const a = hall.section[i - 1],
          b = hall.section[i];
        if (!a || !b) continue;
        const edge = ([x, y]: readonly [number, number], end: number) => ({
          ...offset(at, yaw, x, (end * hall.roofRun) / 2),
          y: at.y + y,
        });
        const l = edge(a, -1),
          r = edge(a, 1),
          u = edge(b, 1),
          v = edge(b, -1);
        this.face(l, r, u, v, a[0] === b[0] ? wall : roof);
        this.face(v, u, r, l, frame);
      }
      this.record(id, start);
      return;
    }
    // A site reads as a stack of open work decks, not an occupied tower.
    // Respect the native frame programme; cap distant work on authored supertalls.
    const missing = Number(p.unfinished ?? 0);
    if (missing > 0) {
      const progress = Math.min(1, (1 - missing) / 0.8);
      const concrete = pigment(0xa49685),
        base = at.y + Number(p.plinth ?? 0);
      if (progress > 0)
        this.shell(
          { ...at, y: base },
          yaw,
          width * 0.43,
          depth * 0.4,
          height * progress,
          [1, 1],
          concrete,
          concrete,
        );
      const stride = Math.ceil(floors / 10);
      for (let i = 0; i <= Math.floor(floors * progress + 1e-8); i += stride)
        this.shell(
          { ...at, y: base + (height * i) / floors - 0.22 },
          yaw,
          width,
          depth,
          0.24,
          [1, 1],
          concrete,
          concrete,
        );
      this.record(id, start);
      return;
    }
    const profile = courses(p);
    // The wall starts at grade, but the roof and nth window course must
    // include the same plinth as native construction. Reuse the same faces.
    const eave = height + (profile?.plinth ?? 0);
    // A masonry corner occupies two additional, disjoint volumes. Retain
    // the occupied arm and its taller pavilion, not their empty court.
    if ("aperturePitch" in p && p.wingWidth && profile) {
      const wing = Number(p.wingWidth), run = Number(p.wingDepth);
      const axis = Number(p.wingSide) * (width + wing) / 2;
      at = { ...offset(at, yaw, Number(p.shiftX), Number(p.shiftZ)), y: at.y };
      const along = (span: number) => Math.max(1, Math.round(span / Number(p.aperturePitch)));
      const tip = { ...profile, width: along(wing) };
      const extra = Number(p.extraFloors);
      this.shell({ ...offset(at, yaw, axis, 0), y: at.y }, yaw, wing, depth,
        eave + extra * Number(p.storeyHeight), [1, 1], wall, roof, floors + extra, tip);
      if (run > 0) this.shell({ ...offset(at, yaw, axis, -(depth + run) / 2), y: at.y },
        yaw, wing, run, eave, [1, 1], wall, roof, floors, { ...tip, depth: along(run) });
    }
    if ("aperturePitch" in p && p.cap) {
      const crown = pigment(Number(p.capColour)), span = 2 * Number(p.cap);
      const rise = Number(p.drumHeight);
      this.shell({ ...at, y: at.y + eave }, yaw, span, span, rise, [1, 1], wall, roof);
      this.shell({ ...at, y: at.y + eave + rise }, yaw, span, span, Number(p.capHeight),
        [0.15, 0.15], crown, crown);
    }
    const entry = profile?.house && top === 1 ? this.entries?.add(profile.house, profile.width) : 0;
    const panel = profile && top === 1 && !entry && "panelEntryCount" in p
      ? packPanelEntry(Number(p.panelEntryCount), profile.width, Number(p.panelEntryShare)) : 0;
    this.shell(at, yaw, width, depth, eave, [top, top], wall, roof, floors, profile, entry, panel);
    // A side driveway must end at the same garage in every view. Reuse
    // the house's anchor and native wing setback; never grow a second home.
    if (p.annex === "garage" || p.annex === "carport") {
      const span = Number(p.annexWidth),
        run = depth * Number(p.annexDepth);
      if (Number.isFinite(span + run) && span > 0 && run > 0) {
        const side = p.annexSide === "left" ? -1 : 1;
        const centre = offset(at, yaw, (side * (width + span)) / 2, (depth - run) / 2);
        const cap = Math.min(3.65, Number(p.plinth ?? 0.36) + Number(p.storeyHeight ?? 3.2) - 0.43);
        const open = p.annex === "carport";
        this.shell(
          { ...centre, y: at.y + (open ? cap - 0.23 : 0) },
          yaw,
          span,
          run,
          open ? 0.23 : cap,
          [1, 1],
          open ? roof : wall,
          roof,
        );
      }
    }
    // The two local housing providers own different profiles. Reuse their
    // outer section only, without native cladding, rib or chimney geometry.
    const roofFrame = "timberRidge" in p
      ? { form: "timber", x: Number(p.timberX), z: Number(p.timberZ),
          rx: 0, rz: Number(p.timberRidge), hipped: p.timberHip === true,
          gauge: 0, eave: Number(p.timberEave), peak: Number(p.timberPeak) } as const
      : sheetCourses && profile?.house ? houseRoofSection(profile.house) : undefined;
    if (roofFrame) {
      if (roofFrame.form !== "flat") {
        // The wall still ends at the upper course: do not stretch its windows
        // to meet a raised roof. A continuous return from the wall head to
        // the eave closes the underside even when observed from below.
        const { x, z, rx, rz, gauge, peak } = roofFrame;
        const ring = (sx: number, sz: number, y: number) =>
          corners(at, yaw, 2 * sx, 2 * sz).map(p => ({ ...p, y: at.y + y }));
        const base = ring(width / 2, depth / 2, eave);
        const edge = ring(x, z, roofFrame.eave + gauge);
        const cap = ring(rx, rz, peak + gauge);
        // The same corner order as shell(): +Z is edge 2, so gable ends
        // lie on even edges. Sharing an apex reference emits one triangle
        // rather than a degenerate quad on a collapsed ridge or a hip end.
        for (let i = 0; i < 4; ++i) {
          const j = (i + 1) % 4;
          const a = base[i], b = base[j], u = edge[i], v = edge[j], h = cap[i], k = cap[j];
          if (!a || !b || !u || !v || !h || !k) continue;
          this.face(b, a, u, v, roof);
          const end = i % 2 === 0;
          this.face(v, u, h, (end ? rx : rz) === 0 ? h : k, end && !roofFrame.hipped ? wall : roof);
        }
      }
    } else if (p.roof !== "flat" && p.roof !== "none") {
      const ridge = p.roof === "gable" || p.roof === "hip" || p.roof === "auto";
      const h = Math.min(0.45 * depth, Math.max(1, (Number(p.pitch ?? 0.38) * depth) / 2));
      this.shell(
        { ...at, y: at.y + eave },
        yaw,
        width * top,
        depth * top,
        h,
        [ridge ? 0.82 : 0.38, 0.08],
        roof,
        roof,
      );
    }
    this.record(id, start);
  }

  /** @param id - Original planting site. @param at - Ground in metres.
   * @param yaw - Native planting yaw. @param tree - Local cohort silhouette.
   * Keep planting and streets in a single opaque page draw. The white map
   * margin gives native pigments without window UVs on the canopy. */
  tree(id: string, at: XYZ, yaw: number, tree: ReturnType<typeof treePortrait>) {
    this.silhouette(id, at, yaw, tree);
  }

  /** @param id - Native shade group, even for a pair: the window removes
   * all its indices together when the actual owning instance arrives. */
  shoreShade(id: string, at: XYZ, yaw: number, p: Values) {
    const count = Number(p.shades);
    if (
      !this.indices.length ||
      (count !== 1 && count !== 2) ||
      this.shades + count > SHADES_PER_OWNER ||
      this.xyz.length / 3 + count * 13 > 65535
    )
      return;
    this.silhouette(id, at, yaw, shadePortrait(p));
    this.shades += count;
  }

  private silhouette(
    id: string,
    at: XYZ,
    yaw: number,
    mesh: Pick<ReturnType<typeof treePortrait>, "positions" | "normals" | "colors" | "indices">,
  ) {
    const start = this.indices.length;
    const n = this.xyz.length / 3;
    if (n + mesh.positions.length / 3 > 65535)
      throw RangeError("Distant geometry exceeds the page budget");
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      p = mesh.positions,
      normal = mesh.normals,
      color = mesh.colors;
    for (let i = 0, j = 0; i < p.length; i += 3, j += 4) {
      const x = Number(p[i]),
        z = Number(p[i + 2]),
        nx = Number(normal[i]),
        nz = Number(normal[i + 2]);
      this.xyz.push(
        at.x - this.origin.x + c * x + s * z,
        at.y + Number(p[i + 1]),
        at.z - this.origin.z - s * x + c * z,
      );
      this.normals.push(c * nx + s * nz, Number(normal[i + 1]), -s * nx + c * nz);
      this.rgb.push(Number(color[j]), Number(color[j + 1]), Number(color[j + 2]), 1);
      this.widths?.push(1);
      this.profiles?.push(0, 0, 0);
      this.uv.push(0, 0);
    }
    for (const i of mesh.indices) this.indices.push(n + i);
    this.record(id, start);
  }

  /** @param piece - Already trimmed native sockets and signed links.
   * @param context - Same era and technology axes as the street projection.
   * @param grade - Shared absolute terrain field for this survey.
   * @param seed - Same world aggregate delivery as the native road.
   * Follow curved stations, raised crossings and grade, not a straight chord.
   * Keep the section's entire width at the detail seam. */
  road(piece: RoadPiece, context: Context, grade?: StreetGrade, seed = 0) {
    const start = this.indices.length;
    const recipe = finish(context, piece.route, seed);
    const lifted = (p: XZ, y: number) => ({ ...p, y: y + (grade?.at(p) ?? 0) });
    // ProjectInterchange applies weather only to assemblies with an
    // ordinary ground arm and no reserved track. Keep remote paving in
    // that same binder family when crossing into the native window.
    const wet = context.wetness && regionalAsphalt(context) &&
      !piece.route.tram?.length && !piece.route.links.some((e) => e.transitOnly) &&
      piece.route.links.some((e) => !e.deck && e.use !== "ramp");
    const asphalt = pigment(wet
      ? wetAsphalt(Number(recipe.pavement), context.wetness ?? 0)
      : Number(recipe.pavement));
    const pavement = pigment(Number(recipe.walkColor));
    for (const [k, edge] of piece.route.links.entries()) {
      const a = piece.route.nodes[edge.from],
        b = piece.route.nodes[edge.to];
      if (!a || !b) continue;
      const spans = intervals({ ...piece, route: { nodes: piece.route.nodes, links: [edge] } });
      const slope = (t: number) => piece.at.y + a.y + (b.y - a.y) * t * t * (3 - 2 * t) + k * 0.001;
      const w = edge.width / 2;
      const section = piece.classId === "junction" ? undefined : allocate(edge, context);
      const west = section?.walkLeft ?? 0, east = section?.walkRight ?? 0;
      const split = edge.bend ? (edge.bend * Math.PI) / 180 / spans.length / 2 : 0;
      for (const [i, span] of spans.entries()) {
        const yaw = Math.atan2(span.b.x - span.a.x, span.b.z - span.a.z);
        const y0 = slope(i / spans.length),
          y1 = slope((i + 1) / spans.length);
        const left = (x: number) => lifted(offset(span.a, yaw - split, x, 0), y0);
        const right = (x: number) => lifted(offset(span.b, yaw + split, x, 0), y1);
        const strip = (x0: number, x1: number, color: Color) => {
          // A long straight contour may have a convex crown. Retain the
          // surveyed grade along stair-bearing kerbs before the native mesh
          // arrives. Unrelated wards still pay the ordinary survey price.
          if (
            grade &&
            context.era === "medieval" &&
            context.tradition === "warm-masonry" &&
            !edge.bend &&
            !edge.deck
          ) {
            const course = (t: number, x: number) =>
              lifted(offset(interpolate(span.a, span.b, t), yaw, x, 0), y0 + (y1 - y0) * t);
            let a = left(x0),
              b = left(x1);
            for (let j = 1; j <= 4; j++) {
              const p = course(j / 4, x0),
                q = course(j / 4, x1);
              this.face(a, p, q, b, color);
              a = p;
              b = q;
            }
            return;
          }
          this.face(left(x0), right(x0), right(x1), left(x1), color);
        };
        strip(-w + west, w - east, edge.transitOnly ? pigment(0x665e55) : asphalt);
        if (west) strip(-w, -w + west, pavement);
        if (east) strip(w - east, w, pavement);
        if (edge.deck)
          for (const x of [-w, w]) {
            const c = left(x),
              d = right(x);
            this.face(c, d, { ...d, y: d.y - 0.6 }, { ...c, y: c.y - 0.6 }, pavement);
          }
      }
    }
    for (const end of piece.route.turnHeads ?? []) {
      const t = turnHeadContours(piece, end);
      if (!t) continue;
      const floor = piece.at.y;
      const curb = floor + 0.15;
      const centre = lifted(t.centre, floor);
      const left = t.inner[0], right = t.inner.at(-1);
      if (left && right) this.face(lifted(right, floor), lifted(left, floor), centre, centre, asphalt);
      for (let i = 1; i < t.inner.length; i++) {
        const a = t.inner[i - 1], b = t.inner[i], c = t.outer[i], d = t.outer[i - 1];
        if (!a || !b || !c || !d) continue;
        this.face(lifted(a, floor), lifted(b, floor), centre, centre, asphalt);
        this.face(lifted(d, curb), lifted(c, curb), lifted(b, curb), lifted(a, curb), pavement);
      }
    }
    // Rail heads and wire are subpixel here, but a viaduct silhouette is
    // not. Emit its load-bearing section in this very road's ownership run.
    for (const tram of piece.route.tram ?? []) {
      // At aerial distances resolve the pair of track beds rather than
      // dropping the network until the next foreground owner arrives.
      if (!tram.height) {
        const n = tram.bend ? 6 : Math.max(1, Math.ceil(Math.abs(tram.end - tram.start) / 15));
        const point = (t: number, x: number) => {
          const f = tramFrame(tram, t);
          return lifted(
            offset(piece.at, piece.yaw, f.x + x * f.rx, f.z + x * f.rz),
            piece.at.y + 0.035,
          );
        };
        const trace = pigment(0x858585);
        for (let i = 0; i < n; i++)
          for (const x of [-1.54, 1.54]) {
            const l = x - 0.85,
              r = x + 0.85;
            this.face(
              point(i / n, l),
              point((i + 1) / n, l),
              point((i + 1) / n, r),
              point(i / n, r),
              trace,
            );
          }
        continue;
      }
      const n = tram.bend ? 5 : Math.max(1, Math.ceil(Math.abs(tram.end - tram.start) / 15));
      const edge = (t: number) => {
        const f = tramFrame(tram, t);
        return (x: number) =>
          lifted(
            offset(piece.at, piece.yaw, f.x + f.rx * x, f.z + f.rz * x),
            piece.at.y + f.y + 0.04,
          );
      };
      for (let i = 0; i < n; i++) {
        const a = edge(i / n),
          b = edge((i + 1) / n);
        this.face(a(-3.35), b(-3.35), b(3.35), a(3.35), pavement);
        for (const x of [-3.35, 3.35]) {
          const u = a(x),
            v = b(x);
          this.face(u, v, { ...v, y: v.y - 0.72 }, { ...u, y: u.y - 0.72 }, pavement);
        }
      }
    }
    this.record(piece.id, start);
  }

  /** @returns One immutable opaque batch, or no GPU work for an empty page. */
  finish(): ProjectedMesh | undefined {
    if (!this.indices.length) return;
    const entryCourses = this.entries?.finish();
    return {
      part: "horizon",
      material: "survey",
      color: [1, 1, 1],
      roughness: 0.82,
      positions: new Float32Array(this.xyz),
      indices: new Uint16Array(this.indices),
      normals: new Float32Array(this.normals),
      colors: new Float32Array(this.rgb),
      surfaceMap: {
        width: side,
        height: side,
        rgba: bays,
        uv: new Float32Array(this.uv),
        repeatV: true,
      },
      ...(this.profiles && { courseProfile: new Float32Array(this.profiles) }),
      ...(this.widths && { courseWidth: new Float32Array(this.widths) }),
      ...(entryCourses && { entryCourses }),
      surfaces: this.surfaces,
    };
  }
}
