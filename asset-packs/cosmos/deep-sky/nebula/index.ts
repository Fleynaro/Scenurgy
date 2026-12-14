import type { GalleryBuilder, GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import { cosmosHash, createCosmosNebulaCloud } from "../../geometry";
import type { CosmosVec3 } from "../../geometry";
import { levels } from "../controls";
import { linear, mix, OpticalField, resolvedPeaks, turn } from "../optics";
import { nebula, nebulaPresets } from "./parameters";
import { frames, path } from "./paths";

/** A bounded translucent-cloud renderer, not a radiative-transfer or fluid simulation.
 * Spectral tints are authored linear-light mixes, never claimed instrument observations. */
export class NebulaBuilder implements GalleryBuilder {
  /** Stable composition key. */ readonly id = "nebula";
  /** Inspector title. */ readonly name = "Nebula";
  /** Distinguish sampling from simulation. */ readonly description =
    "Folded emission fronts, absorbing filaments, reflection clouds, bipolar lobes and supernova shells.";
  /** Inspector group. */ readonly category = "Deep sky";
  /** Search aliases. */ readonly tags = [
    "nebulae",
    "gas",
    "dust",
    "molecular",
    "supernova",
    "remnant",
    "bipolar",
  ];
  /** A card should not render every angle until requested. */ readonly heavy = true;
  /** Shared constraints for direct and editor requests. */ readonly fields = nebula.fields;
  /** Independent, complete authored examples. */ readonly presets = nebulaPresets;

  /** @param values - Complete editor or composer draft. @returns Batched optical families
   * with contiguous pick ranges per filament and per individually visible illuminator. */
  build(values: GalleryValues): GalleryModel {
    const p = nebula.read(values);
    const cloud = createCosmosNebulaCloud({
      seed: p.seed,
      count: p.samples,
      lod: levels[p.lod],
      radius: 1,
      thickness: p.thickness,
      filaments: p.filaments,
      clumpiness: p.clumpiness,
      turbulence: p.turbulence,
      dustOpacity: p.dustOpacity,
      ionization: p.ionization,
      temperatureK: p.temperatureK,
    });
    const n = cloud.density.length,
      blur = (11200 / n) ** 0.4;
    const peaks = resolvedPeaks(cloud.density);
    // At a tenth of nominal density the diffuse compensation reaches 10^0.4.
    // Ease the faint base of the ridge back toward full coverage as samples
    // become sparse. Never inflate its high-energy peaks with that factor.
    const sparse = Math.max(0, Math.min(1, (blur - 1) / (10 ** 0.4 - 1)));
    const framesById = frames(p);
    const field = new OpticalField();
    const h = linear(p.hydrogenTint),
      o = linear(p.oxygenTint),
      s = linear(p.sulphurTint);
    const source = linear(p.sourceTint),
      dust = linear(p.dustTint);
    const dark = p.morphology === "dark",
      scatter = dark || p.morphology === "reflection";
    const nursery = p.morphology === "star-forming";
    const hash = (i: number, key: number) => cosmosHash(p.seed, i, key);

    for (let i = 0; i < n; i++) {
      // These two addresses are intentionally shared with createCosmosNebulaCloud;
      // they recover ownership and arc distance without assigning by nearest pixel.
      const frame = framesById[Math.floor(hash(i, 74) * p.filaments)];
      if (!frame) throw new RangeError("Missing nebula filament frame");
      const t = 2 * hash(i, 75) - 1;
      const at = path(p, frame, t, [
        cloud.positions[i * 3] ?? 0,
        cloud.positions[i * 3 + 1] ?? 0,
        cloud.positions[i * 3 + 2] ?? 0,
      ]);
      const [x, y, z] = at;
      const density = cloud.density[i] ?? 0,
        ion = cloud.ionization[i] ?? 0;
      const radius = Math.hypot(x, y, z);
      // Close knots see more of the illuminating colour. A finite central extent
      // replaces the singularity of a point source; it is not a measured distance.
      const proximity = 1 / (1 + radius * radius * 4);
      const heat = Math.min(1, Math.sqrt((cloud.temperatureK[i] ?? 0) / 30000));
      const ripple =
        Math.sin(15 * x + 8 * y + frame.phase) +
        0.53 * Math.sin(42 * z + 31 * y) +
        0.24 * Math.sin(83 * x - 52 * z);
      const knots = Math.max(0.03, 1 + p.knots * ripple);
      const taper = Math.max(0.07, 1 - t * t);
      const cover = Math.sqrt(density) * knots * taper;
      // A simple normalized H/O/S false-colour response. A zero-gain palette
      // suppresses line light entirely rather than generating white fallback gas.
      const hydrogen = p.hydrogenAlpha * (1 - ion * 0.78) * (1.45 - proximity);
      const oxygen = p.oxygenIII * heat * (0.06 + ion * 1.8 + proximity ** 3 * p.ionization * 5.3);
      const sulphur = p.sulphurII * (1.2 - density) * Math.max(0.12, 1 - proximity);
      const energy = hydrogen + oxygen + sulphur;
      const red = hydrogen + sulphur === 0 ? h : mix(h, s, sulphur / (hydrogen + sulphur));
      const line = energy === 0 ? red : mix(red, o, oxygen / energy);
      const colour = scatter ? mix(source, [1, 1, 1], 0.25 * proximity) : line;
      const gain = scatter
        ? 0.6 + proximity
        : Math.min(1.2, energy) * (0.16 + ion + 0.51 * proximity);
      const spread = (0.008 + 0.032 * p.width + (cloud.sizes[i] ?? 0) * 0.047) * blur;
      // Underlying scattered field. The dark family is a silhouette against a
      // wider field of light, not a black opaque solid set inside an empty sky.
      if (i % 3 === 0)
        field.add(
          "scattering",
          frame.part + ".mist",
          at,
          spread * (dark ? 7.5 : 4.2),
          colour,
          cover * p.haze * gain * (dark ? 0.19 : 0.29),
        );
      if (!dark) {
        // The broad scattering envelope above and narrow ionization front are
        // different optical populations. Keep a thin high-contrast crest where
        // the kernel density peaks (near its filament spine). At coarse levels
        // keep the rim bounded rather than magnifying every knot with the haze.
        const resolved = peaks[i] === 1;
        const core = 0.86 - 0.39 * density;
        const width = spread * (resolved ? 0.36 / Math.sqrt(blur) : core + (0.88 - core) * sparse);
        field.add(
          "front",
          frame.part,
          at,
          width,
          resolved ? mix(colour, [1, 1, 1], 0.22) : colour,
          cover * gain * (resolved ? 1.5 : 1.02 - 0.31 * sparse),
          resolved ? 3 : 1,
        );
      }
      if (i % 4 === 0) {
        // Move the cool side slightly outward, leaving the illuminated ridge
        // visible. No screen-space offset, so the rim still has depth when spun.
        field.add(
          "dust",
          frame.part + ".dust",
          [1.045 * x, 1.045 * y, 1.045 * z],
          spread * (dark ? 2.75 : 1.45),
          dust,
          cover * p.dustOpacity * (dark ? 0.98 : 0.39),
        );
      }
      if (hash(i, 232) < p.starFormationActivity * (nursery ? 0.37 : 0.16)) {
        const bright = hash(i, 233) ** 6;
        field.add(
          "association",
          frame.part + ".stars",
          at,
          (0.003 + bright * 0.007) * p.starSize * Math.sqrt(blur),
          mix(source, [1, 1, 1], bright),
          0.35 + 0.74 * bright,
        );
      }
    }

    for (let i = 0; i < p.centralSourceCount; i++) {
      // Keep the primary at the origin. Additional stars have a stable address
      // unrelated to the number of filaments or current statistical LOD.
      const azimuth = turn * hash(i, 241),
        y = 2 * hash(i, 242) - 1;
      const r = i === 0 ? 0 : p.sourceSpread * Math.sqrt(hash(i, 243)),
        plane = Math.sqrt(1 - y * y) * r;
      const centre: CosmosVec3 = [plane * Math.cos(azimuth), r * y, plane * Math.sin(azimuth)];
      const width = (i === 0 ? 1 : 0.18 + 0.43 * hash(i, 244)) * p.starSize;
      const id = "source-" + String(i + 1);
      // Nested soft lobes approximate a narrow bright core plus a faint broad
      // halo without introducing cones, screen-facing decals or opaque solids.
      for (let j = 0; j < 7; j++)
        field.add(
          "sources",
          id,
          centre,
          width * 0.26 * 0.58 ** j,
          mix(source, [1, 1, 1], j / 6),
          p.sourceGlow * (0.13 + 0.045 * j * j),
          3,
        );
    }
    return field.finish(this.id, p, {
      morphology: p.morphology,
      populationSamples: n,
      temperatureK: p.temperatureK,
      scatteringDepthLy: p.radiusLy * p.thickness,
      illuminators: p.sourceGlow > 0 ? p.centralSourceCount : 0,
    });
  }
}
