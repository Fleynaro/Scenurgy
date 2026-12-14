import type { SymbolDefinition } from "@scenurgy/contracts";
import { parseLocalId } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import type { Part } from "../cruiser/materials";
import { parts } from "../cruiser/materials";
import type { VenatorRefitParameters } from "./refit-parameters";
import { Skin } from "./skin";
import { driveParts } from "./drives";

export const stations = ["1", "2", "3", "4"] as const;
export type ShoulderId = `${"port" | "starboard"}Turret${(typeof stations)[number]}`;
export function stationZ(index: number) {
  return -237 + 64 * index;
}

/** A cradle rides its own drum; the sliding trim rides that cradle. The
 * mechanical and fracture drawings consume the very same child addresses.
 * These two small extras are omitted in the fleet proxy. */
function shoulderChildren<T>(body: T) {
  type Member = `${ShoulderId}${"Tilt" | "Slide"}`;
  const members: Partial<Record<Member, readonly [T, ShoulderId | Member]>> = {};
  for (const side of ["port", "starboard"] as const) {
    for (const i of stations) {
      const head: ShoulderId = `${side}Turret${i}`;
      members[`${head}Tilt`] = [body, head];
      members[`${head}Slide`] = [body, `${head}Tilt`];
    }
  }
  return members as Required<typeof members>;
}
export const fineShoulderParts = new Set(Object.keys(shoulderChildren(null)));

/** @param body - Class or stock of a rigid head.
 * @param lamp - Class or stock of the neighbouring light.
 * @returns Stable pick names and parents shared by the construction
 * tree and damage support graph. No new buffers per fitting. */
export function shoulderRoles<T>(body: T, lamp: T) {
  return {
    ...shoulderChildren(body),
    // One address per rigid assembly; local X is reflected by the wing.
    portTurret1: [body, "portWing"],
    portTurret2: [body, "portWing"],
    portTurret3: [body, "portWing"],
    portTurret4: [body, "portWing"],
    portLight1: [lamp, "portWing"],
    portLight2: [lamp, "portWing"],
    portLight3: [lamp, "portWing"],
    portLight4: [lamp, "portWing"],
    starboardTurret1: [body, "starboardWing"],
    starboardTurret2: [body, "starboardWing"],
    starboardTurret3: [body, "starboardWing"],
    starboardTurret4: [body, "starboardWing"],
    starboardLight1: [lamp, "starboardWing"],
    starboardLight2: [lamp, "starboardWing"],
    starboardLight3: [lamp, "starboardWing"],
    starboardLight4: [lamp, "starboardWing"],
  } as const;
}

/** The original assemblies retain their roles; new features share their
 * parent's buffers, not its pick identity. Each component uses ship-local
 * coordinates just like the plates, so its transform is the identity. */
const children = {
  ...shoulderRoles("VenatorTurret", "VenatorLight"),
  sternYoke: ["VenatorSternYoke", "engines"],
  portLeaf: ["VenatorShutter", "hangar"],
  starboardLeaf: ["VenatorShutter", "hangar"],
  portRoll: ["VenatorRollingPanel", "portLeaf"],
  starboardRoll: ["VenatorRollingPanel", "starboardLeaf"],
  portGallery: ["VenatorGallery", "hangar"],
  starboardGallery: ["VenatorGallery", "hangar"],
  portRibs: ["VenatorReinforcement", "portLeaf"],
  starboardRibs: ["VenatorReinforcement", "starboardLeaf"],
  waistFrame: ["VenatorLateralFrame", "starboardWing"],
  portWaistFrame: ["VenatorLateralFrame", "portWing"],
  portServiceBank: ["VenatorServiceBank", "portWing"],
  starboardServiceBank: ["VenatorServiceBank", "starboardWing"],
  portGuides: ["VenatorApronGuides", "portWaistFrame"],
  starboardGuides: ["VenatorApronGuides", "waistFrame"],
  dockRim: ["VenatorDockRim", "keel"],
  dockCeiling: ["VenatorDockCeiling", "keel"],
  serviceTrench: ["VenatorServiceTrench", "keel"],
  portPod: ["VenatorCommandPod", "bridge"],
  starboardPod: ["VenatorCommandPod", "bridge"],
  portPylon: ["VenatorPylon", "bridge"],
  starboardPylon: ["VenatorPylon", "bridge"],
  portVisor: ["VenatorViewport", "portPod"],
  starboardVisor: ["VenatorViewport", "starboardPod"],
} as const;
type DrivePart = (typeof driveParts)[number];
type Child = keyof typeof children | DrivePart;

/** Ship-local triangles can be independently named within the same draw. */
export const refitParts = [
  ...Object.entries(parts).map(([id, type]) => ({ id, type, parent: id === "hull" ? "" : "hull" })),
  ...driveParts.map((id) => ({ id, type: "VenatorDrive", parent: "engines" })),
  ...Object.keys(children).map((id) => {
    const [type, parent] = children[id as keyof typeof children];
    return { id, type, parent };
  }),
];

export const socketNames = {
  main: "VenatorFlightWellSocket",
  aft: "VenatorWaistSocket",
  bridge: "VenatorVisorSocket",
} as const;

/** Extra definitions beyond the public carrier vocabulary. The isolated
 * inspection manifest provides the v2 design and provider declarations. */
export const refitSymbols: readonly SymbolDefinition[] = [
  ...Array.from(
    new Set(Object.values(children).map(([type]) => type)),
    (label): SymbolDefinition => ({ id: starKey(label), kind: "type", label }),
  ),
  { id: starKey("VenatorDrive"), kind: "type", label: "Venator drive" },
  ...Object.values(socketNames).map(
    (label): SymbolDefinition => ({ id: starKey(label), kind: "value", label }),
  ),
];

/** Extend the existing two-pass writer without changing v1's allocation or
 * mirroring conventions. Consolidating owners by coating avoids extra draws. */
export class RefitSkin extends Skin {
  declare public readonly params: VenatorRefitParameters;

  /** @param part - Stable identity of subsequent facets, until the next switch. */
  public use(part: Part | Child) {
    this.owner = part;
  }

  /** Dense interiors are omitted at fleet distance. Only their compact
   * closure surfaces remain, so a distant view never sees through the hull. */
  public get fitted(): boolean {
    return this.params.includeInteriors && this.level !== 2;
  }
}

/** @param key - Local construction key. @returns Checked SDK identity. */
export const local = (key: string) => parseLocalId(key, "");
