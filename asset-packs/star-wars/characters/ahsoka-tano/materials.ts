import type {
  GalleryMesh,
  GallerySurfaceMap,
  GalleryTextureQuality,
  GeometryBatch,
} from "@scenurgy/asset-sdk";
import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import type { Settings } from "./gallery";
import { mix } from "./geometry";
import { ease } from "./rig";

type Swatch = readonly [number, string, number, number?, GalleryMesh["detail"]?];
/** @param p - Editable pigment values. @returns Opaque, unlit base pigments,
 * character substance keys, roughness, metallic fraction and microstructure.
 * Cloth and hide use the renderer's metre-scale procedural surface samplers. */
export function palette(p: Settings) {
  const weave = { kind: "weave", strength: 0.46 } as const;
  const grain = { kind: "grain", strength: 0.27 } as const;
  return {
    skin: [p.skin, "tissue", 0.58, 0, { kind: "grain", strength: 0.13 }],
    chalk: [0xf8ded0, "cosmetic", 0.64],
    lip: [0x905855, "tissue", 0.52],
    ink: [0x481523, "textile", 0.87],
    lash: [0x301822, "keratin", 0.68],
    sole: [0x221f23, "rubber", 0.85],
    recess: [0x542523, "tissue", 0.8],
    eye: [0xffffff, "ocular", 0.22],
    horn: [0xffffff, "keratin", 0.6],
    lekku: [0xffffff, "tissue", 0.63],
    mantle: [0xffffff, "tissue", 0.66],
    tail: [0xffffff, "tissue", 0.62],
    tunic: [p.tunic, "textile", 0.84, 0, weave],
    trim: [p.trim, "textile", 0.8, 0, weave],
    wrap: [0x61252b, "textile", 0.83, 0, weave],
    edge: [0xb97173, "textile", 0.76],
    leggings: [p.leggings, "textile", 0.91, 0, weave],
    boots: [p.boots, "leather", 0.66, 0, grain],
    leather: [0x683733, "leather", 0.63, 0, grain],
    silver: [0xc3bcb3, "metal", 0.37, 0.65],
    steel: [0x938e8b, "metal", 0.4, 0.61],
    gold: [0xb99b5b, "metal", 0.4, 0.64],
  } satisfies Record<string, Swatch>;
}
export type Finish = keyof ReturnType<typeof palette>;

/** @param rgb - Packed sRGB. @returns Normalized display colour. */
export const unpack = (rgb: number): V => [
  ((rgb >> 16) & 255) / 255,
  ((rgb >> 8) & 255) / 255,
  (rgb & 255) / 255,
];
const clamp = (v: number) => Math.min(1, Math.max(0, v));
type Pixel = (u: number, v: number) => V;

/** @param n - Power-of-two map edge. @param pixel - Intrinsic sRGB field.
 * @returns RGBA samples at pixel centres. No specular or lighting information. */
function paint(n: number, pixel: Pixel) {
  const data = new Uint8Array(4 * n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const rgb = pixel((x + 0.5) / n, (y + 0.5) / n),
        offset = 4 * (y * n + x);
      for (const k of [0, 1, 2] as const) data[offset + k] = Math.round(255 * clamp(rgb[k]));
      data[offset + 3] = 255;
    }
  return data;
}

/** @param p - Appearance. @param quality - Independent map resolution.
 * @returns A job-local texture projector. All four crest materials share
 * one swatch. Baking coordinates into bind space keeps pigment attached
 * to moving skin. Only the UV pairs differ across the crest draws. */
export function pigments(p: Settings, quality: GalleryTextureQuality) {
  const n = { eco: 64, standard: 128, hd: 256, ultra: 512 }[quality];
  const blue = unpack(p.stripes),
    cream = unpack(p.ivory),
    iris = unpack(p.iris);
  const stripes = paint(n, (u, v) => {
    const wave = Math.cos(2 * Math.PI * (v + 0.013 * Math.sin(2 * Math.PI * u)));
    const f = ease(0.06, -0.06, wave),
      grain = 0.016 * Math.cos(u * 145 + v * 291) * Math.sin(v * 66);
    return [
      mix(cream[0], blue[0], f) + grain,
      mix(cream[1], blue[1], f) + grain,
      mix(cream[2], blue[2], f) + grain,
    ];
  });
  const cornea = paint(n, (u, v) => {
    const x = (u - 0.5) * 48,
      y = (v - 0.5) * 48,
      r = Math.hypot(x, y),
      a = Math.atan2(y, x);
    const filament = 0.14 * Math.sin(47 * a + 1.6 * Math.sin(21 * a) + r) + 0.08 * Math.cos(23 * a);
    const dye = (k: number) =>
      mix(0.058, k * (0.74 + filament + 0.25 * ease(4, 6, r)), ease(3.8, 4.4, r) * ease(8.1, 7, r));
    const white = ease(8.1, 8.7, r);
    return [
      mix(dye(iris[0]), 0.82, white),
      mix(dye(iris[1]), 0.77, white),
      mix(dye(iris[2]), 0.75, white),
    ];
  });
  return ({ id, positions }: GeometryBatch): GallerySurfaceMap | undefined => {
    if (!["eye", "mantle", "lekku", "tail", "horn"].includes(id)) return;
    const eye = id === "eye",
      uv = new Float32Array((positions.length / 3) * 2);
    for (let i = 0, j = 0; i < positions.length; i += 3, j += 2) {
      const x = Math.abs(positions[i] ?? 0),
        y = positions[i + 1] ?? 0,
        z = positions[i + 2] ?? 0;
      if (eye) {
        uv[j] = clamp(0.5 + (x - 34) / 48);
        uv[j + 1] = clamp(0.5 + (y - 1581) / 48);
      } else {
        // Bend each stripe around the slanted tip or sagittal ridge. Signed
        // unwrapped coordinates avoid an interpolation seam at the back.
        const u = x / 300;
        const h =
          id === "tail"
            ? y + 0.77 * x
            : id === "horn"
              ? y + 0.64 * Math.abs(z) - 0.36 * Math.abs(x - 63)
              : id === "mantle"
                ? y - 55 * ease(0, 95, z)
                : y - 0.82 * (x - 104) - 0.11 * z;
        uv[j] = u;
        uv[j + 1] =
          (h - (id === "horn" ? 1708 : id === "tail" ? 1478 : id === "mantle" ? 1608 : 1453)) /
          (id === "horn" ? 113 : 134);
      }
    }
    return {
      width: n,
      height: n,
      rgba: eye ? cornea : stripes,
      uv,
      ...(!eye && { repeatV: true as const }),
    };
  };
}
