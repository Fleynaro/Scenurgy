import { chromium } from "@playwright/test";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { observe } from "./observe.mjs";

const variant = process.argv[2],
  out = process.env.OUTPUT_DIR ?? ".";
if (!["A", "B"].includes(variant)) throw Error("Choose A (stock) or B (atomic)");
const scenario = {
  name: process.env.EXAMPLE ?? "Hillside homes",
  x: process.env.PAGE_X ?? "-2",
  z: process.env.PAGE_Z ?? "0",
  lod: process.env.GEOMETRY ?? "1",
  horizon: process.env.HORIZON ?? "0",
  radius: process.env.EXTENT ?? "0",
  count: 4,
};
const b = await chromium.launch({
  args: ["--disable-extensions", "--enable-unsafe-swiftshader", "--enable-precise-memory-info"],
  ignoreDefaultArgs: ["--disable-dev-shm-usage"],
});
try {
  const system = await b.newBrowserCDPSession();
  const gpu = (await system.send("SystemInfo.getInfo")).gpu;
  const renderer = gpu?.auxAttributes?.glRenderer ?? gpu?.devices?.[0]?.deviceString;
  // Capture Chromium's process roles before the PSS window. A subprocess
  // may change its Linux process title. Never assume all six are browsers.
  const labels = {};
  async function roles() {
    const { processInfo } = await system.send("SystemInfo.getProcessInfo");
    for (const { id, type } of processInfo) labels[id] = type.toLowerCase();
    writeFileSync(out + "/roles.json", JSON.stringify(labels));
  }

  const page = await b.newPage({ viewport: { width: 900, height: 620 } });
  const errors = [];
  page.on("pageerror", (e) => {
    console.log("APP ERROR", e.message.slice(0, 240));
    errors.push(e.message);
  });
  page.on("console", (m) => {
    if (m.text().startsWith("urban-window")) console.log(m.text());
    if (m.type() === "error") {
      console.log(m.text().slice(0, 280));
      errors.push(m.text().slice(0, 280));
    }
  });
  await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.addInitScript(observe, { atomic: variant === "B", count: scenario.count });
  const origin = process.env.ORIGIN ?? "http://127.0.0.1:5173";
  await page.goto(origin + "/generation.html?urbanBench=1");
  const cb = (name, value) => page.getByRole("combobox", { name }).selectOption(value);
  const button = (name) => page.getByRole("button", { name, exact: true });
  await cb("Example", { label: scenario.name });
  await cb("Extent", scenario.radius);
  await cb("Horizon", scenario.horizon);
  await cb("Geometry", scenario.lod);
  for (const [axis, n] of [
    ["X", scenario.x],
    ["Z", scenario.z],
  ]) {
    const field = page.getByLabel("Page " + axis);
    await field.fill(n);
    await field.blur();
  }
  const canvas = page.getByLabel("Generated 3D world");
  const gen = Date.now();
  await button("Generate").click();
  const ready = await page.waitForFunction(
    () => {
      if (document.querySelector("canvas[data-ready=true]")) return "ok";
      return document.querySelector('[role="alert"]')?.textContent || false;
    },
    null,
    { timeout: 105000 },
  );
  const status = await ready.jsonValue();
  if (status !== "ok") throw Error(status);
  const startup = Date.now() - gen;
  await roles();
  console.log("READY urban", startup);
  if ((await page.getByLabel("Material quality", { exact: true }).inputValue()) !== "hd")
    throw Error("Not HD");
  await button("Aerial").evaluate((b) => b.click());
  await button("Fly").evaluate((b) => b.click());
  await page.waitForFunction(() => document.querySelector('canvas[data-follow="streaming"]'));
  const before = await canvas.evaluate((c) => ({ ...c.dataset, width: c.width, height: c.height }));
  if (before.page !== scenario.x + ":" + scenario.z) throw Error("Unmatched origin " + before.page);
  if (!(await canvas.evaluate((c) => c === document.activeElement)))
    throw Error("Fly did not focus the input canvas");
  console.log("START urban", before.page, before.instances, before.packetBytes);
  await page.evaluate(() => window.scenurgyUrbanBench.start());
  await page.keyboard.down("Shift");
  await page.keyboard.down("d");
  const savePartial = async () => {
    const partial = await page.evaluate(() => ({
      state: { ...document.querySelector("canvas[data-follow]")?.dataset },
      rows: window.scenurgyUrbanBench.rows.filter((r) => r.name !== "tick"),
      faults: window.scenurgyUrbanBench.faults,
    }));
    writeFileSync(out + "/incomplete.json", JSON.stringify(partial));
  };
  const result = await page
    .waitForFunction(
      () => {
        const trace = window.scenurgyUrbanBench;
        if (trace.faults.length) return trace.faults[0];
        const alert = document.querySelector('[role="alert"]')?.textContent;
        return alert || (trace.done ? "ok" : false);
      },
      null,
      { timeout: 147000 },
    )
    .catch(async (error) => {
      await savePartial();
      throw error;
    });
  const end = await result.jsonValue();
  console.log("FENCES urban", end);
  await roles();
  await system.detach();
  await page.keyboard.up("d");
  await page.keyboard.up("Shift");
  if (end !== "ok") {
    await savePartial();
    throw Error(end);
  }
  const { rows, faults, orbitFrames } = await page.evaluate(() => {
    const { rows, faults, orbitFrames } = window.scenurgyUrbanBench;
    return { rows, faults, orbitFrames };
  });
  if (faults.length) throw Error(faults[0]);
  // Read back only AFTER the timed run. This is a fresh fixed-pose view
  // from the same lease, not a claim to capture compositor scanout timing.
  await button("Aerial").evaluate((b) => b.click());
  await page.waitForFunction((n) => window.scenurgyUrbanBench.orbitFrames >= n + 2, orbitFrames, {
    timeout: 30000,
  });
  const final = await canvas.evaluate((c) => ({
    page: c.dataset.page,
    width: c.width,
    height: c.height,
    image: c.toDataURL("image/png"),
  }));
  const image = Buffer.from(final.image.split(",")[1], "base64");
  const { page: last, width, height } = final;
  const png = createHash("sha256").update(image).digest("hex");
  writeFileSync(out + "/end.png", image);
  writeFileSync(
    out + "/flight.json",
    JSON.stringify({
      variant,
      scenario,
      startup,
      chromium: b.version(),
      renderer,
      before,
      rows,
      errors,
      last,
      width,
      height,
      png,
    }),
  );
  console.log("CLOSED", last, png);
  if (errors.length) throw Error("Unexpected browser errors");
} finally {
  await b.close();
}
