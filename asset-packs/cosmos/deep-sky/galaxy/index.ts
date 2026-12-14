import type { GalleryBuilder, GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import { cosmosHash, createCosmosGalaxy } from "../../geometry";
import type { CosmosVec3 } from "../../geometry";
import { levels } from "../controls";
import { linear, mix, OpticalField, resolvedPeaks, turn } from "../optics";
import { galaxy, galaxyPresets } from "./parameters";

/** Independent population geometry for diffuse galaxies; only public gallery buffers
 * leave the worker. Changing the editor radius changes the declared light-year scale,
 * never the normalized fit, particle count or seed. */
export class GalaxyBuilder implements GalleryBuilder {
  /** Stable identity used by the composer. */ readonly id = "galaxy";
  /** Editor display name. */ readonly name = "Galaxy";
  /** Human and prompt-readable scope. */ readonly description =
    "Spiral disks, stellar bars, spheroids, tidal remnants and collisional rings with individually owned arms and clusters.";
  /** Editor family. */ readonly category = "Deep sky";
  /** Search aliases, not generation rules. */ readonly tags = [
    "galaxies",
    "spiral",
    "elliptical",
    "starburst",
    "globular",
    "dust",
  ];
  /** Higher-cost turntables require an explicit user request. */ readonly heavy = true;
  /** Ordered field domains. */ readonly fields = galaxy.fields;
  /** Fully specified reproducible examples. */ readonly presets = galaxyPresets;

  /** @param values - Complete editor or composer draft. @returns Multi-population display geometry.
   * The raw kernel seeds the three-dimensional distribution. Optical layers follow the
   * same sample addresses and survive changes to unrelated settings. */
  build(values: GalleryValues): GalleryModel {
    const p = galaxy.read(values);
    const lod = levels[p.lod];
    const cloud = createCosmosGalaxy({
      count: p.samples,
      seed: p.seed,
      lod,
      radius: 1,
      thickness: p.thickness,
      arms: p.armCount,
      tightness: p.armTightness,
      bulge: p.bulgeScale,
      // Optical extinction below must not edit stellar coordinates; give the kernel
      // an independent fixed minimum band width before adding authored scatter.
      dust: 0,
      morphology: p.morphology,
      barLength: p.barLength,
    });
    const n = cloud.sizes.length;
    // Statistical tracer coverage is proportional to N*r². The inverse-square-root
    // correction partially compensates fewer samples, while the exponent below 1/2
    // avoids huge single diamonds on the far level. Fixed-size nuclei are independent.
    const blur = (11200 / n) ** 0.4;
    // Do not turn individual stars into haze at coarse LODs. Only their
    // diffuse background tracks the full coverage compensation above.
    const spark = p.starSize * Math.sqrt(blur),
      peaks = resolvedPeaks(cloud.sizes);
    const field = new OpticalField(),
      old = linear(p.coreTint),
      young = linear(p.diskTint);
    const dust = linear(p.dustTint),
      gas = linear(p.gasTint);
    const random = (i: number, key: number) => cosmosHash(p.seed, i, key);
    const sign = p.handedness === "positive" ? 1 : -1;
    const isSpiral = p.morphology === "spiral" || p.morphology === "barred-spiral";
    const spheroid = p.morphology === "dwarf" || p.morphology === "elliptical";

    // Use a continuous density texture in body space, not an independent coin toss
    // for each pixel. The three incommensurate scales produce cloud complexes
    // with finer structure without introducing an angular seam at ±π.
    const phase = turn * random(0, 90);
    for (let i = 0; i < n; i++) {
      const x = cloud.positions[i * 3] ?? 0,
        y = cloud.positions[i * 3 + 1] ?? 0,
        z = cloud.positions[i * 3 + 2] ?? 0;
      const planar = Math.hypot(x, z);
      const onBar = p.morphology === "barred-spiral" && planar < p.barLength / 2;
      const arm = isSpiral && !onBar && random(i, 91) < p.armContrast;
      // Channel 2 is the kernel's arm address. The identity is independent of how
      // many bright samples happen to survive a lower LOD or density cut.
      const band = onBar
        ? "bar"
        : arm
          ? "arm-" + String(1 + Math.floor(random(i, 2) * p.armCount))
          : spheroid
            ? "spheroid"
            : "disk";
      const sourceAngle = Math.atan2(z, x);
      let theta = sourceAngle;
      if (arm) {
        // The kernel winds by 1.2–8.7 radians per unit radius. At a finite bar
        // shift the spiral origin to the tips so arms do not start in empty space.
        const origin = p.morphology === "barred-spiral" ? p.barLength / 2 : 0;
        // Ease the angular derivative out of the bar: the first sixth of the
        // outer disk transitions from a radial tangent to the full winding rate.
        const shoulder = origin > 0 ? Math.exp(-Math.max(0, planar - origin) * 6) : 0;
        theta -= (origin + shoulder * (planar - origin)) * (1.2 + 7.5 * p.armTightness);
        theta += p.armWidth * (random(i, 92) + random(i, 93) - 1);
      } else if (isSpiral && !onBar) theta = turn * random(i, 94);
      theta *= sign;
      const shear = Math.sin(theta + phase) * p.asymmetry;
      // The kernel's dwarf family occupies 0.28 of the parent survey radius.
      // Reframe to the dwarf's own physical reference radius for composition.
      const scale = spheroid && p.morphology === "dwarf" ? 1 / 0.28 : 1;
      const raw = spheroid ? Math.hypot(planar, y) * scale : planar;
      const radius = planar * scale * (0.92 + 0.22 * shear);
      const xx = Math.cos(theta) * radius;
      const zz =
        (onBar ? (random(i, 95) + random(i, 96) - 1) * p.barWidth : Math.sin(theta) * radius) *
        p.axisRatio;
      const yy = (spheroid ? (y * scale * p.thickness) / 0.72 : y) + 0.27 * p.warp * xx * raw;
      const tidal = p.morphology === "irregular" ? p.asymmetry : 0;
      // A smooth tidal bend cannot break the underlying density into disconnected
      // random noise. Asymmetry zero restores the unwarped ellipsoid or disk.
      const at: CosmosVec3 = [
        xx + tidal * 0.24 * Math.sin(5 * zz + phase),
        yy,
        zz + tidal * 0.21 * Math.sin(4 * xx),
      ];
      const texture =
        Math.sin(8 * xx + phase + Math.sin(12 * zz)) * Math.cos(11 * zz + 0.9 * Math.cos(xx * 19)) +
        0.46 * Math.sin(37 * xx - 19 * zz) +
        0.24 * Math.cos(82 * zz + 13 * xx);
      const patch = Math.max(0.035, 1 + p.patchiness * texture * (tidal > 0 ? 1.25 : 0.75));
      // Exponential decline plus a soft outer taper avoids the abrupt hard edge
      // of a uniform sphere. A collision wave intentionally rings at large radius.
      const falloff =
        p.morphology === "ring"
          ? 1
          : Math.exp(-raw * p.concentration * 2.7) * Math.min(1, Math.max(0.08, (1.1 - raw) * 3));
      // Uneven gas supply produces broad azimuthal gaps and alternating old
      // and young knots along a propagating front. Multiple integer harmonics
      // keep the field continuous when the azimuth crosses its branch cut.
      const wave =
        Math.sin(3 * theta + phase) +
        0.65 * Math.cos(7 * theta + phase) +
        0.46 * Math.sin(15 * theta + raw * 8);
      const front =
        p.morphology === "ring" ? Math.max(0.014, 0.35 + 0.51 * p.patchiness * wave) : 1;
      const density = patch * falloff * front * (onBar ? 0.46 : 1);
      const size = cloud.sizes[i] ?? 0;
      const blue =
        p.youngFraction * (onBar ? 0.2 : Math.min(1, 0.15 + raw * 1.5)) * Math.min(1, 0.42 + front);
      const rgb = mix(old, young, blue);
      const colour = mix(rgb, [1, 1, 1], Math.min(0.85, 0.28 * size));
      // Diffuse unresolved stellar background. Narrow, brighter points and
      // hydrogen knots follow the same density but have different spread.
      if (i % 2 === 0)
        field.add(
          "starlight",
          band,
          at,
          (0.052 + 0.047 * random(i, 98)) * blur,
          rgb,
          0.27 * density,
        );
      if (i % 3 === 0 && !onBar && p.dustLaneDensity > 0) {
        const lead = (sign * p.laneOffset * turn) / 360;
        const dx = xx * Math.cos(lead) - zz * Math.sin(lead),
          dz = xx * Math.sin(lead) + zz * Math.cos(lead);
        // Offset the dust ridge ahead of the arm. A thinner vertical profile
        // gives an optically darker equatorial lane on edge-on views.
        field.add(
          "dust",
          band + ".lane",
          [dx, yy * 0.45, dz],
          0.041 * blur,
          dust,
          0.62 * p.dustLaneDensity * patch,
        );
      }
      if (i % 4 === 0 && random(i, 99) < p.nebulaDensity * 0.68 && !onBar)
        field.add(
          "hydrogen",
          band + ".hii",
          at,
          (0.008 + size * 0.011) * Math.sqrt(blur),
          gas,
          1.15 * density,
        );
      // A bright peak is a compact three-axis projection, not one diffuse
      // edge-on disc. At 0.57 radius each triad has roughly the original
      // projected area (3 × 0.57²). Preserve all diffuse stellar samples.
      const resolved = peaks[i] === 1;
      field.add(
        "tracers",
        band + ".stars",
        at,
        (0.004 + size * 0.006) * spark * (resolved ? 0.57 : 0.78),
        resolved ? mix(colour, [1, 1, 1], 0.52) : colour,
        Math.sqrt(density) * (0.51 + 0.77 * size),
        resolved ? 3 : 1,
      );
    }
    addSpheroids(field, p, n, blur);
    return field.finish(this.id, p, {
      morphology: p.morphology,
      populationSamples: n,
      globularClusters: p.globularClusterCount,
      thicknessLy: p.radiusLy * p.thickness,
    });
  }
}

/** @param field - Job-local optical geometry. @param p - Validated galaxy recipe.
 * @param n - Active kernel sample count. @param blur - Area compensation for this LOD.
 * Superimpose old bulge stars and a diffuse halo sampled in three dimensions. Uniform
 * azimuth and uniform cosine of polar angle avoid poles filled with artificial knots.
 */
function addSpheroids(
  field: OpticalField,
  p: ReturnType<typeof galaxy.read>,
  n: number,
  blur: number,
) {
  const hash = (i: number, k: number) => cosmosHash(p.seed, i, k);
  const old = linear(p.coreTint),
    warm = mix(old, [1, 1, 1], 0.44);
  const point = (i: number, key: number, r: number, flatten: number): CosmosVec3 => {
    const phi = hash(i, key) * turn,
      y = hash(i, key + 1) * 2 - 1,
      ring = r * Math.sqrt(1 - y * y);
    return [Math.cos(phi) * ring, r * y * flatten, Math.sin(phi) * ring];
  };
  for (let i = 0; i < Math.ceil(n / 5); i++) {
    // Bias the old population toward the origin, but dim the diffuse outer halo.
    const t = hash(i, 114) ** 1.5;
    if (p.bulgeScale > 0)
      field.add(
        "bulge",
        "bulge",
        point(i, 115, t * p.bulgeScale, 1 - p.bulgeFlattening),
        (0.026 + 0.038 * t) * blur,
        mix(old, warm, 1 - t),
        0.2 * (1 - t),
      );
    if (p.haloDensity > 0)
      field.add(
        "halo",
        "halo",
        point(i, 117, hash(i, 119) ** 0.68 * p.haloExtent, 0.74),
        0.123 * blur,
        old,
        0.021 * p.haloDensity * (1 - hash(i, 119) ** 2),
      );
  }
  if (p.coreGlow > 0) {
    // Nested soft kernels yield a concentrated unresolved nucleus without a
    // solid central sphere. A triad makes this feature visible from every view.
    for (let i = 0; i < 6; i++)
      field.add(
        "nuclear-light",
        "nucleus",
        [0, 0, 0],
        0.14 * 0.55 ** i,
        mix(warm, [1, 1, 1], i / 5),
        p.coreGlow * (0.14 + 0.14 * i),
        3,
      );
  }
  for (let i = 0; i < p.globularClusterCount; i++) {
    const at = point(i, 121, (0.25 + 0.72 * hash(i, 123)) * p.haloExtent, 0.82);
    const id = "cluster-" + String(i + 1);
    const radius = (0.007 + 0.014 * hash(i, 124)) * p.starSize;
    // Keep a resolved cluster centre inside a fainter envelope. The same
    // origin and slot persist at every level; this is not a second cluster.
    field.add("cluster-light", id, at, radius, warm, 0.39, 3);
    field.add("cluster-light", id, at, radius * 0.34, mix(warm, [1, 1, 1], 0.72), 0.99, 3);
    // Only unresolved grains decimate. Cluster positions, glow, and pick IDs
    // survive intact so switching to far does not delete a satellite feature.
    const grains = [22, 8, 2][levels[p.lod]] ?? 2;
    for (let j = 0; j < grains; j++) {
      const local = point(i * 32 + j, 125, radius * hash(i * 32 + j, 127) ** 1.65, 1);
      field.add(
        "cluster-light",
        id,
        [at[0] + local[0], at[1] + local[1], at[2] + local[2]],
        radius * 0.19,
        warm,
        0.9,
      );
    }
  }
}
