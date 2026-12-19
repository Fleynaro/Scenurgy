import type { EngineReadout } from "./drive-readout";
type Counts = { readonly online: number; readonly total: number };
/** Preserve uncertainty: explicitly name optical outlets if there is no complete physical mapping. */
export function driveIndication(nozzles: Counts, groups?: EngineReadout) {
  if (groups && groups.total > 0)
    return {
      label: `ENGINES  ${groups.online} / ${groups.total}`,
      warning: groups.units.some((u) => u.state !== "running"),
      units: groups.units,
    };
  return {
    label: nozzles.total ? `NOZZLES  ${nozzles.online} / ${nozzles.total}` : "NOZZLES  N/A",
    warning: nozzles.online < nozzles.total,
    units: [],
  };
}
