import type { SurfaceSlot } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { parseLocalId } from "@scenurgy/contracts";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import { driveStations } from "./drive-layout";
import type { ImperialParameters } from "./parameters";

/** Components retain identity when the ship changes scale or surface density.
 * Each tuple names the semantic type and the parent in the ship's drawing.
 * The two window banks, door leaves and bridge wings remain individually pickable.
 */
const structure = {
  hull: ["KeelSpine"],
  portDeck: ["DorsalArmour", "hull"],
  starboardDeck: ["DorsalArmour", "hull"],
  portBelly: ["VentralArmour", "hull"],
  starboardBelly: ["VentralArmour", "hull"],
  portTrench: ["ServiceTrench", "hull"],
  starboardTrench: ["ServiceTrench", "hull"],
  portRail: ["TrenchFlange", "portTrench"],
  starboardRail: ["TrenchFlange", "starboardTrench"],
  portRibs: ["TrenchFrames", "portTrench"],
  starboardRibs: ["TrenchFrames", "starboardTrench"],
  portWindows: ["PortlightBank", "portTrench"],
  starboardWindows: ["PortlightBank", "starboardTrench"],
  portPlates: ["AccessPanels", "portDeck"],
  starboardPlates: ["AccessPanels", "starboardDeck"],
  transom: ["EngineBulkhead", "hull"],
  portButtress: ["SternButtress", "transom"],
  starboardButtress: ["SternButtress", "transom"],
  bay: ["VentralHangar", "hull"],
  bayRoof: ["HangarCeiling", "bay"],
  portDoor: ["HangarShutter", "bay"],
  starboardDoor: ["HangarShutter", "bay"],
  portGantry: ["HangarGantry", "bay"],
  starboardGantry: ["HangarGantry", "bay"],
  portLamps: ["DockLighting", "portGantry"],
  starboardLamps: ["DockLighting", "starboardGantry"],
  forwardBay: ["ShuttleRecess", "hull"],
  bulb: ["ReactorDome", "hull"],
  collar: ["DomeFairing", "hull"],
  terraceBase: ["LowerTerrace", "hull"],
  terraceMiddle: ["MiddleTerrace", "terraceBase"],
  terraceCrown: ["UpperTerrace", "terraceMiddle"],
  sternSpine: ["AftServiceSpine", "terraceBase"],
  bridgeNeck: ["CommandPylon", "terraceCrown"],
  bridgeCore: ["CommandBlock", "bridgeNeck"],
  bridgePort: ["BridgeWing", "bridgeCore"],
  bridgeStarboard: ["BridgeWing", "bridgeCore"],
  bridgeWindows: ["BridgeViewport", "bridgeCore"],
  bridgeAerial: ["SensorArray", "bridgeCore"],
  domePort: ["SensorDome", "bridgePort"],
  domeStarboard: ["SensorDome", "bridgeStarboard"],
} as const;
type Drive = (typeof driveStations)[number]["id"];
/** Stable local feature addresses including each of the seven separate shafts. */
export type Part = keyof typeof structure | Drive | `${Drive}.nozzle` | `${Drive}.emitter`;
/** The type of an occurrence stays independent of its placement and light state. */
interface Component {
  readonly id: Part;
  readonly type: string;
  readonly parent?: Part;
}

/** Register every moving leaf even when fully open. In that pose its exposed
 * outer flange remains on the jamb. No separate World objects are needed.
 */
export const components: readonly Component[] = [
  ...Object.entries(structure).map(
    ([id, tuple]): Component => ({
      id: id as keyof typeof structure,
      type: tuple[0],
      ...(tuple[1] ? { parent: tuple[1] } : {}),
    }),
  ),
  ...driveStations.flatMap(({ id, main }): Component[] => [
    { id, type: main ? "MainHousing" : "AuxiliaryHousing", parent: "transom" },
    { id: `${id}.nozzle`, type: "NozzleBell", parent: id },
    { id: `${id}.emitter`, type: "DriveThroat", parent: id },
  ]),
];

/** Cold grey variation is intentionally narrow on armour. The recessed
 * machinery must read darker than the outer plates even under flat light.
 * Three blue bands describe the rear reference's bright centre and cool rim.
 */
const palette = {
  plate: { rgb: 0xb0b5bc, roughness: 0.63, metallic: 0.19 },
  pearl: { rgb: 0xbec3cb, roughness: 0.56, metallic: 0.16 },
  chalk: { rgb: 0xd8dce2, roughness: 0.51, metallic: 0.17 },
  ash: { rgb: 0x989fa9, roughness: 0.68, metallic: 0.21 },
  slate: { rgb: 0x727d8b, roughness: 0.59, metallic: 0.3 },
  steel: { rgb: 0x4d5968, roughness: 0.56, metallic: 0.34 },
  dark: { rgb: 0x293341, roughness: 0.69, metallic: 0.26 },
  void: { rgb: 0x0e151e, roughness: 0.82, metallic: 0.09 },
  window: { rgb: 0xe1f0ff, roughness: 0.32, emission: 1.36 },
  red: { rgb: 0xff6845, roughness: 0.31, emission: 1.32 },
  ion: { rgb: 0x5eb9ff, roughness: 0.3, emission: 1.11 },
  core: { rgb: 0xe2faff, roughness: 0.28, emission: 2.55 },
  rim: { rgb: 0x2868bf, roughness: 0.35, emission: 0.94 },
} satisfies Record<string, GalleryFinish>;
export type Paint = keyof typeof palette;
const coats = Object.keys(palette) as Paint[];
const pigment = (role: Paint) => starKey("imperial-" + role);
/** The same physical pitch of panel wear spans the armour on all hull faces.
 * A third of the default frequency gives roughly 42 m maintenance courses.
 */
export const finishes: Readonly<Record<string, GalleryFinish>> = Object.fromEntries(
  coats.map((key) => [
    pigment(key),
    {
      ...palette[key],
      ...("emission" in palette[key] ? {} : { weathering: 0.72, weatheringScale: 0.34 }),
    },
  ]),
);
/** Prefix only the new vocabulary. Lens and alloy belong to the shared pack. */
export const extraSymbols: readonly SymbolDefinition[] = [
  ...Array.from(
    new Set(components.map((c) => c.type)),
    (label): SymbolDefinition => ({ id: starKey("Imperial" + label), label, kind: "type" }),
  ),
  ...coats.map(
    (name): SymbolDefinition => ({ id: pigment(name), label: "Imperial " + name, kind: "value" }),
  ),
];

/** @param p - Admitted light controls. @returns Bindings independent of LOD and seed.
 * A lamp is a backed lens. Switching off its light changes only its appearance.
 * Limit the palette of the many repeated housings to their applicable coatings.
 */
export function slots(p: ImperialParameters): SurfaceSlot[] {
  return components.flatMap(({ id }) =>
    coats.flatMap((key): SurfaceSlot[] => {
      const drive = key === "core" || key === "ion" || key === "rim";
      const lamp = key === "window" || key === "red";
      if (drive && !id.startsWith("drive.")) return [];
      if (lamp && (id.includes(".") || id === "bulb")) return [];
      const off = drive ? !p.engineGlow : lamp && !p.runningLights;
      return [
        {
          id: parseLocalId(id + "." + key, ""),
          part: parseLocalId(id, ""),
          substance: starKey(lamp || drive ? "lens" : "alloy"),
          appearance: pigment(off ? "dark" : key),
          optical: { kind: "opaque" },
        },
      ];
    }),
  );
}
