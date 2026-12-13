import { composePoses, type GalleryMesh, type LocalPose } from "@scenurgy/asset-sdk";
import { placePalaceProp } from "../../../../../props/theed-palace";
import { roomId } from "../identity";
import type { Montage } from "./resident";
import { type Mount, type PalaceKit } from "./stock";

/** @param seat - Point authored by the host stonework. @returns The actual
 * nested transform. Compare quaternions up to sign: a full turn is identity. */
export function assertPalaceMount(
  seat: Mount,
  mount: ReturnType<typeof placePalaceProp>["mount"],
  parent: LocalPose,
  host: LocalPose,
) {
  const a = composePoses(parent, mount.pose),
    b = composePoses(host, seat.target.pose);
  const dot = a.rotation.reduce((v, x, i) => v + x * (b.rotation[i] ?? NaN), 0);
  const separation = Math.hypot(...a.position.map((x, i) => x - (b.position[i] ?? NaN)));
  if (
    seat.target.contract !== mount.contract ||
    seat.target.version !== mount.version ||
    !(separation <= Math.min(mount.tolerance, seat.target.tolerance)) ||
    !(Math.abs(dot) > 1 - 1e-8)
  )
    throw RangeError("Mismatched palace mount: " + seat.id);
}
/** Props stay unbaked. Respect their own part tree, actual foot placements
 * and declared loads. A floor target is not automatically a wall socket. */
export function installFittings(k: PalaceKit, out: Montage) {
  const hosts = new Map(k.parts.map((p) => [p.id, p.pose]));
  const staged: GalleryMesh[] = [];
  for (const seat of k.mounts) {
    if (!seat.installed) continue;
    const host = hosts.get(seat.target.part);
    if (!host) throw RangeError("Unbound palace seat");
    const { id, kind, at, yaw } = seat;
    const before = staged.length;
    const { contact, mount, deckPose, construction } = placePalaceProp(staged, k.lod, kind, {
      id,
      at,
      yaw,
    });
    assertPalaceMount(seat, mount, deckPose, host);
    out.contacts.push(contact);
    const name = (local: string) => roomId(id + "." + local);
    const frames = new Map<string, LocalPose>();
    for (const p of construction.parts) {
      const base = p.parent === undefined ? deckPose : frames.get(p.parent);
      if (!base) throw RangeError("Unbound prop parent");
      const pose = composePoses(base, p.pose);
      frames.set(p.id, pose);
      k.parts.push({
        ...p,
        id: name(p.id),
        parent: p.parent === undefined ? roomId("palace") : name(p.parent),
        pose: p.parent === undefined ? pose : p.pose,
      });
    }
    for (const s of construction.slots) k.slots.push({ ...s, id: name(s.id), part: name(s.part) });
    k.attachments.push(mount);
    for (const shoe of construction.supports) {
      const frame = frames.get(shoe.part);
      if (!frame) throw RangeError("Unbound prop foot");
      const pose = composePoses(frame, shoe.pose);
      const [x, y, z] = pose.position;
      if (
        shoe.mode !== "requiresSupport" ||
        shoe.contract !== mount.contract ||
        Math.abs(y - at[1]) > 0.001 ||
        Math.abs(x) > k.c.width / 2 ||
        Math.abs(z) > k.c.depth / 2 ||
        (kind === "urn" && Math.hypot(x - at[0], z - at[2]) > 0.224)
      )
        throw RangeError("Unsupported palace foot");
      k.supports.push({ ...shoe, id: name(shoe.id), part: name(shoe.part) });
      k.supports.push({
        ...shoe,
        id: name(shoe.id + ".seat"),
        part: seat.target.part,
        mode: "supports",
        pose: {
          ...pose,
          position: [x - host.position[0], y - host.position[1], z - host.position[2]],
        },
      });
    }
    if (id.startsWith("front.") || id.startsWith("west."))
      for (let j = before; j < staged.length; j++) {
        const m = staged[j];
        if (m) out.hide.add(m);
      }
  }
  out.meshes.push(...staged);
}
