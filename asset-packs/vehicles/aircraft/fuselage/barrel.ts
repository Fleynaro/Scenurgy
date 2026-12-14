import type { GalleryJoint } from "@scenurgy/asset-sdk/gallery-provider";
import { stairs as board } from "./stairs";
import type { Aircraft, Paint, Pen, V } from "../mesh";
import { stations } from "./profile";
import { belly, crown, lod, mix, point, pressureRows, sheet, sill } from "./skin";
import type { Side } from "./skin";
import { belt, clearRoots } from "./clearance";
import { colours } from "./ends";

/** @param a - Admitted layout. @returns Granularity of repeated upholstery
 * and window mouldings for this entire drawing. The same ids survive for
 * every seat, pane and frame at every density. Visibility never drives this.
 *
 * The original one MiB packing target includes poses, appearance, optics and
 * repeated ids in the three exact-part lists. A development sample measured
 * 1,333 bytes per three-part window and 689 per three-stock seat. Round up
 * to allow for ordinal width and non-integer relative coordinates. Sharing
 * a trim owner with the frame keeps both finishes while saving its pose and
 * LOD lists. Reserve about 200 kB for individual trim before sharing it.
 * Allow 640 kB in total for repeated records. The balance covers the rest
 * of a normal aircraft, including all exits. This is a representation choice,
 * never a substitute for checking the final recipe against the SDK lease. */
export function packing(a: Aircraft) {
  const { decks, windows, rows, seatsAcross } = a.p;
  const panes = decks * windows * 2,
    places = decks * rows * seatsAcross;
  const joined = panes * 1350 > 200_000;
  const remaining = 640_000 - panes * (joined ? 1100 : 1350);
  // Four independent parts take about 1.6 kB per chair and consume four
  // inventory entries. Retain at most 800 such entries, then use a single
  // seat assembly. Where separate stock records also exceed the estimate,
  // a fully upholstered shell still has all of its physical pieces.
  const seats =
    places * 4 <= 800 && places * 1600 <= remaining
      ? "parts"
      : places * 710 <= remaining
        ? "assembly"
        : "upholstered";
  return { joined, seats } as const;
}

/** @param a - Layout. @param deck - Zero-based storey.
 * @returns Bottom and top skin angles, usable floor and ceiling metres.
 * Land the floor on the door threshold, leaving 5% of each band as
 * structural lower sill and the same allowance for the ceiling. */
export function floor(a: Aircraft, deck: number) {
  const { barrel } = stations(a.p);
  const low = mix(sill, crown, deck / a.p.decks),
    high = mix(sill, crown, (deck + 1) / a.p.decks);
  const base = point(a, 1, barrel, mix(low, high, 0.05));
  const top = point(a, 1, barrel, mix(low, high, 0.95));
  return { low, high, y: base[1], height: top[1] - base[1], half: base[0] };
}
/** @param a - Layout.
 * @returns Contiguous longitudinal cells. Give the first and last exits
 * end bays and distribute others by rounding their rank on the combined
 * list. Weight exits by the selected opening width before normalising,
 * so changing the number of windows never creates a partial last bay. */
export function bays(a: Aircraft) {
  const { p } = a,
    { barrel, tail } = stations(p);
  const n = p.windows + p.doors,
    weight = 0.9 + p.doorWidth * 0.018;
  if (!n) return [];
  // A freight opening reserves the final exit pair. Both sides retain
  // matching station boundaries even when just the port leaf is top-hung.
  // Put a solitary freight door aft so it serves the cargo end of a combi.
  const cargo = p.cargoHatch && p.doors > 0 && (p.interior === "freight" || p.interior === "combi");
  const extra = cargo ? (weight * p.hatchWidth) / 100 : 0;
  const pitch = (tail - barrel) / (p.windows + p.doors * weight + extra);
  const exits = new Set(
    Array.from({ length: p.doors }, (_, i) => Math.round(((n - 1) * i) / Math.max(1, p.doors - 1))),
  );
  if (cargo && p.doors === 1) {
    exits.clear();
    exits.add(n - 1);
  }
  // A designation consumes an existing pair. Centre the eligible rank
  // interval and cap at the available doors. Never cut a second opening.
  const eligible = p.doors - Number(cargo);
  const emergency =
    p.interior === "passenger" || p.interior === "combi" ? Math.min(p.emergencyExits, eligible) : 0;
  const first = Math.floor((eligible - emergency) / 2);
  let t = barrel,
    doors = 0,
    windows = 0;
  return clearRoots(
    a,
    Array.from({ length: n }, (_, i) => {
      const start = t,
        door = exits.has(i);
      const freight = cargo && i === n - 1;
      const escape = door && doors >= first && doors < first + emergency;
      t += pitch * (door ? weight + (freight ? extra : 0) : 1);
      return { start, end: t, door, freight, escape, num: door ? doors++ : windows++ };
    }),
  );
}
/** @param a - Assembly. @param row - Deck index. @param side - Mirror.
 * @param bay - Cell without adjacent overlaps. Cut one genuine opening
 * by joining a rectangular pressure panel to an inset rounded rectangle
 * on each of its four edges. No opaque sheet lies behind the insert. */
function aperture(
  a: Aircraft,
  row: number,
  side: Side,
  bay: ReturnType<typeof bays>[number],
  joints?: GalleryJoint[],
) {
  const { p, d } = a,
    { start, end, door, num } = bay,
    { low, high } = floor(a, row);
  const prefix =
    "body.deck" +
    String(row) +
    "." +
    (side < 0 ? "left" : "right") +
    (door ? "Exit" : "Window") +
    String(num);
  const t = (start + end) / 2,
    run = (end - start) / 2;
  const shape = p.windowShape;
  const freight = bay.freight && side < 0;
  // For windows width is a proportion of cell pitch. A panoramic light
  // uses more of both axes. Reserve 5% pressure structure at either end.
  const w =
    run *
    (door
      ? freight
        ? 0.89
        : 0.77
      : shape === "panoramic"
        ? 0.68 + 0.0022 * p.windowWidth
        : 0.24 + 0.005 * p.windowWidth);
  const { h, q } = belt(a, row, door, freight);
  // The Fernandez-Guasti squircle maps a square corner to
  // (sqrt(1-k),sqrt(1-k)). k=.5 gives a true circular rim on equal axes.
  const k = door
    ? 0.105
    : shape === "porthole"
      ? 0.5
      : shape === "square"
        ? 0.027
        : shape === "panoramic"
          ? 0.118
          : 0.315;
  const inset = door ? 0.97 : 0.967 - 0.00094 * p.windowFrame;
  /** @param x - Across opening, ±1. @param y - Vertically, ±1.
   * @param scale - Rim or insert size. @param weight - Pressure skin
   * interpolation, zero at the enclosing rectangle. @returns Metres. */
  function ring(x: number, y: number, scale = 1, weight = 1): V {
    const dx = w * x * Math.sqrt(1 - k * y * y),
      dy = h * y * Math.sqrt(1 - k * x * x);
    return point(
      a,
      side,
      mix(t + run * x, t + dx * scale, weight),
      mix(mix(low, high, (1 + y) / 2), q + dy * scale, weight),
    );
  }
  const center = ring(0, 0);
  const trim = freight ? "metal" : door ? p.doorTrim : p.windowTrim;
  const outside: V = [side, 0, 0];
  /** @param m - Requested detail. @param paint - Facing.
   * @param rim - True for the narrow seal, false for the skin infill.
   * Opposite edges have the same subdivisions as the inserted pane.
   * The near skin adds an intermediate row on BOTH kinds of edge.
   * Splitting just the top and bottom edges would leave a chord across
   * the neighbouring curved side at each diagonal seam. */
  function annulus(m: Pen, paint: Paint, rim: boolean) {
    for (const sign of [-1, 1])
      for (const vertical of [false, true]) {
        const n = vertical ? pressureRows(m) : lod(m, 4, 2, 1);
        m.grid(
          paint,
          n,
          !rim && m.level === 0 ? 2 : 1,
          (u, v) => {
            const x = vertical ? sign : 2 * u - 1,
              y = vertical ? 2 * u - 1 : sign;
            return rim ? ring(x, y, mix(1, inset, v)) : ring(x, y, 1, v);
          },
          () => outside,
        );
      }
  }
  // On a dense bank the moulding is integrated in its own frame.
  // A separate pane is always necessary for the transmissive hit.
  const joined = !door && packing(a).joined;
  const paints: Paint[] = joined && trim !== "skin" ? ["skin", trim] : ["skin"];
  if (!joints)
    a.add(prefix, door ? "DoorFrame" : "WindowFrame", center, paints, (m) => {
      annulus(m, "skin", false);
      if (joined) annulus(m, trim, true);
    });
  if (!joints && !joined)
    a.add(prefix + ".seal", door ? "DoorSeal" : "WindowSeal", ring(1, 0), [trim], (m) => {
      annulus(m, trim, true);
    });
  const id = prefix + (door ? ".leaf" : ".pane");
  if (!door) {
    a.add(id, "SideWindow", center, ["glass"], (m) => {
      m.grid(
        "glass",
        lod(m, 4, 2, 1),
        pressureRows(m),
        (u, v) => ring(2 * u - 1, 2 * v - 1, inset),
        () => outside,
      );
    });
    return;
  }
  const active =
    p.doorSelection === "all" ||
    (p.doorSelection === "allLeft" && side < 0) ||
    (p.doorSelection === "frontLeft" && num === 0 && side < 0) ||
    (p.doorSelection === "frontPair" && num === 0) ||
    (p.doorSelection === "rearPair" && num === p.doors - 1);
  const opening = active ? p.doorOpen / 100 : 0;
  // Cargo stock has a top hinge and reserves more of its bay. The other
  // leaves keep the configured passenger mechanism and selection policy.
  const slide = !freight && p.doorStyle === "sliding",
    stairs = !freight && p.doorStyle === "stairs",
    hatch = freight || p.doorStyle === "hatch";
  const anchor = stairs ? ring(0, -1, inset) : hatch ? ring(0, 1, inset) : ring(-1, 0, inset);
  const axis: V = slide ? [0, 0, -1] : stairs || hatch ? [0, 0, 1] : [0, 1, 0];
  // The stair rotates beyond horizontal so a tread descends away from
  // the fuselage. Mirroring reverses the sign of the opening angle.
  // For short legs stop a stair leaf before the curved lip dips below
  // the display plane. The nose of a rounded hatch can be further outboard
  // than its midpoint. Check both long edges and the median meridian.
  let travel = (stairs ? 0.78 : hatch ? 0.49 : 0.53) * Math.PI;
  if (stairs) {
    for (const x of [-1, 0, 1])
      for (let step = 1; step <= 8; step++) {
        const v = ring(x, step / 4 - 1, inset),
          dx = side * (v[0] - anchor[0]),
          dy = v[1] - anchor[1];
        const r = Math.hypot(dx, dy);
        if (r > 0.96 * anchor[1])
          travel = Math.min(travel, Math.acos((-0.96 * anchor[1]) / r) - Math.atan2(dx, dy));
      }
  }
  if (joints) {
    // The stairway is not rigid throughout its travel. Do not advertise a
    // hinge that would leave the telescoping steps in an incompatible pose.
    if (!stairs)
      joints.push({
        path: [prefix],
        id: "boarding",
        label:
          (freight ? "Cargo hatch" : bay.escape ? "Emergency exit" : "Passenger door") +
          " · " +
          (side < 0 ? "Left" : "Right") +
          " " +
          String(row + 1) +
          "." +
          String(num + 1),
        initial: opening,
        durationTicks: 72,
        motions: [
          slide
            ? { root: id, kind: "translate", delta: [side * d.r * 0.08, 0, -w * p.length * 2.14] }
            : {
                root: id,
                kind: "hinge",
                pivot: anchor,
                axis,
                radians: side * (hatch ? travel : -travel),
              },
        ],
      });
    return;
  }
  const angle = side * opening * (hatch ? travel : -travel);
  const cs = Math.cos(angle),
    sn = Math.sin(angle);
  /** @param x - Opening transverse coordinate. @param y - Relative height.
   * @param lift - Offset in metres along the nominal side normal.
   * @returns Rigid rotation around the hinge or translation along a rail. */
  function move(x: number, y: number, lift = 0): V {
    const v = ring(x, y, inset),
      dx = v[0] - anchor[0] + side * lift,
      dy = v[1] - anchor[1],
      dz = v[2] - anchor[2];
    if (slide)
      return [
        v[0] + side * (lift + opening * d.r * 0.08),
        v[1],
        v[2] - opening * w * p.length * 2.14,
      ];
    return stairs || hatch
      ? [anchor[0] + cs * dx - sn * dy, anchor[1] + sn * dx + cs * dy, v[2]]
      : [anchor[0] + cs * dx + sn * dz, v[1], anchor[2] - sn * dx + cs * dz];
  }
  const out: V = slide
    ? outside
    : stairs || hatch
      ? [cs * side, sn * side, 0]
      : [cs * side, 0, -sn * side];
  a.add(
    id,
    freight ? "CargoHatch" : bay.escape ? "EmergencyExit" : "Door",
    move(0, 0),
    ["skin"],
    (m) => {
      m.grid(
        "skin",
        lod(m, 4, 2, 1),
        pressureRows(m),
        (u, v) => move(2 * u - 1, 2 * v - 1),
        () => out,
      );
    },
  );
  a.joint(id, anchor, axis, slide ? "slide" : "hinge");
  a.joint(prefix, ring(0, -1), outside, "entry");
  // Red locator follows the moving exit. Its gauge scales with both hull
  // radius and bay pitch so adjacent narrow leaves cannot share a lens.
  if (bay.escape) {
    const gauge = Math.min(d.r * 0.022, w * p.length * 0.065);
    a.add(
      id + ".locator",
      "ExitLamp",
      move(0, 0.7, gauge),
      ["red"],
      (m) => {
        m.beam("red", move(-0.31, 0.7, gauge), move(0.31, 0.7, gauge), gauge * 2, gauge * 2);
      },
      1,
    );
  }
  if (p.doorHandles) {
    const gauge = Math.min(d.r * 0.018, w * p.length * 0.064);
    a.add(
      id + ".handle",
      "DoorHandle",
      move(0.5, 0.05, gauge),
      ["metal"],
      (m) => {
        m.beam("metal", move(0.3, 0.05, gauge), move(0.7, 0.05, gauge), gauge * 2, gauge * 2);
      },
      1,
    );
  }
  if (stairs) board(a, id, side, anchor, opening, move);
}
/** @param a - Assembly. Lay out matching port and starboard bays.
 * A zero count receives a continuous solid side, never a hidden pane. */
export function barrel(a: Aircraft) {
  const { barrel: start, tail } = stations(a.p),
    cells = bays(a);
  const at: V = [0, a.d.cy, a.d.z((start + tail) / 2)];
  a.add("body.barrel", "PressureShell", at, colours(a), (m) => {
    for (const side of [-1, 1] as const) {
      belly(a, side, m, start, tail, 1);
      sheet(a, m, side, "skin", 1, pressureRows(m), (u, v) => [
        mix(start, tail, u),
        mix(crown, 1, v),
      ]);
      // Retain the same angular knots at both edges of a solid wing seat.
      // Adjacent tiles can differ by one rounding unit after redistribution.
      let from = start;
      for (let i = 0; i <= cells.length; i++) {
        const cell = cells[i],
          to = cell?.start ?? tail,
          left = from;
        if (to - left > 1e-9)
          sheet(a, m, side, "skin", 1, pressureRows(m) * a.p.decks, (u, v) => [
            mix(left, to, u),
            mix(sill, crown, v),
          ]);
        from = cell?.end ?? tail;
      }
    }
  });
  for (let row = 0; row < a.p.decks; row++) {
    if (cells.length || a.p.interior !== "none")
      a.add("body.deck" + String(row), "CabinDeck", [0, floor(a, row).y, at[2]], [], () => {}, -1);
    for (const cell of cells) for (const side of [-1, 1] as const) aperture(a, row, side, cell);
  }
}

/** Inspect resolved exit datums without constructing additional geometry. */
export function boardingJoints(a: Aircraft): GalleryJoint[] {
  const joints: GalleryJoint[] = [];
  for (const bay of bays(a)) {
    if (!bay.door) continue;
    for (let deck = 0; deck < a.p.decks; deck++)
      for (const side of [-1, 1] as const) aperture(a, deck, side, bay, joints);
  }
  return joints;
}
