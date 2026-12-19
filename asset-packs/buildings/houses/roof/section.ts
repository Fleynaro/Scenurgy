import type { House } from "../parameters";

/** @param p - Decoded house dimensions and independent style controls.
 * @returns The shared deck cross-section, in local metres. The wall
 * half-spans extend to eave (x,z), and ridge endpoints are ±(rx,rz).
 * A point hip has both at zero. For pitched roofs the exposed deck skin
 * sits one vertical gauge above each supporting elevation.
 *
 * This pure section supplies both the builder and cheap urban silhouette.
 * No survey pass, renderer object or resident atlas is needed in Horizon. */
export function houseRoofSection(p: House) {
  const base = p.plinth + p.floors * p.storeyHeight;
  // Choose a topology only once. Independent material and section scores below can still
  // put a standing seam on a timber gable or a heavy wood cornice on a flat parapet.
  const modern = Math.max(p.modern, p.scifi, p.industrial * 0.85);
  const hip = Math.max(p.japanese, p.mediterranean, p.classical * 0.9);
  const steep = Math.max(p.medieval, p.gothic, p.russian * 0.75, p.alpine * 0.6);
  const pitched = Math.max(0.25, p.russian, p.alpine, steep);
  const form =
    p.roof !== "auto"
      ? p.roof
      : modern > Math.max(hip, pitched)
        ? "flat"
        : hip > pitched
          ? "hip"
          : "gable";
  const trim = modern > 0.5 ? "trim" : "beam";
  const x = p.width / 2 + p.overhang;
  const z = p.depth / 2 + p.overhang;
  if (form === "flat") return { form, x, z, base, trim } as const;

  // A unit pitch dial spans 30 degrees. Contemporary and low tile roofs lose up to six
  // degrees, steep timber and Gothic roofs gain up to twelve. Even the shallowest 13°
  // section has over one metre of headroom at the centre of the narrowest gable.
  const degrees = Math.max(13, 12 + 30 * p.pitch + 12 * steep - 6 * Math.max(modern, hip));
  const k = Math.tan((degrees * Math.PI) / 180);
  // A hip is the lower envelope of four planes. Offset each eave inward by the shorter
  // half-span until opposite faces meet. Collapse a ridge shorter than a 16 cm cap into
  // a pyramid, varying the two pitches slightly so there are no Float32 sliver faces.
  const hipped = form === "hip";
  const run = hipped ? Math.min(x, z) : x;
  const rise = run * k;
  const rx = hipped && x - run > 0.08 ? x - run : 0;
  const rz = hipped ? (z - run > 0.08 ? z - run : 0) : z;
  // Limit eave drop for top-storey openings. Extra rise under a deep projection becomes
  // a raised wall plate, never a reduction in the director's requested overhang.
  const eave = base + 0.075 - Math.min(0.18, p.overhang * k);
  const peak = eave + rise;
  const gauge = 0.145; // Vertical deck thickness. A common value closes all mitered joints.
  return { form, x, z, base, trim, k, hipped, rise, rx, rz, eave, peak, gauge } as const;
}
