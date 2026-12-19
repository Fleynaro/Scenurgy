import { walkRoomShape } from "./walk-residents";
import { grovePathLayout, grovePaving } from "./grove-path";
import { loopKeys, loopRings, readLoop } from "./grove-loop";
import { loopSlab } from "./loop-slab";
import { gateLayout, gatePaving } from "./village-gates";
import { quayAccessPaving } from "./quay-access-paving";
import { lowerRiverPaving, lowerWalkLayout } from "./lower-river-paving";
import { clearQuarterEntry, quarterEntryColour } from "./quarter-entrances";
import { parkLayout, parkPaving, spineLayout } from "./park-walk-paving";
import { parkRoomMouth, parkRoomPaving } from "./park-room-paving";
import { boulevardFootLayout, boulevardFootPaving } from "./boulevard-foot/paving";
import { promenadePaving } from "./promenade-paving";
import { footingCourses, footingLayout } from "./parcel-ground";
import { fuelTable } from "./fuel-table";
import { garageApron } from "./garage-apron";
import { serviceDrive } from "./court-drive";
import { estateParkingLayout, estateParkingPaving, longCourtLayout, longParkingPaving } from "./estate-parking-paving";
import { rearCourtLayout, rearCourtPaving } from "./rear-court-paving";
import { parkingLayout, residentialParkingPaving } from "./yard-parking-paving";
import { panelRest, restLayout } from "./pair-rest";
import { estateApron, estateApronLayout } from "./estate-apron";
import { estateGradeLayout, estateGradePaving } from "./estate-grade";
import { panelTiles } from "./panel";
import { recessLayout, ribbonRecess } from "./ribbon-recess";
import { lawnMap } from "./sward";
import { makeBeveledBox } from "@scenurgy/base-pack";
import { parseLocalId } from "@scenurgy/contracts";
import { gardenTiles, halfDrive, halfPath } from "./yard";
import { garden, plans, type Plot } from "./garden";
import { aggregate } from "../terrain/aggregate";
import { snowCover } from "../terrain/season";
import type { GalleryMesh, GallerySurfaceMap } from "@scenurgy/asset-sdk";
import type { Provider, ResolveRequest } from "../contracts";
import { assetResult, rejection } from "../resolver/assets";

/** The landing sits one shallow step higher than the surrounding pavers.
 * Keep both at a common grade along a street, even across different LODs. */
// 8 cm finished roadway above soil + 15 cm native Roads sidewalk.
export const pavementRise = 0.23;

const summerLawn = [0.21, 0.34, 0.112] as const;
// Temperate urban turf shares a muted family with promenades and the
// adjoining terrain, not the vivid green of a freshly rolled sports field.
const courtLawn = [0.396, 0.482, 0.295] as const;

/** After snowfall, only the soil courses of modern Russian walks, courts and squares
 * retain winter pigment. The swept walk and active surface use their own
 * stock. No procedural masks, atlas bake, plane or provider dimension. */
function courtTurf(amount: number, edge: boolean): readonly [number, number, number] {
  if (amount <= 0) return [...courtLawn];
  // The narrow roadside border is relatively scoured. Keep some turf
  // character even when the undisturbed course holds deep snow.
  const cover = 0.89 * snowCover(amount, edge ? 0.56 : 0.51);
  return [
    courtLawn[0] + cover * (0.82 - courtLawn[0]),
    courtLawn[1] + cover * (0.86 - courtLawn[1]),
    courtLawn[2] + cover * (0.87 - courtLawn[2]),
  ];
}

/** @param r - Public footprint and finish context.
 * @returns Native graded kerb and paving courses. They are disjoint strips
 * of the same bearing plane, never a floating decal on the carriageway. */
function forecourt(r: ResolveRequest) {
  if (r.params?.layout === grovePathLayout) return grovePaving(r);
  if (r.params?.layout === gateLayout) return gatePaving(r);
  if (r.params?.layout === parkLayout || r.params?.layout === spineLayout) return parkPaving(r);
  if (r.params?.layout === parkRoomMouth) return parkRoomPaving(r);
  if (r.params?.layout === boulevardFootLayout) return boulevardFootPaving(r);
  if (r.params?.layout === "quay-access") return quayAccessPaving(r);
  if (r.params?.layout === lowerWalkLayout) return lowerRiverPaving(r);
  if (r.params?.layout === "promenade") return promenadePaving(r);
  if (r.params?.layout === restLayout) return panelRest(r);
  if (r.params?.layout === estateApronLayout) return estateApron(r);
  if (r.params?.layout === estateGradeLayout) return estateGradePaving(r);
  if (r.params?.layout === "fuel-crossing") return fuelTable(r);
  if (r.params?.layout === "garage-court" || r.params?.layout === "garage-row-apron") return garageApron(r);
  if (r.params?.layout === parkingLayout) return residentialParkingPaving(r);
  if (r.params?.layout === rearCourtLayout) return rearCourtPaving(r);
  if (r.params?.layout === estateParkingLayout) return estateParkingPaving(r);
  if (r.params?.layout === longCourtLayout) return longParkingPaving(r);
  if (r.params?.layout === "service-drive")
    return serviceDrive(r, courtTurf(r.context?.snow ?? 0, false));
  if (r.params?.layout === recessLayout) return ribbonRecess(r);
  const {
    width,
    depth,
    rise,
    layout,
    apron,
    skew,
    side,
    garden: setback,
    drive,
    isolatedWalk,
    gardenEnd,
    landing,
  } = r.params ?? {};
  // Medieval access uses full ashlar courses only. A contemporary
  // driveway, garden or play layout is not a compatible paving profile.
  if (r.strictEra === "medieval" && layout !== undefined)
    return rejection(r, "conflict", "Medieval public paving requires bare stone courses.");
  const footing = layout === footingLayout && r.params ? footingCourses(r.params) : undefined;
  const style = plans.find((n) => n === layout);
  const home = layout === "garden-home";
  const court = layout === "slab-court";
  const axes = r.params?.axes;
  const verge = layout === "verge";
  const pull = typeof apron === "number" ? apron : 0;
  const squareAccess = r.params?.squareAccess === true;
  if (r.params?.squareAccess !== undefined && (!squareAccess || style !== "square" ||
      r.context?.region !== "russia" || (r.context.era !== undefined && r.context.era !== "modern")))
    return rejection(r, "conflict", "A signed public square arrival requires the modern Russian square profile");
  if (
    (!footing && Object.keys(r.params ?? {}).some(
      (k) =>
        !(style === "walk" && (k === "walkRoom" || loopKeys.some(key => k === key))) &&
        !(court && (k === "garden" || k === "axes" || k === "centreSpur" || k === "shopAxis" || k === "span" || k === "rear" ||
          k === "walkLeft" || k === "walkRight" || k === "frontWalk" || k === "restSide")) &&
        !(home && (k === "garden" || k === "drive" || k === "landing" || k === "isolatedWalk" || k === "gardenEnd")) &&
        !(squareAccess && k === "squareAccess") &&
        !["width", "depth", "rise", "layout", "apron", "skew", "side"].includes(k),
    )) ||
    (landing !== undefined && landing !== 2.65) ||
    (isolatedWalk !== undefined && isolatedWalk !== true) ||
    (gardenEnd !== undefined && (isolatedWalk || (gardenEnd !== 1 && gardenEnd !== -1))) ||
    typeof width !== "number" ||
    typeof depth !== "number" ||
    typeof rise !== "number" ||
    !Number.isFinite(width + depth + rise) ||
    width < 1 ||
    width > 60 ||
    depth < 1 ||
    depth > 45 ||
    rise < 0.05 ||
    rise > 0.25 ||
    ((side !== undefined || skew !== undefined) &&
      (layout !== undefined ||
        (side !== 1 && side !== -1) ||
        typeof skew !== "number" ||
        !Number.isFinite(skew) ||
        Math.abs(skew) > Math.min(depth, width - 0.8))) ||
    (verge && apron !== undefined) ||
    (!footing && !verge &&
      (layout !== undefined || apron !== undefined) &&
      ((!style && !home && !court) ||
        (home &&
          (typeof setback !== "number" ||
            typeof drive !== "number" ||
            !Number.isFinite(setback + drive) ||
            setback < 4 ||
            setback > depth - pull - 5 ||
            pull < 2.55 ||
            (drive !== 0 &&
              (Math.abs(drive) < halfPath + halfDrive + 0.05 ||
                Math.abs(drive) + halfDrive > width / 2 - 0.05)))) ||
        !Number.isFinite(pull) ||
        pull < 2 ||
        pull > 7 ||
        width < 12 ||
        depth - pull < 12 ||
        ((style === "play" || style === "square" || style === "walk") &&
          (depth - pull < 19 || width < 21))))
  )
    return rejection(
      r,
      "unsupported",
      "Public paving needs a finite 1–60 m by 1–45 m footprint and 5–25 cm rise",
    );
  const bent = style === "walk" && r.params && loopKeys.some(key => key in (r.params ?? {}));
  const loop = bent && r.params ? readLoop(r.params, width, depth - pull, r.context) : undefined;
  if (bent && !loop) return rejection(r, "conflict", "Walk curvature exceeds its measured garden");
  const room=walkRoomShape(width,depth-pull,r.params?.walkRoom);
  if(r.params?.walkRoom!==undefined && (!room || loop || style!=="walk" || r.context?.region!=="russia" ||
    (r.context.era??"modern")!=="modern" || r.context.parkPaths===0))
    return rejection(r,"conflict","Resident activity room requires a compatible, straight residential walk");
  const rings = loop ? loopRings(loop, width, depth - pull) : undefined;
  const historic = r.context?.era === "medieval";
  const widthOfKerb = historic ? 0.22 : 0.28;
  const meshes: GalleryMesh[] = [];
  let soil: GallerySurfaceMap | undefined;
  const courses = r.lod === 2 ? 1 : Math.min(8, Math.max(1, Math.round(width / 3.5)));
  function strip(
    name: string,
    size: readonly [number, number, number],
    x: number,
    z: number,
    colour: readonly [number, number, number],
    kerb: boolean,
    turf = false,
    longitudinal?: Plot,
  ) {
    const id = parseLocalId(name, "/paving");
    const block = rings && longitudinal ? loopSlab(id, longitudinal, rings, pull, size[1])
      : makeBeveledBox({
      id,
      slot: id,
      size,
      materialScale: 1,
      // Internal courses meet on a shared plane. At neighbourhood LOD,
      // cutting a bevel along each hidden edge wastes most of a pad's faces.
      // The separate square course rectangles share a physical top edge.
      // A through shelter has a signed transverse arrival and cannot turn
      // that joint into a V notch when the camera crosses the Near tier.
      radius: loop || footing || court || landing || side || (squareAccess && !turf && !kerb) ||
        r.lod === 2 || (r.lod === 1 && !kerb) ? 0 : 0.012,
      steps: 1,
      pose: { position: [x, size[1] * 0.5, z], rotation: [0, 0, 0, 1] },
    });
    if (typeof side === "number" && typeof skew === "number") {
      // The two vertices of the outer end sit on the measured street
      // line. The four cap normals follow the shear, not the source box.
      const slope = skew / size[2],
        len = Math.hypot(1, slope);
      for (let i = 0; i < block.positions.length; i += 3) {
        if (Number(block.positions[i]) * side <= 0) continue;
        if (Number(block.positions[i + 2]) * skew < 0)
          block.positions[i] = Number(block.positions[i]) - side * Math.abs(skew);
        if (Number(block.normals[i]) * side > 0.99) {
          block.normals[i] = side / len;
          block.normals[i + 2] = -slope / len;
        }
      }
    }
    let grass: GallerySurfaceMap | undefined;
    if (turf && r.lod < 2) {
      const uv: number[] = [];
      for (let i = 0; i < block.positions.length; i += 3)
        uv.push(Number(block.positions[i]) / 3.2, Number(block.positions[i + 2]) / 3.2);
      // One local copy per bed assembly. Never retain a transferred texture.
      if (!soil) soil = home || verge || court ? lawnMap(uv) : aggregate("soil", uv);
      grass = { ...soil, uv: new Float32Array(uv) };
    }
    meshes.push({
      part: id,
      material: turf ? "garden-soil" : kerb ? "paving-edge" : "paving",
      ...(turf
        ? grass
          ? { surfaceMap: grass }
          : {}
        : {
            stock: kerb ? ("stone" as const) : historic ? ("ashlar" as const) : ("paving" as const),
          }),
      color: colour,
      metallic: 0.01,
      roughness: kerb ? 0.75 : 0.88,
      positions: block.positions,
      normals: block.normals,
      indices: block.indices,
      surfaces: block.surfaces.map((s) => ({ ...s, part: id })),
    });
  }
  if (footing && r.params) {
    for (const tile of footing) {
      const walk = tile.id.endsWith("-walk");
      strip(tile.id, [tile.width, rise, tile.depth], tile.x, tile.z,
        walk ? [0.52, 0.525, 0.49] : [0.41, 0.42, 0.395], false);
    }
    return assetResult(r, "base.public-paving", r.params, meshes, 0, { x: 0, y: 0, z: 0 });
  }
  if (typeof side === "number" && typeof skew === "number") {
    strip("return", [width, rise, depth], 0, 0, [0.59, 0.605, 0.606], false);
    return assetResult(r, "base.public-paving", { width, depth, rise, skew, side }, meshes, 0, {
      x: 0,
      y: 0,
      z: 0,
    });
  }
  // A surveyed island is already bounded by the drive and sidewalk;
  // it needs a grass face, not an extra front kerb and a row of pavers.
  if (verge) {
    const snow = Number(r.context?.snow ?? 0);
    strip(
      "lawn",
      [width, rise, depth],
      0,
      0,
      [0.28 + 0.55 * snow, 0.43 + 0.45 * snow, 0.18 + 0.73 * snow],
      false,
      true,
    );
    return assetResult(
      r,
      "base.public-paving",
      { width, depth, rise, layout: "verge" },
      meshes,
      0,
      { x: 0, y: 0, z: 0 },
    );
  }
  if (court) {
    const { span, rear, walkLeft, walkRight, frontWalk, restSide, centreSpur, shopAxis } = r.params ?? {};
    if (shopAxis !== undefined && (typeof shopAxis !== "number" ||
        r.context?.region !== "russia" || (r.context.era !== undefined && r.context.era !== "modern") ||
        centreSpur || frontWalk !== undefined))
      return rejection(r, "conflict", "A grocery door requires an independent ungraded sidewalk spur");
    if (centreSpur !== undefined && (centreSpur !== true || r.context?.region !== "russia" ||
        (r.context.era !== undefined && r.context.era !== "modern") || width < 28 ||
        typeof axes !== "number" || axes < 8.6 || walkLeft !== undefined || walkRight !== undefined))
      return rejection(r, "conflict", "A third stair requires a full, level residential frontage");
    if (restSide !== undefined && (frontWalk === undefined || (restSide !== 1 && restSide !== -1)))
      return rejection(r, "conflict", "A rest bay requires an outer side of a signed footway");
    if (frontWalk !== undefined && (typeof frontWalk !== "number" ||
        typeof walkLeft !== "number" || typeof walkRight !== "number" ||
        r.context?.region !== "russia" || (r.context.era !== undefined && r.context.era !== "modern")))
      return rejection(r, "conflict", "A planted verge requires a surveyed Russian apartment walk");
    if ((walkLeft !== undefined || walkRight !== undefined) &&
        (typeof walkLeft !== "number" || typeof walkRight !== "number" || span === undefined))
      return rejection(r, "conflict", "A graded street must supply both ends and a fitted seat");
    if ((span !== undefined || rear !== undefined) &&
        (typeof span !== "number" || typeof rear !== "number"))
      return rejection(r, "conflict", "Panel support needs both width and rear offset");
    const trim: Parameters<typeof panelTiles>[5] = typeof span === "number" && typeof rear === "number"
      ? { span, rear, ...(typeof restSide === "number" && { restSide }), ...(typeof frontWalk === "number" && { frontWalk }), ...(typeof walkLeft === "number" && typeof walkRight === "number" &&
          { walkLeft, walkRight }) } : undefined;
    const tiles = typeof axes === "number" && typeof setback === "number"
      ? panelTiles(width, depth, pull, setback, axes, trim, centreSpur === true, shopAxis) : undefined;
    if (!tiles || typeof axes !== "number" || typeof setback !== "number")
      return rejection(r, "conflict", "Entrance aprons do not fit this residential court");
    const snow = r.context?.snow ?? 0;
    const cost = r.context?.cost ?? 0.43;
    const wear = Math.min(1, 0.78 * (1 - cost) + (r.seed % 13) / 70);
    const grit = 0.31 + 0.12 * wear + 0.19 * snow;
    const local = r.context?.region === "russia" &&
      (r.context.era === undefined || r.context.era === "modern");
    for (const tile of tiles) {
      const colour: readonly [number, number, number] =
        tile.entrySpur && r.context && clearQuarterEntry(r.context)
          ? quarterEntryColour(r.context, r.seed, r.id)
          : tile.use === "grass"
          ? local ? courtTurf(snow, false)
          : [0.28 + 0.09 * wear + 0.48 * snow, 0.44 - 0.04 * wear + 0.45 * snow, 0.22 + 0.68 * snow]
          : tile.use === "rest" ? [0.49, 0.465, 0.425]
          : tile.use === "kerb" ? [0.48, 0.49, 0.49]
          : tile.use === "asphalt" ? [grit, grit + 0.004, grit + 0.01]
          : tile.use === "walk" ? [0.56, 0.56, 0.53] : [0.51, 0.51, 0.5];
      strip(tile.id, [tile.width, rise, tile.depth], tile.x, tile.z, colour,
        tile.use === "kerb", tile.use === "grass");
    }
    return assetResult(r, "base.public-paving",
      { width, depth, rise, layout: "slab-court", garden: setback, apron: pull, axes,
        ...(centreSpur && { centreSpur }), ...(shopAxis !== undefined && { shopAxis }), ...trim },
      meshes, 0, { x: 0, y: 0, z: 0 });
  }
  if (home && typeof setback === "number" && typeof drive === "number") {
    const snow = Number(r.context?.snow ?? 0);
    const warm = Number(r.context?.warmth ?? 0.5) > 0.6;
    const tiles = gardenTiles(width, depth, pull, setback, drive, landing, isolatedWalk === true,
      gardenEnd === 1 || gardenEnd === -1 ? gardenEnd : undefined);
    for (const [i, p] of tiles.entries()) {
      const grass = p.finish === "lawn" || p.finish === "swale";
      const color: readonly [number, number, number] = grass
        ? p.finish === "lawn"
          ? [0.31 + 0.55 * snow, 0.45 + 0.45 * snow, (warm ? 0.16 : 0.21) + 0.73 * snow]
          : [0.38 + 0.48 * snow, 0.5 + 0.4 * snow, 0.17 + 0.75 * snow]
        : p.finish === "kerb"
          ? [0.36, 0.39, 0.4]
          : p.finish === "drive"
            ? [0.455, 0.454, 0.436]
            : p.finish === "path"
              ? [0.65, 0.59, 0.5]
              : [0.59, 0.605, 0.606];
      strip(
        p.finish + String(i),
        [p.width, rise, p.depth],
        p.x,
        p.z,
        color,
        p.finish === "kerb",
        grass,
      );
    }
    return assetResult(
      r,
      "base.public-paving",
      {
        width,
        depth,
        rise,
        layout: "garden-home",
        apron: pull,
        garden: setback,
        drive,
        ...(landing === 2.65 && { landing }),
        ...(isolatedWalk === true && { isolatedWalk }),
        ...(gardenEnd && { gardenEnd }),
      },
      meshes,
      0,
      { x: 0, y: 0, z: 0 },
    );
  }
  if (style) {
    const c = r.context;
    const localLawn = style !== "service" && style !== "private" && c?.region === "russia" &&
      (c.era === undefined || c.era === "modern");
    const plots = garden(style, width, depth - pull);
    for (const [i, p] of plots.entries()) {
      if (room && p.use==="lawn" && p.x===0) {
        const far=p.z+p.depth/2,green=far-room.end;
        strip("walk-room-floor",[room.width,rise,room.reach],0,room.start+room.reach/2-pull/2,
          r.params?.walkRoom==="sand"?[.54,.48,.38]:[.45,.44,.416],false);
        strip("lawn"+String(i),[room.width,rise,green],0,room.end+green/2-pull/2,
          courtTurf(c?.snow??0,false),false,true);
        continue;
      }
      const planted = p.use === "lawn" || (p.use === "edge" && style !== "service");
      const colour = planted
        ? localLawn
          ? courtTurf(c.snow ?? 0, p.use === "edge")
          : ([...summerLawn] as const)
        : p.use === "focus" && style === "play"
          ? ([0.51, 0.33, 0.21] as const)
          : p.use === "rest"
            ? ([0.42, 0.43, 0.4] as const)
            : ([0.59, 0.57, 0.52] as const);
      strip(
        p.use + String(i),
        [p.width, rise, p.depth],
        p.x,
        p.z - pull / 2,
        colour,
        false,
        planted,
        p.use === "lawn" || (p.use === "path" && p.x !== 0) ? p : undefined,
      );
    }
  }
  if (!style && r.lod < 2) {
    // The final 3.5 mm of each 12 mm bevel is steeper than the walk
    // solver permits. Place real joint bedding below the dressed faces
    // so a foot at the exact seam cannot fall through to the ground.
    // Only continuous aprons get it: never bridge grass beds, a cut
    // corner or a driveway. Far courses already mate without bevels.
    const x = width / 2 - 0.012,
      z = depth / 2 - 0.012,
      y = rise - 0.009;
    const id = parseLocalId("bedding", "/paving");
    meshes.push({
      part: id,
      material: "paving",
      stock: "paving",
      color: [0.39, 0.4, 0.41],
      roughness: 0.91,
      metallic: 0,
      positions: new Float32Array([-x, y, -z, -x, y, z, x, y, z, x, y, -z]),
      normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
      indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
      surfaces: [{ part: id, slot: id, firstIndex: 0, indexCount: 6 }],
    });
  }
  const pitch = width / courses;
  const approach = style ? pull : depth;
  for (let i = 0; i < courses; i++) {
    strip(
      "flag" + String(i),
      [pitch, rise, approach - widthOfKerb],
      (i + 0.5) * pitch - width * 0.5,
      (depth - approach - widthOfKerb) * 0.5,
      historic
        ? r.context.tradition === "timber-merchant"
          ? [0.58, 0.5, 0.4]
          : [0.65, 0.57, 0.44]
        : [0.59, 0.605, 0.606],
      false,
    );
  }
  strip(
    "kerb",
    [width, rise, widthOfKerb],
    0,
    (depth - widthOfKerb) * 0.5,
    historic ? [0.42, 0.39, 0.33] : [0.36, 0.39, 0.4],
    true,
  );
  return assetResult(
    r,
    "base.public-paving",
    { width, depth, rise, ...(style && { layout: style, apron: pull }), ...(squareAccess && { squareAccess }), ...(room && { walkRoom: r.params!.walkRoom! }), ...loop },
    meshes,
    0,
    {
      x: 0,
      y: 0,
      z: 0,
    },
  );
}
export const pavingProvider: Provider = {
  id: "base.public-paving",
  eras:["medieval"],
  classes: ["public-paving"],
  build: (r) => Promise.resolve(forecourt(r)),
};
