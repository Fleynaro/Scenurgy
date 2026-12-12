/** Recognizable exterior fittings. The provider registers these once per pack.
 * Repeated projector, grille and pipe occurrences get separate stable local IDs. */
export const fasciaTypes = [
  "Bumper",
  "BumperMoulding",
  "RadiatorGrille",
  "GrilleBlade",
  "Emblem",
  "AirIntake",
  "FogLamp",
  "Headlamp",
  "Projector",
  "RunningLight",
  "Indicator",
  "TailLamp",
  "StopLamp",
  "LightBar",
  "RegistrationPlate",
  "Splitter",
  "BullBar",
  "Diffuser",
  "Tailpipe",
  "Reflector",
] as const;
