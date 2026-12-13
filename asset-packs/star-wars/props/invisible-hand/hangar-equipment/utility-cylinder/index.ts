import { applyPose } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { block, mapProfile, turned, type Profile, type Station } from "../../../shared/profiles";
import { model } from "../model";
import { swivel } from "../stock";

/** The references show loose groups, not a rectangular cargo crate.
 * Seat every cylinder independently and keep the gaps physically empty. */
export const cylinders = model(
  "utility-cylinder",
  "Domed utility cylinders",
  "One drum or a small group with separate coloured caps, brass hoops and service plates.",
  {
    count: [3, 1, 6, 1, "Cylinders"],
    columns: [2, 1, 6, 1, "Columns"],
    pitch: [0.94, 0.5, 2, 0.01, "Column spacing (m)"],
    rowPitch: [0.89, 0.5, 2, 0.01, "Row spacing (m)"],
    stagger: [0.07, -0.25, 0.25, 0.01, "Alternating shift (m)"],
    radius: [0.37, 0.19, 0.61, 0.01, "Barrel radius (m)"],
    height: [0.89, 0.54, 1.62, 0.01, "Body height (m)"],
    capRise: [0.35, 0.12, 0.68, 0.01, "Dome rise (m)"],
    neck: [0.07, 0.04, 0.14, 0.01, "Hoop height (m)"],
    capCycle: [3, 1, 3, 1, "Cap palette length"],
    phase: [0, 0, 2, 1, "First cap index"],
    label: [true, "Identification plate"],
    register: [42, 0, 255, 1, "First label code"],
    labelHeight: [0.32, 0.2, 0.69, 0.01, "Plate centre / body"],
    turn: [0, -180, 180, 1, "First face azimuth (°)"],
    twist: [-21, -180, 180, 1, "Azimuth step (°)"],
    braces: [true, "Diagonal side braces"],
    latches: [4, 0, 8, 1, "Fasteners per hoop"],
  },
  {
    body: 0x899499,
    dark: 0x2b3942,
    edge: 0xc3ccba,
    brass: 0xb5a375,
    liner: 0x242428,
    accent: 0x495d64,
    amber: 0xe2c160,
    scarlet: 0xb65a4d,
    steel: 0x8498a6,
    signal: 0xf39430,
  },
  [
    ["Apron cluster", "Three inclined labels and individually picked colour caps.", {}],
    [
      "Single reservoir",
      "Short wide grey dome, unmarked and unbraced.",
      {
        count: 1,
        phase: 2,
        label: false,
        braces: false,
        radius: 0.48,
        height: 0.68,
        capRise: 0.27,
        neck: 0.1,
      },
    ],
    [
      "Six-pack",
      "Narrow staggered formation with serial labels.",
      {
        count: 6,
        columns: 3,
        pitch: 0.68,
        rowPitch: 0.79,
        stagger: 0.12,
        radius: 0.26,
        height: 1.16,
        turn: 17,
        twist: -17,
        register: 137,
        capCycle: 2,
        amber: 0xa4d6de,
        scarlet: 0xc67e43,
      },
    ],
  ],
  (d, p) => {
    const r = p.radius,
      h = p.height,
      n = p.neck;
    const columns = Math.min(p.columns, p.count),
      rows = Math.ceil(p.count / columns);
    // The brace projects out beyond a bare hoop. Check disjoint containing
    // circles, so a later yaw edit cannot make neighbouring service plates clip.
    const minimum = 2 * r * 1.16;
    if ((columns > 1 && p.pitch < minimum) || (rows > 1 && p.rowPitch < minimum))
      throw RangeError("Increase cylinder pitch or reduce barrel radius");
    if (n * 2 > h * 0.49) throw RangeError("Insufficient sleeve between hoops");
    for (let i = 0; i < p.count; i++) {
      const row = Math.floor(i / columns),
        col = i % columns,
        span = Math.min(columns, p.count - row * columns);
      // Centre short rows rather than reserving a phantom fourth canister.
      const x =
        (col - (span - 1) / 2) * p.pitch +
        (rows === 1 ? 0 : (row % 2 === 0 ? -0.5 : 0.5) * p.stagger);
      const z = (row - (rows - 1) / 2) * p.rowPitch;
      const id = "drum" + String(i);
      const at = {
        position: [x, 0, z] as Vec3,
        rotation: swivel(((p.turn + i * p.twist) * Math.PI) / 180),
      };
      const local = (profile: Profile) => mapProfile(profile, (v) => applyPose(v, at));
      const stock = (a: number, b: number, frac: number) =>
        local(
          turned(
            [
              [a, r * frac, r * frac],
              [b, r * frac, r * frac],
            ],
            24,
          ),
        );
      d.group(id, "canister", at.position);
      d.add(id + ".foot", "shoe", "brass", stock(0, n, 1), { foot: [x, z, 54] });
      d.add(id + ".body", "housing", "body", stock(n, h - n, 0.965));
      // A square proxy with an integral upper dome is deliberately per drum.
      // Leave the space between different drums clear even at far detail.
      d.box(id + ".body", [x, h / 2, z], [2 * r, h, 2 * r]);
      d.add(id + ".rim", "collar", "brass", stock(h - n, h, 1));
      d.add(id + ".gasket", "seal", "liner", stock(h - n * 1.25, h - n, 0.984), { last: 1 });
      const stations: Station[] = [];
      for (let j = 0; j <= 6; j++) {
        // A tiny finite crown removes the degenerate fan that a zero-radius
        // final ring would give. Terminal cap is exactly at h + capRise.
        const angle = (j * Math.PI) / 12,
          semi = r * (0.047 + 0.9 * Math.cos(angle));
        stations.push([h + p.capRise * Math.sin(angle), semi, semi]);
      }
      const finish =
        (["amber", "scarlet", "steel"] as const)[(p.phase + (i % p.capCycle)) % 3] ?? "amber";
      d.add(id + ".dome", "dome", finish, local(turned(stations, 32)));
      d.box(id + ".dome", [x, h + p.capRise * 0.5, z], [1.73 * r, p.capRise, 1.73 * r]);
      if (p.label) {
        // Constrain the badge between the hoops even on a squat drum.
        const y = n + 0.2 * (h - 2 * n) + p.labelHeight * 0.6 * (h - 2 * n),
          size = Math.min(0.73 * r, 0.39 * (h - 2 * n));
        const plate = (dx: number, dy: number, dz: number, w: number, t: number, depth: number) =>
          local(block(dx, y + dy, r * 0.948 + dz, w, t, depth));
        d.add(id + ".bezel", "plate", "accent", plate(0, 0, 0, size * 1.07, size, 0.118 * r));
        d.add(
          id + ".label",
          "badge",
          "dark",
          plate(0, 0, 0.064 * r, size * 0.85, size * 0.79, 0.032 * r),
          { last: 1 },
        );
        // Eight binary pips encode the local service number, not unlicensed
        // borrowed glyph art. Each active mark survives palette edits.
        const code = (p.register + i) % 256;
        for (let b = 0; b < 8; b++) {
          const enabled = (code & (1 << b)) !== 0;
          d.add(
            id + ".pip" + String(b),
            "indicator",
            enabled ? "signal" : "edge",
            plate(
              ((b % 4) - 1.5) * size * 0.167,
              (Math.floor(b / 4) - 0.5) * size * 0.313,
              0.084 * r,
              size * 0.088,
              size * (enabled ? 0.219 : 0.104),
              0.012 * r,
            ),
            { last: 0 },
          );
        }
      }
      for (const side of [-1, 1]) {
        if (p.braces) {
          // Thin raised strips follow a short helix on the front half of
          // the cylinder. The bent strip follows the barrel, not a chord.
          const path = Array.from({ length: 9 }, (_, k) => {
            const t = k / 8,
              angle = side * (0.405 + 0.525 * t);
            const y = n + t * (h - 2 * n);
            return [
              [-0.057, 0.939],
              [0.057, 0.939],
              [0.057, 0.988],
              [-0.057, 0.988],
            ].map(
              ([a = 0, q = 0]): Vec3 =>
                applyPose([q * r * Math.sin(angle + a), y, q * r * Math.cos(angle + a)], at),
            );
          });
          d.add(
            id + ".brace" + String(side),
            "stripe",
            "accent",
            { rows: path, bend: true },
            { last: 1 },
          );
        }
        const lo = side === 1 ? h - n / 2 : n / 2;
        for (let j = 0; j < p.latches; j++) {
          const angle = ((j + 0.5) * 2 * Math.PI) / p.latches;
          d.add(
            id + ".latch" + String(side) + "x" + String(j),
            "fastener",
            "edge",
            local(
              mapProfile(block(0, lo, r, 0.113 * r, 0.65 * n, 0.046 * r), (v) =>
                applyPose(v, { position: [0, 0, 0], rotation: swivel(angle) }),
              ),
            ),
            { last: 0 },
          );
        }
      }
    }
  },
);
