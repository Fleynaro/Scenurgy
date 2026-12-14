import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { reportEcho } from "../../packages/test-harness/report";

test("real browser initializes PBR, Havok and traced worker; captures and disposes", async ({ page, browser }, testInfo) => {
  const seed = Number(process.env.SCENURGY_FIXTURE_SEED ?? "1729");
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError("Invalid fixture seed");
  if (process.env.SCENURGY_REPRO_BROWSER_VERSION !== undefined) {
    expect(browser.version()).toBe(process.env.SCENURGY_REPRO_BROWSER_VERSION);
  }
  await page.goto("/probe.html?seed=" + String(seed));
  const status = page.getByRole("status", { name: "Foundation status" });
  // Readiness is explicit; the deadline is only a failure bound.
  await expect(status).toHaveText(/Foundation ready|Foundation failed/, { timeout: 45_000 });
  await expect(status).toHaveText("Foundation ready");
  await expect(status).toHaveAttribute("data-trace-id", /^[0-9a-f]{32}$/);
  await expect(status).toHaveAttribute("data-transfer-bytes", "8192");
  // The job completes before the renderer starts. A persistent compute realm
  // must still be available at readiness and owned by the release action.
  expect(page.workers()).toHaveLength(1);
  // Independent Node hash checks the actual browser and worker Web Crypto codec.
  const expectedDigest = createHash("sha256").update(JSON.stringify([
    "scenurgy.seed.v1", String(seed), "foundation/echo", "scenurgy:echo@1", "transport", "reference",
  ])).digest("hex");
  await expect(status).toHaveAttribute("data-seed-digest", expectedDigest);
  const actual = Number(await status.getAttribute("data-echo-seed"));
  const positive = reportEcho({ id: "foundation-browser", seed }, actual);
  const negative = reportEcho({ id: "foundation-negative-control", seed }, seed ^ 1);
  const positivePath = testInfo.outputPath("echo-report.json");
  const negativePath = testInfo.outputPath("negative-control-report.json");
  await writeFile(positivePath, JSON.stringify(positive, null, 2));
  await writeFile(negativePath, JSON.stringify(negative, null, 2));
  await testInfo.attach("echo-report", { path: positivePath, contentType: "application/json" });
  await testInfo.attach("negative-control-report", { path: negativePath, contentType: "application/json" });
  expect(positive.oracle.passed).toBe(true);
  expect(negative.oracle.passed).toBe(false);

  const measure = page.getByRole("button", { name: "Measure probe" });
  const diagnostics = page.getByLabel("Probe diagnostics");
  // The independent analytic contact height is sphere radius + floor surface.
  // Poll actual mesh pose rather than assuming Havok initialization proves collision.
  await expect.poll(async () => {
    await measure.click();
    const raw: unknown = JSON.parse((await diagnostics.textContent()) ?? "{}");
    return typeof raw === "object" && raw !== null && "sphereY" in raw &&
      typeof raw.sphereY === "number" && Math.abs(raw.sphereY - 0.7) < 0.08;
  }, { timeout: 20_000 }).toBe(true);
  // The occupied floor top is analytically at y=0, three metres from the
  // diagnostic origin. An image or a correct-looking ball is not this oracle.
  const sample: unknown = JSON.parse((await diagnostics.textContent()) ?? "{}");
  expect(sample).toMatchObject({ supportRay: { kind: "Hit", granularity: "body", owner: "fixture:floor" } });
  // This horizontal actor clears the floor; a settled sphere must obstruct the swept volume.
  expect(sample).toMatchObject({ solidSweep: { kind: "Blocked", initial: false, owner: "fixture:sphere" } });
  if (typeof sample !== "object" || sample === null || !("supportRay" in sample) ||
      typeof sample.supportRay !== "object" || sample.supportRay === null || !("distance" in sample.supportRay)) {
    throw Error("Missing physical ray evidence");
  }
  expect(sample.supportRay.distance).toBeCloseTo(3, 3);
  const performancePath = testInfo.outputPath("performance.json");
  await writeFile(performancePath, (await diagnostics.textContent()) ?? "");
  await testInfo.attach("performance", { path: performancePath, contentType: "application/json" });

  const canvas = page.getByLabel("Physics and PBR reference scene");
  await expect(canvas).toBeVisible();
  const evidence = {
    schemaVersion: 1,
    assertion: "foundation/Q01/browser",
    fixture: { id: "foundation-browser", seed },
    profile: testInfo.project.name,
    build: {
      gitRevision: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
      lockSha256: createHash("sha256").update(await readFile("package-lock.json")).digest("hex"),
    },
    environment: { platform: process.platform, arch: process.arch, node: process.version,
      browser: browser.version(), viewport: page.viewportSize() },
    observations: { echo: positive, seedDigest: expectedDigest, injectedNegative: negative, performance: JSON.parse(await readFile(performancePath, "utf8")) as unknown },
  };
  const reportPath = testInfo.outputPath("browser-evidence.json");
  await writeFile(reportPath, JSON.stringify(evidence, null, 2));
  await testInfo.attach("browser-evidence", { path: reportPath, contentType: "application/json" });
  const image = await canvas.screenshot({ path: testInfo.outputPath("foundation.png") });
  await testInfo.attach("foundation", { body: image, contentType: "image/png" });
  await page.getByRole("button", { name: "Release probe resources" }).click();
  await expect(status).toHaveText("Resources released");
  await expect(measure).toBeDisabled();
  await expect.poll(() => page.workers().length).toBe(0);
});

// Regression: a malformed request must fail explicitly, not silently choose a seed.
test("rejects non-decimal fixture seed", async ({ page }) => {
  await page.goto("/probe.html?seed=bad");
  await expect(page.getByRole("status", { name: "Foundation status" })).toHaveText("Foundation failed");
});

test("one real compute worker solves a logical request and rejects a conflicting request",async({page})=>{
  await page.goto("/probe.html?logical=1");
  const status=page.getByRole("status",{name:"Foundation status"});
  await expect(status).toHaveText(/Foundation ready|Foundation failed/,{timeout:45_000});
  await expect(status).toHaveText("Foundation ready");
  // The built-in equality binds the second site. A second command carries
  // equality and distinctness together, so it cannot reuse that witness.
  await expect(status).toHaveAttribute("data-logical-binding","site:beta");
  await expect(status).toHaveAttribute("data-logical-span",/^[a-f0-9]{16}$/u);
  await expect(status).toHaveAttribute("data-logical-contradiction","Refuted");
  expect(page.workers()).toHaveLength(1);
  await page.getByRole("button",{name:"Release probe resources"}).click();
  await expect.poll(()=>page.workers().length).toBe(0);
});
test("one real compute worker publishes a supported asset through World.Generate", async ({ page }, testInfo) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.goto("/probe.html?static=1");
  const status = page.getByRole("status", { name: "Foundation status" });
  await expect(status).toHaveText(/Foundation (ready|failed)/, { timeout: 45_000 });
  await expect(status).toHaveText("Foundation ready");
  // The status is reported only after the ordinary query finds the committed
  // entity and the separate raised asset leaves the World revision intact.
  await expect(status).toHaveAttribute("data-static-owner", "fixture:chair");
  await expect(status).toHaveAttribute("data-static-revision", "1");
  await expect(status).toHaveAttribute("data-static-contacts", "4");
  await expect(status).toHaveAttribute("data-static-recipe", /^[a-f0-9]{64}$/u);
  const viewport = page.getByLabel("Committed generated asset");
  const camera = page.getByLabel("World camera");
  const figures: string[] = [];
  for (const view of ["Perspective", "Front", "Back", "Left", "Right"]) {
    await camera.selectOption(view);
    await expect(status).toHaveAttribute("data-static-view", view);
    const name = "world-chair-" + view.toLowerCase();
    const figure = name + ".png";
    figures.push(figure);
    const image = await viewport.screenshot({ path: testInfo.outputPath(figure) });
    await testInfo.attach(name, { body: image, contentType: "image/png" });
  }
  // Inspect a real front triangle around the committed translated seat.
  // A duplicate isolated preview at origin cannot produce the same point.
  await camera.selectOption("Front");
  await expect(status).toHaveAttribute("data-static-view", "Front");
  await viewport.click();
  const report = page.getByLabel("Probe diagnostics");
  await expect(report).toContainText('"part":"seat"');
  const hit: unknown = JSON.parse((await report.textContent()) ?? "null");
  expect(hit).toMatchObject({ point: [expect.closeTo(0.28, 2), expect.closeTo(0.447, 2), expect.closeTo(-0.075, 2)] });
  await page.getByRole("button", { name: "Measure probe" }).click();
  const resources: unknown = JSON.parse((await report.textContent()) ?? "null");
  expect(resources).toMatchObject({ parts: 14, triangles: 8232, finishes: 1 });
  await testInfo.attach("world-chair-report", {
    body: JSON.stringify({
      schemaVersion: 1, seed: 1729, profile: testInfo.project.name,
      owner: await status.getAttribute("data-static-owner"),
      worldRevision: await status.getAttribute("data-static-revision"),
      recipe: await status.getAttribute("data-static-recipe"),
      resources, hit, figures,
    }, null, 2),
    contentType: "application/json",
  });
  expect(page.workers()).toHaveLength(1);
  expect(errors).toEqual([]);
  // Solver and specialist must share one persistent slot. Release owns
  // worker disposal and terminates the renderer for the recovered asset.
  await page.getByRole("button", { name: "Release probe resources" }).click();
  await expect.poll(() => page.workers().length).toBe(0);
});
