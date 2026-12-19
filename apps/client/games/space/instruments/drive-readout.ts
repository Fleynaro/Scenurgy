/** Physical groups authored by the ship provider. The sidecar only knows the names of optical
 * outlet faces belonging to a real engine; it never infers engines from arbitrary lamp positions. */
export interface FittedEngine {
  readonly id: string;
  readonly outlets: readonly string[];
}
/** A partially lit multi-aperture pod is still powered. This visibility signal neither changes handling
 * nor claims finer mechanical knowledge than the game's currently-authoritative failed-drive mask. */
export interface EngineReadout {
  readonly online: number;
  readonly total: number;
  readonly units: readonly {
    readonly id: string;
    readonly state: "running" | "partial" | "offline";
  }[];
}
/** Read installed, mapped nozzle channels in the original stable render order. Repeated samples for
 * one aperture can belong to the same physical unit. A missing, shared or incoherent witness does not
 * turn into an unsuspected dead engine: return no physical readout and leave optical nozzle UI available. */
export function fittedEngineStates(
  layout: readonly FittedEngine[] | undefined,
  outlets: readonly { readonly owner?: string }[] | undefined,
  failed: number,
  disabled: boolean,
): EngineReadout | undefined {
  if (!layout?.length || !outlets?.length || outlets.length > 32) return;
  const used = new Set<string>(),
    ids = new Set<string>();
  const units: { id: string; state: "running" | "partial" | "offline" }[] = [];
  let online = 0;
  for (const engine of layout) {
    if (!engine.id || !engine.outlets.length || ids.has(engine.id)) return;
    ids.add(engine.id);
    let all = 0,
      live = 0;
    for (const owner of engine.outlets) {
      if (!owner || used.has(owner)) return;
      used.add(owner);
      let found = false;
      for (let i = 0; i < outlets.length; i++)
        if (outlets[i]?.owner === owner) {
          found = true;
          all++;
          if (!disabled && (failed & (1 << i)) === 0) live++;
        }
      if (!found) return;
    }
    const state = live === 0 ? "offline" : live === all ? "running" : "partial";
    if (live > 0) online++;
    units.push({ id: engine.id, state });
  }
  return { online, total: units.length, units };
}
