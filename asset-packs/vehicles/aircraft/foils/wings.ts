import type { Aircraft, Paint, V } from "../mesh";
import { axis, loft, point, pod, type Bay, type Foil, type Frame } from "./loft";
import { rad, wing } from "./profile";

/** @param a - Mutable worker assembly.
 * @param id - Wing carrying this extension.
 * @param side - Signed outside direction (−X left, +X right).
 * @param root - Exact end rib of the main plane.
 * @param down - Whether to bend towards the ground.
 *
 * Integrate a constant-curvature elbow followed by a straight leg. In a
 * local outward/up plane, (dx,dy)/dl = (cos θ,sin θ). With θ linear in
 * arclength l, the integral is R(sin θ,1−cos θ), R = l/θ. The thickness
 * vector rotates through the same angle. At the joint both displacement
 * and slope agree. The horizontal raked tip is the zero-curvature limit. */
function extension(a: Aircraft, id: string, side: number, root: Frame, down: boolean) {
  const p = a.p,
    fence = p.wingtip === "fence",
    forked = p.wingtip === "split" || fence,
    // The lower tine is shorter to preserve ground clearance. A fence
    // carries essentially vertical plates above and below the end rib.
    length = ((p.span * p.wingletHeight) / 200) * (down && forked ? 0.48 : 1),
    limit = down
      ? Math.min(
          length,
          Math.max(root.y * 0.15, root.y - root.thickness - root.chord * Math.max(0, root.slope)),
        )
      : length,
    bend = p.wingtip === "raked" ? 0 : (90 - (fence ? 0 : p.wingletCant)) * rad * (down ? -1 : 1),
    // A blended tip spreads the turn over half its length. Thicker sections
    // need a larger elbow to avoid folding the inside skin back on itself.
    arc = Math.min(
      1,
      Math.max(p.wingtip === "blended" ? 0.52 : 0.16, (root.thickness * Math.abs(bend)) / limit),
    ),
    radius = bend === 0 ? 0 : (limit * arc) / bend;
  const foil: Foil = (s) => {
    const theta = bend * Math.min(1, s / arc),
      straight = limit * (bend === 0 ? s : Math.max(0, s - arc)),
      dx = radius * Math.sin(theta) + straight * Math.cos(theta),
      dy = radius * (1 - Math.cos(theta)) + straight * Math.sin(theta),
      taper = 1 - s * (1 - p.wingletTaper / 100);
    return {
      ...root,
      x: root.x + side * dx,
      y: root.y + dy,
      z: root.z - limit * s * Math.tan(rad * p.wingletSweep),
      nx: -side * Math.sin(theta),
      ny: Math.cos(theta),
      chord: root.chord * taper,
      thickness: root.thickness * taper,
    };
  };
  const bands: Bay[] = p.tipBand
    ? [
        { start: 0, end: 0.77 },
        { start: 0.77, end: 0.86, finish: "stripe" },
        { start: 0.86, end: 1 },
      ]
    : [{ start: 0, end: 1 }];
  loft(
    a,
    id + (down ? ".lower" : ".tip"),
    fence ? "WingFence" : "Winglet",
    foil,
    side,
    "accent",
    bands,
  );
}

/** @param a - Aircraft receiving strobe and position-light parts.
 * @param id - Outermost illuminated wing address.
 * @param side - Sign of the local X coordinate.
 * @param foil - Neutral wing surface. Size the two lenses from chord and
 * section thickness, so neither consumes an entire slim glider tip. */
function lights(a: Aircraft, id: string, side: number, foil: Foil) {
  const tip = foil(0.995),
    r = Math.min(a.p.span * 0.0026, tip.thickness * 0.47),
    pos = point(tip, 0.05),
    strobe = point(tip, 0.88);
  // With the vehicle pack's +X right convention, the port lens is red.
  const colour = side < 0 ? "red" : "green";
  a.add(
    id + ".position",
    "NavigationLight",
    pos,
    [colour],
    (m) => {
      pod(m, colour, pos, [1.5 * r, r, 2.1 * r]);
    },
    1,
  );
  a.add(
    id + ".strobe",
    "TipStrobe",
    strobe,
    ["light"],
    (m) => {
      pod(m, "light", strobe, [r, 0.7 * r, 1.35 * r]);
    },
    1,
  );
}

/** @param a - Aircraft receiving the geometric details.
 * @param id - Parent wing address.
 * @param foil - Continuous mounted surface.
 * @param first - Inboard limit of movable flaps.
 * @param last - Outboard limit, shared with the aileron.
 *
 * Flap tracks terminate in slender rounded blisters under the wing. Place
 * each one at the actual local underside, biasing the longer end aft.
 * Inspection seams follow both skins and stop before the hinged panels. */
function equipment(a: Aircraft, id: string, foil: Foil, first: number, last: number) {
  const p = a.p,
    hinge = 1 - p.flapChord / 100;
  for (let i = 0; i < p.flapTracks; i++) {
    // Half a bay at each end prevents a collision with the root and tip ribs.
    const s = first + ((last - first) * (i + 0.5)) / p.flapTracks,
      q = foil(s),
      contact = point(q, hinge, -1),
      r = Math.min(q.chord * 0.038, p.width * 0.053, q.thickness * 0.35, contact[1] * 0.41),
      depth = q.chord * (1 - hinge),
      centre: V = [contact[0], contact[1] - r * 0.42, contact[2] - depth * 0.4],
      // Read back the *actual* travel, including any ground limit. Map
      // each aft station into the rotated hinge-to-tip line, keeping
      // the leading section fixed under the spar. Continue a short way
      // past the trailing edge, as on an exposed flap actuator housing.
      tip = point(q, 1, 0, { hinge, angle: p.flaps, type: "Flap", name: "flap" }),
      pivot = point(q, hinge),
      conform = (v: V): V => {
        const t = Math.max(0, (pivot[2] - v[2]) / depth);
        return [v[0], v[1] + t * (tip[1] - pivot[1]), v[2] + t * (tip[2] - pivot[2] + depth)];
      };
    a.add(
      id + ".track" + String(i),
      "FlapTrackFairing",
      conform(centre),
      ["wing"],
      (m) => {
        pod(m, "wing", centre, [r * 0.87, r, depth * 1.1], 0.38, conform);
      },
      1,
    );
  }
  for (let i = 0; i < p.wingPanels; i++) {
    const s = first + ((0.98 - first) * (i + 0.5)) / p.wingPanels,
      // A seam spans 0.08% of the semispan, roughly 14 mm on a jet.
      width = 0.0008;
    a.add(
      id + ".joint" + String(i),
      "WingSkinJoint",
      point(foil(s), 0.32, 1),
      ["seam"],
      (m) => {
        for (const f of [-1, 1])
          m.grid(
            "seam",
            1,
            10,
            (l, t) => {
              const q = foil(s + width * (l - 0.5));
              // A narrow proud lip follows the skin. Stop short of even the
              // deepest flap hinge so the line stays with the fixed structure.
              return point(q, 0.12 + 0.41 * t, f, undefined, f * q.thickness * 0.006);
            },
            () => [0, f, 0],
          );
      },
      0,
    );
  }
  // An upper-surface brake rotates about a chordwise datum ahead of the
  // flaps. The small inset lets both ends move without rubbing a neighbour.
  const front = hinge - 0.21,
    span = (s: number) => first + (last - first) * (0.04 + 0.92 * s),
    at = (s: number, t: number): V => {
      const q = foil(span(s)),
        base = point(q, front + 0.18 * t, 1),
        arm = 0.18 * t * q.chord,
        theta = rad * p.spoilers;
      return [
        base[0],
        base[1] + q.thickness * 0.012 + arm * Math.sin(theta),
        base[2] + arm * (1 - Math.cos(theta)),
      ];
    };
  const address = id + ".spoiler",
    pivot = at(0, 0);
  a.add(
    address,
    "Spoiler",
    pivot,
    ["wing", "seam"],
    (m) => {
      const n = m.level === 0 ? 10 : m.level === 1 ? 5 : 2,
        normal: V = [0, Math.cos(rad * p.spoilers), Math.sin(rad * p.spoilers)];
      // Distinct finishes on either side distinguish the exposed inner face
      // without coplanar opposing triangles when the spoiler is flush.
      const under = (s: number, t: number): V => {
        const top = at(s, t),
          gauge = foil(span(s)).thickness * 0.009;
        return [top[0], top[1] - normal[1] * gauge, top[2] - normal[2] * gauge];
      };
      m.grid("wing", n, 4, at, () => normal);
      m.grid("seam", n, 4, under, () => [0, -normal[1], -normal[2]]);
      m.grid(
        "seam",
        n,
        1,
        (s, t) => (t < 0.5 ? at(s, 1) : under(s, 1)),
        () => [0, normal[2], -normal[1]],
        false,
      );
    },
    p.spoilers > 0 ? 2 : 1,
  );
  a.joint(address, pivot, axis(pivot, at(1, 0)));
}

/** @param a - Aircraft receiving physical spars and tension wires.
 * @param id - Wing owning the hardware.
 * @param side - Transverse reflection sign.
 * @param foil - Higher surface for stacked wings, otherwise the sole plane.
 * @param below - Adjacent lower plane, absent when bracing to the fuselage.
 * Vertical interplane cabanes are independent of optional outer bracing.
 * This keeps upper wings seated even with a large positive stagger. */
function braces(a: Aircraft, id: string, side: number, foil: Foil, below?: Foil) {
  const { p, d } = a;
  if (!below && p.struts === "none") return;
  const station = p.strutStation / 100,
    inner = Math.min(0.19, (p.width / p.span) * 0.8),
    radius = Math.min(p.span * 0.003, p.width * 0.032);
  const foot = (u: number, s: number): V => {
    if (below) return point(below(s), u);
    // Seat the root in the body on the side opposite the wing height.
    // Sample the local radius, including on the tapered fuselage ends.
    const t = Math.min(0.94, (p.wingStation + u * p.rootChord) / 100),
      q = d.section(t);
    return [side * q.rx * 0.52, q.y + (p.wingHeight < 0 ? 1 : -1) * q.ry * 0.74, d.z(t)];
  };
  const stay = (name: string, x: V, y: V, wire = false) => {
    const paint = wire ? "dark" : "metal";
    a.add(
      id + "." + name,
      wire ? "BracingWire" : "WingStrut",
      x,
      [paint],
      (m) => {
        m.rod(paint, x, y, radius * (wire ? 0.17 : 1), m.level === 0 ? 10 : 6);
      },
      wire ? 0 : 2,
    );
  };
  // The forward and rear spars sit at 22% and 62% of the local chord.
  if (below)
    for (const [name, u] of [
      ["front", 0.22],
      ["back", 0.62],
    ] as const)
      stay(name, foot(u, inner), point(foil(inner), u));
  if (p.struts === "none") return;
  const root = below ? station : inner;
  if (p.struts === "single") stay("strut", foot(0.33, root), point(foil(station), 0.33));
  else {
    const vee = p.struts === "vee";
    stay("forward", foot(vee ? 0.42 : 0.62, root), point(foil(station), 0.22));
    stay("rear", foot(vee ? 0.42 : 0.22, root), point(foil(station), 0.62));
  }
  if (p.rigging) {
    stay("wire", foot(0.22, inner), point(foil(station), 0.62), true);
    if (below) stay("return", foot(0.62, station), point(foil(inner), 0.22), true);
  }
}

/** @param a - Aircraft with the shared body sampler.
 * @param foil - One signed, staggered lifting plane.
 * @param end - First structural rib as a fraction of semispan.
 * @returns The buried span at each chord and face. At upper and lower
 * skin points the local body radius can differ appreciably. A root in
 * the lower half of a round body is wider at the upper skin.
 *
 * Follow only the portion connected to the centreline. Exposed extensions
 * over the roof, ahead of the nose or past the stern retain a complete
 * carry-through. The socket is a rendering boundary. The neutral spar
 * and its analytic stations remain available to mounts and collision.
 */
function socket(a: Aircraft, foil: Foil, end: number) {
  const { p, d } = a;
  // Use the same Lamé power as the shell. A 6% radial seat leaves
  // overlap under the coarsest curved body facets. Preserve at least
  // 3% of the first bay if a very broad body encloses its end rib.
  const n = 2 + 0.03 * p.bodySquareness,
    limit = Math.min(p.width / p.span, 0.97 * end),
    threshold = 0.94 ** n;
  // A strip reuses each chord station in every span row and in both
  // tangent samples. Cache only the two physical skins, per assembly.
  const lower = new Map<number, number>(),
    upper = new Map<number, number>();
  return (u: number, face: number) => {
    const cache = face < 0 ? lower : upper;
    const hit = cache.get(u);
    if (hit !== undefined) return hit;
    /** @param s - Candidate span fraction.
     * @returns Whether the skin is safely inside a real body section. */
    const buried = (s: number) => {
      const [x, y, z] = point(foil(s), u, face);
      const t = 0.5 - z / p.length;
      if (t < 0 || t > 1) return false;
      const section = d.section(t);
      return (
        Math.abs(x / section.rx) ** n + Math.abs((y - section.y) / section.ry) ** n <= threshold
      );
    };
    let inside = 0;
    if (buried(0)) {
      // Bracket the first exit before bisection. A swept spar can leave
      // a tapered shoulder, then enter a wider part of the body again.
      // Eight intervals and thirteen halvings resolve 1/65536 of the
      // root span, under 0.2 mm even on the widest admitted envelope.
      for (let i = 1; i <= 8; i++) {
        let outside = (limit * i) / 8;
        if (buried(outside)) {
          inside = outside;
          continue;
        }
        for (let j = 0; j < 13; j++) {
          const middle = (inside + outside) / 2;
          if (buried(middle)) inside = middle;
          else outside = middle;
        }
        break;
      }
    }
    cache.set(u, inside);
    return inside;
  };
}

/** @param a - Worker assembly. Draw zero to three continuous mirrored planes,
 * each using the same chord field as mounts and low-speed controls. The
 * two semispans share a neutral datum. Only one tier carries the main
 * position lamps to avoid conflicting indications from multiple levels. */
export function wings(a: Aircraft) {
  const { p, d } = a,
    tiers = { none: 0, single: 1, biplane: 2, triplane: 3 }[p.wingLayout],
    edge: Paint =
      p.leadingEdge === "polished" ? "chrome" : p.leadingEdge === "deiced" ? "rubber" : "wing",
    // Reserve root and tip ribs. On compact airframes keep a finite flap
    // bay even where a broad body hides part of its inboard edge.
    start = Math.min(0.34, p.width / p.span + 0.03),
    end = p.flapEnd / 100;
  for (const side of [-1, 1]) {
    let below: Foil | undefined;
    for (let i = 0; i < tiers; i++) {
      const id = (side < 0 ? "leftwing" : "rightwing") + (i === 0 ? "" : ".tier" + String(i)),
        gap = (i * p.height * p.tierGap) / 100,
        stagger = (i * p.stagger * p.rootChord * p.length) / 10000;
      const foil: Foil = (s) => {
        const q = wing(p, d.cy, s);
        return { ...q, x: side * q.x, y: q.y + gap, z: q.z + stagger, nx: 0, ny: 1 };
      };
      const bays: Bay[] = [
        { start: 0, end: start },
        {
          start,
          end,
          move: { name: "flap", type: "Flap", hinge: 1 - p.flapChord / 100, angle: p.flaps },
        },
        {
          start: end,
          end: 0.96,
          move: {
            name: "aileron",
            type: "Aileron",
            hinge: 1 - p.aileronChord / 100,
            angle: side * p.ailerons,
          },
        },
        { start: 0.96, end: 1 },
      ];
      // A cranked spar has two distinct hinge axes. Split exactly at the
      // elbow so a coarse level cannot replace the kink by a straight chord.
      const elbow = p.crankStation / 100;
      const panels =
        p.wingShape !== "cranked"
          ? bays
          : bays.flatMap((b): Bay[] => {
              if (elbow <= b.start + 1e-6 || elbow >= b.end - 1e-6) return [b];
              const outer = b.move ? { move: { ...b.move, name: b.move.name + "outer" } } : {};
              return [
                { ...b, end: elbow },
                { ...b, ...outer, start: elbow },
              ];
            });
      // Keep the authored bay interval at zero so a clipped leading
      // panel cannot accidentally become a slat or acquire a slide port.
      const seated = panels.map((b) =>
        b.start === 0 ? { ...b, socket: socket(a, foil, b.end) } : b,
      );
      loft(a, id, "Wing", foil, side, "wing", seated, edge);
      const root = foil(0),
        tip = foil(1);
      // A conservative box encloses the exposed primary spar. It is a
      // contact proxy, independent of panel detail or the chosen mesh LOD.
      const support = point(foil(0.5), 0.35);
      a.collider(id, support, [
        p.span / 2,
        root.thickness + Math.abs(tip.y - root.y),
        Math.max(root.chord, tip.chord) + Math.abs(tip.z - root.z),
      ]);
      if (p.wingtip !== "plain" && p.wingtip !== "downturned") extension(a, id, side, tip, false);
      if (p.wingtip === "split" || p.wingtip === "fence" || p.wingtip === "downturned")
        extension(a, id, side, tip, true);
      if (p.navLights && i === tiers - 1) lights(a, id, side, foil);
      if (i === 0) equipment(a, id, foil, start, end);
      if (below || tiers === 1) braces(a, id, side, foil, below);
      below = foil;
    }
  }
}
