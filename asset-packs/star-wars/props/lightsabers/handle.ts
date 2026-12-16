import { mapProfile, block, arc } from "../shared/profiles";
import { type Half, type Finish, clock, radians, spin } from "./stock";

/** @param k - One visual half. A and B use matching hub diameters but
 * complementary emblem colours. The centre seam lives exactly at h=0.
 * No hidden second hilt, opposite blade or pommel under the split face. */
function junction(k: Half) {
  const { p } = k;
  const medal = p.coupling === "copper" ? "accent" : p.coupling === "ceramic" ? "trim" : "dark";
  const inset = k.id === "a" ? "dark" : medal;
  k.body(
    "joint.collar",
    "coupling",
    "body",
    [
      [0.01, 0.91],
      [0.018, 1.035],
      [0.055, 1.035],
      [0.067, 0.97],
      [0.108, 0.97],
    ],
    2,
    true,
  );
  k.ring("joint.shadow", "dark", 0.064, 0.01, 1.005, 2);
  k.ring("joint.lip", "trim", 0.023, 0.012, 1.06, 2);
  k.body("joint.enamel", "medal", inset, [
    [0.005, 0.81],
    [0.016, 0.93],
  ]);
  k.body("joint.sun", "medal", k.id === "a" ? medal : "dark", [
    [0.002, 0.43],
    [0.006, 0.5],
  ]);
  k.body("joint.boss", "medal", "trim", [
    [0, 0.22],
    [0.003, 0.28],
  ]);
  for (let i = 0; i < p.keys; i++) {
    const t = clock(i, p.keys) + (k.id === "b" ? Math.PI / p.keys : 0);
    k.pad("joint.lug" + String(i), "cog", medal, t, 0.032, 0.24, 0.062, 0.81, 1.077, 1);
    k.pad("joint.dash" + String(i), "stud", "trim", t, 0.005, 0.083, 0.007, 0.54, 0.72, 0);
  }
}

/** @param k - Single-hilt terminal treatment, independent of upper silhouette. */
function pommel(k: Half) {
  const { p } = k,
    r = p.cap / 100;
  switch (p.end) {
    case "sphere":
      k.body(
        "cap",
        "cap",
        "dark",
        [
          [0, 0.17 * r],
          [0.006, 0.46 * r],
          [0.021, 0.72 * r],
          [0.04, 0.93 * r],
          [0.064, r],
          [0.085, 0.88 * r],
          [0.107, 0.72 * r],
          [0.153, 0.67 * r],
        ],
        2,
        true,
      );
      k.ring("cap.band", "trim", 0.071, 0.023, r * 1.06, 2);
      break;
    case "claws":
    case "cone":
      k.body(
        "cap",
        "cap",
        "trim",
        [
          [0, 0.63 * r],
          [0.014, 0.78 * r],
          [0.144, 1.035 * r],
          [0.177, 1.035 * r],
        ],
        2,
        true,
      );
      if (p.end === "claws")
        for (let i = 0; i < 3; i++) {
          const a = clock(i, 3);
          k.add(
            "cap.fin" + String(i),
            "cog",
            "accent",
            spin(
              mapProfile(block(0, 0.101, 0, 0.34, 0.158, 0.35, 0.3), ([x, y, z]) => [
                x * r,
                y,
                (z + 0.98 + (0.18 - y) * 3.1) * r,
              ]),
              a,
            ),
          );
          k.pad("cap.link" + String(i), "cog", "accent", a, 0.163, 0.34, 0.031, 0.71 * r, 1.24 * r);
        }
      else
        for (let i = 0; i < 8; i++)
          k.add(
            "cap.flute" + String(i),
            "seam",
            "dark",
            spin(
              mapProfile(block(0, 0.076, 0, 0.247, 0.094, 0.072, 0.125), ([x, y, z]) => [
                x * r,
                y,
                (z + 0.753 + 1.969 * y) * r,
              ]),
              clock(i, 8),
            ),
            1,
          );
      break;
    case "taper":
      k.body(
        "cap",
        "cap",
        "body",
        [
          [0, 0.65 * r],
          [0.012, 0.84 * r],
          [0.033, 0.87 * r],
          [0.048, 0.78 * r],
          [0.115, 1.05 * r],
        ],
        2,
        true,
      );
      k.ring("cap.medal", "accent", 0.022, 0.016, 0.92 * r, 2);
      k.ring("cap.cord", "grip", 0.068, 0.031, 0.972 * r, 2);
      break;
    case "teeth":
      k.body(
        "cap",
        "cap",
        "trim",
        [
          [0, 0.64 * r],
          [0.018, 0.91 * r],
          [0.062, 0.91 * r],
          [0.084, 0.83 * r],
          [0.112, 0.84 * r],
        ],
        2,
        true,
      );
      k.ring("cap.seat", "dark", 0.049, 0.032, 0.94 * r, 2);
      k.body(
        "cap.boot",
        "grip",
        "grip",
        [
          [0.086, 1.012],
          [0.242, 1.012],
        ],
        2,
        true,
      );
      break;
    default:
      k.body(
        "cap",
        "cap",
        "trim",
        [
          [0, 0.8 * r],
          [0.008, r],
          [0.026, r],
          [0.036, 0.94 * r],
          [0.102, 0.94 * r],
        ],
        2,
        true,
      );
      if (p.end === "knurl")
        for (let i = 0; i < 24; i++)
          k.pad(
            "cap.tooth" + String(i),
            "stud",
            "body",
            clock(i, 24),
            0.017,
            0.124 * r,
            0.016,
            0.969 * r,
            1.024 * r,
            0,
          );
      else k.ring("cap.lip", "dark", 0.04, 0.018, r, 2);
  }
  if (p.studs || p.end === "teeth") {
    const y = p.end === "sphere" ? 0.07 : 0.049;
    for (let i = 0; i < 8; i++)
      k.pad(
        "cap.lug" + String(i),
        "cog",
        "trim",
        clock(i, 8),
        y,
        0.32 * r,
        0.036,
        0.66 * r,
        1.14 * r,
        1,
      );
  }
}

/** @param k - One normalized hilt. Grip pitch is a fraction of the editable
 * interval, so changing a count or length never pushes a rib off the barrel. */
function grip(k: Half) {
  const { p } = k,
    a = p.gripAt * 0.01,
    b = Math.min(0.8, a + p.gripSpan * 0.01),
    span = b - a;
  const high = 1 + p.relief * 0.01,
    theta = radians(p.rotation),
    n = p.ribs;
  const band: Finish = p.goldBands ? "accent" : "trim";
  if (p.sleeve === "rails" || p.sleeve === "inlaid") {
    for (let i = 0; i < n; i++) {
      const t = theta + clock(i, n),
        w = Math.min(0.46, 4.6 / n);
      k.pad("grip.rail" + String(i), "rail", "grip", t, (a + b) / 2, w, span, 0.87, high);
      if (p.sleeve === "inlaid")
        k.pad(
          "grip.strip" + String(i),
          "polish",
          band,
          t + Math.PI / n,
          (a + b) / 2,
          w * 0.24,
          span,
          0.9,
          high - 0.025,
          1,
        );
    }
    if (p.sleeve === "inlaid") {
      k.ring("grip.upper", band, b, 0.014, high, 2);
      k.ring("grip.lower", band, a, 0.014, high, 2);
      for (let i = 0; i < 4; i++)
        k.ring("grip.accent" + String(i), band, b + 0.024 + i * 0.019, 0.01, 1.123, 1);
    }
    return;
  }
  if (p.sleeve === "scroll") {
    // Two sweeping ornamental lips expose the pearl barrel between them.
    for (const side of [1, -1]) {
      const spiral = arc(
        "plan",
        [0, 0],
        [high, high],
        [0, Math.PI * 0.971],
        0.805,
        -0.01,
        0.01,
        32,
      );
      k.add(
        side > 0 ? "scroll.heel" : "scroll.toe",
        "grip",
        "grip",
        mapProfile(spiral, ([x, s, z]) => {
          const t = (x / high + 1) * 0.5;
          const h = side > 0 ? 0.12 + t * 0.45 : 0.79 - t * 0.38;
          return [x, s > 0 ? h : side > 0 ? 0.069 : 0.826, side * z];
        }),
      );
    }
    k.ring("scroll.crown", "accent", 0.798, 0.019, 1.12, 2);
    k.button("scroll.pin", "dark", -1, 0.098, 1.205, 0.26);
    return;
  }
  if (p.sleeve === "windows") {
    // Opposed dark inserts leave two continuous rails. Short silver louvres
    // trace the actual radius, rather than hovering straight bars over it.
    for (let i = 0; i < 2; i++) {
      const t = theta + i * Math.PI;
      k.add(
        "grip.inset" + String(i),
        "grip",
        "grip",
        spin(arc("plan", [0, 0], [high, high], [0.25, Math.PI - 0.25], 0.825, a, b, 24), t),
      );
      for (let j = 1; j <= n; j++) {
        const h = a + (j * span) / (n + 1),
          w = (span * 0.216) / (n + 1);
        k.add(
          "grip.bridge" + String(i) + "." + String(j),
          "rib",
          "trim",
          spin(
            arc(
              "plan",
              [0, 0],
              [high + 0.022, high + 0.022],
              [0.205, 1.81],
              0.805,
              h - w,
              h + w,
              12,
            ),
            t,
          ),
          1,
        );
      }
    }
  } else if (p.sleeve === "smooth") {
    k.body("grip.wrap", "grip", "grip", [
      [a, 1.005],
      [a + 0.012, high],
      [b - 0.012, high],
      [b, 1.005],
    ]);
    k.ring("grip.seam", "dark", b, 0.007, 1.03, 1);
  } else {
    const pitch = span / n;
    k.body("grip.base", "grip", "dark", [
      [a, 1.014],
      [b, 1.014],
    ]);
    for (let i = 0; i < n; i++) {
      const h = a + (i + 0.5) * pitch;
      k.ring("grip.beat" + String(i), "grip", h, 0.68 * pitch, high, i % 2 === 0 ? 2 : 1);
      if (p.sleeve === "bubbles")
        k.button(
          "grip.dot" + String(i),
          "accent",
          theta,
          h,
          high + 0.026,
          Math.min(0.105, (pitch * 0.275 * k.length) / k.radius),
          0,
        );
    }
  }
}

/** @param k - Independently clocked switches. Locate the clamp radially
 * outside a grip when a custom layout deliberately overlaps the two. */
function panel(k: Half) {
  const { p } = k;
  if (p.panel === "bare") return;
  const a = radians(p.clock),
    h = p.switchAt * 0.01;
  const relief = (y: number) =>
    y >= p.gripAt * 0.01 - 0.05 && y <= (p.gripAt + p.gripSpan) * 0.01 + 0.05
      ? 1 + p.relief * 0.01
      : 1;
  const r = relief(h);
  if (p.panel === "buttons") {
    for (let i = 0; i < p.buttons; i++) {
      const low = Math.min(h, 0.74 - 0.143 * (p.buttons - 1));
      const y = low + (i / Math.max(1, p.buttons - 1)) * (0.74 - low);
      const t = a + (i % 2 ? -0.061 : 0.061);
      k.button("switch.jewel" + String(i), "jewel", t, y, relief(y) + 0.054, 0.275, 2);
      k.button(
        "switch.stud" + String(i),
        "body",
        t,
        y - 0.074,
        relief(y - 0.074) + 0.041,
        0.194,
        1,
      );
      k.pad(
        "switch.link" + String(i),
        "switch",
        "accent",
        t,
        y - 0.039,
        0.046,
        0.065,
        0.92,
        1.025,
        0,
      );
    }
  } else if (p.panel === "disc") {
    k.button("switch.key", "jewel", a, h, r + 0.114, 0.333, 2);
    k.button("switch.small", "body", a, h + 0.049, r + 0.031, 0.115, 0);
  } else if (p.panel === "flush") {
    for (let i = 0; i < 4; i++)
      k.pad(
        "switch.inset" + String(i),
        "key",
        "jewel",
        a + clock(i, 4),
        h,
        0.25,
        0.047,
        0.93,
        r + 0.036,
      );
  } else {
    const clamp = p.panel === "clamp",
      top = r + (clamp ? 0.445 : 0.405);
    k.body("switch.band", "switch", clamp ? "dark" : "trim", [
      [h - 0.063, r + 0.03],
      [h - 0.056, r + 0.128],
      [h + 0.056, r + 0.128],
      [h + 0.063, r + 0.03],
    ]);
    k.pad("switch.plate", "switch", clamp ? "grip" : "body", a, h, 0.72, 0.135, 0.98, top);
    k.pad("switch.tray", "switch", "dark", a, h, 0.584, 0.114, top - 0.06, top + 0.033, 1);
    for (let i = 0; i < p.engraving; i++) {
      const span = 0.1 / Math.max(1, p.engraving);
      k.pad(
        "switch.mark" + String(i),
        "key",
        i % 2 ? "trim" : "accent",
        a,
        h - 0.05 + (i + 0.5) * span,
        0.43,
        span * 0.7,
        top + 0.01,
        top + 0.075,
        1,
      );
    }
  }
  if (p.secondary) k.button("switch.aux", "accent", a - 1.5, 0.716, relief(0.716) + 0.09, 0.18, 1);
}

/** @param k - Shared handle stock for every assembly and colour. */
export function handle(k: Half) {
  const split = k.p.assembly !== "single";
  if (split) junction(k);
  else pommel(k);
  const start = split
    ? 0.077
    : k.p.end === "sphere"
      ? 0.132
      : k.p.end === "cone" || k.p.end === "claws"
        ? 0.158
        : 0.081;
  k.body(
    "barrel",
    "shell",
    "body",
    [
      [start, 0.94],
      [start + 0.007, 1],
      [0.807, 1],
      [0.816, 0.98],
    ],
    2,
    true,
  );
  k.ring("barrel.shadow", "dark", 0.796, 0.007, 1.009, 1);
  grip(k);
  panel(k);
}
