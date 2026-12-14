import { expect, it } from "vitest";
import home, { buildHomeware } from "@scenurgy/indoor-props-pack/home";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { first, interval } from "./live-geometry";

const lods = [0, 1, 2] as const;
type Level = (typeof lods)[number];

/** @param id - A real installed card. @returns Its build and native recipe. */
function item(id: string) {
  const entry = home.find((b) => b.id === id);
  if (!entry) throw Error("Missing " + id);
  return entry;
}
/** @param id - Installed card. @param detail - Requested representation.
 * @param settings - Held-out fittings, with deliberately nonuniform depth.
 * @returns The actual partition and its instance-owned retained controller. */
async function setup(id: string, detail: Level, settings: Record<string, number> = {}) {
  const b = item(id);
  const model = bindMechanisms(
    await b.build({ ...b.presets[0]?.values, detail, scale: 130, depth: 79, ...settings }),
  );
  const manifest = model.mechanisms;
  validateMechanismManifest(manifest);
  const control = manifest.controls[0];
  if (!control || manifest.controls.length !== 1)
    throw Error("Expected a single articulated assembly");
  return { model, control, state: createMechanismState(manifest) };
}

it.each(lods)(
  "unseats vessel covers, presents the hollow interior and parks on the worktop, LOD %d",
  async (lod) => {
    for (const id of ["kettle", "teapot"]) {
      const kettle = id === "kettle";
      const { model, control, state } = await setup(
        id,
        lod,
        kettle ? { footHeight: 22, dock: 36, bailGauge: 0 } : { rings: 4 },
      );
      const x = 0.039,
        z = 0.006;
      expect(first(model, state.poses(0), 1, x, z)).toBe("lid");
      state.setTarget(control, 1, 0);
      const lift = state.poses(10).find((p) => p.part === "lid")?.translation;
      expect(lift?.[1]).toBeGreaterThan(0.006);
      expect(lift?.[2]).toBe(0);
      const end = state.poses(68);
      expect(first(model, end, 1, x, z)).toBe(kettle ? "shell" : "pot");
      const [lo] = interval(model, "lid", end, 1);
      expect(lo).toBeCloseTo(0, 6);
      const dz = end.find((p) => p.part === "lid")?.translation[2] ?? 0;
      expect(dz).toBeLessThan(-0.15);
      expect(first(model, end, 1, x, z + dz)).toBe("lid");
      const body = interval(model, kettle ? "shell" : "pot", end, 2);
      expect(interval(model, "lid", end, 2)[1]).toBeLessThan(body[0]);
      for (const p of end) expect(p.translation[2]).toBe(dz);
      state.setTarget(control, 0, 69);
      expect(first(model, state.poses(140), 1, x, z)).toBe("lid");
    }
  },
);
it.each(lods)(
  "lifts all fitted chest trims without shifting front hardware or the base, LOD %d",
  async (lod) => {
    for (const straps of [0, 4]) {
      const { model, control, state } = await setup("tabletop-chest", lod, {
        straps,
        span: 227,
        foot: 25,
        height: 151,
      });
      expect(first(model, state.poses(0), 1, 0.004, 0.009)).toBe("lid");
      state.setTarget(control, 1, 0);
      const end = state.poses(50);
      expect(first(model, end, 1, 0.004, 0.009)).toBe("coffer");
      expect(end).toHaveLength(4 + straps);
      expect(interval(model, "lid", end, 2)[1]).toBeLessThan(-0.1);
      expect(interval(model, "clasp", end)).toEqual(interval(model, "clasp", []));
      expect(interval(model, "coffer", end, 1)[1]).toBeCloseTo(0.0442, 6);
    }
  },
);
it.each(lods)(
  "compresses the pump from its actual collar and parks an uncapped tube clear, LOD %d",
  async (lod) => {
    const pump = await setup("soap-dispenser", lod, {
      plunger: 38,
      collar: 12,
      drop: 20,
      radius: 64,
      neck: 65,
      reach: 38,
    });
    pump.state.setTarget(pump.control, 1, 0);
    const capTop = interval(pump.model, "cap", [], 1)[1];
    for (const t of [0, 6, 14]) {
      const pose = pump.state.poses(t);
      const [lo, hi] = interval(pump.model, "stem", pose, 1);
      const [a, b] = interval(pump.model, "pump", pose, 1);
      expect(lo).toBeCloseTo(capTop, 6);
      expect(hi).toBeCloseTo((a + b) / 2, 6);
      expect(a).toBeGreaterThan(capTop);
      expect(interval(pump.model, "opening", pose, 1)[0]).toBeGreaterThan(
        interval(pump.model, "bottle", [], 1)[1],
      );
    }
    const { model, state, control } = await setup("toothpaste-tube", lod, {
      cap: 39,
      bands: 4,
      ribs: 21,
    });
    const cap = interval(model, "cap", [], 1)[1];
    state.setTarget(control, 1, 0);
    expect(interval(model, "shoulder", state.poses(12), 1)[0]).toBeGreaterThan(cap);
    const parked = state.poses(48);
    expect(interval(model, "shoulder", parked, 1)[0]).toBeCloseTo(0, 6);
    expect(interval(model, "crimp", parked)[0]).toBeGreaterThan(interval(model, "cap", parked)[1]);
    expect(first(model, parked, 1, 0.002, 0.003)).toBe("cap");
    expect(parked.every((p) => !p.part.startsWith("knurl.") && p.part !== "cap")).toBe(true);
  },
);
it.each(lods)(
  "keeps all hangers seated at the cloth edges throughout compression, LOD %d",
  async (lod) => {
    const { model, state, control } = await setup("curtain", lod, {
      width: 531,
      gather: 0,
      pull: 0,
      loops: 16,
      tie: 0,
    });
    state.setTarget(control, 1, 0);
    for (const t of [0, 37, 85]) {
      const pose = state.poses(t);
      const [l, r] = interval(model, "cloth", pose);
      expect(l).toBeCloseTo((-0.531 * 1.3) / 2, 6);
      const pitch = (r - l) / 15;
      expect(pitch).toBeGreaterThan(0.014 * 1.3);
      for (let i = 0; i < 16; i++) {
        const [a, b] = interval(model, "ring." + String(i), pose);
        expect((a + b) / 2).toBeCloseTo(l + i * pitch, 6);
        const tab = interval(model, "tab." + String(i), pose);
        expect((tab[0] + tab[1]) / 2).toBeCloseTo(l + i * pitch, 6);
      }
      expect(interval(model, "rod", pose)).toEqual(interval(model, "rod", []));
      if (t === 85) expect(pitch).toBeCloseTo(0.015 * 1.3, 6);
    }
  },
);
it.each(lods)("turns a very broad hourglass over above the support plane, LOD %d", async (lod) => {
  const { model, control, state } = await setup("hourglass", lod, {
    radius: 93,
    height: 137,
    shaft: 8,
    columns: 7,
  });
  state.setTarget(control, 1, 0);
  for (let t = 0; t <= 76; t += 4) {
    const pose = state.poses(t);
    for (const plate of ["bottom", "top"]) {
      const y = interval(model, plate, pose, 1)[0];
      expect(y).toBeGreaterThan(-1e-7);
      if (t > 0 && t < 76) expect(y).toBeGreaterThan(0.001);
    }
  }
  expect(first(model, state.poses(76), 1, 0.006, 0.005)).toBe("bottom");
  expect(interval(model, "top", state.poses(76), 1)[0]).toBeCloseTo(0, 6);
});
it.each([
  "kettle",
  "teapot",
  "tabletop-chest",
  "toothpaste-tube",
  "soap-dispenser",
  "curtain",
  "hourglass",
  "candlestick",
  "incense-holder",
  "bucket",
  "stockpot",
  "salt-shaker",
])(
  "keeps all native %s recipes static while the Gallery accepts every LOD and restores exactly",
  async (id) => {
    const card = item(id);
    for (const { values } of card.presets)
      for (const detail of lods) {
        const native = buildHomeware(id, values, detail).model;
        expect(native).not.toHaveProperty("mechanisms");
        expect(native).not.toHaveProperty("lightControls");
        const m = bindMechanisms(await card.build({ ...values, detail }));
        if (id === "candlestick" || id === "incense-holder") {
          expect(!!m.lightControls?.length).toBe(!!(values.wax ?? values.stick));
          continue;
        }
        if (id === "stockpot" && !values.dome) {
          expect(m.mechanisms).toBeUndefined();
          continue;
        }
        const controls = m.mechanisms;
        validateMechanismManifest(controls);
        const state = createMechanismState(controls);
        const initial = state.poses(0);
        for (const c of controls.controls) state.setTarget(c, c.initial === 1 ? 0 : 1, 0);
        expect(state.poses(110)).not.toEqual(initial);
        for (const c of controls.controls) state.setTarget(c, c.initial, 111);
        expect(state.poses(240)).toEqual(initial);
      }
  },
);

it.each(lods)(
  "only lifts fitted pot and shaker covers including all dispensing inserts, LOD %d",
  async (lod) => {
    const noLid = item("stockpot");
    expect(
      (await noLid.build({ ...noLid.presets[0]?.values, dome: 0, detail: lod })).mechanisms,
    ).toBeUndefined();
    for (const pot of [true, false]) {
      const { model, state, control } = pot
        ? await setup("stockpot", lod, { belly: 21, dome: 1, radius: 90 })
        : await setup("salt-shaker", lod, { holes: 12, rib: 4 });
      const id = pot ? "cover" : "cap",
        body = pot ? "vessel" : "body";
      const x = 0.005,
        z = 0.004;
      expect(first(model, state.poses(0), 1, x, z)).toBe(id);
      state.setTarget(control, 1, 0);
      const end = state.poses(70);
      expect(first(model, end, 1, x, z)).toBe(body);
      expect(interval(model, id, end, 1)[0]).toBeCloseTo(0, 6);
      expect(interval(model, id, end, 2)[1]).toBeLessThan(interval(model, body, end, 2)[0]);
      expect(end).toHaveLength(pot ? 3 : 15);
      expect(end.every((p) => p.translation[2] === end[0]?.translation[2])).toBe(true);
    }
  },
);

it.each(lods)(
  "rotates the bail about its seated pins even with extreme depth and pre-fold, LOD %d",
  async (lod) => {
    for (const depth of [65, 140]) {
      const { model, state, control } = await setup("bucket", lod, {
        angle: 65,
        bail: 104,
        wire: 8,
        grip: 22,
        depth,
        height: 360,
        radius: 211,
      });
      const initial = state.poses(0);
      state.setTarget(control, 0, 0);
      const up = state.poses(50);
      state.setTarget(control, 1, 51);
      const folded = state.poses(110);
      expect(folded).toHaveLength(2);
      expect(interval(model, "grip", up, 1)[0]).toBeGreaterThan(interval(model, "lip", [], 1)[1]);
      expect(interval(model, "grip", folded, 2)[1]).toBeLessThan(interval(model, "lip", [], 2)[0]);
      expect(interval(model, "pivot.1", folded)).toEqual(interval(model, "pivot.1", []));
      state.setTarget(control, control.initial, 111);
      expect(state.poses(170)).toEqual(initial);
    }
  },
);
