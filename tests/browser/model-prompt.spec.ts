import { expect, test } from "@playwright/test";
import type { Page, Route } from "@playwright/test";

const endpoint = "**/api/models/prompt";

test.beforeEach(async ({ page }) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
});

/** @param route - Same-origin capability probe or an explicit model submission.
 * @param reply - Scripted untrusted model output. @returns When the browser has the response. */
async function answer(route: Route, reply: unknown) {
  return route.request().method() === "HEAD"
    ? route.fulfill({ status: 204, headers: { "x-scenurgy-translation": "1" } })
    : route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(reply) });
}

/** @param page - Live browser workbench. @param builder - Installed pack and gallery ID.
 * @returns The prompt and the rendered geometry status after the default model is painted. */
async function open(page: Page, builder = "furniture/spindle-chair") {
  await page.goto("/models.html?model=" + encodeURIComponent(builder));
  await expect(page.getByLabel("3D model")).toHaveAttribute("data-ready", "true", {
    timeout: 30_000,
  });
  const geometry = page.locator(".stage-info");
  const triangles = await geometry.getAttribute("data-triangles");
  if (!triangles) throw Error("No geometry installed");
  return {
    prompt: page.getByRole("textbox", { name: "Model prompt" }),
    start: page.getByRole("button", { name: "Generate from prompt" }),
    status: page.getByRole("status", { name: "Model prompt status" }),
    geometry,
    triangles,
  };
}

test("a model prompt uses the current draft and regenerates one undoable batch in manual mode", async ({
  page,
}, info) => {
  const methods: string[] = [];
  let payload: unknown;
  await page.route(endpoint, async (route) => {
    methods.push(route.request().method());
    if (route.request().method() === "POST") payload = route.request().postDataJSON();
    await answer(route, {
      kind: "patch",
      values: { spindles: 12, wood: 0x70452e, width: 0.63 },
    });
  });
  const ui = await open(page);
  await page.getByLabel("Live update").uncheck();
  const depth = page.getByLabel("Depth (m) value", { exact: true });
  await depth.fill("0.55");
  await depth.press("Enter");
  const prompt = "Сделай 12 стоек спинки и раму из ореха шириной 63 см.";
  await ui.prompt.fill(prompt);
  expect(methods).toEqual([]);
  await ui.start.click();
  await expect(ui.status).toHaveText("Updated 3 parameters.");
  expect(methods).toEqual(["HEAD", "POST"]);
  expect(payload).toMatchObject({
    kind: "model",
    builder: "furniture/spindle-chair",
    prompt,
    parameters: {
      depth: { value: 0.55 },
      width: { range: [0.35, 0.7, 0.01] },
      wood: { value: 0x884a2d },
    },
  });
  expect(JSON.stringify(payload)).not.toMatch(
    /presets|worldId|settlement\/|positions|vertices|authorization/u,
  );
  // Both constructions can have equal triangle counts. Check actual rendered measurements below.
  await expect(ui.geometry).toContainText("triangles");
  await expect(page.getByLabel("Live update")).not.toBeChecked();
  await expect(page.getByLabel("Width (m) value", { exact: true })).toHaveValue("0.63");
  await page.getByText("View parameter changes", { exact: true }).click();
  const changes = page.locator(".model-prompt-changes");
  await expect(changes.getByText("Frame stain", { exact: true })).toBeVisible();
  await expect(
    changes.getByText(String(0x884a2d) + " → " + String(0x70452e), { exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath("model-prompt.png") });
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  await expect(page.locator(".model-details dl dd").first()).toHaveText(/^0\.63 ×/u);
  await page.getByRole("button", { name: "Parameters", exact: true }).click();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByLabel("Frame stain hex", { exact: true })).toHaveValue("#884A2D");
  await expect(page.getByLabel("Width (m) value", { exact: true })).toHaveValue("0.5");
  await expect(depth).toHaveValue("0.55");
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(page.getByLabel("Frame stain hex", { exact: true })).toHaveValue("#70452E");
});

test("a heavy builder accepts a prompt from its own schema on a narrow screen", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let payload: unknown;
  await page.route(endpoint, async (route) => {
    if (route.request().method() === "POST") payload = route.request().postDataJSON();
    await answer(route, { kind: "patch", values: { run: 28, turn: 42 } });
  });
  const ui = await open(page, "levels/corridor");
  await expect(page.getByLabel("Live update")).not.toBeChecked();
  await ui.prompt.fill("Give the corridor a 42-degree bend over 28 metres");
  await ui.prompt.press("Control+Enter");
  await expect(ui.status).toHaveText("Updated 2 parameters.");
  expect(payload).toMatchObject({
    builder: "levels/corridor",
    parameters: { turn: { range: [-150, 150, 1] }, run: { value: 18 } },
  });
  await expect(ui.geometry).not.toHaveAttribute("data-triangles", ui.triangles, {
    timeout: 30_000,
  });
  await expect(ui.geometry).toContainText("triangles");
  await expect(page.getByLabel("Bend (°) value")).toHaveValue("42");
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(390);
  await ui.prompt.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("model-prompt-mobile.png") });
});

test("offline, clarification and rejected replies preserve manual editing and the installed geometry", async ({
  page,
}) => {
  const ui = await open(page);
  const methods: string[] = [];
  await page.route(endpoint, async (route) => {
    methods.push(route.request().method());
    await route.fulfill({ status: 404 });
  });
  await ui.prompt.fill("A lighter frame");
  await ui.start.click();
  await expect(ui.status).toContainText("disabled on this host");
  expect(methods).toEqual(["HEAD"]);
  await page.unroute(endpoint);
  await page.route(endpoint, (route) =>
    answer(route, { kind: "clarification", message: "Lighter wood or narrower legs?" }),
  );
  await ui.start.click();
  await expect(ui.status).toContainText("Lighter wood or narrower legs?");
  await page.unroute(endpoint);
  await page.route(endpoint, (route) =>
    answer(route, { kind: "patch", values: { wood: 0x70452e, width: 77 } }),
  );
  await ui.start.click();
  await expect(ui.status).toContainText("Parameter request rejected");
  await expect(ui.geometry).toHaveAttribute("data-triangles", ui.triangles);
  await expect(page.getByLabel("Frame stain hex", { exact: true })).toHaveValue("#884A2D");
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeDisabled();
  await page.getByLabel("Frame stain hex", { exact: true }).fill("#70452E");
  await page.getByLabel("Frame stain hex", { exact: true }).press("Enter");
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeEnabled();
});

test("editing a prompt or a pending numeric field and cancelling fence late model replies", async ({
  page,
}) => {
  const ui = await open(page);
  await page.getByLabel("Live update").uncheck();
  for (const interruption of ["prompt", "parameter", "cancel"]) {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(endpoint, async (route) => {
      if (route.request().method() === "POST") await gate;
      await answer(route, { kind: "patch", values: { wood: 0x70452e } });
    });
    await ui.prompt.fill("Use a darker wood");
    const sent = page.waitForRequest(
      (req) => req.method() === "POST" && req.url().endsWith("/api/models/prompt"),
    );
    await ui.start.click();
    await sent;
    if (interruption === "prompt") await ui.prompt.fill("Keep my current wood");
    else if (interruption === "parameter")
      await page.getByLabel("Width (m) value", { exact: true }).fill("0.6");
    else await page.getByRole("button", { name: "Cancel request" }).click();
    release?.();
    await page.unrouteAll({ behavior: "wait" });
    await expect(ui.start).toBeEnabled();
    await expect(page.getByLabel("Frame stain hex", { exact: true })).toHaveValue("#884A2D");
    await expect(ui.geometry).toHaveAttribute("data-triangles", ui.triangles);
  }
});
