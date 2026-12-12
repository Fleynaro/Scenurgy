import {
  siteAssetPack,
  sitePalette,
  type SiteAssetOffer,
  type SiteFabrication,
  type SitePoint,
  type SiteStyle,
} from "@scenurgy/settlement-pack";
import { assembly as automobile } from "./automobiles/builder";
import { parameters as carParameters } from "./automobiles/parameters";
import { Pen as CarPen } from "./automobiles/mesh";
import * as carFinish from "./automobiles/materials";
import { assembly as bus } from "./buses/builder";
import { parameters as busParameters } from "./buses/parameters";
import { Pen as BusPen } from "./buses/mesh";
import * as busFinish from "./buses/materials";
import { assembly as truck } from "./trucks/builder";
import { truckSlots } from "./trucks/construction";
import { parameters as truckParameters } from "./trucks/parameters";
import { Pen as TruckPen } from "./trucks/mesh";
import * as truckFinish from "./trucks/materials";
import { assembly as train, demand as trainParameters } from "./trains/builder";
import { Pen as TrainPen } from "./trains/mesh";
import * as trainFinish from "./trains/materials";
import { assembly as aircraft } from "./aircraft/builder";
import { parameters as planeParameters } from "./aircraft/parameters";
import { Pen as PlanePen } from "./aircraft/mesh";
import { palette as planePalette } from "./aircraft/materials";
import { substance as skin } from "./aircraft/surface";
import { apron, contacts, gauge, hardstand, railHead, siding } from "./site-support";

/** Per-unit cap on the native scratch pass, before the tighter page budget.
 * The visible site uses native LODs 1/2; the asset inspector can request LOD0. */
const budget = { work: 50000, triangles: 40000, bytes: 8 * 1024 * 1024 };

/** @param family - Historical native palette namespace.
 * @param geometry - The actual fabrication, or undefined on budget exhaustion.
 * @param substances - Optical/physical finish independent of paint colour.
 * @param palette - Native paint schedule. @param offset - Origin registration.
 * @returns A measurable native vehicle, without shrinking it to a free cell. */
function finish(
  family: string,
  geometry: SiteFabrication["geometry"] | undefined,
  substances: SiteFabrication["substances"],
  palette: SiteFabrication["palette"],
  offset: SitePoint,
): SiteFabrication {
  if (!geometry) throw RangeError("Transport fabrication limit exceeded");
  return { geometry, substances, palette, offset, finishPrefix: family + ":finish-" };
}

/** @param style - Local context, including explicit per-role exceptions.
 * @returns Era controls shared by public road, rail and air transport. */
function era({ period }: SiteStyle) {
  return period < 0.36 ? "classic" : period > 0.72 ? "future" : "modern";
}

const pavement: SiteAssetOffer["frontage"] = {
  kind: "landing",
  member: (slot) => slot === "bay.paving",
};
const car: SiteAssetOffer = {
  name: "Car",
  label: "Parked passenger car",
  services: ["move:Transport", "move:Passenger", "move:Private", "move:Road"],
  parcel: { widthM: 3.4, depthM: 6.6, affinity: { period: 0.54, richness: 0.52 } },
  frontage: pavement,
  support: hardstand(3.3, 6.4),
  inspect: contacts("tyre"),
  survey(style, _floors, seed, level) {
    const colour = sitePalette(style, seed);
    // Keep the nose pointing out of the bay. The automobile survey already
    // uses a centred datum; the larger road vehicles use their front bumper.
    const body =
      style.richness > 0.75
        ? "coupe"
        : seed & 1
          ? "wagon"
          : style.richness < 0.3
            ? "hatchback"
            : "sedan";
    const p = carParameters({
      body,
      doors: body === "coupe" ? "two" : "four",
      era: Math.round(style.period * 100),
      paint: seed & 2 ? colour.accent : colour.roof,
      boxiness: Math.round(82 - 60 * style.period),
      aggression: Math.round(style.richness * 100),
    });
    return finish(
      "automobiles",
      new CarPen(level).render(automobile(p, seed).parts),
      carFinish.substance,
      carFinish.palette(p),
      [0, apron, 0],
    );
  },
};
const coach: SiteAssetOffer = {
  name: "Bus",
  label: "Passenger bus stand",
  services: ["move:Transport", "move:Transit", "move:Passenger", "move:Road"],
  parcel: { widthM: 4.5, depthM: 14, affinity: { period: 0.59, richness: 0.33 } },
  frontage: pavement,
  support: hardstand(4.4, 13.8),
  inspect: contacts("tyre"),
  survey(style, _floors, seed, level) {
    const colour = sitePalette(style, seed),
      period = era(style);
    const p = busParameters({
      bodyPaint: colour.roof,
      accentPaint: colour.accent,
      stripePaint: colour.render,
      lights: period === "classic" ? "round" : period === "modern" ? "blade" : "matrix",
      grille: period === "future" ? "sealed" : "slats",
      livery: period === "classic" ? "twin" : period === "modern" ? "sweep" : "lightning",
    });
    return finish(
      "buses",
      new BusPen(level).render(bus(p, seed), undefined, budget),
      busFinish.substance,
      busFinish.palette(p),
      [0, apron, p.length / 2],
    );
  },
};
const delivery: SiteAssetOffer = {
  name: "Lorry",
  slotNamespace: "trucks",
  label: "Goods loading bay",
  services: ["move:Transport", "move:Freight", "move:Road"],
  parcel: { widthM: 4.5, depthM: 11, affinity: { period: 0.6, richness: 0.41 } },
  frontage: pavement,
  support: hardstand(4.4, 10.8),
  inspect: contacts("tyre"),
  survey(style, _floors, seed, level) {
    const colour = sitePalette(style, seed),
      period = era(style);
    const p = truckParameters({
      cabPaint: colour.roof,
      bodyPaint: colour.render,
      accentPaint: colour.accent,
      cabStyle: period === "classic" ? "vintage" : period === "modern" ? "cabover" : "streamlined",
      bodyKind: period === "classic" ? "tarp" : style.richness > 0.78 ? "reefer" : "van",
    });
    const units = truck(p, seed),
      unit = units[0];
    if (!unit || units.length !== 1)
      throw Error("A single loading position requires a rigid vehicle");
    return {
      ...finish(
        "trucks",
        new TruckPen(level).render(units, undefined, budget),
        truckFinish.substance,
        truckFinish.palette(p),
        [0, apron, unit.d.length / 2],
      ),
      // Consume assembly declarations only on a verified terminal read.
      // Reuse the same units; never redraw, prepare proxies or re-roll paint.
      *slots() {
        for (const t of units)
          for (const part of t.parts) if (part.last >= level) yield* truckSlots(t, part);
      },
    };
  },
};

/** @param freight - Cargo and passenger rail are different functional offers.
 * @returns A single stationary car on a physical stretch of straight track.
 * The possible approach to its end is pedestrian, not a railway simulation. */
function rail(freight: boolean): SiteAssetOffer {
  return {
    name: freight ? "Boxcar" : "Tram",
    label: freight ? "Boxcar siding" : "Passenger tram siding",
    services: [
      "move:Transport",
      "move:Rail",
      ...(freight ? ["move:Freight"] : ["move:Transit", "move:Passenger"]),
    ],
    parcel: {
      widthM: 4.5,
      depthM: 22,
      affinity: { period: 0.41, richness: freight ? 0.34 : 0.64 },
    },
    frontage: { kind: "landing", member: (slot) => slot === "bed.platform" },
    support: siding,
    inspect: contacts("rail"),
    survey(style, _floors, seed, level) {
      const colour = sitePalette(style, seed);
      const p = trainParameters({
        kind: freight ? "boxcar" : "tram",
        era: era(style),
        gauge,
        bodyPaint: colour.roof,
        secondaryPaint: colour.render,
        accentPaint: colour.accent,
      });
      return finish(
        "trains",
        new TrainPen(level).render(train(p, seed), undefined, budget),
        trainFinish.substance,
        trainFinish.palette(p),
        [0, railHead, p.length / 2],
      );
    },
  };
}
const plane: SiteAssetOffer = {
  name: "Jet",
  label: "Airfield aircraft stand",
  services: ["move:Transport", "move:Passenger", "move:Private", "move:Air"],
  parcel: { widthM: 20, depthM: 20, affinity: { period: 0.83, richness: 0.92 } },
  frontage: pavement,
  support: hardstand(19.8, 19.8),
  inspect: contacts("gear"),
  survey(style, _floors, seed, level) {
    const colour = sitePalette(style, seed);
    const p = planeParameters({
      family: "airplane",
      length: 14 + style.richness,
      width: 2.5,
      height: 2.4,
      span: 16,
      era: era(style),
      futurism: Math.round(Math.max(0, style.period - 0.5) * 200),
      skinPaint: colour.render,
      accentPaint: colour.roof,
      tailPaint: colour.accent,
    });
    return finish(
      "aircraft",
      new PlanePen(level).render(aircraft(p, seed).parts, undefined, budget),
      skin,
      planePalette(p),
      [0, apron, 0],
    );
  },
};

/** Installed semantic offers for stationary transport. A single use can qualify
 * many roles: e.g. freight with road use selects a lorry, with rail a boxcar.
 * Their actual tyres, glass, chassis and infrastructure share one World owner. */
export const siteVehicles = siteAssetPack(
  "move",
  "1.0.0",
  {
    Transport: "Transport berth",
    Passenger: "Passenger transport",
    Private: "Private travel",
    Transit: "Public transit",
    Freight: "Goods transport",
    Road: "Road vehicle",
    Rail: "Rolling stock",
    Air: "Air travel",
  },
  [car, coach, delivery, rail(false), rail(true), plane],
);
