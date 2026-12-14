import type { Assignment } from "../evaluation/domain";
import type { DefaultDefeat } from "../rules/predicate-default";
import { compareObjectives, scorePreferences } from "./objective";
import type { ObjectiveScore } from "./objective";
import type { SearchObjective, SearchTieKey } from "./search";

/** A verified finite binding with optional soft ranking and assumption evidence. */
interface Candidate {
  /** Complete assignment with all hard checks decided. */
  readonly assignment: Assignment;
  /** Absent when the request contains no soft objective. */
  readonly score?: ObjectiveScore;
  /** A fallback requires the finite search to separately prove defeat before release. */
  readonly failure?: DefaultDefeat;
  /** Cached only if equal comparable scores require deterministic tie breaking. */
  tieKey?: string;
}

/**
 * Retains at most one binding and the ranking gaps for one policy class.
 * Fallbacks and default-preserving candidates use distinct instances: a
 * preference or unmeasured lower-class score cannot erase a valid assumption.
 */
export class CandidateRanking {
  /** The currently preferred verified candidate in this class, if one exists. */
  public best: Candidate | undefined;
  /** Ranking limitations in this class, independent of mandatory model coverage. */
  public readonly reasons = new Set<string>();

  /**
   * @param objective - Trusted measurements for a complete binding, absent in pure feasibility mode.
   * @param tieKey - Seeded tie breaker for equal, fully comparable scores.
   */
  public constructor(
    private readonly objective: SearchObjective | undefined,
    private readonly tieKey: SearchTieKey | undefined,
  ) {}

  /**
   * @param assignment - Complete hard-feasible binding in this policy class.
   * @param failure - Exact independently false predicate for a fallback only.
   */
  public consider(assignment: Assignment, failure?: DefaultDefeat): void {
    const evidence = failure === undefined ? {} : { failure };
    if (this.objective === undefined) {
      // Every pure-feasibility binding within this class is equally valid.
      this.best ??= { assignment, ...evidence };
      return;
    }
    const score = scorePreferences(this.objective(assignment));
    if (score.unmeasured.length !== 0) this.reasons.add("UnmeasuredPreference");
    const incumbent = this.best;
    if (incumbent?.score !== undefined) {
      const order = compareObjectives(score, incumbent.score);
      if (order === undefined) {
        // Favor a fully measured report, without claiming a globally better
        // score for incompatible policies or incomplete evidence.
        this.reasons.add("IncomparableObjective");
        if (score.unmeasured.length !== 0 || incumbent.score.unmeasured.length === 0) return;
      } else if (order === 0) {
        if (this.tieKey === undefined) return;
        incumbent.tieKey ??= this.tieKey(incumbent.assignment);
        if (this.tieKey(assignment) >= incumbent.tieKey) return;
      } else if (order < 0) return;
    }
    this.best = { assignment, score, ...evidence };
  }

  /** Drop retained bindings and diagnostic state on cancellation. */
  public clear(): void {
    this.best = undefined;
    this.reasons.clear();
  }
}
