/** Local construction vocabulary. A rotor and its fixed caliper belong to the
 * wheel station, independently of the rotating rim and individual fasteners. */
export const wheelTypes = [
  "Wheel",
  "Tyre",
  "TyreTread",
  "WheelRim",
  "WheelSpoke",
  "WheelHub",
  "WheelSpindle",
  "SuspensionArm",
  "HubCap",
  "WheelNut",
  "BrakeDisc",
  "BrakeCaliper",
] as const;
