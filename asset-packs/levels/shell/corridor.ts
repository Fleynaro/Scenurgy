import type { Vec3 } from "@scenurgy/contracts";
import type { Run } from "../plan/spatial";
import { divisions, station, offset } from "../plan/spatial";
import { deckMap, lining, tileField } from "./lining";
import { crust, pendant, relief, rubble } from "./relief";
import { passageWindow, wallMap, windowBay } from "./window";
import { band, ring, rim, shoulder, heights } from "./section";
import { mix, shift, sub, up } from "./surface";
import type { Skin, Paint } from "./surface";
import { gate } from "./opening";
import { lamp, serviceBay } from "./services";
import { fraction } from "../plan/search";

/** @param a - Ring. @param i - Shared profile landmark. @returns Vertex. */
function vertex(a: readonly Vec3[], i: number) {
  const p = a[i];
  if (!p) throw new RangeError("Absent section vertex");
  return p;
}
/** @param skin - Assembly. @param run - Certified link.
 * @param fitPanels - Follow every profile bend when fitting the two inward
 * banks. Historical standalone recipes retain their original face stream.
 * @returns Structural
 * sweep and fittings. Stair treads replace the slope; triangular cheek walls
 * seal the residual cuts. Never put a ramp collider through a stair. */
export function corridor(skin: Skin, run: Run, fitPanels = false, galleryGate = false) {
  const n = divisions(run),
    f = skin.style;
  const stride = run.steps ? Math.max(1, Math.round((n * f.bay) / run.length)) : 1;
  let A = ring(run, 0);
  for (let i = 0; i < n; i++) {
    const t = i / n,
      u = (i + 1) / n,
      id = "bay." + String(i),
      p = station(run, t),
      q = station(run, u),
      B = ring(run, u);
    const L = vertex(A, 0),
      R = vertex(A, A.length - 1),
      ll = vertex(B, 0),
      rr = vertex(B, B.length - 1);
    const dy = run.steps ? p.at[1] - q.at[1] : 0;
    const l = shift(ll, up, dy),
      r = shift(rr, up, dy);
    const walk = deckMap(L, R, r, l, 1);
    const treadWidth = Math.min(Math.hypot(...sub(L, R)), Math.hypot(...sub(l, r)));
    const floor =
      f.floorRelief && !run.steps
        ? crust(skin, id, walk, treadWidth, Math.hypot(...sub(p.at, q.at)))
        : walk;
    if (floor === walk)
      skin.quad(run.steps ? id + ".tread" : id + ".floor", "deck", L, R, r, l, true);
    if (run.steps) {
      skin.quad(id + ".riser", "rib", l, r, rr, ll, true);
      skin.tri(id + ".left.cheek", "rib", L, l, ll, true);
      skin.tri(id + ".right.cheek", "rib", R, rr, r, true);
    }
    const wall = (side: number) => {
      const key = id + (side === -1 ? ".left" : ".right");
      const index = (j: number) => (side === -1 ? j : A.length - 1 - j);
      const glazed = passageWindow(skin, key, side);
      if (
        !glazed &&
        !f.erosion &&
        !f.courses &&
        !f.recessRows &&
        !f.chairRail &&
        !f.dado &&
        !f.plinth &&
        !f.pinstripe
      ) {
        if (side === -1) band(skin, key + ".lining", "wall", A, B, true, 0, shoulder);
        else band(skin, key + ".lining", "wall", A, B, true, shoulder + 1);
        return;
      }
      const inner = (v: Vec3, d: number) => offset(v, (p.yaw + q.yaw) * 0.5, 0, -side * d);
      const map = wallMap(
        heights.map((_, j) => vertex(A, index(j))),
        heights.map((_, j) => vertex(B, index(j))),
        heights,
        inner,
      );
      const chord = Math.hypot(...sub(map(1, 0.44), map(0, 0.44)));
      const h = Math.min(run.a.height, run.b.height);
      if (!glazed) {
        if (f.erosion) relief(skin, key, map, heights, chord, h, side === 1);
        else if (side === -1)
          band(skin, key + ".lining", f.courses ? "basalt" : "wall", A, B, true, 0, shoulder);
        else band(skin, key + ".lining", f.courses ? "basalt" : "wall", A, B, true, shoulder + 1);
      } else
        windowBay(
          skin,
          key,
          i,
          map,
          heights,
          Math.max(chord, 0.01),
          Math.min(run.a.height, run.b.height),
          side === 1,
        );
      // Each chart rises toward the crown, but a viewer sees the two banks
      // with opposite winding. Reverse only the facing chart, not the ring,
      // aperture, illumination sample or structural walk/contact geometry.
      const facing = fitPanels
        ? Object.assign((u: number, v: number, d?: number) => map(side === 1 ? 1 - u : u, v, d), {
            knots: heights,
          })
        : map;
      lining(skin, key, facing, chord, h, glazed);
    };
    wall(-1);
    const high = vertex(A, shoulder),
      highEnd = vertex(B, shoulder);
    const highRight = vertex(A, shoulder + 1),
      highRightEnd = vertex(B, shoulder + 1);
    const soffit = deckMap(high, highEnd, highRightEnd, highRight, -1);
    const length = Math.hypot(...sub(p.at, q.at));
    const clear = Math.min(run.a.height, run.b.height);
    if (f.erosion) relief(skin, id + ".ceiling", soffit, [0, 1], length, clear, false, true);
    else {
      band(skin, id + ".ceiling", "wall", A, B, true, shoulder, shoulder + 1);
      // Barycentre of a real structural face, even on twisted transitions.
      pendant(skin, id + ".ceiling", mix(mix(high, highEnd, 0.5), highRightEnd, 0.32), clear);
    }
    wall(1);

    if (f.scree || f.outcrops)
      for (const sign of [0, 1]) {
        const fraction = Math.min(0.21, 0.74 / treadWidth);
        rubble(
          skin,
          id + ".edge." + String(sign),
          (u, v) => floor(sign ? 1 - fraction * v : fraction * v, u),
          Math.min(treadWidth, length),
        );
      }
    // Tile sizes are targets. Fit integral repeat counts inside each bay.
    if (f.tilePitch)
      tileField(
        skin,
        id + ".paving",
        floor,
        Math.max(1, Math.min(18, Math.round(treadWidth / f.tilePitch))),
        run.steps ? 1 : Math.min(12, Math.max(1, Math.round(length / f.tilePitch))),
        false,
      );
    if (f.cofferCount)
      tileField(
        skin,
        id + ".grid",
        soffit,
        run.steps ? 1 : Math.max(1, Math.round(length / 0.9)),
        f.cofferCount,
        true,
      );
    if (skin.lod < 2 && f.deckJoints) {
      const tile = (s: number, v: number, h: number) => floor(s, v, h);
      const strip = (name: string, paint: Paint, a: number, b: number, x: number, y: number) => {
        const h = name.startsWith("drain") ? 0.004 : name.startsWith("guide") ? 0.01 : 0.007;
        skin.quad(
          id + "." + name,
          paint,
          tile(a, x, h),
          tile(b, x, h),
          tile(b, y, h),
          tile(a, y, h),
        );
      };
      strip("seam", "cavity", 0, 1, 0.978, 1);
      if (run.steps) strip("nose", "accent", 0.05, 0.95, 0.8, 0.94);
      for (const side of [0, 1]) {
        const x = side ? 0.86 : 0.13;
        strip("drain." + String(side), "rib", x - 0.05, x + 0.05, 0, 1);
        if (f.guidance > 0)
          strip(
            "guide." + String(side),
            "light",
            x + 0.008,
            x + 0.017,
            0.12,
            0.12 + 0.75 * f.guidance,
          );
        if (skin.lod === 0 && !run.steps) {
          for (let j = 0; j < 10; j++)
            strip(
              "grate." + String(side) + "." + String(j),
              "cavity",
              x - 0.037,
              x - 0.005,
              0.07 + j * 0.087,
              0.103 + j * 0.087,
            );
          if (fraction(skin.seed, id + "hazard") < f.stripes) {
            const z = side ? 0.785 : 0.185;
            for (let j = 0; j < 4; j++)
              strip(
                "warning." + String(side) + "." + String(j),
                "accent",
                z,
                z + 0.03,
                0.72 + j * 0.05,
                0.746 + j * 0.05,
              );
          }
        }
      }
      if (!run.steps)
        for (const side of [0, 1, 2])
          strip(
            "panelJoint." + String(side),
            "cavity",
            0.25 * side + 0.25,
            0.25 * side + 0.253,
            0,
            1,
          );
    }
    if (f.ribs > 0 && i > 0 && i % stride === 0)
      rim(
        skin,
        id,
        p.at,
        p.yaw,
        A,
        run.a.height * (1 - t) + run.b.height * t,
        run.a.width * (1 - t) + run.b.width * t,
        i % (stride * 3) === 0,
      );
    if (i % stride === 0) {
      const stop = Math.min(1, (i + stride) / n),
        C = stop === u ? B : ring(run, stop);
      const mid = station(run, (t + stop) / 2);
      for (const side of [-1, 1]) {
        const h = (j: number) => (side === -1 ? j : A.length - 1 - j);
        // A stair utility bay may cover several shorter structural spans.
        // If any span is glazed, route the entire rack below the sill;
        // otherwise a solid maintenance panel would occlude that pane.
        const suffix = side === -1 ? ".left" : ".right";
        let glazed = false;
        for (let j = i; j < Math.min(i + stride, n); j++)
          if (passageWindow(skin, "bay." + String(j) + suffix, side)) {
            glazed = true;
            break;
          }
        const bottom = glazed ? 0 : 2,
          top = glazed ? 1 : 6;
        // An explicit rack can bypass the changing automatic panel height.
        // Both bearings sample the same profile height at a common end,
        // keeping the run continuous through intermittent clerestories.
        const rackTop = f.passageWindows ? Math.min(f.windowSill, f.rackTop) : f.rackTop;
        const rack = rackTop
          ? wallMap(
              heights.map((_, k) => vertex(A, h(k))),
              heights.map((_, k) => vertex(C, h(k))),
              heights,
              (p) => p,
            )
          : undefined;
        serviceBay(
          skin,
          id + suffix,
          rack ? rack(0, rackTop * 0.1) : vertex(A, h(bottom)),
          rack ? rack(1, rackTop * 0.1) : vertex(C, h(bottom)),
          rack ? rack(1, rackTop) : vertex(C, h(top)),
          rack ? rack(0, rackTop) : vertex(A, h(top)),
          mid.yaw,
          side,
          true,
        );
      }
      const high = (r: Vec3[], s: number) => mix(vertex(r, shoulder), vertex(r, shoulder + 1), s);
      const crown = Math.min(
        Math.hypot(...sub(high(A, 0), high(A, 1))),
        Math.hypot(...sub(high(C, 0), high(C, 1))),
      );
      const length = Math.hypot(...sub(high(A, 0.5), high(C, 0.5)));
      const spacing = crown / Math.max(1, f.lamps);
      for (let j = 0; j < f.lamps; j++) {
        const y = (j + 0.5) / f.lamps;
        lamp(
          skin,
          id + ".lamp." + String(j),
          shift(mix(high(A, y), high(C, y), 0.5), up, -0.109),
          mid.yaw,
          Math.min(2, length * 0.59),
          Math.max(0.02, spacing * f.lightWidth),
        );
      }
      if (skin.lod < 2)
        for (let j = 0; j < f.overhead; j++) {
          const y = f.overhead > 1 ? 0.02 + (0.96 * j) / (f.overhead - 1) : 0.04;
          const a = shift(high(A, y), up, -0.235),
            b = shift(high(C, y), up, -0.235);
          skin.pipe(
            id + ".overhead." + String(j),
            j % 2 ? "pipe" : "rib",
            a,
            b,
            Math.min(f.radius, (crown / Math.max(1, f.overhead)) * 0.35),
          );
        }
    }
    A = B;
  }
  return gate(
    skin,
    run.a,
    run.door,
    run.open,
    false,
    galleryGate ? ["link", run.id, "gate"] : undefined,
  );
}
