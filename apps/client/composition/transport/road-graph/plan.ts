import { validatePreparedAsset } from "@scenurgy/asset-sdk";
import { canonicalHash, type Vec3 } from "@scenurgy/contracts";
import {
  executeSpecialists,
  negotiateSpecialists,
  type GenerationUnresolved,
  type SpecialistTask,
} from "@scenurgy/generation";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import type { AssetBinding, WorldHead } from "@scenurgy/world";
import type { readIndexedRoadSite } from "../grade-replay";
import { nativeCurve } from "../curve-connector/contract";
import { buildMatedCurve } from "../curve-connector/stock";
import { nativePortal } from "../retained-portals/contract";
import { buildStagedDeck, disjointDecks, type DeckEnd } from "../retained-portals/deck";
import { graphRoleOwner, roleBudget, type RoadGraphRequest } from "./contract";

type Deck = NonNullable<Awaited<ReturnType<typeof buildStagedDeck>>>;
type Curve = NonNullable<Awaited<ReturnType<typeof buildMatedCurve>>>;
type Choices =
  | { readonly kind: "elevated"; readonly deck: Deck }
  | { readonly kind: "curved"; readonly options: readonly CurveOffer[] };
type Selected = { readonly kind: "elevated"; readonly deck: Deck } | CurveOffer;
type CurveOffer = {
  readonly kind: "curve";
  readonly key: string;
  readonly proof: Curve;
  readonly claims: readonly string[];
};
type ReturnTypeAwaited = NonNullable<Awaited<ReturnType<typeof readIndexedRoadSite>>>;

/** @param id - Optional explicit pin on a compatible cut. @returns Bounded candidate order. */
const choices = (id: DeckEnd | "auto"): readonly DeckEnd[] =>
  id === "auto" ? ["negative", "positive"] : [id];
const miss: GenerationUnresolved = { kind: "Unresolved", reason: "RejectedAssignment" };

/** @param proof - Full bounded curve footprint. @returns Same conservative units as a deck. */
const footprint = ({ window }: Curve) => ({
  clearance: [window.x0 * 1000, window.z0 * 1000, window.x1 * 1000, window.z1 * 1000] as const,
});

/** @param region - Authorized enclosing scope. @param place - Actual whole-body extent.
 * @returns Whether the compound job fits without clipping its physical scope. */
const inside = (
  region: RoadGraphRequest["scope"],
  place: { readonly min: Vec3; readonly max: Vec3 },
) =>
  ([0, 1, 2] as const).every((a) => place.min[a] >= region.min[a] && place.max[a] <= region.max[a]);

/** @param deck - The already checked real result. @param headroom - Its protected air above the top.
 * @returns A conservative owned and traffic envelope in the original Site frame. */
function bbox(deck: Deck, headroom: number) {
  const { bounds } = validatePreparedAsset(deck.asset.recipe).construction;
  const [x, z, X, Z] = deck.clearance;
  return {
    min: [x / 1000, bounds.min[1], z / 1000],
    max: [X / 1000, bounds.max[1] + headroom / 1000, Z / 1000],
  } as const;
}

/**
 * @param graph - All declared roles and dependencies, already admitted.
 * @param source - Checked real original Site stocks. @param terrain - Exact source binding.
 * @param kit - Trusted pinned providers; raw graph chooses capability, not implementation.
 * @param head - Captured ordinary snapshot. @param intent - Canonical input identity.
 * @param signal - Lifetime for bounded provider preparation. @param current - F11 source fence.
 * @returns First complete verified joint realization. No prepared prefix reaches World.
 */
export async function planRoadGraph(
  graph: RoadGraphRequest,
  source: ReturnTypeAwaited,
  terrain: AssetBinding,
  kit: SiteInstallation,
  head: Pick<WorldHead, "catalog">,
  intent: string,
  signal: AbortSignal,
  current: () => boolean,
) {
  const elevated = kit.metadata.packPin(nativePortal.namespace);
  const curve = kit.metadata.packPin(nativeCurve.namespace);
  if (!elevated || !curve) return { kind: "Unresolved", reason: "Unsupported" } as const;

  // The specialist runner derives DAG ordering from typed reads. Deck outputs
  // are provisional immutable values within this attempt, never historic assets
  // or cached across a different World writer revision.
  const jobs: SpecialistTask<Choices>[] = graph.roles.map((r) => {
    const reads = r.kind === "curved" ? [r.from, r.into] : [];
    return {
      key: r.id,
      reads,
      async run({ inputs, signal: stop }) {
        const owner = graphRoleOwner(intent, r.id);
        const key = await canonicalHash({ intent, role: r.id });
        if (r.kind === "elevated") {
          const deck = await buildStagedDeck(
            head,
            elevated.digest,
            key,
            terrain,
            source,
            r.settings,
            stop,
            owner,
          );
          if (!deck || !inside(graph.scope, bbox(deck, r.settings.upperHeadroomMm))) return miss;
          return { kind: "Produced", value: { kind: "elevated", deck } };
        }
        const a = inputs.get(r.from),
          b = inputs.get(r.into);
        if (a?.kind !== "elevated" || b?.kind !== "elevated") return miss;
        const options: CurveOffer[] = [];
        // At most four alternative cut pairs per link. Preserve all viable ones
        // for the common negotiation step: choosing an edge now could starve another role.
        for (const out of choices(r.outgoing))
          for (const into of choices(r.incoming)) {
            const ends = [
              { owner: a.deck.owner, end: out, recipe: a.deck.asset.recipe.digest },
              { owner: b.deck.owner, end: into, recipe: b.deck.asset.recipe.digest },
            ] as const;
            const proof = await buildMatedCurve(
              { terrain, source, decks: [a.deck, b.deck] },
              head,
              curve.digest,
              key,
              { ...r.settings, ends, bounds: graph.scope },
              0,
              stop,
              owner,
            );
            if (proof?.proposal && proof.mesh)
              options.push({
                kind: "curve",
                key: out + ":" + into,
                proof,
                claims: [a.deck.owner + ":" + out, b.deck.owner + ":" + into],
              });
          }
        return options.length ? { kind: "Produced", value: { kind: "curved", options } } : miss;
      },
    };
  });
  const prepared = await executeSpecialists(jobs, {
    signal,
    current,
    parallelism: 2,
    maxRuns: roleBudget,
    maxReplans: 0,
    limits: { maxJobs: roleBudget, maxReads: roleBudget * 2, maxKeyUnits: 32 },
  });
  if (prepared.kind !== "Complete") return prepared;

  const winning = negotiateSpecialists<Selected>({
    goals: graph.roles.map(({ id }) => id),
    signal,
    current,
    maxWork: 2048,
    available: () => 1,
    methods(key) {
      const choice = prepared.values.get(key);
      if (!choice) return [];
      const options: readonly Selected[] = choice.kind === "elevated" ? [choice] : choice.options;
      return options.map((value, cost) => ({
        id: value.kind === "curve" ? value.key : "raised",
        cost,
        propose: () =>
          value.kind === "elevated"
            ? { kind: "Produced", value }
            : {
                kind: "Produced",
                value,
                claims: value.claims.map((key) => ({ key, units: 1 })),
              },
        verify: () => true,
      }));
    },
    check({ values }) {
      const selected = [...values.values()];
      const decks = selected.flatMap((v) => (v.kind === "elevated" ? [v.deck] : []));
      const links = selected.flatMap((v) => (v.kind === "curve" ? [v.proof] : []));
      if (decks.some((row, i) => decks.slice(0, i).some((other) => !disjointDecks(row, other))))
        return miss;
      for (const [i, link] of links.entries()) {
        const next = footprint(link);
        const same = new Set(link.old.map(({ id }) => id));
        // The stock verifies exact half-spaces at its *own* old cuts.
        // Other links/decks never borrow one of its exemptions or ignore its full swept footprint.
        if (
          decks.some((d) => !same.has(d.owner) && !disjointDecks(d, next)) ||
          links.slice(0, i).some((other) => !disjointDecks(footprint(other), next))
        )
          return miss;
      }
      return true;
    },
  });
  return winning.kind === "Witness"
    ? { kind: "Ready" as const, values: winning.value.values }
    : winning;
}
