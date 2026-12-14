import { mountMechanismControl } from "@scenurgy/asset-sdk/mechanisms";
import type { Vec3 } from "@scenurgy/contracts";
import { venatorDatums as anchor } from "../../../spacecraft/ships/venator/mounts";
import { upright } from "../../invisible-hand/main-hangar-scene/placement";
import { buildVenatorAftHangar, buildVenatorMainHangar } from "../hangars";
import { buildVenatorLift } from "../lift";
import { buildVenatorBridge } from "../bridge";
import { survey } from "../bridge/stock";
import { buildVenatorJunction, type Detail } from "../passages";
import { schema } from "../passages/controls";
import { card } from "../passages/gallery";
import {
  buildVenatorRelayHall,
  buildVenatorEscapeGallery,
  buildVenatorCompanionway,
  buildVenatorBriefingRoom,
} from "../rooms";
import { RouteFitter, opening } from "./fit";
export { verifyVenatorJoints, venatorLayoutBudget } from "./fit";

/** Designer edits are relative to the *same* ship datums as the exterior.
 * Move the subsidiary rooms and fit longer/shorter transverse links rather
 * than stretching furniture, shifting flight bays, or nudging the tower. */
export const layout = schema(
  {
    forward: [-19, 1, 0.5, -6, "Forward crossway Z (m)", "Fit"],
    midship: [-78, -46, 0.5, -56, "Aft crossway Z (m)", "Fit"],
    offset: [8, 17, 0.1, 11, "Side room threshold X (m)", "Fit"],
    throat: [6.5, 10, 0.1, 7, "Junction span (m)", "Fit"],
    afterRun: [11, 24, 0.1, 11, "Stern return (m)", "Fit"],
    width: [5, 6.4, 0.1, 6, "Crew run beam (m)", "Passages"],
    pitch: [3.5, 7, 0.1, 4.8, "Plating pitch (m)", "Passages"],
    chamfer: [0.2, 0.65, 0.01, 0.49, "Bulkhead radius (m)", "Passages"],
    berths: [1, 4, 1, 3, "Escape hatch pairs", "Compartments"],
    seats: [0, 6, 1, 3, "Briefing seats per side", "Compartments"],
    tiers: [2, 9, 1, 6, "Data trunk bands", "Compartments"],
    rise: [1.3, 2.2, 0.05, 1.9, "Crew stair rise (m)", "Compartments"],
    opening: [0, 1, 0.01, 0.76, "Dorsal aperture", "Flight deck"],
    enamel: [0, 0xffffff, 1, 0x9ba5ae, "Crew wall finish", "PBR"],
    floor: [0, 0xffffff, 1, 0x576574, "Crew floor finish", "PBR"],
    wear: [0, 1, 0.01, 0.37, "Crew skin grain", "PBR"],
    gain: [0, 2, 0.05, 0.95, "Crew light gain", "Fixtures"],
    lamp: [0, 0xffffff, 1, 0xe1f6ff, "Crew diffuser", "Fixtures"],
  },
  {
    commonPalette: [false, "Extend crew finishes to flight and command decks", "PBR"],
    upperCar: [false, "Park car at bridge", "Turbolift"],
    glazing: [true, "Observation windows", "Passages"],
    cutaway: [false, "Inspection cutaway", "View"],
  },
);
export type VenatorLayoutControls = typeof layout.defaults;
const quarter = Math.PI / 2;

/** @returns One exterior-aligned interior in the 1000 m reference drawing.
 * A bridge visit requires the fitted turbolift. A closed landing is a real
 * static obstruction; the transfer record deliberately promises no motion. */
export async function buildVenatorLayout(
  lod: Detail = 0,
  edits: Partial<VenatorLayoutControls> = {},
) {
  const c = layout.read(lod, edits);
  if (c.offset - c.throat / 2 < 3 || c.afterRun - c.throat / 2 < 6)
    throw RangeError("Leave at least 3 m per approach outside junction faces");
  const { enamel, floor, wear, gain, lamp, pitch, chamfer } = c;
  const trim = { enamel, floor, wear, gain, lamp, pitch, chamfer };
  const fit = new RouteFitter(lod, { ...trim, width: c.width });
  // Keep the independently authored flight and tower palettes until explicitly
  // linked. A palette edit affects finishes and emitters, never surface identity.
  const tower = c.commonPalette
    ? { shellTint: enamel, deckTint: floor, wear, glow: gain, lampTint: lamp }
    : {};
  const apron = c.commonPalette ? { paint: enamel, soffit: floor, wear, gain, lamp } : {};
  const main = await buildVenatorMainHangar(lod, { ...apron, shutters: true, opening: c.opening });
  const aft = await buildVenatorAftHangar(lod, apron);
  const bridge = await buildVenatorBridge(lod, tower);
  const rise = anchor.bridge[1] - anchor.shaft[1];
  const lift = await buildVenatorLift(lod, {
    ...tower,
    rise,
    parkedAt: c.upperCar ? "upper" : "lower",
  });
  const bow = fit.install("main", main, upright(anchor.main))(main.crew);
  const tail = fit.install("aft", aft, upright(anchor.aft, quarter))(aft.crew);
  const top = fit.install("bridge", bridge, upright(anchor.bridge))(bridge.entry.socket);
  const car = fit.install("shaft", lift, upright(anchor.shaft));
  const lower = car(lift.lower.socket),
    upper = car(lift.upper.socket);
  // A crossover may have two to four openings. Only requested sides are
  // actually cut; unused cells retain a pressure wall behind a closed hatch.
  const y = anchor.main[1],
    zReturn = anchor.shaft[2] - c.afterRun;
  const junction = async (
    id: string,
    x: number,
    z: number,
    port: boolean,
    starboard: boolean,
    aft: boolean,
  ) => {
    const bay = await buildVenatorJunction(lod, {
      ...trim,
      width: c.throat,
      length: c.throat,
      port,
      starboard,
      aft,
    });
    const place = fit.install(id, bay, upright([x, y, z]));
    return (id: Parameters<typeof opening>[1]) => place(opening(bay, id));
  };
  const forward = await junction("forward", 0, c.forward, true, true, true);
  const mid = await junction("midship", 0, c.midship, true, true, true);
  const auxiliary = await junction("auxiliary", 0, tail.socket.at[2], false, true, true);
  const dogleg = await junction("dogleg", 0, zReturn, false, true, false);
  const turn = await junction("return", lower.socket.at[0], zReturn, true, false, false);
  // For each transverse branch the room's rear entrance faces the central
  // spine, not the bow. Build the whole compartment prior to fitting its link.
  const install = async (
    id: string,
    side: -1 | 1,
    host: typeof mid,
    room: Awaited<ReturnType<typeof buildVenatorBriefingRoom>>,
  ) => {
    const inner = host(side === 1 ? "starboard" : "port"),
      port = opening(room, "aft");
    const position: Vec3 = [side * (c.offset - port.at[2]), y, inner.socket.at[2]];
    const frame = fit.install(id, room, upright(position, side * quarter))(port);
    await fit.link(id + "-access", inner, frame);
  };
  await install(
    "briefing",
    -1,
    forward,
    await buildVenatorBriefingRoom(lod, { ...trim, seats: c.seats, displayGlass: c.glazing }),
  );
  await install("relay", 1, forward, await buildVenatorRelayHall(lod, { ...trim, tiers: c.tiers }));
  await install(
    "escape",
    -1,
    mid,
    await buildVenatorEscapeGallery(lod, { ...trim, berths: c.berths }),
  );
  await install("stairs", 1, mid, await buildVenatorCompanionway(lod, { ...trim, rise: c.rise }));
  await fit.link("fore-link", bow, forward("fore"));
  await fit.link("trunk", forward("aft"), mid("fore"));
  await fit.link("aft-link", mid("aft"), auxiliary("fore"));
  await fit.link("boarding", auxiliary("starboard"), tail);
  await fit.link("access", auxiliary("aft"), dogleg("fore"), { vaults: false });
  await fit.link("cross", dogleg("starboard"), turn("port"));
  await fit.link("lobby", turn("fore"), lower);
  await fit.link("promenade", upper, top, {
    vaults: false,
    portGlass: c.glazing,
    starboardGlass: c.glazing,
  });
  const result = fit.finish();
  // Peel only explicitly authored roof groups. A viewport cannot erase a
  // physical obstruction or change the cost of the intact representation.
  const meshes = c.cutaway
    ? survey(
        result.complete,
        /^[^.]+\.(?:roof|bridge\.roof|baypanel\.\d+\.(?:overhead|tray|bar)|junction\.light|overhead)(?:\.|$)/u,
      )
    : result.complete;
  const shaft = result.occurrences.find(({ id }) => id === "shaft");
  if (!shaft) throw Error("Missing installed shaft");
  return {
    ...result,
    movingContacts: lift.movingContacts.map(({ part, start, end }) => ({
      part: "shaft." + part,
      start: shaft.firstContact + start,
      end: shaft.firstContact + end,
    })),
    meshes,
    // Reuse the exact same mount as the shaft mesh and its lower/upper
    // landing sockets. The joined deck never authors a second lift recipe.
    mechanisms: {
      schemaVersion: 1 as const,
      controls: lift.mechanisms.controls.map((control) =>
        mountMechanismControl(control, {
          path: ["shaft"],
          pose: upright(anchor.shaft),
          part: (local) => "shaft." + local,
        }),
      ),
    },
    transfer: lift.transfer,
    landings: { lower: lower.socket.at, upper: upper.socket.at },
    facts: {
      LOD: lod,
      Modules: result.occurrences.length,
      "Paired seams": result.joins.length,
      "Bridge rise (m)": rise,
      "Initial cabin": lift.transfer.parkedAt,
      "Intact triangles": result.triangles,
      "Intact bytes": result.bytes,
      "Contact faces": result.contact.length / 9,
      Projection: c.cutaway ? "Survey" : "Full",
    },
  };
}
export const venatorLayoutCard = card(
  "layout",
  "Connected Decks",
  "Two flight bays, four side compartments, a routed spine and a working lift up to the command bridge.",
  new URL("./overview.jpg", import.meta.url).href,
  layout,
  buildVenatorLayout,
  [
    [
      "Republic flight deck",
      "Exterior-aligned pressure routes. Lift parked downstairs.",
      { cutaway: true },
    ],
    [
      "Upper watch",
      "Intact, closed shutters and a cabin waiting by the bridge.",
      { opening: 0, upperCar: true },
    ],
    [
      "Long stern return",
      "Altered transverse routes, an open dorsal hangar and paired escape galleries.",
      {
        opening: 1,
        commonPalette: true,
        forward: -17,
        offset: 15,
        midship: -72,
        afterRun: 21,
        throat: 9,
        width: 5.4,
        berths: 4,
        cutaway: true,
      },
    ],
  ],
);
export { auditVenatorLayout } from "./audit";
