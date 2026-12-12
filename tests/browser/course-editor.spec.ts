import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { build } from "vite";

/** Isolate an explicitly supplied optional kit. The live menu must not
 * gain an unregistered edition just so we can exercise native controls. */
const entry = fileURLToPath(new URL("./course-editor-fixture.ts", import.meta.url));
let source = "";
test.beforeAll(async () => {
  const out = await build({
    configFile: false,
    logLevel: "error",
    build: {
      write: false,
      target: "es2022",
      minify: false,
      lib: { entry, formats: ["es"] },
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
  });
  for (const bundle of Array.isArray(out) ? out : [out]) {
    if ("output" in bundle)
      for (const file of bundle.output)
        if (file.type === "chunk" && file.isEntry) source = file.code;
  }
});
test("binds a walk to the correct road interval and distinct bridge without widening the menu", async ({
  page,
}, info) => {
  if (!source) throw Error("Missing compiled editor");
  const css = await readFile(
    new URL("../../apps/client/player/site-editor/editor.css", import.meta.url),
    "utf8",
  );
  await page.route("**/__trip.js", (r) =>
    r.fulfill({ contentType: "text/javascript", body: source }),
  );
  await page.route("**/__trip", (r) =>
    r.fulfill({
      contentType: "text/html",
      body:
        '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>World composer</title><style>body{background:#0f1a18;font:16px system-ui}*{box-sizing:border-box}input,select,button{font:inherit}' +
        css +
        '</style><form id="world-form"><div id="world-parameters"><div id="sketch"></div></div></form><script src="/__trip.js" type="module"></script>',
    }),
  );
  await page.goto("/__trip");
  const pick = (name: string, value: string) =>
    page.getByLabel(name, { exact: true }).selectOption(value);
  const press = (name: string) => page.getByRole("button", { name, exact: true }).click();
  const read = () => page.evaluate(() => window.inspectCourseField());
  await expect(page.getByRole("grid", { name: "Site grid" })).toHaveAttribute(
    "aria-rowcount",
    "17",
  );
  await page.locator("summary").filter({ hasText: "Terrain features & groups" }).click();
  const create = async (id: string, region: string) => {
    await pick("Distinct bridge", "");
    await page.getByLabel("Bridge name").fill(id);
    await pick("Bridge region", region);
    await press("Add bridge");
  };
  await create("west", "gap");
  await pick("Bridge region", "shelf");
  await press("Intersect region");
  await expect(page.getByRole("status", { name: "Bridge scope" })).toContainText("gap ∩ shelf");
  await create("fan", "turn");
  await page.locator(".site-bridges").screenshot({ path: info.outputPath("journey-bridges.png") });
  await page.locator("summary").filter({ hasText: "Relationships" }).click();
  await pick("From object", "spring");
  await pick("To object", "seat");
  await pick("Crossing on this route", "west");
  await press("Add relationship");
  await pick("First vertex", "3");
  await pick("Last vertex", "3");
  await expect(page.getByRole("button", { name: "Require road section" })).toBeDisabled();
  await pick("Last vertex", "1");
  await press("Require road section");
  await expect(page.getByRole("status", { name: "Road section" })).toContainText("stair · 4 → 2");
  await expect(page.locator(".trip-road")).toHaveAttribute(
    "points",
    "11.5,6.5 10.5,6.5 9.5,6.5 8.5,6.5 7.5,6.5 6.5,6.5 5.5,6.5",
  );
  const good = await read();
  expect(good.expected).toBe(true);
  await pick("Selected shape", "course.stair");
  await page.locator(".site-columns").screenshot({ path: info.outputPath("journey.png") });
  await press("Delete shape");
  await expect(page.getByRole("status", { name: "Sketch status" })).toContainText(
    "Release the required road",
  );
  expect((await read()).text).toBe(good.text);
  await pick("Distinct bridge", "west");
  await press("Remove bridge");
  await expect(page.getByRole("status", { name: "Sketch status" })).toContainText(
    "Remove the walks",
  );
  await page.getByLabel("Bridge name").fill("pearl");
  await press("Rename bridge");
  expect(JSON.parse((await read()).text)).toMatchObject({ links: [{ via: "pearl" }] });
  await press("Undo edit");
  expect((await read()).text).toBe(good.text);
  await pick("First vertex", "1");
  await pick("Last vertex", "2");
  await press("Update road section");
  await expect(page.getByRole("status", { name: "Map conflicts" })).toContainText(
    "cannot fit this bridge",
  );
  await expect(page.getByRole("status", { name: "Road section conflict" })).toContainText(
    "cannot fit this bridge",
  );
  expect((await read()).expected).toBe(false);
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .locator(".site-object-panel")
    .screenshot({ path: info.outputPath("journey-phone.png") });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await press("Undo edit");
  await expect(page.getByRole("status", { name: "Map conflicts" })).toBeHidden();
  await press("Release road section");
  expect(JSON.parse((await read()).text)).toMatchObject({
    links: [{ via: "west", kind: "connect" }],
  });
  await expect(page.locator(".trip-road")).toHaveCount(0);
  await press("Undo edit");
  expect((await read()).text).toBe(good.text);
  await press("Start empty");
  expect(JSON.parse((await read()).text)).toMatchObject({ decks: [], courses: [], links: [] });
  await press("Undo edit");
  expect((await read()).expected).toBe(true);
});
