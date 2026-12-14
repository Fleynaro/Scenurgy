import { buildModule, matchPassageEndpoint, planLevel, type Passage } from "@scenurgy/levels-pack";
import { fixed, LevelAssembly } from "../../../shared/assembly";
import { buildTransferRun } from "../build";
import { cut } from "../assembly";
import { transferControls, type Detail, type TransferControls } from "../controls";
import { lining } from "../plan";
import { sym } from "../identity";

/** @param edits - Separate axial and lateral sections, independent arms.
 * @returns An actual box chamber and fitted native sweeps. The little peer
 * rooms are only reservations; no blind side-door plate is substituted for
 * an opening. A side mouth can be a very different size/profile to the spine. */
export function planTransferJunction(edits: Partial<TransferControls> = {}) {
  const c = transferControls(edits);
  if (!c.right && !c.left) throw RangeError("A transfer junction requires a side arm");
  if (c.turn || c.rise || c.stairs)
    throw RangeError("Attach curved or inclined links to the open junction sockets");
  const {
    width,
    height,
    profile,
    endWidth,
    endHeight,
    endProfile,
    branchWidth,
    branchHeight,
    branchProfile,
  } = c;
  const hub = {
    id: "hub",
    at: [0, 0, 0] as const,
    shape: "box" as const,
    // Respect the shared minimum room size even with two-metre apertures.
    width: Math.max(4, Math.max(width, endWidth) + c.landing),
    depth: Math.max(4, branchWidth + c.landing),
    height: Math.max(2.8, Math.max(height, endHeight, branchHeight) + 0.34),
  };
  const ports: Passage[] = [];
  const arm = (id: string, bearing: number, w: number, h: number, shape: typeof profile) => {
    ports.push({
      id,
      bearing,
      width: w,
      height: h,
      profile: shape,
      from: "hub",
      to: "peer_" + id,
      run: c.length,
      door: "none",
    });
  };
  arm("near", 90, width, height, profile);
  arm("far", -90, endWidth, endHeight, endProfile);
  if (c.left) arm("port", 180, branchWidth, branchHeight, branchProfile);
  if (c.right) arm("starboard", 0, branchWidth, branchHeight, branchProfile);
  const peers = ports.map((p) => ({
    id: p.to,
    shape: "box" as const,
    width: Math.max(4, (p.width ?? width) + 0.6),
    height: hub.height,
  }));
  const plan = planLevel({
    rooms: [hub, ...peers],
    links: ports,
    finish: {
      ...lining(c),
      tilePitch: 1.2,
      cofferCount: 4,
      lamps: 2,
      rings: 1,
      trim: 0.045,
      portalLight: 1,
    },
  });
  const cell = plan.rooms.find((r) => r.id === hub.id);
  if (!cell) throw RangeError("Missing transfer junction");
  for (const s of cell.ports) {
    const link = plan.links.find((r) => r.id === s.via);
    if (!link || matchPassageEndpoint(s, link) !== 0)
      throw RangeError("Transfer arm did not reach hub");
  }
  return { c, cell, links: plan.links, ends: plan.links.map((r) => r.b) };
}
/** @param lod - Shared detail request. @param edits - Axial, side and
 * panel choices. @returns Real sibling modules, full surfaces, shell
 * contacts, joins and the remaining target-room socket frames. */
export async function buildTransferJunction(
  lod: Detail = 0,
  edits: Partial<TransferControls> = {},
) {
  const p = planTransferJunction({ ...edits, lod });
  const assembly = new LevelAssembly({
    label: "Transfer junction",
    path: "/transfer-junction",
    accuracy: "conservative",
    fixedReason: sym("rigid"),
    budget: { maxTriangles: 250000, maxBytes: 24 * 1024 * 1024, maxRecords: 32768, maxDraws: 128 },
    survey: (m) => cut([m])[0],
  });
  const hub = await buildModule(p.cell, 0, lod);
  assembly.append("hub", fixed, {
    meshes: hub.mesh,
    contact: hub.contact,
    construction: hub.construction,
  });
  for (const r of p.links) {
    const arm = await buildTransferRun(r, lod, { ...p.c, cutaway: false });
    assembly.append("arm_" + r.id, fixed, { ...arm, meshes: arm.intact });
  }
  const joined = assembly.finish(lod, p.c.cutaway);
  return {
    ...joined,
    ...p,
    facts: {
      LOD: lod,
      Triangles: joined.triangles,
      "Mesh bytes": joined.bytes,
      "Open sockets": p.ends.length,
      "Contact faces": joined.contact.length / 9,
    },
  };
}
