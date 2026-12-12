import { expect, test } from "@playwright/test";
import type { MotionRequest } from "@scenurgy/asset-sdk";

// Match the storyboard runner's opt-in for minimal Linux containers.
// Leave Chromium's default input stack intact on all other hosts.
test.beforeEach(async ({ page }) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
});

test("Asset Browser composes timed layers, seeks, edits, rejects and exports requirements", async ({
  page,
}, info) => {
  const failures: string[] = [];
  page.on("pageerror", (e) => failures.push(e.message));
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  const cursor = field("Motion timeline");
  await page.goto("/models.html");
  await page.getByRole("link", { name: "Animations" }).click();
  await expect(cursor).toBeVisible({ timeout: 30000 });
  await expect(field("3D model")).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  expect(await field("Motion preset").locator("option").count()).toBeGreaterThanOrEqual(40);
  await field("Search motion presets").fill("promenade");
  await field("Motion preset").selectOption("promenade");
  await button("Zoom timeline in").click();
  expect(await page.locator(".time-rail").evaluate((element) => element.style.width)).toBe("200%");
  await button("Marker punchline").click();
  await expect(cursor).toHaveValue("2.15");
  await button("Forward one second").click();
  await button("Previous frame").click();
  expect(Number(await cursor.inputValue())).toBeCloseTo(3.15 - 1 / 30, 4);
  await button("Stop motion").click();
  await expect(cursor).toHaveValue("0");
  await field("Motion speed").selectOption("0.5");
  await button("Play motion").click();
  await expect.poll(async () => Number(await cursor.inputValue())).toBeGreaterThan(0);
  await button("Pause motion").click();
  await button("Zoom timeline out").click();
  await page.screenshot({ path: info.outputPath("editor.png") });
  await page.getByText("Compose movements", { exact: true }).click();
  await field("Combine with").selectOption("promenade");
  await button("Append").click();
  await expect(cursor).toHaveAttribute("max", "8");
  await expect(button("Marker L1.punchline")).toHaveCount(1);
  await button("Add style layer").click();
  await page.locator("summary").filter({ hasText: "Track parameters" }).click();
  await field("Confidence").fill("0.72");
  await field("Confidence").press("Enter");
  await expect(field("Confidence")).toHaveValue("0.72");
  await button("Undo edit").click();
  await expect(field("Confidence")).toHaveValue("0.5");
  await page.getByText("Requirements JSON", { exact: true }).click();
  const original = await field("Motion requirements").inputValue();
  await field("Motion requirements").fill('{"tracks":[]}');
  await button("Apply JSON").click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(cursor).toHaveAttribute("max", "8");
  await button("Revert text").click();
  await expect(field("Motion requirements")).toHaveValue(original);
  const file = page.waitForEvent("download");
  await button("Export JSON").click();
  const result = await file;
  const path = await result.path();
  await field("Motion preset").selectOption("promenade");
  await expect(cursor).toHaveAttribute("max", "4");
  await field("Motion file").setInputFiles(path);
  await expect(cursor).toHaveAttribute("max", "8");
  const restored = JSON.parse(await field("Motion requirements").inputValue()) as MotionRequest;
  expect(restored.tracks.at(-1)?.kind).toBe("style");
  await button("Face close-up").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(cursor).toBeInViewport();
  await page.screenshot({ path: info.outputPath("mobile.png") });
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(failures).toEqual([]);
});

test("an absolute partner seek restores skin, expressions, contacts and painted pixels", async ({
  page,
}) => {
  await page.setViewportSize({ width: 340, height: 392 });
  await page.goto("/models.html?model=characters%2Fhuman&motion=1&capture=1");
  await page.waitForFunction(() => !!window.motionPreview);
  const report = await page.evaluate(async () => {
    const api = window.motionPreview;
    const canvas = document.querySelector<HTMLCanvasElement>("canvas");
    if (!api || !canvas) throw Error("No capture workbench");
    const { duration, events } = await api.load("high-five");
    const time = events[0] ?? duration / 2;
    const snap = async () => {
      const frame = await api.frame(time, "perspective");
      return { frame, image: canvas.toDataURL() };
    };
    const a = await snap();
    await api.frame(duration);
    const change = canvas.toDataURL() !== a.image;
    await api.frame(0);
    const b = await snap();
    return {
      change,
      pose: JSON.stringify(a.frame) === JSON.stringify(b.frame),
      pixels: a.image === b.image,
      partner: a.frame.props.some((p) => !!p.actorPose),
    };
  });
  expect(report).toEqual({ change: true, pose: true, pixels: true, partner: true });
});

test("joint isolation, live diagnostics and drag-to-pin use the current inspection camera", async ({
  page,
}, info) => {
  const failures: string[] = [];
  page.on("pageerror", (e) => failures.push(e.message));
  await page.goto("/models.html?model=characters%2Fhuman&motion=1");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await expect(page.getByLabel("Motion timeline")).toBeVisible({ timeout: 30000 });
  await page.getByText("Requirements JSON", { exact: true }).click();
  const source = page.getByLabel("Motion requirements");
  const example: MotionRequest = {
    version: 1,
    duration: 2,
    seed: 55,
    tracks: [
      { kind: "gaze", id: "marker", target: { space: "actor", at: [0.35, 1.44, 0.5] } },
      { kind: "breath", id: "air" },
    ],
  };
  await source.fill(JSON.stringify(example));
  await button("Apply JSON").click();
  await page.getByText("Body and targets", { exact: true }).click();
  await page.getByLabel("Body joint", { exact: true }).selectOption({ label: "head" });
  await button("Isolate joint and descendants").click();
  await expect(button("Isolate joint and descendants")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".motion-overlay")).toBeVisible();
  await button("Isolate joint and descendants").click();
  for (const name of ["Colliders", "Contacts", "Trajectories", "Mass and support", "IK targets"])
    await button(name).click();
  const target = button("Move target marker");
  await expect(target).toBeInViewport();
  await page.screenshot({ path: info.outputPath("overlay.png") });
  const rect = await target.boundingBox();
  if (!rect) throw Error("Expected projected target.");
  const x = rect.x + rect.width / 2,
    y = rect.y + rect.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 34, y + 24, { steps: 3 });
  await page.mouse.up();
  await expect(source).toHaveValue(/"space": "world"/u);
  const updated = JSON.parse(await source.inputValue()) as MotionRequest;
  const gaze = updated.tracks[0];
  expect(gaze?.kind === "gaze" && gaze.target.at).not.toEqual([0.35, 1.44, 0.5]);
  await button("Undo edit").click();
  await expect(source).toHaveValue(/"space": "actor"/u);
  await page.locator("summary").filter({ hasText: "Solver diagnostics" }).click();
  await expect(page.getByLabel("Motion diagnostics")).toContainText("marker");
  await button("Animate").click();
  await expect(page.locator(".motion-overlay,.motion-handle")).toHaveCount(0);
  expect(failures).toEqual([]);
});

test("a brief off-centre light survives the shared camera and a backwards seek", async ({
  page,
}) => {
  await page.setViewportSize({ width: 292, height: 324 });
  await page.goto("/models.html?model=characters%2Fhuman&motion=1&capture=1");
  await page.waitForFunction(() => !!window.motionPreview);
  const observations = await page.evaluate(async () => {
    const api = window.motionPreview;
    const source = document.querySelector<HTMLCanvasElement>('canvas[aria-label="3D model"]');
    if (!api || !source) throw Error("Missing capture surface");
    const { events } = await api.load("flash-crowd");
    const cue = events[0];
    if (cue === undefined) throw Error("Missing cue");
    const read = async (time: number) => {
      await api.frame(time, "perspective");
      // Read the painted canvas. A correct prop matrix can still project
      // outside the aperture or leave an unlit stale material after a seek.
      const copy = document.createElement("canvas");
      const w = (copy.width = source.width),
        h = (copy.height = source.height);
      const ctx = copy.getContext("2d");
      if (!ctx) throw Error("Missing readback");
      ctx.drawImage(source, 0, 0);
      const data = ctx.getImageData(0, 0, w, h).data;
      let count = 0,
        margin = w;
      for (let i = 0; i < data.length; i += 4) {
        // The accent saturates both warm channels. Exclude white
        // highlights on the costumes which can stay bright between cues.
        if ((data[i] ?? 0) < 230 || (data[i + 1] ?? 0) < 220 || (data[i + 2] ?? 255) > 190)
          continue;
        const x = (i / 4) % w,
          y = Math.floor(i / 4 / w);
        count++;
        margin = Math.min(margin, x, w - 1 - x, y, h - 1 - y);
      }
      return { count, margin };
    };
    const at = await read(cue),
      faded = await read(cue + 0.22),
      again = await read(cue);
    return { at, faded, again };
  });
  expect(observations.at.count).toBeGreaterThan(10);
  expect(observations.at.margin).toBeGreaterThan(2);
  expect(observations.faded.count).toBe(0);
  expect(observations.again).toEqual(observations.at);
});
