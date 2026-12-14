import { applyPose, type LocalPose } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { block, mapProfile, turned, type Profile } from "../../../shared/profiles";
import { model } from "../model";
import { pitch, type EquipmentStock } from "../stock";

/** Ranges are deliberately in the native size of a rail machine. The
 * pedestal shares relative link proportions but has its own carriage,
 * two rather than three booms and a compact connector instead of a fork. */
function arm(suspended: boolean) {
  const unit = suspended ? 1 : 0.41;
  return model(
    suspended ? "ceiling-arm" : "ground-arm",
    suspended ? "Overhead cargo manipulator" : "Deck maintenance arm",
    suspended
      ? "Three articulated links on a travelling saddle; inspect the open fork from below."
      : "A low maintenance pedestal with a folding elbow and interchangeable service head.",
    {
      shoulder: [suspended ? 27 : 55, -58, 58, 1, "Shoulder from vertical (°)"],
      elbow: [-49, -63, 63, 1, "Second link from vertical (°)"],
      firstLength: [
        suspended ? 3.15 : 1.21,
        suspended ? 2.3 : 0.95,
        suspended ? 4.9 : 1.85,
        0.01,
        "Shoulder pitch length (m)",
      ],
      secondLength: [
        suspended ? 3.6 : 1.36,
        suspended ? 2.2 : 0.95,
        suspended ? 5.2 : 2.1,
        0.01,
        "Elbow pitch length (m)",
      ],
      extension: [
        suspended ? 4.05 : 0,
        0,
        suspended ? 5.5 : 1.9,
        0.01,
        "Additional boom length (m; 0 omits)",
      ],
      reachAngle: [suspended ? 21 : 18, -58, 58, 1, "Extra boom from vertical (°)"],
      wrist: [suspended ? 15 : -49, -67, 67, 1, "Head from vertical (°)"],
      linkGirth: [1, 0.72, 1.24, 0.01, "Beam depth multiplier"],
      knuckle: [1, 0.8, 1.16, 0.01, "Bearing size multiplier"],
      taper: [0.81, 0.61, 1, 0.01, "Girth remaining at tip"],
      hydraulic: [true, "Exposed actuator rods"],
      stiffeners: [suspended ? 3 : 2, 0, 7, 1, "Batten pairs per beam"],
      dogs: [suspended ? 6 : 4, 3, 10, 1, "Studs per bearing face"],
      fork: [suspended, "Split maintenance head"],
      mouth: [
        suspended ? 0.56 : 0.29,
        suspended ? 0.18 : 0.09,
        suspended ? 1 : 0.46,
        0.01,
        "Clear jaw width (m)",
      ],
      tipLength: [
        suspended ? 1.12 : 0.39,
        suspended ? 0.61 : 0.23,
        suspended ? 1.86 : 0.71,
        0.01,
        "Head reach (m)",
      ],
      mountLength: [
        suspended ? 2.42 : 1.46,
        suspended ? 1.74 : 1.07,
        suspended ? 3.1 : 1.83,
        0.01,
        "Bed length (m)",
      ],
      mountWidth: [
        suspended ? 1.45 : 1.17,
        suspended ? 1.24 : 0.86,
        suspended ? 2.1 : 1.64,
        0.01,
        "Bed width (m)",
      ],
    },
    {
      body: suspended ? 0x30394a : 0x424a54,
      edge: 0x8492a2,
      dark: 0x161e2b,
      liner: 0x0d141d,
      accent: 0x747f8f,
    },
    suspended
      ? [
          ["Cargo rail", "Dark articulated boom with an open two-tine end.", {}],
          [
            "Short service rail",
            "Compact suspended fixture with a service shoe.",
            {
              scale: 0.39,
              shoulder: 0,
              elbow: 43,
              reachAngle: 41,
              wrist: 36,
              firstLength: 3.71,
              secondLength: 2.44,
              extension: 1.74,
              fork: false,
              body: 0x424d54,
            },
          ],
          [
            "High-clearance fold",
            "Wide grip, shallow drop and heavily painted knuckles.",
            {
              extension: 0,
              elbow: 57,
              shoulder: -51,
              wrist: -21,
              mouth: 0.87,
              body: 0xad773c,
              edge: 0xe9cb87,
              knuckle: 1.12,
              hydraulic: false,
            },
          ],
        ]
      : [
          ["Folded service arm", "Offset elbow on a dark anchored foot.", {}],
          [
            "Transfer fork",
            "Long twin tines and an extra upright link.",
            {
              fork: true,
              extension: 1.07,
              reachAngle: -16,
              wrist: 9,
              shoulder: 23,
              elbow: -35,
              mouth: 0.42,
              tipLength: 0.62,
              body: 0x81705c,
            },
          ],
          [
            "Jointed stand",
            "Low silver pedestal with near-horizontal end shoe.",
            {
              shoulder: -47,
              elbow: 58,
              wrist: 65,
              linkGirth: 1.22,
              taper: 0.66,
              hydraulic: false,
              body: 0x8595aa,
              accent: 0x8f3928,
              stiffeners: 0,
            },
          ],
        ],
    (d, p) => {
      const sign = suspended ? -1 : 1,
        base = suspended ? 0.87 : 0.45,
        bed = suspended ? 0.18 : 0.16,
        bedW = p.mountWidth,
        bedL = p.mountLength;
      // The bed's outer face is the contract plane. Both socket and load
      // reference that plane: do not adjust the pose to a preview's bounds.
      d.add(
        "bed",
        "carriage",
        "dark",
        block(0, (sign * bed) / 2, 0, bedW, bed, bedL, 0.12),
        suspended ? { solid: true } : { solid: true, foot: [0, 0, 465] },
      );
      if (suspended) d.hanger("bed", [0, 0, 0], 1960);
      for (const sx of [-1, 1]) {
        const x = sx * bedW * 0.406;
        d.add(
          "track" + String(sx),
          "flange",
          "body",
          block(x, sign * (bed + 0.052), 0, 0.111, 0.105, bedL * 0.91, 0.23),
        );
        for (const sz of [-1, 1])
          d.add(
            "stud" + String(sx) + "x" + String(sz),
            "fastener",
            "edge",
            mapProfile(
              turned(
                [
                  [0.102, 0.048, 0.048],
                  [0.132, 0.039, 0.039],
                ],
                8,
              ),
              ([u, v, w]) => [u + x, sign * (bed + v), sz * bedL * 0.36 + w],
            ),
            { last: 0 },
          );
      }
      const rise = base - bed;
      d.add(
        "shoe",
        "yoke",
        "body",
        block(
          0,
          sign * (bed + rise * 0.5),
          0,
          Math.min(1.13 * unit, bedW * 0.75),
          rise,
          1.39 * unit,
          0.22,
        ),
        { solid: true },
      );
      // Absolute pitch is purposeful: an edit to one link transports all
      // subsequent hinge centres without silently changing their directions.
      // For a hanging link Rx(pi-alpha) maps Y to (0,-cos a,sin a).
      const rotation = (deg: number) =>
        suspended ? Math.PI - (deg * Math.PI) / 180 : (deg * Math.PI) / 180;
      const spans = [
        [p.firstLength, p.shoulder],
        [p.secondLength, p.elbow],
      ] as [number, number][];
      if (p.extension > 0) {
        if (p.extension < 1.28 * unit * p.knuckle)
          throw RangeError("The extra boom must separate both bearings");
        spans.push([p.extension, p.reachAngle]);
      }
      let current: Vec3 = [0, sign * base, 0];
      for (const [i, [length, angle]] of spans.entries()) {
        const at: LocalPose = { position: current, rotation: pitch(rotation(angle)) };
        const u = unit * (1 - ((1 - p.taper) * i) / spans.length);
        const width = 0.62 * u,
          depth = 0.78 * u * p.linkGirth;
        hinge(d, "hinge" + String(i), current, u * p.knuckle, p.dogs);
        const group = "boom" + String(i);
        d.group(group, "truss", current);
        const along = (shape: Profile) => mapProfile(shape, (v) => applyPose(v, at));
        // Tapered box with a dark recessed web. Two polished runners
        // visually separate the web from the exposed side actuator.
        const body = block(0, length / 2, 0, width, length, depth, 0.26);
        d.add(
          group + ".spine",
          "truss",
          "body",
          along(mapProfile(body, ([x, y, z]) => [x, y, z * (1 - (0.15 * y) / length)])),
        );
        d.box(
          group + ".spine",
          applyPose([0, length / 2, 0], at),
          [width * 1.27, length, depth],
          at.rotation,
        );
        for (const side of [-1, 1]) {
          const prefix = group + "." + (side < 0 ? "left" : "right");
          d.add(
            prefix + "Web",
            "plate",
            "dark",
            along(
              block(
                side * width * 0.5,
                length * 0.5,
                0,
                0.03 * u,
                length * 0.74,
                depth * 0.58,
                0.12,
              ),
            ),
          );
          for (const edge of [-1, 1]) {
            d.add(
              prefix + "Rib" + String(edge),
              "flange",
              "accent",
              along(
                block(
                  side * width * 0.53,
                  length * 0.5,
                  edge * 0.287 * depth,
                  width * 0.085,
                  length * 0.8,
                  depth * 0.073,
                ),
              ),
              { last: 1 },
            );
          }
          for (let j = 0; j < p.stiffeners; j++) {
            const fraction = 0.23 + (0.54 * (j + 0.5)) / p.stiffeners;
            d.add(
              prefix + "Tie" + String(j),
              "flange",
              "body",
              along(
                block(
                  side * width * 0.535,
                  length * fraction,
                  0,
                  width * 0.065,
                  0.048 * u,
                  depth * 0.47,
                ),
              ),
              { last: 0 },
            );
          }
          if (p.hydraulic) {
            // The chrome piston and its wider sleeve share an axial line;
            // blend them into the two knuckles, never detach at edited pitch.
            const rod = (lo: number, hi: number, r: number) =>
              along(
                turned(
                  [
                    [lo, r, r, side * 0.572 * width, 0],
                    [hi, r, r, side * 0.572 * width, 0],
                  ],
                  12,
                ),
              );
            d.add(prefix + "Ram", "piston", "edge", rod(0.06 * length, 0.94 * length, 0.041 * u), {
              last: 1,
            });
            d.add(prefix + "Tube", "sleeve", "body", rod(0.12 * length, 0.47 * length, 0.069 * u), {
              last: 1,
            });
            d.add(prefix + "Seal", "seal", "liner", rod(0.451 * length, 0.479 * length, 0.08 * u), {
              last: 0,
            });
          }
        }
        current = applyPose([0, length, 0], at);
      }
      const tip = unit * p.taper;
      hinge(d, "wrist", current, 0.8 * tip * p.knuckle, p.dogs);
      const at: LocalPose = { position: current, rotation: pitch(rotation(p.wrist)) };
      const head = (shape: Profile) => mapProfile(shape, (v) => applyPose(v, at));
      const bar = 0.235 * tip,
        thick = 0.57 * tip;
      d.group("head", "yoke", current);
      // Preserve a genuine opening, both visually and on the contact soup.
      // Publish the end-pad face of each finger in its own measured frame.
      const halfWidth = p.fork ? p.mouth * 0.5 + bar : 0.54 * tip;
      d.add(
        "head.bridge",
        "yoke",
        "body",
        head(block(0, 0.21 * tip, 0, 2 * halfWidth, 0.42 * tip, thick, 0.16)),
      );
      d.box(
        "head.bridge",
        applyPose([0, 0.21 * tip, 0], at),
        [2 * halfWidth, 0.42 * tip, thick],
        at.rotation,
      );
      const socketRotation = pitch(rotation(p.wrist) - Math.PI * 0.5);
      // The shoe wraps the finger, projecting 0.0045 tip units past it.
      // The fork mouth is measured between both contact faces, not
      // between the narrower bodies hidden under these end plates.
      const end = 0.42 * tip + p.tipLength,
        proud = 0.0045 * tip;
      const shoeWidth = 1.04 * bar;
      for (const side of p.fork ? [-1, 1] : [0]) {
        const name = "head." + (side === 0 ? "centre" : side === 1 ? "right" : "left");
        const x = (side * (p.mouth + shoeWidth)) / 2,
          width = side === 0 ? 0.83 * tip : bar;
        d.add(
          name,
          "finger",
          "body",
          head(block(x, end - p.tipLength * 0.5, 0, width, p.tipLength, thick * 0.92, 0.18)),
        );
        d.box(
          name,
          applyPose([x, end - p.tipLength * 0.5 + 0.5 * proud, 0], at),
          [width * 1.04, p.tipLength + proud, thick * 0.96],
          at.rotation,
        );
        d.add(
          name + "Shoe",
          "contact",
          "edge",
          head(block(x, end - 0.055 * tip, 0, width * 1.04, 0.119 * tip, thick * 0.96, 0.15)),
        );
        // Seat the tooling port on the slightly proud shoe, rather than
        // at the end of the stock hidden underneath it.
        d.socket(name + ".tool", name + "Shoe", applyPose([x, end + proud, 0], at), socketRotation);
        d.add(
          name + "Grip",
          "plate",
          "dark",
          head(
            block(
              x,
              end - p.tipLength * 0.51,
              thick * 0.45,
              width * 0.63,
              p.tipLength * 0.6,
              0.052 * tip,
            ),
          ),
          { last: 1 },
        );
      }
    },
  );
}

/** A bearing is a cross-pin with two stepped races and visible fasteners,
 * not a paint circle on the side of a fixed box. Keep the pin's X axis
 * unchanged when the adjoining links pitch about it. */
function hinge(d: EquipmentStock, name: string, c: Vec3, u: number, dogs: number) {
  d.group(name, "bearing", c);
  const round = (x0: number, x1: number, r0: number, r1 = r0, n = 24) =>
    mapProfile(
      turned(
        [
          [x0 * u, r0 * u, r0 * u],
          [x1 * u, r1 * u, r1 * u],
        ],
        n,
      ),
      ([a, b, e]) => [b + c[0], a + c[1], e + c[2]],
    );
  d.add(name + ".pin", "hub", "dark", round(-0.47, 0.47, 0.55), { solid: true });
  for (const side of [-1, 1]) {
    const part = name + "." + (side === 1 ? "r" : "l");
    d.add(part + "Outer", "bearing", "body", round(side * 0.455, side * 0.54, 0.55, 0.477));
    d.add(part + "Race", "collar", "edge", round(side * 0.537, side * 0.562, 0.395));
    d.add(part + "Inner", "seal", "liner", round(side * 0.558, side * 0.574, 0.357), { last: 1 });
    d.add(part + "Hub", "hub", "accent", round(side * 0.56, side * 0.63, 0.284, 0.202));
    d.add(part + "Cap", "plate", "body", round(side * 0.621, side * 0.645, 0.175, 0.158, 16), {
      last: 1,
    });
    for (let j = 0; j < dogs; j++) {
      const angle = (2 * Math.PI * j) / dogs;
      d.add(
        part + "Stud" + String(j),
        "fastener",
        "edge",
        mapProfile(round(side * 0.537, side * 0.567, 0.033, 0.033, 8), ([x, y, z]) => [
          x,
          y + 0.429 * u * Math.cos(angle),
          z + 0.429 * u * Math.sin(angle),
        ]),
        { last: 0 },
      );
    }
  }
}
export const ceilingArm = arm(true);
export const groundArm = arm(false);
