import type { Instance, Lod } from "../contracts";
import { dice } from "../core";
import { foliageMap } from "../core/foliage";
import type { Parcel } from "./frontage";
import { garden, type Plot } from "./garden";
import { footingLayout } from "./parcel-ground";

/**
 * @param lot - Signed civic parcel; not a second planning/occupancy pass.
 * @param paving - Native, ungraded slab including the pedestrian apron.
 * @param seed - World seed, independent of crop, page and camera.
 * @param lod - Keep the same crowns and primary fans at Mid; no Far draw.
 * @param soil - Retained foundation soil or signed planting plots in paving coordinates.
 * @param support - Front gardens root on the installed raised bed, unlike rear soil.
 * @param drifts - Narrow offsets in the certified median or station lawn, not independent plots.
 * @returns A single non-blocking understorey on physical lawn tiles. Never
 * combine this geometry with the pavement used for foot and tyre support.
 */
export function courtPlanting(
  lot: Parcel,
  paving: Instance,
  seed: number,
  lod: Lod,
  soil?: readonly Plot[],
  drifts?: readonly Plot[],
  support?: "entry",
  exclusion?: (x:number,z:number,radius:number)=>boolean,
): Instance | undefined {
  const p = paving.params,
    c = paving.context ?? lot.context;
  const frontage = support === "entry" && !!soil && p?.layout === "slab-court";
  const station = !!drifts && p?.layout === "verge" && paving.id.startsWith(lot.id + ":lawn:");
  const wing = soil && (paving.id === lot.id + ":panel-court:walk" ||
    paving.id === lot.id + ":corner-court:walk");
  if (
    lod === 2 ||
    lot.bench ||
    !p ||
    (!station && !wing && paving.id !== lot.id + (p.layout === footingLayout ? ":footing" : ":paving")) ||
    paving.providerId !== "base.public-paving" ||
    c.region !== "russia" ||
    (c.era !== undefined && c.era !== "modern") ||
    c.density === 0 ||
    lot.context.density === 0
  )
    return;
  const { width, depth, rise } = p;
  const apron = soil || station ? 0 : p.apron;
  if (
    typeof width !== "number" ||
    typeof depth !== "number" ||
    typeof apron !== "number" ||
    typeof rise !== "number"
  )
    return;
  const detail = Math.min(c.urbanDetail ?? 1, lot.context.urbanDetail ?? 1) *
    (station || frontage ? Math.min(c.plantCover ?? 1, lot.context.plantCover ?? 1) : 1);
  const snow = Math.max(c.snow ?? 0, lot.context.snow ?? 0);
  const winter = Math.max(c.winter ?? 0, lot.context.winter ?? 0);
  const vigour = detail * (1 - snow / 0.65) * (1 - winter / 0.8);
  if (detail <= 0 || snow >= 0.65 || winter >= 0.8) return;

  const positions: number[] = [],
    normals: number[] = [],
    colors: number[] = [];
  const uv: number[] = [],
    indices: number[] = [];
  const strip = wing || drifts || frontage;
  const beds = soil ?? drifts ?? (p.layout === "play" || p.layout === "square"
    ? garden(p.layout, width, depth - apron) : []);
  if (!beds.length) return;
  const key = (station ? paving.id : lot.id) + (frontage ? ":front-brush:" : ":brush:");
  const civic = p.layout === "square";
  const managed =
    0.48 * (c.cost ?? 0.45) +
    0.22 * (c.centrality ?? lot.centerScore) +
    0.3 * dice(seed, lot.corridor + ":gardener");
  // Stair courts are surveyed on top of the physical raised slab,
  // unlike the garden in the retained soil behind a house.
  const base = (soil && !frontage ? 0 : rise) - 0.008;
  let shrubs = 0,
    fans = 0,
    patches = 0;
  // One meshed crown has an irregular shoulder and a soft incline to the
  // tip. Both tiers share its silhouette, including an opaque overhead
  // surface; an exclusively vertical alpha card vanishes from above.
  function crown(x: number, z: number, radius: number, height: number, phase: number, hue: number) {
    if(exclusion?.(x,z,radius))return;
    const first = positions.length / 3,
      sides = 8;
    const r = 0.063 + 0.1 * hue,
      g = 0.184 + 0.094 * hue,
      b = 0.047 + 0.018 * hue;
    for (let i = 0; i < sides; i++) {
      const angle = (i * Math.PI * 2) / sides + phase;
      const dx = Math.cos(angle),
        dz = Math.sin(angle);
      const wobble = drifts ? 0.15 : 0.09;
      const width = radius * ((drifts ? 0.85 : 0.91) + wobble * Math.sin(3 * angle + phase));
      const h = height * (0.66 + (drifts ? 0.22 : 0.14) * Math.cos(5 * angle - phase));
      positions.push(
        x + dx * width * 0.78,
        base,
        z + dz * width * 0.78,
        x + dx * width,
        base + h,
        z + dz * width,
      );
      normals.push(dx, 0, dz, dx * 0.8, 0.6, dz * 0.8);
      // Only the header of the shared foliage atlas contains opaque chips.
      // Use a roughly square swatch on the low drift lobes; stretching
      // the full width of this shallow band reads as upright streaks.
      const u = 0.5 + dx * (drifts ? 0.065 : 0.31);
      uv.push(u, 0.028, u, 0.128 + dz * (drifts ? 0.096 : 0.071));
      const leaf = 1 + 0.15 * Math.cos(angle * 3);
      colors.push(r, g, b, 1, r * leaf, g * leaf, b * leaf, 1);
      const a = first + i * 2,
        next = first + ((i + 1) % sides) * 2;
      indices.push(a, a + 1, next, next, a + 1, next + 1, a + 1, first + 2 * sides, next + 1);
    }
    positions.push(x, base + height, z);
    normals.push(0, 1, 0);
    uv.push(0.5, 0.128);
    colors.push(r * 1.05, g * 1.05, b, 1);
    shrubs++;
  }

  for (const [index, bed] of beds.entries()) {
    // Edge cells carry fences. Inside a lawn the tree sockets run down
    // the long axis, so keep the woody border to one side of that line.
    if (
      bed.use !== "lawn" ||
      (!soil && !paving.meshes.some((m) =>
        m.material === "garden-soil" && m.part === (station ? "lawn" : "lawn" + String(drifts ? 4 : index))))
    )
      continue;
    const along = bed.width > bed.depth;
    const run = along ? bed.width : bed.depth;
    const span = along ? bed.depth : bed.width;
    if (span < (wing ? 1.21 : 1.35) || run < (wing ? 2.65 : 3.6)) continue;
    let state = Math.floor(dice(seed, key + String(index)) * 4294967296);
    const roll = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    const across = along ? bed.z : bed.x;
    const side = (across === 0 ? 1 : Math.sign(across)) * (roll() < 0.76 ? 1 : -1);
    // Stair strips and median drifts exclude the tree sockets. Even at peak,
    // 0.32 × 1.18 of the short axis fits inside its planted half-width.
    const reach = strip ? Math.min(1.22, span * 0.32) : Math.min(1.52, (span / 2 - 0.61) * 0.42);
    const centre = strip ? 0 : 0.4 + (span / 2 - 0.61) * 0.5;
    const length = Math.min(12, run * (0.46 + roll() * 0.42));
    const start = (run - length) * (roll() - 0.5);
    const phase = roll() * Math.PI * 2;
    const full = (strip || span > 2.9) && roll() < vigour * (civic ? 0.9 : 1.3);
    const hue = 0.13 + 0.62 * roll();
    const height = (0.81 + 0.82 * roll()) * (1.06 - 0.28 * managed) * (1 - 0.62 * snow);
    const lobes = Math.min(6, Math.ceil(length / Math.max(1.35, reach * 1.33)));
    const project = (u: number, v: number) => ({
      x: bed.x + (along ? u : v),
      z: bed.z - apron / 2 + (along ? v : u),
    });
    // A meander shared by the shrub lobes and a wider drift of grass.
    // Leave a central gap and vary the ends instead of tracing the lot.
    const spine = (t: number) => side * (centre + reach * 0.18 * Math.sin(phase + t * 5.2));
    if (full) {
      patches++;
      for (let i = 0; i < lobes; i++) {
        if (drifts || (frontage && bed.depth > bed.width / 2)) {
          // A low thicket, not a row of topiary. Irregular satellites
          // overlap the largest lobe. Reserve 2.10 radii at either end,
          // and (0.65+0.84)*0.32 < 0.48 of the width on either side.
          const scale = Math.min(reach, (length - 0.24) / 4.2);
          const theta = phase + i * 2.4 + (roll() - 0.5) * 0.55;
          const spread = roll();
          const u = i ? scale * Math.sin(theta) * (0.71 + 0.51 * spread) : 0;
          const v = i ? scale * Math.cos(theta) * (0.43 + 0.22 * spread) : 0;
          const radius = scale * (i ? 0.54 + 0.3 * spread : 1.09);
          const size = Math.min(height, radius * 1.39) *
            (i ? 0.51 + roll() * 0.5 : 0.96 + roll() * 0.17);
          const at = project(start + u, side * v);
          crown(at.x, at.z, radius, size, roll() * 6.28, hue * 0.78 + 0.45 * roll());
          continue;
        }
        const t = (i + 0.27 + 0.46 * roll()) / lobes;
        const u = start + (t - 0.5) * length;
        const radius = Math.min(run / 2 - 0.13 - Math.abs(u), reach * (0.69 + roll() * 0.31));
        const at = project(u, spine(t));
        const size =
          Math.min(height, 1.54 * radius) *
          (0.58 + 0.44 * Math.sin(t * Math.PI)) *
          (0.76 + 0.38 * roll());
        crown(at.x, at.z, radius, size, roll() * 6.28, hue + 0.23 * roll());
      }
    }
    // At most 28 primary fans per bed. Tufts spill beyond each clump;
    // trim by the support radius, never by clamping roots into a row.
    const count = Math.min(56, Math.ceil(run * span * (wing ? 3.3 : frontage ? 2.35 : 0.88)));
    for (let i = 0; i < count; i++) {
      const t = roll(),
        lateral = roll(),
        maturity = roll(),
        chance = roll();
      const angle = roll() * 6.28,
        dye = roll();
      if (chance > vigour || (lod === 1 && i % 2)) continue;
      const u = i % 3 ? start + (t - 0.5) * length : (t - 0.5) * run;
      const v = strip ? (lateral - 0.5) * (span - 0.63) : i % 3 ? spine(t) - side * reach * (0.57 + lateral * 1.29) : (lateral - 0.5) * span;
      const tall = i % 3 && maturity > managed * 0.69;
      const h = (tall ? 0.23 + 0.29 * maturity : 0.079 + 0.13 * maturity) * (1 - 0.59 * snow);
      const half = tall ? 0.29 + 0.13 * dye : 0.18 + 0.11 * dye;
      if (Math.abs(u) + half > run / 2 - 0.11 || Math.abs(v) + half > span / 2 - 0.11) continue;
      const at = project(u, v);
      if(exclusion?.(at.x,at.z,half))continue;
      const flower = tall && managed > 0.42 && dye < 0.23;
      const tile = (flower ? 0.5 : 0) + (maturity > 0.5 ? 0.25 : 0);
      const r = flower ? 0.84 : 0.1 + 0.041 * dye;
      const g = flower ? 0.87 : 0.202 + 0.102 * dye;
      const b = flower ? 0.81 : 0.047;
      const j = positions.length / 3;
      for (const sign of [-1, 1]) {
        const x = at.x + sign * half * Math.cos(angle);
        const z = at.z + sign * half * Math.sin(angle);
        positions.push(x, base, z, x, base + h, z);
        normals.push(0, 1, 0, 0, 1, 0);
        colors.push(r, g, b, 1, r, g, b, 1);
        const s = tile + (sign < 0 ? 0.002 : 0.248);
        uv.push(s, 0.996, s, 0.286);
      }
      indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3, j + 2, j + 1, j, j + 3, j + 1, j + 2);
      fans++;
    }
  }
  if (!positions.length) return;
  return {
    id: frontage ? lot.id + ":front-garden" : wing || station ? paving.id + "-beds" :
      lot.id + (soil ? ":foundation-garden" : ":court-planting"),
    classId: "grass",
    providerId: frontage ? "generation:front-garden" : station ? "generation:station-garden" :
      wing ? "generation:panel-garden" : soil ? "generation:foundation-garden" : "generation:court-planting",
    source: lot.source,
    at: paving.at,
    yaw: paving.yaw,
    context: c,
    params: { shrubs, fans, patches },
    meshes: [
      {
        part: "understorey",
        material: "garden-foliage",
        color: [1, 1, 1],
        roughness: 0.94,
        frontFacesOnly: true,
        positions: new Float32Array(positions),
        normals: new Float32Array(normals),
        colors: new Float32Array(colors),
        indices: new Uint16Array(indices),
        surfaceMap: foliageMap(uv),
      },
    ],
  };
}
