import { dossierFor } from "./battle/ships";
import xwing from "./ships/x-wing/flight";
import torrent from "./ships/v19-torrent/flight";
import ywing from "./ships/y-wing/flight";
import tri from "./ships/droid-tri-fighter/flight";
import arc from "./ships/arc-170/flight";
import fighter from "./ships/tie-fighter/flight";
import interceptor from "./ships/tie-interceptor/flight";
import bomber from "./ships/tie-bomber/flight";
import nimbus from "./ships/alpha3-vwing/flight";
import arrow from "./ships/a-wing/flight";
import delta from "./ships/delta-7/flight";
import eta from "./ships/eta-2-jedi-starfighter/flight";
import n1 from "./ships/naboo-n1-starfighter/flight";
import remake from "./ships/lambda-remake/flight";
import lambda from "./ships/lambda/flight";
import firespray from "./ships/slave-i/flight";
import laat from "./ships/laat/flight";
import falcon from "./ships/millennium-falcon/flight";
import vulture from "./ships/vulture-droid/flight";
import royal from "./ships/naboo-royal-starship/flight";
import hmp from "./ships/hmp-droid-gunship/flight";
import cr90 from "./ships/cr90/flight";
import mc80 from "./ships/mon-cal/flight";
import mc75 from "./ships/mc75/flight";
import ef76 from "./ships/nebulon-b/flight";
import venator from "./ships/venator/flight";
import imperial from "./ships/star-destroyer/flight";
import hand from "./ships/invisible-hand/flight";
import acclamator from "./ships/acclamator/flight";
import munificent from "./ships/munificent/flight";
import lucrehulk from "./ships/lucrehulk/flight";
import arclight from "./ships/cruiser/flight";
import type { FlightProfile, FlightDrawing } from "./shared/flight-contract";
export type { FlightProfile, FlightEmission, PilotStation } from "./shared/flight-contract";
/** Only standalone craft. No scenery, stations or workshop mounts. */
const drawings: readonly FlightDrawing[] = [
  xwing,
  torrent,
  ywing,
  tri,
  arc,
  fighter,
  interceptor,
  bomber,
  nimbus,
  arrow,
  delta,
  eta,
  n1,
  lambda,
  remake,
  firespray,
  laat,
  falcon,
  vulture,
  royal,
  hmp,
  cr90,
  mc80,
  mc75,
  ef76,
  venator,
  imperial,
  hand,
  acclamator,
  munificent,
  lucrehulk,
  arclight,
];
// Attach the dossier once, before making either a menu DTO or a live flight
// projection. No mutation of the underlying authoring cards or solver inputs.
const installed = drawings.map((d) => {
  const lore = dossierFor(d.profile.id);
  return lore ? { ...d, profile: { ...d.profile, lore } } : d;
});
const entries = new Map(installed.map((d) => [d.profile.id, d]));
if (entries.size !== drawings.length) throw Error("Duplicate flight profile");
/** Menu DTOs carry no functions and can be cloned without the assembly graph. */
export const flightProfiles: readonly FlightProfile[] = installed.map((d) => d.profile);
/** @param key - Qualified Gallery key. @returns True for an admitted launch. */
export function supportsFlight(key: string) {
  return key.startsWith("star-wars/") && entries.has(key.slice("star-wars/".length));
}
/** @param id - Bare builder id. @returns Trusted loader metadata, never a user path. */
export function flightDrawing(id: string) {
  return entries.get(id);
}
