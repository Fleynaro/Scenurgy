import { parseSymbol } from "@scenurgy/contracts";
import type {
  SiteSharedFitOut,
  SiteFitOut,
  SiteStackFitOut,
} from "@scenurgy/settlement-pack/fit-out";
import type {
  SiteProviderLink,
  SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists/input";
import { fitStoreys } from "./stack-fit-out";
import { acceptsCut, mountWing, sharedSection, sharedWing } from "./apartments/shared-core";
import { measuredCore } from "./apartments/measure-core";

/** @param flat - Existing flat-house contact policy.
 * @param vertical - Supplier for empty residential shells.
 * @param shared - Independent provider for host-owned decks.
 * @returns An optional successor. The new service avoids advertising a
 * private furnishing surface on a communal patterned floor. Exterior-only
 * Apartments remain available under their unchanged design and constraints. */
export function fitApartments(
  flat: SiteFitOut,
  vertical: SiteStackFitOut,
  shared: SiteSharedFitOut,
): SiteProviderPack {
  const old = fitStoreys(flat, vertical);
  const part = Object.freeze({ ...shared });
  const id = parseSymbol(part.provider, "/deck-stack/provider");
  if (
    !Object.is(part.contract, "deck-stack/v1") ||
    !/^\d+\.\d+\.\d+$/u.test(part.version) ||
    typeof part.reserve !== "function" ||
    typeof part.build !== "function" ||
    typeof part.verify !== "function"
  )
    throw RangeError("Unbound shared access");
  const version = "1.3.0",
    type = "built:CommonApartments",
    provider = "built:build.CommonApartments";
  const service = "built:SharedAccess",
    operation = "built:use.SharedAccess";
  const offer: SiteProviderLink = {
    type,
    form: type,
    provider,
    version: [version, part.contract, id, part.version].join("/"),
    services: ["built:Housing", "built:MultiFamily", service, "site:Shelter"],
    width: 1,
    depth: 1,
    water: false,
    entrance: true,
    useApproach: false,
    floors: 3,
    maxFloors: 4,
    parcel: { widthM: 31, depthM: 25, minFloors: 2 },
    build(frame, item, _width, depth, seed, access) {
      if (item.support !== "land") throw RangeError("No dry bearing");
      const p = sharedWing(item.style, seed, item.floors),
        h = sharedSection(p, depth);
      const cut = part.reserve(h);
      mountWing(frame, p, h, cut, seed, depth / item.depth, !!access);
      part.build(frame, h, cut, item.style, seed);
    },
    verify(item, mesh) {
      const width = item.width * mesh.coverage.cellSize,
        depth = item.depth * mesh.coverage.cellSize;
      const { min, max } = mesh.bounds;
      if (
        item.support !== "land" ||
        item.floors < 2 ||
        item.floors > 4 ||
        mesh.owners.length !== 1 ||
        mesh.owners[0]?.id !== item.id ||
        min[0] < -width / 2 - 0.00003 ||
        max[0] > width / 2 + 0.00003 ||
        min[2] < -depth / 2 - 0.00003 ||
        Math.abs(max[2] - depth / 2) > 0.00003 ||
        min[1] < -0.221 ||
        min[1] > 0 ||
        max[1] > 30
      )
        return false;
      // Host variation can reflect the shaft. Readback receives the
      // transferred geometry, not a trusted author-supplied handedness.
      const controls = sharedWing(item.style, 0, item.floors);
      for (const stairSide of ["left", "right"] as const) {
        const p = { ...controls, stairSide };
        const h = sharedSection(p, depth),
          cut = part.reserve(h);
        if (acceptsCut(h, cut) && measuredCore(p, h, cut, mesh) && part.verify(h, cut, mesh))
          return true;
      }
      return false;
    },
  };
  return {
    ...old,
    version,
    recipes: [...old.recipes, offer],
    symbols: [
      ...old.symbols,
      {
        id: service,
        kind: "type",
        label: "Shared interior access",
        parents: ["built:MultiFamily"],
      },
      {
        id: operation,
        kind: "operation",
        label: "Require connected communal landings",
        signature: { args: [{ kind: "entity" }], result: { kind: "boolean" } },
      },
      {
        id: type,
        kind: "type",
        label: "Apartment wing with common access",
        parents: [service, "built:Housing", "site:Shelter", "site:Tower"],
      },
      {
        id: provider,
        kind: "provider",
        label: "Connect a native shared gallery to private cells",
        outputs: [type],
      },
    ],
    uses: [...(old.uses ?? []), { type: service, operation }],
    usage: {
      ...old.usage,
      [service]:
        "Two to four floors with a dry common entrance, connected sloped passages and private room banks. No dedicated furnishing surface.",
    },
  };
}
