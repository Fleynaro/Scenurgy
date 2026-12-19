import { coversGroveTrail, type groveTrail } from "./grove-path";
import type { Instance, Lod, Surface } from "../contracts";
import { dice } from "../core";
import { foliageMap } from "../core/foliage";
import type { Parcel } from "./frontage";
import type { Kind, Slot } from "./pockets";
import { offset } from "./metric";

/** @param warm - Orchard climate. @param crown - Compact or full tree radius.
 * @returns A common nursery request also used in private back gardens.
 * Adjacent orchards may share actual native models and texture payloads. */
export function orchardTree(warm: boolean, crown: number): Kind {
  return {
    classId: "tree",
    params: {
      height: warm ? 6.8 : 7.3,
      radius: crown,
      depth: 0.87,
      lean: 0,
      windsweep: 0,
      trunkRadius: 0.2,
      crownBase: 0.29,
      rootExposure: 0,
      rootCount: 0,
      bark: 0x685845,
      leafDensity: 0.96,
      foliage: warm ? 0x596f34 : 0x47632a,
    },
  };
}

/** @param warm - Climate of the verge. @returns The native flowering bush
 * shared by the residential lawn and unbuilt garden understorey. */
export function berryBush(warm: boolean): Kind {
  return {
    classId: "shrub",
    params: {
      height: 0.82,
      radius: 0.84,
      depth: 0.79,
      canes: 7,
      forks: 3,
      leaves: 8,
      density: 0.95,
      bladeLength: 156,
      flowers: warm ? 0.12 : 0.33,
      berries: 0,
      lean: 0.04,
      variation: 0.17,
    },
  };
}

/** @param lot - Cleared unoccupied residential station, not a failed lease.
 * @param seed - World address seed. @param rise - Walking grade above soil.
 * @returns A continuous kerb and living trees on undisturbed land. The
 * middle stays a grass clearing: preserve a sightline to the far grove
 * rather than filling every planting bay. No drivable slab under the trees. */
export function spinney(lot: Parcel, seed: number, rise: number): Slot[] {
  const { id, at, yaw, width, depth, context, pavingWidth } = lot;
  const detail = context.urbanDetail ?? 1;
  const roll = (s: string) => dice(seed, id + ":green:" + s);
  const warm = (context.warmth ?? 0.5) >= 0.55;
  const apron = lot.verge + lot.kerbReach;
  const slots: Slot[] = [
    {
      id: id + ":green:walk",
      at: offset(at, yaw, 0, depth / 2 + apron / 2),
      width: pavingWidth,
      depth: apron,
      // One straight return joins the two planted verges. Reuse the
      // ordinary side-return geometry at zero skew; welding a new row
      // of six separately drawn square flags into a single path is waste.
      options: [
        {
          classId: "public-paving",
          params: { width: pavingWidth, depth: apron, rise, side: 1, skew: 0 },
        },
      ],
    },
  ];
  // A tended fruit grove follows rows; a rewilded plot has a taller
  // back border, sparse front, irregular offsets and taller tussocks.
  const rows = roll("stand") < (context.cost ?? 0.5) * 0.78;
  const run = Math.max(2, Math.min(4, Math.floor((depth - 1) / 6.4)));
  const spacing = (depth - 1) / run;
  const span = (width - 3.2) / 2;
  for (const side of [-1, 1])
    for (let j = 0; j < run; j++) {
      const key = String(side) + ":" + String(j);
      const tree = rows
        ? j % 2 === 0 || roll(key + ":tree") < 0.41
        : j === 0 || roll(key + ":tree") < 0.45;
      if (roll(key + ":fill") >= detail * (tree ? 1 : 0.74)) continue;
      const pitch = rows ? 0.025 : 0.18;
      const x = side * (1.6 + span / 2) + span * (roll(key + ":x") - 0.5) * pitch;
      const z = spacing * (j + 0.5 - run / 2 + (roll(key + ":z") - 0.5) * pitch) - 0.5;
      const w = span * (1 - pitch) - 0.16,
        d = spacing * (1 - pitch) - 0.22;
      const options = [berryBush(warm)];
      if (tree) options.unshift(orchardTree(warm, Math.min(w, d) > 6 ? 1.8 : 1.3));
      slots.push({
        id: id + ":green:" + key,
        at: offset(at, yaw, x, z),
        width: w,
        depth: d,
        options,
        streetside: "local",
      });
    }
  return slots;
}

/** @param lot - Surveyed unbuilt lot, with the kerb outside its bounds.
 * @param surface - Real rendered soil elevation, including city relief.
 * @param seed - Permanent district seed. @param lod - Density projection.
 * @returns A single non-colliding set of shaded blade and brush clusters.
 * @param trail - Only the installed native path masks the real plant fans.
 * The same deterministic patch centres survive Mid; Far retains just
 * native canopy. The two grass fans per bed read at oblique street views.
 * Positions are measured at both endpoints, not on a nominal house deck. */
export function rough(lot: Parcel, surface: Surface, seed: number, lod: Lod,
  trail?: NonNullable<ReturnType<typeof groveTrail>>["exclusion"]): Instance | undefined {
  const { id, at, yaw, context, width, depth } = lot;
  const detail = (context.urbanDetail ?? 1) * (1 - (context.snow ?? 0));
  if (lod === 2 || detail <= 0) return;
  const ground = surface.groundAt(at);
  const positions: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  let state = Math.floor(dice(seed, id + ":green:blades") * 4294967296);
  const roll = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const loose = dice(seed, id + ":green:stand") >= (context.cost ?? 0.5) * 0.78;
  const sway = roll() * 6.28;
  const limit = Math.min(368, Math.floor(0.57 * width * depth));
  let bunches = 0;
  for (let j = 0; j < limit; j++) {
    const x = (roll() - 0.5) * (width - 1.5),
      z = (roll() - 0.5) * (depth - 1.7) - 0.1;
    const amplitude = 0.55 + 0.23 * Math.sin(x * 0.8 + sway) + 0.22 * Math.sin(z * 1.24 + x * 0.21);
    const zeta = roll(),
      angle = 6.28 * roll(),
      age = roll(),
      hue = roll();
    if (zeta > detail * (0.42 + amplitude * 0.7) || Math.abs(x) < 1.6) continue;
    if (lod === 1 && j % 2) continue;
    // Taller mixed herbs survive at the outside fences and the back.
    // Keep the open centre and the mouth of the walk short.
    const border = Math.abs(x) > width / 2 - 3 || z < -depth / 2 + 3.2;
    const brush = (loose || border) && amplitude > 0.45 && hue < 0.49;
    const height = (brush ? 0.93 : loose || border ? 0.62 : 0.35) * (0.6 + age * 0.7);
    const span = (brush ? 0.64 : loose || border ? 0.56 : 0.47) * (lod === 1 ? 1.13 : 1);
    const tile = brush ? (hue < 0.19 ? 2 : 3) : hue < 0.6 ? 0 : 1;
    if (trail && coversGroveTrail(trail, offset(at,yaw,x,z), Math.SQRT2 * span)) continue;
    for (let face = 0; face < (lod === 0 ? 2 : 1); face++) {
      const a = angle + face * 1.57,
        ix = positions.length / 3;
      for (const sign of [-1, 1]) {
        const px = x + Math.cos(a) * sign * span,
          pz = z + Math.sin(a) * sign * span;
        const y = surface.groundAt(offset(at, yaw, px, pz)) - ground;
        positions.push(px, y - 0.045, pz, px, y + height, pz);
        normals.push(0, 1, 0, 0, 1, 0);
        colors.push(0.08, 0.13, 0.026, 1, 0.15 + hue * 0.12, 0.3 + age * 0.085, 0.074, 1);
        const u = tile * 0.25 + (sign === -1 ? 0.002 : 0.248);
        uv.push(u, 0.996, u, 0.283);
      }
      indices.push(
        ix,
        ix + 1,
        ix + 2,
        ix + 2,
        ix + 1,
        ix + 3,
        ix + 2,
        ix + 1,
        ix,
        ix + 3,
        ix + 1,
        ix + 2,
      );
    }
    bunches++;
  }
  // A kept plot has a small flowering bank on either side of the
  // entrance. A feral plot only keeps part of it. All the staggered
  // stems, flowers and grass use a single native foliage atlas and draw.
  if (!bunches) return;
  const band = (width - 5.6) / 2;
  for (const sign of [-1, 1]) {
    const height = 0.51 + roll() * 0.25,
      choice = roll() < 0.52 ? 2 : 3;
    const count = Math.ceil(band / 0.23);
    for (let j = 0; j < count; j++) {
      const t = (j + roll()) / count;
      const x = sign * (2.1 + band * t),
        z = depth / 2 - 1.12 + 0.62 * roll();
      const size = height * (0.74 + 0.46 * roll()) * (0.56 + 0.44 * Math.sin(t * Math.PI));
      const chance = roll(),
        angle = roll() * 2.4 - 0.95;
      if (chance > detail * (loose ? 0.52 : 0.98) || (lod === 1 && j % 2)) continue;
      if (trail && coversGroveTrail(trail, offset(at,yaw,x,z), .69)) continue;
      const a = positions.length / 3;
      for (const end of [-1, 1]) {
        const px = x + end * 0.51 * Math.cos(angle),
          pz = z + end * 0.45 * Math.sin(angle);
        const g = surface.groundAt(offset(at, yaw, px, pz)) - ground;
        positions.push(px, g - 0.032, pz, px, g + size, pz);
        normals.push(0, 1, 0, 0, 1, 0);
        colors.push(0.18, 0.28, 0.085, 1, 0.95, 0.94, 0.82, 1);
        const u = choice * 0.25 + (end < 0 ? 0.002 : 0.248);
        uv.push(u, 0.996, u, 0.279);
      }
      indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3, a + 2, a + 1, a, a + 3, a + 1, a + 2);
    }
  }
  return {
    id: id + ":green:rough",
    at: { ...at, y: ground },
    yaw,
    source: lot.source,
    providerId: "generation:garden-grass",
    classId: "grass",
    params: { bunches, habitat: loose ? "copse" : "orchard" },
    context,
    meshes: [
      {
        part: "foliage",
        material: "garden-foliage",
        color: [1, 1, 1],
        roughness: 0.98,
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
