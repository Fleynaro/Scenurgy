import type { AssetConstruction } from "@scenurgy/asset-sdk";
import type { GalleryJoint } from "@scenurgy/asset-sdk/gallery-provider";
import type { Assembly } from "../construction/assembly";
import { add, sample, type V } from "../construction/frame";
import type { Values } from "../construction/inputs";
import { controls, industrialControls, swingControl } from "./controls";
import { castFence, castGateway, castGatewayJoints, type IndustrialFence } from "./precast";
import { register } from "../construction/provider";
import { layout } from "./layout";

type Settings = Values<typeof controls>;

/** An upright pier owns the corner regardless of how many rails terminate
 * there. The end contacts remain valid even if the whole bay is damaged. */
class FenceBuilder {
  readonly controls = controls;
  /** Use the native surveyed datum, not a guessed hinge at the post centre.
   * This projection drives both Models and an opt-in rigid receiver; the
   * signed static survey and its attachment ports remain unchanged. */
  joints(p: Settings, stock: AssetConstruction): readonly GalleryJoint[] {
    if (!p.gate) return [];
    const pivot = stock.attachments.find(({ id }) => id === "mount.hinge")?.pose.position;
    if (!pivot) return [];
    const count = layout(p.survey, p.bays, p.pitch, p.rise, p.corner).length;
    const group = "gate." + String(Math.round(p.gateAt * (count - 2)));
    return [
      {
        path: [group],
        id: swingControl,
        label: "Gate swing (center is closed)",
        initial: (p.opening + 95) / 190,
        durationTicks: 100,
        fixed: ["0", "1", "tab.0", "tab.1"].map((id) => group + ".hinge." + id),
        motions: [
          {
            root: "assembly." + group,
            kind: "hinge",
            pivot,
            axis: [0, -1, 0],
            radians: (190 * Math.PI) / 180,
          },
        ],
      },
    ];
  }
  /** @param w - Local survey assembly. @param p - Admitted controls. */
  compose(w: Assembly, p: Settings) {
    const points = layout(p.survey, p.bays, p.pitch, p.rise, p.corner);
    const target = p.gate ? Math.round(p.gateAt * (points.length - 2)) : -1;
    for (const [i, o] of points.entries()) {
      const id = "pier." + String(i),
        r = p.post / 2,
        h = p.height;
      const next = points[i + 1],
        prev = points[i - 1];
      const at = (y: number): V => add(o, [0, y, 0]);
      const facing = next
        ? Math.atan2(next[2] - o[2], next[0] - o[0])
        : prev
          ? Math.atan2(o[2] - prev[2], o[0] - prev[0])
          : 0;
      w.foot(id, o);
      w.datum(id, at(h), facing);
      // The base and collar deliberately overlap the shaft; the wider base
      // absorbs small contact errors and carries the same datum at all LODs.
      w.rod(id, "post", "shaft", p.postStock, o, at(h), r, { angle: facing }, p.postRound);
      w.rod(
        id,
        "base",
        "shoe",
        p.postStock,
        o,
        at(h * 0.092),
        r * 1.22,
        { angle: facing, taper: 0.91, last: 1 },
        p.postRound,
      );
      if (p.capRise > 0) {
        w.rod(
          id,
          "cap",
          "roof",
          p.postStock,
          at(h),
          at(h + p.capRise),
          r * 1.24,
          { angle: facing, taper: 0.13 },
          p.postRound,
        );
        w.rod(
          id,
          "collar",
          "rim",
          p.postStock,
          at(h - 0.042),
          at(h),
          r * 1.25,
          { angle: facing, last: 1 },
          p.postRound,
        );
        if (p.trimRings)
          w.rod(
            id,
            "band",
            "edge",
            "trim",
            at(h - 0.057),
            at(h - 0.042),
            r * 1.08,
            { angle: facing, last: 0 },
            p.postRound,
          );
      }
      if (next) this.bay(w, p, o, next, i, i === target);
      if (!prev || !next) w.datum(!prev ? "start" : "end", o, facing + (!prev ? Math.PI : 0));
    }
  }
  /** @param w - Local job. @param p - Checked recipe. @param left - First
   * foot. @param right - Second foot. @param index - Bay ordinal. @param gate -
   * Swing the leaf about the first jamb. Rotation applies to every component,
   * not the posts; the original vertical increment is conserved under yaw. */
  protected bay(w: Assembly, p: Settings, left: V, right: V, index: number, gate: boolean) {
    const group = (gate ? "gate." : "panel.") + String(index);
    const length = Math.hypot(right[0] - left[0], right[2] - left[2]);
    const heading = Math.atan2(right[2] - left[2], right[0] - left[0]),
      grade = (right[1] - left[1]) / length;
    const angle = heading + (gate ? (p.opening * Math.PI) / 180 : 0),
      dir: V = [Math.cos(angle), grade, Math.sin(angle)],
      out: V = [-Math.sin(angle), 0, Math.cos(angle)];
    // The swing pivot lies beyond the post footprint. Fixed rails instead
    // enter their post a little so even a round shaft has material to receive them.
    const inset = p.post * (gate ? 0.68 : 0.38),
      width = length - 2 * inset;
    const origin = add(left, [Math.cos(heading), grade, Math.sin(heading)], inset);
    const point = (x: number, y: number, z = 0): V =>
      add(add(add(origin, dir, x), [0, y, 0]), out, z);
    const h = p.height;
    // A gate never carries masonry across the opening. At full plinth the
    // wall alone closes the bay and no invisible bars are reported.
    const wall = gate ? 0 : p.plinth * h;
    if (wall > 0) {
      const depth = p.post * 0.8;
      const base = point(width / 2, wall / 2);
      w.box(group, "mortar", "bed", "joint", base, [width, wall, depth * 0.89], { angle, grade });
      const step = wall / p.courses,
        stride = width / p.blocks;
      for (let r = 0; r < p.courses; r++) {
        const odd = r % 2 !== 0;
        // Running bond: split peripheral units into halves on odd courses
        // instead of stretching or painting mortar on a flat plane.
        for (let j = 0; j < p.blocks + (odd ? 1 : 0); j++) {
          const start = Math.max(0, j - (odd ? 0.5 : 0)) * stride,
            stop = Math.min(width, (j + (odd ? 0.5 : 1)) * stride);
          const id = String(r) + "." + String(j);
          const recess = 1 - 0.05 * sample(p.seed, group + ".bed." + id);
          w.box(
            group,
            "block",
            id,
            "stone",
            point((start + stop) / 2, step * (r + 0.5)),
            [(stop - start) * 0.964, step * 0.91, depth * recess],
            { angle, grade, last: 1 },
          );
        }
      }
      w.box(
        group,
        "coping",
        "ledge",
        "stone",
        point(width / 2, wall * 0.977),
        [width, wall * 0.046, depth * 1.15],
        { angle, grade },
      );
    }
    if (!gate && p.plinth === 1) return;
    const free = h - wall;
    const rail = Math.min(p.railSize, (free * 0.54) / p.rails, width * 0.1, p.post * 0.68);
    const bottom = wall + free * 0.19,
      top = wall + free * 0.78;
    const halfDepth = Math.min(rail * 0.45, p.post * 0.18);
    for (let i = 0; i < p.rails; i++) {
      const y = p.rails === 1 ? bottom : bottom + ((top - bottom) * i) / (p.rails - 1);
      w.box(
        group,
        "rail",
        String(i),
        p.railStock,
        point(width / 2, y),
        [width, rail, halfDepth * 2],
        { angle, grade },
      );
    }
    const margin = gate ? rail : 0;
    if (gate) {
      for (const [side, x] of [
        ["pivot", rail / 2],
        ["catch", width - rail / 2],
      ] as const)
        w.box(
          group,
          "stile",
          side,
          p.railStock,
          point(x, free * 0.495),
          [rail, free * 0.84, 2 * halfDepth],
          { angle, grade },
        );
      for (const [i, y] of [bottom, top].entries()) {
        w.rod(
          group,
          "hinge",
          String(i),
          "trim",
          point(0, y - rail),
          point(0, y + rail),
          rail * 0.65,
        );
        // Connect the barrel back into the pier on the *fixed* axis.
        w.box(
          group,
          "hinge",
          "tab." + String(i),
          "metal",
          add(origin, [(-Math.cos(heading) * inset) / 2, y, (-Math.sin(heading) * inset) / 2]),
          [inset, rail, halfDepth * 1.6],
          { angle: heading },
        );
      }
      w.box(
        group,
        "handle",
        "grip",
        "trim",
        point(width - rail / 2, h * 0.5, halfDepth + 0.02),
        [rail * 0.68, h * 0.105, 0.05],
        { angle, last: 1 },
      );
      w.datum("hinge", origin, heading);
      w.datum("latch", point(width, h * 0.5), angle);
    }
    if (p.braces || gate) {
      const end = gate ? top : p.rails === 1 ? bottom : top;
      if (end > bottom)
        w.rod(
          group,
          "brace",
          "diagonal",
          p.railStock,
          point(margin, bottom, -halfDepth),
          point(width - margin, end, -halfDepth),
          [rail * 0.37, halfDepth * 0.56],
          {},
          false,
        );
    }
    const step = (width - margin * 2) / Math.max(1, p.pickets);
    for (let j = 0; j < p.pickets; j++) {
      const id = String(j),
        address = group + ".picket." + id;
      const risk = sample(p.seed, address + ".loss");
      if (risk < p.damage * 0.47) continue;
      const broken = risk < p.damage;
      const t = (j + 0.5) / p.pickets,
        x = margin + t * (width - 2 * margin);
      // Endpoints have zero rise. Parabolic camber and addressed wear remain
      // invariant when the caller changes glazing or ornament on a neighbour.
      const noise = (sample(p.seed, address + ".grain") - 0.5) * 0.32 * p.variation;
      const height = free * (broken ? 0.29 + 0.28 * risk : 0.9 + p.arch * 4 * t * (1 - t) + noise);
      const foot = wall + free * 0.06,
        y = wall + height;
      const gap = halfDepth * 1.65;
      const thick = halfDepth * 1.4;
      const bar = step * p.fill;
      w.box(
        group,
        "picket",
        id,
        p.picketStock,
        point(x, (foot + y) / 2, gap),
        [bar, y - foot, thick],
        { angle, grade },
      );
      if (p.pointed > 0 && !broken) {
        const projection = Math.min(p.pointed, free * 0.26);
        w.box(
          group,
          "finial",
          id,
          p.picketStock,
          point(x, y + projection / 2, gap),
          [bar, projection, thick],
          { angle, grade, taper: 0.08, last: 1 },
        );
      }
      if (p.trimRings && !broken) {
        w.box(
          group,
          "band",
          id,
          "trim",
          point(x, y - rail * 0.43, gap),
          [bar * 1.1, rail * 0.36, thick * 1.3],
          { angle, grade, last: 0 },
        );
      }
    }
    if (p.rails < 2) return;
    // Four straight pieces form a real open diamond. Its upper/lower points
    // sit at rail height; the aperture is not a dark texture on a solid sheet.
    for (let j = 0; j < p.medallions; j++) {
      const x = margin + ((j + 0.5) * (width - margin * 2)) / p.medallions,
        r = Math.min(((width - margin * 2) * 0.42) / p.medallions, free * 0.2);
      const xy = [
        point(x, bottom),
        point(x + r, (bottom + top) / 2),
        point(x, top),
        point(x - r, (bottom + top) / 2),
      ];
      for (const [k, a] of xy.entries()) {
        const b = xy[(k + 1) % 4];
        if (b)
          w.rod(
            group,
            "medallion",
            String(j) + "." + String(k),
            "trim",
            a,
            b,
            Math.min(r * 0.15, halfDepth * 0.64),
            { last: 1 },
          );
      }
    }
  }
}

/** The additive edition retains the original fence, survey and wicket.
 * The solid and ornamental parts are built by the selected native recipe. */
class ModernFenceBuilder extends FenceBuilder {
  override readonly controls = industrialControls;
  override compose(w: Assembly, p: IndustrialFence) {
    if (p.gatewayMode !== "none") {
      castGateway(w, p);
    } else if (p.panelPattern === "standard") {
      super.compose(w, p);
    } else {
      castFence(w, p, (a, b, i) => this.bay(w, p, a, b, i, true));
    }
  }
  override joints(p: IndustrialFence, stock: AssetConstruction): readonly GalleryJoint[] {
    return p.gatewayMode === "none" ? super.joints(p, stock) : castGatewayJoints(p, stock);
  }
}

const fenceCard = {
  id: "fence",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  name: "Fences, walls & gates",
  category: "Boundaries",
  kg: 180,
  description: "Follow surveyed corners, mix running bond, rails, pickets and a swinging gate.",
  presets: [
    ["Manor ironwork", "Stone footings, open metalwork and brass diamonds.", {}],
    [
      "Sun-bleached paddock",
      "Bare timber rails, uneven grade and a return.",
      {
        postStock: "wood",
        railStock: "wood",
        plinth: 0,
        pickets: 0,
        rails: 3,
        braces: true,
        capRise: 0,
        trimRings: false,
        medallions: 0,
        rise: 0.18,
        corner: -42,
        wear: 0.79,
        wood: 0x9f8566,
      },
    ],
    [
      "Garden wicket",
      "Painted scalloped boards and a real swing opening.",
      {
        postStock: "wood",
        railStock: "wood",
        picketStock: "wood",
        gate: true,
        opening: 68,
        plinth: 0,
        wood: 0xe4e2c7,
        arch: -0.16,
        fill: 0.78,
        trimRings: false,
        medallions: 0,
        height: 1.16,
      },
    ],
    [
      "Broken palisade",
      "Chipped, missing and pointed timber over a worn rail.",
      {
        postStock: "wood",
        railStock: "wood",
        picketStock: "wood",
        pickets: 15,
        pointed: 0.24,
        plinth: 0,
        variation: 0.95,
        fill: 0.89,
        damage: 0.62,
        medallions: 0,
        trimRings: false,
        wear: 0.96,
        height: 1.83,
      },
    ],
    [
      "Cloister wall",
      "Full-height bonded stone with a gated interruption.",
      {
        gate: true,
        opening: 35,
        plinth: 1,
        courses: 6,
        post: 0.32,
        height: 1.92,
        medallions: 3,
        railStock: "wood",
        picketStock: "wood",
        fill: 0.9,
        stone: 0xb2a18f,
      },
    ],
    [
      "Civic promenade",
      "Short round pylons and staggered blue metal rails.",
      {
        postStock: "metal",
        postRound: true,
        rails: 4,
        pickets: 0,
        plinth: 0.15,
        medallions: 0,
        capRise: 0.03,
        height: 1.09,
        metal: 0x246889,
        trim: 0xe3e4d7,
        corner: 90,
      },
    ],
    [
      "Court of gold",
      "Flared goldwork, high arched crowns and paired courses.",
      {
        post: 0.25,
        height: 2.04,
        arch: 0.25,
        medallions: 5,
        pickets: 9,
        pointed: 0.2,
        postRound: true,
        trim: 0xffbf42,
        railSize: 0.08,
      },
    ],
    [
      "Ridge enclosure",
      "Surveyed positions; different grades meet at shared posts.",
      {
        survey: "[[-3,0,0],[-1,0.27,0],[1,0.05,0.5],[2,0.6,2]]",
        gate: true,
        opening: -64,
        arch: -0.08,
        plinth: 0.4,
        courses: 4,
        postStock: "wood",
        picketStock: "wood",
        fill: 0.53,
      },
    ],
  ],
} as const;

export default register(new FenceBuilder(), fenceCard);
export const currentFence = register(new ModernFenceBuilder(), {
  ...fenceCard,
  // The retained 8-tile contact sheet does not show the extra geometry.
  // Models uses live presets until a real regenerated contact sheet is admitted.
  sheet: undefined,
  description: "Surveyed fences, precast concrete factory panels, and independently fitted pedestrian or vehicle gates.",
  presets: [
    ...fenceCard.presets,
    ["Industrial precast perimeter", "Reinforced concrete rhythm: four rows of actual faceted moulding between upright piers.",
      { panelPattern: "precast-rhombus", bays: 3, pitch: 2.85, height: 2.23, post: 0.22,
        capRise: 0.04, concrete: 0xa7aaa6, panelThickness: 0.13, wear: 0.46 }],
    ["Renewed service boundary", "Smooth precast inserts on a surveyed grade and a separate old metal wicket.",
      { panelPattern: "precast-flat", bays: 4, pitch: 2.5, height: 2.04, post: 0.21,
        capRise: 0.04, rise: 0.15, gate: true, opening: 62, concrete: 0xb2b2a9 }],
    ["Factory vehicle gateway", "Two steel leaves swing into the works. No central post or hidden slab across the road.",
      { gatewayMode: "vehicle", gatewayWidth: 7.6, opening: 90, height: 2.12,
        post: 0.30, capRise: 0.04, concrete: 0xa0a29d, metal: 0x5b665e }],
  ],
});
