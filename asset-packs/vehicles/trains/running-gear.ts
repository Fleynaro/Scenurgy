import { curveSamples } from "../fabrication/curves";
import type { Car, V, Pen, Paint } from "./mesh";
import type { Member } from "./formation";
import { digits } from "./digits";
import { freightKinds } from "./parameters";
export const runningTypes = [
  "Underframe",
  "Solebar",
  "CrossMember",
  "BatteryCase",
  "AirReceiver",
  "Corrosion",
  "NumberBoard",
  "Bogie",
  "Wheelset",
  "RailWheel",
  "WheelFlange",
  "Brake",
  "AxleBox",
  "SideFrame",
  "Spring",
  "Damper",
  "WheelSkirt",
  "GuideShoe",
  "LiftPad",
  "GuideRoller",
];
const sides = [-1, 1] as const;
/** @param t - Main body. @param d - Fitted car. @param nose - Length of the
 * cantilevered cab which closes its own floor. End beams meet the adjacent
 * car at ±length/2 even on an asymmetric aerodynamic driving end. */
export function chassis(t: Car, d: Member, nose: number) {
  const { length, width, deck, p } = d,
    span = length - nose,
    z = -nose / 2;
  const at: V = [0, deck - 0.06, z],
    size: V = [width - 0.11, 0.12, span];
  t.box("base", "Underframe", "frame", at, size);
  t.proxy("base", at, size);
  for (const s of sides) {
    const id = "base.sill" + String(s),
      y = deck - p.sillDepth / 2;
    const x = s * (width / 2 - 0.065);
    t.box(id, "Solebar", "frame", [x, y, z], [0.12, p.sillDepth, span]);
    if (p.numbering && (freightKinds as readonly string[]).includes(p.kind))
      digits(t, id + ".mark", [x + s * 0.063, y, z], s, p.serial, 4, 0.115, "white");
    if (p.rust) {
      // Scatter deterministic chipped paint along the flange. The lateral
      // offset of 2 mm keeps the inlays clear of the underlying web.
      const spots = Math.ceil(p.rust * 0.16);
      t.add(
        id + ".wear",
        "Corrosion",
        [x, y, z],
        ["rust"],
        (m) => {
          for (let i = 0; i < spots; i++) {
            const f = (((t.seed % 331) + i * 137) % 331) / 331;
            m.box(
              "rust",
              [x + s * 0.062, y - p.sillDepth * 0.37, z + (f - 0.5) * (span - 0.6)],
              [0.003, 0.018 + 0.025 * f, 0.08 + 0.27 * f],
            );
          }
        },
        0,
      );
    }
    if (p.skirts !== "none" && !["maglev", "monorail"].includes(p.kind)) {
      const drop = (deck - p.sillDepth) * (p.skirts === "full" ? 0.78 : 0.33);
      t.box(
        id + ".skirt",
        "WheelSkirt",
        p.skirtColour,
        [x, deck - p.sillDepth - drop / 2, z],
        [0.09, drop, span - 0.12],
      );
    }
  }
  for (let i = 0; i < p.crossBeams; i++)
    t.box(
      "base.rib" + String(i),
      "CrossMember",
      "gear",
      [0, deck - 0.15, z + span * ((i + 0.5) / p.crossBeams - 0.5)],
      [width - 0.2, 0.085, 0.09],
      1,
    );
  if (p.kind === "monorail" || p.kind === "maglev") {
    const mono = p.kind === "monorail",
      n = mono ? 2 : p.liftPods;
    for (const s of sides)
      for (let i = 0; i < n; i++) {
        const id = "base.pad" + String(s) + "-" + String(i);
        const x = s * (mono ? p.guideWidth / 2 + 0.23 : width * 0.37),
          u = z + span * 0.87 * ((i + 0.5) / n - 0.5);
        const centre: V = [x, (deck - 0.15) / 2, u],
          extent: V = [0.46, deck - 0.15, span * (mono ? 0.34 : 0.78 / n)];
        t.box(id, mono ? "GuideShoe" : "LiftPad", "gunmetal", centre, extent);
        t.proxy(id, centre, extent);
        t.port(id, "guideContact", [x, 0, u]);
        if (mono)
          t.add(
            id + ".roller",
            "GuideRoller",
            [x, 0.24, u],
            ["rubber"],
            (m) => {
              m.rod("rubber", [x, 0.1, u], [x, 0.38, u], 0.25, m.level ? 8 : 16);
            },
            1,
          );
        else
          t.box(
            id + ".coil",
            "LiftPad",
            "blue",
            [x + s * 0.231, 0.14, u],
            [0.016, 0.055, extent[2] * 0.86],
            1,
          );
      }
    return;
  }
  // Boxes hang inside the clear gap between successive bogies. Keep the
  // driving end free where the load bearing floor stops behind the nose.
  const start = -d.pivot + d.wheelbase / 2 + d.diameter / 2 + 0.13;
  const clear = Math.min(
    (2 * d.pivot) / (d.bogies - 1) - d.wheelbase - d.diameter - 0.26,
    span - length / 2 - start,
  );
  if (clear < 0.4) return;
  for (let i = 0; i < p.equipmentBoxes; i++) {
    const pitch = clear / p.equipmentBoxes,
      ct: V = [-0.34, deck - 0.43, start + pitch * (i + 0.5)];
    const dims: V = [width * 0.47, 0.48, pitch * 0.88],
      id = "base.case" + String(i);
    t.box(id, "BatteryCase", "gear", ct, dims, 1);
    t.proxy(id, ct, dims);
    t.box(
      id + ".lip",
      "Solebar",
      "steel",
      [ct[0], deck - 0.64, ct[2]],
      [dims[0] + 0.03, 0.025, dims[2]],
      0,
    );
  }
  if (p.brakeReservoir)
    t.add(
      "base.air",
      "AirReceiver",
      [width * 0.28, deck - 0.46, start + clear / 2],
      ["gunmetal"],
      (m) => {
        m.rod(
          "gunmetal",
          [width * 0.28, deck - 0.46, start],
          [width * 0.28, deck - 0.46, start + clear],
          0.21,
          m.level ? 8 : 16,
        );
      },
      1,
    );
}
/** @param m - Requested representation. @param finish - Surface slot.
 * @param x - Axial centre. @param y - Vertical centre. @param z - Station.
 * @param width - Thickness. @param r - Outside radius. Multiples of four
 * guarantee a sampled bottom tangent at rail level in every representation. */
function disc(m: Pen, finish: Paint, x: number, y: number, z: number, width: number, r: number) {
  m.rod(
    finish,
    [x - width / 2, y, z],
    [x + width / 2, y, z],
    r,
    curveSamples(m, [16, 20, 28, 36], [8, 12, 16, 20], 8),
    true,
    (m.geometryQuality === "high" || m.geometryQuality === "ultra") && m.level !== 2,
  );
}
/** @param t - Swivelling frame at its own rail datum. @param d - Fitted
 * wheel profile. The paired tyre centres lie at ±gauge/2. Inner flanges
 * extend 24 mm below the running surface, outside the contact patches. */
export function runningGear(t: Car, d: Member) {
  const { p, diameter, pitch, wheelbase, deck } = d,
    r = diameter / 2;
  const length = wheelbase + diameter,
    girderY = (deck - 0.12 + r) / 2;
  t.box("bolster", "CrossMember", "gear", [0, girderY, 0], [p.gauge + 0.36, 0.15, 0.32]);
  // Centre plate and the cast yoke meet the underside of the floor. They
  // travel with the truck. A pivot at rail level is a mathematical datum.
  t.add("bolster.pivot", "CrossMember", [0, girderY, 0], ["gunmetal", "gear"], (m) => {
    m.rod("gunmetal", [0, girderY, 0], [0, deck - 0.055, 0], 0.27, m.level === 0 ? 16 : 8);
    m.box("gear", [0, girderY - 0.05, 0], [p.gauge * 0.88, 0.2, Math.min(1.16, length)]);
  });
  for (let i = 0; i < p.axles; i++) {
    const z = i * pitch - wheelbase / 2,
      id = "axle" + String(i);
    t.add(
      id,
      "Wheelset",
      [0, r, z],
      ["gunmetal"],
      (m) => {
        disc(m, "gunmetal", 0, r, z, p.gauge + 0.34, 0.079);
      },
      1,
    );
    for (const s of sides) {
      const x = (s * p.gauge) / 2,
        wheel = id + (s < 0 ? ".left" : ".right");
      t.add(wheel, "RailWheel", [x, r, z], ["gunmetal", "steel"], (m) => {
        disc(m, "gunmetal", x, r, z, p.treadWidth, r);
        if (!m.level) disc(m, "steel", x + s * p.treadWidth * 0.51, r, z, 0.02, r * 0.72);
      });
      t.port(wheel, "railContact", [x, 0, z]);
      t.proxy(wheel, [x, r, z], [p.treadWidth, diameter, diameter]);
      if (p.flange)
        t.add(
          wheel + ".flange",
          "WheelFlange",
          [x - (s * p.treadWidth) / 2, r, z],
          ["steel"],
          (m) => {
            disc(m, "steel", x - (s * p.treadWidth) / 2, r, z, 0.024, r + 0.024);
          },
          1,
        );
      if (p.brakes === "disc")
        t.add(
          wheel + ".brake",
          "Brake",
          [x - s * 0.19, r, z],
          ["steel"],
          (m) => {
            disc(m, "steel", x - s * 0.19, r, z, 0.055, 0.72 * r);
          },
          0,
        );
      else if (p.brakes === "shoe")
        t.box(
          wheel + ".shoe",
          "Brake",
          "gear",
          [x, r, z + r + 0.012],
          [p.treadWidth, 0.21, 0.052],
          0,
        );
      const out = x + s * 0.207;
      t.box(
        wheel + ".yoke",
        "SideFrame",
        "gear",
        [x + s * 0.153, (r + girderY) / 2, z],
        [0.138, girderY - r + 0.075, 0.22],
        1,
      );
      if (p.axleCap === "round")
        t.add(
          wheel + ".bearing",
          "AxleBox",
          [out, r, z],
          ["gear", "steel"],
          (m) => {
            disc(m, "gear", out, r, z, 0.19, 0.141);
            if (!m.level) disc(m, "steel", out + s * 0.1, r, z, 0.025, 0.076);
          },
          1,
        );
      else if (p.axleCap === "square")
        t.box(wheel + ".bearing", "AxleBox", "gear", [out, r, z], [0.2, 0.26, 0.26], 1);
      if (p.springs) {
        // The helix spans the space above the bearing. Rings are a cheap
        // silhouette substitute, sharing a single spring identity.
        const h = deck - 0.19 - r - 0.116,
          u = x + s * 0.16;
        t.add(
          wheel + ".spring",
          "Spring",
          [u, r + 0.116 + h / 2, z],
          ["steel"],
          (m) => {
            for (let k = 0; k < p.springs; k++) {
              const y = r + 0.116 + (h * (k + 0.5)) / p.springs;
              m.rod("steel", [u, y - 0.011, z], [u, y + 0.011, z], 0.105, 8, false);
            }
          },
          0,
        );
      }
    }
  }
  for (const s of sides) {
    const id = "frame" + String(s),
      x = s * (p.gauge / 2 + 0.15);
    t.add(id, "SideFrame", [x, girderY, 0], ["gear"], (m) => {
      m.box("gear", [x, girderY, 0], [0.125, p.sideFrame === "plate" ? 0.33 : 0.165, length]);
      // Complete the lower chord between both sloping cheeks. Without
      // this sill the two braces would terminate in mid air under the web.
      if (m.level < 2 && p.sideFrame !== "plate")
        m.box("gear", [x, r, 0], [0.14, 0.128, length * 0.5]);
      if (m.level < 2 && p.sideFrame !== "plate")
        for (const sign of sides) {
          const z = sign * length * 0.46;
          m.beam(
            "gear",
            [x, girderY, z],
            [x, r, sign * length * 0.21],
            0.108,
            p.sideFrame === "cast" ? 0.18 : 0.08,
          );
        }
    });
    if (p.dampers)
      t.add(
        id + ".damper",
        "Damper",
        [x + s * 0.09, girderY, 0],
        ["steel"],
        (m) => {
          m.rod("steel", [x + s * 0.09, r, -0.15], [x + s * 0.09, deck - 0.13, 0.15], 0.048, 8);
        },
        0,
      );
  }
}
