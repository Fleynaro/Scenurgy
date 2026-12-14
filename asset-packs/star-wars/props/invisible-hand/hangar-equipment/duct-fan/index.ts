import { applyPose } from "@scenurgy/asset-sdk";
import { arc, block, mapProfile, turned } from "../../../shared/profiles";
import { model } from "../model";
import { swivel } from "../stock";

/** A suspended vent seen from the deck. Nested dark channels leave
 * the impeller vanes legible through a pair of shallow guard bars. */
const ventilation = (motor: boolean) =>
  model(
    "duct-fan",
    "Suspended ventilation unit",
    "Round overhead duct, recessed fan vanes and independently spaced guards.",
    {
      radius: [1.19, 0.57, 1.75, 0.01, "Case radius (m)"],
      drop: [1.47, 0.5, 2.8, 0.01, "Drop from beam (m)"],
      waist: [0.92, 0.74, 1, 0.01, "Neck / case radius"],
      hub: [0.29, 0.16, 0.46, 0.01, "Hub / case radius"],
      fins: [12, 4, 24, 1, "Impeller vanes"],
      offset: [11, -45, 45, 1, "Blade azimuth (°)"],
      cage: [3, 1, 7, 1, "Guard rings"],
      spokes: [3, 2, 7, 1, "Radial stays"],
      bladeFill: [0.63, 0.3, 0.87, 0.01, "Blade coverage"],
      ribs: [9, 0, 18, 1, "Exterior ribs"],
      stripe: [false, "Enamel band"],
    },
    { body: 0x3e4149, dark: 0x151920, edge: 0x74777d, liner: 0x06090b, accent: 0x986d43 },
    [
      ["Roof intake", "Triple guard with recessed impeller blades.", {}],
      [
        "Deep trunk",
        "Long narrow duct with amber trim.",
        {
          radius: 0.71,
          drop: 2.18,
          fins: 7,
          hub: 0.24,
          stripe: true,
          waist: 0.77,
          cage: 2,
          body: 0x445764,
        },
      ],
      [
        "Shallow grille",
        "Wide ribbed return with contrasting stays.",
        { drop: 0.67, radius: 1.53, fins: 20, spokes: 5, ribs: 13, cage: 5, edge: 0xaba885 },
      ],
    ],
    (d, p) => {
      const r = p.radius,
        H = p.drop,
        hub = p.hub * r;
      const barrel = (lo: number, hi: number, a: number, b = a) =>
        turned(
          [
            [-H * lo, a, a],
            [-H * hi, b, b],
          ],
          48,
        );
      d.add("flange", "flange", "edge", barrel(0, 0.06, r * 0.95), { solid: true });
      d.hanger("flange", [0, 0, 0], 106);
      d.add("duct", "shroud", "body", barrel(0.06, 0.89, p.waist * r, r * 0.98), { solid: true });
      d.add("rim", "collar", "body", barrel(0.885, 0.938, r), { solid: true });
      if (p.stripe) d.add("stripe", "stripe", "accent", barrel(0.688, 0.76, r * 0.986));
      d.add("socket", "seal", "liner", barrel(0.936, 0.945, r * 0.911));
      d.add("rotor", "fan", "dark", barrel(0.944, 0.953, r * 0.839));
      d.add("boss", "bearing", "edge", barrel(0.953, 0.989, hub, 0.94 * hub));
      d.add("spindle", "hub", "body", barrel(0.987, 1, hub * 0.72, hub * 0.65));
      d.box("boss", [0, -0.969 * H, 0], [r * 1.78, H * 0.062, r * 1.78]);
      for (let j = 0; j < p.fins; j++) {
        const step = (2 * Math.PI) / p.fins,
          start = step * j + (p.offset * Math.PI) / 180;
        // Short annular sectors preserve real space between the louvers.
        const blade = arc(
          "plan",
          [0, 0],
          [r * 0.826, r * 0.826],
          [start, start + step * p.bladeFill],
          p.hub,
          // Spinning blades require running clearance beneath the guard bars.
          // Leave a static installation's original guide-vane profile intact.
          -H * (motor ? 0.96 : 0.964),
          -H * (motor ? 0.954 : 0.95),
          4,
        );
        d.add("vane" + String(j), motor ? "fan" : "stator", "body", blade, { last: 1 });
      }
      for (let j = 0; j < p.cage; j++) {
        const v = (j + 1) / p.cage,
          R = hub + (0.868 * r - hub) * v,
          w = ((0.868 * r - hub) / p.cage) * 0.16;
        // A closed extrusion must not cap a coincident meridian twice.
        // Put the split under the first radial shoe and leave a real joint.
        d.add(
          "ring" + String(j),
          "grate",
          "edge",
          arc(
            "plan",
            [0, 0],
            [R, R],
            [0.003, Math.PI * 2 - 0.003],
            1 - w / R,
            -H * 0.98,
            -H * 0.966,
            48,
          ),
          { last: j === p.cage - 1 ? 2 : 1 },
        );
      }
      for (let j = 0; j < p.spokes; j++) {
        const t = (2 * Math.PI * j) / p.spokes;
        d.add(
          "guard" + String(j),
          "strap",
          "body",
          mapProfile(block(r * 0.527, -0.979 * H, 0, 0.92 * r, 0.035 * H, 0.081 * r, 0.14), (v) =>
            applyPose(v, { position: [0, 0, 0], rotation: swivel(t) }),
          ),
        );
      }
      for (let j = 0; j < p.ribs; j++) {
        const t = (j * 2 * Math.PI) / p.ribs;
        // Match the taper of the case instead of attaching straight ribs
        // to an imaginary vertical cylinder.
        d.add(
          "rib" + String(j),
          "flange",
          "dark",
          mapProfile(block(0, -0.47 * H, 0, 0.061 * r, H * 0.71, 0.044 * r), ([x, y, z]) =>
            applyPose([x, y, z + r * (p.waist + ((0.98 - p.waist) * (-y / H - 0.06)) / 0.83)], {
              position: [0, 0, 0],
              rotation: swivel(t),
            }),
          ),
          { last: 1 },
        );
      }
    },
  );

export const fan = ventilation(true);
export const fixedVent = ventilation(false);
