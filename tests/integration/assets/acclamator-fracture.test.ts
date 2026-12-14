import { it, expect } from "vitest";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/star-wars-pack/gallery";

const detail = ["near", "mid", "far"] as const;

async function transport(lod: string) {
  const card = cards.find((c) => c.id === "acclamator");
  const preset = card?.presets[0];
  if (!card || !preset) throw Error("Missing Acclamator");
  const m = await card.build(
    checkedGalleryValues(card, { ...preset.values, destructible: true, lod }),
  );
  return { model: m, session: createGalleryDamageSession(m), index: m.meshes.length };
}

type Live = ReturnType<typeof createGalleryDamageSession>;
type Pick = NonNullable<ReturnType<Live["pick"]>>;
function patch(
  ray: (a: number, b: number) => Pick | undefined,
  radius: number,
  accept: (hit: Pick) => boolean,
) {
  // Probe the live projected mesh instead of inferring closure from the
  // presence of a single lining triangle anywhere on the transport.
  let occupied = 0;
  for (let j = -4; j <= 4; j++)
    for (let k = -4; k <= 4; k++) {
      const hit = ray(0.033 * radius * j, 0.033 * radius * k);
      if (hit && accept(hit)) occupied++;
    }
  expect(occupied).toBe(81);
}

it.each(detail)(
  "Acclamator %s: the tapered fin exposes live cable runs, not its opposite skin",
  async (lod) => {
    const { model, session: s, index } = await transport(lod);
    const top = (x = 0, z = 0) => s.pick([x, 300, -335 + z], [0, -1, 0]);
    const bottom = () => s.pick([0, -300, -335], [0, 1, 0]);
    const back = bottom();
    if (back?.part !== "tail") throw Error("Missing lower fin");
    expect(model.fracture?.section?.pitch).toBeCloseTo(4);
    let site = top();
    if (site?.part !== "tail") throw Error("Missing upper fin");
    for (const [force, size] of [
      [0.68, 0.51],
      [0.74, 0.41],
    ] as const) {
      const delta = s.impact(site, force, size);
      patch(top, delta.radius, (h) => h.mesh === index && h.part === "tail");
      const next = top();
      if (!next) throw Error("Missing live section");
      expect(next.distance).toBeGreaterThan(site.distance + 5);
      expect(next.point[1]).toBeGreaterThan(back.point[1] + 20);
      expect(bottom()?.point).toEqual(back.point);
      expect(s.meshes[index]?.flow?.some((v, i) => i % 4 === 3 && v === 6)).toBe(true);
      expect(s.meshes[index]?.opacity ?? 1).toBe(1);
      site = next;
    }
  },
  15000,
);

it.each(detail)(
  "Acclamator %s: stripping a cheek reveals the local island, not the far cheek",
  async (lod) => {
    const { session: s, index } = await transport(lod);
    const cheek = (a = 0, b = 0) => s.pick([-440, 46 + a, -131 + b], [1, 0, 0]);
    const back = () => s.pick([440, 46, -131], [-1, 0, 0]);
    const farSide = back();
    const front = cheek();
    if (!front || !farSide) throw Error("Missing command island");
    const a = s.impact(front, 0.65, 0.85);
    // Near/Mid first shed their applied panel, Far starts on the exposed
    // structural face. In neither case may the ray pass the centreline.
    patch(cheek, a.radius, (h) => h.part === "island" && h.point[0] < -30);
    const next = cheek();
    if (!next) throw Error("Missing foundation");
    const b = s.impact(next, 0.67, 0.56);
    patch(cheek, b.radius, (h) => h.mesh === index && h.point[0] < -16);
    expect(s.meshes[index]?.flow?.some((v, i) => i % 4 === 3 && v === 5)).toBe(true);
    expect(back()?.point).toEqual(farSide.point);
  },
  15000,
);

it.each(detail)(
  "Acclamator %s: no membrane over recessed drive apertures, clear space or glazing",
  async (lod) => {
    const { model, session: s, index } = await transport(lod);
    const port = (sign: number) => s.pick([sign * 61, -34, -540], [0, 0, 1]);
    const glass = () => s.pick([0, 107, 500], [0, 0, -1]);
    const gap = (sign: number) => s.pick([sign * 28, 300, -290], [0, -1, 0]);
    const front = glass();
    expect(front?.part).toBe("bridge.window3");
    const openings = [port(-1), port(1)];
    expect(openings.map((o) => o?.part)).toEqual(["port.drive.lens", "starboard.drive.lens"]);
    expect(gap(-1) ?? gap(1)).toBeUndefined();
    expect(
      model.fracture?.components.filter((c) => c.solid).every((c) => c.coreKind !== "glass"),
    ).toBe(true);
    const fin = (y = 0, z = 0) => s.pick([-440, -23 + y, -300 + z], [1, 0, 0]);
    const first = fin();
    if (!first) throw Error("Missing fin flank");
    const side = s.impact(first, 0.7, 0.41);
    patch(fin, side.radius, (h) => h.mesh === index && h.point[0] < 0);
    const capsule = (x = 0, z = 0) => s.pick([x, 300, -119 + z], [0, -1, 0]);
    const top = capsule();
    if (top?.part !== "bridge") throw Error("Missing command capsule");
    const delta = s.impact(top, 0.82, 0.52);
    patch(capsule, delta.radius, (h) => h.mesh === index && h.part === "bridge");
    expect(glass()?.point).toEqual(front?.point);
    expect(gap(-1) ?? gap(1)).toBeUndefined();
    expect([port(-1)?.point, port(1)?.point]).toEqual(openings.map((o) => o?.point));
  },
  15000,
);
