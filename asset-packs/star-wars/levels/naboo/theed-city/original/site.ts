import { passageAttachment, type Socket } from "@scenurgy/levels-pack";
import { connect, mouth } from "../plan";
import { workshop, type OriginalControls } from "./controls";
import { survey, datum, thresholds } from "./survey";
import { districts } from "./schema";

/** District origins are local authoring addresses. They do not constrain a
 * surface inside a cell or clip a river / sloping passage that crosses it. */
const stations = {
  outerCourt: [50, -300],
  westGallery: [2000, -360],
  centralCourt: [3500, -300],
  northWalk: [4050, -2210],
  southWalk: [4050, 1400],
  basins: [4750, -330],
  eastGallery: [5960, -320],
  eastCourt: [7650, -950],
  highHall: [7550, -3900],
} as const;
export function planOriginal(c: OriginalControls) {
  const scale = datum.units / c.units;
  const kit = workshop(c);
  const pieces = districts.map((id) => {
    const [x, z] = stations[id];
    return { id, controls: kit, entry: survey(x, 0, z, 0, scale) };
  });
  const sockets: Socket[] = [],
    joints: ReturnType<typeof connect>[] = [];
  // Each pair is a measured threshold and an opposed native port. It is
  // not an AABB neighbourhood graph or a claim of executable navigation.
  for (const t of thresholds) {
    const frame = survey(...t.center, (t.bearing * Math.PI) / 180, scale);
    const dims = { ...kit, width: t.clear / c.units, head: t.tall / c.units };
    const inside = mouth(dims, t.name + ".out", frame, true),
      outside = mouth(dims, t.name + ".in", frame, false);
    sockets.push(inside, outside);
    joints.push(connect(inside, outside));
  }
  const attachments = sockets.map((s) => passageAttachment("quarter", "joint." + s.via, s));
  return { c: kit, coast: false, pieces, sockets, joints, attachments };
}
