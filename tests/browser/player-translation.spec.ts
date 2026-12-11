import { expect, test } from "@playwright/test";
import type { Page, Route } from "@playwright/test";

/** Scripted provider fixtures never leak into the shipped player or trigger external traffic. */
const endpoint = "**/api/director/translate";
const instruction = "Require two metres of relief.";

/** @param page - Ordinary cold player document. @returns Named accessible review controls. */
async function editor(page: Page) {
  await page.goto("/world.html");
  await page.getByText("Describe more requirements", { exact: true }).click();
  return {
    prompt: page.getByLabel("Additional requirements in your own words"),
    start: page.getByRole("button", { name: "Review interpretation" }),
    status: page.getByRole("status", { name: "Interpretation status" }),
    accept: page.getByRole("button", { name: "Generate reviewed world" }),
    panel: page.getByRole("region", { name: "Reviewed requirements" }),
  };
}

/** @param route - One fixed, same-origin host request. @param body - Scripted model text.
 * @returns A response to capability discovery or the actual bounded translation POST. */
async function answer(route: Route, body: unknown) {
  if (route.request().method() === "HEAD")
    return route.fulfill({ status: 204, headers: { "x-scenurgy-translation": "1" } });
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(body),
  });
}
const translated = {
  kind: "proposal",
  edits: [
    {
      target: "constraints",
      value: {
        id: "relief-2m",
        strength: "hard",
        op: "nature:reliefAtLeast",
        args: [{ ref: "region" }, { value: 2, unit: "m" }],
      },
      source: { start: 0, end: instruction.length },
    },
  ],
  assumptions: ["Measure the difference between the lowest and highest terrain points."],
};

test("player text review shows intent and provenance before ordinary World generation", async ({
  page,
}, info) => {
  const payloads: string[] = [];
  await page.route(endpoint, async (route) => {
    if (route.request().method() === "POST") payloads.push(route.request().postData() ?? "");
    await answer(route, translated);
  });
  const ui = await editor(page);
  await ui.prompt.fill(instruction);
  expect(payloads).toHaveLength(0);
  await expect(page.getByRole("button", { name: "Generate world", exact: true })).toBeDisabled();
  await ui.start.click();
  await expect(ui.panel).toBeVisible();
  await expect(ui.panel).toContainText(
    "Hard requirement · Minimum vertical relief on the reference triangulation (region, 2 m)",
  );
  await expect(ui.panel).toContainText("From “" + instruction + "”");
  await expect(ui.panel).toContainText(translated.assumptions[0] ?? "");
  expect(payloads).toHaveLength(1);
  expect(payloads[0]).toContain("nature:reliefAtLeast");
  expect(payloads[0]).not.toMatch(/player:world-|player:root-|terrain:admit|authorization/i);
  expect(page.workers()).toHaveLength(0);
  await expect(page.locator("#viewport")).toBeHidden();
  await page.locator("#text-tools").screenshot({ path: info.outputPath("player-text-review.png") });
  await ui.accept.click();
  const status = page.getByRole("status", { name: "World status" });
  await expect(status).toHaveText("Terrain ready", { timeout: 45_000 });
  await expect(status).toHaveAttribute("data-request-hash", /^[a-f0-9]{64}$/u);
  await expect(status).toHaveAttribute("data-world-revision", "1");
});

test("translation edits, disabled installations and ambiguous replies keep author ownership", async ({
  page,
}) => {
  const ui = await editor(page);
  const json = page.getByLabel("World.Generate JSON");
  // An unavailable deployment only receives a body-free availability probe, even on explicit review.
  const methods: string[] = [];
  await page.route(endpoint, async (route) => {
    methods.push(route.request().method());
    await route.fulfill({ status: 404 });
  });
  await ui.prompt.fill(instruction);
  await ui.start.click();
  await expect(ui.status).toContainText("disabled on this host");
  expect(methods).toEqual(["HEAD"]);
  await page.unroute(endpoint);
  await page.route(endpoint, (route) =>
    answer(route, {
      kind: "clarification",
      message: "Which measurement should be hard?",
      source: { start: 0, end: instruction.length },
    }),
  );
  await ui.start.click();
  await expect(ui.status).toContainText("Clarification needed");
  await expect(ui.status).toContainText(instruction);
  await expect(ui.accept).toBeHidden();
  await page.unroute(endpoint);
  await page.route(endpoint, (route) => answer(route, translated));
  await ui.start.click();
  await expect(ui.accept).toBeVisible();
  await page.getByLabel("World seed").fill("71019");
  await expect(ui.accept).toBeHidden();
  await ui.start.click();
  await page.getByRole("button", { name: "Edit interpreted JSON" }).click();
  const command = await json.inputValue();
  expect(command).toContain('"id":"relief-2m"');
  expect(command).toContain('"seed":"71019"');
  // A user edit transfers the data to the ordinary JSON gateway, including its independent
  // root grant. A stale accepted-hash shortcut would allow this foreign seed to generate.
  await json.fill(command.replace('"seed":"71019"', '"seed":"70000"'));
  await page.getByRole("button", { name: "Generate from JSON" }).click();
  await expect(page.getByRole("status", { name: "World status" })).toHaveText(
    "Request rejected at /seed.",
  );
  expect(page.workers()).toHaveLength(0);
});

test("late interpretation cannot repopulate edited or explicitly discarded requirements", async ({
  page,
}) => {
  const ui = await editor(page);
  for (const discard of ["edit", "cancel"] as const) {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(endpoint, async (route) => {
      if (route.request().method() === "POST") await gate;
      await answer(route, translated);
    });
    await ui.prompt.fill(instruction);
    const started = page.waitForRequest(
      (request) => request.url().endsWith("/api/director/translate") && request.method() === "POST",
    );
    await ui.start.click();
    await started;
    if (discard === "edit") await ui.prompt.fill("I changed this pending requirement.");
    else await page.getByRole("button", { name: "Discard interpretation" }).click();
    release?.();
    await page.unrouteAll({ behavior: "wait" });
    await expect(ui.accept).toBeHidden();
    await expect(ui.start).toBeEnabled();
    expect(page.workers()).toHaveLength(0);
  }
});
