import {
  galleryLensOwners,
  type GalleryEmissionControl,
  type GalleryModel,
} from "@scenurgy/asset-sdk";

/** A kit explicitly declares BOTH its optical slots and the physical owners
 * on that feed. This is not "add a slider to everything with emissiveColor".
 * Moving trim, one-shot effects, fields, glare cards and preview lights are
 * not indicator lamps. The same table works before or after occurrence
 * mounting because only the mounting prefix changes, not the fixture names. */
interface Feed {
  readonly id: string;
  readonly label: string;
  readonly materials: readonly string[];
  readonly owners: RegExp;
  readonly mount?: RegExp;
}
const wiring = new Map<string, Feed[]>();

/** @param id - Stable service bus identity, not a localized UI string.
 * @param label - Human-readable device name.
 * @param finishes - Exact provider swatches (including the kit family).
 * @param owners - Authored emitting parts, never inferred from the palette.
 * @param mount - Optional ending boundary of the reusable fixture occurrence;
 * its complete prefix scopes siblings without using draw or triangle order. */
function feed(id: string, label: string, finishes: string, owners: RegExp, mount?: RegExp) {
  const materials = finishes.split(" ").map((s) => (s.startsWith("city.") ? s : "star-wars:" + s));
  const circuit = { id, label, materials, owners, ...(mount && { mount }) };
  for (const slot of materials) {
    const list = wiring.get(slot) ?? [];
    list.push(circuit);
    wiring.set(slot, list);
  }
}

// Free-standing instruments and furniture retain their occurrence in an
// assembled room. Screens and separate lamps are not one global room switch.
const bridge =
  /^(?:.*\.)?(?:bridge-terminal|bridge-console|bridge-pendant|bridge-seat|command-chair)\b/u;
const furniture =
  /^(?:.*\.)?(?:beacon-stand|tactical-table|observation-seat|wing-console|walk-in-console)\b/u;
feed(
  "bridge-instruments",
  "Console backlight",
  "bridgeFit.finish.amber bridgeFit.finish.signal bridgeFit.finish.face",
  /(?:^|\.)(?:bridge-terminal|bridge-console|bridge-pendant|bridge-seat|command-chair)\./u,
  bridge,
);
feed(
  "service-panel",
  "Panel backlight",
  "hand.finish.warm hand.finish.blue hand.finish.mark hand.finish.lamp",
  /(?:^|\.)(?:tactical-table|observation-seat|wing-console|walk-in-console)\./u,
  /^(?:.*\.)?(?:walk-in-console\.bay\d+|tactical-table\.(?:port|starboard)|observation-seat|wing-console)\b/u,
);
feed(
  "beacon",
  "Beacon intensity",
  "hand.finish.warm hand.finish.mark hand.finish.lamp",
  /(?:^|\.)beacon-stand\./u,
  furniture,
);
feed(
  "faceplate",
  "Desk backlight",
  "console.finish.blue console.finish.red console.finish.white",
  /\.faceplate\./u,
  /^.*?\.faceplate\b/u,
);
feed(
  "pod-markers",
  "Capsule status lamps",
  "escapePod.finish.marker escapePod.finish.indicator escapePod.finish.standby",
  /\.escape-pod-hatch\.|^escape-pod-hatch\./u,
  /^(?:.*\.)?escape-pod-hatch\b/u,
);
feed(
  "pod-cabin",
  "Capsule interior",
  "escapePod.finish.lamp",
  /\.cabin\.(?:left|right)\d+$/u,
  /^(?:.*\.)?escape-pod-(?:hatch|interior)\b/u,
);
feed(
  "service-drum",
  "Service drum indicators",
  "handling.finish.signal",
  /\.drum\d+\.pip\d+$/u,
  /^(?:.*\.)?utility-cylinder\b/u,
);
feed(
  "transfer-rack",
  "Transfer panel lamps",
  "transfer.finish.amber transfer.finish.red",
  /\.(?:pilot|lens|marker|hoop|panel|rib)\b/u,
  /^.*?\.transfer\b/u,
);
feed(
  "transfer-guide",
  "Passage guide strips",
  "transfer.finish.light transfer.finish.halo",
  /\.(?:slat|reveal|grille|lens|light)\b/u,
  /^.*?\.(?:bay\.\d+|grille|rib)\b/u,
);
feed(
  "lift-header",
  "Lift hall signals",
  "turbolift.finish.warm turbolift.finish.cyan turbolift.finish.red",
  /\.(?:lamp|call|arrow|tip|locator|signal)(?:\.|$)/u,
  /^(?:.*\.)?landing\.\d+/u,
);
feed(
  "lift-car",
  "Lift cabin lighting",
  "turbolift.finish.white turbolift.finish.code",
  /\.car\.|\.(?:blades|legend|oval)$/u,
  /^.*?\.car\b/u,
);
feed(
  "bridge-lift",
  "Lift lighting",
  "venatorTower.finish.lamp venatorTower.finish.blue venatorTower.finish.red",
  /(?:^|\.)lift\.(?:car|lower|upper)\./u,
  /^(?:.*\.)?lift\.(?:car|lower|upper)\b/u,
);
feed(
  "bridge-station",
  "Bridge station backlight",
  "venatorTower.finish.lamp venatorTower.finish.blue venatorTower.finish.red",
  /\.deck\.(?:left|right)\.station\./u,
  /^.*?\.station\.\d+/u,
);
feed(
  "deck-indicators",
  "Hatch status lamps",
  "venatorDeck.finish.telltale venatorDeck.finish.blue venatorDeck.finish.lens",
  /\.(?:keys|indicator|guide)\b/u,
  /^(?:.*\.)?(?:fore|aft|port|starboard)\b/u,
);
feed(
  "deck-light",
  "Deck lighting",
  "venatorDeck.finish.lens venatorDeck.finish.blue",
  /\.(?:light|lamp|bar|line|signal)\b/u,
  /^(?:.*\.)?baypanel\.\d+/u,
);

// Fixtures, guides and data racks are separate building services. Projection
// volumes and fake daylight behind architectural glass are intentionally absent.
feed("temple-sconce", "Gallery sconces", "templePassage.finish.lamp", /\.(?:a|b|light)\.lens$/u);
feed(
  "temple-lamps",
  "Hall luminaires",
  "templeHall.finish.light templeHall.finish.cool",
  /\.(?:lens|lamp|light|guide|ring|optic)\d*$/u,
  /^(?:.*\.)?hall\.(?:lower|upper|temple|ground|front|rear|left|right)\b/u,
);
feed(
  "temple-console",
  "Terminal backlight",
  "templeHall.finish.signal templeHall.finish.data templeHall.finish.cool",
  /\.(?:terminal-?\d*|console|keypad|controls|diagnostic|indicator|kiosk)\./u,
  /^(?:.*\.)?(?:desk\d+|terminal-?\d*|console|keypad|controls|diagnostic|indicator|kiosk)\b/u,
);
feed(
  "archive",
  "Archive shelf illumination",
  "templeHall.finish.data templeHall.finish.cool",
  /\.shelf\.(?:back|front)\.row\d+$/u,
  /^.*?\.bay\d+--?\d+/u,
);
feed(
  "approach",
  "Hangar approach markers",
  "templeHangar.finish.light templeHangar.finish.warm",
  /\.(?:pilot|edge|indicator|display|lamp[AB]|light)\d*$/u,
  /^(?:.*\.)?(?:west|east|crew|service)\b/u,
);
feed(
  "downlight",
  "Pendant lamp",
  "templeHangar.finish.light templeHangar.finish.warm templeHangar.finish.beam",
  /(?:^|\.)(?:lens|shaft|pilot\d+\.lamp)$/u,
  /^(?:.*\.)?light\d+\b/u,
);
feed(
  "palace-sconce",
  "Wall sconces",
  "palace.finish.glow",
  /(?:^|\.)sconce\.(?:upper|lower)$/u,
  /^(?:.*\.)?(?:west|east|north|south)\b/u,
);
feed(
  "palace-entry",
  "Door signals",
  "interior.finish.lamp palace.terminal.accent",
  /\.door\.(?:led|left|right)\./u,
  /^(?:.*\.)?(?:west|east|north|south)\b/u,
);
feed(
  "theed-bay",
  "Alcove markers",
  "theed-pearl theed-red",
  /\.(?:sconce|signal|meter|pin|status|switches)(?:\.|$)/u,
  /^(?:.*\.)?(?:bay\.\d+|alcove|deck|end)\b/u,
);
feed(
  "walkway",
  "Walkway edge lamps",
  "walkway.coat.lamp walkway.coat.dash",
  /\.(?:bar|dash)\.\d+$/u,
  /^(?:.*\.)?(?:walk|bridge)\b/u,
);
feed("egress", "Exit beacons", "hall.red hall.pearl", /\.exit\.[lr]\.(?:beacon|signal)\./u);
feed(
  "station-guide",
  "Station guidance",
  "station.finish.accent station.finish.blue",
  /\.(?:post-?\d*|key|button|readout|display|head|tick|guide|guideB|code)(?:\.|$)/u,
  /^(?:.*\.)?(?:entrance|entry|station|mouth\d+)\b/u,
);
feed(
  "station-lens",
  "Station luminaires",
  "station.finish.lamp station.finish.warm",
  /\.(?:lens|strip|lamp\d*|light|ribbon)\b/u,
  /^(?:.*\.)?(?:bay\.\d+|pier\.\d+|mouth\d+|cabinet|roof|station\.front\.[ab])\b/u,
);
feed(
  "quarters",
  "Quarters lighting",
  "quarters.finish.warm quarters.finish.ember quarters.finish.white",
  /\.(?:blade|lens|rim|service|runner|indicator|lamp|latch)\b/u,
);
feed(
  "observation",
  "Observation guides",
  "observation.finish.blue observation.finish.marker observation.finish.white",
  /(?:^|\.)(?:lane|seat|guard|station|well)\./u,
  /^(?:.*\.)?(?:lane|seat|guard|station|well)\b/u,
);
feed(
  "bridge-markers",
  "Bridge markers",
  "bridgeShell.finish.amber bridgeShell.finish.beam",
  /\.(?:slot|mark|light|lamp|cuff|indicator)\./u,
);
feed(
  "evacuation",
  "Evacuation guide lamps",
  "escapeGallery.finish.amber escapeGallery.finish.green escapeGallery.finish.ice",
  /\.(?:service|intake|opening|side)\./u,
);
feed(
  "hangar-lamps",
  "Berth indicators",
  "main.finish.cool main.finish.pilot main.finish.guide",
  /\.(?:eye|head|rim|pin|alert|edge)(?:\.|$)/u,
  /^(?:.*\.)?(?:port|starboard|beam|gate|aft|forward|deck|truss|roof|pad|main|side)\b/u,
);
feed(
  "hangar-lens",
  "Hangar fixtures",
  "main.finish.warm main.finish.cool",
  /\.(?:beacon|lamp|guide|lens)(?:\.|$)/u,
  /^(?:.*\.)?(?:port|starboard|beam|gate|aft|forward|deck|truss|roof|pad|main|side)\b/u,
);
feed(
  "service-aisle",
  "Service aisle lamps",
  "broadside.finish.cold broadside.finish.warm broadside.finish.scarlet",
  /\.(?:lamp\d+|light-?\d+x\d+)$/u,
);
feed(
  "display",
  "Station indicators",
  "deckArt.finish.glass deckArt.finish.lamp",
  /\.(?:pip|strip)-?\d+$/u,
  /^(?:.*\.)?station\b/u,
);
feed(
  "festoon",
  "Overhead warning lights",
  "deckArt.finish.crimson",
  /\.pod\d+\.(?:lamp|line|marker)/u,
  /^(?:.*\.)?pod\d+\b/u,
);
feed(
  "transport-signals",
  "Transport position lamps",
  "mtt.finish.light",
  /(?:^|\.)mtt\.(?:port|starboard)\.(?:signal|light)\./u,
  /^(?:.*\.)?mtt\b/u,
);

// Hull lighting has its own bus. It must never turn a propulsion corona,
// a glass canopy or a bay field into a lamp when the owner is shared.
feed(
  "corvette-nav",
  "Navigation lights",
  "cr90-coat.lamp",
  /^(?:port|starboard)\.shoulder\.beacon$/u,
);
feed(
  "transom",
  "Service belt lighting",
  "acclamator-coat.cyan acclamator-coat.warm",
  /^(?:port|starboard)\.(?:transom|belt)\./u,
  /^(?:port|starboard)\b/u,
);
feed(
  "ring-lights",
  "Hangar markers",
  "lucrehulk-coat.cyan lucrehulk-coat.warm",
  /^(?:port|starboard)\.(?:hangar|sector\d+)\./u,
  /^(?:port|starboard)\.(?:hangar|sector)/u,
);
feed(
  "hull-signals",
  "Hull lighting",
  "ih-signal ih-window vnt-signal vnt-window imperial-window imperial-red mf-window mun-window mun-signal mun-mint station-light station-red",
  /^(?:hull|portWing|starboardWing|portServiceBank|starboardServiceBank|portWindows|starboardWindows|trench|bridge\.head\.visor|wings\.(?:port|starboard)\.tip)(?:\.|$)/u,
);
feed(
  "clearance",
  "Rooftop beacons",
  "city.clearance",
  /^(?:building|senate|forum)\..*\.(?:beacon|lamp)$/u,
  /^(?:building|senate|forum)/u,
);

/** @param source - Provider projection; static meshes remain immutable.
 * @returns Retained control descriptors. Rating = builder's as-built light
 * output, not a new point light. One physical owner can have one dimmer
 * plus an independent rigid transform. Individual pilots and already
 * declared circuits have priority, including when this is called twice. */
export function wireServiceCircuits(source: GalleryModel): GalleryModel {
  const existing = source.emissionControls ?? [];
  const claimed = new Set([
    ...existing.flatMap((c) => c.parts),
    ...(source.lightControls?.flatMap(galleryLensOwners) ?? []),
  ]);
  const groups = new Map<string, { feed: Feed; zone: string; parts: Set<string> }>();
  for (const mesh of source.meshes) {
    if (!mesh.emission || !mesh.indices.length || mesh.background || mesh.unlit || mesh.skin)
      continue;
    const feeds = wiring.get(mesh.material);
    if (!feeds) continue;
    const add = (part: string) => {
      if (claimed.has(part)) return;
      const circuit = feeds.find((f) => f.owners.test(part));
      if (!circuit) return;
      const zone = circuit.mount?.exec(part)?.[0] ?? "local";
      if (!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/u.test(zone)) return;
      const key = circuit.id + "/" + zone;
      let group = groups.get(key);
      if (!group) {
        group = { feed: circuit, zone, parts: new Set() };
        groups.set(key, group);
      }
      // Never issue a partial "room" control for half a huge room. An
      // oversized circuit stays passive until the kit authors finer bays.
      if (group.parts.size <= 128) group.parts.add(part);
      claimed.add(part);
    };
    if (mesh.surfaces?.length)
      for (const range of mesh.surfaces) add(range.sourcePart ?? range.part);
    else add(mesh.part);
  }
  const controls = [...existing];
  // Stable keys, not draw order. Admit all siblings of a family or none:
  // a giant deck must never starve an unrelated fixture or exceed the SDK.
  const families = new Map<Feed, GalleryEmissionControl[]>();
  for (const { feed, zone, parts } of groups.values()) {
    if (parts.size > 128) continue;
    const list = families.get(feed) ?? [];
    list.push({
      kind: "emission",
      id: "brightness",
      path: ["services", feed.id, zone],
      label: zone === "local" ? feed.label : feed.label + " · " + zone.slice(-76),
      initial: 1,
      durationTicks: 12,
      coldReflectance: 0.1,
      parts: [...parts].sort(),
      materials: feed.materials,
    });
    families.set(feed, list);
  }
  const compare = (a = "", b = "") => (a < b ? -1 : a > b ? 1 : 0);
  const ordered = [...families.values()].sort(
    (a, b) => a.length - b.length || compare(a[0]?.path?.[1], b[0]?.path?.[1]),
  );
  for (const list of ordered) {
    if (controls.length + list.length > 128) continue;
    controls.push(...list.sort((a, b) => compare(a.path?.[2], b.path?.[2])));
  }
  return controls.length === existing.length ? source : { ...source, emissionControls: controls };
}
