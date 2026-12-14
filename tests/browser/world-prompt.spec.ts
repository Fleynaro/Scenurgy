import { expect, test } from "@playwright/test";
import type { Page, Route } from "@playwright/test";

const endpoint = "**/api/director/translate";
const site = {
  kind: "form",
  type: "site",
  values: {
    sketch: {
      size: 15,
      cellSize: 3,
      relief: 1,
      vegetation: 0.2,
      items: [
        { id: "house", form: "house", pin: [4, 7] },
        { id: "square", form: "well", pin: [10, 7] },
      ],
      links: [{ from: "house", to: "square", kind: "connect" }],
      samples: [{ at: [1, 1], lineTo: [4, 1], layer: "forest", value: 0.7 }],
    },
  },
  assumptions: ["The path is for pedestrians."],
};
async function answer(route: Route, reply: unknown) {
  return route.request().method() === "HEAD"
    ? route.fulfill({ status: 204, headers: { "x-scenurgy-translation": "1" } })
    : route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(reply) });
}
async function start(page: Page, path = "/world.html") {
  await page.goto(path);
  await page.getByText("Create from a prompt", { exact: true }).click();
  return {
    text: page.getByLabel("Describe your world"),
    review: page.getByRole("button", { name: "Review world", exact: true }),
    proposed: page.getByRole("region", { name: "Proposed world" }),
    launch: page.getByRole("button", { name: "Generate proposed world" }),
    state: page.getByRole("status", { name: "World prompt status" }),
    scope: page.getByLabel("Prompt scope"),
  };
}

test("a fresh prompt chooses World Composer and builds the approved site through ordinary admission", async ({
  page,
}, info) => {
  const calls: string[] = [];
  await page.route(endpoint, async (route) => {
    if (route.request().method() === "POST") calls.push(route.request().postData() ?? "");
    await answer(route, site);
  });
  const ui = await start(page);
  await ui.text.fill(
    "A house west of a well with a footpath between them. Leave a strip of forest in the north.",
  );
  expect(calls).toHaveLength(0);
  await expect(page.getByRole("button", { name: "Generate world", exact: true })).toBeDisabled();
  await ui.review.click();
  await expect(ui.proposed).toContainText("World composer", { timeout: 15000 });
  await expect(ui.proposed).toContainText("The path is for pedestrians.");
  expect(page.workers()).toHaveLength(0);
  expect(calls).toHaveLength(1);
  expect(calls[0]).toContain("Furniture layout");
  expect(calls[0]).not.toMatch(/player:world-|player:root-|timeline|wayhouse|41017|authorization/i);
  await page.locator(".world-prompt").screenshot({ path: info.outputPath("prompt.png") });
  await ui.launch.click();
  const status = page.getByRole("status", { name: "World status" });
  await expect(status).toHaveText("2 objects ready", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await expect(status).toHaveAttribute("data-world-seed", "41017");
  expect(Number(await status.getAttribute("data-triangles"))).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Close world" }).click();
  await expect(page.getByLabel("World type", { exact: true })).toHaveValue("site");
});
test("the proposed sketch can be inspected and changed before launching on a narrow screen", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const calls: string[] = [];
  await page.route(endpoint, async (route) => {
    if (route.request().method() === "POST") calls.push(route.request().postData() ?? "");
    await answer(route, site);
  });
  const ui = await start(page, "/world.html?type=site");
  await expect(ui.scope).toHaveValue("selected");
  await ui.text.fill("Дом к западу от колодца, тропинка между ними, на севере деревья.");
  await ui.review.click();
  await expect(ui.proposed).toBeVisible({ timeout: 15000 });
  expect(calls[0]).not.toContain("Furniture layout");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.locator(".world-prompt").screenshot({ path: info.outputPath("prompt-touch.png") });
  await page.getByRole("button", { name: "Use in editor" }).click();
  await expect(page.getByRole("grid", { name: "Site grid" })).toHaveAttribute(
    "aria-rowcount",
    "15",
  );
  await expect(page.getByRole("gridcell", { name: /^Cell 3, 1 ·/ })).toHaveAccessibleName(
    /Forest 0.7/,
  );
  await expect(page.getByRole("button", { name: "Generate world", exact: true })).toBeEnabled();
  expect(page.workers()).toHaveLength(0);
});
test("bounded Director escalation preserves the seed, permits editing and discards obsolete proposals", async ({
  page,
}) => {
  const calls: string[] = [];
  const intent = {
    entities: [{ id: "land", type: "nature:Terrain", design: "nature:upland-v1", reuse: "new" }],
    constraints: [
      {
        id: "relief",
        op: "nature:reliefAtLeast",
        args: [{ ref: "land" }, { value: 1.7, unit: "m" }],
      },
    ],
  };
  await page.route(endpoint, async (route) => {
    if (route.request().method() === "POST") calls.push(route.request().postData() ?? "");
    await answer(
      route,
      calls.length === 1
        ? { kind: "catalog", type: "terrain" }
        : { kind: "intent", intent, assumptions: [] },
    );
  });
  const ui = await start(page);
  await ui.text.fill("Перепад высот от 1,7 м.");
  await ui.review.click();
  await expect(ui.proposed).toBeVisible({ timeout: 15000 });
  expect(calls).toHaveLength(2);
  expect(calls[1]).toContain("nature:reliefAtLeast");
  await page.getByLabel("World seed").fill("91736");
  await expect(ui.proposed).toBeHidden();
  await ui.scope.selectOption("director");
  await ui.review.click();
  await page.getByRole("button", { name: "Edit Director JSON" }).click();
  const cmd = await page.getByLabel("World.Generate JSON").inputValue();
  expect(cmd).toContain('"seed":"91736"');
  expect(cmd).toContain('"value":1.7');
  expect(calls).toHaveLength(3);
  expect(page.workers()).toHaveLength(0);
});

test("a reviewed woodland prompt keeps a named river through editing, launch and inspection", async ({
  page,
}, info) => {
  const calls: string[] = [];
  await page.route(endpoint, async (route) => {
    if (route.request().method() === "POST") calls.push(route.request().postData() ?? "");
    await answer(route, {
      kind: "form",
      type: "site",
      values: {
        sketch: {
          size: 21,
          vegetation: 0.78,
          features: [
            { id: "stream", kind: "river" },
            { id: "meadow", kind: "clearing" },
          ],
          items: [{ form: "house", id: "lodge", terrain: [{ kind: "near", feature: "stream" }] }],
        },
      },
      assumptions: [],
    });
  });
  const ui = await start(page);
  await ui.text.fill("Лес, река, поляна. У реки дом.");
  await ui.review.click();
  await expect(ui.proposed).toContainText("1 river", { timeout: 15000 });
  await expect(ui.proposed).toContainText("meadow");
  await expect(ui.proposed).toContainText("near stream");
  expect(calls).toHaveLength(1);
  expect(calls[0]).toContain("features[]");
  await page.getByRole("button", { name: "Use in editor" }).click();
  await page.getByText("Terrain features & groups", { exact: true }).click();
  const list = page.getByRole("list", { name: "Composition constraints" });
  await expect(list).toContainText("lodge · near stream · 1 cell");
  await expect(page.getByLabel("Named member", { exact: true })).toBeDisabled();
  await page.getByLabel("Maximum", { exact: true }).fill("2");
  await page.getByRole("button", { name: "Set group range" }).click();
  await expect(list).toContainText("amount 2–2");
  await page
    .locator(".site-landscape")
    .last()
    .screenshot({ path: info.outputPath("features.png") });
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  await expect(page.getByRole("status", { name: "World status" })).toHaveText("2 objects ready", {
    timeout: 45000,
  });
  await page.getByText("World details", { exact: true }).click();
  const details = page.getByLabel("Generation decisions");
  await expect(details).toContainText("lodge · 2 of 2");
  await expect(details).toContainText("stream · river");
  await expect(details).toContainText("meadow · clearing");
  expect(calls).toHaveLength(1);
});

test("accepts a measured walk only through the explicitly selected Composer tool", async ({
  page,
}) => {
  const calls: string[] = [];
  const guided = {
    ...site,
    values: {
      sketch: {
        size: 15,
        items: [
          { id: "start", form: "rest" },
          { id: "end", form: "waterSource" },
        ],
        courses: [
          {
            id: "arc",
            layer: "road",
            vertices: [
              [4, 7],
              [4, 9],
              [11, 9],
            ],
          },
        ],
        links: [
          {
            kind: "connect",
            from: "start",
            to: "end",
            along: { course: "arc", first: 0, last: 2 },
          },
        ],
      },
    },
  };
  await page.route(endpoint, async (route) => {
    if (route.request().method() === "POST") calls.push(route.request().postData() ?? "");
    await answer(route, guided);
  });
  const ui = await start(page, "/world.html?type=site");
  const tools = page.getByLabel("World composer tool");
  await tools.selectOption("Measured walks");
  await ui.text.fill("Follow the road bend between the two entrances.");
  await ui.review.click();
  await expect(ui.proposed).toContainText("arc", { timeout: 15000 });
  expect(calls[0]).toContain("along:{");
  expect(calls[0]).not.toContain("frontages[]");
  await tools.selectOption("Standard");
  await expect(ui.proposed).toBeHidden();
  await ui.review.click();
  await expect.poll(() => calls.length).toBe(2);
  await expect(ui.review).toBeEnabled();
  await expect(ui.proposed).toBeHidden();
  expect(calls[1]).toContain("frontages[]");
  expect(calls[1]).not.toContain("along:{");
  await tools.selectOption("Measured walks");
  await ui.review.click();
  await expect(ui.proposed).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: "Use in editor" }).click();
  await expect(tools).toHaveValue("Measured walks");
  await expect(page.locator(".trip-road")).toHaveCount(1);
  await expect(page.getByRole("grid", { name: "Site grid" })).toHaveAttribute(
    "aria-rowcount",
    "15",
  );
  await expect(page.getByRole("button", { name: "Generate world", exact: true })).toBeEnabled();
  expect(page.workers()).toHaveLength(0);
});
