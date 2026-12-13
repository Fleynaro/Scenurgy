import { parseSymbol } from "@scenurgy/contracts";
import type { SiteFitOut, SiteStackFitOut } from "@scenurgy/settlement-pack/fit-out";
import type {
  SiteProviderLink,
  SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists/input";
import { fitDwelling } from "./fit-out";
import { stackedHouse, stackRecess, measuredEntrance, mountHouse } from "./houses/open-slab";

/** @param flat - Retained ground-floor supplier. @param vertical - Distinct
 * capability measuring complete stacks, including every approach and ramp.
 * @returns A new local candidate for the existing Housing + Habitable roles.
 * The authoritative floor count is not smuggled into a new semantic symbol.
 * The common service surface is a real single sheet, never every floor at once. */
export function fitStoreys(flat: SiteFitOut, vertical: SiteStackFitOut): SiteProviderPack {
  const old = fitDwelling(flat);
  const part = Object.freeze({ ...vertical });
  const id = parseSymbol(part.provider, "/open-stack/provider");
  if (
    !Object.is(part.contract, "open-stack/v1") ||
    !/^\d+\.\d+\.\d+$/u.test(part.version) ||
    typeof part.build !== "function" ||
    typeof part.verify !== "function" ||
    part.interior.surface !== flat.interior.surface ||
    part.interior.aisle !== flat.interior.aisle ||
    part.interior.margin !== flat.interior.margin ||
    part.interior.headroom !== flat.interior.headroom
  )
    throw RangeError("Unbound storey or contact policy");
  const version = part.stepsPerStorey === undefined ? "1.2.0" : "1.2.1",
    type = "built:StackedHouse",
    provider = "built:build.StackedHouse",
    service = "built:Habitable";
  const offer: SiteProviderLink = {
    type,
    form: type,
    provider,
    version: [version, part.contract, id, part.version].join("/"),
    ...(part.stepsPerStorey !== undefined && { stepsPerStorey: part.stepsPerStorey }),
    services: ["built:Housing", service],
    floors: 2,
    maxFloors: 4,
    width: 1,
    depth: 1,
    water: false,
    entrance: true,
    useApproach: false,
    parcel: { widthM: 23, depthM: 22, minFloors: 2 },
    build(frame, item, _width, depth, seed, access) {
      if (item.support !== "land") throw RangeError("Not a dry stack");
      const p = stackedHouse(item.style, seed, item.floors, part.stepsPerStorey),
        h = stackRecess(p, depth);
      mountHouse(frame, p, h, seed, depth / item.depth, !!access);
      part.build(frame, h, item.style, seed);
    },
    verify(item, mesh) {
      if (item.support !== "land" || item.floors < 2 || item.floors > 4) return false;
      const width = item.width * mesh.coverage.cellSize,
        depth = item.depth * mesh.coverage.cellSize;
      const p = stackedHouse(item.style, 0, item.floors, part.stepsPerStorey),
        h = stackRecess(p, depth);
      const { min, max } = mesh.bounds;
      if (
        mesh.owners.length !== 1 ||
        mesh.owners[0]?.id !== item.id ||
        Math.max(-min[0], max[0]) > width / 2 + 0.00003 ||
        min[2] < -depth / 2 - 0.00003 ||
        Math.abs(max[2] - depth / 2) > 0.00003 ||
        min[1] < -0.081 ||
        min[1] > 0 ||
        max[1] < p.plinth + p.storeyHeight * p.floors - 0.00003 ||
        max[1] > 30 ||
        !measuredEntrance(h, mesh)
      )
        return false;
      return part.verify(h, mesh);
    },
  };
  return {
    ...old,
    version,
    recipes: [...old.recipes, offer],
    symbols: [
      ...old.symbols,
      {
        id: type,
        kind: "type",
        label: "Fitted multi-storey dwelling",
        parents: [service, "site:House"],
      },
      {
        id: provider,
        kind: "provider",
        label: "Fit internal vertical circulation inside a native residence",
        outputs: [type],
      },
    ],
    usage: {
      ...old.usage,
      [service]:
        "One to four occupied storeys with connected landings and a clear central route. Link ground-floor supplies with site:servedBy.",
    },
  };
}
