# Fleet field guide and orbital assets

[Spacecraft](../README.md) · [Setting pack](../../README.md) · [Flight registration](../flight-catalog.ts) · [SpaceSim](../../../../apps/client/games/space/README.md)

**Choose a period, then an allegiance.** The period describes a conflict, not the pilot's side. The [public catalog](../battle-catalog.ts) exports plain records from [ships](ships.ts) and [orbital environments](planets.ts); it loads no meshes, scenes or external references. In Models each installed ship's description begins with the same dossier. Flight menus and the built ship can read `profile.lore` without matching labels.

| Period key | Sides eligible in this period | Scope |
| --- | --- | --- |
| `republic` | [Galactic Republic](https://www.starwars.com/databank/galactic-republic) vs [Separatist Alliance](https://www.starwars.com/databank/confederacy-of-independent-systems) | Clone Wars. The [Trade Federation](https://www.starwars.com/databank/trade-federation) backed the Separatists; it was not the name of the entire coalition. |
| `empire` | [Galactic Empire](https://www.starwars.com/databank/galactic-empire) vs [Rebel Alliance](https://www.starwars.com/databank/rebel-alliance) | Galactic Civil War. Not the earlier transition from the Republic or the later Resistance and First Order conflict. |

**How to read the roster.** The first link opens Scenurgy's builder notes and physical evidence. The name links to the historical reference. Descriptions are original summaries: story, appearance and service history are not game statistics. Databank entries are the first source. Where class names are missing, the licensed Atomic Mass Games and Fantasy Flight Games publications below establish the depicted class and affiliation, not the physics of this game.

- **Installed** means a bare ID has a real [flight drawing](../shared/flight-contract.ts). A crew in the story does not guarantee a modeled station: only `buildFlight(...).pilot` confirms one in the chosen drawing.
- **Assigned** means a subset of those drawings can be cast in a period. `fighter` covers the selectable battle pilots, including bombers. `capital` is the large-ship **game slot**, not a historical reclassification. `other` means a supporting craft or named guest. A roster entry is not a guarantee it appears at every fleet size.
- **Duty** specifies what the vessel contributes. A carrier, line escort, troop transport, flagship and bomber are not interchangeable even when sharing a scale. These tags are scenario decisions. Fleet composition, movement, available player controls and limits on unique ships belong to the game host.
- The independent drawings remain available to free flight. A proposed design is not a selectable asset. There is no synthetic substitute or implicit side from an ID prefix.

## Clone Wars

### Galactic Republic

| Flight ID · builder | Scale / duty | Identity and scenario interpretation |
| --- | --- | --- |
| [`v19-torrent`](../ships/v19-torrent/README.md) | fighter / interceptor | [V-19 Torrent](https://www.starwars.com/databank/v-19-torrent). A clone-piloted fighter seen over Teth and Ryloth. The central fin swings between a folded parking position and a distinctive three-fin flight silhouette. |
| [`arc-170`](../ships/arc-170/README.md) | fighter / multirole | [ARC-170 starfighter](https://www.starwars.com/databank/arc-170-starfighter). A wide-wing Republic patrol fighter. Its long cockpit houses a three-clone crew in the story, with a separate astromech socket; that is not a promise of three playable seats. |
| [`alpha3-vwing`](../ships/alpha3-vwing/README.md) | fighter / interceptor | [Alpha-3 Nimbus-class V-wing](https://www.starwars.com/databank/v-wing-fighter). A compact late-war Republic fighter with swept, folding radiator panels. Early Imperial pilots also flew V-wings; this drawing fills the Republic slot only. |
| [`delta-7`](../ships/delta-7/README.md) | fighter / interceptor | [Delta-7 Jedi Starfighter](https://www.starwars.com/databank/delta-7-jedi-starfighter). A one-seat Jedi courier and fighter with a broad triangular plan. It is the earlier design, predating the much smaller forked Eta-2. |
| [`eta-2-jedi-starfighter`](../ships/eta-2-jedi-starfighter/README.md) | fighter / interceptor | [Eta-2 Jedi Starfighter](https://www.starwars.com/databank/eta-2-jedi-starfighter). A short, fork-nosed Jedi interceptor with an exposed central canopy. The late Clone Wars model flew over Coruscant, not in the later Rebel fleet. |
| [`laat-gunship`](../ships/laat/README.md) | other / transport | [Republic Gunship LAAT/i](https://www.starwars.com/databank/Republic-Attack-Gunship). A low-altitude clone transport with sliding bay doors. It brings infantry to the ground; using it in orbit is a sandbox concession, not a claim about an open cabin in vacuum. |
| [`venator`](../ships/venator/README.md) | capital / carrier | [Venator-class Star Destroyer](https://www.starwars.com/databank/Republic-Attack-Cruiser). The Republic fleet carrier and cruiser with a long dorsal hangar. Venators survived into Imperial service, but this is the Republic configuration, not an Imperial-class destroyer. |
| [`acclamator`](../ships/acclamator/README.md) | capital / transport | [Acclamator-class assault ship](https://www.atomicmassgames.com/character/galactic-republic-fleet-starter/). A wedge-shaped Republic assault transport carrying clone troops and vehicles between orbit and the surface. The deep landing hull distinguishes it from the Venator. |

### Separatist Alliance

| Flight ID · builder | Scale / duty | Identity and scenario interpretation |
| --- | --- | --- |
| [`vulture-droid`](../ships/vulture-droid/README.md) | fighter / multirole | [Vulture Droid · Droid Starfighter](https://www.starwars.com/databank/vulture-droid). The Trade Federation's autonomous fighter, later common in Separatist formations. Its wing panels unfold into four walking legs; the central head is not a pilot's cabin. |
| [`droid-tri-fighter`](../ships/droid-tri-fighter/README.md) | fighter / interceptor | [Droid Tri-Fighter](https://www.fantasyflightgames.com/en/news/2020/10/21/total-destruction/). A late Clone Wars interceptor with three curved wings surrounding a spherical droid core. The machine itself flies; there is no organic pilot. |
| [`hmp-droid-gunship`](../ships/hmp-droid-gunship/README.md) | other / gunship | [HMP droid gunship](https://www.starwars.com/databank/droid-gunship). A broad, disc-shaped Separatist support droid that can transport other droids underneath. It belongs to low-altitude operations; orbital support is a game option. |
| [`lucrehulk`](../ships/lucrehulk/README.md) | capital / carrier | [Lucrehulk-class battleship](https://www.starwars.com/databank/trade-federation-battleship). The Trade Federation's vast ring hull surrounds a central sphere. It serves as a fleet carrier here; a dedicated droid control ship is a particular variant, not every ring ship. |
| [`munificent`](../ships/munificent/README.md) | capital / frigate | [Munificent-class star frigate](https://www.atomicmassgames.com/character/separatist-alliance-fleet-starter/). A Separatist frigate associated with the Banking Clan. Two long forward shells frame an open spine; it fills the escort role among much larger carriers. |
| [`invisible-hand`](../ships/invisible-hand/README.md) | capital / flagship | [Invisible Hand](https://www.starwars.com/databank/invisible-hand). General Grievous's Providence-class flagship during the raid on Coruscant. This is a named vessel, not the name of every Separatist cruiser. |

**Boundary cases.** The [Venator](https://www.starwars.com/databank/venator-class-star-destroyer) and [V-wing](https://www.starwars.com/databank/v-wing-fighter) also served the early Empire. A later operator does not move these Republic drawings into the Civil War pool. The LAAT/i and HMP are support aircraft; orbit is an artistic scenario choice. The attack on Coruscant motivates the flagship pairing, but choosing that location is not a script recreating an exact event.

## Galactic Civil War

### Galactic Empire

| Flight ID · builder | Scale / duty | Identity and scenario interpretation |
| --- | --- | --- |
| [`tie-fighter`](../ships/tie-fighter/README.md) | fighter / multirole | [Imperial TIE Fighter](https://www.starwars.com/databank/tie-fighter/). The Empire's compact single-seat fleet fighter. Its spherical pod and two tall hexagonal panels form the baseline silhouette for the TIE family. |
| [`tie-interceptor`](../ships/tie-interceptor/README.md) | fighter / interceptor | [TIE Interceptor](https://www.starwars.com/databank/tie-interceptor). A faster TIE relative with four pointed wing tips and bent panels. This is the Imperial interceptor seen at Endor, not a standard TIE with a different paint job. |
| [`tie-bomber`](../ships/tie-bomber/README.md) | fighter / bomber | [Imperial TIE Bomber](https://www.starwars.com/databank/tie-bomber). A specialized twin-hulled Imperial bomber. A second cylindrical pod next to the cockpit sets its outline apart from the one-pod line fighters. |
| [`lambda`](../ships/lambda/README.md) | other / shuttle | [Lambda-class T-4a Shuttle](https://www.starwars.com/databank/Imperial-Shuttle). An Imperial personnel and cargo shuttle. Its tall fixed fin stays upright while the two broad wings fold for landing. The Empire operates the standard drawing. |
| [`lambda-remake`](../ships/lambda-remake/README.md) | other / shuttle | [Lambda-class T-4a · Mesh remake](https://www.starwars.com/databank/Imperial-Shuttle). A second Scenurgy drawing of the same Imperial transport, with a different mesh and cabin. It is an alternative Lambda, not another canonical ship class. |
| [`star-destroyer`](../ships/star-destroyer/README.md) | capital / destroyer | [Imperial Star Destroyer](https://www.starwars.com/databank/imperial-star-destroyer). The Imperial fleet's wedge-shaped command ship. Its ventral hangar carries smaller craft; the raised bridge and solid upper hull distinguish it from a Venator. |

### Rebel Alliance

| Flight ID · builder | Scale / duty | Identity and scenario interpretation |
| --- | --- | --- |
| [`x-wing`](../ships/x-wing/README.md) | fighter / multirole | [T-65 X-wing starfighter](https://www.starwars.com/databank/x-wing-starfighter). The Alliance's versatile single-seat T-65, recognizable by four split wings and an astromech behind the pilot. This is the Rebel model, not a Resistance T-70. |
| [`a-wing`](../ships/a-wing/README.md) | fighter / interceptor | [A-wing Fighter](https://www.starwars.com/databank/a-wing-fighter). The small arrowhead interceptor flown by Rebel pilots at Endor. Two large drives flank a short cockpit; later Resistance descendants are outside this scenario. |
| [`y-wing`](../ships/y-wing/README.md) | fighter / bomber | [BTL-A4 Y-wing starfighter](https://www.starwars.com/databank/y-wing-starfighter). A long-fuselage Rebel bomber with exposed engine structures and one pilot. The Y-wing family also flew in the Clone Wars, but this BTL-A4 drawing is not the earlier Republic fit. |
| [`millennium-falcon`](../ships/millennium-falcon/README.md) | other / freighter | [Millennium Falcon](https://www.starwars.com/databank/millennium-falcon). A privately operated Corellian freighter with an offset cockpit and a long history of modifications. Its Alliance service at Endor makes it a guest, not a mass-produced Rebel fighter. |
| [`mc80`](../ships/mon-cal/README.md) | capital / carrier | [MC80 · Liberty](https://www.starwars.com/databank/Mon-Calamari-Star-Cruiser). Mon Cala brought great cruisers into the Rebel Alliance. This Liberty-type MC80 has swept wings, a rounded hull and a starboard bay, distinct from the wingless Home One. |
| [`mc75`](../ships/mc75/README.md) | capital / flagship | [MC75 Profundity](https://www.starwars.com/databank/profundity). Converted from a civic tower beneath the polar ice of Mon Cala, this MC75 was Admiral Raddus’s flagship at Scarif. The Death Star plans reached the Alliance aboard Profundity. |
| [`ef76-nebulon-b`](../ships/nebulon-b/README.md) | capital / frigate | [EF76 Nebulon-B Frigate](https://www.starwars.com/databank/nebulon-b-frigate). A Rebel convoy escort with a deep forward keel, slender spine and seven engines. The fleet also used medical frigates of this type; Luke recovered aboard one after Cloud City. |
| [`cr90`](../ships/cr90/README.md) | free / escort | [CR90 corvette · Tantive IV](https://www.starwars.com/databank/Tantive-IV). An Alderaanian diplomatic corvette that carried the Death Star plans for the Rebellion. A smaller escort, the CR90 remains available in Free Flight, not as a Rebel capital. |

**Try the three exteriors.** In Fleet battle choose Galactic Civil War and the Rebel Alliance. With two capitals per side, seed `859` gives Liberty and Profundity, `860` gives Profundity and the Nebulon-B, and `863` gives the frigate and Liberty. One capital keeps only the first entry. The pairings are sandbox casts, not a claim that the ships fought together at Scarif. The winged hull here represents the [Liberty type](https://images-cdn.fantasyflightgames.com/ffg_content/StarWarsRPG/age-of-rebellion/beta/Week%204_Low%20Res.pdf#page=6), not Home One. The [licensed frigate booklet](https://www.lego.com/cdn/product-assets/product.bi.core.pdf/6560321.pdf#page=132) supplements the Databank’s class name.

**Boundary cases.** The [Rebel BTL-A4](https://images-cdn.fantasyflightgames.com/filer_public/03/4e/034e7acf-cbe3-409a-bc19-762b9aa012b9/rebels_v2.pdf#page=1) and [Republic BTL-B](https://images-cdn.fantasyflightgames.com/filer_public/51/59/51593476-5cf4-4bbb-bb6b-08870b9db895/republic.pdf#page=1) are not interchangeable. A family spanning both periods does not authorize both drawings. The same principle separates a Rebel T-65 from later generations. The two Lambda entries are alternate meshes of one design. The Falcon and Tantive IV identify particular vessels, not canonical fleets of duplicates.

### Local, independent or original craft

| Flight ID · builder | Scale / duty | Identity and scenario interpretation |
| --- | --- | --- |
| [`naboo-n1-starfighter`](../ships/naboo-n1-starfighter/README.md) | free / escort | [Naboo N-1 Starfighter](https://www.starwars.com/databank/naboo-n-1-starfighter). A polished yellow fighter of Naboo's Royal Security Forces, seen defending Naboo before the Clone Wars. Local service does not automatically make it a Republic line fighter. |
| [`naboo-royal-starship`](../ships/naboo-royal-starship/README.md) | free / courier | [Naboo Royal Starship](https://www.starwars.com/databank/naboo-royal-starship). A mirror-finished J-type 327 diplomatic vessel of the Naboo monarchy. It carried Queen Amidala past the blockade; it is not a regular warship. |
| [`slave-i`](../ships/slave-i/README.md) | free / independent | [Slave I · Firespray-31](https://www.starwars.com/databank/boba-fetts-starship). A privately modified patrol craft flown by Jango and later Boba Fett. The owners' contracts span periods and employers, so it has no permanent fleet allegiance. |
| [`arclight-cruiser`](../ships/cruiser/README.md) | free / carrier | [Arclight cruiser](../ships/cruiser/README.md). An original Scenurgy carrier with a split bow, a recessed flight deck and a variable bank of ring drives. It has no canonical Star Wars service history. |

The N-1 and royal transport predate the Clone Wars in their best-known Naboo service. The Firespray has independent owners. Arclight is a local design whose provenance is the linked builder documentation, not an invented Databank article.

## Research ledger, not a menu

These are **proposals only**. [Candidate records](ships.ts) have a `reference`, not a flight `id`, profile, constructor or selectable entry. A model being worked on elsewhere does not make it installed here. Their roles below are proposed game uses.

| Period / side | Reference | Proposed duty and rationale |
| --- | --- | --- |
| Clone Wars / Galactic Republic | [Republic frigate](https://www.starwars.com/databank/republic-frigate) · `republic-frigate` | **frigate**. A former diplomatic cruiser adapted for the Republic fleet. The long, narrow hull would add an escort smaller than either existing Republic capital ship. |
| Clone Wars / Galactic Republic | [Republic attack shuttle](https://www.starwars.com/databank/republic-attack-shuttle) · `republic-attack-shuttle` | **shuttle**. A folding-wing shuttle for clone units and their officers. It represents a smaller enclosed transport, distinct from the LAAT/i troop bay. |
| Clone Wars / Separatist Alliance | [Hyena bomber droid](https://www.starwars.com/databank/hyena-bomber-droid) · `hyena-bomber-droid` | **bomber**. A broader derivative of the Vulture droid with a secondary hull. A dedicated automated bomber, not a reskin of the existing Vulture. |
| Clone Wars / Separatist Alliance | [Malevolence](https://www.starwars.com/databank/malevolence) · `malevolence` | **flagship**. Grievous's enormous early-war command ship from the hunt through the Malevolence story arc. It predates the raid led by Invisible Hand. |
| Civil War / Galactic Empire | [Imperial light cruiser](https://www.starwars.com/databank/imperial-light-cruiser) · `imperial-light-cruiser` | **escort**. A narrow Imperial cruiser that patrols with smaller forces. This class would bridge the scale gap between shuttles and Star Destroyers. |
| Civil War / Galactic Empire | [Imperial Gozanti-class cruiser](https://www.starwars.com/databank/imperial-gozanti-class-cruiser/) · `gozanti` | **transport**. A compact Imperial transport that carries troops and can ferry TIEs on external mounts. It fills a different role from a Lambda personnel shuttle. |
| Civil War / Rebel Alliance | [Hammerhead corvette](https://www.starwars.com/databank/hammerhead-corvette) · `hammerhead-corvette` | **escort**. An Alliance transport and escort recognizable by its tall, blunt bow. Ships of this design served at Scarif; it is not another CR90 variant. |
| Civil War / Rebel Alliance | [B-wing Fighter](https://www.starwars.com/databank/b-wing-fighter) · `b-wing` | **bomber**. An asymmetric heavy Rebel fighter with a pivoting cockpit and a long central wing. Its small-craft slot contrasts with the larger support cruisers. |

## Five selectable orbit assets

World choice changes the view, not allegiance or gravity. Colours and shapes are interpretations of the linked world descriptions, not extracted film maps or claims of geographic fidelity.

| Asset | Appearance |
| --- | --- |
| [Coruscant](https://www.starwars.com/databank/coruscant/) · `coruscant` | The city-covered seat of government. Amber settlement arcs trace dense districts on the night side beneath a cool upper haze. |
| [Geonosis](https://www.starwars.com/databank/geonosis) · `geonosis` | The ringed, arid home of the Geonosians. Long rust-red ridges and pale sediment bands show through a dusty ochre atmosphere. |
| [Mustafar](https://www.starwars.com/databank/mustafar) · `mustafar` | A volcanic world of dark rock and lava. Incandescent seams follow the crust under a thin red-orange limb. |
| [Hoth](https://www.starwars.com/databank/hoth) · `hoth` | A frozen world where the Alliance hid Echo Base. Fractured blue ice breaks up bright snowfields beneath polar cloud cover. |
| [Scarif](https://www.starwars.com/databank/scarif) · `scarif` | A tropical ocean dotted with islands. Pale shallows outline small green land masses between broad cloud banks. |

The [stage](../../../../apps/client/gallery/rendering/stage.ts) accepts a surface as the optional fourth environment argument. The [sky shader](../../../../apps/client/gallery/rendering/stars.ts) evaluates a sphere analytically per ray, using the same camera-relative cube and primary light as the default inspection view. Relief and cloud bands use separate channels of one seeded, trilinear 64² lattice. A world uses seven samples of that tile, no texture URL or baked lighting. The ring is a plane intersection clipped against the nearer limb. District lights and molten seams are independent emissions, not a glow painted onto the ships.

| [Recipe](planets.ts) | Meaning |
| --- | --- |
| `low`, `high`, `cloud`, `atmosphere`, `glow` | Packed 0xRRGGBB pigment stops. The accent supplies settlement or lava emission, or non-emitting shallow-water tint. |
| `scale` | Positive terrain repetition multiplier; the presets span 0.81–1.73. |
| `threshold`, `relief`, `cloudCover` | Unit fractions: land cutoff, ridge contribution and cloud opacity. |
| `settlements`, `fissures`, `shallows`, `rings` | Independent 0–1 pattern weights. Zero disables that feature. |

An orbit is a **backdrop**, not a mesh builder. No additional geometry LODs, collisions, destruction, navigable ground, atmospheric simulation or World body exist. Its mip chain and screen derivatives filter patterns as the camera changes. The existing eight-corner sky costs 12 triangles and one 21,844-byte RGBA8 tile including mips regardless of world. This is a resource budget, not a frame-rate measurement. Omitting the recipe preserves the inspection horizon. Explicit stars-only views skip the planet.

## Integration and checks

```ts
import { battlePlanets, battleShips } from "@scenurgy/star-wars-pack/spacecraft/battle-catalog";
import { supportsFlight } from "@scenurgy/star-wars-pack/spacecraft/flight-catalog";

const alliance = battleShips.filter((ship) =>
  ship.era === "empire" && ship.side === "rebels" && supportsFlight("star-wars/" + ship.id),
);
const sunset = battlePlanets.find((p) => p.id === "scarif")?.surface;
```

A new ship needs a reviewed builder, its own profile and a real loader in the [flight registry](../flight-catalog.ts). Add the dossier with the drawing's exact name and ID, move any proposal out of the ledger, update this table and check crew, LOD and fleet eligibility separately. Do not auto-register proposals by matching words. Missing metadata must never grant eligibility.

Run `npx vitest run tests/integration/assets/rebel-capitals.test.ts tests/integration/assets/star-wars-battle-catalog.test.ts tests/unit/gallery-stars.test.ts`. [Roster tests](../../../../tests/integration/assets/star-wars-battle-catalog.test.ts) verify names, loaded IDs, era membership, exceptions, data-only proposals and orbit teardown. [Inspection checks](../../../../tests/unit/gallery-stars.test.ts) verify sky resource ownership. These checks do not compile GLSL or prove appearance. In SpaceSim select each world at fixed camera heading and seed; compare the lower horizon and then bank. The surface must move with the world rather than the HUD. Re-enter ordinary Models and check that the default orbit is unchanged.
