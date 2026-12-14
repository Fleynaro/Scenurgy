import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import { type Anatomy, add, mix, fade, mul, rgb, sides, sub } from "../anatomy/shape";
import { eyes, mouth } from "../anatomy/face";
import type { Dog } from "./index";
/** @param d - Body draft. @param p - Cranial and pigment controls.
 * @param head - Occipital pivot. @param r - Skull half width. The face uses
 * head-relative ratios, not fixed world metres, so a puppy and large working
 * dog share eyelid and jaw controls without a second face topology. */
export function portrait(d: Anatomy, p: Dog, head: V, r: number) {
  const pt = (x: number, y: number, z: number) => add(head, mul([x, y, z], r));
  const base = rgb(p.base),
    dark = rgb(p.dark),
    tan = rgb(p.light),
    mask = mix(base, dark, 1 - (1 - p.mask) ** 2);
  const w = (0.414 + 0.32 * p.snout) * r,
    end = 1.13 + 1.07 * p.muzzle;
  d.loft(
    "head",
    "head",
    "neck",
    "fur",
    (t, x, y, position) => {
      // Supplied portrait: a dark bridge, light halo over each eye and broad
      // pale cheek; pigment is sampled on the actual cranium, not appliqués.
      const dx = Math.abs(position[0]) / r,
        dy = (position[1] - head[1]) / r;
      const brow = Math.exp(-(((dx - 0.52) / 0.24) ** 2 + ((dy - 0.41) / 0.14) ** 2));
      const cheeks = fade((Math.abs(x) - 0.45) * 2.9) * fade(0.76 - y);
      const blaze = fade((p.blaze * 0.62 - Math.abs(x)) * 8);
      return mix(
        mix(
          mix(mix(base, mask, fade(t * 3 - 0.26)), mix(base, tan, 0.23), cheeks),
          mix(base, tan, 0.18),
          brow,
        ),
        tan,
        blaze,
      );
    },
    [
      [pt(0, 0, -0.86), 0, 0, "head"],
      [pt(0, 0.11, -0.42), 0.74 * r, 0.78 * r, "head"],
      [pt(0, 0.08, 0.13), r, r, "head"],
      [pt(0, 0, 0.59), r * 0.88, r * 0.87, "head"],
      [pt(0, 0, 0.82), r * 0.61, r * (0.7 - p.stop * 0.38), "head"],
      [pt(0, -0.2, 1.03), 0, 0, "head"],
    ],
    { axis: [0, 0, 1], sides: [32, 16, 10], steps: [6, 3, 2] },
  );
  d.loft(
    "muzzle",
    "muzzle",
    "head",
    "fur",
    (t, x, y) => mix(mask, base, fade((Math.abs(x) - 0.42) * 2.3) * (1 - t) * fade(y * 2)),
    [
      [pt(0, -0.2, 0.26), 0, 0, "head"],
      [pt(0, -0.21, 0.72), w * 1.16, 0.48 * r, "head"],
      [pt(0, -0.31, 0.85 + 0.6 * p.muzzle), w, 0.32 * r, "head"],
      [pt(0, -0.4, end - 0.16), w * 0.92, 0.27 * r, "head"],
      [pt(0, -0.39, end + 0.04), 0, 0, "head"],
    ],
    { axis: [0, 0, 1], sides: [22, 14, 8] },
  );
  d.oval(
    "nose",
    "nose",
    "muzzle",
    "nose",
    rgb(p.nose),
    pt(0, -0.29, end),
    [w * 0.67, r * 0.226, r * 0.188],
    "head",
  );
  for (const [s, side] of sides) {
    d.oval(
      side + "Nostril",
      "nostril",
      "nose",
      "nose",
      rgb(0x070608),
      add(pt(0, -0.27, end + 0.153), [s * w * 0.311, 0, 0]),
      [w * 0.147, r * 0.084, r * 0.044],
      "head",
      { last: 1 },
    );
    const dy =
      p.ears === "erect" ? 1 : p.ears === "rose" ? 0.14 : p.ears === "button" ? -0.27 : -0.84;
    const id = side + "Ear",
      root = pt(s * 0.57, 0.58, 0),
      spread = 0.24 + 0.58 * p.earSpread;
    const length = 0.55 + 1.16 * p.earSize;
    d.joint(id, "head", root);
    // A stiff triangular pinna narrows toward the tip. Loose leathers first
    // unfold laterally then hang below the cheek; keep the ear bowl darker.
    const drop = dy < 0,
      axis: V = drop ? [s, dy, 0] : [s * spread, 1, 0],
      guide: V = drop ? [0, 0, 1] : [1, 0, 0];
    d.loft(
      id,
      "ear",
      "head",
      "fur",
      (t, x) => mix(base, mask, fade((Math.abs(x) - 0.28) * 2 + t * 0.8)),
      [
        [pt(s * 0.28, 0.24, 0), 0, 0, "head"],
        [root, 0.44 * r, 0.27 * r, id],
        [
          pt(
            s * (drop ? 1.04 : 0.63 + spread * 0.21),
            0.65 + length * (drop ? 0.01 : dy * 0.25),
            -0.03,
          ),
          r * 0.426,
          r * 0.19,
          id,
        ],
        [
          pt(
            s * (drop ? 1.14 : 0.63 + spread * 0.5),
            0.62 + length * dy * 0.71,
            drop ? 0.13 : 0.02,
          ),
          r * (drop ? 0.53 : 0.237),
          r * 0.127,
          id,
        ],
        [
          pt(s * (drop ? 1.1 : 0.61 + spread * 0.65), 0.62 + length * dy, drop ? 0.19 : 0.08),
          0,
          0,
          id,
        ],
      ],
      { axis, width: guide },
    );
    if (!drop)
      d.loft(
        id + ".inner",
        "pinna",
        id,
        "fur",
        mix(dark, rgb(0x744535), 0.56),
        [
          [pt(s * 0.51, 0.67, 0.26), 0, 0, id],
          [
            pt(s * (0.62 + 0.19 * spread), 0.59 + length * dy * 0.27, 0.168),
            0.265 * r,
            0.05 * r,
            id,
          ],
          [
            pt(s * (0.61 + 0.5 * spread), 0.62 + length * dy * 0.62, 0.151),
            0.142 * r,
            0.047 * r,
            id,
          ],
          [pt(s * (0.61 + 0.6 * spread), 0.62 + length * dy * 0.87, 0.123), 0, 0, id],
        ],
        { axis, last: 1 },
      );
  }
  eyes(
    d,
    pt(0.499 * p.eyeSpacing, 0.197, 0.799),
    0.138 * r * p.eyeSize,
    rgb(p.iris),
    mask,
    "fur",
    0.21,
  );
  mouth(d, pt(0, -0.59, 0.46), (end - 0.45) * r, 0.99 * w, mask, rgb(p.tongue), "fur");
}
/** @param d - Draft. @param p - Optional internal garments. @param fore -
 * Shoulder. @param hip - Haunch. @param neck - Cervical pivot. @param head -
 * Cranial pivot. @param w - Half rib width. Bands are sized to the same
 * live landmarks as the coat, not coordinates from a canonical dog. */
export function dress(d: Anatomy, p: Dog, fore: V, hip: V, neck: V, head: V, w: number) {
  const h = p.height,
    leather = rgb(p.webbing);
  if (p.collar) {
    const center = mix(neck, head, 0.51),
      axis = sub(head, neck);
    const rx = (0.15 + 0.075 * p.ruff) * h,
      ry = (0.163 + 0.107 * p.ruff) * h;
    d.loft(
      "collar",
      "collar",
      "neck",
      "leather",
      leather,
      [
        [add(center, mul(axis, -0.12)), 0, 0, "neck"],
        [add(center, mul(axis, -0.08)), rx, ry, "neck"],
        [add(center, mul(axis, 0.08)), rx, ry, "neck"],
        [add(center, mul(axis, 0.12)), 0, 0, "neck"],
      ],
      { axis },
    );
    const at = add(center, [rx, 0, 0]);
    d.mounts.set("collar", at);
    d.oval(
      "buckle",
      "buckle",
      "collar",
      "fitting",
      rgb(0xcab27c),
      at,
      [0.015 * h, 0.035 * h, 0.04 * h],
      "neck",
      { last: 1 },
    );
  }
  if (p.coat) {
    const at = (u: number) => add(mix(hip, fore, u), [0, 0.101 * h, 0]);
    d.loft(
      "coat",
      "coat",
      "body",
      "cloth",
      rgb(p.cloth),
      [
        [at(-0.09), 0, 0, "root"],
        [at(0), w * 1.14, 0.154 * h, "root"],
        [at(0.56), w * 1.13, 0.164 * h, "root"],
        [at(0.88), w * 1.08, 0.186 * h, "root"],
        [at(1.01), 0, 0, "root"],
      ],
      { axis: [0, 0, 1] },
    );
  }
  if (p.harness)
    for (const i of [0, 1]) {
      const id = "harness" + String(i),
        center = mix(hip, fore, i ? 0.82 : 0.43),
        at = (t: number) => add(center, [0, 0, t * h]);
      const r = w * 1.21,
        depth = (i ? 0.293 : 0.271) * h;
      d.loft(
        id,
        "harness",
        "body",
        "leather",
        leather,
        [
          [at(-0.039), 0, 0, "root"],
          [at(-0.029), r, depth, "root"],
          [at(0.029), r, depth, "root"],
          [at(0.039), 0, 0, "root"],
        ],
        { axis: [0, 0, 1] },
      );
    }
}
