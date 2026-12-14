import { parseSymbol } from "@scenurgy/contracts";
import type {
  SiteFittedDeck,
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
    (part.nativeSlotPin !== undefined &&
      (typeof part.nativeSlotPin !== "string" ||
        !/^[a-zA-Z0-9.-]{1,192}$/u.test(part.nativeSlotPin))) ||
    !/^\d+\.\d+\.\d+$/u.test(part.version) ||
    typeof part.reserve !== "function" ||
    typeof part.build !== "function" ||
    typeof part.verify !== "function"
  )
    throw RangeError("Unbound shared access");
  const seat = part.stepSeat && Object.freeze({ ...part.stepSeat });
  if (
    seat !== undefined &&
    (!Number.isSafeInteger(seat.count) ||
      seat.count < 2 ||
      seat.count > 32 ||
      !Number.isFinite(seat.insetM) ||
      seat.insetM <= 0 ||
      seat.insetM >= 1)
  )
    throw RangeError("Invalid shared stair seat");
  const version = part.nativeSlotPin ? "1.3.2" : seat ? "1.3.1" : "1.3.0",
    type = "built:CommonApartments",
    provider = "built:build.CommonApartments";
  const service = "built:SharedAccess",
    operation = "built:use.SharedAccess";
  const offer: SiteProviderLink = {
    type,
    form: type,
    provider,
    version: [
      version,
      part.contract,
      id,
      part.version,
      ...(part.nativeSlotPin ? [part.nativeSlotPin] : []),
    ].join("/"),
    ...(part.nativeSlotPin && { verifySlots: "native/v1" as const }),
    ...(seat && { stepsPerStorey: seat.count, stepPanelInsetM: seat.insetM }),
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
      const p = sharedWing(item.style, seed, item.floors, seat?.count),
        h = sharedSection(p, depth, seat);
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
      const controls = sharedWing(item.style, 0, item.floors, seat?.count);
      for (const stairSide of ["left", "right"] as const) {
        const p = { ...controls, stairSide };
        const h = sharedSection(p, depth, seat),
          cut = part.reserve(h);
        if (
          acceptsCut(h, cut) &&
          measuredCore(p, h, cut, mesh) &&
          (part.nativeSlotPin ? part.verify(h, cut, mesh, item.style) : part.verify(h, cut, mesh))
        )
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
      [service]: seat
        ? "Two to four floors with a dry entrance, retained shared landings and measured stair access."
        : "Two to four floors with a dry common entrance, connected sloped passages and private room banks. No dedicated furnishing surface.",
    },
  };
}

/** @param flat - Single-plate contribution. @param vertical - Private
 * house contribution. @param fitted - Independently pinned donor reader.
 * @returns A successor edition only. Exterior-only apartments, the old
 * shared access capability and all historical installs stay unchanged.
 * This input specifies *where* an independent object is supported; its
 * native geometry, materials and lifetime remain with its own supplier. */
export function furnishApartments(
  flat: SiteFitOut,
  vertical: SiteStackFitOut,
  fitted: SiteFittedDeck,
): SiteProviderPack {
  const part = Object.freeze({ ...fitted });
  if (typeof part.locate !== "function") throw RangeError("No private cell grants");
  const old = fitApartments(flat, vertical, part);
  const seat = part.stepSeat && Object.freeze({ ...part.stepSeat });
  const operation = "built:inUnit",
    service = "built:SharedAccess",
    version = part.nativeSlotPin ? "1.4.2" : part.stepSeat ? "1.4.1" : "1.4.0";
  return {
    ...old,
    version,
    symbols: [
      ...old.symbols,
      {
        id: operation,
        kind: "operation",
        label: "Bind one furnishing to a local room",
        signature: {
          args: [{ kind: "entity" }, { kind: "entity" }, { kind: "text" }],
          result: { kind: "boolean" },
        },
      },
    ],
    usage: {
      ...old.usage,
      [service]:
        "Connected shared galleries on two to four storeys with optional room-scoped furnishings.",
      [operation]:
        "Use together with site:servedBy(host, item). Address format floor.left|right.cell, counting floors from the street and cells from the rear, starting at 1.",
    },
    contacts: [
      ...(old.contacts ?? []),
      ...["site:Sleep", "site:Storage", "site:Rest", "site:Light"].map((dependency) => ({
        parent: service,
        dependency,
        // Keep every body away from the interior finish; the cross-aisle
        // fits a resident and a turn inside the 1.68 m cell opening.
        interior: {
          scope: "socket/v1" as const,
          bearing: "native-floor/v1" as const,
          surface: "private.deck",
          margin: 0.3,
          headroom: 2.25,
          aisle: 1.36,
        },
      })),
    ],
    recipes: old.recipes.map((row) =>
      !row.services.includes(service)
        ? row
        : {
            ...row,
            version: version + "/" + row.version,
            socketOperation: operation,
            locateSocket(item, depth, seed, address) {
              const h = sharedSection(
                sharedWing(item.style, seed, item.floors, seat?.count),
                depth,
                seat,
              );
              return part.locate(h, address);
            },
          },
    ),
  };
}
