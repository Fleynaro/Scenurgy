import type { GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import {
  decodeTieParameters,
  tieDefaults,
  tieFields,
  type TieControls,
} from "../../shared/tie/parameters";
export const interceptorDesign = starKey("tie-in-v1"),
  interceptorProvider = starKey("tieInterceptor");
/** The references show folded foils, a long positive-Z overhang and an
 * open lateral notch. Same pod geometry and cockpit fields as the TIE/ln. */
const extra = [
  { key: "notch", label: "Opening height", min: 1.35, max: 2.15, step: 0.01, unit: "m" },
  { key: "cant", label: "Inward fold", min: 12, max: 40, step: 1, unit: "°" },
  { key: "shoulder", label: "Forward end of waist", min: 0.58, max: 1.13, step: 0.01, unit: "m" },
  { key: "rake", label: "Tip chord forward extent", min: 0.22, max: 1.22, step: 0.01, unit: "m" },
] as const;
export type InterceptorControls = TieControls & {
  readonly [K in (typeof extra)[number]["key"]]: number;
};
export type InterceptorParameters = InterceptorControls & {
  readonly design: typeof interceptorDesign;
};
export const interceptorDefaults: InterceptorControls = {
  ...tieDefaults,
  span: 7.52,
  height: 5.38,
  chord: 7.65,
  taper: 71,
  gauge: 0.13,
  rim: 0.16,
  hub: 0.54,
  hullColor: 0x8b99b0,
  edgeColor: 0x687891,
  panelColor: 0x1a2130,
  channels: 31,
  notch: 1.84,
  cant: 31,
  shoulder: 0.78,
  rake: 0.61,
};
/** Restrict panel dimensions so the inward tips never cross the pod and
 * the short trailing chord stays positive at independent control extremes. */
export const interceptorFields: readonly GalleryField[] = [
  ...tieFields.map((f) => {
    if (f.kind !== "range") return f;
    switch (f.key) {
      case "span":
        return { ...f, min: 6.7 };
      case "height":
        return { ...f, min: 4.7, max: 6.35 };
      case "chord":
        return { ...f, min: 6.1 };
      case "taper":
        return { ...f, min: 59, max: 77, label: "Chord ahead of hub" };
      default:
        return f;
    }
  }),
  ...extra.map((f) => ({ ...f, kind: "range" as const, group: "Fold and sweep" })),
];
/** @param source - Sparse inspector patch or complete recipe. @returns An
 * independently sealed edition. Do not let a classic recipe masquerade as one. */
export function decodeInterceptor(source: unknown): InterceptorParameters {
  if (!source || typeof source !== "object" || Array.isArray(source))
    throw new ContractFault("InvalidRequirement", "/interceptor", "Expected object");
  const merged = { ...interceptorDefaults, ...source };
  for (const f of interceptorFields)
    if (f.kind === "range") {
      const value = merged[f.key as keyof InterceptorControls];
      if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        value < f.min ||
        value > f.max ||
        (f.step === 1 && !Number.isInteger(value))
      )
        throw new ContractFault(
          "InvalidRequirement",
          "/interceptor/" + f.key,
          "Invalid TIE/IN assignment",
        );
    }
  const { notch, cant, shoulder, rake, ...common } = merged;
  return { ...decodeTieParameters(common, interceptorDesign), notch, cant, shoulder, rake };
}
