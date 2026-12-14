import { fileURLToPath } from "node:url";
import { test, expect } from "@playwright/test";
import { build } from "vite";
import type { SkyReview } from "./atmosphere-review-scene";

/** Observe the actual optical provider with a known ground ruler. No gallery
 * path, shader substitution, or debug route is included in the player. */
test("canopy lights the PBR ground through a complete day at every real LOD", async ({
  page,
}, info) => {
  const entry = fileURLToPath(new URL("./atmosphere-review-scene.ts", import.meta.url));
  const production = info.project.name === "chromium-production";
  const script = production ? "/__atmosphere.js" : "/@fs/" + entry;
  if (production) {
    const result = await build({
      configFile: false,
      logLevel: "error",
      build: {
        write: false,
        minify: false,
        target: "es2022",
        lib: { entry, formats: ["es"], fileName: "sky" },
        rollupOptions: { output: { inlineDynamicImports: true } },
      },
    });
    let module: string | undefined;
    for (const bundle of Array.isArray(result) ? result : [result]) {
      if ("output" in bundle)
        for (const item of bundle.output) {
          if (item.type === "chunk" && item.isEntry) module = item.code;
        }
    }
    if (module === undefined) throw new Error("Missing atmosphere test module");
    const body = module;
    await page.route("**/__atmosphere.js", (route) =>
      route.fulfill({ contentType: "text/javascript", body }),
    );
  }
  await page.route("**/__atmosphere", (route) =>
    route.fulfill({
      contentType: "text/html",
      body:
        '<!doctype html><style>*{margin:0}canvas{display:block;width:700px;height:440px}</style><canvas></canvas><script type="module" src="' +
        script +
        '"></script>',
    }),
  );
  await page.goto("/__atmosphere");
  await page.waitForFunction(() => typeof window.skyReview !== "undefined");
  type Input = Parameters<SkyReview["review"]>[0];
  const render = (options: Input) => page.evaluate((o) => window.skyReview.review(o), options);
  const views: Record<string, Omit<Input, "level">> = {
    east: { settings: { hour: 6.12, latitude: 0, declination: 0, cover: 0.38 }, yaw: Math.PI / 2 },
    west: { settings: { hour: 15, cover: 0.48 }, yaw: -Math.PI / 2 },
    north: { settings: { hour: 11, clouds: "cirrus", cover: 0.57 }, yaw: 0 },
    south: { settings: { hour: 10, clouds: "storm", cover: 0.8 }, yaw: Math.PI },
    night: {
      settings: { hour: 0, phase: 0.5, latitude: 35, declination: 12, cover: 0 },
      yaw: Math.PI,
      elevation: 0.751,
    },
    dusk: {
      settings: { hour: 18.43, latitude: 14, declination: 15, clouds: "mixed", cover: 0.5 },
      yaw: -1.22,
    },
    fog: { settings: { hour: 8, visibility: 120 }, yaw: 2.2 },
    stratus: { settings: { hour: 12, clouds: "stratus", cover: 0.62 }, yaw: 2.6 },
    cumulus: { settings: { hour: 12, clouds: "cumulus", cover: 0.55 }, yaw: 2.3 },
    moon: {
      settings: { hour: 2, phase: 0.36, latitude: 0, declination: 0, cover: 0, moonDiameter: 4 },
      yaw: -Math.PI / 2,
      elevation: 0.168,
    },
  };
  const report = [];
  for (const level of [0, 1, 2] as const) {
    for (const [name, view] of Object.entries(views)) {
      const stats = await render({ ...view, level });
      expect(stats.error).toBe(0);
      expect(stats.draws).toEqual(expect.arrayContaining([6, [3456, 864, 192][level]]));
      expect(stats.draws).toHaveLength(2);
      expect(stats.pickables).toBe(1);
      expect(stats.lights).toBe(3);
      expect(stats.bands).toBe([6, 4, 3][level]);
      if (name === "night") {
        expect(stats.mean).toBeLessThan(50);
        expect(stats.sun).toBe(0);
        expect(stats.peak).toBeGreaterThan(480);
      }
      if (name === "west") expect(stats.mean).toBeGreaterThan(130);
      const file = name + "-" + String(level) + ".png";
      const png = await page.locator("canvas").screenshot({ path: info.outputPath(file) });
      await info.attach(file, { body: png, contentType: "image/png" });
      report.push({ name, level, ...stats });
    }
  }
  // A complete low storm bank must occult a sun or moon just as it does
  // a higher source. Changing only the emitting disk diameter must have
  // no effect below it, but must affect the exposed disk from above.
  // Equinox at latitude zero makes the eastern altitude exactly 15°/hour.
  const limb = [];
  for (const [level, altitude, north, scale, base, seed, lunar] of [
    [0, 1.87, 13, 143, 734, 7513, false],
    [1, 4.61, -52, 729, 963, 179, true],
    [2, 8.85, 113, 3851, 1617, 3397, false],
  ] as const) {
    const disk = async (height: number, diameter: number) => {
      const frame = await render({
        level,
        seed,
        height,
        x: -371,
        z: 411,
        yaw: ((90 + north) * Math.PI) / 180,
        elevation: (altitude * Math.PI) / 180,
        settings: {
          latitude: 0,
          declination: 0,
          north,
          hour: (lunar ? 18 : 6) + altitude / 15,
          phase: 0.5,
          clouds: "storm",
          cover: 1,
          cloudScale: scale,
          cloudBase: base,
          [lunar ? "moonDiameter" : "sunDiameter"]: diameter,
        },
      });
      expect(frame.error).toBe(0);
      return { pixels: frame.signature, density: frame.density };
    };
    const low = await disk(14, 0.5),
      lowWide = await disk(14, 2.2);
    const file = "storm-limb-" + String(level) + ".png";
    const png = await page.locator("canvas").screenshot({ path: info.outputPath(file) });
    await info.attach(file, { body: png, contentType: "image/png" });
    // Crossing the layer itself must not temporarily reveal the disk.
    // Affected native fog and sky must also agree on the dense interval.
    const inside = await disk(base, 0.5),
      insideWide = await disk(base, 2.2);
    const high = await disk(base + 340, 0.5),
      highWide = await disk(base + 340, 2.2);
    limb.push({
      level,
      altitude,
      north,
      scale,
      base,
      seed,
      lunar,
      low,
      lowWide,
      inside,
      insideWide,
      high,
      highWide,
    });
  }
  await info.attach("sky-occultation.json", {
    body: JSON.stringify(limb),
    contentType: "application/json",
  });
  for (const ray of limb) {
    expect(ray.high.pixels).not.toBe(ray.highWide.pixels);
    expect(ray.low).toEqual(ray.lowWide);
    expect(ray.inside).toEqual(ray.insideWide);
    expect(ray.inside.density).toBeGreaterThan(ray.low.density);
    expect(ray.high.density).toBeCloseTo(ray.low.density, 9);
  }
  // Elevation 45° on the equator at equinox. First quarter at 21h is
  // in the west; full and last quarter at 03h are west and east. Rotating
  // map north and the observer together should not move the lunar markings.
  const lunar = async (phase: number, north: number, seed: number, level: 0 | 1 | 2) => {
    const frame = await render({
      level,
      seed,
      elevation: Math.PI / 4,
      yaw: (phase === 0.75 ? Math.PI / 2 : -Math.PI / 2) + (north * Math.PI) / 180,
      fov: 0.28,
      settings: {
        hour: phase === 0.25 ? 21 : 3,
        latitude: 0,
        declination: 0,
        north,
        phase,
        moonDiameter: 6,
        cover: 0,
        stars: 0,
      },
    });
    expect(frame.error).toBe(0);
    const patch = await page.evaluate(() => window.skyReview.lunarPatch());
    const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
    const centre = mean(patch);
    const metrics = {
      phase,
      north,
      seed,
      level,
      centre,
      bottom: mean(patch.slice(0, 1600)),
      top: mean(patch.slice(-1600)),
      clipped: patch.filter((v) => v >= 254).length,
      deviation: Math.sqrt(mean(patch.map((v) => (v - centre) ** 2))),
    };
    return { patch, metrics };
  };
  const full = await lunar(0.5, 0, 9217, 0);
  const turned = await lunar(0.5, 131, 9217, 2);
  const other = await lunar(0.5, 0, 173, 0);
  const first = await lunar(0.25, -43, 9217, 1);
  const last = await lunar(0.75, 106, 9217, 2);
  const difference = (other: number[]) =>
    full.patch.reduce((total, v, i) => total + Math.abs(v - Number(other[i])), 0) /
    full.patch.length;
  const lunarReport = {
    disks: [full, turned, other, first, last].map((s) => s.metrics),
    rotation: difference(turned.patch),
    newSeed: difference(other.patch),
  };
  await info.attach("moon-detail.json", {
    body: JSON.stringify(lunarReport),
    contentType: "application/json",
  });
  for (const face of [full, turned, other]) {
    expect(face.metrics.centre).toBeGreaterThan(155);
    expect(face.metrics.clipped).toBeLessThan(64);
    expect(face.metrics.deviation).toBeGreaterThan(7);
  }
  expect(lunarReport.rotation).toBeLessThan(0.7);
  expect(lunarReport.newSeed).toBeGreaterThan(6);
  for (const half of [first, last]) {
    expect(half.metrics.top).toBeLessThan(55);
    expect(half.metrics.bottom).toBeGreaterThan(95);
  }
  // A high view removes the ground from the framebuffer; shifting origin
  // instead of camera must preserve every sky pixel even on a signed tile.
  const shot: Input = { settings: { hour: 10, clouds: "mixed" }, yaw: 0, elevation: 0.9, level: 1 };
  const actual = await render({ ...shot, z: -128 });
  expect((await render({ ...shot, origin: [0, 0, -128] })).signature).toBe(actual.signature);
  expect((await render({ ...shot, seed: 47, z: -128 })).signature).not.toBe(actual.signature);
  const finite = await render({ ...shot, radius: 150 });
  expect(finite.linear).toBe(true);
  expect(finite.start).toBeCloseTo(Math.hypot(93, 14), 4);
  expect(finite.end).toBeCloseTo(Math.hypot(150, 14), 4);
  // When crossing through a signed origin, both the angular field and
  // native extinction use absolute altitude. Dense mist beats a looser
  // streaming radius, even if the local eye is 14 m above its own origin.
  const layer: Input = {
    ...shot,
    settings: { clouds: "storm", cover: 1, cloudBase: 1277, visibility: 5900 },
    radius: 150,
  };
  const entered = await render({ ...layer, height: 1277 });
  const rebased = await render({ ...layer, origin: [0, 1263, 0] });
  expect(entered.linear).toBe(false);
  expect(rebased.signature).toBe(entered.signature);
  expect(rebased.density).toBe(entered.density);
  const dense = await render({ ...shot, radius: 150, settings: { visibility: 80 } });
  expect(dense.linear).toBe(false);
  expect(dense.density).toBeGreaterThan(actual.density);
  expect(entered.density).toBeGreaterThan(dense.density);
  const edit = await page.evaluate(() => window.skyReview.edit());
  expect(edit.rejected).toBe(true);
  expect(edit.night).toBe(0);
  expect(edit.noon).toBeGreaterThan(0);
  expect(edit.meshes).toBe(2);
  const order = await page.evaluate(() => window.skyReview.queue());
  // The ground and late wall fill depth first. A clear far plane can now
  // reject hidden sky fragments before expensive cloud/lunar shading.
  expect(order.error).toBe(0);
  expect(order.draws).toEqual([6, 54, 864, 24]);
  expect(order.witness).toEqual({ depth: true, write: false, blend: false });
  expect(order.wall).toEqual([0, 255, 0, 255]);
  expect(order.glass[0]).toBeGreaterThan(120);
  expect(order.glass[2]).toBeLessThan(150);
  expect(order.air[2]).toBeGreaterThan(160);
  const boundary = await page.evaluate(() => window.skyReview.horizon());
  expect(boundary.error).toBe(0);
  expect(boundary.foot).toEqual(boundary.crown);
  expect(boundary.foot[0]).toBeGreaterThan(0);
  expect(boundary.foot[0]).toBeLessThan(boundary.edge[0] ?? 0);
  for (const [i, channel] of boundary.fog.entries())
    expect(Math.abs((boundary.edge[i] ?? -255) - channel)).toBeLessThanOrEqual(1);
  expect(boundary.restored).toEqual(boundary.centre);
  expect(boundary.returned).toEqual(boundary.edge);
  expect(boundary.guarded).toEqual(boundary.restored);
  expect(boundary.distant).toEqual(boundary.edge);
  expect(boundary.signed).toEqual(boundary.edge);
  // Match the actual sky and a surface faded to weather at sunset.
  // The warm sunward band above that transition must remain visible.
  for (const [i, channel] of boundary.duskGround.entries())
    expect(Math.abs((boundary.duskAir[i] ?? -255) - channel)).toBeLessThanOrEqual(1);
  expect(boundary.duskGlow[0]).toBeGreaterThan((boundary.duskAir[0] ?? 0) + 25);
  const wind = await page.evaluate(() => window.skyReview.wind());
  expect(wind.error).toBe(0);
  expect(wind.advected).not.toBe(wind.initial);
  expect(wind.still).toBe(wind.advected);
  expect(wind.gust).toBe(wind.advected);
  expect(wind.ordinary).toBe(wind.advected);
  // This lease was installed with the dense visibility override, not
  // the generic pack value. Restore the admitted profile and actual sky.
  expect(wind.restored).toMatchObject({ visibility: 80, daySeconds: 0, cloudResponse: 0 });
  expect(wind.replay).toBe(wind.initial);
  const workload = await page.evaluate(() => window.skyReview.adapt());
  expect(workload.first.bands).toBe(4);
  expect(workload.slow.bands).toBe(2);
  expect(workload.slow.signature).not.toBe(workload.first.signature);
  expect(workload.slow.draws).toEqual(workload.first.draws);
  expect(workload.slow.error).toBe(0);
  expect(workload.recovered).toEqual(workload.first);
  const finishes = await page.evaluate(() => window.skyReview.finishes());
  await info.attach("finish-stability.json", {
    body: JSON.stringify(finishes),
    contentType: "application/json",
  });
  expect(finishes.error).toBe(0);
  expect(finishes.distinct).toBe(5);
  expect(finishes.previewStone).toBe(finishes.projectedStone);
  expect(finishes.samples).toHaveLength(16);
  for (const trial of finishes.samples) {
    expect(trial.restored.peak).toBe(0);
    for (const rebase of [trial.positive, trial.negative, trial.diagonal]) {
      expect(rebase.mean).toBeLessThan(0.05);
      expect(rebase.peak).toBeLessThanOrEqual(4);
    }
    expect(trial.unrelated.mean).toBeGreaterThan(0.3);
  }
  const soil = await page.evaluate(() => window.skyReview.soil());
  await info.attach("soil-response.json", {
    body: JSON.stringify(soil),
    contentType: "application/json",
  });
  expect(soil.error).toBe(0);
  expect(soil.results).toHaveLength(4);
  for (const trial of soil.results) {
    expect(trial.returned.peak).toBe(0);
    expect(trial.shifted.mean).toBeLessThan(0.05);
    expect(trial.shifted.peak).toBeLessThanOrEqual(4);
    expect(trial.remote.mean).toBeGreaterThan(2);
    expect(trial.structure.mean).toBeGreaterThan(1);
    expect(trial.wetResponse.mean).toBeGreaterThan(0.4);
    expect(trial.snowResponse.mean).toBeGreaterThan(0.8);
    expect(trial.filtered.peak).toBe(0);
  }
  expect(soil.snow).toHaveLength(2);
  for (const view of soil.snow) {
    expect(view.collar.clipped).toBeGreaterThan(0.25);
    expect(view.frost.clipped).toBeLessThan(0.03);
    expect(view.frost.mean).toBeGreaterThan(190);
    expect(view.frost.deviation).toBeGreaterThan(1);
    expect(view.shifted.mean).toBeLessThan(0.05);
    expect(view.shifted.peak).toBeLessThanOrEqual(4);
  }
  expect(soil.profiles).toHaveLength(2);
  expect(soil.oblique).toHaveLength(2);
  for (const view of soil.oblique) {
    expect(view.rebase.mean).toBeLessThan(0.05);
    expect(view.rebase.peak).toBeLessThanOrEqual(4);
    expect(view.returned.peak).toBe(0);
  }
  for (const profile of soil.profiles) {
    // At this middle distance the shared 1.6m layer is resolved while
    // the full-only six-centimetre field should no longer contribute.
    expect(profile.near.mean).toBeGreaterThan(0.5);
    expect(profile.far.mean).toBeLessThan(0.02);
  }
  const water = await page.evaluate(() => window.skyReview.water());
  await info.attach("water-return.json", {
    body: JSON.stringify(water),
    contentType: "application/json",
  });
  expect(water.error).toBe(0);
  const [dry, wet] = water.results;
  if (!dry || !wet) throw Error("Missing paired control");
  expect(wet.textures).toBe(dry.textures);
  expect(wet.draws).toEqual(dry.draws);
  expect(wet.draws).toHaveLength(2);
  expect(wet.day.red).toBeGreaterThan(dry.day.red + 15);
  expect(Math.abs(wet.steep.red - dry.steep.red)).toBeLessThan(10);
  expect(wet.day.spread).toBeGreaterThan(dry.day.spread + 6);
  expect(wet.windy.contrast).toBeGreaterThan(wet.calm.contrast * 1.5);
  expect(dry.windy).toEqual(dry.calm);
  expect(wet.dawn.red).toBeGreaterThan(dry.dawn.red + 12);
  expect(wet.day.blue).toBeGreaterThan(wet.storm.blue + 8);
  expect(wet.storm.blue).toBeGreaterThan(wet.night.blue + 20);
  expect(wet.hidden).toEqual(dry.hidden);
  expect(dry.moving).toEqual(dry.day);
  expect(wet.moving.digest).not.toBe(wet.day.digest);
  expect(wet.replay).toEqual(wet.day);
  const beams = await page.evaluate(() => window.skyReview.beams());
  await info.attach("cloud-light-response.json", {
    body: JSON.stringify(beams),
    contentType: "application/json",
  });
  expect(beams.error).toBe(0);
  const open = beams.records.filter((r) => r.disk > 750);
  const bank = beams.records.filter((r) => r.disk < 700);
  expect(open.length).toBeGreaterThan(1);
  expect(bank.length).toBeGreaterThan(1);
  const average = (group: typeof open, key: "direct" | "ground") =>
    group.reduce((n, r) => n + r[key], 0) / group.length;
  expect(average(open, "direct")).toBeGreaterThan(average(bank, "direct") + 0.6);
  expect(average(open, "ground")).toBeGreaterThan(average(bank, "ground") + 20);
  const rays = await page.evaluate(() => window.skyReview.stellar());
  await info.attach("stellar-apertures.json", {
    body: JSON.stringify(rays),
    contentType: "application/json",
  });
  expect(rays).toHaveLength(45);
  for (const seed of new Set(rays.map((r) => r.seed))) {
    const group = rays.filter((r) => r.seed === seed);
    const peak = group.map((r) => Number(r.centre[4]));
    expect(Math.max(...peak) - Math.min(...peak)).toBeLessThanOrEqual(4);
    for (const level of [0, 1, 2]) {
      const sweep = group.filter((r) => r.level === level);
      expect(sweep).toHaveLength(5);
      expect(sweep.at(-1)).toEqual(sweep[0]);
    }
  }
  for (const { dark, centre, quarter, corner, adjacent } of rays) {
    // The source stays on the optical axis as either FOV or sensor height
    // changes. A one-pixel tilt must move the same lobe, not leave an echo.
    const base = Number(dark[4]),
      top = Number(centre[4]);
    expect(top).toBeGreaterThan(base + 45);
    expect(Math.max(...centre)).toBe(top);
    expect(Number(quarter[4])).toBeGreaterThan(base + 0.7 * (top - base));
    expect(Math.abs(Math.max(...adjacent) - top)).toBeLessThanOrEqual(4);
    expect(Number(adjacent[4])).toBeLessThan(base + 0.42 * (top - base));
    // At a pixel corner all four neighbours must still see it. Compare
    // integrated star energy in linear light, not gamma-coded PNG bytes.
    expect(corner.filter((v) => v > base + 0.35 * (top - base))).toHaveLength(4);
    const energy = (patch: number[]) =>
      patch.reduce(
        (sum, v, k) =>
          sum + Math.max(0, Math.pow(v / 255, 2.2) - Math.pow(Number(dark[k]) / 255, 2.2)),
        0,
      );
    const light = [centre, quarter, corner].map(energy);
    expect(Math.max(...light) / Math.min(...light)).toBeLessThan(1.6);
  }
  const compass = await page.evaluate(() => window.skyReview.compass());
  await info.attach("stellar-compass.json", {
    body: JSON.stringify(compass),
    contentType: "application/json",
  });
  expect(compass).toHaveLength(7);
  expect(compass.filter((r) => r.marker)).toHaveLength(1);
  expect(compass.filter((r) => r.zenith)).toHaveLength(1);
  for (const { marker, poses } of compass) {
    const initial = poses[0];
    if (!initial) throw Error("Missing reference compass pose");
    expect(poses).toHaveLength(6);
    expect(poses.at(-1)).toEqual(initial);
    // A geographic coordinate change must not shift the catalogue relative
    // to the moon. Test both signs and the equivalent ±180° endpoints.
    for (const { peak, dark } of poses) {
      expect(peak - dark.centre).toBeGreaterThan(90);
      expect(Math.abs(peak - initial.peak)).toBeLessThanOrEqual(3);
      if (marker) {
        expect(dark.area).toBeGreaterThan(120);
        expect(Math.hypot(dark.x, dark.y)).toBeGreaterThan(12);
        expect(Math.hypot(dark.x - initial.dark.x, dark.y - initial.dark.y)).toBeLessThan(0.2);
      }
    }
  }
  expect(await page.evaluate(() => window.skyReview.close())).toEqual({
    meshes: 1,
    lights: 0,
    fog: 0,
    textures: 0,
  });
  await info.attach("sky-observations.json", {
    body: JSON.stringify(report),
    contentType: "application/json",
  });
});
