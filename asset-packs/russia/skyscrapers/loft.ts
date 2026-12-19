import type { Draft, V, Finish } from "@scenurgy/buildings-pack/houses/draft";
import { mix, type Block } from "./plates";
import type { Skyscrapers } from "./parameters";
export interface Site {
  readonly p: Skyscrapers;
  readonly d: Draft;
  readonly q: number;
  readonly individual: boolean;
}

/** @param b - A transfer-deck interval. Coarse levels decimate the arc
 * and distance bands but retain all four shoulders and terminal sections. */
export function loft({ d, p, q, individual }: Site, b: Block) {
  const { plate, id, x, s } = b,
    parent = { parent: id };
  // Keep at least the fitted corner stations at every inhabited tier.
  const stations = Math.ceil(4 * p.roundness);
  const count = p.interior
    ? stations * (q >= 4 ? 2 : 1)
    : Math.max(1, Math.ceil(p.roundness * ([2, 4, 5, 7, 10, 14][q] ?? 1)));
  const inset = Math.min(0.22 + b.recess, Math.min(b.w, b.d) * 0.34);
  const jump =
    q || p.interior
      ? 1
      : Math.min(6, Math.max(1, Math.floor((18 * s.floors) / (Math.abs(p.twist) + 1))));
  const course = (f: number) => id + ".f" + String(f);
  const outer: [number, number][] = [];
  const roof: V[] = [],
    foot: V[] = [];
  for (let side = 0; side < 4; side++) {
    const width = (side % 2 ? b.d : b.w) * 2 * (1 - p.roundness);
    const divisions = p.interior
      ? Math.max(1, Math.min(24, Math.round(width / p.bay)))
      : q < 2
        ? 1
        : Math.max(1, Math.min(24, Math.round((width / p.bay) * (q === 2 ? 0.44 : 1))));
    const spans = [0, ...Array.from({ length: count }, (_, k) => 1 + k / count)];
    const panes = [
      ...Array.from({ length: divisions }, (_, k) => k / divisions),
      ...spans.slice(1),
      2,
    ];
    const base = plate(b.first),
      last = plate(b.end);
    // On a helicoid an entire wall is not planar. Subdivide the occupied
    // backing at the same stations as the curtain, so its triangle diagonal
    // cannot break through the glazing half way along a twisted face.
    const stock = p.twist ? panes.slice(0, -1) : spans;
    for (const u of stock) {
      outer.push([side, u]);
      roof.push(last.point(side, u, -inset, false));
      foot.push(base.point(side, u, -inset, false));
    }
    for (let f = b.first; f < b.end; f += jump) {
      const key = course(f),
        next = Math.min(b.end, f + jump),
        lo = plate(f),
        hi = plate(next),
        seam = p.belt > 0 && f > 0 && f % p.belt === 0;
      const band = seam
        ? Math.min(0.985, p.beltHeight)
        : Math.max(p.spandrel, side % 2 ? p.striped : 0);
      const material: Finish = seam ? "dark" : side % 2 && p.striped ? "light" : "panel";
      // The masonry is one closed polyhedron per stage, not thousands
      // of free-standing glass leaves. Wall cells share their owner.
      if (!p.interior)
        for (const [j, u] of stock.entries()) {
          const v = stock[j + 1] ?? 2,
            a = lo.point(side, u, -inset, false),
            e = lo.point(side, v, -inset, false);
          const out: V = [a[0] - x, 0, a[2] - s.z];
          d.face(
            id + ".core",
            "ExteriorWall",
            "wall",
            out,
            [a, e, hi.point(side, v, -inset, false), hi.point(side, u, -inset, false)],
            parent,
          );
        }
      for (let j = 0; j < panes.length - 1; j++) {
        const u = panes[j] as number,
          v = panes[j + 1] as number;
        const a = lo.point(side, u),
          c = hi.point(side, u),
          e = lo.point(side, v),
          g = hi.point(side, v);
        const direction: V = [(a[0] + e[0]) * 0.5 - x, 0, (a[2] + e[2]) * 0.5 - s.z];
        const tag = individual ? key + ".s" + String(side) + ".p" + String(j) : key;
        const glassBottom = q || p.interior ? band : 0;
        if (q || p.interior) {
          d.face(
            tag + ".sash",
            "Spandrel",
            material,
            direction,
            [a, e, mix(e, g, band), mix(a, c, band)],
            parent,
          );
        }
        if (glassBottom < 1) {
          const gap =
            q >= 3
              ? Math.min(0.19, p.seam / Math.max(0.04, Math.hypot(e[0] - a[0], e[2] - a[2])))
              : 0;
          const trim = mix(a, e, gap),
            topTrim = mix(c, g, gap);
          d.face(
            tag + ".lite",
            // Mirror-coated units stay opaque. A continuous reflective
            // skin avoids a false vertical seam where the room-chart
            // projection rejects all but one nearly upright twisted bay.
            d.random("vision." + tag) < p.clearShare ? "WindowPane" : "CoatedPane",
            "glass",
            direction,
            [mix(trim, topTrim, glassBottom), mix(e, g, glassBottom), g, topTrim],
            parent,
          );
          if (gap > 0) {
            d.face(
              tag + ".bar",
              "WindowFrame",
              "metal",
              direction,
              [mix(a, c, band), mix(trim, topTrim, band), topTrim, c],
              parent,
            );
            if (q === 5) {
              const p0 = lo.point(side, u, 0.085),
                p1 = hi.point(side, u, 0.085);
              d.face(
                tag + ".fin",
                "Gasket",
                "dark",
                [e[0] - a[0], 0, e[2] - a[2]],
                [a, p0, p1, c],
                parent,
              );
            }
          }
        }
        if (q >= 4 && band < 1) {
          const off = [
            lo.point(side, u, 0.11),
            lo.point(side, v, 0.11),
            hi.point(side, v, 0.11),
            hi.point(side, u, 0.11),
          ] as const;
          const one = mix(off[0], off[3], band),
            two = mix(off[1], off[2], band);
          d.face(
            tag + ".sill",
            "Sill",
            "metal",
            direction,
            [mix(off[0], off[3], band * 0.86), mix(off[1], off[2], band * 0.86), two, one],
            parent,
          );
          if (q === 5)
            d.face(
              tag + ".cap",
              "Sill",
              "metal",
              [0, 1, 0],
              [mix(a, c, band), mix(e, g, band), two, one],
              parent,
            );
        }
      }
      if (p.ribbon && (!p.interior || q)) {
        // A strip wraps the corner on both faces and follows every floor,
        // so it traces a helix when the plate rotates, not a straight chord.
        const border = p.ribbon,
          points = [1 - border, ...spans.slice(1), 2];
        for (const [j, u] of points.entries()) {
          const v = points[j + 1] ?? border,
            edge = points[j + 1] === undefined ? (side + 1) % 4 : side;
          const a = lo.point(side, u, 0.23),
            e = lo.point(edge, v, 0.23);
          d.face(
            key + ".edge",
            "CornerBand",
            "trim",
            [a[0] - x, 0, a[2] - s.z],
            [a, e, hi.point(edge, v, 0.23), hi.point(side, u, 0.23)],
            parent,
          );
        }
      }
    }
  }
  // The occupied survey closes each room at the transfer and top. A fan
  // across a shoulder would seal the stair. Only cap the final weather screen.
  if (p.interior) {
    if (b.final) {
      const section = plate(b.end);
      const centre: V = [x, b.top - 0.5 * Math.abs(b.fall) * (b.top - b.bottom), s.z];
      const ring = outer.map(([side, u]) => section.point(side, u, 0, false));
      for (const [i, a] of ring.entries()) {
        const c = ring[(i + 1) % ring.length];
        if (c) d.face(id + ".hat", "RoofDeck", "roof", [0, 1, 0], [centre, a, c], parent);
      }
    }
    return;
  }
  // Caps are triangle fans around the shaft, with a second flange to
  // cover the insulation thickness beneath the façade. No real interior.
  for (const [top, ring] of [
    [false, foot],
    [true, roof],
  ] as const) {
    const normal: V = [0, top ? 1 : -1, 0];
    const centre: V = [x, ring.reduce((sum, pt) => sum + pt[1], 0) / ring.length, s.z];
    const section = plate(top ? b.end : b.first);
    for (const [i, a] of ring.entries()) {
      const c = ring[(i + 1) % ring.length] as V;
      d.face(id + ".core", "ExteriorWall", "wall", normal, [centre, a, c], parent);
      const [side, u] = outer[i] as [number, number];
      const next = outer[i + 1];
      const v = next?.[0] === side ? next[1] : 2;
      const lip = p.ribbon ? 0.24 : 0.025;
      d.face(
        id + (top ? ".deck" : ".soffit"),
        "RoofDeck",
        "roof",
        normal,
        [a, c, section.point(side, v, lip, false), section.point(side, u, lip, false)],
        parent,
      );
    }
  }
}
