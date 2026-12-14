import type { Vec3 } from "@scenurgy/contracts";
import type { Paint, Role } from "../identity";
import { type Jig, signs } from "../stock";

type Face = "top" | "under" | "left" | "right" | "front" | "back";

/** One die-pressed shell. Coordinates are [horizontal, vertical, out] in the
 * face's own plane. The chamfer is a real bevel so glints follow the camera.
 * Only a free plate needs a back: fitted parts always start in their parent. */
function press(
  w: Jig,
  id: string,
  role: Role,
  coat: Paint,
  face: Face,
  at: Vec3,
  width: number,
  height: number,
  depth: number,
  closed = false,
) {
  const [x, y, z] = at;
  const local = (u: number, v: number, n: number): Vec3 => {
    switch (face) {
      case "top":
        return [u, n, v];
      case "under":
        return [u, -n, v];
      case "left":
        return [-n, v, u];
      case "right":
        return [n, v, u];
      case "back":
        return [u, v, n];
      case "front":
        return [u, v, -n];
    }
  };
  const point = (u: number, v: number, n: number): Vec3 => {
    const [dx, dy, dz] = local(u, v, n);
    return [x + dx, y + dy, z + dz];
  };
  // Cut no more than 55mm off the corners. Even on a shallow latch a
  // straight land remains on either side of the break in the profile.
  const half = width / 2,
    tall = height / 2,
    cut = Math.min(0.055, 0.42 * half, 0.42 * tall),
    bevel = Math.min(0.7 * cut, 0.62 * depth);
  const ring = (i: number, inset: number, n: number) => {
    const right = i === 0 || i === 1 || i === 6 || i === 7,
      upper = i < 4;
    const short = i === 1 || i === 2 || i === 5 || i === 6;
    return point(
      (right ? 1 : -1) * (half - inset - (short ? cut : 0)),
      (upper ? 1 : -1) * (tall - inset - (short ? 0 : cut)),
      n,
    );
  };
  w.partAt(id, role, point(0, 0, depth / 2));
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8,
      a = ring(i, 0, 0),
      b = ring(j, 0, 0);
    const c = ring(i, 0, depth - bevel),
      d = ring(j, 0, depth - bevel);
    const e = ring(i, bevel, depth),
      f = ring(j, bevel, depth);
    const normal: Vec3 = [a[0] + b[0] - 2 * x, a[1] + b[1] - 2 * y, a[2] + b[2] - 2 * z];
    w.patch(id, role, coat, normal, a, b, d, c);
    w.patch(id, role, coat, normal, c, d, f, e);
    w.patch(id, role, coat, local(0, 0, 1), point(0, 0, depth), e, f);
    if (closed) w.patch(id, role, coat, local(0, 0, -1), at, a, b);
  }
}

/** Models contact still comes from the five liner plates. Tooling stays
 * on the exterior except for a shallow inner skin that travels with the
 * lid and clears all four walls. No stamping extends above the stack seat. */
export function stampHardware(
  w: Jig,
  name: string,
  at: Vec3,
  low: number,
  lid: number,
  tier: number,
) {
  const [x, y, z] = at;
  const { caseWidth: width, caseDepth: depth, clasps, inset } = w.c;
  const high = tier >= 2,
    ultra = tier >= 3;
  const top = y + low + lid;
  const leaf = name + ".lid";
  // Compress this stack proportionally for shallow instrument cases.
  // A dark elastomer skirt, a folded shoulder and the inset top skin.
  press(
    w,
    leaf,
    "plate",
    "wall",
    "top",
    [x, y + low, z],
    width + 0.05,
    depth + 0.05,
    lid * 0.76,
    true,
  );
  press(
    w,
    leaf + ".seal",
    "seal",
    "shadow",
    "top",
    [x, y + low + 0.003, z],
    width + 0.056,
    depth + 0.056,
    lid * 0.14,
  );
  press(
    w,
    leaf + ".recess",
    "panel",
    "shadow",
    "top",
    [x, top - 0.25 * lid, z],
    width * 0.83,
    depth * 0.78,
    0.055 * lid,
  );
  press(
    w,
    leaf + ".skin",
    "panel",
    "steel",
    "top",
    [x, top - 0.2 * lid, z],
    width * 0.79,
    depth * 0.74,
    0.1 * lid,
  );
  // The feet of other crates sit over the two transverse landing beads.
  for (const s of signs) {
    const end = s < 0 ? "front" : "back";
    press(
      w,
      leaf + "." + end + "Rail",
      "brace",
      "steel",
      "top",
      [x, top - 0.25 * lid, z + s * 0.45 * depth],
      width * 0.86,
      depth * 0.078,
      0.25 * lid,
    );
  }
  if (high) {
    press(
      w,
      leaf + ".lining",
      "insert",
      "frame",
      "under",
      [x, y + low + 0.001, z],
      width * 0.81,
      depth * 0.8,
      0.016,
    );
    for (const s of signs) {
      const side = s < 0 ? "left" : "right";
      press(
        w,
        leaf + "." + side + "Rib",
        "brace",
        "wall",
        "top",
        [x + s * width * 0.276, top - 0.104 * lid, z],
        width * 0.09,
        depth * 0.61,
        lid * 0.08,
      );
      if (ultra)
        for (const t of signs)
          press(
            w,
            leaf + "." + side + (t < 0 ? "Fore" : "Aft"),
            "boss",
            "guide",
            "top",
            [x + s * width * 0.276, top - 0.028 * lid, z + t * 0.21 * depth],
            0.036,
            0.036,
            0.027 * lid,
          );
    }
  }
  // Matching four corner bumpers and lower channels articulate the outline
  // below the seal, but never enter the sweep of the open lid.
  for (const s of signs) {
    const end = s < 0 ? "front" : "back",
      side = s < 0 ? "left" : "right";
    const id = name + "." + end,
      plane = z + (s * depth) / 2;
    const rail = name + "." + side,
      u = x + (s * width) / 2;
    const py = y + low * 0.445,
      span = width * inset;
    press(w, id, "insert", "steel", end, [x, py, plane], span, low * 0.49, 0.026);
    press(
      w,
      id + ".well",
      "panel",
      "shadow",
      end,
      [x, py, plane + s * 0.025],
      span * 0.88,
      low * 0.388,
      0.012,
    );
    // Raised U pull with finger clearance underneath, instead of a solid bar.
    const gripY = py + low * 0.035,
      grip = span * 0.58;
    for (const t of signs) {
      const leg = id + (t < 0 ? ".leftFoot" : ".rightFoot");
      const cx = x + t * grip * 0.415;
      press(
        w,
        leg,
        "brace",
        "wall",
        end,
        [cx, gripY, plane + s * 0.036],
        grip * 0.16,
        low * 0.18,
        0.071,
      );
      if (high)
        w.box(
          leg + ".collar",
          "bezel",
          "guide",
          [cx, gripY, plane + s * 0.099],
          [grip * 0.1, 0.068, 0.043],
        );
    }
    press(
      w,
      id + ".handle",
      "handle",
      "steel",
      end,
      [x, gripY, plane + s * 0.082],
      grip,
      Math.min(0.072, 0.115 * low),
      0.048,
      true,
    );
    if (ultra) {
      for (let i = -3; i <= 3; i++)
        w.box(
          id + ".handle.grip" + String(i + 3),
          "trim",
          "frame",
          [x + grip * i * 0.073, gripY, plane + s * 0.131],
          [0.012, Math.min(0.048, 0.075 * low), 0.009],
        );
    }
    // Full span admits six catches on the smallest case. All moving
    // stampings are children of the leaf, never of a stationary catch.
    for (let i = 0; i < clasps; i++) {
      const cx = x + 0.84 * width * ((i + 0.5) / clasps - 0.5),
        latch = id + ".latch" + String(i);
      const cy = y + 0.853 * low;
      press(w, latch, "latch", "guide", end, [cx, cy, plane], 0.118, 0.225 * low, 0.046);
      press(
        w,
        latch + ".pin",
        "boss",
        "steel",
        end,
        [cx, cy, plane + s * 0.045],
        0.075,
        0.131 * low,
        0.022,
      );
      if (high) {
        w.box(
          latch + ".tongue",
          "latch",
          "shadow",
          [cx, cy + 0.029 * low, plane + s * 0.069],
          [0.046, 0.03 * low, 0.009],
        );
        if (ultra)
          for (const t of signs)
            press(
              w,
              latch + (t < 0 ? ".lower" : ".upper"),
              "boss",
              "frame",
              end,
              [cx, cy + t * low * 0.085, plane + s * 0.044],
              0.018,
              0.018,
              0.008,
            );
      }
    }
    // Flanks are service panels, with proud strengthening flutes and an
    // inset replaceable placard on the close inspection version.
    press(w, rail, "panel", "wall", side, [u, py + 0.03 * low, z], depth * 0.775, low * 0.69, 0.03);
    for (const t of signs) {
      const corner = rail + (t < 0 ? ".front" : ".back");
      press(
        w,
        corner,
        "brace",
        "steel",
        side,
        [u, y + 0.48 * low, z + t * 0.445 * depth],
        depth * 0.086,
        0.91 * low,
        0.049,
      );
      if (high) {
        w.box(
          corner + ".boot",
          "pad",
          "shadow",
          [u + s * 0.029, y + 0.11 * low, z + t * 0.445 * depth],
          [0.065, low * 0.13, depth * 0.1],
        );
        for (const v of signs)
          press(
            w,
            corner + (v < 0 ? ".lower" : ".upper"),
            "boss",
            "frame",
            side,
            [u + s * 0.048, y + low * (0.55 + v * 0.29), z + t * 0.445 * depth],
            0.036,
            0.036,
            0.008,
          );
      }
    }
    for (let i = -1; i <= 1; i++) {
      const flute = rail + ".flute" + String(i + 1),
        vz = z + depth * 0.204 * i;
      press(
        w,
        flute,
        "brace",
        "steel",
        side,
        [u + s * 0.029, py, vz],
        depth * 0.105,
        low * 0.47,
        0.035,
      );
      if (high)
        press(
          w,
          flute + ".channel",
          "insert",
          "frame",
          side,
          [u + s * 0.063, py, vz],
          depth * 0.053,
          low * 0.39,
          0.009,
        );
    }
    if (ultra) {
      w.box(
        rail + ".label",
        "insert",
        "shadow",
        [u + s * 0.033, y + low * 0.747, z],
        [0.008, low * 0.075, depth * 0.42],
      );
      for (let i = 0; i < 6; i++)
        w.box(
          rail + ".label.mark" + String(i),
          "stripe",
          i === 0 ? "guide" : "chalk",
          [u + s * 0.038, y + low * 0.747, z + depth * (i * 0.048 - 0.123)],
          [0.004, low * 0.034, depth * (i % 2 ? 0.017 : 0.036)],
        );
    }
    press(
      w,
      id + ".runner",
      "edge",
      "steel",
      end,
      [x, y + low * 0.093, plane],
      width * 0.95,
      0.09 * low,
      0.028,
    );
    if (high)
      for (const t of signs) {
        const corner = id + (t < 0 ? ".left" : ".right");
        press(
          w,
          corner,
          "brace",
          "wall",
          end,
          [x + t * width * 0.473, y + low * 0.467, plane],
          width * 0.05,
          low * 0.65,
          0.034,
        );
      }
  }
}
