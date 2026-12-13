import type { ConstructiveRule } from "@scenurgy/solver";
import { freezeData } from "@scenurgy/contracts";
import { siteRules } from "./site";
import { servicePairs, siteNeed, siteType, siteUses } from "./site-stock";

/** One directed use of a physical interface. The nullary goal, if advertised,
 * requires a corresponding scoped supplier rule. Every use requires a real provider. */
export interface SiteUse {
  readonly type: string;
  readonly operation: string;
  readonly goal?: string;
}
/** Distances in metres along the opposing local forward axes. A missing port
 * means an ordinary proximity contract, without a claim of physical mating. */
export interface ServiceContact {
  readonly parent: string;
  readonly dependency: string;
  /** Place the dependent within a measured rectangular support on its consumer.
   * All lengths are metres. The aisle follows the local longitudinal axis. */
  readonly interior?: {
    /** A socket resolves the surface family to one local physical face
     * and a clear route. Omission retains the original centred quad. */
    readonly scope?: "socket/v1";
    readonly surface: string;
    readonly margin: number;
    readonly headroom: number;
    readonly aisle: number;
    /** Prove native structural contact on the actual near and far support faces.
     * Omission preserves the exact historical rectangular floor reader. */
    readonly bearing?: "native-floor/v1";
    /** After whole-station candidates, admit a single quarter-cell shift
     * behind an unpaired interior body. Requires measured native bearing. */
    readonly sampling?: "quarter-inset/v1";
    /** A measured floor can hold several separated bodies in one survey cell.
     * Legacy contacts account by individual declared foundation size. */
    readonly coverage?: "floor-union/v1";
  };
  readonly port?: {
    readonly separation: number;
    readonly maxSeparation: number;
    readonly sourceDepth: number;
    readonly targetDepth: number;
  };
}
export interface ServicePolicy {
  readonly uses: readonly SiteUse[];
  readonly contacts: readonly ServiceContact[];
  readonly rules: readonly ConstructiveRule[];
}

/** The projected forward envelopes sum to 0.77 m at adult scale. The remaining
 * gap permits seated use. Preserve the original representation in the stock pin. */
export const usePorts: readonly (NonNullable<ServiceContact["port"]> & {
  source: string;
  target: string;
})[] = [
  {
    source: "work",
    target: "rest",
    separation: 0.94,
    maxSeparation: 1.06,
    sourceDepth: 0.46,
    targetDepth: 0.31,
  },
] as const;
export const standardServices: ServicePolicy = freezeData({
  uses: siteUses.map((u) => ({ ...u, goal: siteNeed(u.operation.slice("site:use.".length)) })),
  rules: siteRules,
  contacts: servicePairs.map(({ parent, dependency }) => {
    const port = usePorts.find((p) => p.source === parent && p.target === dependency);
    return { parent: siteType(parent), dependency: siteType(dependency), ...(port && { port }) };
  }),
});
