import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { key, namespace, substances } from "./construction/controls";
import { ports, roles } from "./construction/survey";
import hood from "./stair-hood";
import platform from "./platform-edge";
import gate from "./fare-gate";
import machine from "./ticket-machine";
import screen from "./platform-screen";
import stop from "./wheel-stop";
import fender from "./dock-fender";
import cleat from "./mooring-cleat";

/** An installation, not an auto-registration in the World. */
export const fixtures = [hood, platform, gate, machine, screen, stop, fender, cleat] as const;
/** Complete stock and part vocabulary, with no recipe-specific instance IDs. */
export const transitManifest = {
  schemaVersion: 1,
  namespace,
  version: "1.0.0",
  dependencies: [],
  symbols: [
    ...fixtures.flatMap((f) => f.symbols),
    ...roles.map(
      (role): SymbolDefinition => ({ id: key("part." + role), kind: "type", label: role }),
    ),
    ...[
      "static-stock",
      ...ports.map((p) => "port." + p),
      ...Object.keys(substances).map((s) => "finish." + s),
      ...new Set(Object.values(substances).map((s) => "substance." + s)),
    ].map((label): SymbolDefinition => ({ id: key(label), kind: "value", label })),
  ],
} as const;
export const transitFixtures = {
  current: { manifest: transitManifest, link: (pin) => fixtures.map((f) => f.link(pin)) },
} satisfies AssetProviderPack;
