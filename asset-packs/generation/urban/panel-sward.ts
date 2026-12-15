import type { Instance, Lod } from "../contracts";
import { dice } from "../core";
import { foliageMap } from "../core/foliage";
import type { Parcel } from "./frontage";
import { offset, relative } from "./metric";
import { panelTiles } from "./panel";
import type { Slot } from "./pockets";

// Sixty-four two-card fans at Near, forty-eight single cards at Mid.
// All fans in one court share one draw and the existing per-page alpha sheet.
const cap = 64;
const inset = 0.29;

// Static cover stations in the actual planted bed: vary the leading pair
// by width, keeping breaks and some mown ground between groups.
const banks = [
  { u: 0.14, v: 0.19, reach: 0.87 },
  { u: 0.39, v: 0.32, reach: 0.71 },
  { u: 0.66, v: 0.21, reach: 0.92 },
  { u: 0.87, v: 0.36, reach: 0.76 },
] as const;

export function panelBanks(span: number) {
  return span >= 9.2 ? banks : span >= 5.1 ? [banks[0], banks[2], banks[3]]
    : span >= 3.3 ? [banks[0], banks[2]] : [banks[1]];
}

export function panelBankU(u: number, bedCentreX: number) {
  return bedCentreX > 0 ? 1 - u : u;
}

/** Add only shallow non-colliding blades on the actual installed native
 * grass courses. The model's door path, kerb and seating remain the only
 * changing-height/drawable support on the approach. No coverage is mixed
 * into the real pavement mesh, and no shadow or nighttime glow is baked. */
export function panelSward(
  lot: Parcel, paving: Instance, slots: readonly Slot[], lamp: Instance | undefined,
  seed: number, lod: Lod,
): Instance | undefined {
  const c = paving.context ?? lot.context;
  const p = paving.params;
  const detail = Math.min(c.urbanDetail ?? 1, lot.context.urbanDetail ?? 1);
  const snow = Math.max(c.snow ?? 0, lot.context.snow ?? 0);
  const winter = Math.max(c.winter ?? 0, lot.context.winter ?? 0);
  if (lod === 2 || detail <= 0 || snow >= 0.65 || winter >= 0.8 || lot.bench ||
      c.region !== "russia" || (c.era !== undefined && c.era !== "modern") ||
      c.density === 0 || lot.context.density === 0 || paving.id !== lot.id + ":paving" ||
      paving.providerId !== "base.public-paving" || p?.layout !== "slab-court") return;
  const { width, depth, apron, garden, axes, rise } = p;
  if (typeof width !== "number" || typeof depth !== "number" || typeof apron !== "number" ||
      typeof garden !== "number" || typeof axes !== "number" || typeof rise !== "number") return;
  const tiles = panelTiles(width, depth, apron, garden, axes);
  if (!tiles) return;
  const lawn = tiles.filter((t) => t.use === "grass" && Math.min(t.width, t.depth) >= 0.63);
  const occupied = slots.filter((s) => s.id !== paving.id && s.id !== lot.id);
  const area = (t: typeof lawn[number]) => (t.width - 2 * inset) * (t.depth - 2 * inset);
  const total = lawn.reduce((n, t) => n + area(t), 0);
  if (total <= 0) return;
  const positions: number[] = [], normals: number[] = [], rgb: number[] = [];
  const uv: number[] = [], indices: number[] = [];
  const salt = lot.id + ":panel-sward";
  const climate = c.warmth ?? 0.46;
  const wear = 1 - (c.cost ?? 0.42);
  const growth = detail * (1 - snow / 0.65) * (1 - winter * 0.68);
  let fans = 0, cards = 0;
  for (const bed of lawn) {
    const length = bed.width - 2 * inset, breadth = bed.depth - 2 * inset;
    const share = Math.min(Math.floor(cap * area(bed) / total), Math.ceil(area(bed) * 2.15));
    if (!share) continue;
    const banks = panelBanks(bed.width);
    let state = Math.floor(dice(seed, salt + ":" + bed.id) * 4294967296) || 1;
    const random = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    for (let i = 0; i < share; i++) {
      const bank = banks[i % banks.length];
      if (!bank) continue;
      const n = Math.floor(i / banks.length);
      const a = random(), b = random(), plant = random();
      const direction = random(), tint = random(), maturity = random();
      const reach = Math.min(bed.width * 0.086, bank.reach);
      const scatter = (v: number) => Math.sign(v - 0.5) * Math.abs(v * 2 - 1) ** 1.65;
      const centreX = (panelBankU(bank.u, bed.x) - 0.5) * length;
      const centreZ = (bank.v - 0.5) * breadth;
      const bx = Math.max(-length / 2, Math.min(length / 2, centreX + reach * scatter(a)));
      const bz = Math.max(-breadth / 2, Math.min(breadth / 2, centreZ + Math.min(0.66, breadth * 0.16) * scatter(b)));
      const x = bed.x + bx, z = bed.z + bz;
      // Keep small broken pockets, not a low uniform row. Mid retains
      // both height scales and the same anchor groups as the near mesh.
      const fringe = (n + Math.floor(tint * 5)) % 5 > 1;
      if (plant > growth * (fringe ? 0.81 : 1.15) ||
          (lod === 1 && (n % 5 === 4 || cards >= 48))) continue;
      const blade = (fringe ? 0.074 + 0.08 * maturity : 0.132 + 0.064 * maturity + 0.035 * wear) *
        (1 - 0.58 * snow);
      // These multipliers are linear (Babylon receives vertex colours
      // unchanged). The atlas is sRGB; avoid bright unconverted yellows.
      const tintR = 0.073 + 0.022 * tint + 0.009 * climate;
      const tintG = 0.141 + 0.049 * tint + 0.019 * climate;
      const tintB = 0.034 + 0.016 * tint;
      const span = fringe ? 0.13 + 0.061 * maturity : 0.17 + 0.062 * maturity;
      const world = offset(paving.at, paving.yaw, x, z);
      // Every card's endpoints are within 'span' of its root. Apply the
      // layer's occupied guard to the centre with that geometric allowance.
      if (occupied.some((s) => {
        const q = relative(s.at, lot.yaw, world);
        return Math.abs(q.x) < s.width / 2 + 0.13 + span &&
          Math.abs(q.z) < s.depth / 2 + 0.13 + span;
      }) || (lamp && Math.hypot(lamp.at.x - world.x, lamp.at.z - world.z) < 0.42 + span)) continue;
      const stock = tint > 0.42 ? 0.25 : 0;
      for (let face = 0; face < (lod === 0 ? 2 : 1); face++) {
        const angle = direction * Math.PI * 2 + face * Math.PI / 2;
        const dx = Math.cos(angle), dz = Math.sin(angle);
        const start = positions.length / 3;
        for (const end of [-1, 1] as const) {
          const px = x + end * dx * span, pz = z + end * dz * span;
          // Let the leaves touch the bed, without putting a dark strip
          // through its surface. Both sides share the same upward normal.
          const base = rise - 0.004;
          positions.push(px, base, pz, px, base + blade, pz);
          normals.push(0, 1, 0, 0, 1, 0);
          rgb.push(tintR * 0.89, tintG * 0.89, tintB * 0.89, 1, tintR, tintG, tintB, 1);
          const u = stock + (end < 0 ? 0.002 : 0.248);
          uv.push(u, 0.996, u, 0.286);
        }
        indices.push(start, start + 1, start + 2, start + 2, start + 1, start + 3,
          start + 2, start + 1, start, start + 3, start + 1, start + 2);
        cards++;
      }
      fans++;
    }
  }
  if (!fans) return;
  return {
    id: lot.id + ":panel-sward",
    classId: "grass", providerId: "generation:panel-sward", source: lot.source,
    at: paving.at, yaw: paving.yaw, context: c, params: { fans, cards },
    meshes: [{
      part: "grass-blades", material: "garden-foliage", frontFacesOnly: true,
      color: [1, 1, 1], roughness: 0.94,
      positions: new Float32Array(positions), normals: new Float32Array(normals),
      colors: new Float32Array(rgb), indices: new Uint16Array(indices),
      surfaceMap: foliageMap(uv),
    }],
  };
}
