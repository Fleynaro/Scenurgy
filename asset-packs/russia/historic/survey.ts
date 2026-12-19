import { publicRooms } from "../interiors/public";
import type { BuildingSurvey } from "@scenurgy/buildings-pack/architecture";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { Draft, type Finish } from "@scenurgy/buildings-pack/houses/draft";
import { Elevation } from "../elevation";
import { portal } from "../stalinka/openings";
import { roof, cornice } from "../stalinka/crown";
import { head, balcony } from "../stalinka/relief";
import { order, portico, rosette, herm } from "./relief";
import { cupola } from "./crown";
import { wing } from "./wing";
import { light } from "./joinery";
import type { Historic } from "./parameters";

/** @param p - Resolved local dimensions.
 * @param seed - Stable per-address variation.
 * @param level - Distance schedule 0, 1 or 2.
 * @param interactive - Capture actual hardware for Models only.
 * @param signal - Check cancellation before every repeated bay.
 * @param quality - Presentation geometry budget, never part of the signed recipe.
 * @returns Measured masonry stock. No simulated room is declared as a real port. */
export function surveyHistoric(
  p: Historic,
  seed: number,
  level: number,
  interactive = false,
  signal?: AbortSignal,
  quality: GalleryGeometryQuality = "standard",
): BuildingSurvey {
  const detail = ({ eco: 0, standard: 1, high: 2, ultra: 3 } as const)[quality];
  if (!Number.isInteger(detail) || !Number.isInteger(level) || level < 0 || level > 2)
    throw Error("Invalid architecture schedule");
  signal?.throwIfAborted();
  const entries: BuildingSurvey["entries"][number][] = [];
  const d = new Draft(level, seed, interactive),
    width = p.bays * p.bayWidth,
    top = p.plinth + p.groundHeight + (p.floors - 1) * p.storeyHeight,
    occupied = top - p.plinth,
    axis = Math.max(0, Math.min(p.bays - 1, Math.floor(p.bays / 2) + p.entranceOffset)),
    streetEntrance = (column: number) =>
      column === axis || (!!p.entrancePeriod && (column - axis) % p.entrancePeriod === 0),
    // A street door takes precedence over the oriel below the first deck.
    // The occupancy test and shell use the same floor, including one-storey lots.
    orielStart = Math.max(p.orielStart, streetEntrance(p.bays - 1) ? 2 : 1),
    crown = { ...p, dentilPitch: detail ? p.dentilPitch : 0 },
    mid: [number, number, number] = [0, p.plinth + occupied / 2, 0];
  d.group("main", "ResidentialSection", [0, 0, 0], "building");
  d.box("main.grade", "Foundation", "floor", [0, p.plinth / 2, 0], [width, p.plinth, p.depth], {
    parent: "main",
    solid: true,
  });
  if (p.interior) publicRooms(d,p);
  else d.box("main.core", "ExteriorWall", "panel", mid, [width - 0.56, occupied, p.depth - 0.56], {
    parent: "main",
  });
  roof(d, p, "main", [0, top, 0], width, p.depth);
  const west = wing(d, p, true, width, detail, signal),
    east = wing(d, p, false, width, detail, signal);
  // All four elevations are constructed in outward local coordinates. A
  // return stops at each 28 cm front or back skin to avoid duplicate corners.
  for (let side = 0; side < 4; side++) {
    const parent = "main.s" + String(side),
      end = side % 2 !== 0,
      span = end ? p.depth - 0.56 : width,
      n = end ? p.endBays : p.bays,
      bay = span / n,
      e = new Elevation(d, (side * Math.PI) / 2, (end ? width : p.depth) / 2),
      other = side === 1 ? east : side === 3 ? west : undefined,
      street = side === 0,
      rich = side <= p.returnOrder;
    d.group(parent, "Facade", e.at(0, 0), "main");
    cornice(e, crown, parent, 0, end ? p.depth : width, top, rich);
    if (p.belt && p.floors > 1)
      e.box(
        parent,
        parent + ".belt",
        "BeltCourse",
        "stone",
        0,
        p.plinth + p.groundHeight - 0.03,
        0.084,
        end ? p.depth : width,
        p.belt,
        0.19,
      );
    for (let i = 0; i < n; i++) {
      signal?.throwIfAborted();
      const id = parent + ".b" + String(i),
        u = bay * (i + 0.5 - n / 2),
        delta = Math.abs(i - axis),
        entrance = street && streetEntrance(i),
        z = entrance ? p.projection : 0,
        stack = entrance || (street && !!p.extraStack && delta % p.extraStack === 0);
      d.group(id, entrance ? "CentralBay" : "ResidentialBay", e.at(u, p.plinth, z), parent);
      const orielSide = (street && i === n - 1) || (side === 1 && i === 0);
      for (let f = 0; f < p.floors; f++) {
        const y = p.plinth + (f ? p.groundHeight + (f - 1) * p.storeyHeight : 0),
          h = f ? p.storeyHeight : p.groundHeight,
          wall: Finish =
            f < p.baseFloors ? "beam" : f >= p.floors - p.upperFloors ? "accent" : "wall",
          cell = { parent: id, id: id + ".f" + String(f), u, y, z, bay, h, wall, f },
          first = p.balconyFloor - 1,
          deck =
            stack &&
            first >= 1 &&
            (f === first ||
              (!!p.balconyRepeat && f > first && (f - first) % p.balconyRepeat === 0));
        if (!f && entrance) {
          if (p.interior) entries.push({id:cell.id+".threshold",position:e.at(u,y,z),yaw:0});
          const w = Math.min(bay - 0.42, p.doorWidth);
          portal(e, { ...p, doorWidth: w, joint: detail ? p.joint : 0 }, cell);
        } else if (
          (orielSide && !p.eastBays && p.cupolas && p.oriel > 0 && f + 1 >= orielStart) ||
          (other &&
            f < other.floors &&
            Math.abs((side === 1 ? -u : u) - other.z) < (other.depth + bay) / 2 - 0.281)
        ) {
          // A setback can straddle bay boundaries. Clip each bay against the
          // SAME clear wing interval so their shared seam never becomes a post.
          if(p.interior && other && f < other.floors) {
            const centre=side===1?-other.z:other.z;
            const start=Math.max(u-bay/2,centre-other.depth/2+.28);
            const end=Math.min(u+bay/2,centre+other.depth/2-.28);
            for(const [suffix,lo,hi,base] of [["left",u-bay/2,start,0],["right",end,u+bay/2,0],["head",start,end,2.38]] as const) {
              if(hi-lo>1e-6)e.box(id,cell.id+"."+suffix,"ExteriorWall",wall,(lo+hi)/2,y+(base+h)/2,-.14,hi-lo,h-base,.28,true);
            }
            continue;
          }
          // The occupied stack hides its backing wall. Do not double-book
          // windows behind the curved masonry, even in the distant schedule.
          e.box(
            id,
            cell.id + ".wall",
            "ExteriorWall",
            wall,
            u,
            y + h / 2,
            (z - 0.28) / 2,
            bay,
            h,
            z + 0.28,
          );
        } else {
          light(
            e,
            p,
            cell,
            detail,
            rich,
            entrance,
            deck,
            rich && !!p.hoodPeriod && i % p.hoodPeriod === 0,
            street,
          );
          if (deck) {
            // Clip the apron to the edge and repeated module spacing, otherwise
            // independently edited decks could cross the neighbouring address.
            // Primary and secondary stacks have independent rhythms.
            // Their common period is not necessarily either input. Look up
            // the next secondary axis on *both* sides of this primary bay.
            const residual = p.extraStack ? delta % p.extraStack : 0,
              gap = p.extraStack
                ? Math.min(residual || p.extraStack, p.extraStack - residual)
                : p.bays,
              apron = Math.min(
                bay * (entrance ? p.balconyWidth : 0.79),
                span - 2 * Math.abs(u) - 0.075,
                bay * (p.entrancePeriod || 3) - 0.09,
                bay * (2 * gap - 0.79) - 0.09,
              ),
              key = cell.id + ".deck",
              base = y + 0.07;
            balcony(
              e,
              { ...p, spindles: detail ? p.spindles : 4 },
              id,
              key,
              u,
              base,
              z,
              apron,
              0,
              false,
            );
            if (entrance && f === 1) {
              if (p.portico) portico(e, p, key, u, z, base, apron, detail);
              else if (
                apron > p.doorWidth + 0.84 &&
                !level &&
                detail &&
                d.random(key + ".herm") < p.herms
              ) {
                for (const s of [-1, 1]) {
                  const x = u + s * (apron * 0.5 - 0.32),
                    k = key + ".cast" + String(s),
                    depth = p.cantilever * 0.6;
                  herm(e, p, key, k, x, base - 0.212, z + depth - 0.12, 0.59, detail);
                  e.box(
                    key,
                    k + ".tie",
                    "Corbel",
                    "stone",
                    x,
                    base - 0.46,
                    z + depth * 0.48,
                    0.29,
                    0.24,
                    depth,
                  );
                }
              }
            }
          }
        }
      }
      if (!rich) continue;
      if (
        p.orderSpacing &&
        p.orderStart <= p.floors &&
        (i === 0 ||
          entrance ||
          (street &&
            (p.entrancePeriod ? (i - axis - 1) % p.entrancePeriod === 0 : i === axis + 1)) ||
          (street
            ? Math.min(Math.abs(i - axis), Math.abs(i - axis - 1)) % p.orderSpacing === 0
            : i % p.orderSpacing === 0))
      ) {
        const y =
          p.plinth +
          (p.orderStart === 1 ? 0 : p.groundHeight + (p.orderStart - 2) * p.storeyHeight);
        const subdivision = Math.max(
          0.105,
          Math.min(p.pilaster, (bay - Math.min(p.openingWidth, bay - 0.46)) * 0.54),
        );
        order(
          e,
          p,
          id,
          u - bay / 2 + (i === 0 ? 0.64 : 0) * subdivision,
          y,
          top,
          subdivision,
          detail,
        );
        if (!i) {
          const endKey = parent + ".end";
          d.group(endKey, "WallPier", e.at(span / 2, 0), parent);
          order(e, p, endKey, span / 2 - subdivision * 0.64, y, top, subdivision, detail);
        }
      }
      if (entrance && p.pedimentRise) {
        const w = Math.min(
            bay * p.pedimentSpan,
            span - 2 * Math.abs(u) - 0.14,
            (p.entrancePeriod || 4) * bay - 0.14,
          ),
          y = top + p.attic,
          depth = 0.24 + z;
        e.box(
          id,
          id + ".panel",
          "Parapet",
          "stone",
          u,
          top + p.attic * 0.5,
          depth / 2 - 0.01,
          w,
          p.attic,
          depth + 0.03,
        );
        head(
          e,
          id + ".crown",
          id,
          u,
          y,
          depth,
          w,
          p.pedimentRise,
          p.pedimentRound,
          0.145,
          "wall",
          depth + 0.23,
        );
        if (!level && detail)
          rosette(
            e,
            id,
            id + ".crest",
            u,
            y + p.pedimentRise * 0.41,
            depth + 0.01,
            p.medallion * Math.min(p.pedimentRise * 0.29, w * 0.104),
            detail,
          );
      }
    }
  }
  for (let i = 0; i < p.cupolas; i++) cupola(d, { ...p, orielStart }, i, width, top, detail);
  return {
    d,
    bearings: p.interior ? [] : [
      { id: "main.core", center: mid, size: [width, occupied, p.depth] },
      ...(west ? [west.bearing] : []),
      ...(east ? [east.bearing] : []),
    ],
    area: p.floors * width * p.depth + (west?.area ?? 0) + (east?.area ?? 0),
    entries,
  };
}
