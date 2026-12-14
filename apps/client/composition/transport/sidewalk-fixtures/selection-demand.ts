import { freezeData, type GenerationIR, type LocalId, type Term } from "@scenurgy/contracts";
import { siteFrame, type SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import type { Multiplicity } from "@scenurgy/solver";
import type { SiteStyle } from "@scenurgy/settlement-pack";
import type { SidewalkAddress } from "../sidewalk-receiver";
import type { ExtraDryVerge } from "../sidewalk-receiver/verge";
import {
  fixtureBounds,
  fixtureClearance,
  fixtureRoleLimit,
  readVergeStyle,
  signedFixtureZone,
  vergeStyleOperation,
} from "./contract";

/** Host-selected read of an already signed street. This is not a new Director
 * predicate or an occupancy grant; the typed request still owns roles, bounds,
 * exact designs and cardinality. All dimensions have the existing V3 units. */
export interface VergeSelectionWindow {
  readonly zone: string;
  readonly sides?: readonly SidewalkAddress["side"][];
  readonly clearWidthMm: number;
  readonly headroomMm: number;
  readonly edgeInsetMm: number;
  readonly verge: ExtraDryVerge;
}

const bothSides = ["negative", "positive"] as const;

/** Freeze the exact physical request before any asynchronous native work. */
export function vergeWindow(input: VergeSelectionWindow) {
  const clearance = fixtureClearance(input);
  const sides = input.sides ?? bothSides;
  if (
    !signedFixtureZone(input.zone) ||
    !clearance?.verge ||
    !Array.isArray(sides) ||
    sides.length < 1 ||
    sides.length > 2 ||
    new Set(sides).size !== sides.length ||
    sides.some((side) => side !== "negative" && side !== "positive")
  )
    return;
  return freezeData({
    ...clearance,
    verge: clearance.verge,
    zone: input.zone,
    sides: bothSides.filter((side) => sides.includes(side)),
  });
}

const scalar = (t?: Term) =>
  t?.kind === "literal" &&
  typeof t.value === "number" &&
  Number.isSafeInteger(t.value) &&
  t.value >= 1 &&
  t.value <= 80
    ? t.value
    : undefined;
const ref = (t?: Term) => (t?.kind === "role" && !t.path.length ? t.ref : undefined);

/** Reuse the ordinary hard Site cardinality predicates and the generic
 * inventory enumerator. Other spatial or lexical constraints have not been
 * proven against this exact indexed placement and must not be discarded.
 * Nested groups, density and partial timing are not a witness in this profile. */
export function vergeInventory(ir: GenerationIR, kit: SiteInstallation, styled = false) {
  const bounds = fixtureBounds(ir.scope);
  if (
    !bounds ||
    ir.scope.frame !== siteFrame ||
    ir.expectedRevision !== 1 ||
    ir.commit.allowPartial ||
    ir.commit.groups?.length ||
    !ir.entities.length ||
    ir.entities.length > fixtureRoleLimit(3) ||
    ir.rules.length ||
    ir.overrides.length ||
    Object.keys(ir.shapes).length ||
    ir.entities.some((r) => r.reuse !== "new" || r.worldRef || r.subject || r.id.length > 48)
  )
    return;

  const rows = new Map(ir.entities.map((role) => [role.id, role]));
  const groups = new Map<LocalId, Multiplicity>();
  const members = new Map<LocalId, LocalId>();
  const quantified = new Set<LocalId>();
  let style: SiteStyle | undefined;
  for (const condition of ir.constraints) {
    const { expression: term, strength, inherited } = condition;
    if (term.kind !== "call" || strength !== "hard" || inherited) return;
    if (term.op === vergeStyleOperation) {
      if (!styled || style) return;
      style = readVergeStyle(condition);
      if (!style) return;
      continue;
    }
    const id = ref(term.args[0]),
      role = id && rows.get(id);
    if (!id || !role) return;
    const prior = groups.get(id) ?? { role: id, min: 1, max: 80, members: [] };
    if (term.op === "site:count") {
      const lo = scalar(term.args[1]),
        hi = scalar(term.args[2]);
      if (lo === undefined || hi === undefined || lo > hi) return;
      const min = Math.max(prior.min, lo),
        max = Math.min(prior.max, hi);
      if (min > max) return;
      groups.set(id, { ...prior, min, max });
      quantified.add(id);
    } else if (term.op === "site:include") {
      const child = ref(term.args[1]),
        named = child && rows.get(child);
      if (
        !child ||
        !named ||
        child === id ||
        !kit.metadata.isSubtype(named.type, role.type) ||
        (role.design && named.design && role.design !== named.design)
      )
        return;
      const previous = members.get(child);
      if (previous !== undefined && previous !== id) return;
      if (previous === undefined) {
        members.set(child, id);
        groups.set(id, { ...prior, members: [...prior.members, child] });
      }
    } else return;
  }
  const multiplicities = [...groups.values()];
  if (
    (styled && !style) ||
    multiplicities.some(
      (g) => !quantified.has(g.role) || members.has(g.role) || g.members.length > g.max,
    )
  )
    return;
  return {
    bounds,
    multiplicities,
    ...(style && { style }),
    ir: {
      ...ir,
      constraints: [],
      entities: ir.entities.map((row) => {
        const group = members.get(row.id);
        const inherited = group && rows.get(group)?.design;
        return inherited && !row.design ? { ...row, design: inherited } : row;
      }),
    },
  };
}
