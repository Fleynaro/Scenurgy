import type { GalleryBuilder, GalleryMesh, GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import { cosmosHash, cosmosRelief, createCosmosRing, type CosmosVec3 as V } from "../geometry";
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

/** @param p - Solid surface recipe. @returns Direction sampler for both colour and relief.
 * Continental mass and erosion live at different wavelengths; re-painting the climate or
 * adjusting ridge strength never re-rolls the coast. Sea level is a quantile, not a claim
 * to reproduce any real map. Sea pixels are flat and have no impact displacement. */
function crust(p: Planet): (d: V) => Sample {
  const low = pigment(p.low),
    dry = pigment(p.dry),
    high = pigment(p.high),
    ice = pigment(p.ice),
    ocean = pigment(p.ocean),
    shallow = pigment(p.shallow),
    vein = pigment(p.vein);
  const elevation = (d: V) => cosmosRelief(d, p.seed, 1, p.continents);
  const sea = waterline(p, elevation),
    scar = impacts(p.seed + 187, p.impacts, p.impactSize, p.impactDepth);
  return (d) => {
    const e = elevation(d),
      latitude = Math.abs(d[1]),
      wet = e < sea;
    const detail = cosmosRelief(d, p.seed + 917, 1, p.continents * 4);
    const ridge = 1 - ramp(0.01, 0.25, Math.abs(detail - 0.04));
    // Unflooded worlds keep relief relative to their own datum instead of minus infinity.
    const inland = p.seas === 0 ? unit(0.39 + e) : unit((e - sea) * 2.2);
    const height = wet ? 0 : inland * (0.66 + 0.34 * ridge * p.ridges);
    const hit = scar(d);
    let color: V, region: string;
    if (wet) {
      // One narrow wavelength of continental relief yields a luminous shallow shelf.
      const shelf = ramp(0.01 + 0.29 * p.shoal, 0, sea - e);
      color = mix(ocean, shallow, shelf ** 2);
      region = shelf > 0.55 ? "shelf" : "ocean";
    } else {
      const lush = ramp(0.2, 0.87, p.moisture + 0.54 * detail - 0.19 * Math.sin(3 * latitude));
      const mount = ramp(0.23, 0.68, height);
      color = mix(mix(dry, low, lush), high, mount);
      region = hit.mark || (mount > 0.52 ? "highlands" : lush > 0.46 ? "lowlands" : "desert");
      // Fine variations simulate mineral composition, not baked-in lighting.
      color = shade(color, (0.87 + 0.47 * detail + 0.17 * ridge) * hit.value);
    }
    const polar = p.frost ? ramp(1 - p.frost, 1 - 0.42 * p.frost, latitude + 0.07 * detail) : 0;
    const snow = p.snow === 1 ? 0 : ramp(p.snow, p.snow + 0.14, height + 0.1 * latitude);
    const frost = Math.max(snow, polar);
    color = mix(color, ice, frost);
    if (frost > 0.53) region = "ice";
    if (p.fractures && !wet) {
      // Contour cracks follow an independent field; they remain continuous across longitude zero.
      const seam =
        p.fractures *
        ramp(0.045 * p.fractures + 0.008, 0, Math.abs(cosmosRelief(d, p.seed + 1777, 1, 4.1)));
      color = mix(color, vein, seam);
      if (seam > 0.46) region = "fissures";
    }
    // Keep topography under 4% of the nominal radius, even at exaggerated uplift.
    const radius = 1 + height * p.relief * 0.03 + (wet ? 0 : hit.offset * 0.16);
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
    const n = cosmosRelief([x, shear * 3, z], p.seed, 1, 3.1);
    const warp = shear + 0.038 * p.turbulence * n;
    const phase = Math.PI * (p.belts * warp + 0.29 * Math.sin(7 * warp) + 0.14 * n);
    const jet =
      0.31 * Math.sin(phase) +
      0.13 * Math.sin(2.8 * phase + 1.3) +
      0.09 * Math.cos(6.3 * phase + n * 2);
    const t = unit(0.56 + p.contrast * (jet + 0.37 * p.turbulence * n));
    let color = mix(belt, zone, t),
      region = t > 0.57 ? "zones" : "belts";
    if (q < 1.35) {
      const swirl = Math.sin(21 * q + 2 * Math.atan2(north, east) + 3 * n);
      const vortex = mix(zone, eye, ramp(1.09, 0.64, q) * (0.86 + 0.13 * swirl));
      color = mix(color, vortex, ramp(1.35, 1, q));
      region = q < 0.8 ? "vortex" : "wake";
    }
    return { point: oblate(p, d, 1), color: shade(color, 0.97 + 0.16 * n), region };
  };
}

/** @param p - Optical envelopes and wind controls. @returns Optional overlapping optical layers.
 * These are geometric shells rather than view-dependent sky shaders. A mesh has no light of
 * its own; atmospheric extinction follows the same directional light as the underlying crust. */
function air(p: Planet): GalleryMesh[] {
  const meshes: GalleryMesh[] = [];
  const top = p.kind === "solid" ? 0.03 * p.relief + 0.016 * p.impactSize * p.impactDepth : 0;
  if (p.clouds > 0 && p.cloudAlpha > 0) {
    const white = pigment(p.cloudShade);
    meshes.push(
      shell(
        p,
        rate(p.lod, 192, 48, 28),
        { part: "weather", material: "cloud-droplets", opacity: p.cloudAlpha, roughness: 1 },
        (d) => {
          const [x, y, z] = d;
          // Latitude shear rotates the sampling domain, not the displayed sphere. Trigonometric
          // rotation keeps cloud boundaries continuous along the longitude seam.
          const a = p.shear * (0.92 * Math.sin(5 * y) + cosmosRelief(d, p.seed + 322, 1, 2.6));
          const c = Math.cos(a),
            s = Math.sin(a),
            w: V = [x * c - z * s, y * (1 + p.shear), x * s + z * c];
          const body = cosmosRelief(w, p.seed + 134, 1, p.cloudScale);
          const fine = cosmosRelief(w, p.seed + 117, 1, p.cloudScale * 3.7);
          const opacity = ramp(0.39, 0.71, p.clouds + 0.76 * body + 0.4 * fine);
          return {
            point: oblate(p, d, 1 + top + 0.008),
            color: shade(white, 0.82 + 0.16 * opacity + 0.18 * fine),
            alpha: opacity,
            region: opacity > 0.48 ? "fronts" : "wisps",
          };
        },
      ),
    );
  }
  if (p.atmosphere > 0) {
    const tint = pigment(p.airTint);
    // Height is independent of cloud coverage. Raise the skin above the weather shell so
    // co-located surfaces cannot flicker; reduced tessellation only changes angular resolution.
    meshes.push(
      shell(
        p,
        rate(p.lod, 96, 40, 28),
        { part: "atmosphere", material: "aerosol", opacity: 0.38 * p.atmosphere, roughness: 1 },
        (d) => ({ point: oblate(p, d, 1 + top + 0.008 + p.airHeight), color: tint }),
      ),
    );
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
      const weight = 0.69 + 0.19 * Math.sin(5 * t - 1) + stripe;
      const color = shade(tint, weight),
        alpha = unit(0.33 + weight * 0.7 - 0.33 * ramp(0.81, 1, t));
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

  /** @param values - Complete admitted recipe. @returns Display-space geometry and independent SI facts. */
  build(values: GalleryValues): GalleryModel {
    const p = planetControls.read(values);
    const globe = shell(
      p,
      rate(p.lod, 272, 64, 36),
      {
        part: "planet",
        material: p.kind === "solid" ? "crust" : "cloud-deck",
        roughness: p.roughness,
      },
      p.kind === "solid" ? crust(p) : circulation(p),
    );
    return {
      presentation: "space",
      facts: {
        ...facts(p),
        satellites: p.moonCount,
        ringOuterRadius: p.ringOpacity ? p.ringInner + p.ringWidth : 0,
      },
      meshes: [globe, ...satellites(p), ...annuli(p), ...air(p)],
    };
  }
}
export const planet = new PlanetBuilder();
