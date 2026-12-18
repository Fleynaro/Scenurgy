import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { currentRoles, roles, street11Roles } from "./construction/assembly";
import { key } from "./construction/frame";
import { currentStock, stock, street12Stock } from "./construction/surface";
import beach from "./beach";
import tramDepot from "./tram-depot";
import fillingStation from "./filling-station";
import advertisingBoard from "./advertising-board";
import towerCrane from "./tower-crane";
import parkTable from "./park-table";
import fence, { currentFence } from "./fence";
import streetLight from "./street-light";
import planter from "./planter";
import bollard from "./bollard";
import shelter from "./shelter";
import waitingSeats from "./waiting-seats";
import cycleRack from "./cycle-rack";
import litterBin from "./litter-bin";
import directionPost from "./direction-post";
import trafficSign, { currentTrafficSign } from "./traffic-sign";
import trafficSignal from "./traffic-signal";
export { trafficSignalState, type SignalPhase } from "./traffic-signal/state";
export { curbMount, type StreetFrame } from "./construction/frame";

/** Discovery is data only: no worker starts, materials or meshes until demand. */
const street11 = [fence, streetLight, planter, bollard, shelter];
const street12 = [...street11, waitingSeats, cycleRack, litterBin, directionPost];
const street13 = [...street12, trafficSign, trafficSignal];
const street14 = [...street13, fillingStation, advertisingBoard, towerCrane, parkTable];
const street15 = [...street14, beach];
const street16 = [...street15, tramDepot];
const street17 = street16.map((f) => (f === trafficSign ? currentTrafficSign : f));
export const fixtures = street17.map((f) => (f === fence ? currentFence : f));
/** @param version - SDK edition, not a branch or mutable lock.
 * @param members - Installed providers. @param vocabulary - Exact stable
 * part-role order for this edition. Keep v1.0.0 byte-for-byte replayable. */
function edition(
  version: string,
  members: typeof fixtures,
  vocabulary: readonly string[],
  finishes = street12Stock,
) {
  const manifest = {
    schemaVersion: 1,
    namespace: "streetscape",
    version,
    dependencies: [],
    symbols: [
      ...members.flatMap((f) => f.symbols),
      ...vocabulary.map(
        (label): SymbolDefinition => ({
          id: key("part." + label),
          kind: "type",
          label,
        }),
      ),
      ...Array.from(
        new Set([
          "ground",
          "datum",
          "static-survey",
          ...Object.values(finishes).map((s) => "substance." + s),
          ...Object.keys(finishes).map((s) => "finish." + s),
        ]),
        (label): SymbolDefinition => ({ id: key(label), kind: "value", label }),
      ),
    ],
  } as const;
  const entry = {
    manifest,
    link: (pin) => members.map((f) => f.link(pin)),
  } satisfies AssetProviderPack["current"];
  return entry;
}
/** Hosts control installation, residency and world placement. Each retained
 * edition links its original operations, never an alias to a newer catalog. */
export const streetscape = {
  current: edition("1.8.0", fixtures, currentRoles, currentStock),
  retained: [
    edition(
      "1.0.0",
      [fence],
      [
        "assembly",
        "post",
        "base",
        "cap",
        "collar",
        "rail",
        "picket",
        "finial",
        "brace",
        "mortar",
        "block",
        "coping",
        "hinge",
        "handle",
        "stile",
        "fastener",
        "medallion",
        "band",
      ],
    ),
    edition("1.1.0", street11, street11Roles),
    edition("1.2.0", street12, roles),
    edition("1.3.0", street13, roles, stock),
    edition("1.4.0", street14, roles, stock),
    edition("1.5.0", street15, roles, stock),
    edition("1.6.0", street16, roles, stock),
    edition("1.7.0", street17, roles, stock),
  ],
} satisfies AssetProviderPack;
export const streetscapeManifest = streetscape.current.manifest;
