import type { GalleryBuilder, GalleryMesh, GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import { cosmosHash, cosmosRelief, createCosmosRing, type CosmosVec3 as V } from "../geometry";
import { mappedShell, type PrimaryMapWidth } from "./atlas";
import { field, resolvedBands } from "./field";
import { facts, rate } from "./controls";
import { impacts } from "./impacts";
import {
  degree,
  frame,
  get,
  mix,
  pigment,
  ramp,
  shade,
  shell,
  surface,
  turn,
  unit,
  type Sample,
} from "./mesh";
import { planetControls, planetPresets, type Planet } from "./planet-controls";

/** @param p - Visible profile. @param d - Unit vector in the planetary frame.
 * @param radius - In equatorial reference radii. @returns Cartesian point on an oblate shell. */
function oblate(p: Planet, d: V, radius: number): V {
  return [d[0] * radius, d[1] * (1 - p.flattening) * radius, d[2] * radius];
}

/** @param p - Continental scale and sea controls. @param field - Direction-space elevation.
 * @returns A seed-specific sea threshold. Equal-area Fibonacci directions avoid overweighting
 * the poles of a UV grid. 512 samples resolve the slider's hundredths without a near-LOD prepass.
 * Either endpoint is explicit: complete desiccation or inundation, not a rare dry/ocean pixel. */
function waterline(p: Planet, field: (d: V) => number): number {
  if (p.seas === 0) return -Infinity;
  if (p.seas === 1) return Infinity;
  const n = 512,
    angle = Math.PI * (3 - Math.sqrt(5));
  const heights = Float32Array.from({ length: n }, (_, i) => {
    const y = ((i + 0.5) * 2) / n - 1,
      r = Math.sqrt(1 - y * y);
    return field([r * Math.cos(i * angle), y, r * Math.sin(i * angle)]);
  });
  heights.sort();
  return get(heights, Math.floor(p.seas * n));
}

/** @param p - Solid surface recipe. @param close - Enable resolved erosion pigments only at near.
 * @returns Direction sampler for both colour and relief.
 * Continental mass and erosion live at different wavelengths; re-painting the climate or
 * adjusting ridge strength never re-rolls the coast. Sea level is a quantile, not a claim
 * to reproduce any real map. Sea pixels are flat and have no impact displacement. */
function crust(p: Planet, close: boolean): (d: V) => Sample {
  const low = pigment(p.low),
    dry = pigment(p.dry),
    high = pigment(p.high),
    ice = pigment(p.ice),
    ocean = pigment(p.ocean),
    shallow = pigment(p.shallow),
    vein = pigment(p.vein);
  const elevation = field(p.seed, p.continents),
    erosion = field(p.seed + 917, p.continents * 4),
    fault = field(p.seed + 1777, 4.1);
  // Leave coastlines, displacement, biome decisions and all signed World
  // recipes alone. A 2K inspection can resolve sub-biome mineral deposits.
  const strata =
    close && p.lod === "near" ? resolvedBands(p.seed + 917, p.continents * 4, 160) : undefined;
  const sea = waterline(p, elevation),
    scar = impacts(p.seed + 187, p.impacts, p.impactSize, p.impactDepth);
  return (d) => {
    const e = elevation(d),
      latitude = Math.abs(d[1]),
      wet = e < sea;
    const detail = erosion(d);
    const ridge = 1 - ramp(0.01, 0.25, Math.abs(detail - 0.04));
    // Unflooded worlds keep relief relative to their own datum instead of minus infinity.
    const inland = p.seas === 0 ? unit(0.39 + e) : unit((e - sea) * 2.2);
    const height = wet ? 0 : inland * (0.66 + 0.34 * ridge * p.ridges);
    const hit = scar(d);
    let color: V, region: string;
    if (wet) {
      // One narrow wavelength of continental relief yields a luminous shallow shelf.
      const shelf = ramp(0.009 + 0.25 * p.shoal, 0, sea - e);
      // Water depth changes pigment, not topology. A narrow reflective fringe at
      // the dry/wet boundary gives the coastline its own scale without a glow pass.
      const fringe = ramp(0.016, 0, sea - e) * p.shoal;
      color = mix(shade(ocean, 0.94 + 0.19 * detail), shallow, shelf ** 1.7);
      color = mix(color, ice, 0.44 * fringe);
      region = shelf > 0.55 ? "shelf" : "ocean";
      // Suspended deposits vary near the coast, not all the way across
      // the deep sea. Preserve a completely dry or fully pelagic control.
      if (strata && shelf > 0 && p.shoal) {
        const sediment = strata(d);
        color = mix(color, shallow, p.shoal * shelf * ramp(-0.18, 0.32, sediment));
      }
    } else {
      const lush = ramp(0.26, 0.8, p.moisture + 0.54 * detail - 0.19 * Math.sin(3 * latitude));
      const mount = ramp(0.23, 0.68, height);
      color = mix(mix(dry, low, lush), high, mount);
      region = hit.mark || (mount > 0.52 ? "highlands" : lush > 0.46 ? "lowlands" : "desert");
      if (strata) {
        const band = strata(d);
        // Stratification follows a warped erosion contour. Ground pigments
        // change from vegetated flats through exposed rock to isolated snow.
        // No normal dot light, darkened valley, camera or shadow term.
        const spur = (1 - ramp(0.01, 0.23, Math.abs(band + 0.45 * detail))) * p.ridges;
        const drainage = ramp(0.09, 0.28, band + 0.24 * detail) * p.moisture;
        const dryBasin = ramp(0.1, 0.38, -band) * (0.48 - 0.34 * p.moisture);
        color = mix(color, low, drainage * (1 - mount) * 0.83);
        color = mix(color, dry, dryBasin);
        // Exposure follows the folded ridgelines. Keep its hue from the
        // directed upland pigment, including in non-Earth palettes.
        const outcrop = ramp(0.04, 0.32, inland + 0.19 * detail) * spur;
        color = mix(color, shade(high, 1.24), outcrop);
        if (p.snow < 1 && p.relief > 0) {
          // The uplift represents only sub-grid relief: snow cannot cover
          // equatorial lowlands solely because a ridge frequency is high.
          const frostline = height + 0.1 * latitude + p.relief * (0.88 * spur + 0.42 * band);
          const alpine = ramp(0.08, 0.35, height);
          color = mix(color, ice, ramp(p.snow, p.snow + 0.09, frostline) * outcrop * alpine);
        }
      }
      // Fine variations simulate mineral composition, not baked-in lighting.
      // A narrow mineral band follows elevation contours; its width is resolved
      // in the close albedo map only. The broad ridge relief remains the same at distance.
      const stratum = p.lod === "near" ? ramp(0.082, 0, Math.abs(detail + 0.13 * e)) : 0;
      color = shade(
        color,
        (0.81 + 0.67 * detail + 0.23 * ridge + 0.13 * stratum * p.ridges) * hit.value,
      );
    }
    const polar = p.frost ? ramp(1 - p.frost, 1 - 0.42 * p.frost, latitude + 0.07 * detail) : 0;
    const snow = p.snow === 1 ? 0 : ramp(p.snow, p.snow + 0.14, height + 0.1 * latitude);
    const frost = Math.max(snow, polar);
    color = mix(color, ice, frost);
    if (frost > 0.53) region = "ice";
    if (p.fractures && !wet) {
      // Contour cracks follow an independent field; they remain continuous across longitude zero.
      const seam = p.fractures * ramp(0.045 * p.fractures + 0.008, 0, Math.abs(fault(d)));
      color = mix(color, vein, seam);
      if (seam > 0.46) region = "fissures";
    }
    // Keep topography under 4% of the nominal radius, even at exaggerated uplift.
    const radius = 1 + height * p.relief * 0.018 + (wet ? 0 : hit.offset * 0.16);
    return { point: oblate(p, d, radius), color, region };
  };
}

/** @param p - Zonal jet and vortex recipe. @returns Phase-continuous cloud-deck sampler.
 * The storm is measured in a tangent frame, not a raw longitude delta. Thus a storm centred
 * on the antimeridian neither splits along the seam nor duplicates on the opposite side. */
function circulation(p: Planet): (d: V) => Sample {
  const belt = pigment(p.belt),
    zone = pigment(p.zone),
    eye = pigment(p.eye);
  const jetField = field(p.seed, 3.1),
    vorticity = field(p.seed + 751, 6.8);
  const a = p.stormLon * degree,
    b = p.stormLat * degree,
    ca = Math.cos(a),
    sa = Math.sin(a),
    cb = Math.cos(b),
    sb = Math.sin(b);
  return (d) => {
    const [x, y, z] = d,
      east = -x * sa + z * ca,
      along = x * ca + z * sa,
      north = y * cb - along * sb;
    const q =
      p.stormSize && along * cb + y * sb > 0
        ? Math.hypot(east, north * 1.85) / p.stormSize
        : Infinity;
    const local = ramp(1.7, 0.72, q);
    // Aspect ratio 1.85 produces a broad oval. Advect nearby belts sideways into its wake.
    const shear = y + east * local * 0.33;
    const n = jetField([x, shear * 3, z]);
    const warp = shear + 0.038 * p.turbulence * n;
    const phase = Math.PI * (p.belts * warp + 0.29 * Math.sin(7 * warp) + 0.14 * n);
    const jet =
      0.31 * Math.sin(phase) +
      0.13 * Math.sin(2.8 * phase + 1.3) +
      0.09 * Math.cos(6.3 * phase + n * 2);
    // Only the near texel grid can resolve the filamentary interfaces between
    // jet streams. Filtering this term out on coarse shells prevents false stripes.
    const eddy = p.lod === "near" ? vorticity([x, warp * 5.6, z]) : 0;
    const filament = p.lod === "near" ? Math.sin(phase * 3.36 + 5.4 * n + 1.8 * eddy) : 0;
    const t = unit(
      0.55 + p.contrast * (1.14 * jet + p.turbulence * (0.49 * n + 0.19 * eddy + 0.13 * filament)),
    );
    let color = mix(belt, zone, t),
      region = t > 0.57 ? "zones" : "belts";
    if (q < 1.35) {
      const swirl = Math.sin(24 * q + 2 * Math.atan2(north, east) + 3 * n + 3 * eddy);
      const vortex = mix(zone, eye, ramp(1.09, 0.64, q) * (0.8 + 0.2 * swirl));
      color = mix(color, vortex, ramp(1.35, 1, q));
      region = q < 0.8 ? "vortex" : "wake";
    }
    return {
      point: oblate(p, d, 1),
      color: shade(color, 0.96 + 0.19 * n + 0.19 * eddy * p.turbulence),
      region,
    };
  };
}

/** @param p - Optical envelopes and wind controls. @param primaryWidth - Source texels across
 * the planet, used to choose a smaller, independently bounded cloud chart.
 * @returns Optional overlapping optical layers.
 * The outer optical profile follows the live view and directional source. Clouds
 * have ordinary diffuse lighting, with no reflected far-side layer at grazing incidence. */
function air(p: Planet, primaryWidth: PrimaryMapWidth): GalleryMesh[] {
  const meshes: GalleryMesh[] = [];
  const top =
    p.kind === "solid"
      ? 0.018 * p.relief + (p.impacts ? 0.016 * p.impactSize * p.impactDepth : 0)
      : 0;
  if (p.clouds > 0 && p.cloudAlpha > 0) {
    // Cloud edges are broad translucent fronts, not ground silhouettes. Keep
    // the HD weather chart in Ultra so it does not add another 6 MiB of texels.
    const width = primaryWidth === 512 ? 256 : primaryWidth === 1024 ? 512 : 1024;
    const white = pigment(p.cloudShade);
    const flow = field(p.seed + 322, 2.6),
      humidity = field(p.seed + 134, p.cloudScale),
      condensation = field(p.seed + 117, p.cloudScale * 3.7);
    const convection =
      width === 1024 && p.lod === "near"
        ? resolvedBands(p.seed + 134, p.cloudScale, 80)
        : undefined;
    const weather = mappedShell(
      p,
      rate(p.lod, 112, 48, 28),
      {
        part: "weather",
        material: "cloud-droplets",
        opacity: p.cloudAlpha,
        roughness: 1,
      },
      (d) => {
        const [x, y, z] = d;
        // Latitude shear rotates the sampling domain, not the displayed sphere. Trigonometric
        // rotation keeps cloud boundaries continuous along the longitude seam.
        const a = p.shear * (0.92 * Math.sin(5 * y) + flow(d));
        const c = Math.cos(a),
          s = Math.sin(a),
          w: V = [x * c - z * s, y * (1 + p.shear), x * s + z * c];
        const body = humidity(w);
        const fine = condensation(w);
        // The displaced broad front sets the weather. Tight wisps at its flanks
        // follow the same shear, rather than independent per-pixel white noise.
        // Soften only when the renderer has no optical map to minify for us.
        const front = p.clouds + 0.78 * body + 0.29 * fine;
        const mapped = p.lod === "near";
        const core = mapped ? ramp(0.405, 0.645, front) : ramp(0.39, 0.71, front);
        const filament = mapped
          ? ramp(0.17, 0.48, p.clouds) *
            ramp(0.105, 0.011, Math.abs(front - 0.385)) *
            ramp(-0.15, 0.24, fine + 0.21 * body)
          : 0;
        const opacity = unit(core + 0.36 * filament * (1 - core));
        // Resolve smaller condensation cells along the same advected front.
        // Keep air clear where no vapour exists and retain the coarse
        // fronts/wisps semantic partition regardless of texture sampling.
        const cells = convection ? convection(w) : 0;
        const coverage = opacity * (1 - 0.67 * ramp(0.04, 0.46, -cells) * (1 - 0.7 * core));
        const condensate = 0.22 * cells * (1 - 0.45 * core);
        return {
          point: oblate(p, d, 1 + top + 0.002),
          color: shade(white, 0.72 + 0.24 * opacity + 0.32 * fine + condensate),
          alpha: coverage,
          region: opacity > 0.48 ? "fronts" : "wisps",
        };
      },
      { weather: true, width },
    );
    // The shell covers one sky. Drawing its far hemisphere with reversed normals
    // would incorrectly light a white stroke through the dark limb.
    meshes.push({ ...weather, frontFacesOnly: true });
  }
  if (p.atmosphere > 0) {
    const tint = pigment(p.airTint);
    // Height is independent of cloud coverage. Raise the skin above the weather shell so
    // co-located surfaces cannot flicker; reduced tessellation only changes angular resolution.
    const outer = 1 + top + 0.002 + p.airHeight;
    // Place the density maximum at the nominal surface, not the maximum uplift.
    // The extra clearance belongs to the optical column. Relative thickness is
    // unchanged when the compositor scales or translates this model.
    const skin = shell(
      p,
      rate(p.lod, 72, 40, 28),
      {
        part: "atmosphere",
        material: "aerosol",
        opacity: 0.23 * p.atmosphere,
        roughness: 1,
      },
      (d) => ({ point: oblate(p, d, outer), color: tint }),
    );
    meshes.push({
      ...skin,
      scatteringShell: {
        thickness: (outer - 1) / outer,
        density: p.atmosphere,
      },
    });
  }
  return meshes;
}

/** @param p - Ring recipe. @returns Two independently pickable pieces around a geometry-free division.
 * A physical gap, rather than painted black, reveals the planet or the stars at grazing angles.
 * Radial density is sampled in a common continuous coordinate so LOD changes do not re-roll stripes. */
function annuli(p: Planet): GalleryMesh[] {
  if (!p.ringOpacity) return [];
  const tint = pigment(p.ringTint),
    orient = frame(p),
    segments = rate(p.lod, 176, 56, 32);
  /** @param part - Ring zone. @param start - Normalized inner edge. @param end - Outer edge.
   * @returns An XZ ribbon tilted by the body's actual orientation. */
  function ring(part: string, start: number, end: number): GalleryMesh {
    const bands = Math.max(2, Math.round((end - start) * rate(p.lod, 88, 14, 8)));
    const innerRadius = p.ringInner + start * p.ringWidth,
      outerRadius = p.ringInner + end * p.ringWidth;
    const { positions, normals, indices } = createCosmosRing({
      innerRadius,
      outerRadius,
      bands,
      segments,
      seed: p.seed,
      thickness: 0,
    });
    const colors = new Float32Array((positions.length / 3) * 4),
      up = orient([0, 1, 0]);
    for (let row = 0; row <= bands; row++) {
      const t = start + ((end - start) * row) / bands,
        phase = turn * (t * p.ringBands + cosmosHash(p.seed, 618));
      const stripe =
        0.13 * Math.sin(phase) + 0.08 * Math.cos(phase * 1.91) + 0.09 * Math.sin(phase * 0.26);
      // Resolve the faint channels only in dense radial grids. Their centre
      // follows phase rather than a discrete row count.
      const channel = p.lod === "near" ? ramp(0.52, 0.99, Math.cos(0.39 * phase)) : 0;
      const weight = 0.7 + 0.19 * Math.sin(5 * t - 1) + 1.21 * stripe - 0.27 * channel;
      const color = shade(tint, weight),
        alpha = unit(0.33 + weight * 0.7 - 0.33 * ramp(0.81, 1, t) - 0.29 * channel);
      for (let j = 0; j <= segments; j++) {
        const i = row * (segments + 1) + j;
        positions.set(orient([get(positions, 3 * i), 0, get(positions, 3 * i + 2)]), 3 * i);
        normals.set(up, 3 * i);
        colors.set(color, 4 * i);
        colors[4 * i + 3] = alpha;
      }
    }
    return {
      part,
      material: "ring-ice",
      positions,
      normals,
      indices: new Uint16Array(indices),
      colors,
      color: [1, 1, 1],
      roughness: 0.86,
      opacity: p.ringOpacity,
      surfaces: [surface(part, 0, indices.length)],
    };
  }
  return [
    ring("rings.inner", 0, p.division - p.gap / 2),
    ring("rings.outer", p.division + p.gap / 2, 1),
  ];
}

/** @param p - Satellite controls. @returns Cratered subordinate bodies in a fixed inspection pose.
 * Adjacent orbits differ by over twice the largest satellite radius, ensuring disjoint volumes
 * even at conjunction. There is no orbital integration or claim of gravitational stability. */
function satellites(p: Planet): GalleryMesh[] {
  const orient = frame(p),
    tilt = p.moonInclination * degree,
    tint = pigment(p.moonTint);
  const edge = p.ringOpacity ? p.ringInner + p.ringWidth : 1;
  return Array.from({ length: p.moonCount }, (_, i) => {
    const seed = p.seed + 3011 * (i + 1),
      radius = p.moonRadius * (i ? 0.38 + 0.54 * cosmosHash(seed, 31) : 1);
    const orbit = edge + p.moonClearance + p.moonRadius * (1.04 + 2.1 * i);
    // Golden angle spreads a family around the host independent of insertion order.
    const phase = p.moonPhase * degree + i * Math.PI * (3 - Math.sqrt(5));
    const origin = orient([
      orbit * Math.cos(phase),
      orbit * Math.sin(phase) * Math.sin(tilt),
      orbit * Math.sin(phase) * Math.cos(tilt),
    ]);
    const scar = impacts(seed, 28, 0.36, 0.44);
    return shell(
      p,
      rate(p.lod, 48, 16, 10),
      { part: "moon." + String(i), material: "regolith", roughness: 0.97 },
      (d) => {
        const hit = scar(d),
          noise = cosmosRelief(d, seed, 1, 4.2),
          r = radius * (1 + 0.03 * noise + 0.31 * hit.offset);
        return {
          point: [d[0] * r, d[1] * r, d[2] * r],
          color: shade(tint, (0.75 + 0.48 * noise) * hit.value),
          region: hit.mark || "plains",
        };
      },
      origin,
    );
  });
}

/** Planet / large moon with optional independently tilted satellite family and equatorial rings. */
class PlanetBuilder implements GalleryBuilder {
  readonly id = "planet";
  readonly name = "Planets and moons";
  readonly category = "Cosmos";
  readonly description = "From exposed impact basins to ocean worlds, storm belts and icy rings.";
  readonly tags = ["planet", "moon", "terrestrial", "Earth", "gas giant", "rings", "clouds"];
  readonly featured = true;
  readonly fields = planetControls.fields;
  readonly presets = planetPresets;

  /** @param values - Complete admitted recipe. @returns The standard deterministic
   * projection, independent of gallery quality, also used by system children. */
  build(values: GalleryValues): GalleryModel {
    return this.buildMapped(values, 1024);
  }

  /** @param values - The same complete builder recipe.
   * @param width - Bounded primary chart width requested by the standalone preview.
   * @returns Unchanged geometry and SI facts, with higher native paint density only at near LOD. */
  buildMapped(values: GalleryValues, width: PrimaryMapWidth): GalleryModel {
    const p = planetControls.read(values);
    const globe = mappedShell(
      p,
      rate(p.lod, 192, 64, 36),
      {
        part: "planet",
        material: p.kind === "solid" ? "crust" : "cloud-deck",
        roughness: p.roughness,
      },
      p.kind === "solid" ? crust(p, width >= 2048) : circulation(p),
      { width },
    );
    return {
      presentation: "space",
      facts: {
        ...facts(p),
        satellites: p.moonCount,
        ringOuterRadius: p.ringOpacity ? p.ringInner + p.ringWidth : 0,
      },
      meshes: [globe, ...satellites(p), ...annuli(p), ...air(p, width)],
    };
  }
}
export const planet = new PlanetBuilder();
