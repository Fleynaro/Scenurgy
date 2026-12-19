import type { GallerySurfaceMap } from "@scenurgy/asset-sdk";

const n = 256,
  height = 128;
let pixels: Uint8Array | undefined, scrub: Uint8Array | undefined;
let twig: Uint8Array | undefined;
let leafSeed = 0;

/** @returns Two clipped grass silhouettes and an opaque strip for the
 * clipped hedgerow. Roots run along the bottom, tips curve outwards;
 * different blade lengths, cross-section and pigment break up the edge.
 * Coverage writes depth without giving a stalk its own mesh or collider. */
function leaves(wild = false, sprig = false) {
  const image = new Uint8Array(n * height * 4);
  let rng = 3737;
  const noise = () => {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
    return rng / 4294967296;
  };
  // The two stocked sheets are immutable. Paint straight into the stream:
  // an allocation per adjoining leaf pixel dominates cold worker start.
  function stain(at: number, r: number, g: number, b: number, a = 255) {
    image[at] = r;
    image[at + 1] = g;
    image[at + 2] = b;
    image[at + 3] = a;
  }
  const overlap = wild ? pixels : scrub;
  if (overlap) {
    // Both swatches share the hedge band and two grass tiles. Never alias
    // their transferable outputs or consume the neighbour's flower RNG.
    image.set(overlap.subarray(0, 32 * n * 4));
    for (let y = 32; y < height; y++) {
      image.set(overlap.subarray(y * n * 4, (y * n + 128) * 4), y * n * 4);
      for (let x = 128; x < n; x++) stain((y * n + x) * 4, 202, 216, 182, 0);
    }
    rng = leafSeed;
  } else {
    // Bleed neutral pigment behind transparent tips for clean mip edges.
    for (let i = 0; i < n * height; i++) stain(i * 4, 202, 216, 182, 0);
    // An opaque leaf chip. Its guard rows cover the minified edge as well.
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < n; x++) {
        const value = 154 + 48 * noise() + 11 * Math.sin(x / 3 + Math.sin(y / 2));
        stain(4 * (y * n + x), value - 4, value, value - 13);
      }
    for (let i = 0; i < 250; i++) {
      const x = Math.floor(n * noise()),
        y = Math.floor(32 * noise());
      const tone = 149 + 96 * noise(),
        tilt = noise() * 2 - 1;
      for (let v = -2; v <= 2; v++)
        for (let u = -4; u <= 4; u++) {
          if ((u + tilt * v) ** 2 + 4 * v * v >= 17) continue;
          const value = tone * (v === 0 ? 0.93 : 1);
          stain(4 * (((y + v + 32) % 32) * n + ((x + u + n) % n)), value, value + 8, value - 12);
        }
    }
    for (let tile = 0; tile < 2; tile++) {
      const count = tile === 0 ? 20 : 28;
      for (let j = 0; j < count; j++) {
        const side = noise() * 2 - 1;
        const base = 31.5 + side * (tile === 0 ? 12 : 17);
        const lean = side * (tile === 0 ? 15 : 10);
        const h = Math.floor(87 * (0.44 + 0.56 * noise()) * (1 - 0.32 * Math.abs(side)));
        const tint = 187 + 64 * noise(),
          bow = noise() * 7 - 3.5;
        const girth = 0.72 + 1.1 * noise();
        for (let k = 0; k < h; k++) {
          const t = k / h,
            c = base + lean * t * t + bow * Math.sin(Math.PI * t);
          const r = girth * (1 - 0.9 * t * t);
          for (let x = Math.floor(c - r); x <= Math.ceil(c + r); x++) {
            const cover = Math.min(1, r + 0.55 - Math.abs(x - c));
            if (cover <= 0 || x < 1 || x >= 63) continue;
            const q = 4 * ((127 - k) * n + x + tile * 64);
            if (255 * cover < Number(image[q + 3])) continue;
            const value = Math.min(248, tint * (0.92 + 0.08 * t + 0.04 * noise()));
            stain(q, value, value + 5, value - 19, 255 * cover);
          }
        }
      }
    }
    leafSeed = rng;
  }
  // Two companion planting stocks share the same transparent layer,
  // but differ in inflorescences and leaf form. Paint real silhouettes,
  // never a light, outline, or a precomputed shadow on the soil.
  for (let tile = 0; tile < 2; tile++) {
    function dot(x: number, y: number, r: number, g: number, b: number) {
      x = Math.round(x);
      y = Math.round(y);
      if (x < 1 || x >= 63 || y < 0 || y > 91) return;
      stain(4 * ((127 - y) * n + x + 128 + 64 * tile), r, g, b);
    }
    // Lean shoots are viewed through one another. A whole hedge of 26
    // stems on each of them instead closes every gap into an opaque wall.
    // Conserve both grass tiles and their RNG, including on a mixed page.
    const stems = sprig ? 3 : 26;
    for (let j = 0; j < stems; j++) {
      const offset = sprig ? (j - 1) * 0.79 + (noise() - 0.5) * 0.21 : noise() * 2 - 1;
      const h = sprig ? 81 + noise() * 5 - Math.abs(offset) * 24 :
        (52 + noise() * 33) * (1 - 0.38 * Math.abs(offset));
      const start = 31 + (sprig ? 5 : 12) * offset,
        lean = 15 * offset;
      for (let k = 0; k < h; k++) {
        const t = k / h;
        const x = start + lean * t * t;
        dot(x, k, 120, 151, 65);
        if (k % 8 === 0 && t < 0.88) {
          const sign = noise() < 0.5 ? -1 : 1;
          const tone = 68 + noise() * 68;
          for (let i = 0; i < 8; i++) {
            const w = (tile === 0 ? 1.2 : 2.7) * Math.sin((Math.PI * i) / 8);
            for (let u = -w; u <= w; u++)
              dot(x + sign * i, k + 0.68 * i + u, tone * 0.75, tone + 24, tone * 0.44);
          }
        }
      }
      if (wild) {
        // The wild stocks are woody stems and seed heads, not a repeating
        // garden daisy. Rotate each pair of leaflets about its branch and
        // reduce their diameter towards the end of the spray.
        for (let k = 12; k < h; k += 5) {
          const t = k / h;
          const x = start + lean * t * t;
          const angle = noise() * Math.PI,
            c = Math.cos(angle),
            s = Math.sin(angle);
          const len = (6 + noise() * 7) * (1.28 - 0.36 * t);
          const tone = (128 + noise() * 94) * (0.75 + 0.25 * t);
          for (const sign of [-1, 1])
            for (let i = 0; i < len; i++) {
              const radius = (tile === 0 ? 0.86 : 2.18) * Math.sin((Math.PI * i) / len);
              for (let v = -radius; v <= radius; v += 0.8) {
                dot(
                  x + c * i * sign - v * s,
                  k + i * 0.56 + s * sign * i * 0.34 + v,
                  tone * 0.88,
                  tone + 14,
                  tone * 0.77,
                );
              }
            }
        }
        continue;
      }
      if (noise() < 0.36) continue;
      const tone = 170 + 84 * noise();
      const end = start + lean;
      if (tile === 0) {
        for (let i = 0; i < 12; i++)
          for (let v = -1; v <= 1; v++)
            dot(end + v + Math.sin(i * 3) * 0.5, h + i - 6, tone * 0.82, tone * 0.59, tone);
      } else {
        for (let y = -3; y <= 3; y++)
          for (let x = -3; x <= 3; x++) {
            const d = y * y + x * x;
            if (d <= 10)
              dot(end + x, h + y, tone, d < 3 ? 172 : 0.87 * tone, d < 3 ? 21 : 0.73 * tone);
          }
      }
    }
  }
  return image;
}

/** @param uv - Each fan or flower bed occupies a quarter of the atlas; hedges use its header.
 * @param wild - Substitute volunteers and leafy sprays for the two garden cultivars.
 * Use "sprig" for a single airy twig on a stem, not an entire hedge.
 * @returns A transferable view. Keep the master local: an evicted page
 * must not detach the foliage on a later page in this worker. */
export function foliageMap(uv: number[], wild: boolean | "sprig" = false): GallerySurfaceMap {
  const source = wild === "sprig" ? (twig ??= leaves(true, true)) :
    wild ? (scrub ??= leaves(true)) : (pixels ??= leaves());
  return {
    width: n,
    height,
    rgba: source.slice(),
    uv: new Float32Array(uv),
    alpha: true,
    alphaCutoff: 0.32,
  };
}
