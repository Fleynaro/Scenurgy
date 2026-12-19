import type { DeckPlan } from "../layout";
import type { Vec3 } from "@scenurgy/contracts";
import { type DeckStock, rect } from "../stock";

/** The opening interval and tread run come from the same cut. Top of the
 * last tread is exactly the upper plane; the first riser sits on Y=0. */
export function stairBounds(p: DeckPlan, side: -1 | 1) {
  const x = p.dx * side,
    a = x - p.c.stairWidth / 2,
    b = x + p.c.stairWidth / 2;
  return { a, b, x, loop: rect(a, b, p.front, p.front + p.run) };
}
function guard(k: DeckStock, id: string, x0: number, x1: number, y: number, z: number) {
  const { guardHeight: h, guardPitch } = k.p.c,
    posts = Math.max(1, Math.ceil((x1 - x0) / guardPitch));
  const q = y + h;
  k.block(
    id + ".cap",
    "handrail",
    "rail",
    x0,
    x1,
    q - 0.046,
    q + 0.022,
    z - 0.05,
    z + 0.05,
    "both",
  );
  k.block(
    id + ".mid",
    "handrail",
    "frame",
    x0,
    x1,
    q - 0.222,
    q - 0.18,
    z - 0.024,
    z + 0.024,
    "both",
  );
  for (let i = 0; i <= posts; i++) {
    const x = x0 + 0.054 + ((x1 - x0 - 0.108) * i) / posts,
      label = id + ".post." + String(i);
    k.block(
      label,
      "upright",
      "inset",
      x - 0.024,
      x + 0.024,
      y,
      q - 0.046,
      z - 0.024,
      z + 0.024,
      "both",
    );
    if (!k.lod) {
      k.block(
        label + ".shoe",
        "join",
        "frame",
        x - 0.055,
        x + 0.055,
        y,
        y + 0.08,
        z - 0.074,
        z + 0.074,
      );
      k.block(
        label + ".guide",
        "light",
        "marker",
        x - 0.024,
        x + 0.024,
        q - 0.145,
        q - 0.097,
        z + 0.024,
        z + 0.036,
      );
    }
  }
}
/**
 * Fit a single tapered stringer under one side of an exposed flight. Its
 * upper datum follows the underside of the actual nosings; the toe shrinks
 * so the last shallow plate can reach the lower floor without clipping it.
 * @param k - Deck author. @param id - Stable beam part. @param x - Beam axis.
 * @param z0 - Upper tread station. @param z1 - Lower station; +Z descends.
 * @param top - Beam's top Y, as a function of distance along the flight.
 */
function stringer(
  k: DeckStock,
  id: string,
  x: number,
  z0: number,
  z1: number,
  top: (z: number) => number,
) {
  const edge = (s: number, z: number, low = false): Vec3 => [
    x + 0.057 * s,
    low ? Math.max(0.006, top(z) - 0.155) : top(z),
    z,
  ];
  const [a, b, d, e] = [edge(-1, z0), edge(1, z0), edge(1, z1), edge(-1, z1)] as const;
  const [A, B, D, E] = [
    edge(-1, z0, true),
    edge(1, z0, true),
    edge(1, z1, true),
    edge(-1, z1, true),
  ] as const;
  const faces: readonly (readonly [Vec3, Vec3, Vec3, Vec3, Vec3])[] = [
    [a, b, d, e, [0, 1, 0]],
    [E, D, B, A, [0, -1, 0]],
    [a, e, E, A, [-1, 0, 0]],
    [b, B, D, d, [1, 0, 0]],
    [a, A, B, b, [0, 0, -1]],
    [e, d, D, E, [0, 0, 1]],
  ];
  for (const [q, r, s, t, n] of faces) k.skin(id, "stringer", "frame", n, q, r, s, t, "both");
}

/** Landing guards follow only closed fascia spans between traversal gaps.
 * Actual stairs and optional side galleries have no through-lane rail. */
export function appendTransfer(k: DeckStock) {
  const { c, layout: l, front: f, run } = k.p,
    h = l.upperHeight,
    w = l.halfWidth;
  const left = stairBounds(k.p, -1),
    right = stairBounds(k.p, 1);
  const count = k.lod === 2 ? 2 : Math.ceil((2 * w) / c.deckPitch);
  const edge = (i: number) => -w + (2 * w * i) / count;
  k.tile("upper", "terrace", "plate", -w, w, l.aft, f, h, "solid");
  for (let i = 0; i < count; i++) {
    const x = edge(i),
      end = edge(i + 1),
      dx = k.lod === 2 ? 0 : c.deckSeam;
    const label = "upper.plate." + String(i);
    k.tile(label, "plate", i % 3 === 0 ? "brushed" : "plate", x + dx, end, l.aft, f, h);
    if (dx) k.tile("upper", "terrace", "seam", x, x + dx, l.aft, f, h);
  }
  k.support("threshold", [l.portalX ?? 0, h, l.aft], 17000);
  k.support("upper", [0, h, (l.aft + f) / 2], 17000);
  // Roll-up fascia is interrupted by each flight. No vertical sheet in
  // the middle of a passage: even the collision uses these same gaps.
  const openings = l.sideWalkEdges;
  const [inside, outside] = openings ?? [w, w];
  const fascia: ReadonlyArray<readonly [string, number, number]> = openings
    ? [
        ["guard.0.outboard", -w, -outside],
        ["guard.0", -inside, left.a],
        ["guard.1", left.b, right.a],
        ["guard.2", right.b, inside],
        ["guard.2.outboard", outside, w],
      ]
    : [
        ["guard.0", -w, left.a],
        ["guard.1", left.b, right.a],
        ["guard.2", right.b, w],
      ];
  if (openings) {
    // Keep the rear riser below each new continuous walking joint. No stock
    // or lamp crosses the y=h access strip between the terrace and walkway.
    for (const side of [-1, 1] as const) {
      const a = side < 0 ? -outside : inside,
        b = side < 0 ? -inside : outside;
      k.skin(
        "sideWalk." + (side < 0 ? "port" : "starboard") + ".under",
        "riser",
        "frame",
        [0, 0, 1],
        [a, 0, f],
        [b, 0, f],
        [b, h - 0.155, f],
        [a, h - 0.155, f],
        "both",
      );
    }
  }
  for (const [name, a, b] of fascia) {
    k.skin(name, "riser", "frame", [0, 0, 1], [a, 0, f], [b, 0, f], [b, h, f], [a, h, f], "both");
    k.block(name + ".lip", "border", "inset", a, b, h - 0.22, h - 0.012, f, f + 0.085);
    const n = Math.ceil((b - a) / 2.4);
    for (let j = 0; j < n; j++) {
      const u = a + ((b - a) * j) / n,
        v = a + ((b - a) * (j + 1)) / n;
      k.block(
        name + ".lamp." + String(j),
        "ribbon",
        "white",
        u + 0.1,
        v - 0.1,
        h - 0.178,
        h - 0.061,
        f + 0.085,
        f + 0.099,
      );
      if (k.lod === 0 && v - u > 0.21) {
        k.block(
          name + ".panel." + String(j),
          "plate",
          "inset",
          u + 0.085,
          v - 0.085,
          0.12,
          h - 0.34,
          f,
          f + 0.036,
        );
        k.block(
          name + ".shoe." + String(j),
          "join",
          "frame",
          u + 0.12,
          v - 0.12,
          0.02,
          0.13,
          f,
          f + 0.067,
        );
      }
    }
    guard(k, name, a + 0.065, b - 0.065, h, f - 0.117);
  }
  for (const side of [-1, 1] as const) {
    const { a, b, x } = stairBounds(k.p, side),
      name = side < 0 ? "flight.left" : "flight.right";
    const open = l.openTreads === true;
    // The dashed-out stair well is filled by the floor beneath a visible
    // open flight. On the old transfer card its liner is decorative only.
    k.tile(
      name + ".under",
      "backplate",
      open ? "brushed" : "seam",
      a,
      b,
      f,
      f + run,
      0,
      open ? "both" : "view",
    );
    k.skin(
      name + ".rear",
      "backplate",
      "frame",
      [0, 0, 1],
      [a, 0, f],
      [b, 0, f],
      [b, h, f],
      [a, h, f],
    );
    const { stairCount: n, stairSkirt } = c,
      dh = h / n,
      dz = run / n,
      thick = dh * (open ? Math.min(stairSkirt, 0.31) : stairSkirt);
    const top = (z: number) => Math.max(0.025, h - (h * (z - f)) / run - thick - 0.01);
    if (open)
      for (const s of [-1, 1] as const)
        stringer(k, name + (s < 0 ? ".L" : ".R"), x + s * c.stairWidth * 0.34, f, f + run, top);
    k.end(name + ".top", [x, h, f], Math.PI);
    k.end(name + ".bottom", [x, 0, f + run], 0);
    for (let i = 0; i < n; i++) {
      const j = i + 1,
        lo = i * dh,
        y = j === n ? h : j * dh,
        z = f + run - j * dz,
        tip = f + run - i * dz;
      const id = name + ".step." + String(i);
      k.datum(id, "tread", [x, y, (z + tip) / 2]);
      k.support(id, [x, y, (z + tip) / 2], 2300);
      // Visible floating plate, but a solid step riser for a capsule controller.
      // A physical riser never extends above the matching visible tread.
      k.tile(id, "tread", "plate", a, b, z, tip, y, "solid");
      k.skin(
        id,
        "riser",
        "frame",
        [0, 0, 1],
        [a, lo, tip],
        [b, lo, tip],
        [b, y, tip],
        [a, y, tip],
        "solid",
      );
      k.block(id, "tread", i % 3 ? "plate" : "brushed", a, b, y - thick, y, z, tip);
      if (open) {
        // The narrow luminous front is a separate lens, not extra light
        // painted into the step or a vertical fake riser.
        const half = c.stairWidth * 0.15,
          led = tip + 0.002;
        k.skin(
          id + ".light",
          "light",
          "white",
          [0, 0, 1],
          [x - half, y - thick * 0.63, led],
          [x + half, y - thick * 0.63, led],
          [x + half, y - thick * 0.29, led],
          [x - half, y - thick * 0.29, led],
        );
        for (const s of [-1, 1] as const) {
          const q = x + s * c.stairWidth * 0.34;
          const from = z + dz * 0.51,
            until = z + dz * 0.76;
          // A shallow saddle puts the load on its continuous stringer,
          // without making the whole tread into a thick solid foot.
          k.block(
            id + (s < 0 ? ".port-saddle" : ".starboard-saddle"),
            "splice",
            "frame",
            q - 0.044,
            q + 0.044,
            Math.min(top(until), y - thick - 0.006),
            y - thick,
            from,
            until,
            "both",
          );
        }
      } else {
        const stripe = side < 0 ? b - 0.622 : a + 0.622;
        k.block(
          id + ".light",
          "light",
          "white",
          stripe - 0.39,
          stripe + 0.39,
          y - thick * 0.7,
          y - thick * 0.27,
          tip,
          tip + 0.006,
        );
      }
      if (k.lod < 2) {
        k.tile(
          id + ".nosing",
          "insert",
          "frame",
          a + 0.043,
          b - 0.043,
          tip - dz * 0.25,
          tip - dz * 0.125,
          y + 0.002,
        );
        if (!k.lod)
          for (const end of [-1, 1]) {
            const centre = end < 0 ? a + 0.12 : b - 0.12;
            k.tile(
              id + (end < 0 ? ".L" : ".R"),
              "splice",
              "inset",
              centre - 0.037,
              centre + 0.037,
              z + 0.018,
              tip - 0.018,
              y + 0.002,
            );
          }
      }
      if (!open)
        for (const s of [-1, 1]) {
          const q = x + s * c.stairWidth * 0.34;
          k.block(
            name + (s < 0 ? ".L" : ".R"),
            "stringer",
            "frame",
            q - 0.065,
            q + 0.065,
            Math.max(0, lo - dh * 0.92),
            y - dh * stairSkirt,
            z,
            tip,
          );
        }
    }
  }
}
