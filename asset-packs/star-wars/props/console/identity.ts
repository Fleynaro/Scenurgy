import { parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** @param name - Stable Star Wars vocabulary entry. @returns A validated reference. */
export const key = (name: string) => parseSymbol("star-wars:" + name, "/console");
export const consoleProvider = key("makeConsole");
export const consoleType = key("Console");
const settings = [key("galaxy")] as const;

/** This is a closed prop. Lens here means a backed button cap, not glazing.
 * Both lens and alloy are existing substances in the retained fleet vocabulary. */
export const media = {
  shell: "alloy",
  frame: "alloy",
  chrome: "alloy",
  well: "alloy",
  red: "lens",
  blue: "lens",
  white: "lens",
  glass: "lens",
} as const;
export type Paint = keyof typeof media;
const roles = [
  "bank",
  "casing",
  "sill",
  "lip",
  "plate",
  "fastener",
  "button",
  "rack",
  "screen",
  "readout",
  "rail",
  "dial",
  "bezel",
  "slot",
  "indicator",
  "louver",
  "leg",
  "shoe",
  "brace",
  "key",
  "instrument",
  "hood",
  "collar",
  "post",
  "band",
  "cap",
] as const;
export type Role = (typeof roles)[number];
/** Keep the manifest data-only: loading asset identities never loads mesh code. */
export const consoleSymbols: readonly SymbolDefinition[] = [
  { id: consoleType, kind: "type", label: "Control console", settings },
  {
    id: consoleProvider,
    kind: "provider",
    label: "Banked console",
    outputs: [consoleType],
    settings,
  },
  ...roles.map(
    (role): SymbolDefinition => ({
      id: key("console." + role),
      kind: "type",
      label: "Console " + role,
      settings,
    }),
  ),
  ...["deckMount", "displayProp", ...Object.keys(media).map((color) => "finish." + color)].map(
    (name): SymbolDefinition => ({
      id: key("console." + name),
      kind: "value",
      label: "Console " + name,
      settings,
    }),
  ),
];
