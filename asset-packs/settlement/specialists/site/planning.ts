import { footprintOperation } from "../../site/regions/massing";
import { projectRegionalContinuation, regionalContinuationClause } from "./regional-continuation";
import {
  fittedServicePairs,
  socketServiceKey,
  socketTargets,
  type SocketTargets,
} from "./socket-source";
import { planarSiteKind, planarSiteLink, planarSiteNetwork } from "./planar-links";
import { portalOperation, portalLink, supportsPortalLinks } from "./portals";
import { demandedLandings } from "../../site/landings";
import { componentGraphs } from "./topology";
import { acceptsGraph } from "../../site/topology";
import { projectZonePaint } from "./zone-paint";
import { measuredBay } from "../../site/lattice";
import { projectSiteMeasurements } from "./measurement-source";
import { projectRegions } from "./regional";
import { parcelCells, parcelCost } from "../../site/parcel";
import { admitsCentre, centreMaskWordLimit } from "../../site/centres";
import type { SiteIdentities } from "./additions";
import { projectFeatures } from "./features";
import type { SitePopulation, SiteStockRegistry } from "@scenurgy/settlement-pack";
import { canonicalJson, freezeData, parseDurableId } from "@scenurgy/contracts";
import type { Catalog, LocalId, Term } from "@scenurgy/contracts";
import type { GenerationUnresolved } from "@scenurgy/generation";
import { projectProviderAlternatives, providerAssignmentRowLimit } from "@scenurgy/solver";
import { call, localEffects } from "./local-rules";
import { explainSite } from "./decisions";
import { hasRetainedSourceCore } from "./source-core";
import { supportsRelationalSiteSource } from "./relational-source-edition";
import { facingTurn, siteFacingOperation, supportsSiteOrientation } from "./orientation";
import type { ExpandedConstructiveGoals, ProviderAlternative, RuleSupport } from "@scenurgy/solver";
import {
  pairStations,
  siteRoot,
  siteApproach,
  siteType,
  supportRelation,
} from "@scenurgy/settlement-pack";
import type { SiteItem, SiteLink, SiteRequest, SiteStyle } from "@scenurgy/settlement-pack";
import { ensure, ProjectionFault, Survey, type ProjectionBudget } from "./survey";
import {
  projectRegionalTechnology,
  regionalTechnologySitePack,
  technologyAvailability,
} from "./technology";
import {
  paletteScalar,
  projectSitePalette,
  rolePaletteAxis,
  roleStyle,
  supportsSpatialPalette,
  type PaletteBranch,
  type StyleDemand,
} from "./palette";

/** @param role - Opaque command role, unique on the empty root. @returns Durable owner. */
export function owner(role: string) {
  return parseDurableId("site:" + role, "");
}
export interface Offer extends ProviderAlternative {
  readonly role: LocalId;
  readonly item?: SiteItem;
  readonly cost: number;
  readonly variant?: string;
  readonly palette?: PaletteBranch;
}
interface Demand extends StyleDemand {
  floors?: number;
  facing?: SiteItem["facing"];
}
/** @param term - A hard, ground operand. @returns Numeric value in the declared domain. */
function number(term: Term | undefined) {
  ensure(term?.kind === "literal" && typeof term.value === "number");
  return term.value;
}
/** @param term - Bound endpoint. @returns Request-local identity without property access. */
function role(term: Term | undefined) {
  ensure(term?.kind === "role" && !term.path.length);
  return term.ref;
}
/** @param terms - Normalized style controls. @returns Exact mix, also checked on physical readback. */
function style(terms: readonly Term[]): SiteStyle {
  return { period: number(terms[0]), richness: number(terms[1]), hue: number(terms[2]) };
}
/** @param previous - Earlier requirement. @param next - Independent hard requirement.
 * @returns Intersection of two singleton value domains. Input order confers no priority. */
function agree<T>(previous: T | undefined, next: T): T {
  ensure(
    previous === undefined || canonicalJson(previous) === canonicalJson(next),
    "RejectedAssignment",
  );
  return next;
}
/** @param expanded - Expanded admitted requirements. @param catalog - Authenticated installation.
 * @param populations - Membership and area bounds selected for this logical branch.
 * @param budget - Shared remaining geometry work across alternatives.
 * @returns Finite domains and one exact survey projection. Local effects are reevaluated per branch. */
function prepare(
  expanded: ExpandedConstructiveGoals,
  catalog: Catalog,
  populations: readonly SitePopulation[],
  stock: SiteStockRegistry,
  budget?: ProjectionBudget,
  identities?: SiteIdentities,
  fittedContacts?: SocketTargets,
) {
  const { ir } = expanded;
  ensure(!ir.overrides.length && !ir.commit.groups?.length && !ir.commit.allowPartial);
  const roots = ir.entities.filter((e) => e.type === siteRoot);
  const ground = roots[0];
  ensure(ground && roots.length === 1);
  const roles = new Set<string>(ir.entities.filter((e) => e !== ground).map((e) => e.id));
  const graphs = componentGraphs(ir, catalog, stock);
  const targets = socketTargets(ir, stock);
  const issued = new Map<string, string>();
  if (targets.size) {
    ensure(!identities);
    const groups = new Set(populations.map((g) => g.role));
    for (const [id, { owner, operation }] of targets) {
      ensure(roles.has(owner) && roles.has(id) && !groups.has(id) && !groups.has(owner));
      issued.set(owner, agree(issued.get(owner), operation));
    }
  }
  ensure(
    !identities || (!graphs.size && !identities.site.record.request.items.some((i) => i.topology)),
  );
  for (const owner of graphs.keys()) ensure(roles.has(owner));
  // A component graph is scoped to one physical owner, not a repeated group.
  for (const group of populations) ensure(!graphs.has(group.role));
  const calls = ir.constraints.map(call);
  const inherited = new Set(ir.constraints.filter((c) => c.inherited).map(call));
  const services: SiteLink[] = [];
  const demanded = new Map<string, Set<string>>();
  const limits: { type: string; max: number }[] = [];
  let spacing: number | undefined;
  for (const { op, args } of calls) {
    if (op === "site:resolution") spacing = agree(spacing, number(args[0]));
    if (op === supportRelation) {
      const from = role(args[0]),
        to = role(args[1]);
      ensure(from !== to && roles.has(from) && roles.has(to));
      if (!services.some((s) => s.from === from && s.to === to))
        services.push({ from, to, kind: "near", distance: 5 });
    }
    const use = stock.policy.uses.find((u) => u.operation === op);
    if (use) {
      const type = use.type,
        ref = role(args[0]);
      const set = demanded.get(ref) ?? new Set<string>();
      set.add(type);
      demanded.set(ref, set);
    }
  }
  const edges = services.map((s) => ({
    from: owner(s.from),
    to: owner(s.to),
    relation: supportRelation,
  }));
  const old = identities?.site.record.request;
  const step = spacing ?? old?.cellSize ?? 4,
    { size, frontages } = projectRegions(ir, step);
  // Regional frontage uses a text operand in older wire signatures. Raw
  // Director JSON must prove exact scoped type eligibility just like the
  // editor; nominal inheritance alone can see an inactive ancestor.
  ensure(
    frontages.every(({ type }) => catalog.hasActiveType(type, ir.context)),
    "Unsupported",
  );
  // A retained-roles amendment cannot rezone a previously closed area or
  // alter the frontages of a committed boundary graph.
  ensure(!identities || (!old?.frontages && !frontages.length));
  ensure(!identities?.site.record.plan.tributary);
  projectRegionalContinuation(ir, { metadata: catalog, stock }, { size, cellSize: step });
  const survey = new Survey(size, step, budget);
  const links: SiteLink[] = [...services];
  const demands = new Map<string, Demand>();
  let palette: SiteStyle | undefined,
    land: Pick<SiteRequest, "relief" | "vegetation" | "rivers" | "lakes"> | undefined;
  const shape = (term: Term | undefined) => {
    ensure(term?.kind === "shape");
    const value = ir.shapes[term.shape];
    ensure(value);
    return value;
  };
  const technology = catalog.packPin(regionalTechnologySitePack.namespace)
    ? projectRegionalTechnology(ir, survey, new Set(stock.technologies), budget)
    : undefined;
  const regionPalette = projectSitePalette(calls, shape, survey, budget);
  const spatialPalette = supportsSpatialPalette(catalog) ? regionPalette : undefined;
  const {
    consumed,
    features,
    links: featureLinks,
    crossings,
  } = projectFeatures(calls, roles, (term) => survey.region(shape(term)));
  // The initial signed reach edition binds the original survey, not an
  // incremental reinterpretation of an existing deck or its approaches.
  ensure(!identities || (!old?.crossings && !crossings.length));
  const apply = (
    source: ReturnType<typeof call>,
    map: Map<string, Demand>,
    relations: SiteLink[],
  ) => {
    const { op, args } = source;
    if (op === portalOperation) {
      ensure(supportsPortalLinks(catalog) && !identities);
      const link = portalLink(args);
      ensure(roles.has(link.from) && roles.has(link.to), "RejectedAssignment");
      relations.push(link);
      return;
    }
    if (op === "traverse:via" || op === "reach:via") {
      const from = role(args[0]),
        to = role(args[1]),
        name = args[2];
      ensure(
        roles.has(from) &&
          roles.has(to) &&
          from !== to &&
          name?.kind === "literal" &&
          typeof name.value === "string",
      );
      const via = name.value;
      ensure(
        op === "reach:via"
          ? crossings.some((c) => c.id === via)
          : features.some((f) => f.id === via && f.kind === "river" && f.crossing),
        "RejectedAssignment",
      );
      relations.push({ kind: "connect", from, to, distance: 1, via });
      return;
    }
    const kind = planarSiteKind(op);
    if (kind) {
      relations.push(planarSiteLink(kind, args, roles));
      return;
    }
    const id = role(args[0]);
    ensure(roles.has(id));
    const obj = map.get(id) ?? {};
    const axis = rolePaletteAxis(op);
    if (axis) {
      const key = inherited.has(source) ? "inheritedAxes" : "axes";
      const value = agree(obj[key]?.[axis], paletteScalar(axis, args[1]));
      obj[key] = { ...obj[key], [axis]: value };
    } else if (op === "site:finish") obj.style = agree(obj.style, style(args.slice(1)));
    else if (op === "site:floors") obj.floors = agree(obj.floors, number(args[1]));
    else if (op === "site:at") obj.pin = agree(obj.pin, survey.pin(shape(args[1])));
    else if (op === siteFacingOperation) {
      ensure(supportsSiteOrientation(catalog));
      obj.facing = agree(obj.facing, facingTurn(args[1]));
    } else if (op === "site:inside") {
      const area = shape(args[1]);
      if (area.kind === "volume") obj.region = survey.bounds(area, obj.region);
      else {
        const cells = survey.region(area);
        if (obj.allowed) {
          const set = new Set(cells);
          obj.allowed = obj.allowed.filter((i) => set.has(i));
        } else obj.allowed = cells;
        ensure(obj.allowed.length, "RejectedAssignment");
      }
    } else throw new ProjectionFault("Unsupported");
    map.set(id, obj);
  };
  const measured = projectSiteMeasurements(ir, stock, expanded, identities !== undefined);
  ensure(!stock.hasMeasuredRules || !frontages.length);
  const forRole = new Map<string, Set<(type: string) => boolean>>();
  /** Restrict each operand by its own installed interface, not the other role's provider. */
  function requireMeasurementRole(id: string, accepts: (type: string) => boolean) {
    ensure(roles.has(id) && (!identities || identities.fixed.has(id)));
    const interfaces = forRole.get(id) ?? new Set<(type: string) => boolean>();
    interfaces.add(accepts);
    forRole.set(id, interfaces);
  }
  for (const { operation, role: id, peer } of measured) {
    const link = stock.measurement(operation);
    ensure(link);
    requireMeasurementRole(id, link.accepts);
    if (peer !== undefined) {
      ensure(link.acceptsPeer);
      requireMeasurementRole(peer, link.acceptsPeer);
    }
  }
  const zones = projectZonePaint(calls, shape, survey);
  for (const c of calls) {
    if (
      (technology && c.op === technologyAvailability) ||
      regionPalette?.consumed.has(c) ||
      zones?.has(c) ||
      consumed.has(c) ||
      c.op === "streetlanes:collector" ||
      c.op === "streetjunctions:transverse" ||
      c.op === "streetjunctions:bank" ||
      c.op === "urbanpairs:sidegrade" ||
      c.op === "urbanpairs:seam" ||
      c.op === "urbanpairs:lateral" ||
      c.op === "urbanpairs:subdivide" ||
      c.op === "urbanrims:crossLink" ||
      c.op === "urbanrims:lead" ||
      c.op === "urbanrims:continuity" ||
      c.op === "urbanrims:maxWallGap" ||
      c.op === "urbanrims:wallShare" ||
      c.op === footprintOperation ||
      c.op === "urbanrims:sidewalk" ||
      c.op === "urbanrims:promenade" ||
      c.op === "urbanrims:boundary" ||
      regionalContinuationClause(c.op) ||
      c.op.startsWith("regional:")
    )
      continue;
    const { op, args } = c;
    if (args[0]?.kind === "role") {
      const graph = graphs.get(args[0].ref);
      if (
        graph?.operation === op ||
        graph?.selection?.operation === op ||
        graph?.footprints?.operation === op
      )
        continue;
    }
    if (args[1]?.kind === "role" && targets.get(args[1].ref)?.operation === op) continue;
    if (op === "site:limit") {
      const key = args[0],
        max = number(args[1]);
      ensure(
        key?.kind === "literal" &&
          typeof key.value === "string" &&
          Number.isSafeInteger(max) &&
          max >= 0,
      );
      ensure(
        [
          siteRoot,
          ...stock.policy.uses.map((u) => u.type),
          ...stock.rows.flatMap((row) => [row.type, ...row.services]),
        ].includes(siteType(key.value)),
      );
      limits.push({ type: siteType(key.value), max });
      continue;
    }
    if (
      op === supportRelation ||
      op === "site:resolution" ||
      stock.policy.uses.some((use) => use.operation === op)
    )
      continue;
    const goal = stock.policy.uses.find((use) => use.goal === op);
    if (goal) {
      ensure([...demanded.values()].some((set) => set.has(goal.type)));
      continue;
    }
    if (stock.measurement(op)) continue;
    if (op === "site:land")
      land = agree(land, {
        relief: number(args[0]),
        vegetation: number(args[1]),
        rivers: number(args[2]),
        lakes: number(args[3]),
      });
    else if (op === "site:palette") palette = agree(palette, style(args));
    else if (op === "site:paint") survey.field(shape(args[0]));
    else if (op === "site:course") {
      const layer = args[1];
      ensure(layer?.kind === "literal" && typeof layer.value === "string");
      survey.course(shape(args[0]), layer.value);
    } else if (op === "site:network") {
      links.push(...planarSiteNetwork(shape(args[0]), roles));
    } else apply(c, demands, links);
  }
  if (land) ensure([land.rivers, land.lakes].every((n) => Number.isInteger(n) && n >= 0));
  const opposed = demandedLandings(links).rear;
  const base = {
    size: survey.size,
    cellSize: survey.step,
    style: palette ?? old?.style ?? { period: 0.25, richness: 0.5, hue: 32 },
    relief: land?.relief ?? old?.relief ?? 0,
    vegetation: land?.vegetation ?? old?.vegetation ?? 0,
    rivers: land
      ? land.rivers + features.filter((f) => f.kind === "river").length
      : (old?.rivers ?? features.filter((f) => f.kind === "river").length),
    lakes: land
      ? land.lakes + features.filter((f) => f.kind === "lake").length
      : (old?.lakes ?? features.filter((f) => f.kind === "lake").length),
    ...(features.length && { features }),
    ...(featureLinks.length && { featureLinks }),
    ...(crossings.length && { crossings }),
    ...(populations.length && { populations }),
    ...(limits.length && { typeLimits: limits }),
    ...(frontages.length && { frontages }),
    samples: [...survey.samples.values()],
  };
  const refine = (item: SiteItem, d?: Demand): SiteItem => ({
    ...item,
    ...(d?.pin && { pin: d.pin }),
    ...(d?.facing !== undefined && { facing: d.facing }),
    ...(d?.allowed && { allowedCells: d.allowed }),
    ...(d?.region && { region: d.region }),
    floors: d?.floors ?? item.floors,
  });
  const constrainTechnology = (item: SiteItem, capability?: string) => {
    if (!capability) return item;
    ensure(technology, "IncompleteContext");
    const permit = technology.forRequirement(capability);
    const [x0, z0, x1, z1] = item.region ?? [0, 0, survey.size - 1, survey.size - 1];
    const debit = () => {
      if (budget) ensure(--budget.remaining >= 0, "BudgetExceeded");
    };
    const within = (i: number) => {
      debit();
      const x = i % survey.size,
        z = Math.floor(i / survey.size);
      return x >= x0 && x <= x1 && z >= z0 && z <= z1;
    };
    const cells = (item.allowedCells ?? permit.cells).filter(
      (i) => within(i) && permit.permitted.has(i),
    );
    if (item.pin) {
      const pinned = item.pin[1] * survey.size + item.pin[0];
      ensure(
        cells.includes(pinned),
        permit.denied.has(pinned) ? "RejectedAssignment" : "IncompleteContext",
      );
    } else if (cells.length === 0) {
      // An explicitly denied candidate and an unsurveyed one both fail
      // closed, but only the former constitutes a disproved assignment.
      const check = (i: number) => {
        debit();
        ensure(permit.denied.has(i), "IncompleteContext");
      };
      if (item.allowedCells) {
        for (const i of item.allowedCells) if (within(i)) check(i);
      } else {
        for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) check(z * survey.size + x);
      }
      throw new ProjectionFault("RejectedAssignment");
    }
    return { ...item, allowedCells: cells };
  };
  const ranks = new Map(stock.rows.map((row, index) => [row.form, index]));
  const supportedRoles = new Set(services.flatMap(({ from, to }) => [from, to]));
  let offerGap: "Unsupported" | "IncompleteContext" | undefined;
  let offerCount = 0;
  const domains: readonly (readonly Offer[])[] = ir.entities.map((e) => {
    ensure(!e.subject && (identities || (!e.worldRef && e.reuse !== "existing-only")));
    const prior = identities?.fixed.get(e.id);
    const demand = demands.get(e.id);
    const fallback = prior?.style ?? base.style;
    const palettes =
      e === ground
        ? undefined
        : spatialPalette?.alternatives(fallback, demand, prior?.at).map((palette) => ({
            palette,
            style: roleStyle(fallback, demand, regionPalette, false, palette),
          }));
    const preferred =
      e === ground
        ? base.style
        : (palettes?.[0]?.style ?? roleStyle(fallback, demand, regionPalette, false));
    const provider =
        e === ground
          ? (stock.landscape?.provider ?? "site:build.surface")
          : prior && stock.form(prior.form)?.provider,
      output =
        e === ground
          ? siteRoot
          : e.design && catalog.resolve(e.design, "design", ir.context, "/design").design?.type;
    const capabilities = [...(demanded.get(e.id) ?? [])];
    const measurements = forRole.get(e.id);
    const projected = projectProviderAlternatives<Pick<Offer, "role" | "cost" | "item">>(
      catalog,
      ir.context,
      e.type,
      {
        maxOffers: 64,
        maxInspected: 512,
        ...(provider && { provider }),
        ...(output && { output }),
        debit() {
          if (budget) ensure(--budget.remaining >= 0, "BudgetExceeded");
        },
      },
      (offer) => {
        if (
          limits.some((l) => l.max === 0 && catalog.isSubtype(offer.type, l.type)) ||
          !capabilities.every((type) => catalog.isSubtype(offer.type, type))
        )
          return "RejectedAssignment";
        for (const accepts of measurements ?? [])
          if (!accepts(offer.type)) return "RejectedAssignment";
        if (e === ground) return e.design ? "RejectedAssignment" : { role: e.id, cost: 0 };
        const recipe = stock.offer(offer.provider, offer.type);
        if (!recipe) return "Unsupported";
        if (opposed.has(e.id) && recipe.approaches !== "opposed/v1") return "RejectedAssignment";
        if (issued.has(e.id) && recipe.socketOperation !== issued.get(e.id))
          return "RejectedAssignment";
        const socket = targets.get(e.id);
        const topology = graphs.get(e.id);
        if (!acceptsGraph(recipe, topology)) return "RejectedAssignment";
        if ((prior && prior.form !== recipe.form) || (e.design && e.design !== recipe.design))
          return "RejectedAssignment";
        const baseItem = refine(
          {
            form: recipe.form,
            ...(topology && { topology }),
            ...(socket && { socket }),
            id: e.id,
            ...parcelCells(recipe, step),
            style: preferred,
            floors: prior?.floors ?? recipe.floors,
            support: recipe.water ? "water" : "land",
            entrance: prior?.entrance || siteApproach(recipe, e.type, capabilities),
          },
          demand,
        );
        let item: SiteItem;
        try {
          item = constrainTechnology(baseItem, recipe.requiresTechnology);
        } catch (error) {
          if (error instanceof ProjectionFault && error.reason !== "BudgetExceeded")
            return error.reason === "IncompleteContext"
              ? "IncompleteContext"
              : "RejectedAssignment";
          throw error;
        }
        if (
          !Number.isInteger(item.floors) ||
          item.floors < (recipe.parcel?.minFloors ?? 1) ||
          item.floors > recipe.maxFloors ||
          (item.allowedCells && item.width * item.depth > item.allowedCells.length)
        )
          return "RejectedAssignment";
        // Reject only proven impossibilities. A facing removes the other axis order
        // for a free-standing parcel. A service can instead supply a measured floor;
        // give those roles the ordinary relaxation until physical contacts are known.
        const [x, z, u, v] = item.region ?? [0, 0, survey.size - 1, survey.size - 1];
        const w = item.pin ? 2 * Math.min(item.pin[0] - x, u - item.pin[0]) + 1 : u - x + 1;
        const d = item.pin ? 2 * Math.min(item.pin[1] - z, v - item.pin[1]) + 1 : v - z + 1;
        const fits = (width: number, depth: number) => width <= w && depth <= d;
        const turn = supportedRoles.has(e.id) ? undefined : item.facing;
        const straight = turn === undefined || turn % 2 === 0,
          side = turn === undefined || turn % 2 === 1;
        if (!(straight && fits(item.width, item.depth)) && !(side && fits(item.depth, item.width)))
          return "RejectedAssignment";
        // Prefer the pack's installed defaults only after intersecting all hard requirements.
        return {
          role: e.id,
          item,
          cost: parcelCost(recipe, item.style, ranks.get(recipe.form) ?? 0),
        };
      },
    );
    if (projected.kind === "Unresolved") throw new ProjectionFault(projected.reason);
    if (projected.gap === "IncompleteContext" || offerGap === undefined) offerGap = projected.gap;
    offerCount += projected.offers.length * (palettes?.length ?? 1);
    ensure(offerCount <= providerAssignmentRowLimit, "BudgetExceeded");
    if (!palettes) return projected.offers;
    return projected.offers.flatMap((row): Offer[] => {
      if (!row.item) return [row];
      const recipe = stock.form(row.item.form);
      ensure(recipe);
      const rank = ranks.get(recipe.form) ?? 0;
      return palettes.map(({ palette, style }, index) => {
        if (budget) ensure(--budget.remaining >= 0, "BudgetExceeded");
        return {
          ...row,
          variant: "palette." + String(index).padStart(2, "0"),
          palette,
          cost: parcelCost(recipe, style, rank),
        };
      });
    });
  });
  return {
    kind: "Ready" as const,
    expanded,
    edges,
    domains,
    ground: ground.id,
    identities,
    decisions: explainSite(
      expanded,
      demanded,
      (hasRetainedSourceCore(catalog) && identities === undefined) ||
        supportsRelationalSiteSource(catalog) ||
        (stock.hasMeasuredPairRules && measured.some(({ peer }) => peer !== undefined))
        ? stock.policy.rules
        : undefined,
    ),
    offerGap,
    request(rows: readonly Offer[], seed: number, matched?: RuleSupport[]): SiteRequest {
      const map = new Map([...demands.entries()].map(([id, v]) => [id, { ...v }]));
      const routes = [...links];
      for (const effect of localEffects(
        ir,
        catalog,
        new Map(rows.map((r) => [r.role, r.type])),
        services,
        stock.policy,
        matched,
      ))
        apply(effect, map, routes);
      let maskWords = 0;
      const items = rows.flatMap((row) => {
        if (!row.item) return [];
        const d = map.get(row.role);
        const style = roleStyle(
          identities?.fixed.get(row.role)?.style ?? base.style,
          d,
          regionPalette,
          true,
          row.palette,
        );
        // A conditional effect can pin or narrow the selected field domain; it
        // cannot authorize a centre that belonged to a different palette branch.
        const mask = row.palette?.centres;
        maskWords += mask?.length ?? 0;
        ensure(maskWords <= centreMaskWordLimit, "BudgetExceeded");
        if (d?.pin && mask)
          ensure(admitsCentre(mask, d.pin[1] * survey.size + d.pin[0]), "RejectedAssignment");
        const item = refine({ ...row.item, style, ...(mask && { centreMask: mask }) }, d),
          recipe = stock.form(item.form);
        ensure(
          recipe &&
            Number.isInteger(item.floors) &&
            item.floors >= (recipe.parcel?.minFloors ?? 1) &&
            item.floors <= recipe.maxFloors,
          "RejectedAssignment",
        );
        // Effects can narrow the authored region but never recover cells
        // where the independently declared technology was unavailable.
        return [constrainTechnology(item, recipe.requiresTechnology)];
      });
      for (const bound of limits)
        ensure(
          rows.filter((r) => r.item && catalog.isSubtype(r.type, bound.type)).length <= bound.max,
          "RejectedAssignment",
        );
      const fitted = pairStations(items, services, step, stock, routes);
      const bodies = new Map((typeof fitted === "string" ? items : fitted).map((i) => [i.id, i]));
      for (const g of populations)
        if (g.occupied && !g.ids.some((id) => measuredBay(bodies.get(id), stock))) {
          const cells = g.ids.reduce((n, id) => {
            const item = bodies.get(id);
            return n + (item ? item.width * item.depth : 0);
          }, 0);
          ensure(cells >= g.occupied[0] && cells <= g.occupied[1], "RejectedAssignment");
        }
      if (typeof fitted === "string") throw new ProjectionFault(fitted);
      const scoped =
        !identities && fittedContacts?.size
          ? fittedServicePairs({ ...base, items: fitted }, stock, fittedContacts)
          : undefined;
      // Only the synthetic prefix can change. An independently authored near
      // bound may use the exact same three operands, and must still survive.
      const checked = scoped?.size
        ? routes.filter(
            (l, i) => i >= services.length || !scoped.has(socketServiceKey(l.from, l.to)),
          )
        : routes;
      return freezeData({
        ...base,
        ...(measured.length && { measurements: measured }),
        seed,
        items: fitted,
        links: checked,
      });
    },
  };
}
/** @param expanded - Original roots plus supported constructive implications. @param catalog - Installed catalog.
 * @param populations - Counted identities including pinned named members.
 * @param budget - Shared parcel work across logical alternatives.
 * @returns Either a complete prepared problem or an explicit inability to establish it. */
export function projectSite(
  expanded: ExpandedConstructiveGoals,
  catalog: Catalog,
  stock: SiteStockRegistry,
  populations: readonly SitePopulation[] = [],
  budget?: ProjectionBudget,
  identities?: SiteIdentities,
  fittedContacts?: SocketTargets,
): ReturnType<typeof prepare> | GenerationUnresolved {
  try {
    return prepare(expanded, catalog, populations, stock, budget, identities, fittedContacts);
  } catch (error) {
    if (error instanceof ProjectionFault) return { kind: "Unresolved", reason: error.reason };
    throw error;
  }
}
