import { galleryLightRig, type GalleryModel } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { MechanismControl, MechanismOutput } from "@scenurgy/asset-sdk/mechanisms";
import { articulate, hinge, installedStock } from "../fabrication/showroom";
import { layout } from "./layout";
import { finishID } from "./materials";
import { sideID, sides, tag, type V } from "./mesh";
import type { ShipParameters } from "./parameters";

/** @param model - Exact assembly batches before any motion partitions.
 * @param p - Resolved hull and equipment.
 * @param level - Guard chord budget of this representation.
 * @param finishes - Same immutable navigation swatches used by the model.
 * @returns Only hardware fitted on this vessel, never a sailing simulation.
 * The single presentation profile stays shared across all vehicle cards. */
export function shipFittings(
  model: GalleryModel,
  p: ShipParameters,
  level: number,
  finishes: Readonly<Record<string, GalleryFinish>>,
) {
  const stock = installedStock(model);
  const visible = new Set(stock);
  const d = layout(p);
  const controls: MechanismControl[] = [];
  const floats: MechanismOutput[] = [];
  const oars: MechanismOutput[] = [];
  for (const s of sides) {
    const rim = "vessel.rim" + sideID(s);
    // Raise each bank around its actual rowlocks. Rolling about Z (not Y)
    // keeps the aft rake and spacing in Z unchanged, even on a narrow bow.
    // A mixed refit shares one sweep. Even a stationary oar can cross a
    // turning float, so suppress travel on both fittings when they coexist.
    if (!p.paddle)
      for (let j = 0; j < p.oars; j++) {
        const part = rim + ".oar" + tag(j);
        if (!visible.has(part)) continue;
        const t = 0.18 + (0.62 * (j + 0.5)) / p.oars;
        const pin: V = [s * d.edge(t) * 0.988, p.freeboard + 0.18, d.z(t)];
        oars.push(...hinge([part], pin, [0, 0, 1], (s * Math.PI) / 12));
      }
    if (p.paddle && !p.oars && level < 2) {
      const axle = "vessel.wheel" + sideID(s);
      const stockOnAxle = stock.filter((part) => part === axle || part.startsWith(axle + ".blade"));
      // Lowest detail uses five straight guard chords. Their apothem is
      // smaller than the maximum corner radius of a float. Do not animate
      // an unproved sweep through that silhouette.
      if (visible.has(axle) && visible.has(axle + ".guard") && stockOnAxle.length > 1) {
        // Same shaft for both wheels. One transform per finish; leave the
        // guards, hull, gunwale and deck machinery bolted in place.
        // The complete float envelope fits below the guard: even at Mid
        // the chord apothem 1.115 cos(0.44π/10) R exceeds the conservative
        // swept corner (1 + hypot(0.065, 0.08)) R, independently of angle.
        const pivot: V = [0, p.paddleRadius * 0.73, 0];
        floats.push(...hinge(stockOnAxle, pivot, [1, 0, 0], Math.PI * 2));
      }
    }
  }
  if (floats.length)
    controls.push({
      id: "turn",
      path: ["paddles"],
      label: "Turn paddle wheels",
      endpointLabels: ["0°", "360°"],
      initial: 0,
      durationTicks: 96,
      outputs: floats,
    });
  if (oars.length)
    controls.push({
      id: "raise",
      path: ["oars"],
      label: "Raise oar banks",
      initial: 0,
      durationTicks: 48,
      outputs: oars,
    });
  // The stay and boom remain stationary. Shortening each real hanging
  // line from its sheave cannot add any sweep into the cargo envelope.
  for (let j = 0; j < p.cranes; j++) {
    const name = "derrick" + tag(j);
    const part = "vessel." + name + ".hoist";
    if (!visible.has(part)) continue;
    controls.push({
      id: "haul",
      path: [name],
      label: "Reel in derrick " + String(j + 1),
      initial: 0,
      durationTicks: 72,
      outputs: [
        {
          kind: "axialScale",
          part,
          anchor: [0, p.freeboard + p.craneHeight * 0.86, 0],
          axis: [0, 1, 0],
          initialScale: 1,
          finalScale: 0.22,
        },
      ],
    });
  }
  const motion = articulate(model, stock, controls);
  const heads = sides.flatMap((s) => {
    const side = sideID(s),
      lens = "vessel.rim" + side + ".light";
    if (!visible.has(lens)) return [];
    const tint = finishes[finishID(s < 0 ? "red" : "green")];
    if (!tint?.emission) throw Error("Missing navigation lens rating");
    const at: V = [s * d.edge(0.76) * 0.988, d.top(0.76) + p.railHeight, d.z(0.76)];
    return [
      {
        id: side,
        label: s < 0 ? "Port running light" : "Starboard running light",
        lens,
        at,
        color: tint.rgb,
        emission: tint.emission,
        on: true,
        continuous: true,
        range: 2.7,
        intensity: 1.3,
      },
    ];
  });
  if (!heads.length) return motion;
  const { lights, lightControls } = galleryLightRig(heads);
  return {
    ...motion,
    stage: { profile: "deck" as const, lights },
    lightControls,
  };
}
