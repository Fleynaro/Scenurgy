import { expect, it } from "vitest";
import {
  compileDirectMechanismRig,
  cyclicMechanismFraction,
  createMechanismState,
  type MechanismPose,
} from "@scenurgy/asset-runtime/mechanisms";
import { type GalleryMesh, type GalleryModel } from "@scenurgy/asset-sdk";
import {
  buildHangarEquipment,
  placeHangarEquipment,
  poseEquipmentContacts,
} from "@scenurgy/star-wars-pack/props/invisible-hand/hangar-equipment";
import gallery from "@scenurgy/star-wars-pack/gallery";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { mechanismAddressKey } from "@scenurgy/asset-sdk/mechanisms";
import { indexGalleryParts } from "../../../apps/client/gallery/semantic-parts";
import { motionFrames } from "../../../apps/client/gallery/interactions/motion-frames";

function pose(view: GalleryModel, kind: string) {
  const manifest = view.mechanisms;
  const frames = motionFrames(view.motionParents, manifest);
  if (!frames || !manifest) throw Error("Missing linked arm");
  const live = createMechanismState(manifest);
  live.setTarget({ id: "shoulder", path: [kind] }, 1, 0);
  live.setTarget({ id: "grip", path: [kind] }, 0, 0);
  const out = new Map<string, MechanismPose>();
  for (const p of live.poses(64)) if (!frames.stage(p)) out.set(p.part, p);
  frames.flush((p) => {
    out.set(p.part, p);
  });
  return out;
}

for (const kind of ["ceiling-arm", "ground-arm"] as const) {
  it.each([0, 1, 2] as const)(
    "carries both " + kind + " fingers on the moving shoulder at LOD %d",
    (lod) => {
      const model = buildHangarEquipment(kind, lod, { scale: 1.2, fork: true, mouth: 0.36 });
      const bound = bindMechanisms(model);
      const poses = pose(bound, kind);
      const shoulder = poses.get(kind + ".boom0.spine");
      const left = poses.get(kind + ".head.leftShoe"),
        right = poses.get(kind + ".head.rightShoe");
      if (!shoulder || !left || !right) throw Error("Missing moving shoulder or shoe");
      expect(Math.abs(shoulder.rotation[0])).toBeCloseTo(Math.sin(Math.PI / 72), 7);
      expect(left.rotation).toEqual(shoulder.rotation);
      expect(right.rotation).toEqual(shoulder.rotation);
      expect(left.translation[0]).toBeCloseTo((1.2 * 0.36) / 2, 7);
      expect(right.translation[0]).toBeCloseTo((-1.2 * 0.36) / 2, 7);
      expect([...poses.keys()].some((k) => k.includes(".bed"))).toBe(false);
    },
  );
  it("binds installed " + kind + " to the actuators it actually builds", async () => {
    const card = gallery.find((c) => c.id === "invisible-hand-" + kind);
    if (!card) throw Error("Missing equipment card");
    const view = bindMechanisms(await card.build({ ...card.presets[0]?.values }));
    const ids = view.mechanisms?.controls.map((c) => c.id);
    expect(ids).toEqual(
      kind === "ground-arm"
        ? ["shoulder", "elbow", "wrist"]
        : ["shoulder", "elbow", "extension", "wrist", "grip"],
    );
  });
}

it("carries the actuator axes and bearings to an independently addressed rotated installation", () => {
  const meshes: GalleryMesh[] = [];
  const equipped = placeHangarEquipment(meshes, 0, "ground-arm", {
    id: "bench",
    at: [2, 0, -6],
    yaw: Math.PI / 2,
  });
  const [control] = bindMechanisms({ ...equipped, meshes, facts: {} }).mechanisms?.controls ?? [];
  expect(control?.path).toEqual(["bench", "ground-arm"]);
  const pin = control?.outputs[0];
  if (pin?.kind !== "hinge") throw Error("Missing base pin");
  expect(pin.axis[2]).toBeCloseTo(-1, 7);
  expect(pin.part).toContain("bench.ground-arm.");
});

it("drives only the impeller through a quarter revolution, with no empty far dial", async () => {
  const card = gallery.find((c) => c.id === "invisible-hand-duct-fan");
  if (!card) throw Error("Missing fan card");
  const { mechanisms } = bindMechanisms(await card.build({ ...card.presets[0]?.values }));
  if (!mechanisms) throw Error("Missing impeller");
  const live = createMechanismState(mechanisms);
  live.setTarget({ id: "phase", path: ["duct-fan"] }, 0.25, 0);
  const poses = live.poses(64);
  expect(poses.length).toBeGreaterThan(2);
  for (const p of poses) {
    expect(p.part).toMatch(/^duct-fan\.(rotor|vane\d+)$/u);
    expect(p.rotation[1]).toBeCloseTo(Math.SQRT1_2, 7);
  }
  expect(buildHangarEquipment("duct-fan", 2).mechanisms).toBeUndefined();
});

it.each(["main-hangar-scene", "ship-layout"])(
  "retains moving mount identity under the whole %s",
  async (kind) => {
    const card = gallery.find((c) => c.id === "invisible-hand-" + kind);
    if (!card) throw Error("Missing mounted card");
    const raw = { ...card.presets[0]?.values, lod: 0, equipment: true };
    const parked = bindMechanisms(await card.build(raw));
    expect(parked.mechanisms?.controls.some((c) => c.id === "shoulder")).not.toBe(true);
    expect(parked.motionParents?.length ?? 0).toBe(0);
    const source = await card.build({ ...raw, equipmentMotion: true });
    const view = bindMechanisms(source);
    // Keep a measured draw budget. Do not explode each bright collar,
    // rib and fastener sharing the same rigid carrier into its own draw.
    const indices = (model: GalleryModel) => model.meshes.reduce((n, m) => n + m.indices.length, 0);
    expect(indices(view)).toBe(indices(parked));
    expect(view.meshes.length).toBeLessThan(parked.meshes.length + 200);
    const arms = view.mechanisms?.controls.filter((c) => c.id === "shoulder") ?? [];
    expect(arms.length).toBeGreaterThan(1);
    const prefix = kind === "ship-layout" ? "hangar.fixture." : "fixture.";
    expect(arms.every((c) => c.outputs.every((o) => o.part.startsWith(prefix)))).toBe(true);
    expect(
      view.motionParents?.some((l) => l.parent.startsWith(prefix) && l.part.startsWith(prefix)),
    ).toBe(true);
    const [a, b] = arms;
    if (!a || !b || !view.mechanisms) throw Error("Missing independent fixtures");
    const rig = compileDirectMechanismRig(view.mechanisms, view.motionParents);
    const moved = rig.sample(new Map([[mechanismAddressKey(a), 1]]));
    const delta = (name: string) => moved.find((p) => p.part === name)?.rotation[3];
    expect(delta(a.outputs[0]?.part ?? "")).toBeCloseTo(Math.cos(Math.PI / 72), 7);
    expect(delta(b.outputs[0]?.part ?? "")).toBeCloseTo(1, 7);
  },
  36000,
);

it("resolves exact per-face owner IDs and colliders through a nested chain without mutating either instance", () => {
  const stock = buildHangarEquipment("ceiling-arm", 0);
  const original = stock.contact.slice();
  const live = bindMechanisms(stock);
  const picks = indexGalleryParts(live.meshes);
  const owners = indexGalleryParts(stock.meshes).byId;
  expect(picks.byId.size).toBe(owners.size);
  let shared = 0;
  for (const [draw, m] of live.meshes.entries()) {
    const ranges = m.surfaces ?? [];
    if (ranges.length > 1 && ranges.some((r) => r.part.includes(".boom1."))) shared++;
    for (const r of ranges) {
      expect(picks.at(draw, r.firstIndex / 3)?.part).toBe(r.part);
      expect(picks.byId.get(r.part)?.triangles).toBe(owners.get(r.part)?.triangles);
    }
  }
  expect(shared).toBeGreaterThan(0);
  if (!live.mechanisms) throw Error("Missing fixture");
  const rig = compileDirectMechanismRig(live.mechanisms, live.motionParents);
  const edited = rig.sample(
    new Map(
      ["shoulder", "elbow", "extension", "wrist"].map((id) => [
        mechanismAddressKey({ id, path: ["ceiling-arm"] }),
        1,
      ]),
    ),
  );
  const tip = edited.find((p) => p.part === "ceiling-arm.head.leftShoe");
  expect(tip?.rotation[0]).toBeCloseTo(-Math.sin(Math.PI / 18), 7);
  const posed = poseEquipmentContacts(stock, edited);
  const index = stock.construction.colliders.findIndex((c) => c.part === "ceiling-arm.head.left");
  if (index < 0) throw Error("Missing contact");
  expect(posed.slice(index * 108, index * 108 + 108)).not.toEqual(
    original.slice(index * 108, index * 108 + 108),
  );
  expect(posed.slice(0, 108)).toEqual(original.slice(0, 108));
  expect(stock.contact).toEqual(original);
  expect(poseEquipmentContacts(stock, rig.sample(new Map()), "", posed)).toEqual(original);
  expect(() => poseEquipmentContacts(stock, edited, "", stock.contact)).toThrow();
  expect(buildHangarEquipment("ceiling-arm", 0, {}, false).mechanisms).toBeUndefined();
  expect(buildHangarEquipment("duct-fan", 0, {}, false).mechanisms).toBeUndefined();
});

it("wraps signed host revolutions and leaves the stationary covers in place", () => {
  const fan = buildHangarEquipment("duct-fan", 0);
  if (!fan.mechanisms) throw Error("Missing fan");
  const rig = compileDirectMechanismRig(fan.mechanisms);
  const sample = (turns: number) =>
    rig.sample(
      new Map([
        [mechanismAddressKey({ id: "phase", path: ["duct-fan"] }), cyclicMechanismFraction(turns)],
      ]),
    );
  expect(sample(-0.25)).toEqual(sample(18.75));
  expect(sample(0)).toEqual(sample(2));
  expect(poseEquipmentContacts(fan, sample(3.232))).toEqual(fan.contact);
});
