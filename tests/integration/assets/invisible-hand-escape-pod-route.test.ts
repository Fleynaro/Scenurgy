import { describe, expect, it } from "vitest";
import { rotateVector } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { buildEscapePodScene } from "@scenurgy/star-wars-pack/levels/invisible-hand/escape-pod-gallery/scene";
import { escapePodSceneGallery } from "@scenurgy/star-wars-pack/levels/invisible-hand/escape-pod-gallery/scene/gallery";

import { buildTransferCorridor } from "@scenurgy/star-wars-pack/levels/invisible-hand/transfer-corridors";
import { verifyRouteJoin } from "@scenurgy/star-wars-pack/levels/invisible-hand/observation-route/placement";

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** A two-sided ray through the installed bore, testing actual submitted
 * triangles rather than trusting a builder's open/closed field. */
function distance(contact: Float32Array, origin: Vec3, direction: Vec3) {
  let closest = Infinity;
  const read = (i: number): Vec3 => [
    contact[i] ?? NaN,
    contact[i + 1] ?? NaN,
    contact[i + 2] ?? NaN,
  ];
  for (let i = 0; i < contact.length; i += 9) {
    const a = read(i),
      u = sub(read(i + 3), a),
      v = sub(read(i + 6), a);
    const p = cross(direction, v),
      det = dot(p, u);
    if (Math.abs(det) < 1e-9) continue;
    const between = sub(origin, a);
    const s = dot(p, between) / det,
      q = cross(between, u);
    const t = dot(direction, q) / det;
    if (s < -1e-6 || t < -1e-6 || s + t > 1 + 1e-6) continue;
    const d = dot(v, q) / det;
    if (d > 1e-6) closest = Math.min(closest, d);
  }
  return closest;
}

describe("Invisible Hand escape pod access", () => {
  it("joins the real forward bridge and moves the collider clear only at the selected pod", async () => {
    const scene = await buildEscapePodScene(1, {
      bridge: true,
      openings: { "port-2": 1 },
    });
    expect(scene.seam?.name).toBe("command-bridge.escape-gallery");
    expect(scene.facts["Capsule hatches"]).toBe(8);
    const byId = new Map(scene.mounts.map((m) => [m.id, m]));
    function ray(id: string) {
      const m = byId.get(id);
      if (!m) throw RangeError("Missing escape mount");
      const dir = rotateVector([0, 0, -1], m.host.pose.rotation);
      const [x, y, z] = m.host.pose.position;
      const o: Vec3 = [x - dir[0] * 0.55, y - dir[1] * 0.55, z - dir[2] * 0.55];
      return distance(scene.contact, o, dir);
    }
    expect(ray("port-2")).toBeGreaterThan(1.28);
    expect(ray("starboard-2")).toBeLessThan(0.88);
    expect(ray("port-1")).toBeLessThan(0.88);
  });

  it("fits a rotated and translated external Levels entrance and keeps the pressure leaf at every LOD", async () => {
    const entrance = {
      at: [30, 4, -7] as const,
      width: 3.5,
      height: 3.3,
      profile: "chamfer" as const,
      yaw: Math.PI * 0.235,
      via: "alternate",
    };
    const edits = { entrance, openings: { "port-2": 1, "starboard-2": 0.5 } };
    const hi = await buildEscapePodScene(0, edits);
    const lo = await buildEscapePodScene(2, { ...edits, cutaway: true });
    expect(hi.mounts).toHaveLength(8);
    expect(hi.seam).toBeUndefined();
    expect(hi.contact).toEqual(lo.contact);
    expect(hi.triangles).toBeGreaterThan(lo.triangles);
    expect(hi.apertures.get("starboard-2")).toBe(0.5);
  });

  it("publishes an outward native continuation only if the far hatch is unsealed", async () => {
    const x = await buildEscapePodScene(2, { corridor: { sealed: false } });
    const port = x.exit;
    if (!port) throw Error("Missing unsealed escape gallery exit");
    const next = await buildTransferCorridor(2, { length: 5.1 }, port.socket);
    expect(
      verifyRouteJoin("escape-continue", port.socket, next.run, 0, port.port, next.construction)
        .name,
    ).toBe("escape-continue");
    expect((await buildEscapePodScene(2)).exit).toBeUndefined();
  });

  it("produces editable Models previews but refuses routes through sealed bridge physics", async () => {
    for (const preset of escapePodSceneGallery.presets) {
      expect((await escapePodSceneGallery.build(preset.values)).meshes.length).toBeGreaterThan(0);
    }
    await expect(buildEscapePodScene(2, { bridge: { shell: { sealed: true } } })).rejects.toThrow(
      /sealed/,
    );
  });
});
