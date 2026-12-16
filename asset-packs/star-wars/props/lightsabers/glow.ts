import type { GalleryOpticalBeam } from "@scenurgy/asset-sdk";
import { mapProfile, block } from "../shared/profiles";
import { type Half, type Finish, clock, spin } from "./stock";
import type { MechanismControl } from "@scenurgy/asset-sdk/mechanisms";

/** @param k - Normalized upper quarter of one hilt.
 * @returns The blade emergence plane as a local fraction of length. */
function crown(k: Half) {
  const { p } = k,
    f = p.flare / 100,
    casing: Finish = p.blackTop ? "dark" : "body";
  const rim: Finish = p.goldBands ? "accent" : "trim";
  k.ring("mouth.curb", "trim", 0.806, 0.014, 1.041, 2);
  let lip = 0.99;
  switch (p.crown) {
    case "slant":
    case "hood": {
      const black = p.crown === "hood",
        d = p.bevel * 0.00123;
      // An oblique cross section has a real inclined end face. The cut is
      // limited to the upper shroud, independent of the main body stations.
      const top = k.lathe([
        [0.81, 1],
        [0.836, f],
        [0.99, f],
      ]);
      k.add(
        "mouth.visor",
        "shroud",
        casing,
        mapProfile(top, ([x, y, z]) => [x, y > 0.9 ? 1 - d + (d * x) / f : y, z]),
        2,
        true,
      );
      k.ring("mouth.seat", black ? "dark" : "trim", 0.838, 0.035, f * 1.056, 2);
      k.button("mouth.sensor", black ? "body" : "accent", 0.506, 0.87, f + 0.101, 0.185, 1);
      if (!black) {
        k.pad("mouth.spine", "polish", "trim", 0, 0.732, 0.185, 0.257, 0.901, 1.053);
        k.button("mouth.upper", "jewel", 0, 0.765, 1.105, 0.122);
        k.button("mouth.lower", "green", 0, 0.708, 1.084, 0.114);
        k.pad("mouth.ear", "stud", "trim", 1.56, 0.835, 0.38, 0.042, 0.91, f + 0.264);
      } else {
        k.pad("mouth.ear", "stud", "dark", 1.56, 0.915, 0.38, 0.14, 0.764, f + 0.247);
        k.button("mouth.rivet", "trim", 1.02, 0.908, f + 0.124, 0.13);
      }
      lip = 1 - d;
      break;
    }
    case "thin-neck": {
      const r = p.neck * 0.01;
      k.body(
        "mouth.stem",
        "neck",
        p.goldNeck ? "accent" : "dark",
        [
          [0.805, 0.977],
          [0.836, 0.904],
          [0.845, r],
          [0.929, r],
          [0.942, 0.868],
        ],
        2,
        true,
      );
      k.ring("mouth.waist", p.goldNeck ? "accent" : "body", 0.883, 0.022, r * 1.16, 2);
      k.body(
        "mouth.dish",
        "lip",
        rim,
        [
          [0.921, 0.666],
          [0.941, 0.91 * f],
          [0.976, f],
          [0.995, f * 0.98],
        ],
        2,
        true,
      );
      k.ring("mouth.seal", "dark", 0.984, 0.013, f * 1.042, 2);
      break;
    }
    case "split": {
      k.body(
        "mouth.throat",
        "neck",
        p.blackTop ? "grip" : "dark",
        [
          [0.805, 0.894 * f],
          [0.979, 0.894 * f],
        ],
        2,
        true,
      );
      for (let i = 0; i < p.steps; i++)
        k.ring(
          "mouth.ridge" + String(i),
          casing,
          0.832 + (0.13 * i) / p.steps,
          0.068 / p.steps,
          f * 0.941,
          1,
        );
      for (let i = 0; i < 2; i++)
        k.add(
          "mouth.cheek" + String(i),
          "shroud",
          "trim",
          spin(
            mapProfile(block(0, 0.902, 0, 0.67, 0.16, 0.174, 0.28), ([x, y, z]) => [
              x * (1 + Math.max(0, 0.88 - y) * 22),
              y,
              (z + 0.947) * f,
            ]),
            Math.PI * i,
          ),
        );
      k.ring("mouth.rim", "trim", 0.981, 0.032, f * 1.095, 2);
      break;
    }
    case "flutes": {
      k.body(
        "mouth.throat",
        "shroud",
        "dark",
        [
          [0.806, 0.962],
          [0.827, 0.935],
          [0.935, 0.674 * f],
          [0.992, 0.88 * f],
        ],
        2,
        true,
      );
      for (let i = 0; i < p.fins; i++) {
        const w = Math.min(0.509, 4.05 / p.fins);
        const rail = mapProfile(block(0, 0.882, 0, w, 0.118, 0.118, 0.15), ([x, y, z]) => {
          const t = (y - 0.823) / 0.118;
          return [x * (1 - 0.22 * t), y, z + 1.006 * (1 - t) + t * 0.767 * f];
        });
        k.add("mouth.flute" + String(i), "flute", casing, spin(rail, clock(i, p.fins)));
      }
      k.ring("mouth.flange", "trim", 0.826, 0.019, 1.076, 2);
      for (let i = 0; i < p.steps; i++)
        k.ring(
          "mouth.lip" + String(i),
          rim,
          0.947 + (0.044 * i) / Math.max(1, p.steps - 1),
          0.044 / p.steps,
          f,
          2,
        );
      break;
    }
    case "rings":
      k.body(
        "mouth.spindle",
        "neck",
        casing,
        [
          [0.805, 0.84],
          [0.845, 0.82],
          [0.864, 0.76 * f],
          [0.968, 0.76 * f],
          [0.983, 0.92 * f],
          [0.996, 0.92 * f],
        ],
        2,
        true,
      );
      for (let i = 0; i < p.steps; i++)
        k.ring("mouth.lip" + String(i), rim, 0.853 + (i * 0.119) / p.steps, 0.077 / p.steps, f, 2);
      break;
    case "bulb":
      k.body(
        "mouth.drum",
        "shroud",
        casing,
        [
          [0.805, 0.96],
          [0.828, 0.883],
          [0.888, 1.071 * f],
          [0.924, 0.92 * f],
          [0.949, 0.86 * f],
          [0.995, 0.866 * f],
        ],
        2,
        true,
      );
      k.ring("mouth.hoop", rim, 0.942, 0.033, 1.046 * f, 2);
      k.ring("mouth.lip", rim, 0.984, 0.02, 1.013 * f, 2);
      for (let i = 0; i < p.fins; i++)
        k.pad(
          "mouth.dash" + String(i),
          "flute",
          "dark",
          clock(i, p.fins),
          0.965,
          0.128 * f,
          0.015,
          0.81 * f,
          0.89 * f,
          1,
        );
      break;
    case "dish":
      k.body(
        "mouth.tulip",
        "lip",
        casing,
        [
          [0.805, 0.927],
          [0.837, 0.977],
          [0.881, 0.874],
          [0.921, 0.61],
          [0.956, 0.533],
          [0.983, f],
          [0.996, f],
        ],
        2,
        true,
      );
      for (let i = 0; i < p.steps; i++)
        k.ring(
          "mouth.fillet" + String(i),
          rim,
          0.825 + (i * 0.096) / p.steps,
          0.043 / p.steps,
          1.014 - (0.217 * i) / p.steps,
          1,
        );
      k.ring("mouth.arc", rim, 0.983, 0.026, f * 1.019, 2);
      break;
  }
  k.body("mouth.socket", "aperture", "dark", [
    [lip - 0.023, 0.673 * f],
    [lip + 0.009, 0.725 * f],
  ]);
  k.ring("mouth.bead", rim, lip + 0.005, 0.009, 0.751 * f, 1);
  return lip;
}

/** @param k - Same hilt half as the rigid emitter.
 * @returns One view-independent recipe and an existing affine travel control.
 * Only a low-side-count convex boundary is built. Its faces are not visible;
 * they bound the pixels on which the viewer evaluates the optical profile. */
export function beam(
  k: Half,
): { optics: GalleryOpticalBeam; control: MechanismControl; finish: Finish } | undefined {
  const lip = crown(k);
  const { p, id } = k;
  if (!p.light) return;
  const end =
    lip + 0.009 + ((id === "b" && !p.link ? p.secondLength : p.bladeLength) * 0.01) / k.length;
  const radius = p.bladeWidth * 0.0005;
  const anchor = lip - 0.032;
  const reach = 2.35 + 1.95 * (p.glow / 100);
  const cover = reach * (radius / k.radius) * 1.18;
  const axial = (reach * radius) / k.length;
  const optics: GalleryOpticalBeam = {
    start: [k.x(lip - 0.004), 0, 0],
    end: [k.x(end), 0, 0],
    radius,
    white: p.white * 0.01,
    bloom: p.glow * 0.01,
    tip: p.tip,
  };
  const finish = `${id}Light` as const;
  // A capped two-station proxy retains the entire profile even on an exact
  // axial view. Its coarse polygon is safely outside the visible feather.
  k.add(
    "blade.Light",
    "blade",
    finish,
    k.lathe(
      [
        [anchor, cover],
        [end + axial * 1.08, cover],
      ],
      24,
    ),
    2,
    false,
    0.85,
  );
  const point = [k.x(anchor), 0, 0] as const;
  return {
    optics,
    finish,
    control: {
      id: "blade-" + id,
      label: "Blade " + id.toUpperCase(),
      initial: 1,
      durationTicks: p.speed,
      endpointLabels: ["Off", "Lit"],
      outputs: ([0, 1, 2] as const).map((i) => ({
        kind: "axialScale" as const,
        part: "saber." + id + ".blade.Light",
        anchor: point,
        axis: [i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0] as const,
        initialScale: i === 0 ? 0.00002 : 0.065,
        finalScale: 1,
        ...(i === 0 ? {} : { phase: [0, 0.045] as const }),
      })),
    },
  };
}
