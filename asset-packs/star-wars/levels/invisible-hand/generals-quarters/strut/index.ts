import type { AttachmentPort, LocalPose } from "@scenurgy/asset-sdk";
import { parseSymbol, type Vec3 } from "@scenurgy/contracts";
import type { Paint, Role } from "../identity";
import { key, local } from "../identity";
import type { Shell } from "../stock";
import { origin, tau } from "../stock";

/** @param k - Shell. @param id - Unique post. @param at - Actual bearing.
 * @param top - Top edge in parent Y coordinates. @returns Paired deck and
 * roof interfaces. A loose prop has the same frames as a fitted one. */
export function appendStrut(k: Shell, id: string, at: Vec3, top: number) {
  const { c, lod } = k;
  const height = top - at[1],
    r = c.strutRadius,
    R = c.socketRadius;
  // Leave a shaft between both necks even on the shortest standalone post.
  const h = Math.min(c.socketHeight, height * 0.33);
  if (!(height >= 5.8 && R > r)) throw RangeError("Unsupported post dimensions");
  k.scope(id, "strut", at);
  const point = (angle: number, y: number, radius: number): Vec3 => [
    at[0] + radius * Math.cos(angle),
    at[1] + y,
    at[2] + radius * Math.sin(angle),
  ];
  const facets = lod === 0 ? Math.max(24, 2 * c.flutes) : lod === 1 ? 14 : 8;
  // A ring strip is CCW viewed from its outer radius. Profiles are continuous
  // across shoulders; there are no coincident cylinders hiding inside one
  // another. LOD changes sector count, not post height or installation pose.
  const ring = (
    name: string,
    role: Role,
    paint: Paint,
    y: number,
    Y: number,
    a: number,
    b: number,
  ) => {
    for (let i = 0; i < facets; i++) {
      const u = (tau * i) / facets,
        v = (tau * (i + 1)) / facets,
        mid = (u + v) / 2;
      k.face(
        name,
        role,
        paint,
        point(u, y, a),
        point(u, Y, b),
        point(v, Y, b),
        point(v, y, a),
        false,
        [Math.cos(mid), 0, Math.sin(mid)],
      );
    }
  };
  ring("stem", "shaft", "inset", h * 1.33, height - h * 1.33, r, r);
  for (const end of [0, 1]) {
    const tag = end ? "upper" : "lower";
    const y = (x: number) => (end ? height - x * h : x * h);
    ring(tag + ".shoe", "shoe", "ink", y(0), y(0.32), R, R);
    ring(tag + ".rim", "ferrule", end ? "warm" : "band", y(0.32), y(0.345), R, R);
    ring(tag + ".drum", "ferrule", "iron", y(0.345), y(0.91), R, R);
    ring(tag + ".taper", "neck", "iron", y(0.91), y(1.01), R, r * 1.29);
    ring(tag + ".neck", "casing", "shade", y(1.01), y(1.24), r * 1.29, r * 1.29);
    ring(tag + ".transition", "neck", "iron", y(1.24), y(1.33), r * 1.29, r);
    for (let i = 0; i < facets; i++) {
      k.face(
        tag + ".plate",
        "shoe",
        "ink",
        point(0, y(0), 0),
        point((tau * i) / facets, y(0), R),
        point((tau * (i + 1)) / facets, y(0), R),
        undefined,
        false,
        [0, end ? 1 : -1, 0],
      );
    }
    if (lod !== 2)
      for (let i = 0; i < c.flutes; i++) {
        const angle = (tau * i) / c.flutes,
          mid = point(angle, y(0.625), R + 0.018);
        const span = 2 * R * Math.sin(Math.PI / c.flutes) * 0.6;
        // The local +X direction is tangential. The chamfered inlay covers
        // only a fraction of each sector, leaving the iron body visible.
        const position = (u: number, v: number): Vec3 => [
          mid[0] - Math.sin(angle) * u * span,
          mid[1] + h * v,
          mid[2] + Math.cos(angle) * u * span,
        ];
        const normal: Vec3 = [Math.cos(angle), 0, Math.sin(angle)],
          name = tag + ".insert." + String(i);
        k.face(
          name,
          "insert",
          "porcelain",
          position(-0.5, -0.199),
          position(0.5, -0.199),
          position(0.5, 0.199),
          position(-0.5, 0.199),
          false,
          normal,
        );
        for (const s of [-1, 1])
          k.face(
            name,
            "insert",
            "porcelain",
            position(-0.5, s * 0.199),
            position(0.5, s * 0.199),
            position(0.34, s * 0.228),
            position(-0.34, s * 0.228),
            false,
            normal,
          );
        if (!lod) {
          k.box(
            tag + ".trace." + String(i),
            "insert",
            "band",
            point(angle, y(0.17), R + 0.009),
            [0.025, 0.235 * h, 0.023],
            angle + Math.PI / 2,
          );
          k.box(
            tag + ".tine." + String(i),
            "insert",
            "pewter",
            point(angle, y(1.13), r * 1.298),
            [0.037, 0.137 * h, 0.027],
            angle + Math.PI / 2,
          );
        }
      }
  }
  // Cylindrical static proxies use the same 12 stations at every detail.
  // Keep the wide bases separate from the narrow clear space at mid-height.
  for (const [a, b, radius] of [
    [0, h, R],
    [h, height - h, r * 1.29],
    [height - h, height, R],
  ] as const) {
    for (let i = 0; i < 12; i++) {
      const u = (tau * i) / 12,
        v = (tau * (i + 1)) / 12,
        A = point(u, a, radius),
        B = point(u, b, radius),
        C = point(v, b, radius),
        D = point(v, a, radius);
      k.contact.push(
        ...A,
        ...B,
        ...C,
        ...A,
        ...C,
        ...D,
        ...point(0, a, 0),
        ...A,
        ...D,
        ...point(0, b, 0),
        ...C,
        ...B,
      );
    }
  }
  const make = (
    port: string,
    pose: LocalPose,
    contract: AttachmentPort["contract"],
  ): AttachmentPort => ({
    id: local(id + "." + port),
    part: local(id),
    contract,
    version: 1,
    required: true,
    tolerance: 0.0001,
    pose,
  });
  const mount = make("foot", origin, parseSymbol("star-wars:hand.deckMount", ""));
  const head = make("head", { ...origin, position: [0, height, 0] }, key("postHead"));
  k.attachments.push(mount, head);
  return { mount, head, pose: { ...origin, position: at } };
}
