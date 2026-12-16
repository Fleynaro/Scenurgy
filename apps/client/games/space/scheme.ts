/** Physical keyboard layouts. Both feed identical commands to physics. */
export const flightLayouts = {
  squadrons: {
    label: "Squadrons",
    boost: ["Space"],
    drift: ["ShiftLeft", "ShiftRight"],
    brake: ["KeyS"],
    look: "KeyL",
  },
  legacy: {
    label: "Classic",
    boost: ["ShiftLeft", "ShiftRight"],
    brake: ["KeyS", "Space"],
    drift: ["KeyX"],
    look: "KeyZ",
  },
} as const;
export type FlightScheme = keyof typeof flightLayouts;
export const defaultScheme: FlightScheme = "squadrons";
const storageKey = "scenurgy.games.space.controls.v1";

/** Blocked or damaged storage must not prevent launching the game. */
export function loadFlightScheme(): FlightScheme {
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored === "legacy" || stored === "squadrons") return stored;
  } catch {
    // The current hangar's in-memory selection remains usable.
  }
  return defaultScheme;
}

export function saveFlightScheme(value: FlightScheme) {
  try {
    localStorage.setItem(storageKey, value);
  } catch {
    // The live game already owns the chosen layout.
  }
}

export function flightHints(scheme: FlightScheme) {
  const layout = flightLayouts[scheme];
  return [
    "W · Throttle up · release to hold · best turns at 50%",
    "A D · Roll",
    (layout.brake.length === 2 ? "S / Space" : "S") + " · Throttle down to stop",
    (layout.boost[0] === "Space" ? "Space" : "Shift") + " · Toggle boost",
    (layout.drift[0] === "KeyX" ? "X" : "Shift") + " · Hold during boost to drift",
    "1 · Charge boost with engine power · 4 · Balance",
    "Mouse / drag · Steer · hold " + layout.look.slice(3) + " for free look · Home to recenter",
    "F / Click · Fire blaster",
    "B · Change emitter bank",
    "V / C · Change view",
    "R · Restart flight",
    "Esc · Release mouse and pause",
  ];
}
