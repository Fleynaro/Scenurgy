import { parseSymbol } from "@scenurgy/contracts";
import type { SiteFitOut } from "@scenurgy/settlement-pack/fit-out";
import type {
  SiteProviderLink,
  SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists/input";
import { siteBuildings } from "./site";
import { measuredEntrance, mountHouse, openHouse, recess } from "./houses/open-slab";

/** @param supplier - Explicit local link, not a role or function from the wire.
 * @returns An optional successor edition. The same exterior-only suppliers
 * stay available. The new one owns one grade and one placed body; the second
 * builder fills its clearance rather than asking for an adjacent parcel.
 * A different partition implementation or version changes the recipe digest. */
export function fitDwelling(supplier: SiteFitOut): SiteProviderPack {
  const part = Object.freeze({ ...supplier, interior: Object.freeze({ ...supplier.interior }) });
  const id = parseSymbol(part.provider, "/open-slab/provider");
  if (
    !Object.is(part.contract, "open-slab/v1") ||
    !/^\d+\.\d+\.\d+$/u.test(part.version) ||
    typeof part.build !== "function" ||
    typeof part.verify !== "function"
  )
    throw RangeError("Unbound interior supplier");
  const version = "1.1.0";
  const type = "built:OpenHouse",
    provider = "built:build.OpenHouse",
    service = "built:Habitable";
  const operation = "built:use.Habitable";
  const offer: SiteProviderLink = {
    type,
    form: type,
    provider,
    version: [version, part.contract, id, part.version].join("/"),
    services: ["built:Housing", service],
    floors: 1,
    maxFloors: 1,
    width: 1,
    depth: 1,
    water: false,
    entrance: true,
    useApproach: false,
    // The largest shell is 12.4 by 14.4 m. Reserve 1.8 m of clear grade
    // on every edge for projection, stoop and the last piece of street.
    parcel: { widthM: 16, depthM: 18 },
    build(frame, item, _width, depth, seed, access) {
      if (item.floors !== 1 || item.support !== "land") throw RangeError("Not a dry floorplate");
      const p = openHouse(item.style, seed),
        h = recess(p, depth);
      mountHouse(frame, p, h, seed, depth / item.depth, !!access);
      part.build(frame, h, item.style, seed);
    },
    verify(item, mesh) {
      const width = item.width * mesh.coverage.cellSize,
        depth = item.depth * mesh.coverage.cellSize;
      const { min, max } = mesh.bounds;
      // The style fixes dimensional obligations, not a second build. Paint
      // and trim variation belong to the target tier and never locate a door.
      const h = recess(openHouse(item.style, 0), depth);
      return (
        item.floors === 1 &&
        item.support === "land" &&
        mesh.owners.length === 1 &&
        mesh.owners[0]?.id === item.id &&
        Math.max(-min[0], max[0]) <= width / 2 + 0.00003 &&
        min[2] >= -depth / 2 - 0.00003 &&
        Math.abs(max[2] - depth / 2) < 0.00003 &&
        min[1] >= -0.081 &&
        min[1] <= 0 &&
        max[1] <= 16 &&
        measuredEntrance(h, mesh) &&
        part.verify(h, mesh)
      );
    },
  };
  return {
    ...siteBuildings,
    version,
    symbols: [
      ...siteBuildings.symbols,
      { id: service, kind: "type", label: "Walkable fitted home", parents: ["built:Housing"] },
      {
        id: operation,
        kind: "operation",
        label: "Require a connected interior",
        signature: { args: [{ kind: "entity" }], result: { kind: "boolean" } },
      },
      {
        id: type,
        kind: "type",
        label: "Residence with measured internal doorways",
        parents: [service, "site:House"],
      },
      {
        id: provider,
        kind: "provider",
        label: "Fit a native façade to interior partitions",
        outputs: [type],
      },
    ],
    uses: [...(siteBuildings.uses ?? []), { type: service, operation }],
    usage: {
      ...siteBuildings.usage,
      [service]:
        "Single occupied storey with a clear central route. Link interior supplies with site:servedBy.",
    },
    // Only this role offers measured furnishing space. Do not claim the
    // separate stock shelter contact, which would double-book work surfaces.
    contacts: [
      ...(siteBuildings.contacts ?? []),
      ...["site:Work", "site:Rest", "site:Storage", "site:Sleep", "site:Light"].map(
        (dependency) => ({
          parent: service,
          dependency,
          interior: part.interior,
        }),
      ),
    ],
    recipes: [...siteBuildings.recipes, offer],
  };
}
