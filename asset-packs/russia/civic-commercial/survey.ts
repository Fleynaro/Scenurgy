import { publicRooms } from "../interiors/public";
import type { BuildingSurvey } from "@scenurgy/buildings-pack/architecture";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { Draft, type V, type Finish } from "@scenurgy/buildings-pack/houses/draft";
import { Elevation } from "../elevation";
import { cupola } from "../historic/crown";
import { portal } from "../stalinka/openings";
import { blades, bow, curtain, punched } from "./frontage";
import { galleryDeck, shelter, topStock } from "./terraces";
import { fittings, type Civic } from "./parameters";

/** A two-zone office or hotel survey. All coordinates are in site metres;
 * +Z faces the street and +X is along it. The podium projects around the
 * office slab, with one viable vertical transfer plane at every setback.
 * No preset label, use class or view-dependent camera condition enters it.
 * @param p - Validated dimensional and material pins.
 * @param seed - Repeatable opening and fixture variation key.
 * @param level - Distance index (0 Near, 1 Mid, 2 Far).
 * @param interactive - Book actual entrance leaves for Models only.
 * @param signal - Provider cancellation checked before repeated work.
 * @param quality - Models sampling budget; SDK construction uses Standard.
 * @returns Survey stock, gross footprint sum and unbroken contact slabs. */
export function surveyCivic(
  p: Civic,
  seed: number,
  level: number,
  interactive = false,
  signal?: AbortSignal,
  quality: GalleryGeometryQuality = "standard",
): BuildingSurvey {
  const detail = ({ eco: 0, standard: 1, high: 2, ultra: 3 } as const)[quality];
  if (!Number.isInteger(detail) || !Number.isInteger(level) || level < 0 || level > 2)
    throw Error("Invalid built detail");
  signal?.throwIfAborted();
  const entries: BuildingSurvey["entries"][number][] = [];
  const d = new Draft(level, seed, interactive),
    kit = fittings(p),
    threshold = (f: number) => p.plinth + (f > 0 ? p.groundHeight + (f - 1) * p.storeyHeight : 0),
    transfer = Math.min(p.floors - 1, p.podiumFloors),
    upperWidth = p.bays * p.bayWidth,
    bearings: BuildingSurvey["bearings"][number][] = [],
    roofline = threshold(p.floors);
  if (p.interior) publicRooms(d,p);
  let area = 0;
  for (const podium of [true, false]) {
    const id = podium ? "podium" : "main",
      start = podium ? 0 : transfer,
      end = podium ? transfer : p.floors,
      front = podium ? p.bays + p.westBays + p.eastBays : p.bays,
      sides = podium
        ? p.endBays + Math.round(((p.forecourt + p.yard) * p.endBays) / p.depth)
        : p.endBays,
      width = front * p.bayWidth,
      depth = podium ? p.depth + p.forecourt + p.yard : p.depth,
      x = podium ? ((p.eastBays - p.westBays) * p.bayWidth) / 2 : 0,
      z = podium ? (p.forecourt - p.yard) / 2 : 0,
      lo = threshold(start),
      hi = threshold(end),
      center: V = [x, (lo + hi) / 2, z],
      axis = Math.max(
        0,
        Math.min(front - 1, Math.floor(p.bays / 2) + p.entranceOffset + (podium ? p.westBays : 0)),
      );
    d.group(id, podium ? "PublicPodium" : "UpperSlab", center, "building");
    if (podium) {
      d.box(id + ".grade", "Foundation", "floor", [x, p.plinth / 2, z], [width, p.plinth, depth], {
        parent: id,
        solid: true,
      });
      // A roof only below the transfer datum. Its fascia is outside the stock,
      // so it cannot cut into the first upper windows or cover a balcony door.
      if(p.interior){
        // Four disjoint returns bridge the lobby around the through stair.
        // On the transfer floor the outside edge continues to the fascia.
        const a=upperWidth/2-.28,b=p.depth/2-.28;
        for(let f=1;f<=transfer;f++){
          const cap=f===transfer, offset=cap?.18:-.28;
          const left=x-width/2-offset,right=x+width/2+offset;
          const rear=z-depth/2-offset,front=z+depth/2+offset;
          const thickness=cap?p.terrace:.16;
          for(const [edge,x0,x1,z0,z1] of [
            ["west",left,-a,rear,front],["east",a,right,rear,front],
            ["fore",-a,a,b,front],["rear",-a,a,rear,-b]
          ] as const){
            if(x1-x0<1e-6 || z1-z0<1e-6)continue;
            d.box(id+".f"+String(f)+"."+edge,"FloorSlab","stone",[(x0+x1)/2,threshold(f)-thickness/2,(z0+z1)/2],[x1-x0,thickness,z1-z0],{parent:id,solid:true});
          }
        }
      } else d.box(
        id + ".terrace",
        "TransferSlab",
        "stone",
        [x, hi - p.terrace * 0.5, z],
        [width + 0.36, p.terrace, depth + 0.36],
        { parent: id },
      );
    }
    if (!p.interior) d.box(id + ".core", "ExteriorWall", "panel", center, [width - 0.56, hi - lo, depth - 0.56], {
      parent: id,
    });
    area += width * depth * (end - start);
    if (!p.interior) bearings.push({ id: id + ".core", center, size: [width, hi - lo, depth] });
    for (let side = 0; side < 4; side++) {
      const yaw = (side * Math.PI) / 2,
        nx = Math.sin(yaw),
        nz = Math.cos(yaw),
        facade = id + ".s" + String(side),
        street = side === 0,
        back = side === 2,
        sideWall = !street && !back,
        span = sideWall ? depth - 0.56 : width,
        count = sideWall ? sides : front,
        pitch = span / count,
        origin = x * nz - z * nx,
        e = new Elevation(d, yaw, (sideWall ? width : depth) / 2 + x * nx + z * nz),
        deckCount = Math.min(p.deckBays, count),
        decks = !podium && sideWall && (p.endDecks === 2 || (side === 1 && p.endDecks === 1));
      d.group(facade, "Facade", e.at(origin, lo), id);
      for (let i = 0; i < count; i++) {
        signal?.throwIfAborted();
        const bayKey = facade + ".b" + String(i),
          u = origin + (i + 0.5 - count / 2) * pitch,
          delta = Math.abs(i - axis),
          entry =
            podium &&
            street &&
            (i === axis || (!!p.entrancePeriod && delta % p.entrancePeriod === 0)),
          fromFront = side === 1 ? i : count - 1 - i,
          deck = decks && fromFront < deckCount,
          curtainOffset = i + 1 - p.screenFirst - (podium ? (street ? p.westBays : p.eastBays) : 0),
          inStrip =
            curtainOffset >= 0 &&
            (p.screenPeriod ? curtainOffset % p.screenPeriod : curtainOffset) < p.screenWidth,
          pier =
            !podium &&
            street &&
            Math.min(i, count - 1 - i) < Math.min(p.pierBays, Math.floor((count - 1) / 2)),
          blind = sideWall && !deck && fromFront >= count - p.blankReturns;
        d.group(bayKey, entry ? "LobbyBay" : "FacadeBay", e.at(u, lo), facade);
        if (!podium && street && p.finEvery && i > 0 && i % p.finEvery === 0)
          blades(e, p, bayKey, u - pitch / 2, lo, hi - lo, detail);
        for (let f = start; f < end; f++) {
          const y = threshold(f),
            h = threshold(f + 1) - y,
            address = bayKey + ".f" + String(f),
            curved =
              !podium &&
              street &&
              !pier &&
              p.bowEvery &&
              f + 1 >= p.bowStart &&
              (i + 1) % p.bowEvery === 0,
            screen =
              (street || (back && p.backScreen)) &&
              !pier &&
              inStrip &&
              f + 1 >= p.screenStart &&
              f + 1 <= p.screenEnd,
            relief = pier ? p.pierDepth : podium ? p.projection : 0,
            wall: Finish = podium ? "beam" : pier ? "accent" : "wall",
            b = { id: address, parent: bayKey, u, y, z: relief, bay: pitch, h, wall, f };
          if (entry && !f) {
            if(p.interior) entries.push({id:address+".threshold",position:e.at(u,y,relief),yaw:0});
            portal(e, { ...kit, joint: detail ? kit.joint : 0 }, b);
            const w = Math.min(
              (2 * Math.min(i, count - i - 1) + 1) * pitch - 0.17,
              (p.entrancePeriod || 5) * pitch - 0.18,
            );
            shelter(e, p, bayKey, u, w, relief, detail);
          } else if (blind) {
            e.box(
              bayKey,
              address + ".blind",
              "ExteriorWall",
              wall,
              u,
              y + h / 2,
              (relief - 0.28) / 2,
              pitch,
              h,
              relief + 0.28,
            );
          } else if (curved) bow(e, p, kit, b, detail);
          else if (screen) curtain(e, p, kit, { ...b, z: p.screenDepth }, detail);
          else {
            punched(e, p, kit, b, detail, pier, podium, deck);
            // Flashings follow the actual sash width and leave the reveal clear.
            // The structural seam is a single thin cap, not a full coplanar panel.
            if (!level && detail > 1) {
              const g = detail === 3 ? 0.025 : 0.017;
              e.face(
                bayKey,
                address + ".seal",
                "PanelJoint",
                "mortar",
                u - pitch / 2 + g / 2,
                y + h / 2,
                relief + 0.006,
                g,
                h,
              );
              if (detail === 3)
                e.face(
                  bayKey,
                  address + ".return",
                  "PanelJoint",
                  "mortar",
                  u,
                  y + h - g / 2,
                  relief + 0.007,
                  pitch,
                  g,
                );
            }
          }
          if (
            !podium &&
            !deck &&
            !screen &&
            !curved &&
            p.bandRepeat &&
            f + 1 >= p.bandStart &&
            (f + 1 - p.bandStart) % p.bandRepeat === 0
          ) {
            const g = Math.min(p.stripe, p.sill * 0.88);
            e.box(
              bayKey,
              address + ".stripe",
              "Band",
              "accent",
              u,
              y + g / 2,
              relief + 0.035,
              pitch,
              g,
              0.08,
            );
          }
        }
      }
      if (decks) {
        const w = deckCount * pitch - 0.08,
          u = origin + (side === 1 ? -1 : 1) * (span / 2 - (deckCount * pitch) / 2);
        for (let f = start; f < end; f++) {
          const key = facade + ".end" + String(f),
            y = threshold(f);
          d.group(key, "GalleryFront", e.at(u, y), facade);
          galleryDeck(e, p, key, u, w, y, deckCount, detail);
        }
      }
    }
  }
  topStock(d, p, upperWidth, roofline, detail);
  for (let i = 0; i < p.cupolas; i++)
    cupola(d, kit, i, upperWidth, roofline + p.attic + 0.12, detail);
  return { d, bearings, area, entries };
}
