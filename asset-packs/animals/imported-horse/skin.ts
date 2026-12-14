import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Skin, V } from "@scenurgy/asset-sdk/skinned-mesh";
import { fade, mix, mul, rgb } from "../anatomy/shape";
import type { Horse } from "../horses";

/** @param a - Proximal joint. @param b - Distal. @param t - Joint progression. */
function blend(a: string, b: string, t: number): Skin {
  const f = fade(t);
  return f === 0
    ? a
    : f === 1
      ? b
      : [
          [a, 1 - f],
          [b, f],
        ];
}

/** @param v - The unscaled source position. Topology, not the selected
 * colour, determines limb participation. The upper row of each shoulder
 * fades into the same torso weights as the surrounding skin.
 * @param tail - Connectivity in the imported mesh, independent of pose. */
export function weights(v: V, tail: boolean): Skin {
  const [x, y, z] = v,
    side = x > 0 ? "left" : "right";
  if (tail) {
    if (y > 1.19) return blend("pelvis", "tail0", (1.34 - y) / 0.15);
    const t = Math.min(9, Math.max(0, (1.19 - y) / 0.1));
    const j = Math.min(8, Math.floor(t));
    return blend("tail" + String(j), "tail" + String(j + 1), t - j);
  }
  if (y > 1.39 && z > 0.08) {
    if (z > 0.72 && Math.abs(x) > 0.042 && y > 2.025)
      return blend("head", side + "Ear", (y - 2.025) / 0.09);
    const head = fade((z - 0.57) / 0.18) * fade((y - 1.43) / 0.12);
    const neck = fade((y - 1.39) / 0.24);
    if (head === 1) return "head";
    return [
      ["head", head],
      ["neck", (1 - head) * neck],
      ["chest", (1 - head) * (1 - neck)],
    ];
  }
  const fore = z > 0,
    id = side + (fore ? "Fore" : "Hind");
  const axial = fore ? "chest" : "pelvis";
  const shoulder = fade((Math.abs(z + 0.18) - 0.25) / 0.25);
  // The bottom of the barrel reaches 0.802 m. A Y-only limb mask
  // silently binds the abdomen to a knee. Through the underarm, fade
  // medially over ~one thigh diameter; below it, switch to the isolated
  // legs, whose even left/right ownership is no longer ambiguous.
  const offset = Math.abs(z + 0.18);
  const separate = fade((0.875 - y) / 0.187) * fade((offset - 0.246) / 0.102);
  const proximal =
    fade((1.22 - y) / 0.4) * fade((Math.abs(x) - 0.004) / 0.218) * fade((offset - 0.24) / 0.28);
  const leg = separate + (1 - separate) * proximal;
  if (y < 0.688) {
    const knee = fore ? 0.755 : 0.79,
      hock = fore ? 0.335 : 0.465;
    if (y > knee - 0.145) return blend(id, id + "Bend", (knee + 0.145 - y) / 0.29);
    if (y > hock - 0.092) return blend(id + "Bend", id + "Hock", (hock + 0.092 - y) / 0.184);
    return blend(id + "Hock", id + "Foot", (0.182 - y) / 0.089);
  }
  const bend = fade(((fore ? 0.9 : 0.935) - y) / 0.29);
  return leg > 0
    ? [
        [id, leg * (1 - bend)],
        [id + "Bend", leg * bend],
        [axial, shoulder * (1 - leg)],
        ["root", (1 - shoulder) * (1 - leg)],
      ]
    : blend("root", axial, shoulder);
}

/** @param p - User dyes. Source chroma acts as an authoring mask rather
 * than simulated lighting: blacks, markings and pigment remain adjustable. */
export function pigmentField(p: Horse) {
  const base = rgb(p.base),
    dark = rgb(p.dark),
    mane = rgb(p.maneColor),
    muzzle = rgb(p.muzzle),
    light = rgb(p.light),
    hoof = rgb(p.hoofColor);
  return (point: V, coat: number, tail: boolean): V => {
    const [x, y, z] = point;
    // Shear the local sampling frame before mixing unequal wavelengths.
    // A product of two undistorted sines makes a checkerboard on a flank.
    const a = 6.8 * z + 3.4 * x + p.seed;
    const b = 8.4 * y - 5.1 * x + 0.8 * Math.sin(a);
    const ripple =
      p.pattern === "plain"
        ? Math.sin(15 * z + p.seed) * Math.sin(y * 19 + 9 * x)
        : 0.44 * Math.sin(1.8 * a + b) +
          0.32 * Math.cos(2.2 * b - a) +
          0.24 * Math.sin(3.8 * a + 2.8 * b);
    const crest = y > 1.49 && z < 0.89;
    // Sample markings in rest space: the dye stretches with the animal,
    // never with the camera, motion clock, level or an accessory.
    const body = fade((y - 0.42) / 0.4) * (1 - fade((z - 0.58) / 0.24));
    let paint = base;
    switch (p.pattern) {
      case "pinto": {
        const patch = Math.sin(a + 0.78 * Math.sin(b)) + 0.69 * Math.cos(b) + 0.67 * ripple;
        paint = mix(base, light, body * fade(3.5 * patch - 0.3));
        break;
      }
      case "dapple":
        paint = mix(base, dark, 0.48 * body * fade(1.7 * ripple));
        break;
      case "leopard": {
        const spot = fade(
          (Math.sin(z * 46 + p.seed + 2.3 * ripple) *
            Math.cos(y * 43 + x * 12 + Math.sin(a) * 1.8) -
            0.53) *
            6,
        );
        paint = mix(base, mix(light, dark, spot), body * fade((-z - 0.16) * 3.5));
        break;
      }
      case "striped":
        paint = mix(base, dark, body * fade(0.5 + 2.2 * Math.sin(52 * z + 8 * y + 2 * ripple)));
        break;
    }
    let tint = mix(crest || tail ? mane : dark, paint, fade(coat * 1.24));
    if (y < 0.85 && !tail) {
      tint = mix(
        tint,
        light,
        fade((0.086 + p.sock * 0.48 - y + 0.026 * ripple) * 40) * fade(p.sock * 8),
      );
      tint = mix(hoof, tint, fade((y - 0.06) * 33));
    }
    if (z > 0.9 && y > 1.54) {
      const ridge = fade((z + y * 0.9 - 2.735) * 18);
      const blaze = fade((0.058 * p.blaze - Math.abs(x) + 0.006 * ripple) * 58) * ridge;
      tint = mix(tint, light, blaze);
      tint = mix(tint, muzzle, fade((z - y * 0.32 - 0.48) * 13));
      const snip =
        fade((z - 1.105) * 25) * fade((0.047 * p.snip - Math.abs(x) + 0.004 * ripple) * 80);
      tint = mix(tint, light, snip * fade(4 * p.snip));
      const crease = Math.abs(y - 1.635 - 0.185 * (z - 1.01));
      tint = mix(tint, dark, fade((0.009 - crease) * 96) * fade((z - 1.04) * 22));
    }
    return mul(tint, 1 - p.variation * 0.115 * (1 + ripple));
  };
}

/** @param mesh - The short coat uses stable metre coordinates in the
 * rest frame; no UV seam or screen-space projection can slide as it walks.
 * Fold on the centreline; grow down the legs and back along the barrel. */
export function groom(mesh: GalleryMesh): GalleryMesh {
  if (mesh.detail?.kind !== "fibres") return mesh;
  const points = mesh.positions,
    flow = new Float32Array((points.length / 3) * 2);
  for (let i = 0, j = 0; i < points.length; i += 3, j += 2) {
    const x = Math.abs(points[i] ?? 0),
      y = points[i + 1] ?? 0,
      z = points[i + 2] ?? 0;
    flow[j] = y + 0.59 * x;
    flow[j + 1] = z + 0.38 * x;
  }
  return { ...mesh, flow };
}
