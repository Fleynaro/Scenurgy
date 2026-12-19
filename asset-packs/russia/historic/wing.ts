import type { BuildingSurvey } from "@scenurgy/buildings-pack/architecture";
import type { Draft, V } from "@scenurgy/buildings-pack/houses/draft";
import { Elevation } from "../elevation";
import { cornice, roof } from "../stalinka/crown";
import { light } from "./joinery";
import type { Historic } from "./parameters";

/** Survey a wing sharing the main building's slab and storey datums.
 * Depth is an integer number of return bays: each omitted main window has
 * a real room volume across it. A pitched wing can rise no higher than
 * the next surviving main sill, even when someone requests a steep roof. */
export function wing(
  d: Draft,
  p: Historic,
  west: boolean,
  width: number,
  detail: number,
  signal?: AbortSignal,
) {
  const bays = west ? p.westBays : p.eastBays;
  if (!bays) return;
  const sign = west ? -1 : 1,
    id = west ? "west" : "east",
    floors = Math.min(p.wingFloors, p.floors),
    run = bays * p.bayWidth,
    end = Math.min(p.wingDepth, p.endBays),
    depth = 0.56 + ((p.depth - 0.56) * end) / p.endBays,
    x = (sign * (width + run)) / 2,
    z = (p.depth - depth) * (p.wingSetback - 0.5),
    top = p.plinth + p.groundHeight + (floors - 1) * p.storeyHeight,
    height = top - p.plinth,
    center: V = [x, p.plinth + height / 2, z],
    size: V = [run, height, depth],
    limits = (Math.atan((p.storeyHeight - 0.28) / (Math.min(depth, run) / 2)) * 180) / Math.PI;
  d.group(id, "ResidentialSection", [x, 0, z], "building");
  d.box(id + ".grade", "Foundation", "floor", [x, p.plinth / 2, z], [run, p.plinth, depth], {
    parent: id,
    solid: true,
  });
  if(p.interior) {
    // Bridge the 28 cm party reveal at the inner edge. The far end
    // terminates against the return wall at the same inset.
    for(let f=0;f<floors;f++) {
      const y=p.plinth+(f?p.groundHeight+(f-1)*p.storeyHeight:0), h=f?p.storeyHeight:p.groundHeight;
      const key=id+".f"+String(f);
      if(f)d.box(key+".deck","FloorSlab","stone",[x-sign*.28,y-.08,z],[run,.16,depth-.56],{parent:id,solid:true});
      // Narrow one-bay wings remain communicating galleries.
      const count=Math.ceil(run/5.5);
      if(depth<2)continue;
      for(let j=1;j<count;j++){
        const axis=sign*(width/2+j*run/count), part=key+".suite"+String(j);
        for(const s of [-1,1]){
          const len=(depth-.56-1.14)/2;
          d.box(part+String(s),"Partition","worn",[axis,y+(h-.16)/2,z+s*(.57+len/2)],[.12,h-.16,len],{parent:id,solid:true});
        }
        d.box(part+".head","DoorLintel","worn",[axis,y+(h-.16+2.18)/2,z],[.12,h-.16-2.18,1.14],{parent:id,solid:true});
      }
    }
  } else d.box(id + ".core", "ExteriorWall", "panel", center, [run - 0.56, height, depth - 0.56], {
    parent: id,
  });
  // The exterior-only recipe retains a solid party wall.
  if (!p.interior) d.box(
    id + ".party",
    "ExteriorWall",
    "wall",
    [sign * (width / 2 + 0.14), center[1], z],
    [0.28, height, depth - 0.56],
    { parent: id },
  );
  roof(
    d,
    {
      roof: "hip",
      pitch: Math.min(p.pitch, limits),
      chimneys: Math.min(p.chimneys, Math.floor(bays / 2)),
      chimneyRise: p.chimneyRise,
    },
    id,
    [x, top, z],
    run,
    depth,
  );
  const eaves = { ...p, dentilPitch: detail ? p.dentilPitch : 0, balustrade: 0 };
  for (const side of [0, west ? 3 : 1, 2]) {
    const angle = (side * Math.PI) / 2,
      axial = side === 0 || side === 2,
      slot = id + ".s" + String(side),
      axis = axial ? (side === 0 ? x : -x) : -sign * z,
      face = axial ? depth / 2 + (side === 0 ? z : -z) : width / 2 + run,
      e = new Elevation(d, angle, face),
      count = axial ? bays : end,
      bay = (axial ? run : depth - 0.56) / count;
    d.group(slot, "Facade", e.at(axis, 0), id);
    cornice(e, eaves, slot, axis, axial ? run : depth, top, false);
    for (let i = 0; i < count; i++) {
      signal?.throwIfAborted();
      const u = axis + (i + 0.5 - count / 2) * bay,
        owner = slot + ".b" + String(i);
      d.group(owner, "ResidentialBay", e.at(u, 0), slot);
      for (let f = 0; f < floors; f++) {
        const y = p.plinth + (f ? p.groundHeight + (f - 1) * p.storeyHeight : 0),
          h = f ? p.storeyHeight : p.groundHeight;
        light(
          e,
          p,
          {
            parent: owner,
            id: owner + ".f" + String(f),
            u,
            y,
            z: 0,
            bay,
            h,
            f,
            wall: f < p.baseFloors ? "beam" : "wall",
          },
          detail,
          side === 0,
          false,
          false,
          side === 0 && !!p.hoodPeriod && i % p.hoodPeriod === 0,
        );
      }
    }
  }
  const bearing: BuildingSurvey["bearings"][number] = { id: id + ".core", center, size };
  return { bearing, area: run * depth * floors, floors, z, depth };
}
