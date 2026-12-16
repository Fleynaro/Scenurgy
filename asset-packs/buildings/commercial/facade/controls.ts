import { choice, range } from "../fields";

/** Independent scalar influences except for the geometric profile selector. The same
 * controls describe a narrow shopfront and an upper office floor. No slider is a
 * request to populate a shop, animate an entrance or install a runtime light. */
export const facadeControls = {
  groundUse: choice(
    "Ground floor use",
    "auto",
    "private",
    "retail",
    "hospitality",
    "lobby",
    "service",
  ),
  galleryVeil: range("Gallery screen relief", 0),
  tenant: choice(
    "Street tenant",
    "auto",
    "bakery",
    "books",
    "market",
    "deli",
    "cafe",
    "bistro",
    "diner",
    "grill",
  ),
  signScript: choice("Storefront lettering", "latin", "cyrillic"),
  glazing: range("Window area", 0.65),
  rhythm: range("Bay frequency", 0.5),
  curtainWall: range("Continuous glazing", 0.25),
  windowStyle: choice("Window profile", "auto", "punched", "ribbon", "arched", "lancet", "lattice"),
  frameDepth: range("Frame relief", 0.4),
  mullions: range("Glazing bar density", 0.35),
  storefront: range("Street display glazing", 0.6),
  signage: range("Entrance sign", 0.5),
  canopy: range("Entrance canopy", 0.45),
  awnings: range("Shop awnings", 0),
  columns: range("Colonnade", 0),
  ornament: range("Architectural ornament", 0.45),
  bands: range("String courses", 0.35),
  fins: range("Sun fins", 0.12),
  bracing: range("Exposed diagonal truss", 0),
  screens: range("Sun screens", 0),
} as const;
