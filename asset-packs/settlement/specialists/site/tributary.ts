import { freezeData } from "@scenurgy/contracts";
import type { SiteProviderPack } from "./installation";
import type { TributaryGrant } from "../../site/regions/tributary-grant";
import type { StationBox } from "../../site/regions/contracts";
import type { Cell } from "../../site/model";

export type { TributaryGrant } from "../../site/regions/tributary-grant";

const permits = new WeakMap<SiteProviderPack, TributaryGrant>();
/** @param grant - Requested physical limits from the installing host,
 * not an operation in a request, plan or saved terrain detail.
 * @returns An explicit signed growth policy. Link it with the measured
 * graded field and regional authority, not an arbitrary height callback.
 * Do not accept config by trusting a matching namespace or version. */
export function tributarySitePack(grant: TributaryGrant): SiteProviderPack {
  const { river, bank, extentM, reachM, springMm, gradePermille, excluded } = grant;
  const integer = (v: unknown, min: number, max: number): v is number =>
    typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max;
  if (
    typeof river !== "string" ||
    !/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(river) ||
    !["left", "right", "either"].includes(bank) ||
    !integer(extentM, 16, 256) ||
    !integer(reachM, 3, extentM) ||
    !integer(springMm, 0, 64000) ||
    !integer(gradePermille, 1, 195) ||
    !Array.isArray(excluded) ||
    excluded.length > 16
  )
    throw RangeError("Invalid spring licence");
  // Snapshot only a finite scalar rectangle at a time. The grant may
  // carry neither a sampler nor a retained reference to an occupancy map.
  const point = (p: unknown): Cell => {
    if (
      !Array.isArray(p) ||
      p.length !== 2 ||
      !integer(p[0], -(2 ** 24), 2 ** 24) ||
      !integer(p[1], -(2 ** 24), 2 ** 24)
    )
      throw RangeError("Invalid signed reservation");
    return [p[0], p[1]];
  };
  const boxes = Array.from(excluded, (b: StationBox) => {
    const min = point(b.min),
      end = point(b.end);
    if (min[0] >= end[0] || min[1] >= end[1]) throw RangeError("Empty signed reservation");
    return { min, end };
  });
  const pack: SiteProviderPack = freezeData({
    namespace: "tributary",
    version: "1.0.0",
    symbols: [],
    recipes: [],
  });
  permits.set(
    pack,
    freezeData({ river, bank, extentM, reachM, springMm, gradePermille, excluded: boxes }),
  );
  return pack;
}

/** @param path - Installation input, before any descriptor projection.
 * @returns Only the sealed field profile associated with this object. */
export const tributaryPermit = (path: SiteProviderPack) => permits.get(path);
