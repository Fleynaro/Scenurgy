/** A pre-authored animation sample. No pose, input, opposing actor, scene query
 * or display information is allowed on this fictional board-state boundary. */
export interface FlourishPhase {
  readonly serial: number;
  readonly strength: number;
}

/** Pacing for the whole board, not a per-frame state or an immunity status. */
export class StagePasses {
  private next = 0;
  private readonly used = new Map<number, number>();

  /** @param wing - Already-assigned recipient's board slot.
   * @param at - Time of the unchanged exchange.
   * @param begin - Existing animation at its start.
   * @param end - Existing animation at the normal settlement time.
   * @returns One opt-in no-score exchange. Ordinary turns remain independent. */
  admit(wing: number, at: number, begin?: FlourishPhase, end?: FlourishPhase): boolean {
    if (at < this.next || !begin || !end || begin.serial !== end.serial ||
        this.used.get(wing) === begin.serial || begin.strength < 0.06 ||
        begin.strength > 0.72 || end.strength < begin.strength + 0.11) return false;
    this.used.set(wing, begin.serial);
    this.next = at + 1.8;
    return true;
  }
}
