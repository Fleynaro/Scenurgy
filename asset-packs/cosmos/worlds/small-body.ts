import type { GalleryBuilder, GalleryMesh, GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import { cosmosHash, cosmosRelief, type CosmosVec3 as V } from "../geometry";
import { mappedShell, type PrimaryMapWidth } from "./atlas";
import { field, resolvedBands } from "./field";
import { facts, rate } from "./controls";
import { impacts } from "./impacts";
import { frame, mix, pigment, ramp, shade, shell, surface, unit, type Sample } from "./mesh";
import { smallControls, smallPresets, type Small } from "./small-body-controls";
import { plume } from "./trails";

/** @param p - Shape recipe. @param d - Unit ray. @returns Positive radial envelope in reference radii.
 * A contact body is the union of two spheres with centres on X. Solving |r d − c|²=R²
 * yields r=c·d+√((c·d)² + R²−|c|²). Both spheres contain the origin, so selecting the
 * farther root traces exactly one continuous outer surface, not two intersecting meshes.
 * The two hemispheres remain distinguishable through per-triangle ownership. */
function envelope(p: Small, [x, y, z]: V): number {
  if (p.form === "contact") {
    const along = p.neck * x,
      root = Math.sqrt(1 - p.neck * p.neck + along * along);
    return Math.max(root - along, p.secondary * (root + along)) / (1 + p.neck);
  }
  // The Lp unit ball interpolates from a sphere (p=2) to softened rectangular facets.
  const power = 2 + p.angularity * 3;
  const radius =
    (Math.abs(x) ** power + Math.abs(y) ** power + Math.abs(z) ** power) ** (-1 / power);
  // An equatorial ridge changes polar cross-section instead of increasing the unit radius.
  return p.form === "ridge" ? radius * (1 - 0.29 * p.ridge * ramp(0, 0.54, Math.abs(y))) : radius;
}

/** @param p - Nucleus parameters.
 * @param width - Upper bound on resolved paint wavelengths in the near atlas.
 * @returns Reusable sampler shared by ground vertices and boulder anchors.
 * The normalized radial height remains positive under every legal combination. Subtractive
 * impacts operate as a fraction of local bulk rather than a fixed cut through the neck. */
function rock(p: Small, width: PrimaryMapWidth): (d: V) => Sample {
  const matrix = pigment(p.stone),
    mineral = pigment(p.mineral),
    inclusion = pigment(p.inclusion);
  const impact = impacts(p.seed + 471, p.impacts, p.basin, p.impactDepth);
  const fracture = field(p.seed, p.scale),
    dust = field(p.seed + 191, p.scale * 5.1),
    mineralGrain = field(p.seed + 97, p.scale * 12.8);
  // The near map can resolve crushed mineral grains smaller than exposed
  // strata. Use the same geology sequence and contrast knob rather than
  // adding a sharpness filter, directional light or a second material toggle.
  const fines =
    p.lod === "near" && width >= 2048 && p.texture > 0
      ? resolvedBands(p.seed + 97, p.scale * 12.8, width === 4096 ? 320 : 160)
      : undefined;
  return (d) => {
    const [x, y, z] = d;
    const height = fracture(d),
      grain = dust(d);
    const hit = impact(d);
    const radius =
      envelope(p, d) *
      (1 + 0.46 * height * p.irregularity + 0.097 * grain * p.texture + hit.offset);
    // Strata cut across the deformed volume, not the spherical UV grid. Break exposed
    // mineral layers with the same geological scale, but address grain independently.
    const vein =
      p.striation * ramp(0.78, 1, Math.cos(p.strata * (y * radius + 0.14 * height) + 0.31 * grain));
    // Veins follow the intersection of fracture planes with the nucleus.
    // A close-only fine field varies exposed mineral reflectance without
    // perturbing the silhouette or shifting any anchored boulder.
    const chips = p.lod === "near" ? mineralGrain(d) * p.texture : 0;
    const rock = mix(
      matrix,
      mineral,
      ramp(0.05, 0.53, 0.62 * height + 0.48 * grain + 0.26 * chips + 0.07),
    );
    let color = shade(
      mix(rock, inclusion, vein),
      p.albedo * (1 + grain * 0.72 * p.texture + 0.47 * chips) * hit.value,
    );
    if (fines) {
      // Locally exposed grain gives crisp pigment variation at grazing
      // scale without changing the surface normal, strata or impact shape.
      const expose = 0.52 + 0.48 * ramp(0.02, 0.45, grain + vein * 0.24);
      color = shade(color, 1 + 0.67 * p.texture * expose * fines(d));
    }
    const section =
      p.form === "contact"
        ? x < -0.09
          ? "primary"
          : x > 0.09
            ? "secondary"
            : "neck"
        : p.form === "ridge" && Math.abs(y) < 0.17
          ? "ridge"
          : "crust";
    const region = section + "." + (hit.mark || (vein > 0.46 ? "strata" : "matrix"));
    return {
      point: [x * radius, y * radius * p.breadth, z * radius * p.depth],
      color,
      region,
    };
  };
}

/** @param p - Material and population controls. @param sample - Anchoring sampler shared with the main body.
 * @param detached - Orbiting rubble field vs embedded boulders.
 * @returns One opaque draw with an exact slot per rock. The largest admitted array has
 * 42×182 or 84×62 vertices, safely under the 16-bit restart index. Low LOD reduces each
 * individual polyhedron rather than dropping physical identities or changing placements. */
function fragments(p: Small, sample: (d: V) => Sample, detached: boolean): GalleryMesh {
  const count = detached ? p.debrisCount : p.boulderCount,
    base = detached ? "fragments" : "boulders";
  const segments = detached ? rate(p.lod, 20, 10, 6) : rate(p.lod, 12, 8, 6);
  const verts = 2 + segments * (segments / 2 - 1),
    elements = 3 * segments * (segments - 2);
  const positions = new Float32Array(count * verts * 3),
    normals = new Float32Array(count * verts * 3),
    colors = new Float32Array(count * verts * 4),
    indices = new Uint16Array(count * elements),
    surfaces = [];
  const orient = frame(p),
    tint = pigment(p.stone);
  for (let i = 0; i < count; i++) {
    const seed = (p.seed + Math.imul(i, 211) + (detached ? 4481 : 2921)) >>> 0;
    // Irrational azimuth increments avoid exact alignments. Heights are indexed by
    // object, not divided by the population, so appending a rock never moves an old one.
    const a = i * Math.PI * (3 - Math.sqrt(5)) + 0.2 * cosmosHash(seed, 1);
    const y = (2 * cosmosHash(seed, 2) - 1) * (detached ? p.debrisHeight : 1),
      r = Math.sqrt(1 - y * y);
    const direction: V = [Math.cos(a) * r, y, Math.sin(a) * r];
    const size =
      (detached ? p.debrisScale : p.boulderSize) * (0.31 + 0.69 * cosmosHash(seed, 3) ** 2);
    const distance = 2.4 + (p.debrisExtent - 2.4) * cosmosHash(seed, 4);
    const origin = orient(
      detached
        ? [direction[0] * distance, direction[1] * distance, direction[2] * distance]
        : sample(direction).point,
    );
    const part = base + "." + String(i);
    const piece = shell(
      p,
      segments,
      { part, material: "stone" },
      (d) => {
        const n = cosmosRelief(d, seed, 1, 2.6),
          k = size * (1 + 0.48 * n);
        return {
          point: [d[0] * k, d[1] * k * 0.72, d[2] * k * 0.89],
          color: shade(tint, (0.75 + n * 0.5) * p.albedo),
        };
      },
      origin,
    );
    if (!piece.normals || !piece.colors) throw new Error("Missing fragment streams");
    const offset = i * verts,
      index = i * elements;
    positions.set(piece.positions, offset * 3);
    normals.set(piece.normals, offset * 3);
    colors.set(piece.colors, offset * 4);
    let j = index;
    for (const local of piece.indices) indices[j++] = local + offset;
    surfaces.push(surface(part, index, elements));
  }
  return {
    part: base,
    material: "stone",
    color: [1, 1, 1],
    roughness: p.roughness,
    metallic: p.metal,
    positions,
    normals,
    colors,
    indices,
    surfaces,
  };
}

/** Monolithic and bilobate small bodies, rubble populations and optional static optical tails. */
class SmallBodyBuilder implements GalleryBuilder {
  readonly id = "small-body";
  readonly name = "Asteroids and comets";
  readonly category = "Cosmos";
  readonly description = "Layered rock, contact nuclei, boulders, splinters and split comet tails.";
  readonly tags = ["asteroid", "comet", "dwarf", "ice", "debris", "rubble", "contact binary"];
  readonly fields = smallControls.fields;
  readonly presets = smallPresets;

  /** @param values - Complete admitted recipe. @returns The regular map budget,
   * used unchanged for system composition as well as the standard preview. */
  build(values: GalleryValues): GalleryModel {
    return this.buildMapped(values, 1024);
  }

  /** @param values - The same complete builder recipe.
   * @param width - Admitted independent source resolution for a near preview.
   * @returns Independently seed-addressed surfaces with unchanged geometry and SI metadata. */
  buildMapped(values: GalleryValues, width: PrimaryMapWidth): GalleryModel {
    const p = smallControls.read(values),
      sample = rock(p, width);
    const meshes = [
      mappedShell(
        p,
        rate(p.lod, 176, 56, 26),
        {
          part: "nucleus",
          material: "regolith",
          roughness: p.roughness,
          metallic: p.metal,
        },
        sample,
        { width },
      ),
    ];
    if (p.boulderCount) meshes.push(fragments(p, sample, false));
    if (p.debrisCount) meshes.push(fragments(p, sample, true));
    if (p.coma) {
      const tint = pigment(p.comaTint);
      const coma = shell(
        p,
        rate(p.lod, 60, 26, 16),
        { part: "coma", material: "volatile-halo", opacity: p.coma },
        (d) => {
          const n = cosmosRelief(d, p.seed + 95, 1, 3.8),
            r = 1.21 + 0.19 * n;
          return {
            point: [d[0] * r, d[1] * r, d[2] * r],
            color: tint,
            alpha: unit(0.25 + 0.37 * n),
          };
        },
      );
      meshes.push({ ...coma, unlit: true });
    }
    if (p.activity && p.ionLength) meshes.push(plume(p, true));
    if (p.activity && p.dustLength) meshes.push(plume(p, false));
    return {
      presentation: "space",
      facts: {
        ...facts(p),
        boulders: p.boulderCount,
        fragments: p.debrisCount,
      },
      meshes,
    };
  }
}
export const smallBody = new SmallBodyBuilder();
