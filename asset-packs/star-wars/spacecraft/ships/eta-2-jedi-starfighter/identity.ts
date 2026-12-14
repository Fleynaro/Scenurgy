import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";

/** The catalog may discover this edition without loading the mesh compiler. */
export const eta2Provider = starKey("eta2JediStarfighter");
export const eta2Design = starKey("eta2-actis-v1");
export const eta2Subject = starKey("anakin-eta2");
export const kenobiEta2Subject = starKey("obi-wan-eta2");
const settings = [starKey("galaxy")] as const;
// Reuse the public class introduced with the N-1. The two liveries are
// examples of one design: paint alone never assigns a named identity.
const starfighter = starKey("Starfighter");
const labels = {
  shell: "Cockpit capsule",
  cowling: "Rear cowling",
  panel: "Removable body panel",
  rim: "Canopy frame",
  pane: "Canopy pane",
  viewport: "Octagonal forward viewport",
  rib: "Viewport rib",
  well: "Cockpit well",
  seat: "Pilot seat",
  headrest: "Headrest",
  display: "Panel light",
  console: "Side console",
  wing: "Swept wing",
  fork: "Forward tine",
  seam: "Skin seam",
  stripe: "Paint band",
  seal: "Fairing gasket",
  badge: "Roundel",
  vent: "Service grille",
  spar: "Side chine",
  hinge: "Folding hinge",
  foil: "Radiator foil",
  socket: "Astromech socket",
  cover: "Socket cover",
  insert: "Dome accent",
  pad: "Landing shoe",
  gear: "Landing leg",
  hub: "Aft engine pod",
  throat: "Exhaust recess",
  light: "Exhaust light",
  mounting: "Hinge support",
} as const;
export type Role = keyof typeof labels;
export const substances = {
  body: "alloy",
  shadow: "alloy",
  metal: "alloy",
  enamel: "alloy",
  accent: "alloy",
  joint: "alloy",
  glaze: "lens",
  upholstery: "hand.vinyl",
  inset: "alloy",
  lamp: "lens",
  mark: "alloy",
} as const;
export type Finish = keyof typeof substances;
/** @param role - Independent of pigment and side. @returns Registered semantic class. */
export const kind = (role: Role) => starKey("eta2." + role);
/** @param coat - An adjustable stock. @returns Catalog appearance, distinct even for coincident colours. */
export const paint = (coat: Finish) => starKey("eta2-coat." + coat);
export const eta2Symbols: readonly SymbolDefinition[] = [
  {
    id: eta2Design,
    kind: "design",
    label: "Eta-2 Actis-class light interceptor",
    aliases: ["Eta-2 Jedi Starfighter", "Jedi Interceptor", "Eta-2 Actis"],
    design: { type: starfighter, edition: "v1" },
    settings,
  },
  {
    id: eta2Subject,
    kind: "subject",
    label: "Anakin Skywalker's Eta-2 Jedi Starfighter",
    subject: { design: eta2Design },
    settings,
  },
  {
    id: kenobiEta2Subject,
    kind: "subject",
    label: "Obi-Wan Kenobi's Eta-2 Jedi Starfighter",
    subject: { design: eta2Design },
    settings,
  },
  {
    id: eta2Provider,
    kind: "provider",
    label: "Eta-2 Jedi Starfighter",
    outputs: [starfighter],
    settings,
  },
  ...(Object.keys(labels) as Role[]).map(
    (role): SymbolDefinition => ({
      id: kind(role),
      kind: "type",
      label: "Eta-2 " + labels[role],
      settings,
    }),
  ),
  ...(Object.keys(substances) as Finish[]).map(
    (coat): SymbolDefinition => ({
      id: paint(coat),
      kind: "value",
      label: "Eta-2 " + coat,
      settings,
    }),
  ),
  { id: starKey("eta2.domePort"), kind: "value", label: "Eta-2 astromech berth", settings },
];
