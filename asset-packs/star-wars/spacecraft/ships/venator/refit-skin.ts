import type { SymbolDefinition } from "@scenurgy/contracts";
import { parseLocalId } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import type { Part } from "../cruiser/materials";
import { parts } from "../cruiser/materials";
import type { VenatorRefitParameters } from "./refit-parameters";
import { Skin } from "./skin";
import { driveParts } from "./drives";

/** The original assemblies retain their roles; new features share their
 * parent's buffers, not its pick identity. Each component uses ship-local
 * coordinates just like the plates, so its transform is the identity. */
const children = {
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
