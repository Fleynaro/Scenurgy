/** State, not a timer: the junction owner synchronises separate approaches.
 * Each key is both a lens group and its final appearance suffix. The same
 * targets drive the Gallery runtime or an authoritative host's signal plan. */
export type SignalPhase = "red" | "red-amber" | "amber" | "green" | "off";
/** @param phase - Requested indication. @returns Normalized circuit levels.
 * A dark phase keeps hardware installed; red and amber can overlap before go.
 * Automatic timing, legal interlocks and traffic priority belong to the host. */
export function trafficSignalState(phase: SignalPhase) {
  return {
    red: Number(phase === "red" || phase === "red-amber"),
    amber: Number(phase === "amber" || phase === "red-amber"),
    green: Number(phase === "green"),
  } as const;
}
