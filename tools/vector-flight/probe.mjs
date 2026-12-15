import { chromium } from "@playwright/test";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
const args = [process.argv.includes("--buffered") ? "buffered" : "base"];
const handoffs = process.argv.includes("--handoffs=4")
  ? 4
  : process.argv.includes("--handoffs")
    ? 2
    : 0;
const warm = process.argv.includes("--warm");
const peakHeap = process.argv.includes("--peak-heap");
if (warm && args[0] !== "buffered") throw Error("Forecast trials require --buffered.");
if (handoffs && args[0] !== "buffered") throw Error("Measured blits require --buffered.");
const out = process.env.OUTPUT_DIR ?? ".";
for (const mode of args) {
  const b = await chromium.launch({
    args: [
      ...(!peakHeap ? ["--renderer-process-limit=1"] : []),
      "--disable-extensions",
      "--enable-unsafe-swiftshader",
      "--enable-precise-memory-info",
    ],
    ...(peakHeap && { ignoreDefaultArgs: ["--disable-dev-shm-usage"] }),
  });
  try {
    // Identify the renderer without creating a second WebGL context beside the world.
    const system = peakHeap ? await b.newBrowserCDPSession() : undefined;
    const gpu = system ? (await system.send("SystemInfo.getInfo")).gpu : undefined;
    await system?.detach();
    const renderer = gpu?.auxAttributes?.glRenderer ?? gpu?.devices?.[0]?.deviceString;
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
      (process.env.ORIGIN ?? "http://127.0.0.1:5173") +
        "/generation.html?flightProfile=" +
        mode +
        (warm ? "&flightWarm=1" : ""),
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
    await page.evaluate((peakHeap) => {
      const f = window.scenurgyFlight;
      if (!f) throw Error("Flight profiling not enabled");
      f.push("start", { used: performance.memory?.usedJSHeapSize ?? 0 });
      window.sample = true;
      new PerformanceObserver((batch) => {
        for (const row of batch.getEntries())
          f.push("task", { start: row.startTime, ms: row.duration });
      }).observe({ type: "longtask" });
      let lastHeap = -Infinity;
      function sample(stamp) {
        if (window.sample) {
          f.push("raf", {});
          if (peakHeap && stamp - lastHeap >= 100) {
            lastHeap = stamp;
            const used = performance.memory?.usedJSHeapSize;
            if (Number.isFinite(used) && used > 0) f.push("heap", { used });
          }
          requestAnimationFrame(sample);
        }
      }
      requestAnimationFrame(sample);
    }, peakHeap);
    const finish = process.env.TRACE ? await (await import("./cdp.mjs")).capture(page) : undefined;
    await page.keyboard.down("Shift");
    await page.keyboard.down("d");
    let endpoint;
    if (handoffs) {
      // End on the requested completed swap, not after an arbitrary timer.
      // The successor may already be loading. Capture after timing only.
      const capture = await page.waitForFunction(
        (count) => {
          const profile = window.scenurgyFlight;
          const commit = profile.rows.filter((r) => r.event === "commit")[count - 1];
          if (!commit || !profile.rows.some((r) => r.event === "blit" && r.epoch === commit.epoch))
            return false;
          window.sample = false;
          profile.push("stop", { used: performance.memory?.usedJSHeapSize ?? 0 });
          const rows = profile.rows.slice();
          const canvas = document.querySelector("canvas[data-follow]");
          if (!canvas || !canvas.clientWidth || !canvas.clientHeight)
            throw Error("Expected the visible flight canvas");
          // dataset.eye may already describe the NEXT camera submitted on this
          // tick. Only the signalled frame has been copied into this canvas.
          const copied = rows.find((r) => r.event === "render" && r.epoch === commit.epoch);
          if (!copied?.eye) throw Error("No recorded pose for the copied frame");
          return {
            rows,
            origin: performance.timeOrigin,
            after: { ...canvas.dataset },
            copied: {
              eye: copied.eye,
              epoch: commit.epoch,
              page: [commit.x, commit.z],
              width: canvas.width,
              height: canvas.height,
            },
            image: canvas.toDataURL("image/png"),
          };
        },
        handoffs,
        { timeout: handoffs === 4 ? 100000 : 65000 },
      );
      endpoint = await capture.jsonValue();
      await capture.dispose();
    } else await page.waitForTimeout(Number(process.env.FLIGHT_MS ?? 33500));
    await page.keyboard.up("d");
    await page.keyboard.up("Shift");
    const { rows, origin } =
      endpoint ??
      (await page.evaluate(() => {
        window.sample = false;
        const f = window.scenurgyFlight;
        f.push("stop", { used: performance.memory?.usedJSHeapSize ?? 0 });
        return { rows: f.rows, origin: performance.timeOrigin };
      }));
    const after = endpoint?.after ?? (await canvas.evaluate((c) => ({ ...c.dataset })));
    const name = out + "/flight-" + Date.now() + ".json";
    let pngSha256;
    if (endpoint) {
      const image = endpoint.image;
      const data = Buffer.from(image.split(",")[1], "base64");
      pngSha256 = createHash("sha256").update(data).digest("hex");
      console.log("COPIED FRAME", endpoint.copied, pngSha256);
      if (process.env.SNAPSHOT) writeFileSync(name + ".png", data);
    }
    if (finish) writeFileSync(name + ".cdp", JSON.stringify(await finish()));
    writeFileSync(
      name,
      JSON.stringify({
        mode,
        warm,
        renderer,
        chromium: b.version(),
        before,
        after,
        rows,
        origin,
        errors,
        copied: endpoint?.copied,
        pngSha256,
      }),
    );
    console.log("TRACE", name);
    const { summarize } = await import("./report.mjs");
    console.log(JSON.stringify(summarize(rows)));
    if (errors.length || !rows.some((r) => r.event === "render")) throw Error("Incomplete trace");
  } finally {
    await b.close();
  }
}
