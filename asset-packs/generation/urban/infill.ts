import { walkResidents } from "./walk-residents";
import { garageThreshold, installedGarageThreshold, type GarageThreshold } from "./garage-threshold";
import { panelDoors, regionalSkyline } from "../resolver/regional";
import { certifyBoardingBay, planWaitingBay } from "./stop-waiting";
import { educationActivity } from "./education-activity";
import { recoverCornerWorkyards, type WorkyardCorner } from "./corner-workyards";
import type { ParishLease } from "./parish/court";
import { design } from "../resolver/regional-stock";
import { groveShade, loopPlanting } from "./grove-shade";
import { groveTrail } from "./grove-path";
import { groveLoop } from "./grove-loop";
import { featherGarden, featherPromenade, featherServiceVerge, panelEdges } from "./garden-edge";
import { gatePath, gateVisible } from "./village-gates";
import { promenadeStock } from "./promenade-stock";
import { courtyardAccess, type CourtGate } from "./court-access";
import {
  periodAt,
  periodPermits,
  periodPriority,
  PERIOD_FRONTAGES,
  type Permit,
} from "./period-sites";
import { courtPlanting } from "./court-planting";
import { fuelBeds } from "./fuel-yard";
import { fuelAccess, type FuelSurvey } from "./fuel-access";
import { formerGarageGarden, opposedGarageCourt } from "./garage-court";
import { garageYard } from "./garage";
import { fittedGround, residentialGround } from "./parcel-ground";
import { panelCourt, restBay } from "./panel";
import { threeStairOffer } from "./three-stair";
import { panelPair } from "./panel-pair";
import { reservedCourt, reservedCourtStockFits } from "./reserved-courtyard";
import { screenedCourt } from "./screened-court";
import { longMotorCourt, longMotorStockFits, longResidentialCourt, motorEstateLand } from "./long-residential-court";
import { longEstateYardStock } from "./long-estate-yard";
import { offerRoomyFamilyKit } from "./estate-family-install";
import { estateBankSizes, longEstatePocketPlants } from "./long-estate-pockets";
import { screenedPlanting } from "./screened-planting";
import { estateAmenities } from "./estate-amenities";
import { estateDoorBeds } from "./estate-door-beds";
import { estateGradeSlot, estateGradeStockFits } from "./estate-grade";
import { residentialBlock } from "./residential-block";
import { fitYardParking, parkingNativeFits, sharedYardAccess } from "./yard-parking";
import { estateParking, estateParkingMatches } from "./estate-parking";
import { estateParkingDemand, estateParkingHome, type EstateParkingHome } from "./estate-parking-demand";
import { sharedBlockCourts, type SharedBlockCourt } from "./shared-block-court";
import { rearCourtMatches, rearCourtParking, rearCourtRole } from "./rear-court-parking";
import { yardParkingEdge } from "./yard-parking-edge";
import { innerYardPocket, innerYardStockFits } from "./inner-yard";
import { innerYardLightSlots, seatInnerYardLight } from "./inner-yard-light";
import { innerYardRestSlots } from "./inner-yard-rest";
import { cornerResidentsAnchors, cornerResidentsSlots } from "./corner-residents";
import { panelBorders } from "./panel-borders";
import { panelPathLight } from "./panel-light";
import { attributedSite, localProgramme, regionalSite, regionalStock } from "./regional";
import { ruralRow } from "./medieval-rural-stock";
import { tradingRow } from "./trade";
import { ribbonUse } from "./lodging";
import { riverStock } from "./riverside";
import { shareCourses } from "./courses-share";
import { spinney, rough } from "./grove";
import { estateGardenStock } from "./estate-garden";
import { ribbonPocketStock } from "./ribbon-pocket";
import { fitFitnessGround } from "./sports/fitness-project";
import type {
  Asset,
  Instance,
  Issue,
  LandUse,
  Lod,
  PageInput,
  Parts,
  Reservation,
  ResolveRequest,
  Surface,
  XZ,
} from "../contracts";
import { boundsOf, dice, inBounds, owner } from "../core";
import { expand, pointBounds, touches } from "../core/spatial";
import { frontages, type Parcel } from "./frontage";
import { gardenStock, groundUse, openUse, type Plan } from "./garden";
import { streetAtlases } from "./atlas";
import { gardenGrass } from "./sward";
import { panelSward } from "./panel-sward";
import { entryGarden, entryIntent } from "./entry-garden";
import { clearQuarterEntry, quarterEntryColour, quarterEntryPlates } from "./quarter-entrances";
import { bed, sodBanks } from "./terrace";
import { retainedFoundation, type ContactStock } from "./retained-foundation";
import { rolledGardenBank } from "./rolled-garden-bank";
import { industrialCourt, resolveWorkyard, workyardApproachId } from "./industrial-court";
import { productionApproachId } from "./industrial-production";
import { districtCottage } from "./soft-district";
import { civicFrontage, inferredWardOffer, isLandmark, neighbourhoodInstitution } from "./civic";
import { nurseryCourt, nurseryStock } from "./nursery-court";
import { civicSquare, civicStockFits } from "./civic-square";
import { institutionApproach } from "./institution-approach";
import { retreatStock, squareRetreat } from "./square-retreat";
import { siteUse } from "./worksites";
import { completeConstruction } from "./construction-yard";
import { workdayFront } from "./workday-frontage";
import { neighbourhoodErrands } from "./neighbourhood-errands";
import { parkRoomStock } from "./park-rooms";
import { groceryOffer } from "./grocery-frontage";
import { dualFrontageBounds, dualFrontageReach, dualFrontageStockFits,
  dualFrontGrocery, mayHaveDualFrontage, mayHavePrivateRearCourt, privateRearCourt } from "./dual-front-grocery";
import { clubhouse } from "./club";
import { homestead } from "./homestead";
import { buildHomeEnclosure, homeEnclosurePlan } from "./home-enclosure";
import { privateEstateEdge, privateSector, privateSectorFenceMeshes } from "./private-sector";
import { privateBoundary, privateBoundaryPlan } from "./private-boundary";
import { furnishPrivateLot } from "./private-lot-program";
import { furnishResidentialRear, wantsWalkYard, type NativeMeasure, type YardMeasure } from "./private-motor-program";
import { pavementRise } from "./forecourt";
import { corners, offset, relative } from "./metric";
import type { streets } from "./network";

import { pockets, type Kind, type Slot } from "./pockets";

/** @param lot - A physical parcel, not a named district preset.
 * @param pick - Independent channels for use, height and stock.
 * @returns Ranked classes that genuinely fit this part of the town.
 * The employment gradient affects both height and land use. Gothic finish
 * alone never converts a contemporary office into a medieval cottage. */
function zoning(lot: Parcel, pick: (key: string) => number, cottage = false): Kind[] {
  const { width, depth, centerScore, density, village, context } = lot;
  const use = pick("use"),
    h = pick("vertical");
  // Live-work fronts use the ordinary apartment builder with fully resolved
  // pedestrian floors. Avoid parking ramps and anonymous office towers in
  // these narrow addresses on a transit corridor.
  if (lot.ribbon && context.era !== "medieval") {
    const floors = 2 + Math.floor(h * (2 + 3 * centerScore));
    return [
      {
        classId: "apartment",
        params: {
          width: 17 + Math.floor(11 * pick("bay")) / 10,
          depth: 13,
          floors,
          footprint: use < 0.19 ? "soft" : "bar",
          groundUse: ribbonUse(use),
          ...(lot.guestAccess ? { guestFloors: floors - 1 } : { balconies: 0.15 * pick("ledge") }),
        },
      },
    ];
  }
  const weight = density * (0.24 + 0.76 * centerScore) * lot.urbanity;
  const mass = (floors: number) => Math.max(2, Math.round(2 + (floors - 2) * lot.urbanity));
  const house = {
    classId: "house",
    params: { floors: 1 + Math.floor(h * 2.4) },
  };
  const inn: Kind = { classId: "tavern" };
  if (village || context.era === "medieval")
    return use < 0.06 + 0.25 * centerScore ? [inn, house] : [house];
  // Prefer an actual run of houses on local streets. Keep occasional
  // neighbourhood services at corners; an urbanity of one only means
  // "inside" and must not convert a low-density suburb into a CBD.
  if (!lot.court && !lot.exposed && (cottage || density <= 0.53 || lot.urbanity < 0.58)) {
    const corner = lot.station === 0 || lot.station + 1 === lot.count;
    if (!corner || lot.urbanity < 0.4 || pick("corner-store") > 0.19) return [house];
    return [
      { classId: "commercial", params: { floors: 1, purpose: "shop", groundUse: "retail" } },
      house,
    ];
  }
  const tower = {
    classId: "commercial",
    params: { floors: mass(3 + Math.floor((8 + 40 * weight) * (0.26 + 0.74 * h))) },
  };
  const apartment = {
    classId: "apartment",
    params: { floors: mass(2 + Math.floor((6 + 21 * weight) * (0.28 + 0.72 * h))) },
  };
  if (lot.urbanity < 0.58 && pick("garden-homes") > lot.urbanity) return [house];
  if (lot.court || lot.exposed) {
    // Medium-height corners leave space and daylight at the large crossing.
    // The innermost wedges are public courtyards, not more curtain walls.
    const frontage = width >= 25 && depth >= 21 && use > 0.42 ? "commercial" : "apartment";
    return [
      {
        classId: frontage,
        params: { floors: mass(2 + Math.floor(h * (lot.court ? 5 : 7))) },
      },
      house,
    ];
  }
  const choices: Kind[] = [];
  if (width >= 20 && depth >= 21 && use < 0.11 * (1 - centerScore) ** 2)
    choices.push({ classId: "industrial" });
  if (width >= 25 && depth >= 21 && use > 0.98 - 0.8 * centerScore * density * lot.urbanity)
    choices.push(tower);
  if (width >= 20 && depth >= 16 && (weight > 0.46 || use > 0.48 - 0.6 * centerScore))
    choices.push(apartment);
  choices.push(house);
  return choices;
}

const dwellingFreeUses = ["industrial", "service"] as const satisfies readonly LandUse[];

/** A native catalogue class does not alone describe a household: the
 * historic shop row can have homes upstairs, or be civic on both levels.
 * @param lot - Signed parent address. @param slot - Its surveyed building offer.
 * @param candidate - One unbuilt stock option. @param input - The same request
 * context, origin and seed as native construction.
 * @returns Whether this option would allocate a dwelling. */
function forHousehold(lot: Parcel, slot: Slot, candidate: Kind, input: PageInput) {
  if (candidate.classId === "house" || candidate.classId === "apartment" ||
      candidate.classId === "merchant-house" || candidate.classId === "masonry-house")
    return true;
  const upper = candidate.params?.upperUse;
  if (upper !== undefined) return upper === "residential";
  if (candidate.providerId !== "russia.historic") return false;
  const request = stockRequest(input, lot, slot, candidate, input.contextAt(slot.at));
  return design(request, "historic-row").upperUse === "residential";
}

/** Automatic household ensembles are indivisible. A rejected house must
 * leave behind neither its side garage, path, fence nor a cut in the
 * public sidewalk. Slot rectangles are in the same frame used in the
 * rotated native envelope test, so roofs and wings fit within them too.
 * Do not evict manually placed objects: they do not go through divide().
 * @param lot - Complete owner plot. @param input - Uncropped land-use query.
 * @param survey - Adjacent streets and existing access already measured.
 * @param skipCivic - Retry the unmodified baseline after failed civic stock.
 * @returns Only whole automatic programmes admitted before road cuts. */
function divide(lot: Parcel, input: PageInput, survey?: FuelSurvey, skipCivic = false, skipWorkyard = false, skipInnerYard = false, skipProduction = false, skipDualFrontage = false): Slot[] {
  const slots = planFrontage(lot, input, survey, skipCivic, skipWorkyard, skipInnerYard, skipProduction, skipDualFrontage);
  const overlap = input.landUseOverlap;
  if (!overlap) return slots;
  const vacant = () => !skipWorkyard && survey && !lot.industrialCorner &&
    input.contextAt(lot.at).landUse === "industrial" ? industrialCourt(lot,input,survey,"logistics") ?? [] : [];
  if (!slots.length) return vacant();
  const choices = slots.flatMap(slot => {
    const homes = slot.options.filter(offer => forHousehold(lot, slot, offer, input));
    return homes.length ? [{ slot, homes }] : [];
  });
  if (!choices.length) return slots;
  const blocked = (at: XZ, width: number, depth: number) =>
    overlap(corners(at, lot.yaw, width, depth), dwellingFreeUses);
  const parcelBlocked = blocked(lot.at, lot.width, lot.depth);
  const household = choices.some(({ slot, homes }) =>
    homes.some(home => home === slot.options[0]));
  if (household && (parcelBlocked || slots.some(slot => blocked(slot.at, slot.width, slot.depth)))) {
    // Reuse only land that was about to become empty; a compatible existing shop,
    // manual asset, or signed transport programme retains its original priority.
    if (!skipWorkyard && survey) {
      const use = input.contextAt(lot.at).landUse;
      if (use === "service") return industrialCourt(lot, input, survey, "service") ?? [];
      if (use === "industrial") return industrialCourt(lot, input, survey, "compact") ?? vacant();
    }
    return [];
  }
  // A compatible primary shop/civic offer keeps its plot; a failed native
  // fit cannot resurrect a prohibited residential fallback on that plot.
  const filtered = new Map(choices.flatMap(({slot, homes}) =>
    parcelBlocked || blocked(slot.at, slot.width, slot.depth)
      ? [[slot, { ...slot, options: slot.options.filter(offer => !homes.includes(offer)) }] as const]
      : []));
  const remaining = filtered.size ? slots.map(slot => filtered.get(slot) ?? slot) : slots;
  // Preserve any actually admitted prior land programme. Entirely empty
  // choices are not reserved, including a prohibited last-resort dwelling.
  return remaining.some(slot=>slot.options.length) ? remaining : vacant();
}

/** @param lot - Unobstructed land from kerb to rear yard.
 * @param input - Immutable drawing and seed.
 * @returns Non-intersecting strips along an entrance. Keep clear space at
 * the door centre, and give a footway a separate civic/service margin. */
function planFrontage(lot: Parcel, input: PageInput, survey?: FuelSurvey, skipCivic = false, skipWorkyard = false, skipInnerYard = false, skipProduction = false, skipDualFrontage = false): Slot[] {
  const { id, yaw, depth, verge } = lot;
  if (lot.industrialCorner)
    return !skipWorkyard&&survey ? industrialCourt(lot,input,survey,"compact")??[] : [];
  let { at, width } = lot;
  const pick = (tag: string) => dice(input.map.seed, id + ":" + tag);
  // Optional lots do not own the adjoining land. Skip a straddling
  // modern programme before offering any provider or proxy, including its
  // forecourt and accessories, not just the building's centre.
  if (
    input.protectedLand &&
    lot.context.era !== "medieval" &&
    input.protectedLand(
      corners(
        offset(at, yaw, 0, (verge + lot.kerbReach) / 2),
        yaw,
        Math.max(width, lot.pavingWidth),
        depth + verge + lot.kerbReach,
      ),
    )
  )
    return [];
  if (lot.context.era === "medieval") {
    if (lot.context.tradition === "warm-masonry") return lot.hill ?? [];
    if (lot.context.tradition === "rural-croft") return ruralRow(lot, input.map.seed);
    if (lot.context.tradition === "timber-merchant" && !lot.bench && !lot.green)
      return tradingRow(lot, input.map.seed);
    const options = zoning(lot, pick);
    return [
      { id, at, width, depth, options, step: 0 },
      ...pockets(lot, input.map.seed, options[0]?.classId ?? "house", 0),
    ];
  }
  // Region is addressed by the building pivot. An authored American
  // courtyard within a wider Russian city must not inherit its street.
  lot = attributedSite(lot, input);
  // On a graded residential frontage only the measured house, attached
  // wing and their graded garden may occupy this reservation.
  if (lot.quayAccess) return [lot.quayAccess];
  if (lot.parkWalk) return [...lot.parkWalk.slots];
  if (lot.promenade) return promenadeStock(lot, input.map.seed, pavementRise);
  if (lot.bank) return riverStock(lot, lot.bank, input.map.seed, pavementRise);
  if (lot.estateGarden) return estateGardenStock(lot, input.map.seed, pavementRise);
  if (lot.ribbonPocket) return ribbonPocketStock(lot, input.map.seed, pavementRise);
  if (lot.green) return spinney(lot, input.map.seed, pavementRise);
  if (lot.terraceCourt) return [...lot.terraceCourt];
  if (lot.bench) return homestead(lot, input.map.seed, pavementRise) ?? [];
  if (survey && !skipWorkyard && input.landUseCovers) {
    const court = industrialCourt(lot, input, survey, "industrial", !skipProduction);
    if (court) return court;
  }
  const options = zoning(lot, pick, districtCottage(lot,input.map.seed));
  const local = localProgramme(lot, input.map.seed);
  if (local && (local.classId !== "house" || options[0]?.classId === "house"))
    options.unshift(local);
  const slots: Slot[] = [];
  const park = openUse(lot, input.map.seed);
  const rural = lot.village;
  const step = rural ? 0 : pavementRise;
  const landmark = civicFrontage(lot, input.map.seed, input.map.features, input.landUseOverlap);
  if (landmark && !park) options.unshift(landmark);
  const primary = options[0]?.classId ?? "house";
  const site = !landmark && !park && siteUse(lot, primary, input.map.seed, step);
  if (site) return survey?.lots ? fuelAccess(lot, input, site, survey) ?? site : site;
  // Keep the existing civic and motor orders. One physically admitted
  // light workplace can replace an ordinary dwelling proposal, not a zone.
  if (!skipWorkyard && survey && !park && !landmark && lot.districtBias === "work" &&
      (primary === "apartment" || primary === "house") && pick("work-front") < .70) {
    const court = industrialCourt(lot,input,survey,"inferred");
    if (court) return court;
  }
  if (!landmark && !park && local && survey) {
    const candidate = garageYard(lot, input.map.seed, step);
    const court = candidate && opposedGarageCourt(lot, input, candidate, survey);
    if (court) return court;
    if (candidate && options[0]?.classId === "apartment") {
      // Reserve a feasible house's existing side wing before offering a
      // passive pocket. Merely being next to a route is not a signed access.
      const existingDrive = lot.driveFront && options[0] === local &&
        courtyardAccess(lot, local, stockRequest(input, lot, { id, at, width, depth, options, step }, local, lot.context), input, step);
      if (!existingDrive) {
        const garden = formerGarageGarden(lot, input, candidate, survey);
        if (garden) return garden;
      }
    }
    // A proposal without a signed flat, local site falls through to the
    // ordinary programme; it never brings a public-facing row with it.
  }
  if (!park && primary === "house" && step) {
    const home = (survey && privateSector(lot, input, step, local, survey)) ??
      homestead(lot, input.map.seed, step, local, input.contextAt) ??
      (survey && privateEstateEdge(lot, input, step, local, survey));
    if (home) return home;
  }
  const shop = lot.ribbon ? options[0]?.params?.groundUse : landmark?.params?.groundUse;
  const purpose =
    shop === "retail" || shop === "hospitality" || shop === "lobby" || shop === "private"
      ? shop
      : groundUse(lot, primary, input.map.seed);
  if (step && lot.panelPairFront && local && options[0] === local &&
      !park && !landmark && purpose === "private" &&
      (local.providerId === "russia.khrushchyovka" || local.providerId === "russia.brezhnevka")) {
    const request = (slot: Slot, choice: Kind) =>
      stockRequest(input, lot, slot, choice, input.contextAt(slot.at));
    // A drive lease and three certified envelopes are all-or-nothing.
    // The existing pedestrian pairs still have first refusal on leftovers.
    const extended=!skipInnerYard&&survey
      ? longMotorCourt(motorEstateLand(lot),input,survey.surface,request):undefined;
    const pair = extended ?? residentialBlock(lot, input, step, request, skipInnerYard ? undefined : survey?.surface) ??
      panelPair(lot, input, step, request, skipInnerYard ? undefined : survey?.surface);
    if (pair) return pair;
  }
  const boundary: Plan | undefined =
    step &&
    !park &&
    !options[0]?.providerId &&
    depth >= 22 &&
    width >= 17 &&
    (purpose === "service" ||
      (purpose === "private" && pick("privacy") < 0.31 + 0.5 * (1 - lot.urbanity)))
      ? purpose
      : undefined;
  // Sponsor only the central envelope. Never alter street furnishings,
  // a private boundary or a separate owner's child slots on the page seam.
  if (
    lot.recreation &&
    !park &&
    !landmark &&
    !boundary &&
    options[0] &&
    (purpose === "private" || purpose === "lobby")
  ) {
    const club = clubhouse(lot, input.map.seed, options[0]);
    if (club) options.unshift(club);
  }
  // Divide a first-class, full-depth access lease out of the street
  // wall BEFORE locating lights, landscaping, landing or frontage stock.
  // All normal and horizon owners make the same inventory decision.
  if (local && lot.driveFront && options[0] === local && !park && !boundary && !landmark) {
    const full: Slot = { id, at, width, depth, options, step };
    const request = stockRequest(input, lot, full, local, lot.context);
    const service = courtyardAccess(lot, local, request, input, step);
    if (service) {
      lot = service.adjusted;
      at = lot.at;
      width = lot.width;
      options[0] = service.option;
      slots.push(service.drive);
    }
  }
  // A nursery may only reuse an unpinned, ordinary civic address. The
  // signed driveway, clubhouse, retail programme and authored stock win.
  if (!skipCivic && step && survey && !park && !landmark && !slots.length && purpose === "lobby" &&
      local?.providerId === "russia.civic-commercial" && options[0] === local && !local.params) {
    const nursery = nurseryCourt(lot, input, survey, step);
    if (nursery) return nursery;
    const institution = neighbourhoodInstitution(lot, input, survey);
    if (institution) options.unshift(institution);
  }
  // A public court comes after dedicated venues and real access leases.
  // Only ordinary housing or an existing historic civic frontage may
  // furnish the hall; leave shops, theatres and construction stock alone.
  const civicHost = primary === "apartment" ||
    (primary === "commercial" && purpose === "lobby" && local?.providerId === "russia.historic");
  if (!skipCivic && step && survey && civicHost && !park && !landmark && !slots.length) {
    const civic = civicSquare(input, lot, step, survey);
    if (civic) return civic;
  }
  // Only a surviving, ordinary frontage can take a different stair rhythm.
  // The same updated offer reaches both the skyline and the fitted bed.
  if (step && !slots.length && !park && !landmark && !boundary && local &&
      options[0] === local && local.providerId === "russia.khrushchyovka") {
    const stock = stockRequest(input, lot, { id, at, width, depth, options, step }, local, lot.context);
    options[0] = threeStairOffer(lot, stock, input.map.seed, step) ?? local;
  }
  // Give existing yard, civic, garage and work leases first refusal. A
  // grocery reuses the already urbanised face, independently of those owners.
  if (step && survey && !slots.length && !park && !landmark && !boundary &&
      local && options[0] === local && local.providerId === "russia.khrushchyovka") {
    const request = stockRequest(input, lot, { id, at, width, depth, options, step }, local, lot.context);
    const dwell = !skipDualFrontage && privateRearCourt(lot, input, survey, request, local, step);
    if (dwell) return [{ id, at, width: dwell.buildingWidth, depth, options: [dwell.offer], step }, ...dwell.slots];
    const offer = groceryOffer(lot, input, survey, request, step);
    if (offer) {
      // The public shop and the private door bank may claim separate ramps
      // only before ordinary paving or furniture reserves either approach.
      const court = !skipDualFrontage && dualFrontGrocery(lot, input, survey, request, offer, step);
      if (court) return [{ id, at, width: court.buildingWidth, depth, options: [court.offer], step }, ...court.slots];
      options.unshift(offer);
    }
  }
  // Pull a private facade back by reserving a symmetric 1.7 m garden
  // margin on both sides. Native and horizon projections keep one pivot.
  if (!park) slots.unshift({ id, at, width, depth: boundary ? depth - 3.4 : depth, options, step });
  const layout = park ?? boundary;
  const stock = layout ? gardenStock(lot, layout, input.map.seed, step) : [];
  const loop = layout === "walk" ? groveLoop(lot, input, stock) : undefined;
  const room = !loop && layout === "walk" ? walkResidents(lot,input,stock,step) : undefined;
  slots.push(...(loop ? groveShade(lot, input, loop.stock) : room?.stock ?? stock));
  // A single pad connects the actual door to the sidewalk regardless of
  // setbacks in the native facade. Public plazas share this level approach.
  let outsideStair: { axis: number; half: number } | undefined;
  let shopAxis: number | undefined;
  if (step) {
    // A clipped neighbour may already own the side-street return. Add only
    // the missing bit between the two passing strips once housing is fixed.
    // The survey is never grounds to uproot an entrance, park, or motor lease.
    const shared = primary === "apartment" && !park && lot.sharedWalkSeam;
    for (const link of lot.courtLink ? [lot.courtLink] : shared ? [shared] : lot.returns)
      slots.push({
        ...link,
        options: link.options.map((k) => ({ ...k, params: { ...k.params, rise: step } })),
      });
    const w = lot.pavingWidth;
    const length = verge + lot.kerbReach + depth;
    // The road pad may be owned by another page. Compute from the same
    // uncut lot request here rather than searching current-page instances.
    const main = slots[0], offer = main?.options[0];
    const housing = !layout && main?.id === lot.id && offer && lot.context.region === "russia"
      ? stockRequest(input, lot, main, offer, lot.context) : undefined;
    const court = housing?.providerId ? panelCourt(lot, housing, input.map.seed, step) : undefined;
    const ground = !court && housing ? residentialGround(lot, housing, step) : undefined;
    if (court) {
      slots.push(...court.furniture);
      shopAxis = "shopAxis" in court.paving ? court.paving.shopAxis : undefined;
      if (court.paving.centreSpur) outsideStair = { axis: court.paving.axes, half: restBay.half };
    }
    if (ground) slots.push(...ground);
    else slots.push({
      id: id + ":paving",
      at: offset(at, yaw, 0, depth * 0.5 + verge + lot.kerbReach - length * 0.5),
      width: w,
      depth: length,
      options: [
        {
          classId: "public-paving",
          params: {
            width: w,
            depth: length,
            rise: step,
            ...(layout && { layout, apron: verge + lot.kerbReach }),
            ...loop?.paving,
            ...(room && { walkRoom:room.kind }),
            ...court?.paving,
          },
        },
      ],
    });
  }
  slots.push(
    ...pockets(
      lot,
      input.map.seed,
      park
        ? "park"
        : purpose === "service"
          ? "industrial"
          : purpose === "hospitality" || purpose === "retail"
            ? "commercial"
            : primary,
      step,
      outsideStair,
    ).flatMap(child => {
      if (shopAxis === undefined) return [child];
      const allows = (p: Slot) => Math.abs(relative(lot.at, lot.yaw, p.at).x - shopAxis!) >=
        1.29 + p.width / 2;
      if (!allows(child)) return [];
      if (!child.boarding || child.boarding.slots.every(allows)) return [child];
      const { boarding: _, ...old } = child;
      return [old];
    }),
  );
  return slots;
}

/** @param input - Planning revision, not viewer coordinates.
 * @param lot - Oriented frontage. @param slot - Physical parcel partition.
 * @param option - One stable native stock candidate. @param context - Inherited local axes.
 * @returns One recipe shared by distant projection and measured native detail. */
function stockRequest(
  input: PageInput,
  lot: Parcel,
  slot: Slot,
  option: Kind,
  context: Parcel["context"],
): ResolveRequest {
  const { id, width, depth } = slot;
  // Shared street stock comes from a few local suppliers. Its cohort
  // and template key do not change when an adjacent page is evicted.
  // An unrelated authored point under the eave must not turn a
  // protected lot into a modern recipe during projection.
  if (lot.context.era === "medieval" && context.era !== "medieval")
    context = { ...context, era: "medieval" };
  const kind = option.classId;
  // The frame and roof belong to the lease, never a shared street kit.
  const trade =
    kind === "masonry-house" ||
    kind === "masonry-loggia" ||
    kind === "masonry-court" ||
    kind === "merchant-house" ||
    kind === "coaching-inn" ||
    kind === "market-stall";
  const cohort = trade
    ? id
    : kind === "public-paving" ||
        (slot.streetside === "square" && (kind === "shrub" || kind === "tree")) ||
        (slot.streetside && kind !== "tree" && kind !== "shrub" && kind !== "planter")
      ? 0
      : Math.floor(
          dice(input.map.seed, id + ":supplier") *
            (id === lot.id ? (isLandmark(option) ? 64 : 9) : 3),
        );
  const seed = Math.floor(
    dice(input.map.seed, lot.source + ":" + kind + ":" + String(cohort)) * 0x7fffffff,
  );

  // Compact settlements have no raised forecourt, so never enter the
  // wider homestead planner. Apply its local masonry offer at the final
  // house address, not the road or the settlement centre. Keep the same
  // nine supplier cohorts in native pages and the skyline. A reserved
  // timber home or an inn must never inherit these house-specific dials.
  const finish = lot.village && id === lot.id && kind === "house" &&
    !option.providerId && (context.urbanDetail ?? 1) > 0
    ? regionalStock(context)?.cottage?.(context, seed) : undefined;
  // The snow pass is allowed to change a supplier pigment, but cannot
  // change an authored colour pin. Preserve zoning (especially floors).
  const pins = finish ? { ...finish, mediterranean: 0 } : undefined;
  if (pins && context.snow) delete pins.roofColour;
  const planted = kind === "tree" || kind === "shrub";
  const porch = kind === "house" || kind === "tavern";
  return {
    id,
    ...option,
    ...(pins && { sheetCourses: true as const, params: { ...pins, ...option.params } }),
    ...(slot.streetside && { streetside: slot.streetside }),
    ...(slot.streetside && kind === "street-light" && context.region === "russia" && {streetDistrict:lot.source}),
    context,
    seed,
    lod: input.lod,
    ...(planted && { reserveLods: true }),
    // Only buildings adapt their dimensions to the lot. Reusing
    // the same kit request on wider kerbs shares e.g. a tree atlas.
    // The measured, rotated envelope test below still applies to all.
    ...(slot.perpendicular && { frontage: "private" as const, maxWidth: depth, maxDepth: width }),
    ...(slot.horizonMass && { frontage: "private" as const, maxWidth: width, maxDepth: depth }),
    ...(id === lot.id && {
      frontage: groundUse(regionalSite(lot, context, input.map.seed), kind, input.map.seed),
      maxWidth: width,
      maxDepth: porch ? depth - 1 : depth,
    }),
    ...(input.signal && { signal: input.signal }),
  };
}

export interface SharedEstatePlan {
  readonly plot: SharedBlockCourt;
  readonly slots: readonly Slot[];
  readonly baselineUnits: number;
}

function planningHome(input:PageInput,lot:Parcel,slot:Slot):EstateParkingHome|undefined{
  const offer=slot.options[0];
  if(offer?.classId!=="apartment"||offer.providerId!=="russia.khrushchyovka"&&offer.providerId!=="russia.brezhnevka")return;
  const request=stockRequest(input,lot,slot,offer,input.contextAt(slot.at));
  const shape=regionalSkyline(request), doors=panelDoors(request), floors=Number(shape?.floors);
  if(!Number.isInteger(floors)||floors<=0||!doors?.length)return;
  return {id:slot.id,providerId:offer.providerId,entrances:doors.length,floors,entranceSource:"metadata"};
}

/** Re-group only the automatic residential programmes with identical
 * stock family and floor count. Keep every entrance and estimated dwelling
 * while allowing a small wing to become part of a longer native building. */
function compactEstateBars(homes:readonly EstateParkingHome[]):readonly (readonly [EstateParkingHome,EstateParkingHome])[]{
  const groups=new Map<string,EstateParkingHome>();
  for(const home of homes){
    const key=JSON.stringify([home.providerId,home.floors]);
    const prior=groups.get(key);
    groups.set(key,{...home,entrances:home.entrances+(prior?.entrances??0)});
  }
  const [first,second]=groups.values();
  if(!first||groups.size>2)return [];
  const fits=(home:EstateParkingHome)=>home.entrances>=(home.providerId==="russia.brezhnevka"?1:2)&&home.entrances<=3;
  const offer=(a:EstateParkingHome,b:EstateParkingHome)=>[{...a,id:"first-bar"},{...b,id:"second-bar"}] as const;
  if(second)return fits(first)&&fits(second)?[offer(first,second),offer(second,first)]:[];
  const middle=Math.floor(first.entrances/2);
  return [middle,middle+1,middle-1].flatMap(n=>{
    const a={...first,entrances:n},b={...first,entrances:first.entrances-n};
    return fits(a)&&fits(b)?[offer(a,b)]:[];
  });
}
const nonEstateStock=new Set([
  "tower-crane","industrial","tram-depot","garage-row","sports-court","school","place-of-worship",
  "market-stall","play-slide","climbing-frame","sandpit","play-sandpit","commercial",
]);

/** @returns One group per signed block bank, BEFORE default site stock is
 * projected. The same pure decision is available to the skyline. Only
 * two ordinary private dwellings may donate space: a previous programme
 * with its own access, compound or distinct play never loses its rights.
 * A separate native commit still checks every asset before any lease moves. */
export function sharedEstatePlans(lots:readonly Parcel[],input:PageInput,survey:FuelSurvey): SharedEstatePlan[]{
  const out:SharedEstatePlan[]=[];
  const used=new Set<string>(), banks=new Set<string>();
  const programmes=new Map<string,EstateParkingHome|undefined>();
  for(const plot of sharedBlockCourts(lots,survey.plan,input,survey.surface)){
    const route=plot.lot,bank=JSON.stringify([route.source,route.corridor,route.block,route.yaw]);
    if(banks.has(bank)||plot.homes.some(a=>used.has(a.id)))continue;
    const homes:EstateParkingHome[]=[];
    for(const h of plot.homes){
      if(!programmes.has(h.id)){
        // A later optional shop/court split must not change the dwelling
        // count used to admit this established parking and play programme.
        const slots=divide(h,input,survey,false,false,false,false,true);
        const original=slots.find(x=>x.id===h.id);
        programmes.set(h.id,original&&!slots.some(p=>p.gate||p.sharedCourt||
          p.id!==h.id&&(p.options[0]?.classId==="apartment"||p.options.some(o=>
            ["play-slide","climbing-frame","sports-court","sandpit","play-sandpit","tower-crane"].includes(o.classId))))?
          planningHome(input,h,original):undefined);
      }
      const actual=programmes.get(h.id);
      if(actual)homes.push(actual);
    }
    // The wide-but-shallow form preserves the original paired lot limits.
    // Preflight all real walks, play, green and native stock rather than
    // growing the tract into the rear tree belt to get six parallel bays.
    if(route.width>=56&&route.depth>=35){
      const facing=plot.homes.flatMap(h=>divide(h,input,survey,false,false,false,false,true).map(slot=>({h,slot})));
      const held=facing.some(({slot})=>slot.gate||slot.sharedCourt||slot.options.some(option=>nonEstateStock.has(option.classId)));
      const plain=facing.filter(({slot})=>slot.options[0]?.classId==="apartment");
      if(!held&&plain.length>=3){
        const housed=plain.flatMap(({h,slot})=>{
          const model=planningHome(input,h,slot);return model?[model]:[];
        });
        const estimate=estateParkingDemand(housed,{kind:"compact",capacity:0,placed:0,hasVehicleAccess:true,
          centrality:route.context.centrality??route.centerScore,...(route.context.cost!==undefined&&{cost:route.context.cost})});
        if(housed.length===plain.length&&estimate.targetSpaces>=12){
          const request=(slot:Slot,offer:Kind)=>stockRequest(input,route,slot,offer,input.contextAt(slot.at));
          for(const option of compactEstateBars(housed)){
            const slots=longMotorCourt(route,input,survey.surface,request,6,option,true);
            if(!slots)continue;
            const served=slots.flatMap(slot=>{
              const house=planningHome(input,route,slot);return house?[house]:[];
            });
            const checked=estateParkingDemand(served,{kind:"compact",hasVehicleAccess:true,capacity:12,placed:12});
            if(served.length!==2||checked.estimatedDwellings!==estimate.estimatedDwellings)continue;
            out.push({plot,slots,baselineUnits:estimate.estimatedDwellings});
            banks.add(bank);
            for(const home of plot.homes)used.add(home.id);
            break;
          }
          if(banks.has(bank))continue;
        }
      }
    }
    const [one,two]=homes;
    if(!one||!two)continue;
    const estimate=estateParkingDemand(homes,{kind:"compact",capacity:0,placed:0,hasVehicleAccess:true,
      centrality:route.context.centrality??route.centerScore,
      ...(route.context.cost!==undefined&&{cost:route.context.cost})});
    if(estimate.targetSpaces<6)continue;
    const wanted=Math.floor(estimate.targetSpaces/2);
    const count=estateBankSizes.find(v=>v<=wanted&&v<=plot.maxBank);
    if(!count)continue;
    const request=(slot:Slot,offer:Kind)=>stockRequest(input,route,slot,offer,input.contextAt(slot.at));
    const slots=longMotorCourt(route,input,survey.surface,request,count,[one,two])??
      longMotorCourt(route,input,survey.surface,request,count,[two,one]);
    if(!slots)continue;
    const shares=slots.flatMap(slot=>{const home=planningHome(input,route,slot);return home?[home]:[];});
    const planned=estateParkingDemand(shares,{kind:"compact",capacity:count*2,placed:count*2,
      hasVehicleAccess:true});
    if(shares.length!==2||planned.estimatedDwellings!==estimate.estimatedDwellings)continue;
    out.push({plot,slots,baselineUnits:estimate.estimatedDwellings});
    banks.add(bank);
    for(const home of plot.homes)used.add(home.id);
  }
  return out;
}

/** Keep the original generator sites if a whole-group proof fails. */
export function combineSharedEstates(lots:readonly Parcel[], plans:readonly SharedEstatePlan[]) {
  const lost=new Set(plans.flatMap(p=>p.plot.homes.map(h=>h.id)));
  const winners=new Map(plans.map(p=>[p.plot.homes[0].id,p.plot.lot]));
  return lots.flatMap(h=>{
    const lot=winners.get(h.id);
    return lot?[lot]:lost.has(h.id)?[]:[h];
  });
}

/** @param lot - Exact same site as the active generator.
 * @param input - Local survey. @returns Unbuilt candidates; a tree across
 * the page line belongs to its root, not to the centre of the parcel. */
export function* massingOptions(lot: Parcel, input: PageInput, survey?: FuelSurvey, shared?:readonly Slot[]) {
  for (const slot of shared??divide(lot, input, survey)) {
    const first = slot.options[0]?.classId;
    if (
      slot.id !== lot.id &&
      !slot.perpendicular &&
      !slot.horizonMass &&
      first !== "tree" &&
      first !== "merchant-house" &&
      first !== "coaching-inn" &&
      first !== "garage-row" &&
      first !== "byre"
    )
      continue;
    if (!inBounds(input.bounds, slot.at)) continue;
    const context = input.contextAt(slot.at);
    yield {
      slot,
      options: slot.options.map((k) => stockRequest(input, lot, slot, k, context)),
    };
  }
}

/** @param lot - Complete claim, including both the pavement and the yard.
 * @param slots - Uncut allotments before crop, detail or stock acceptance.
 * @returns A narrower test for ornamental roots at oblique, private
 * addresses only. Infill enforces physical bounds against each allotment
 * below, so the actual retained eaves and wings cannot leave this rectangle.
 * Any skew return, irregular pad or unaccounted extension keeps the AABB. */
function claim(lot: Parcel, slots: readonly Slot[]): Reservation {
  const { id, bounds, yaw } = lot;
  const broad = { id, bounds };
  if (
    !lot.kerbReach ||
    lot.court ||
    lot.returns.length ||
    lot.ribbon ||
    lot.green ||
    lot.village ||
    lot.exposed
  )
    return broad;
  const pad = slots.find((s) => s.options[0]?.params?.layout === "garden-home");
  if (!pad || !slots.some((s) => s.id === id && s.options[0]?.classId === "house")) return broad;
  const { at, width, depth } = pad;
  for (const s of slots) {
    const p = relative(at, yaw, s.at);
    if (
      Math.abs(p.x) + s.width / 2 > width / 2 + 0.0001 ||
      Math.abs(p.z) + s.depth / 2 > depth / 2 + 0.0001
    )
      return broad;
  }
  // A distinct wider reservation (e.g. an extra path) must not silently
  // disappear just because the native stock happened to fit a tighter pad.
  const c = Math.abs(Math.cos(yaw)),
    sn = Math.abs(Math.sin(yaw));
  const dx = (c * width + sn * depth) / 2,
    dz = (c * depth + sn * width) / 2;
  if (
    Math.max(
      Math.abs(at.x - dx - bounds.min.x),
      Math.abs(at.z - dz - bounds.min.z),
      Math.abs(at.x + dx - bounds.max.x),
      Math.abs(at.z + dz - bounds.max.z),
    ) > 0.0001
  )
    return broad;
  return { ...broad, garden: { at, width, depth, yaw } };
}

/** @param homes - The same closed resident grouping as the measured yard.
 * @param lot - Cadastral context, not a population-wide car quota.
 * @param network - Retained street graph (optional real transit nearby).
 * @param kind - Whether this estate has a confirmed broad programme.
 * @param hasVehicleAccess - The native gate is still active; an existing
 * pedestrian-only path does not buy motor capacity. @param placed - Only
 * actually installed spaces. @returns Scenario diagnostics for selection
 * and inspection, separate from the builder recipe and authoring controls. */
function parkingReceipt(homes:readonly Pick<Instance,"id"|"providerId"|"classId"|"meshes"|"params">[],
  lot:Parcel,network:ReturnType<typeof streets>,kind:"compact"|"spacious",hasVehicleAccess:boolean,placed:number){
  const live=homes.map(a=>estateParkingHome(a)??{id:a.id,providerId:a.providerId,entrances:0,floors:0});
  const transit=network.pieces.some(r=>r.route.tram?.length&&Math.hypot(r.at.x-lot.at.x,r.at.z-lot.at.z)<165);
  return estateParkingDemand(live,{kind,hasVehicleAccess,capacity:placed,placed,
    centrality:lot.context.centrality??lot.centerScore,
    ...(transit&&{transitAccess:.8}),...(lot.context.cost!==undefined&&{cost:lot.context.cost})});
}

/**
 * @param input - Current page and class resolver.
 * @param surface - Bank cuts and graded land.
 * @param plan - Connected and retained physical street spans.
 * @param drives - Local road-owner requests, based on the uncut plan.
 * @returns Realized native stock. Reserve full plots on all observers, but
 * only the owner resolves each slot. No neighbour requests are recursive.
 */
export async function infill(
  input: PageInput,
  surface: Surface,
  plan: ReturnType<typeof streets>,
  drives = new Map<string, CourtGate["cut"][]>(),
): Promise<Parts & { readonly parishes: readonly ParishLease[]; readonly shedCuts: readonly GarageThreshold[] }> {
  const cornerTrials: WorkyardCorner[] = [];
  const originalLots = frontages(plan,input,surface,true,input.industrialCornerBanks && input.landUseCovers
    ? corner=>cornerTrials.push(corner) : undefined);
  const agreed:SharedEstatePlan[]=[];
  const prebuilt = new Map<string,Map<string,Asset>>();
  const baseSurvey={plan,surface,lots:originalLots.filter(l=>!l.fitness)};
  // The parcel and the cut have the same signed owner. A foreign survey
  // keeps its catalogue plots but never builds plate/yard/half a driveway.
  const estatePlans=sharedEstatePlans(originalLots,input,baseSurvey);
  const estateRight=new Set(estatePlans.flatMap(s=>s.plot.homes.map(h=>h.id)));
  for(const shared of estatePlans){
    const site=shared.plot.lot;
    if(!inBounds(input.bounds,site.at))continue;
    const built=new Map<string,Asset>();
    for(const slot of shared.slots){
      const choice=slot.options[0];
      if(!choice)break;
      const selected=await input.resolve(stockRequest(input,site,slot,choice,input.contextAt(slot.at)));
      if(selected.issue||choice.providerId&&choice.providerId!==selected.asset.providerId)break;
      const asset=slot.id.startsWith(site.id+longResidentialCourt+"yard-")?
        longEstateYardStock(slot,selected.asset,input,surface,site.yaw):
        longMotorStockFits(site,slot,selected.asset)?selected.asset:undefined;
      if(!asset)break;
      built.set(slot.id,asset);
    }
    if(built.size!==shared.slots.length)continue;
    prebuilt.set(site.id,built);
    agreed.push(shared);
  }
  const sharedSlots=new Map(agreed.map(s=>[s.plot.lot.id,s.slots]));
  const lots=combineSharedEstates(originalLots,agreed);
  const homeLots = lots.filter(p=>!p.fitness);
  if (cornerTrials.length) {
    const survey={plan,surface,lots:homeLots};
    lots.push(...recoverCornerWorkyards(cornerTrials,input,survey,lots,p=>divide(p,input,survey)));
  }
  const issues: Issue[] = [],
    instances: Instance[] = [];
  const required = new Map<string, XZ>();
  const pool = streetAtlases();
  const parishes: ParishLease[] = [];
  const shedCuts: GarageThreshold[] = [];
  const reservations: Reservation[] = [];
  // Adjacent owners see the same planting outline, even when the lot
  // itself is just across the seam. Do no extra work for skyline pages.
  const halo = expand(input.bounds, 7);
  // Quotas see all owned addressing slots even when a cropped demand
  // culls a façade later. No work in ordinary modern extents or Far.
  const permits: Permit[] = [];
  const historic = input.lod !== 2 && !!input.protectedLand;
  const leases = new Map<string, readonly Slot[]>();
  if (historic)
    for (const lot of lots) {
      if (lot.context.era !== "medieval" || !touches(lot.bounds, input.bounds)) continue;
      const slots = divide(lot, input);
      leases.set(lot.id, slots);
      for (const slot of slots) {
        const k = slot.options[0]?.classId;
        if (!k || !inBounds(input.bounds, slot.at)) continue;
        const score = periodPriority(slot.id, k, input.contextAt(slot.at), input.map.seed);
        if (Number.isFinite(score)) permits.push({ id: slot.id, score });
      }
    }
  const lamps = historic ? periodPermits(permits, PERIOD_FRONTAGES) : undefined;
  for (const lot of lots) {
    let local = touches(lot.bounds, input.bounds);
    if (lot.fitness) {
      if (!local || (input.crop && !touches(lot.bounds,input.crop))) continue;
      const group=await fitFitnessGround(lot,input,surface);
      if(!group)continue;
      reservations.push({id:lot.id,bounds:lot.bounds});
      const p=owner(lot.at);
      if(p.x!==input.page.x || p.z!==input.page.z) required.set(JSON.stringify(p),p);
      else instances.push(...group.map(i=>({...i,meshes:pool(i.meshes)})));
      continue;
    }
    const garden =
      input.lod !== 2 && lot.density >= 0.32 && lot.density <= 0.53 && touches(lot.bounds, halo);
    const roadOwner = lot.driveFront && inBounds(input.bounds, lot.driveFront.at);
    const survey = { plan, surface, lots:homeLots };
    // The local page can own a quiet-side mouth whose apartment is next
    // door. The extra probe uses the same fixed maximum verge, not this LOD.
    const acrossPage = !local && (mayHaveDualFrontage(lot) || mayHavePrivateRearCourt(lot)) &&
      touches(lot.bounds, expand(input.bounds, dualFrontageReach));
    let slots = local || garden || roadOwner || acrossPage
      ? (sharedSlots.get(lot.id) ?? leases.get(lot.id) ??
        divide(lot, input, survey, false, false, false, false, estateRight.has(lot.id))) : [];
    let certifiedStock: Map<string, Asset> | undefined;
    let dualBounds = dualFrontageBounds(lot, slots);
    if (dualBounds && touches(dualBounds, input.bounds)) {
      const needed = slots.filter(s => s.id === lot.id || s.options[0]?.classId === "public-paving");
      const received = new Map<string, Asset>();
      for (const s of needed) {
        const offer = s.options[0];
        if (!offer) break;
        const item = await input.resolve(stockRequest(input, lot, s, offer, input.contextAt(s.at)));
        if (item.issue || !dualFrontageStockFits(lot, s, item.asset)) break;
        received.set(s.id, item.asset);
      }
      if (received.size === needed.length) {
        certifiedStock = received;
        local = true;
      } else {
        dualBounds = undefined;
        slots = divide(lot, input, survey, false, false, false, false, true);
      }
    }
    if (!local && !garden && !roadOwner) continue;
    let admittedParkRoom=false;
    if(local&&lot.parkWalk?.room&&inBounds(input.bounds,lot.at)){
      const built=await parkRoomStock(lot.parkWalk.room,input,(s,k,c)=>stockRequest(input,lot,s,k,c));
      if(built){slots=[...slots,...built.slots];certifiedStock=built.stock;admittedParkRoom=true;}
    }
    let rearMotorCourt:Slot|undefined;
    const parkingReports=new Map<string,ReturnType<typeof parkingReceipt>>();
    let greenCourse: ReturnType<typeof groveTrail>;
    if (local && lot.green && slots.length) {
      const offer = groveTrail(lot,input,surface,plan,slots);
      const option = offer?.path.options[0];
      if (offer && option) {
        const response = await input.resolve(stockRequest(input,lot,offer.path,option,input.contextAt(offer.path.at)));
        // Missing optional gravel stock leaves the original grove, including
        // all of its brush. A seat must never float over an unbuilt path.
        if (!response.issue && response.asset.providerId === "base.public-paving" &&
            !response.asset.frontYaw && !response.asset.anchor?.x && !response.asset.anchor?.y &&
            !response.asset.anchor?.z &&
            Math.max(Math.abs(response.asset.min.x),Math.abs(response.asset.max.x))<=offer.path.width/2+.0001 &&
            Math.max(Math.abs(response.asset.min.z),Math.abs(response.asset.max.z))<=offer.path.depth/2+.0001 &&
            response.asset.meshes.some(m=>m.indices.length>0&&m.material==="grove-gravel")) {
          greenCourse=offer;
          certifiedStock=new Map([[offer.path.id,response.asset]]);
          slots=[...slots,offer.path,offer.seat];
        }
      }
    }
    if (local && slots.some(slot => workyardApproachId(slot.id))) {
      // All anchors have the same owner. Resolve the real hall thresholds
      // and the apron before changing any part of the street.
      const realize = (slot: Slot, offer: Kind) =>
        input.resolve(stockRequest(input, lot, slot, offer, input.contextAt(slot.at)));
      let resolved = await resolveWorkyard(slots, lot.yaw, realize);
      if (!resolved && slots.some(slot => productionApproachId(slot.id))) {
        // A missing fenced court never spends the older, verified loading
        // right. Check its exact native stock before making any road cut.
        const ordinary = divide(lot, input, survey, false, false, false, true);
        if (ordinary.some(slot => workyardApproachId(slot.id)))
          resolved = await resolveWorkyard(ordinary, lot.yaw, realize);
      }
      if (resolved) {
        slots = resolved.slots;
        certifiedStock = resolved.stock;
      } else slots = divide(lot, input, survey, false, true);
    }
    if (lot.industrialCorner && !slots.length) continue;
    if (local && !certifiedStock && slots.some(s=>s.id===lot.id+":crane")) {
      const site=attributedSite(lot,input);
      const active=await completeConstruction(site,slots,surface,input,(s,o,c)=>stockRequest(input,site,s,o,c));
      if(active){slots=[...active.slots];certifiedStock=active.stock;}
    }
    if (local && !certifiedStock) {
      const front=attributedSite(lot,input);
      const support=await workdayFront(front,input,survey,slots,(s,o,c)=>stockRequest(input,front,s,o,c));
      if(support){slots=[...support.slots];certifiedStock=support.stock;}
    }
    if (local && !certifiedStock && slots[0]?.options[0]?.params?.purpose === "shop") {
      const address=attributedSite(lot,input);
      const errands=await neighbourhoodErrands(address,input,survey,slots,(s,o,c)=>stockRequest(input,address,s,o,c));
      if(errands){slots=[...errands.slots];certifiedStock=errands.stock;}
    }
    const nursery = slots[0]?.id === lot.id + ":nursery:wing";
    if (local && (nursery || slots[0]?.id === lot.id + ":civic-square:hall")) {
      const resolved = new Map<string, Asset>();
      // A lost door or rejected slab cannot turn the host plot into an
      // orphan paved island. Reuse these exact bodies in normal projection.
      // All mandatory anchors share one owner; planting is optional.
      const mandatory = nursery ? slots.filter(s => !s.id.startsWith(lot.id + ":nursery:green:")) : slots.slice(0, 3);
      for (const slot of mandatory) {
        const offer = slot.options[0];
        if (!offer) break;
        const verified = await input.resolve(stockRequest(input, lot, slot, offer, input.contextAt(slot.at)));
        if (verified.issue) break;
        const stock = nursery ? nurseryStock(slot, verified.asset)
          : civicStockFits(slot, verified.asset) ? verified.asset : undefined;
        if (!stock) break;
        resolved.set(slot.id, stock);
      }
      if (resolved.size === mandatory.length) {
        certifiedStock = resolved;
        if (nursery) {
          const site = attributedSite(lot, input);
          const activity = await educationActivity(site, input, surface, slots, resolved,
            (slot, offer, ctx) => stockRequest(input, site, slot, offer, ctx));
          if (activity) {
            slots = activity.slots;
            certifiedStock = activity.stock;
          }
        }
      } else slots = divide(lot, input, survey, true);
    }
    if (local && !certifiedStock && slots[0]?.id===lot.id &&
        ["clinic","community"].includes(String(slots[0].options[0]?.params?.purpose))) {
      const wardLot=attributedSite(lot,input);
      const ward=await institutionApproach(wardLot,input,survey,slots,
        (slot,kind,context)=>stockRequest(input,wardLot,slot,kind,context));
      if(ward){slots=[...ward.slots];certifiedStock=new Map(ward.stock);}
      else {
        const root=slots[0]!, first=root.options[0];
        // The editor and the original lobby are prior claims. An
        // inferred institution may not leave a bare unsupported door.
        if(first&&inferredWardOffer(first))slots=[{...root,options:root.options.slice(1)},...slots.slice(1)];
      }
    }
    if (local && !certifiedStock) {
      const retreat = squareRetreat(lot, input, surface, plan, slots);
      if (retreat) {
        const offered = retreat.slab.options[0];
        const roofStock = new Map<string, Asset>();
        // No orphan seats or vanished fountain if the paved panel, roof or
        // either seat is unavailable. Use the same fitted assets to publish.
        for (const slot of offered ? retreat.replacements : []) {
          const option = slot.options[0];
          if (!option) break;
          const result = await input.resolve(stockRequest(input, lot, slot, option, input.contextAt(slot.at)));
          if (result.issue || !retreatStock(slot, result.asset)) break;
          roofStock.set(slot.id, result.asset);
        }
        if (offered && roofStock.size === retreat.replacements.length) {
          const course = { ...offered, params: { ...offered.params, squareAccess: true } };
          const base = await input.resolve(stockRequest(input, lot, retreat.slab, course, input.contextAt(retreat.slab.at)));
          if (!base.issue && base.asset.providerId === "base.public-paving" &&
              base.asset.meshes.some(m => m.part === "focus0" && m.indices.length > 0)) {
            roofStock.set(retreat.slab.id, base.asset);
            certifiedStock = roofStock;
            slots = slots.flatMap(s => s === retreat.focus ? retreat.replacements : [s]);
          }
        }
      }
    }
    if (local && slots.some(slot => slot.id.startsWith(lot.id + reservedCourt))) {
      const resolved = new Map<string, Asset>();
      for (const slot of slots) {
        const offer = slot.options[0];
        if (!offer) break;
        const verified = await input.resolve(stockRequest(input, lot, slot, offer, input.contextAt(slot.at)));
        if (verified.issue || !reservedCourtStockFits(slot, verified.asset)) break;
        resolved.set(slot.id, verified.asset);
      }
      if (resolved.size === slots.length) {
        certifiedStock = resolved;
        const additions = estateAmenities(lot, input, surface, slots);
        if (additions) {
          const furniture = new Map<string, Asset>();
          // Optional social uses have a separate all-or-nothing contract.
          // A missing supplier must not remove an existing entrance/play suite.
          for (const slot of additions) {
            for (const option of slot.options) {
              const result = await input.resolve(stockRequest(input, lot, slot, option, input.contextAt(slot.at)));
              if (!result.issue && reservedCourtStockFits(slot, result.asset)) {
                furniture.set(slot.id, result.asset);
                break;
              }
            }
            if (!furniture.has(slot.id)) break;
          }
          if (furniture.size === additions.length) {
            for (const [id, stock] of furniture) resolved.set(id, stock);
            slots = [...slots, ...additions];
          }
        }
        // Finish only a free outboard ground edge. Missing bank stock or
        // unsuitable ground never undoes this already installed programme.
        const shoulder = estateGradeSlot(lot, input, surface, slots);
        const recipe = shoulder?.options[0];
        if (shoulder && recipe) {
          const received = await input.resolve(stockRequest(input, lot, shoulder, recipe, input.contextAt(shoulder.at)));
          if (!received.issue && estateGradeStockFits(shoulder, received.asset)) {
            resolved.set(shoulder.id, received.asset);
            slots = [...slots, shoulder];
          }
        }
      } else slots = divide(lot, input, survey, false, false, true);
    }
    let expandedMotorEstate=false;
    if((local||roadOwner)&&slots.some(s=>s.id.startsWith(lot.id+longResidentialCourt))){
      const ready=prebuilt.get(lot.id);
      const built=ready??new Map<string,Asset>();
      const site=motorEstateLand(lot);
      for(const slot of ready?[]:slots){
        const offer=slot.options[0];
        if(!offer)break;
        const hit=await input.resolve(stockRequest(input,lot,slot,offer,input.contextAt(slot.at)));
        if(hit.issue||(offer.providerId&&hit.asset.providerId!==offer.providerId))break;
        // Play and rest stock are part of the same signed lease. Only
        // locally contained yard finishes may replace its displayed stock.
        const stock=slot.id.startsWith(lot.id+longResidentialCourt+"yard-")
          ? longEstateYardStock(slot,hit.asset,input,surface,lot.yaw)
          : longMotorStockFits(site,slot,hit.asset)?hit.asset:undefined;
        if(!stock)break;
        built.set(slot.id,stock);
      }
      if(built.size===slots.length){
        const homeSlots=slots.filter(s=>s.options[0]?.classId==="apartment");
        const homes=homeSlots.flatMap(s=>{const a=built.get(s.id);return a?[{...a,id:s.id}]:[];});
        const id=lot.id+longResidentialCourt+"parking", deck=built.get(id);
        if(deck)parkingReports.set(id,parkingReceipt(homes,lot,plan,"spacious",true,Number(deck.params.bays)));
        const extra=await offerRoomyFamilyKit(site,input,surface,slots,built,(slot,offer)=>
          input.resolve(stockRequest(input,lot,slot,offer,input.contextAt(slot.at))));
        if(extra)slots=extra.slots;
        certifiedStock=extra?.stock??built;expandedMotorEstate=!!lot.spaciousEstate||!!ready;
      }else slots=divide(lot,input,survey,false,false,true);
    }
    if (local && slots.some(s => s.id.startsWith(lot.id + screenedCourt))) {
      const installed = new Map<string, Asset>();
      for (const slot of slots) {
        const offer = slot.options[0];
        if (!offer) break;
        const received = await input.resolve(stockRequest(input, lot, slot, offer, input.contextAt(slot.at)));
        if (received.issue || (offer.providerId && received.asset.providerId !== offer.providerId) ||
            !innerYardStockFits(slot, received.asset)) break;
        installed.set(slot.id, received.asset);
      }
      // A rejected fitting, broken section or missing ground kit restores
      // the original campaign. Never commit only its orphan frontage strip.
      if (installed.size === slots.length) certifiedStock = installed;
      else slots = divide(lot, input, survey, false, false, true);
    }
    if (local) {
      const pocket = slots.filter(slot => slot.id.startsWith(lot.id + innerYardPocket));
      if (pocket.length) {
        // Keep the old residential court/shade if any added provider fails.
        // The existing signed road entrance never depends on the play stock.
        const resolved = new Map<string, Asset>();
        for (const slot of pocket) {
          const offer = slot.options[0];
          if (!offer) break;
          const verified = await input.resolve(stockRequest(input, lot, slot, offer, input.contextAt(slot.at)));
          if (verified.issue || !innerYardStockFits(slot, verified.asset)) break;
          resolved.set(slot.id, verified.asset);
        }
        if (resolved.size === pocket.length) {
          certifiedStock = resolved;
          const offered = innerYardLightSlots(lot, input, surface, slots, resolved);
          const fixtures: { slot: Slot; asset: Asset }[] = [];
          for (const slot of offered) {
            const option = slot.options[0];
            if (!option) break;
            const result = await input.resolve(stockRequest(input, lot, slot, option, input.contextAt(slot.at)));
            if (result.issue) break;
            const seated = seatInnerYardLight(slot, result.asset);
            if (!seated) break;
            fixtures.push({ slot: seated, asset: result.asset });
          }
          if (fixtures.length && fixtures.length === offered.length) {
            for (const item of fixtures) resolved.set(item.slot.id, item.asset);
            slots = [...slots, ...fixtures.map(item => item.slot)];
          }
          // Quiet-use stock is optional. Only a complete native offer may
          // change this edge; rejection keeps all certified equipment intact.
          const rest = innerYardRestSlots(lot, input, surface, slots, resolved);
          if (rest.length) {
            const quiet = new Map<string, Asset>();
            for (const slot of rest) {
              const option = slot.options[0];
              if (!option) break;
              const received = await input.resolve(stockRequest(input, lot, slot, option, input.contextAt(slot.at)));
              if (received.issue || !innerYardStockFits(slot, received.asset)) break;
              quiet.set(slot.id, received.asset);
            }
            if (quiet.size === rest.length) {
              for (const [id, stock] of quiet) resolved.set(id, stock);
              slots = [...slots, ...rest];
            }
          }
        } else slots = divide(lot, input, survey, false, false, true);
      }
    }
    if (local) {
      const room = cornerResidentsSlots(lot, input, surface, slots);
      const base = room.length ? cornerResidentsAnchors(lot, slots) : undefined;
      if (base) {
        const admitted = new Map<string, Asset>();
        const all = [...Object.values(base), ...room];
        for (const slot of all) {
          const option = slot.options[0];
          if (!option) break;
          const item = await input.resolve(stockRequest(input, lot, slot, option, input.contextAt(slot.at)));
          if (item.issue || !innerYardStockFits(slot, item.asset)) break;
          admitted.set(slot.id, item.asset);
        }
        // A missing approach or any failed asset leaves the old corner
        // housing unchanged. Never add an isolated terrace or furniture.
        if (admitted.size === all.length) {
          certifiedStock ??= new Map<string, Asset>();
          for (const [id, stock] of admitted) certifiedStock.set(id, stock);
          slots = [...slots, ...room];
        }
      }
      const conventional=rearCourtRole(lot,input,slots);
      if(conventional) {
        const {house,footing,lane}=conventional;
        const stock=await input.resolve({...stockRequest(input,lot,house,house.options[0]!,input.contextAt(house.at)),lod:1});
        const base=stockRequest(input,lot,footing,footing.options[0]!,input.contextAt(footing.at));
        const large=stock.issue?undefined:estateParking(lot,input,surface,slots,conventional,base,stock.asset);
        const rear=large??(stock.issue?undefined:rearCourtParking(lot,input,surface,slots,conventional,base,stock.asset));
        if(rear) {
          const road=await input.resolve(stockRequest(input,lot,rear.drive,rear.drive.options[0]!,input.contextAt(rear.drive.at)));
          const parked=await input.resolve(stockRequest(input,lot,rear.paving,rear.paving.options[0]!,input.contextAt(rear.paving.at)));
          // No gap in the verge if the separate paving or altered driveway
          // was refused. The existing public cut never changes location.
          if(!road.issue&&!parked.issue&&(large?estateParkingMatches(large,road.asset,parked.asset):rearCourtMatches(rear,road.asset,parked.asset))){
            certifiedStock??=new Map<string,Asset>();
            certifiedStock.set(rear.drive.id,road.asset);
            certifiedStock.set(rear.paving.id,parked.asset);
            if(!stock.issue) parkingReports.set(rear.paving.id,
              parkingReceipt([{...stock.asset,id:house.id}],lot,plan,"compact",true,large?Number(parked.asset.params.bays):1));
            slots=[...slots.map(s=>s===lane?rear.drive:s),rear.paving];
            rearMotorCourt=rear.paving;
          }
        }
      }
      const parkingRole=sharedYardAccess(lot,input,slots);
      if (parkingRole) {
        const measured=new Map<string,Asset>();
        // Measure one independent detail tier. A crop or Far mesh cannot
        // relax the footprint that a full-resolution car and resident use.
        for (const slot of parkingRole.stock) {
          const option=slot.options[0];
          if (!option) break;
          const request=stockRequest(input,lot,slot,option,input.contextAt(slot.at));
          const exact=(input.lod===1 ? certifiedStock?.get(slot.id):undefined);
          const read=exact ? {asset:exact,issue:undefined} : await input.resolve({...request,lod:1});
          if(read.issue) break;
          measured.set(slot.id,read.asset);
        }
        const parking=fitYardParking(lot,input,surface,parkingRole,measured);
        if (parking) {
          const driveway=await input.resolve(stockRequest(input,lot,parking.drive,parking.drive.options[0]!,input.contextAt(parking.drive.at)));
          const pocket=await input.resolve(stockRequest(input,lot,parking.paving,parking.paving.options[0]!,input.contextAt(parking.paving.at)));
          if(!driveway.issue&&!pocket.issue&&parkingNativeFits(parking,driveway.asset,pocket.asset)) {
            // The cut and new surface are one transaction. Keep the complete
            // original resident paths and street if either producer rejects.
            slots=[...slots.map(s=>s===parkingRole.drive?parking.drive:s),parking.paving];
            certifiedStock??=new Map<string,Asset>();
            certifiedStock.set(parking.drive.id,driveway.asset);
            certifiedStock.set(parking.paving.id,pocket.asset);
            const edge=yardParkingEdge(lot,input,parking);
            if (edge) instances.push({...edge,meshes:pool(edge.meshes)});
          }
        }
      }
    }

    if (roadOwner || local) for (const slot of slots) {
      if (!slot.gate) continue;
      const { road, cut } = slot.gate;
      // Fuel and garage courts register their own centreline, not a house return.
      // A halo observer must never submit the owner's cut a second time.
      if (!roadOwner && !plan.pieces.some(p => p.id === road && inBounds(input.bounds, p.at))) continue;
      const bank = drives.get(road) ?? [];
      bank.push(cut);
      drives.set(road, bank);
    }
    if (lot.parkWalk) {
      reservations.push(...lot.parkWalk.footprint.map((bounds, i) => ({ id: lot.id + ":" + String(i), bounds })));
      if(admittedParkRoom) reservations.push(...(lot.parkWalk.room?.footprint??[]).map((bounds,i)=>({id:lot.id+":room:"+i,bounds})));
    }
    else reservations.push(expandedMotorEstate&&lot.spaciousEstate ? {id:lot.id,bounds:lot.spaciousEstate.bounds}
      : garden ? claim(lot, slots) : { id: lot.id, bounds: dualBounds ?? lot.bounds });
    if (!local) continue;
    // Natural ground remains the only terrain inside a spinney. The
    // planted layer shares the oriented plot, not the road's broad AABB.
    if (lot.green && input.lod < 2 && !inBounds(input.bounds, lot.at)) {
      const address = owner(lot.at);
      required.set(JSON.stringify(address), address);
    } else if (lot.green && (!input.crop || touches(input.crop, lot.bounds))) {
      const brush = rough(lot, surface, input.map.seed, input.lod, greenCourse?.exclusion);
      if (brush) instances.push({ ...brush, meshes: pool(brush.meshes) });
    }
    // Soil and trunk use the same anchor, bounds, crop and page owner.
    // Resolve the soil first and commit it only if its tree fits too.
    const planting: Instance[] = [];
    const boarding = slots.find(slot => slot.boarding)?.boarding;
    const acceptedBoarding = boarding && await certifyBoardingBay(lot, slots, boarding, input.lod,
      (slot, lod) => input.resolve(stockRequest({ ...input, lod }, lot, slot, slot.options[0]!, input.contextAt(slot.at))),
      { offset, relative, grade: p => surface.groundAt(p) });
    if (acceptedBoarding) {
      const byId = new Map(acceptedBoarding.map(p => [p.slot.id, p.slot]));
      const prior = new Set(slots.map(slot => slot.id));
      slots = [...slots.map(slot => byId.get(slot.id) ?? slot),
        ...acceptedBoarding.filter(({ slot }) => !prior.has(slot.id)).map(({ slot }) => slot)];
      certifiedStock ??= new Map<string, Asset>();
      for (const { slot, asset } of acceptedBoarding) certifiedStock.set(slot.id, asset);
    } else if (slots.some(slot => slot.streetside === "platform")) {
      const waiting = await planWaitingBay(lot, slots, input.lod, (slot, lod) =>
        input.resolve(stockRequest({ ...input, lod }, lot, slot, slot.options[0]!, input.contextAt(slot.at))),
        { offset, relative, grade: p => surface.groundAt(p) });
      if (waiting) {
        slots = slots.map(s => s.id === waiting.roof.id ? waiting.roof : s.id === waiting.seat.id ? waiting.seat : s);
        certifiedStock ??= new Map<string, Asset>();
        certifiedStock.set(waiting.roof.id, waiting.shelterAsset);
        certifiedStock.set(waiting.seat.id, waiting.seatAsset);
      }
    }
    let panel: { instance: Instance; request: ResolveRequest } | undefined;
    let panelPaving: Instance | undefined;
    let dwelling: Asset | undefined;
    // A natural rear garden still uses the exact provider footprints of its
    // retained house and furniture, even when only their apron is cropped in.
    const gradeContacts = lot.bench && lot.context.region === "russia" && !lot.terraceCourt
      ? new Map<string, ContactStock & { reference: () => Promise<ContactStock | undefined> }>() : undefined;
    let rearGarden: { index: number; item: Instance } | undefined;
    // A rear strip can be in the crop when the dwelling, gate and front
    // piers are out of it. Resolve those dependencies but publish only
    // their normal native demands, never enlarge the visible house.
    const perimeter = privateBoundaryPlan(lot, slots, homeLots, plan.paved, input, surface);
    const enclosure = perimeter ? undefined : homeEnclosurePlan(lot, slots, plan, surface, input);
    const entryUse = entryIntent(lot, slots, plan, input);
    const yardStart = instances.length;
    let yardHome: Instance | undefined, yardApron: Instance | undefined;
    let yardShed: { item:Instance; asset:Asset } | undefined;
    const yardMeasure = new Map<string,NativeMeasure>();
    const rearUse = !!enclosure && (!!enclosure.drive || wantsWalkYard(lot,input));
    let privateHome: Instance | undefined, privateGate: Instance | undefined;
    const privateFront: Instance[] = [];
    const threshold = garageThreshold(lot, slots, input, surface, plan);
    let garageStock = 0;
    for (const slot of slots) {
      const { at, id, width, depth, options } = slot;
      if (!inBounds(input.bounds, at)) {
        const page = owner(at);
        required.set(JSON.stringify(page), page);
        continue;
      }
      // The same clearance test below rejects any slot protrusion > 0.1 mm.
      // Its circumcircle includes asymmetric anchors at any frontage yaw.
      const outsideCrop = input.crop &&
        !touches(input.crop, slot.tightCrop
          // A 7 m by 32 cm front panel cannot occupy its old broad
          // circumcircle. The admitted slot already bounds every post.
          ? expand(boundsOf(corners(at, lot.yaw, width, depth)), 0.001)
          : expand(pointBounds(at), Math.hypot(width, depth) / 2 + 0.001));
      // A path mouth alone may touch the next page. Resolve the house
      // to certify its threshold but do not publish its invisible meshes.
      const boundarySupport = perimeter && (id === lot.id || perimeter.ends.some(s => s.id === id));
      const rearSupport = gradeContacts && (id === lot.id || id === lot.id + ":dining" || id === lot.id + ":orchard");
      const yardObstacle = Boolean(rearUse && id!==lot.id &&
        options.some(o=>o.classId!=="public-paving"&&o.classId!=="fence"&&o.classId!=="garage-row"));
      const homeSupport = enclosure && (id === lot.id || id === lot.id + ":paving" ||
        (enclosure.shed && id===lot.id+":garage") || yardObstacle);
      const garageSupport = threshold && (id === threshold.home || id === threshold.shed || id === threshold.slab);
      if (input.crop && outsideCrop && !boundarySupport && !homeSupport && !garageSupport &&
        !(rearSupport && touches(input.crop, lot.bounds)) &&
        !(lot.gateRise && id === lot.id && gateVisible(lot, input.crop))) continue;
      input.signal?.throwIfAborted();
      const context = input.contextAt(at);
      for (const option of options) {
        const kind = option.classId;
        const porch = kind === "house" || kind === "tavern";
        const request = stockRequest(input, lot, slot, option, context);
        const certified = certifiedStock?.get(id);
        const result = certified ? { asset: certified, issue: undefined } : await input.resolve(
          kind === "public-paving" && (id === lot.id + ":footing" ||
            (id === lot.id + ":paving" && request.params?.layout === "slab-court"))
            ? fittedGround(request, dwelling) : request,
        );
        if (result.issue) {
          if (result.issue.code === "unsupported" || result.issue.code === "conflict") continue;
          issues.push({ ...result.issue, source: lot.source });
          break;
        }
        const { providerId, meshes: stockMeshes, params, min, max, frontYaw, anchor, contact } = result.asset;
        const meshes = kind === "fence" ? privateSectorFenceMeshes(id, stockMeshes) : stockMeshes;
        // A sparse BBox is not an anchor. A native trunk/base or nominal
        // origin stays at the same position if the roof, lamp head or
        // foliage changes silhouette between render tiers. Set a porch back
        // by a constant half-metre to clear the front landing.
        const turn = (slot.turn ?? 0) - (frontYaw ?? 0);
        const yaw = lot.yaw + turn;
        const local = anchor ?? { x: 0, y: 0, z: 0 };
        const base = offset(at, lot.yaw, 0, porch ? -0.5 : 0);
        const pivot = offset(base, yaw, -local.x, -local.z);
        const y = (slot.y ?? surface.groundAt(at) + (slot.step ?? 0)) - local.y;
        // Test the displaced, rotated corners rather than assuming that
        // centring a nominal rectangle also centres an asymmetric eave.
        const clearance = offset({ x: 0, z: porch ? -0.5 : 0 }, turn, -local.x, -local.z);
        const outside = (x: number, z: number) => {
          const p = offset(clearance, turn, x, z);
          return Math.abs(p.x) > width * 0.5 + 0.0001 || Math.abs(p.z) > depth * 0.5 + 0.0001;
        };
        if (
          outside(min.x, min.z) ||
          outside(min.x, max.z) ||
          outside(max.x, min.z) ||
          outside(max.x, max.z)
        )
          continue;
        const target = slot.planting ? planting : instances;
        const settle = lot.bench && (kind === "public-paving" || kind === "fence");
        const { layout } = params;
        const nativeSoil = providerId === "base.public-paving" &&
          context.region === "russia" && (context.era === undefined || context.era === "modern");
        // A gathering place is not a separate soil biome. Carry only its
        // planted courses into the neighbourhood tint and UV frame. The
        // safety surface, fountain island, gates and wall courses stay put.
        // A service crossing may grant a fitted planting programme; an
        // unserved lawn gets only a colour join on its exposed boundary.
        // None of the surface finishes below can open or obstruct a drive.
        const fuelLawn = nativeSoil && layout === "verge" && id.startsWith(lot.id + ":lawn:") &&
          slots[0]?.options[0]?.classId === "filling-station";
        const station = fuelLawn && slots.some(s => s.gate && s.options[0]?.params?.layout === "fuel-crossing");
        const bankSide = nativeSoil && layout === "verge" ? lot.bank?.face : undefined;
        const sharedSoil = nativeSoil && (station || layout === "slab-court" || layout === "play" ||
          layout === "square" || layout === "walk" || layout === "pocket");
        // Supply the same terrain phase BEFORE grading the top and
        // exposing any real cut; only private yards get a rolled bank.
        const crown = settle && (sharedSoil || (nativeSoil && layout === "garden-home"))
          ? panelEdges(meshes, pivot, yaw, input, surface)
          : meshes;
        const metric = relative(lot.at, lot.yaw, pivot);
        const report=parkingReports.get(id);
        const instance: Instance = {
          id,
          source: lot.source,
          ...(report&&{parking:report}),
          at: { ...pivot, y },
          yaw,
          providerId,
          classId: kind,
          meshes: outsideCrop ? meshes : pool(
            settle
              ? bed(
                  crown,
                  lot.bench,
                  metric.x,
                  metric.z,
                  y,
                  kind === "public-paving",
                  pavementRise,
                  crown !== meshes && params.layout === "garden-home"
                    ? sodBanks(surface, lot.at, lot.yaw, lot.bench, lot.depth)
                    : undefined,
                )
              : nativeSoil && layout === "garden-home"
                ? featherGarden(meshes, pivot, yaw, input, surface, Number(params.width), Number(params.depth))
                : sharedSoil
                  ? panelEdges(meshes, pivot, yaw, input, surface)
                  : bankSide === -1 || bankSide === 1
                    ? featherServiceVerge(meshes, pivot, yaw, input, surface,
                        Number(params.width), Number(params.depth), bankSide, "quay")
                    : fuelLawn
                    ? featherServiceVerge(meshes, pivot, yaw, input, surface, Number(params.width), Number(params.depth),
                      id.endsWith(":-1") ? -1 : id.endsWith(":1") ? 1 : 0)
                    : nativeSoil && layout === "promenade"
                      ? featherPromenade(meshes, pivot, yaw, input, surface, Number(params.rise),
                          params.start === true, params.end === true)
                  : slot.entrySpur && clearQuarterEntry(context) && providerId === "base.public-paving"
                    ? meshes.map(m => ({ ...m, color: quarterEntryColour(context, request.seed, lot.id) }))
                    : meshes,
          ),
          params,
          context,
          ...(contact ? { contact } : {}),
        };
        const installedAt = !outsideCrop && target === instances ? instances.length : undefined;
        if (!outsideCrop) {
          target.push(instance);
          if(id===lot.id+longResidentialCourt+"parking"){
            const edge=longEstatePocketPlants(instance,request.seed,input.lod);
            if(edge)target.push({...edge,meshes:pool(edge.meshes)});
          }
          // Street visuals are nominated only after placement passed the
          // canonical Far footprint, reservation and primary-frontage gates.
          if (target === instances && id === lot.id &&
              (providerId === "russia.brezhnevka" || providerId === "russia.khrushchyovka"))
            input.streetFrontDetail?.(instance, request, result.asset);
        }
        if (rearSupport && gradeContacts) {
          const contactStock = { asset: result.asset, item: instance,
            ...(installedAt !== undefined && { index: installedAt }) };
          gradeContacts.set(id, { ...contactStock, reference: async () => {
            if (input.lod === 1) return contactStock;
            // Roof trim and table silhouettes can shrink when a supplier
            // changes detail. Bearing always reads one measured geometry,
            // not the current observer's triangle envelope.
            const measured = await input.resolve({ ...request, lod: 1 });
            if (measured.issue || measured.asset.providerId !== providerId) return;
            const stock = measured.asset, a = stock.anchor ?? { x: 0, y: 0, z: 0 };
            const fixedYaw = lot.yaw + (slot.turn ?? 0) - (stock.frontYaw ?? 0);
            const ref = offset(base, fixedYaw, -a.x, -a.z);
            return { asset: stock, item: { ...instance,
              at: { ...ref, y: y + local.y - a.y }, yaw: fixedYaw } };
          } });
        }
        if (providerId === "russia.khrushchyovka" || providerId === "russia.brezhnevka") {
          const signs = quarterEntryPlates(instance, request, input.lod);
          if (signs) target.push(signs);
        }
        if (threshold && garageSupport) garageStock |= installedGarageThreshold(threshold, instance);
        if (enclosure && id === lot.id && kind === "house") yardHome = instance;
        if (enclosure && id === lot.id + ":paving" && layout === "garden-home") yardApron = instance;
        if (enclosure && id === lot.id + ":garage" && kind==="garage-row")
          yardShed={item:instance,asset:result.asset};
        if (rearUse && homeSupport) yardMeasure.set(id,async lod=>{
          if(lod===input.lod)return {item:instance,asset:result.asset};
          const answer=await input.resolve({...request,lod});
          if(answer.issue||answer.asset.providerId!==providerId)return;
          const stock=answer.asset,a=stock.anchor??{x:0,y:0,z:0};
          const fixedYaw=lot.yaw+(slot.turn??0)-(stock.frontYaw??0);
          const ref=offset(base,fixedYaw,-a.x,-a.z);
          return {asset:stock,item:{...instance,at:{...ref,y:y+local.y-a.y},yaw:fixedYaw,
            params:stock.params,meshes:stock.meshes}};
        });
        if (id === lot.id) {
          dwelling = result.asset;
          if (!outsideCrop && providerId === "russia.church") parishes.push({church:instance,lot});
        }
        if (lot.gateRise && id === lot.id) {
          const gate = await gatePath(instance, lot, input, !!perimeter);
          if (gate && "result" in gate) {
            if (gate.visible) instances.push({ ...gate.result, meshes: pool(gate.result.meshes) });
            if (perimeter) { privateHome = instance; privateGate = gate.result; }
          } else if (gate?.visible) issues.push({ ...gate.issue, source: lot.source });
        }
        if (boundarySupport && kind === "fence") privateFront.push(instance);
        if (input.lod !== 2 && context.region === "russia") {
          if (id === lot.id && (providerId === "russia.khrushchyovka" || providerId === "russia.brezhnevka"))
            panel = { instance, request };
          else if (kind === "public-paving" && id === lot.id + ":paving" && params.layout === "slab-court")
            panelPaving = instance;
        }
        if (lamps?.has(id)) {
          const lamp = await periodAt(input, instance);
          if (lamp) target.push(lamp);
        }
        if (gradeContacts && installedAt !== undefined && kind === "public-paving" &&
          providerId === "base.public-paving" && layout === "garden-home" && id === lot.id + ":paving") {
          rearGarden = { index: installedAt, item: instance };
        } else if (kind === "public-paving" && providerId === "base.public-paving") {
          const signedCourt = rearMotorCourt;
          const turf = panelBorders(lot, instance, slots, input) ??
            (station && input.lod !== 2 && !lot.bench
              ? courtPlanting(lot, instance, input.map.seed, input.lod, undefined, fuelBeds(lot, slot, slots, input, surface))
              : layout === "walk" ? loopPlanting(lot, instance, input) :
              gardenGrass(
                id.startsWith(lot.id + ":private-sector:") && layout === "garden-home" && id.endsWith(":paving")
                  ? { ...lot, id:id.slice(0,-7), context, depth:Number(params.depth)-Number(params.apron) }
                  : lot,
                instance,input.map.seed,input.lod,undefined,
                signedCourt && instance.id===lot.id+":footing" ? (x,z,r) => {
                  const local=relative(signedCourt.at,lot.yaw,offset(instance.at,instance.yaw,x,z));
                  return Math.abs(local.x)<=signedCourt.width/2+r&&Math.abs(local.z)<=signedCourt.depth/2+r;
                } : undefined,
              ));
          if (turf) target.push({ ...turf, meshes: pool(turf.meshes) });
        }
        break;
      }
    }
    if (threshold && garageStock === 7) shedCuts.push(threshold);
    if (rearGarden && gradeContacts && lot.bench) {
      const orchard = gradeContacts.get(lot.id + ":orchard");
      const house = gradeContacts.get(lot.id), table = gradeContacts.get(lot.id + ":dining");
      let restored = retainedFoundation(surface, lot.bench, rearGarden.item, house, table, orchard);
      if (restored && table && input.lod !== 1) {
        const referenceTable = await table.reference();
        restored = !referenceTable ? undefined
          : retainedFoundation(surface, lot.bench, rearGarden.item, house, referenceTable, orchard);
      }
      // Keep the high supported footprint wherever it was necessary.
      // A low rear lip can instead merge gradually into the real soil,
      // provided it cannot undermine a fence course or installed use.
      const rolled = !restored && house && !perimeter && !enclosure
        ? await rolledGardenBank(surface, rearGarden.item, lot.bench, slots, house, input)
        : undefined;
      const pavement = restored?.paving ?? rolled?.paving ?? rearGarden.item;
      if (restored || rolled) {
        instances[rearGarden.index] = { ...pavement, meshes: pool(pavement.meshes) };
        if (restored?.orchardShift !== undefined && orchard?.index !== undefined)
          instances[orchard.index] = { ...orchard.item,
            at: { ...orchard.item.at, y: orchard.item.at.y + restored.orchardShift } };
      }
      const turf = gardenGrass(lot, pavement, input.map.seed, input.lod, restored?.grass ?? rolled?.grass);
      if (turf) instances.push({ ...turf, meshes: pool(turf.meshes) });
    }
    if (perimeter && privateHome && privateGate) {
      const closure = await privateBoundary(perimeter, lot, privateHome, privateGate, privateFront, input);
      const activities = closure.length
        ? await furnishPrivateLot(lot, perimeter.points, privateHome, privateGate, slots,
          input, surface, instances.slice(yardStart))
        : [];
      instances.push(...[...closure, ...activities].map(i => ({ ...i, meshes: pool(i.meshes) })));
    }
    if (enclosure && yardHome && yardApron && dwelling) {
      let fullEnclosure = false;
      const closed = await buildHomeEnclosure(enclosure, lot, yardHome, dwelling, yardApron, input, yardShed,
        () => { fullEnclosure = true; });
      if (fullEnclosure && rearUse) {
        const survey=async(lod:Lod):Promise<YardMeasure|undefined>=>{
          const members=await Promise.all([...yardMeasure].map(async ([id,read])=>[id,await read(lod)] as const));
          if(members.some(([,v])=>v===undefined))return;
          const stock=new Map(members),home=stock.get(lot.id),apron=stock.get(lot.id+":paving"),
            shed=stock.get(lot.id+":garage");
          if(!home||!apron)return;
          return {home,apron:apron.item,...(shed&&{shed}),obstacles:members.flatMap(([id,v])=>
            v&&id!==lot.id&&id!==lot.id+":paving"&&id!==lot.id+":garage"&&
            v.item.classId!=="fence"&&v.item.classId!=="public-paving"?[v]:[])};
        };
        const profiles=await Promise.all(([0,1,2] as const).map(survey));
        const rear = profiles.every((p):p is YardMeasure=>p!==undefined)
          ? await furnishResidentialRear(lot,enclosure,profiles,surface,input,async lod=>{
            const p=profiles[lod]!;
            let verified=false;
            await buildHomeEnclosure(enclosure,lot,p.home.item,p.home.asset,p.apron,
              {...input,lod},p.shed,()=>{verified=true;});
            return verified;
          }) : undefined;
        if (rear) {
          // Alter only grass over the actual walking surface, keep the
          // same signed paving, porch, driveway and orchard. Uncropped
          // placements choose the same route even in a rear-only tile.
          const oldTurf=instances.findIndex((i,n)=>n>=yardStart&&i.id===lot.id+":sward");
          if(oldTurf>=0) {
            const turf=gardenGrass(lot,yardApron,input.map.seed,input.lod,undefined,rear.mask);
            if(turf)instances[oldTurf]={...turf,meshes:pool(turf.meshes)};
            else instances.splice(oldTurf,1);
          }
          instances.push(...rear.items.map(i=>({...i,meshes:pool(i.meshes)})));
        }
      }
      if (closed.length) {
        // Withdraw the previous ornamental front strips only after the
        // full perimeter resolves. A failed course leaves the old yard.
        for (let i = instances.length - 1; i >= yardStart; i--) {
          const old = instances[i];
          if (old?.classId === "fence" && (old.id === lot.id + ":front-west" || old.id === lot.id + ":front-east"))
            instances.splice(i, 1);
        }
        instances.push(...closed.map(item => ({ ...item, meshes: pool(item.meshes) })));
      }
    }
    if(!expandedMotorEstate){
      const graph=slots.find(s=>s.sharedCourt)?.sharedCourt;
      const installed=graph?.homes.map(h=>instances.find(i=>i.id===h.stock));
      // Report unmet demand only for an actually installed household
      // group. Do not quietly count the neighbouring frontage or a mark
      // that was refused by the service provider.
      if(graph&&installed?.every((i):i is Instance=>i!==undefined)){
        const actual=instances.find(i=>i.id===lot.id+":inward-block:parking");
        const garage=actual??installed[0];
        const index=garage?instances.indexOf(garage):-1;
        if(garage&&index>=0)instances[index]={...garage,
          parking:parkingReceipt(installed,lot,plan,"compact",!!actual||instances.some(i=>i.id===lot.id+":inward-block:drive"),actual?1:0)};
      }
    }
    if (planting.length === 2) instances.push(...planting);
    // These planted strips are confined to already inhabited, certified land.
    // Do not change the path/door programme if a bed cannot be installed.
    if(certifiedStock?.has(lot.id+longResidentialCourt+"parking")){
      const front=estateDoorBeds(motorEstateLand(lot),slots,certifiedStock,input,surface);
      instances.push(...front.map(bed=>({...bed,meshes:pool(bed.meshes)})));
    }
    if (input.screenedGarden && certifiedStock?.size === slots.length &&
        slots.some(s => s.id.startsWith(lot.id + screenedCourt))) {
      input.screenedGarden(() => screenedPlanting(lot, input, surface, slots));
    }
    if (panel && panelPaving) {
      const lamp = await panelPathLight(input, lot, panel, panelPaving, slots);
      if (lamp) instances.push(lamp);
      const lawn = panelSward(lot, panelPaving, slots, lamp, input.map.seed, input.lod);
      if (lawn) instances.push({ ...lawn, meshes: pool(lawn.meshes) });
      if (entryUse) {
        const front = entryGarden(entryUse, lot, panel, panelPaving, slots, lamp, input);
        if (front) instances.push({ ...front, meshes: pool(front.meshes) });
      }
    }
  }
  return {
    // Exact worker crop can discard the longer stream a surviving prefix
    // would borrow. Never carry that discarded allocation into this packet.
    instances: input.lod === 2 || input.crop ? instances : shareCourses(instances),
    issues,
    reservations,
    dependencies: [...required.values()],
    parishes,
    shedCuts,
  };
}
