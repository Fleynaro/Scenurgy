import { expect, test } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";

/** @param page - Stock browser page. @param info - Per-test output. @param name -
 * Stable frame tag. @returns Verified evidence after actual paint, not just
 * status text; both calls address the ordinary allocated World, not Models. */
async function proof(page: Page, info: TestInfo, name: string) {
  const status = page.getByRole("status", { name: "World status" });
  await expect(status).toHaveAttribute("data-visual-ready", "true", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-view", "levels");
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await expect(status).toHaveAttribute("data-recipe", /^[a-f0-9]{64}$/u);
  const canvas = page.getByLabel("Generated interior");
  await expect(canvas).toHaveAttribute("data-ready", "true");
  const png = await canvas.screenshot({ path: info.outputPath(name + ".png") });
  expect(png.byteLength).toBeGreaterThan(4000);
  const facts = await status.evaluate((e) => Object.fromEntries(Object.entries(e.dataset)));
  expect(Number(facts.contactFaces)).toBeGreaterThan(0);
  expect(Number(facts.triangles)).toBeGreaterThan(Number(facts.contactFaces));
  return facts;
}
test.beforeEach(async ({ context, page }) => {
  test.setTimeout(150000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await context.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/world.html");
});
test("Ready-made launches an actual interior, not an external asset preview", async ({
  page,
  context,
}, info) => {
  await page.getByText("Ready-made examples", { exact: true }).click();
  await page.getByRole("button", { name: "Meridian observatory", exact: true }).click();
  await expect(page.getByRole("status", { name: "World status" })).toContainText(
    "Meridian observatory ready",
  );
  await expect(page.getByLabel("World seed")).toHaveValue("71701");
  expect(context.pages()).toHaveLength(1);
  expect(page.workers()).toHaveLength(0);
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  const a = await proof(page, info, "observatory");
  expect(a).toMatchObject({
    rooms: "4",
    passages: "3",
    angle: "cell.atrium",
    worldSource: "fresh",
  });
  await page.getByRole("button", { name: "Next viewpoint" }).click();
  const b = await proof(page, info, "adapter");
  expect(b.angle).toBe("link.lab");
  expect(b.recipe).toBe(a.recipe);
  await page.getByRole("button", { name: "Close world" }).click();
  await expect.poll(() => page.workers().length).toBe(0);
});

test("a new sparse graph with a precise flight and finish survives cold Continue", async ({
  page,
  context,
}, info) => {
  const kind = page.getByRole("combobox", { name: "World type" });
  await kind.selectOption({ label: "Levels" });
  const example = page.getByRole("combobox", { name: "Level example" });
  await expect(example.locator("option:enabled")).toHaveCount(9);
  await example.selectOption("Green tide");
  const form = page.getByLabel("Level layout · JSON");
  await expect(form).toHaveValue(/archive/u);
  await page.getByLabel("World seed").fill("829013");
  const custom = {
    count: 5,
    decks: 2,
    rooms: [
      { id: "a", shape: "round", width: 13.1 },
      { id: "b", shape: "box", width: 15.6 },
    ],
    links: [
      {
        id: "ascend",
        from: "a",
        to: "b",
        bearing: 3.3,
        turn: 49.75,
        run: 14.78,
        rise: 5,
        stairs: true,
        width: 4.75,
        profile: "arch",
        endProfile: "round",
        finish: { pipes: 4, lamps: 3, overgrowth: 0.88 },
      },
    ],
    finish: { wall: 0x465877, pipes: 0, windows: 0.53, lamps: 3, light: 0xffb055 },
  };
  await form.fill(JSON.stringify(custom));
  await expect(example).toHaveValue("");
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  const a = await proof(page, info, "custom");
  expect(a).toMatchObject({ rooms: "5", passages: "4", worldSeed: "829013", worldSource: "fresh" });
  await page.getByRole("button", { name: "Next viewpoint" }).click();
  await proof(page, info, "flight");
  await page.getByRole("button", { name: "Save checkpoint" }).click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  await page.getByRole("button", { name: "Close world" }).click();
  await page.close();
  const cold = await context.newPage();
  try {
    await cold.goto("/");
    await cold.getByRole("link", { name: "Continue" }).click();
    const b = await proof(cold, info, "continued");
    expect(b.worldSource).toBe("restored");
    expect(b.sourceTimeline).toBe(a.timeline);
    expect(b.timeline).not.toBe(a.timeline);
    for (const key of [
      "worldId",
      "worldSeed",
      "recipe",
      "witness",
      "triangles",
      "rooms",
      "passages",
      "contactFaces",
    ])
      expect(b[key]).toBe(a[key]);
    await cold.getByRole("button", { name: "Next viewpoint" }).click();
    expect((await proof(cold, info, "continued-flight")).angle).toBe("link.ascend");
  } finally {
    await cold.close();
  }
});

for (const [title, seed, station] of [
  ["Karst descent", "71706", "cell.basin"],
  ["Under the cloister", "71707", "cell.arcade"],
  ["North ward", "71708", "cell.admissions"],
  ["Converted mill", "71709", "cell.floor"],
] as const) {
  test("Ready-made nontechnical interior: " + title, async ({ page }, info) => {
    await page.getByText("Ready-made examples", { exact: true }).click();
    await page.getByRole("button", { name: title, exact: true }).click();
    await expect(page.getByLabel("World seed")).toHaveValue(seed);
    await page.getByRole("button", { name: "Generate world", exact: true }).click();
    const room = await proof(page, info, "room");
    expect(room).toMatchObject({ rooms: "3", passages: "2", angle: station, worldSource: "fresh" });
    await page.getByRole("button", { name: "Next viewpoint" }).click();
    const link = await proof(page, info, "link");
    expect(link.angle).toMatch(/^link\./u);
    expect(link.recipe).toBe(room.recipe);
    await page.getByRole("button", { name: "Close world" }).click();
  });
}
