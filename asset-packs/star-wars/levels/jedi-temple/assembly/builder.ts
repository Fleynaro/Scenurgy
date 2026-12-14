import { buildTempleLift } from "../lift";
import { buildJediArchives, buildTempleSkylightHall, buildTempleProcessionalHall } from "../halls";
import {
  buildStackHall,
  buildAnalysisRoom,
  buildBriefingRoom,
  buildBeaconRoom,
  buildBlueColonnade,
  buildTerminalColonnade,
} from "../annex";
import { buildHighCouncilChamber, buildStarMapRotunda } from "../towers";
import { buildTempleHangar } from "../hangar";
import {
  windowGallery,
  lanternPassage,
  processionalStair,
  gildedArcade,
  type Detail,
} from "../corridors";
import { templeControls, type TempleSettings } from "./controls";
import { TempleFitter, type TempleDoor } from "./fitting";

type Settings = ReturnType<typeof templeControls>;
type Wing = -1 | 1;
/** Two independent side routes turn the Processional crossing into actual
 * circulation. A module with two decks does NOT give a path between them!
 * West links ground to bridge; east links bridge to the Skylight Hall.
 * Each path goes out the back, turns sideways, ascends along +Z and
 * returns across the face of the building to the opposite threshold. */
async function returnStair(
  f: TempleFitter,
  c: Settings,
  hand: Wing,
  start: TempleDoor,
  end: TempleDoor,
) {
  const wing = hand < 0 ? "west" : "east";
  const { lod, cutaway } = f;
  // Every landing is centred at |z|=38. The 8 m-wide quarter turn
  // consumes one half-width beyond the runner axis, hence 38 + 4.
  // Repeated service corridors use smooth stone PBR rather than a new
  // mineral atlas at every bend. This leaves all three close-up geometry
  // tiers, contact and material identities intact under the 64 MiB cap.
  const common = {
    cutaway,
    grain: 0,
    width: 8,
    depth: 42 - c.hallDepth / 2,
    returnLength: c.returnLength,
    piers: 3,
  };
  const corner = hand < 0 ? buildTerminalColonnade : buildBlueColonnade;
  const passage = async (near: boolean, door: TempleDoor) => {
    const name = wing + (near ? "-front" : "-rear");
    // Both elbows point to the same X side even though one faces +Z
    // and the other −Z. A handed turn is not a reflection of its mesh.
    const elbow = f.fit(
      name,
      await corner(lod, { ...common, turn: near ? hand : -hand }),
      "front",
      door,
    );
    const left = hand < 0 ? near : !near;
    const landing = f.fit(
      name + "-lobby",
      await lanternPassage.build(lod, {
        width: 5.2,
        height: 4.5,
        bays: 2,
        pitch: 6,
        left,
        right: !left,
        sideDoor: false,
        blindEnd: false,
        cutaway,
        light: c.lamp,
      }),
      "entry",
      elbow("back"),
    );
    return { stair: landing(left ? "west" : "east"), room: landing("exit") };
  };
  const lower = await passage(false, start);
  const upper = await passage(true, end);
  // Repeated pairs of flights split the 70.8 m run evenly. Lower:
  // 5×5.6 m landings + 20×.37 m treads; upper: 4×6 + 30×.38.
  // The run is measured from both *actual* gallery outlets, not from
  // centres. Editing the stair width does not move a tread in Z.
  let at = lower.stair;
  const half = (upper.stair.socket.at[2] - at.socket.at[2]) / 2;
  const [bays, steps, tread, riser] =
    hand < 0 ? ([5, 5, 0.37, c.westRiser] as const) : ([4, 10, 0.38, c.eastRiser] as const);
  const pitch = (half - (bays - 1) * steps * tread) / bays;
  for (const id of ["lower", "upper"]) {
    const stairs = await processionalStair.build(lod, {
      cutaway,
      bays,
      pitch,
      steps,
      tread,
      riser,
      width: c.stairWidth,
      rug: c.textile,
      light: c.lamp,
    });
    at = f.fit(wing + "-" + id, stairs, "entry", at, stairs.plan)("exit");
  }
  f.join(at, upper.stair);
  return { lower: lower.room, upper: upper.room };
}
/** One upper cross-gallery distributes arrivals from the raised rear
 * terrace. Both side aisles turn away from the occupied hangar rather than
 * crossing through parked LAAT/i or borrowing the flight aperture. */
async function rearWings(f: TempleFitter, c: Settings, source: TempleDoor, galleryMotion: boolean) {
  const { lod, cutaway } = f;
  const narthex = f.fit(
    "narthex",
    await gildedArcade.build(lod, {
      cutaway,
      bays: 2,
      pitch: 5,
      left: false,
      endDoor: false,
      light: c.lamp,
    }),
    "entry",
    source,
  );
  const cross = f.fit(
    "gallery",
    await windowGallery.build(lod, {
      cutaway,
      steps: 0,
      bays: c.galleryBays,
      pitch: 5,
      width: 10,
      left: true,
      right: true,
      light: c.lamp,
    }),
    "entry",
    narthex("exit"),
  );
  const hangar = await buildTempleHangar(lod, {
    cutaway,
    west: c.west,
    east: c.east,
    doorClosed: true,
  });
  f.fit("hangar", hangar, "crew", cross("exit"));
  // Gallery faces −Z, so local west is +X in assembly space. A straight
  // length knob moves the tower and its whole ascent in X without altering headroom.
  async function councilWalk(from: TempleDoor) {
    const walk = f.fit(
      "council-walk",
      await windowGallery.build(lod, {
        cutaway,
        steps: 0,
        bays: 5,
        pitch: c.wingLength / 5,
        width: 8,
        light: c.lamp,
      }),
      "entry",
      from,
    );
    const elbow = await buildBlueColonnade(lod, {
      cutaway,
      grain: 0,
      width: 8,
      depth: 26,
      returnLength: 16,
      turn: 1,
      piers: 3,
    });
    return f.fit("council-turn", elbow, "front", walk("exit"))("back");
  }
  // The Archives has a real second-level landing, not a decorative
  // balcony. Split before the first tread. The low route bends around
  // the shaft while the high route rises directly to the upper doorway.
  const porch = f.fit(
    "library-walk",
    await gildedArcade.build(lod, {
      cutaway,
      bays: 2,
      pitch: 4,
      width: 4.8,
      endDoor: false,
      left: false,
      light: c.lamp,
    }),
    "entry",
    cross("east"),
  );
  const reader = await processionalStair.build(lod, {
    cutaway,
    bays: 4,
    pitch: 4.4,
    steps: 12,
    riser: 0.17,
    tread: 0.3,
    width: 5.2,
    left: true,
    rug: c.textile,
    light: c.lamp,
  });
  const fork = f.fit("library-stair", reader, "entry", porch("exit"), reader.plan);
  const turn = async (
    id: string,
    from: TempleDoor,
    hand: Wing,
    depth: number,
    returnLength: number,
  ) => {
    const elbow = await buildTerminalColonnade(lod, {
      cutaway,
      grain: 0,
      width: 8,
      depth,
      returnLength,
      turn: hand,
      piers: 2,
    });
    return f.fit(id, elbow, "front", from)("back");
  };
  // From the same fork the two centre lines meet at ΔX=−43,
  // ΔZ=−30. The header above the lower corridor has 6.12 m to the
  // next finished floor = 36 risers × 17 cm = 51% of the 12 m nave.
  const first = await turn("library-elbow", fork("west"), 1, 18, 15.8);
  const low = await turn("library-turn", first, -1, 25, 9.4);
  const high = await turn("library-upper", fork("exit"), -1, 18.6, 26);
  const archives = f.fit(
    "archives",
    await buildJediArchives(lod, {
      cutaway,
      rearExit: false,
      height: 12,
      tier: 0.51,
      desks: c.readers,
      divisions: 7,
      spines: 30,
      coolLight: c.crystal,
    }),
    "front-low",
    low,
  );
  f.join(archives("front-high"), high);
  const tower = await councilWalk(cross("west"));
  let landing: TempleDoor;
  let transfer;
  if (c.councilStairs) {
    // Preserve the original authored approach for existing Models drafts.
    const stair = await processionalStair.build(lod, {
      cutaway,
      bays: c.towerFlights + 1,
      steps: c.towerSteps,
      riser: c.towerRise,
      tread: 0.32,
      width: c.stairWidth,
      rug: c.textile,
      light: c.lamp,
    });
    landing = f.fit("ascent", stair, "entry", tower, stair.plan)("exit");
  } else {
    // The reference stair occupied 8 * 3.8 + 105 * .32 = 64 m.
    // Its replacement is an 8 * 6.5 m level gallery and a 12 m bank.
    // Opposed landings keep the default Council datum and bearing exact.
    const walk = await windowGallery.build(lod, {
      cutaway,
      bays: c.approachBays,
      pitch: 6.5,
      steps: 0,
      width: 6.8,
      height: 5.4,
      window: 0.45,
      carpet: 0.42,
      rug: c.textile,
      light: c.lamp,
      stars: 4,
    });
    const low = f.fit("council-approach", walk, "entry", tower)("exit");
    const lift = await buildTempleLift(
      lod,
      {
        cutaway,
        rise: c.liftRise,
        landing: c.parkUp ? 2 : 1,
        fabric: c.textile,
        softLight: c.lamp,
        ...(galleryMotion && { openParked: false }),
      },
      galleryMotion,
    );
    const id = "council-lift";
    landing = f.fit(id, lift, "lower", low)("upper");
    // Service targets remain module-local just like stair plans. Do not
    // turn the two landing sockets into a walkable adjacency.
    transfer = { id, ...lift.transfer };
  }
  f.fit(
    "council",
    await buildHighCouncilChamber(lod, { cutaway, starfield: false, seats: c.delegates }),
    "tower.passage",
    landing,
  );
  return { parked: hangar.plan.berths.filter((b) => b.occupied).length, transfer };
}
/** A connected, editable indoor complex based on the supplied plan, not
 * a canonical blueprint. Right-handed metres, +Y up, +Z towards the public
 * entrance, +X right. The lower procession is the origin. All rooms and
 * passages remain independent providers; no World or engine edits occur. */
export async function buildTempleAssembly(
  lod: Detail = 1,
  edits: Partial<TempleSettings> = {},
  galleryMotion = false,
) {
  const c = templeControls(lod, edits),
    { cutaway } = c;
  const f = new TempleFitter(lod, cutaway);
  const nave = { cutaway, depth: c.hallDepth };
  const base = await buildTempleProcessionalHall(lod, {
    ...nave,
    upper: c.bridge,
    fabrics: c.banners,
  });
  const high = await buildTempleSkylightHall(lod, {
    ...nave,
    width: c.hallWidth,
    rise: c.terrace,
    lights: c.lights,
  });
  const rotation = [0, 1, 0, 0] as const;
  const lower = f.install("procession", base, { rotation, position: [0, 0, 0] });
  const upper = f.install("skylight", high, { rotation, position: [0, c.upper, 0] });
  const west = await returnStair(f, c, -1, lower("back-low"), lower("front-high"));
  const east = await returnStair(f, c, 1, lower("back-high"), upper("front-low"));
  f.fit("beacon", await buildBeaconRoom(lod, { cutaway }), "front", west.lower);
  f.fit(
    "rotunda",
    await buildStarMapRotunda(lod, { cutaway, starfield: false, projection: c.stars }),
    "tower.passage",
    west.upper,
  );
  f.fit("briefing", await buildBriefingRoom(lod, { cutaway }), "front", east.lower);
  f.fit("laboratory", await buildAnalysisRoom(lod, { cutaway }), "front", east.upper);
  // Keep a dedicated public entrance off the lower aisle. The stacks are
  // a destination, never a compulsory through-route to another room.
  const aisle = f.fit(
    "aisle",
    await buildTerminalColonnade(lod, {
      cutaway,
      grain: 0,
      width: 8,
      depth: 28,
      sidePort: 1,
      piers: 3,
    }),
    "front",
    lower("front-low"),
  );
  f.fit("stack", await buildStackHall(lod, { cutaway, banks: c.stacks }), "front", aisle("back"));
  const entrance = f.fit(
    "vestibule",
    await buildTerminalColonnade(lod, {
      cutaway,
      grain: 0,
      width: 7,
      depth: 18,
      returnLength: 15,
      turn: -1,
      piers: 3,
    }),
    "front",
    aisle("spur1"),
  )("back");
  const { parked, transfer } = await rearWings(f, c, upper("back-high"), galleryMotion);
  const result = f.finish(entrance);
  return {
    ...result,
    settings: c,
    transfer,
    facts: {
      LOD: lod,
      Modules: result.modules.length,
      "Fitted thresholds": result.joins.length,
      "Council rise (m)": c.upper + c.terrace + c.councilRise,
      "Public entrances": 1,
      "Council route": transfer
        ? galleryMotion
          ? "Closed-door lift travel (preview)"
          : "Parked lift (no vertical travel)"
        : "Staircase",
      "Parked LAAT/i": parked,
      "Triangles (intact)": result.triangles,
      "Drawing bytes": result.bytes,
      "Contact triangles": result.contact.length / 9,
      Inspection: cutaway ? "Survey" : "Intact",
    },
  };
}
