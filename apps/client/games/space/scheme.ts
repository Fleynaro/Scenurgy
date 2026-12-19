/** A single Classic layout. Old caller strings are accepted but ignored. */
export type FlightScheme = "legacy" | "squadrons";
export const classicKeys = {
  boost: ["ShiftLeft", "ShiftRight"],
  autoRoll: ["AltLeft", "AltRight"],
  brake: ["KeyS", "Space"],
  look: "KeyZ",
} as const;
const retiredPreference = "scenurgy.games.space.controls.v1";

/** Retire the old choice if storage is available, but never read it as a live
 * binding. This cleanup is safe in restricted browsers and on repeated mounts. */
export function clearRetiredFlightScheme() {
  try {
    localStorage.removeItem(retiredPreference);
  } catch {
    // Classic works with or without a browser preference store.
  }
}

/** @returns Hints shared by the hangar, pause screen and game catalog. */
export function flightHints() {
  return [
    "W · Accelerate · release to coast",
    "A D · Slow roll",
    "Alt · One powered roll · hold to repeat",
    "Double-tap Alt · Cinematic turn · uses boost reserve",
    "S / Space · Brake to a stop",
    "Hold Shift · Boost · release to recharge",
    "Mouse / drag · Steer · hold Z for free look · Home to recenter",
    "F / Click · Fire blaster",
    "B · Change emitter bank",
    "V / C · Change view",
    "R · Restart flight",
    "Esc · Release mouse and pause",
  ];
}
