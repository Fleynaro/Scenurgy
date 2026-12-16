/** Periods and affiliations are deliberately different. "Republic" selects
 * the Clone Wars, not a pilot; "Empire" selects the Galactic Civil War. */
export type BattleEra = "republic" | "empire";
export type BattleSide = "republic" | "separatists" | "empire" | "rebels";
/** Spawn scale, NOT a canonical size classification. E.g. a corvette can
 * anchor a scenario without being relabelled a Mon Calamari cruiser. */
export type BattleRole = "fighter" | "capital" | "other";
/** Narrative job of the depicted variant, independent of scenario scale. */
export type BattleDuty =
  | "interceptor" | "multirole" | "bomber" | "gunship"
  | "transport" | "shuttle" | "courier" | "escort" | "carrier"
  | "flagship" | "destroyer" | "frigate" | "freighter" | "independent";

interface Identity {
  /** Display name. Never substitute for the stable drawing key. */
  readonly name: string;
  /** What the vessel is for, including exceptional ownership if relevant. */
  readonly description: string;
  /** First-party Databank or credited supplementary source; no runtime fetch. */
  readonly source: string;
  /** Short functional tag for menus and role-aware casts. */
  readonly duty: BattleDuty;
}
interface Assignment extends Identity {
  /** The depicted service period, not necessarily the only one in history. */
  readonly era: BattleEra;
  /** Scenario allegiance of this version. */
  readonly side: BattleSide;
  /** Game grouping, not a model capability declaration. */
  readonly role: BattleRole;
}
/** A registered flight drawing with one unambiguous scenario assignment. */
export interface BattleShip extends Assignment {
  /** Bare profile ID, never a path or an asset supplied by a save file. */
  readonly id: string;
}
/** Unaligned, ceremonial and original ships get a dossier but no fleet slot. */
export interface FlightLore extends Identity {
  readonly id: string;
  readonly era?: BattleEra;
  readonly side?: BattleSide;
  readonly role?: BattleRole;
}

/** Flight-qualified scenario choices only. Other = support, not a line
 * fighter. A role is not permission to repeat a named guest or a refit. */
export const battleShips: readonly BattleShip[] = [
  {
    id: "v19-torrent",
    name: "V-19 Torrent",
    era: "republic",
    side: "republic",
    role: "fighter",
    duty: "interceptor",
    description:
      "A clone-piloted fighter seen over Teth and Ryloth. The central fin swings between a folded parking position and a distinctive three-fin flight silhouette.",
    source: "https://www.starwars.com/databank/v-19-torrent",
  },
  {
    id: "arc-170",
    name: "ARC-170 starfighter",
    era: "republic",
    side: "republic",
    role: "fighter",
    duty: "multirole",
    description:
      "A wide-wing Republic patrol fighter. Its long cockpit houses a three-clone crew in the story, with a separate astromech socket; that is not a promise of three playable seats.",
    source: "https://www.starwars.com/databank/arc-170-starfighter",
  },
  {
    id: "alpha3-vwing",
    name: "Alpha-3 Nimbus-class V-wing",
    era: "republic",
    side: "republic",
    role: "fighter",
    duty: "interceptor",
    description:
      "A compact late-war Republic fighter with swept, folding radiator panels. Early Imperial pilots also flew V-wings; this drawing fills the Republic slot only.",
    source: "https://www.starwars.com/databank/v-wing-fighter",
  },
  {
    id: "delta-7",
    name: "Delta-7 Jedi Starfighter",
    era: "republic",
    side: "republic",
    role: "fighter",
    duty: "interceptor",
    description:
      "A one-seat Jedi courier and fighter with a broad triangular plan. It is the earlier design, predating the much smaller forked Eta-2.",
    source: "https://www.starwars.com/databank/delta-7-jedi-starfighter",
  },
  {
    id: "eta-2-jedi-starfighter",
    name: "Eta-2 Jedi Starfighter",
    era: "republic",
    side: "republic",
    role: "fighter",
    duty: "interceptor",
    description:
      "A short, fork-nosed Jedi interceptor with an exposed central canopy. The late Clone Wars model flew over Coruscant, not in the later Rebel fleet.",
    source: "https://www.starwars.com/databank/eta-2-jedi-starfighter",
  },
  {
    id: "laat-gunship",
    name: "Republic Gunship LAAT/i",
    era: "republic",
    side: "republic",
    role: "other",
    duty: "transport",
    description:
      "A low-altitude clone transport with sliding bay doors. It brings infantry to the ground; using it in orbit is a sandbox concession, not a claim about an open cabin in vacuum.",
    source: "https://www.starwars.com/databank/Republic-Attack-Gunship",
  },
  {
    id: "venator",
    name: "Venator-class Star Destroyer",
    era: "republic",
    side: "republic",
    role: "capital",
    duty: "carrier",
    description:
      "The Republic fleet carrier and cruiser with a long dorsal hangar. Venators survived into Imperial service, but this is the Republic configuration, not an Imperial-class destroyer.",
    source: "https://www.starwars.com/databank/Republic-Attack-Cruiser",
  },
  {
    id: "acclamator",
    name: "Acclamator-class assault ship",
    era: "republic",
    side: "republic",
    role: "capital",
    duty: "transport",
    description:
      "A wedge-shaped Republic assault transport carrying clone troops and vehicles between orbit and the surface. The deep landing hull distinguishes it from the Venator.",
    source: "https://www.atomicmassgames.com/character/galactic-republic-fleet-starter/",
  },
  {
    id: "vulture-droid",
    name: "Vulture Droid · Droid Starfighter",
    era: "republic",
    side: "separatists",
    role: "fighter",
    duty: "multirole",
    description:
      "The Trade Federation's autonomous fighter, later common in Separatist formations. Its wing panels unfold into four walking legs; the central head is not a pilot's cabin.",
    source: "https://www.starwars.com/databank/vulture-droid",
  },
  {
    id: "droid-tri-fighter",
    name: "Droid Tri-Fighter",
    era: "republic",
    side: "separatists",
    role: "fighter",
    duty: "interceptor",
    description:
      "A late Clone Wars interceptor with three curved wings surrounding a spherical droid core. The machine itself flies; there is no organic pilot.",
    source: "https://www.fantasyflightgames.com/en/news/2020/10/21/total-destruction/",
  },
  {
    id: "hmp-droid-gunship",
    name: "HMP droid gunship",
    era: "republic",
    side: "separatists",
    role: "other",
    duty: "gunship",
    description:
      "A broad, disc-shaped Separatist support droid that can transport other droids underneath. It belongs to low-altitude operations; orbital support is a game option.",
    source: "https://www.starwars.com/databank/droid-gunship",
  },
  {
    id: "lucrehulk",
    name: "Lucrehulk-class battleship",
    era: "republic",
    side: "separatists",
    role: "capital",
    duty: "carrier",
    description:
      "The Trade Federation's vast ring hull surrounds a central sphere. It serves as a fleet carrier here; a dedicated droid control ship is a particular variant, not every ring ship.",
    source: "https://www.starwars.com/databank/trade-federation-battleship",
  },
  {
    id: "munificent",
    name: "Munificent-class star frigate",
    era: "republic",
    side: "separatists",
    role: "capital",
    duty: "frigate",
    description:
      "A Separatist frigate associated with the Banking Clan. Two long forward shells frame an open spine; it fills the escort role among much larger carriers.",
    source: "https://www.atomicmassgames.com/character/separatist-alliance-fleet-starter/",
  },
  {
    id: "invisible-hand",
    name: "Invisible Hand",
    era: "republic",
    side: "separatists",
    role: "capital",
    duty: "flagship",
    description:
      "General Grievous's Providence-class flagship during the raid on Coruscant. This is a named vessel, not the name of every Separatist cruiser.",
    source: "https://www.starwars.com/databank/invisible-hand",
  },
  {
    id: "tie-fighter",
    name: "Imperial TIE Fighter",
    era: "empire",
    side: "empire",
    role: "fighter",
    duty: "multirole",
    description:
      "The Empire's compact single-seat fleet fighter. Its spherical pod and two tall hexagonal panels form the baseline silhouette for the TIE family.",
    source: "https://www.starwars.com/databank/tie-fighter/",
  },
  {
    id: "tie-interceptor",
    name: "TIE Interceptor",
    era: "empire",
    side: "empire",
    role: "fighter",
    duty: "interceptor",
    description:
      "A faster TIE relative with four pointed wing tips and bent panels. This is the Imperial interceptor seen at Endor, not a standard TIE with a different paint job.",
    source: "https://www.starwars.com/databank/tie-interceptor",
  },
  {
    id: "tie-bomber",
    name: "Imperial TIE Bomber",
    era: "empire",
    side: "empire",
    role: "fighter",
    duty: "bomber",
    description:
      "A specialized twin-hulled Imperial bomber. A second cylindrical pod next to the cockpit sets its outline apart from the one-pod line fighters.",
    source: "https://www.starwars.com/databank/tie-bomber",
  },
  {
    id: "lambda",
    name: "Lambda-class T-4a Shuttle",
    era: "empire",
    side: "empire",
    role: "other",
    duty: "shuttle",
    description:
      "An Imperial personnel and cargo shuttle. Its tall fixed fin stays upright while the two broad wings fold for landing. The Empire operates the standard drawing.",
    source: "https://www.starwars.com/databank/Imperial-Shuttle",
  },
  {
    id: "lambda-remake",
    name: "Lambda-class T-4a · Mesh remake",
    era: "empire",
    side: "empire",
    role: "other",
    duty: "shuttle",
    description:
      "A second Scenurgy drawing of the same Imperial transport, with a different mesh and cabin. It is an alternative Lambda, not another canonical ship class.",
    source: "https://www.starwars.com/databank/Imperial-Shuttle",
  },
  {
    id: "star-destroyer",
    name: "Imperial Star Destroyer",
    era: "empire",
    side: "empire",
    role: "capital",
    duty: "destroyer",
    description:
      "The Imperial fleet's wedge-shaped command ship. Its ventral hangar carries smaller craft; the raised bridge and solid upper hull distinguish it from a Venator.",
    source: "https://www.starwars.com/databank/imperial-star-destroyer",
  },
  {
    id: "x-wing",
    name: "T-65 X-wing starfighter",
    era: "empire",
    side: "rebels",
    role: "fighter",
    duty: "multirole",
    description:
      "The Alliance's versatile single-seat T-65, recognizable by four split wings and an astromech behind the pilot. This is the Rebel model, not a Resistance T-70.",
    source: "https://www.starwars.com/databank/x-wing-starfighter",
  },
  {
    id: "a-wing",
    name: "A-wing Fighter",
    era: "empire",
    side: "rebels",
    role: "fighter",
    duty: "interceptor",
    description:
      "The small arrowhead interceptor flown by Rebel pilots at Endor. Two large drives flank a short cockpit; later Resistance descendants are outside this scenario.",
    source: "https://www.starwars.com/databank/a-wing-fighter",
  },
  {
    id: "y-wing",
    name: "BTL-A4 Y-wing starfighter",
    era: "empire",
    side: "rebels",
    role: "fighter",
    duty: "bomber",
    description:
      "A long-fuselage Rebel bomber with exposed engine structures and one pilot. The Y-wing family also flew in the Clone Wars, but this BTL-A4 drawing is not the earlier Republic fit.",
    source: "https://www.starwars.com/databank/y-wing-starfighter",
  },
  {
    id: "millennium-falcon",
    name: "Millennium Falcon",
    era: "empire",
    side: "rebels",
    role: "other",
    duty: "freighter",
    description:
      "A privately operated Corellian freighter with an offset cockpit and a long history of modifications. Its Alliance service at Endor makes it a guest, not a mass-produced Rebel fighter.",
    source: "https://www.starwars.com/databank/millennium-falcon",
  },
  {
    id: "mc80",
    name: "MC80 · Liberty",
    era: "empire",
    side: "rebels",
    role: "capital",
    duty: "carrier",
    description:
      "Mon Cala brought great cruisers into the Rebel Alliance. This Liberty-type MC80 has swept wings, a rounded hull and a starboard bay, distinct from the wingless Home One.",
    source: "https://www.starwars.com/databank/Mon-Calamari-Star-Cruiser",
  },
  {
    id: "mc75",
    name: "MC75 Profundity",
    era: "empire",
    side: "rebels",
    role: "capital",
    duty: "flagship",
    description:
      "Converted from a civic tower beneath the polar ice of Mon Cala, this MC75 was Admiral Raddus’s flagship at Scarif. The Death Star plans reached the Alliance aboard Profundity.",
    source: "https://www.starwars.com/databank/profundity",
  },
  {
    id: "ef76-nebulon-b",
    name: "EF76 Nebulon-B Frigate",
    era: "empire",
    side: "rebels",
    role: "capital",
    duty: "frigate",
    description:
      "A Rebel convoy escort with a deep forward keel, slender spine and seven engines. The fleet also used medical frigates of this type; Luke recovered aboard one after Cloud City.",
    source: "https://www.starwars.com/databank/nebulon-b-frigate",
  },
];

/** Includes the independent flight drawings intentionally left out of casts. */
export const flightLore: readonly FlightLore[] = [
  ...battleShips,
  {
    id: "cr90",
    name: "CR90 corvette · Tantive IV",
    era: "empire",
    side: "rebels",
    duty: "escort",
    description:
      "An Alderaanian diplomatic corvette that carried the Death Star plans for the Rebellion. A smaller escort, the CR90 remains available in Free Flight, not as a Rebel capital.",
    source: "https://www.starwars.com/databank/Tantive-IV",
  },
  {
    id: "naboo-n1-starfighter",
    name: "Naboo N-1 Starfighter",
    duty: "escort",
    description:
      "A polished yellow fighter of Naboo's Royal Security Forces, seen defending Naboo before the Clone Wars. Local service does not automatically make it a Republic line fighter.",
    source: "https://www.starwars.com/databank/naboo-n-1-starfighter",
  },
  {
    id: "naboo-royal-starship",
    name: "Naboo Royal Starship",
    duty: "courier",
    description:
      "A mirror-finished J-type 327 diplomatic vessel of the Naboo monarchy. It carried Queen Amidala past the blockade; it is not a regular warship.",
    source: "https://www.starwars.com/databank/naboo-royal-starship",
  },
  {
    id: "slave-i",
    name: "Slave I · Firespray-31",
    duty: "independent",
    description:
      "A privately modified patrol craft flown by Jango and later Boba Fett. The owners' contracts span periods and employers, so it has no permanent fleet allegiance.",
    source: "https://www.starwars.com/databank/boba-fetts-starship",
  },
  {
    id: "arclight-cruiser",
    name: "Arclight cruiser",
    duty: "carrier",
    description:
      "An original Scenurgy carrier with a split bow, a recessed flight deck and a variable bank of ring drives. It has no canonical Star Wars service history.",
    source: "../ships/cruiser/README.md",
  },
];

const dossiers = new Map(flightLore.map((entry) => [entry.id, entry]));

/** @param id - Actual bare Models/flight drawing id, never a translated label.
 * @returns Shared read-only lore for the drawing, or undefined for everything
 * outside the reviewed fleet (including a future unregistered proposal). */
export function dossierFor(id: string): FlightLore | undefined {
  return dossiers.get(id);
}

/** Proposals have no id and never participate in launch or loader discovery.
 * Move one into battleShips only with a reviewed, registered flight drawing. */
export const candidateShips: readonly (Assignment & { readonly reference: string })[] = [
  {
    reference: "republic-frigate",
    name: "Republic frigate",
    era: "republic",
    side: "republic",
    role: "capital",
    duty: "frigate",
    description:
      "A former diplomatic cruiser adapted for the Republic fleet. The long, narrow hull would add an escort smaller than either existing Republic capital ship.",
    source: "https://www.starwars.com/databank/republic-frigate",
  },
  {
    reference: "republic-attack-shuttle",
    name: "Republic attack shuttle",
    era: "republic",
    side: "republic",
    role: "other",
    duty: "shuttle",
    description:
      "A folding-wing shuttle for clone units and their officers. It represents a smaller enclosed transport, distinct from the LAAT/i troop bay.",
    source: "https://www.starwars.com/databank/republic-attack-shuttle",
  },
  {
    reference: "hyena-bomber-droid",
    name: "Hyena bomber droid",
    era: "republic",
    side: "separatists",
    role: "fighter",
    duty: "bomber",
    description:
      "A broader derivative of the Vulture droid with a secondary hull. A dedicated automated bomber, not a reskin of the existing Vulture.",
    source: "https://www.starwars.com/databank/hyena-bomber-droid",
  },
  {
    reference: "malevolence",
    name: "Malevolence",
    era: "republic",
    side: "separatists",
    role: "capital",
    duty: "flagship",
    description:
      "Grievous's enormous early-war command ship from the hunt through the Malevolence story arc. It predates the raid led by Invisible Hand.",
    source: "https://www.starwars.com/databank/malevolence",
  },
  {
    reference: "imperial-light-cruiser",
    name: "Imperial light cruiser",
    era: "empire",
    side: "empire",
    role: "capital",
    duty: "escort",
    description:
      "A narrow Imperial cruiser that patrols with smaller forces. This class would bridge the scale gap between shuttles and Star Destroyers.",
    source: "https://www.starwars.com/databank/imperial-light-cruiser",
  },
  {
    reference: "gozanti",
    name: "Imperial Gozanti-class cruiser",
    era: "empire",
    side: "empire",
    role: "other",
    duty: "transport",
    description:
      "A compact Imperial transport that carries troops and can ferry TIEs on external mounts. It fills a different role from a Lambda personnel shuttle.",
    source: "https://www.starwars.com/databank/imperial-gozanti-class-cruiser/",
  },
  {
    reference: "hammerhead-corvette",
    name: "Hammerhead corvette",
    era: "empire",
    side: "rebels",
    role: "capital",
    duty: "escort",
    description:
      "An Alliance transport and escort recognizable by its tall, blunt bow. Ships of this design served at Scarif; it is not another CR90 variant.",
    source: "https://www.starwars.com/databank/hammerhead-corvette",
  },
  {
    reference: "b-wing",
    name: "B-wing Fighter",
    era: "empire",
    side: "rebels",
    role: "fighter",
    duty: "bomber",
    description:
      "An asymmetric heavy Rebel fighter with a pivoting cockpit and a long central wing. Its small-craft slot contrasts with the larger support cruisers.",
    source: "https://www.starwars.com/databank/b-wing-fighter",
  },
];
