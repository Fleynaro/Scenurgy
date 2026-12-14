import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "./render-test";

test("a built human combines motion and expression and keeps both across detail levels", async ({
  page,
}, info) => {
  // Observe real outgoing jobs. A stable canvas or triangle count alone would also
  // pass if every slider edit rebuilt an identical mesh on the existing worker.
  await page.addInitScript(() => {
    Worker.prototype.postMessage = new Proxy(Reflect.get(Worker.prototype, "postMessage"), {
      apply(target, worker: Worker, args: unknown[]) {
        const job = args[0];
        if (job && typeof job === "object" && "kind" in job && job.kind === "build")
          performance.mark("character-build");
        Reflect.apply(target, worker, args);
      },
    });
  });
  const builds = () => page.evaluate(() => performance.getEntriesByName("character-build").length);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  const status = page.locator(".stage-info"),
    canvas = field("3D model");
  const clip = field("Animation clip"),
    progress = field("Animation progress");
  const channels = page.getByRole("region", { name: "Expression channels" }).getByRole("slider");

  /** @returns The measured triangle count after the worker and the shadow pass finish. */
  async function ready() {
    await expect(status).toContainText("triangles", { timeout: 30000 });
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30000 });
    const count = Number(await status.getAttribute("data-triangles"));
    expect(count).toBeGreaterThan(0);
    return count;
  }

  /** @param name - Fixed view and pose for visual review.
   * @returns Digest of a freshly rendered canvas. Slider thumbs and UI overlays are excluded. */
  async function capture(name: string) {
    await ready();
    const pending = page.waitForEvent("download");
    await button("Save PNG").click();
    const path = info.outputPath(name + ".png");
    await (await pending).saveAs(path);
    await info.attach(name, { path, contentType: "image/png" });
    return createHash("sha256")
      .update(await readFile(path))
      .digest("hex");
  }

  await page.goto("/models.html?model=characters%2Fhuman");
  const near = await ready();
  const initialBuilds = await builds();
  await button("Browse 16 presets").click();
  const previews = page.getByRole("group", { name: "Preset previews" });
  await expect(previews.getByRole("button")).toHaveCount(16);
  const archive = previews.getByRole("button", { name: "Archive", exact: true }).locator("img");
  await expect(archive).toHaveJSProperty("complete", true);
  await expect
    .poll(() =>
      archive.evaluate((img: HTMLImageElement) => {
        const { width, height } = img.getBoundingClientRect();
        const tile = img.parentElement?.getBoundingClientRect();
        if (!tile?.height || !tile.width || !img.naturalWidth) return [];
        return [img.naturalWidth / img.naturalHeight, width / tile.width, height / tile.height].map(
          (x) => Math.round(x * 10) / 10,
        );
      }),
    )
    .toEqual([1, 4, 4]);
  await button("Hide previews").click();
  expect(await builds()).toBe(initialBuilds);
  expect(initialBuilds).toBeGreaterThan(0);
  await expect(page.getByLabel("Geometry detail")).toHaveValue("near");
  await expect(field("Live update")).not.toBeChecked();
  const stature = Number(await field("Height value").inputValue());
  await button("Inspect").click();
  const size = await page
    .locator(".model-details dl > div")
    .filter({ hasText: "Width × height × depth" })
    .locator("dd")
    .innerText();
  const [width = 0, height = 0, depth = 0] = size.split(" × ").map(parseFloat);
  // Inspect measures indexed geometry, including footwear and hair above the crown.
  expect(width).toBeGreaterThan(0.3);
  expect(depth).toBeGreaterThan(0.1);
  expect(height).toBeGreaterThan(stature * 0.96);
  expect(height).toBeLessThan(stature * 1.15);

  await button("Animate").click();
  await expect(channels).toHaveCount(52);
  expect(
    await channels.evaluateAll((nodes) =>
      nodes.every(
        (node) =>
          node instanceof HTMLInputElement &&
          node.min === "0" &&
          node.max === "1" &&
          node.valueAsNumber === 0,
      ),
    ),
  ).toBe(true);
  await expect(clip).toHaveValue("");
  const rest = await capture("rest-front");
  await clip.selectOption("wave");
  await expect.poll(async () => Number(await progress.inputValue())).toBeGreaterThan(0);
  await button("Pause animation").click();
  await progress.fill("50");
  expect(await capture("wave-front")).not.toBe(rest);
  await expect(progress).toHaveValue("50");

  await button("Face close-up").click();
  await button("Smile").click();
  const smile = await field("mouthSmileLeft").inputValue();
  expect(Number(smile)).toBeGreaterThan(0);
  await field("Filter expression channels").fill("blink left");
  await expect(channels).toHaveCount(1);
  await field("eyeBlinkLeft").fill("0.57");
  await field("Filter expression channels").fill("");
  await button("Reset pose").click();
  await expect(clip).toHaveValue("");
  await expect(field("eyeBlinkLeft")).toHaveValue("0.57");
  await expect(field("mouthSmileLeft")).toHaveValue(smile);
  const portrait = await capture("smile-portrait");
  await button("Reset expression").click();
  await expect(field("mouthSmileLeft")).toHaveValue("0");
  expect(await capture("neutral-portrait")).not.toBe(portrait);

  // Repeating the previous seek percentage on a different clip must still pause it.
  // React's change tracking can ignore this after an imperatively updated playhead.
  await clip.selectOption("walk");
  await progress.fill("50");
  await expect(button("Play animation")).toBeVisible();
  await button("Blink").click();
  await button("Reset expression").click();
  await expect(clip).toHaveValue("walk");
  await expect(progress).toHaveValue("50");
  await button("Smile").click();
  await field("jawOpen").fill("0.31");
  expect(await builds()).toBe(initialBuilds);

  await button("Parameters").click();
  await page.getByLabel("Geometry detail").selectOption("mid");
  await expect(status).toHaveText("Draft not applied");
  await button("Regenerate").click();
  expect(await ready()).toBeLessThan(near);
  await button("Animate").click();
  await expect(clip).toHaveValue("walk");
  await expect(progress).toHaveValue("50");
  await expect(field("mouthSmileLeft")).toHaveValue(smile);
  await expect(field("jawOpen")).toHaveValue("0.31");
  await expect(channels).toHaveCount(52);

  await page.setViewportSize({ width: 390, height: 844 });
  await field("tongueOut").scrollIntoViewIfNeeded();
  await expect(canvas).toBeInViewport({ ratio: 0.99 });
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: info.outputPath("mid-mobile.png") });
  expect(await builds()).toBe(initialBuilds + 1);

  // Restoring every edited scalar should clear the dirty status without a build.
  await button("Parameters").click();
  // A shared dye still affects stubble after the scalp is shaved. Switching
  // footwear off and back on must preserve its hidden settings.
  const part = await field("Parting position value").inputValue();
  await page.getByRole("combobox", { name: /^Hairstyle/ }).selectOption("bald");
  await expect(status).toHaveText("Draft not applied");
  await expect(field("Parting position value")).toHaveCount(0);
  await expect(field("Hair colour hex")).toBeVisible();
  await page.getByRole("combobox", { name: /^Beard/ }).selectOption("none");
  await expect(field("Hair colour hex")).toHaveCount(0);
  await page.getByRole("combobox", { name: /^Hairstyle/ }).selectOption("swept");
  await page.getByRole("combobox", { name: /^Beard/ }).selectOption("stubble");
  await expect(field("Parting position value")).toHaveValue(part);
  const dye = await field("Footwear colour hex").inputValue();
  await page.getByRole("combobox", { name: /^Footwear/ }).selectOption("none");
  await expect(field("Footwear colour hex")).toHaveCount(0);
  await page.getByRole("combobox", { name: /^Footwear/ }).selectOption("boots");
  await expect(field("Footwear colour hex")).toHaveValue(dye);
  await expect(status).toContainText("triangles");
  expect(await builds()).toBe(initialBuilds + 1);

  // Apply a complete multi-layer look in one worker job. A previous
  // coat's hidden colour must not set the shirt, tie or glove dye.
  const choose = (name: RegExp, value: string) =>
    page.getByRole("combobox", { name }).selectOption(value);
  await expect(field("Tie colour hex")).toHaveCount(0);
  await choose(/^Top/, "suit");
  await expect(field("Shirt under jacket hex")).toBeVisible();
  await choose(/^Neckwear/, "tie");
  await expect(field("Tie colour hex")).toBeVisible();
  await choose(/^Bottom/, "slacks");
  await choose(/^Footwear/, "oxfords");
  await expect(field("Laces and sole hex")).toHaveCount(0);
  await choose(/^Hat/, "fedora");
  await expect(field("Brim width value")).toBeVisible();
  await choose(/^Gloves/, "full");
  await expect(field("Glove colour hex")).toBeVisible();
  await choose(/^Moustache/, "pencil");
  await choose(/^Pattern/, "lightning");
  await choose(/^Paint placement/, "right");
  await expect(field("Accent pigment hex")).toBeVisible();
  expect(await builds()).toBe(initialBuilds + 1);
  await button("Regenerate").click();
  await ready();
  expect(await builds()).toBe(initialBuilds + 2);
  await button("Animate").click();
  await button("Face close-up").click();
  await capture("tailored-painted-portrait");
});
