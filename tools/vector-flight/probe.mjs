import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";
const args = [process.argv.includes("--buffered") ? "buffered" : "base"];
const out = process.env.OUTPUT_DIR ?? ".";
for (const mode of args) {
  const b = await chromium.launch({
    args: ["--enable-unsafe-swiftshader", "--enable-precise-memory-info"],
  });
  try {
    const page = await b.newPage({ viewport: { width: 900, height: 620 } });
    page.setDefaultTimeout(45_000);
    page.on("requestfailed", (req) => console.log("request error", req.url().slice(0, 85)));
    page.on("worker", (worker) => console.log("worker", worker.url().slice(0, 120)));
    const errors = [];
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message.slice(0, 250));
    });
    page.on("console", (m) => {
      if (m.type() === "error" || m.text().includes("Babylon.js v"))
        console.log(m.text().slice(0, 280));
    });
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
    await page.goto(
      (process.env.ORIGIN ?? "http://127.0.0.1:5173") + "/generation.html?flightProfile=" + mode,
    );
    const cb = (name, label) => page.getByRole("combobox", { name }).selectOption(label);
    const button = (name) => page.getByRole("button", { name, exact: true }).click();
    await cb("Example", { label: "Metropolis" });
    await cb("Extent", "1");
    await cb("Horizon", "5");
    await cb("Geometry", "2");
    await page.getByLabel("Page X").fill("-1");
    await page.getByLabel("Page X").blur();
    const canvas = page.getByLabel("Generated 3D world");
    const start = Date.now();
    await button("Generate");
    await page.waitForFunction(() => document.querySelector("canvas[data-ready=true]"), null, {
      timeout: 85000,
    });
    console.log("READY", mode, Date.now() - start);
    if (
      mode === "buffered" &&
      (await page.getByLabel("Frame presentation").inputValue()) !== "buffered"
    )
      throw Error("Buffered mode unavailable");
    if ((await page.getByLabel("Material quality", { exact: true }).inputValue()) !== "hd")
      throw Error("Unexpected quality tier");
    await page
      .getByRole("button", { name: "Aerial", exact: true })
      .evaluate((button) => button.click());
    await page
      .getByRole("button", { name: "Fly", exact: true })
      .evaluate((button) => button.click());
    await page.waitForFunction(() => document.querySelector('canvas[data-follow="streaming"]'));
    const before = await canvas.evaluate((c) => ({
      ...c.dataset,
      width: c.width,
      height: c.height,
      context: c.getContext("webgl2")?.getContextAttributes(),
    }));
    console.log("ORIGIN", before);
    await page.evaluate(() => {
      const f = window.scenurgyFlight;
      if (!f) throw Error("Flight profiling not enabled");
      f.push("start", { used: performance.memory?.usedJSHeapSize ?? 0 });
      window.sample = true;
      new PerformanceObserver((batch) => {
        for (const row of batch.getEntries())
          f.push("task", { start: row.startTime, ms: row.duration });
      }).observe({ type: "longtask" });
      function sample() {
        if (window.sample) {
          f.push("raf", {});
          requestAnimationFrame(sample);
        }
      }
      requestAnimationFrame(sample);
    });
    const finish = process.env.TRACE ? await (await import("./cdp.mjs")).capture(page) : undefined;
    await page.keyboard.down("Shift");
    await page.keyboard.down("d");
    await page.waitForTimeout(Number(process.env.FLIGHT_MS ?? 33500));
    await page.keyboard.up("d");
    await page.keyboard.up("Shift");
    const { rows, origin } = await page.evaluate(() => {
      window.sample = false;
      const f = window.scenurgyFlight;
      f.push("stop", { used: performance.memory?.usedJSHeapSize ?? 0 });
      return { rows: f.rows, origin: performance.timeOrigin };
    });
    const after = await canvas.evaluate((c) => ({ ...c.dataset }));
    const name = out + "/flight-" + Date.now() + ".json";
    if (finish) writeFileSync(name + ".cdp", JSON.stringify(await finish()));
    writeFileSync(name, JSON.stringify({ mode, before, after, rows, origin, errors }));
    console.log("TRACE", name);
    const { summarize } = await import("./report.mjs");
    console.log(JSON.stringify(summarize(rows)));
    if (errors.length || !rows.some((r) => r.event === "render")) throw Error("Incomplete trace");
  } finally {
    await b.close();
  }
}
