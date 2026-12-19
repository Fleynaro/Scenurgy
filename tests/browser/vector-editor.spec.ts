import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
test("New world opens vector authoring with reversible, editable primitives", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.getByRole("link", { name: "New world" })).toHaveAttribute(
    "href",
    "/generation.html",
  );
  await expect(page.getByRole("link", { name: "World composer" })).toHaveCount(0);
  await page.getByRole("link", { name: "New world" }).click();
  await expect(page).toHaveURL(/generation\.html$/);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const board = page.getByRole("application", { name: "Vector drawing board" });
  await expect(board).toBeVisible();
  await page.screenshot({ path: info.outputPath("authoring.png") });
  await button("Clear").click();
  await button("Area").click();
  await page.getByLabel("Draw as").selectOption("forest");
  for (const [x, y] of [
    [57, 52],
    [180, 65],
    [145, 170],
    [68, 182],
  ] as const)
    await board.click({ position: { x, y } });
  await button("Finish (4)").click();
  await expect(page.getByRole("combobox", { name: "Vertex", exact: true })).toContainText("4 / 4");
  await button("Insert vertex").click();
  await expect(page.getByRole("combobox", { name: "Vertex", exact: true })).toContainText("5 / 5");
  await button("Undo").click();
  await expect(page.getByRole("combobox", { name: "Vertex", exact: true })).not.toContainText(
    "5 / 5",
  );
  await button("Line").click();
  await page.getByLabel("Draw as").selectOption("river");
  const box = await board.boundingBox();
  if (!box) throw Error("Missing board");
  await page.mouse.move(box.x + 42, box.y + 230);
  await page.mouse.down();
  await page.mouse.move(box.x + 133, box.y + 257, { steps: 9 });
  await page.mouse.move(box.x + 176, box.y + 222, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByRole("combobox", { name: "Vertex", exact: true })).toContainText("3 / 3");
  const reach = page.getByLabel("River continuation");
  await expect(reach).toHaveValue("");
  await reach.selectOption("both");
  await button("Point").click();
  await board.click({ position: { x: 210, y: 146 } });
  await page.getByLabel("Object class").fill("house");
  await button("Validate").click();
  await expect(page.getByRole("status")).toContainText("Map valid");
  const file = page.waitForEvent("download");
  await button("Export").click();
  const path = await (await file).path();
  expect(await readFile(path, "utf8")).toMatch(/"continuation"\s*:\s*"both"/u);
  await button("Clear").click();
  const input = page.locator("input[type=file]");
  await input.setInputFiles(path);
  await expect(page.getByRole("status")).toContainText("Imported 3 features");
  await input.setInputFiles({
    name: "broken.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Features · 3" })).toBeVisible();
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(board).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  expect(errors).toEqual([]);
});

test("Generate reaches native workers, supports flight, fences invalid edits and reuses a verified frame", async ({
  page,
  context,
}, info) => {
  test.setTimeout(120000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await context.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const errors: string[] = [],
    workers = new Set<string>();
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("worker", (worker) => {
    workers.add(worker.url());
  });
  await page.goto("/");
  await page.getByRole("link", { name: "New world" }).click();
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const canvas = page.getByLabel("Generated 3D world");
  await page
    .getByRole("combobox", { name: "Example" })
    .selectOption({ label: "Seed only · exterior" });
  await page.getByRole("combobox", { name: "Extent" }).selectOption("0");
  await button("Generate").click();
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 70000 });
  expect([...workers].some((s) => /generation\.worker/.test(s))).toBe(true);
  await expect(page.getByText(/initial draw calls/)).toContainText("triangles");
  await page.screenshot({ path: info.outputPath("native-world.png") });
  await button("Fly").click();
  await expect(button("Fly")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(button("Fly")).toHaveAttribute("aria-pressed", "false");
  await button("Edit map").click();
  await button("Generate").click();
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 12000 });
  await expect(page.getByText(/worker slots/)).toContainText(/[1-9]\d* cached .* 0 ms worker sum/);
  await button("Edit map").click();
  await button("Point").click();
  await page.getByRole("application").click({ position: { x: 165, y: 110 } });
  await page.getByLabel("Object class").fill("bad class id!");
  await button("Generate").click();
  await expect(page.getByRole("alert")).toBeVisible({ timeout: 10000 });
  await expect(page.getByLabel("Object class")).toHaveValue("bad class id!");
  await button("Previous result").click();
  await expect(page.getByText(/Previous result · Draft changed/)).toBeVisible();
  expect(errors).toEqual([]);
});

for (const radius of ["0", "1"])
  test(
    "Fly follows a signed seam both ways without spawning a second scene or losing heading · radius " +
      radius,
    async ({ page, context }) => {
      test.setTimeout(135000);
      if (process.env.SCENURGY_NO_GAMEPADS === "1")
        await context.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
      await page.setViewportSize({ width: 900, height: 620 });
      const errors: string[] = [];
      page.on("pageerror", (e) => {
        errors.push(e.message);
      });
      await page.goto("/");
      await page.getByRole("link", { name: "New world" }).click();
      await page
        .getByRole("combobox", { name: "Example" })
        .selectOption({ label: "Seed only · exterior" });
      await page.getByRole("combobox", { name: "Extent" }).selectOption(radius);
      const wide = radius === "1";
      if (wide) {
        await page.getByLabel("Page X").fill("-1");
        await page.getByLabel("Page X").blur();
      }
      const button = (name: string) => page.getByRole("button", { name, exact: true });
      const canvas = page.getByLabel("Generated 3D world");
      await button("Generate").click();
      await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 70000 });
      await expect(canvas).toHaveAttribute("data-horizon", wide ? "112" : "120");
      await expect(canvas).toHaveAttribute("data-apron", /^[12]$/);
      await button("Fly").click();
      await expect(canvas).toHaveAttribute("data-follow", "streaming", { timeout: 12000 });
      const pose = () =>
        canvas.evaluate(({ dataset: d }) => ({
          page: d.page,
          look: d.look,
          eye: d.eye,
          projected: d.projected,
          displayedMeshes: d.displayedMeshes,
          activeMeshes: d.activeMeshes,
          instances: d.instances,
          retained: d.retained,
          packetBytes: d.packetBytes,
        }));
      const start = await pose();
      expect(start.page).toBe(wide ? "-1:0" : "0:0");
      const fixed = Number(start.displayedMeshes) - Number(start.activeMeshes);
      const move = async (key: string, destination: string) => {
        // Stop when the *request* begins. Holding boost through a slow GPU
        // handoff would keep moving diagonally into a different Z page.
        if (!wide) await page.keyboard.down("Shift");
        await page.keyboard.down(key);
        try {
          await page.waitForFunction(
            (address) => {
              const el = document.querySelector<HTMLCanvasElement>("canvas[data-follow]");
              return el?.dataset.follow === "loading" || el?.dataset.page === address;
            },
            destination,
            { timeout: 45000 },
          );
        } finally {
          await page.keyboard.up(key);
          if (!wide) await page.keyboard.up("Shift");
        }
        await expect(canvas).toHaveAttribute("data-page", destination, { timeout: 30000 });
        await expect(canvas).toHaveAttribute("data-follow", "streaming", { timeout: 15000 });
        await expect(canvas).toHaveAttribute("data-horizon", wide ? "112" : "120");
        await expect(canvas).toHaveAttribute("data-apron", /^[12]$/);
        if (wide) await expect(page.getByText(/worker slots/)).toContainText("6 cached");
        await expect(canvas).toHaveCount(1);
        const next = await pose();
        if (wide) expect(Number(next.retained)).toBeGreaterThan(0);
        expect(Number(next.packetBytes)).toBeLessThanOrEqual(96 * 1024 * 1024);
        expect(next.look).toBe(start.look);
        expect(Number(next.displayedMeshes) - Number(next.activeMeshes)).toBe(fixed);
        const world = (next.eye ?? "").split(",").map(Number);
        const local = (next.projected ?? "").split(",").map(Number);
        expect((world[0] ?? NaN) - (local[0] ?? NaN)).toBeCloseTo(
          destination === "-1:0" ? -64 : 64,
          3,
        );
        expect(world[1]).toBeCloseTo(Number(start.eye?.split(",")[1]), 3);
        expect((world[2] ?? NaN) - (local[2] ?? NaN)).toBeCloseTo(64, 3);
        return next;
      };
      const across = wide ? await move("d", "0:0") : await move("a", "-1:0");
      if (wide) expect(Number(across.eye?.split(",")[0])).toBeGreaterThan(8);
      else expect(Number(across.eye?.split(",")[0])).toBeLessThanOrEqual(0);
      const back = wide ? await move("a", "-1:0") : await move("d", "0:0");
      await test.info().attach("signed-hop", {
        body: JSON.stringify({ start, across, back }),
        contentType: "application/json",
      });
      expect(back.instances).toBe(start.instances);
      expect(back.activeMeshes).toBe(start.activeMeshes);
      await page.keyboard.press("Escape");
      await expect(button("Fly")).toHaveAttribute("aria-pressed", "false");
      await button("Edit map").click();
      await expect(page.getByLabel("Page X")).toHaveValue(wide ? "-1" : "0");
      expect(errors).toEqual([]);
    },
  );

test("a bounded single-page Fly handoff uses a genuine Mid on a Near-only refusal", async ({
  page,
  context,
}, info) => {
  test.setTimeout(180000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await context.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.setViewportSize({ width: 1330, height: 800 });
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto("/");
  await page.getByRole("link", {name: "New world", exact: true}).click();
  const map = {
    version: 1, mode: "exterior", seed: 1264, features: [],
    context: { region: "russia", era: "modern", density: .77, cost: .42, warmth: .46,
      urbanDetail: .88, centrality: .53, industry: .12 },
  };
  await page.locator('input[aria-label="Open vector map"]').setInputFiles({
    name: "dense-single-page.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(map)),
  });
  await expect(page.getByRole("status")).toContainText("Imported 0 features.");
  await page.getByRole("combobox", {name: "Extent"}).selectOption("0");
  await page.getByRole("combobox", {name: "Horizon"}).selectOption("0");
  await page.getByRole("combobox", {name: "Geometry"}).selectOption("0");
  await page.getByLabel("Page X").fill("-1");
  await page.getByLabel("Page X").blur();
  const button = (name:string) => page.getByRole("button",{name,exact:true});
  const canvas = page.getByLabel("Generated 3D world");
  await button("Generate").click();
  await expect(canvas).toHaveAttribute("data-ready","true",{timeout:90000});
  await expect(canvas).toHaveAttribute("data-page","-1:0");
  await expect(canvas).toHaveAttribute("data-lod","0");
  await button("Street").click();
  await button("Fly").click();
  await expect(canvas).toHaveAttribute("data-follow","streaming");
  const bound = await canvas.boundingBox();
  if (!bound) throw Error("No native viewport");
  const pose = () => canvas.evaluate(el => ({
    eye: (el.dataset.eye ?? "").split(",").map(Number),
    look: (el.dataset.look ?? "").split(",").map(Number),
  }));
  const first = await pose();
  // Reset the test camera from the real Street preset using the normal
  // right-handed mouse input, not a bypass of Follow or the flight guard.
  const scale = 0.004;
  const delta = Math.PI / 2 - Math.atan2(first.look[0]!, first.look[2]!);
  const wrapped = Math.atan2(Math.sin(delta),Math.cos(delta));
  const dx = -Math.round(wrapped / scale);
  const dy = Math.round((Math.asin(first.look[1]!) - .07) / scale);
  const start = {x:bound.x+bound.width/2-dx/2,y:bound.y+bound.height/2-dy/2};
  await page.mouse.move(start.x,start.y);
  await page.mouse.down();
  await page.mouse.move(start.x+dx,start.y+dy,{steps:5});
  await page.mouse.up();
  await expect.poll(async()=> (await pose()).look[0]).toBeGreaterThan(.99);

  const request = async (key: string) => {
    await page.keyboard.down("Shift");
    await page.keyboard.down(key);
    try {
      await expect(canvas).toHaveAttribute("data-follow","loading",{timeout:30000});
    } finally { await page.keyboard.up(key); await page.keyboard.up("Shift"); }
  };
  await request("w");
  await expect(canvas).toHaveAttribute("data-page","0:0",{timeout:90000});
  await expect(canvas).toHaveAttribute("data-ready","true",{timeout:30000});
  await expect(canvas).toHaveAttribute("data-lod","1");
  await expect(canvas).toHaveAttribute("data-requested-lod","0");
  await expect(page.getByText("Geometry: Mid · Near exceeded the page budget")).toBeVisible();
  await expect(page.getByText("Previous result · Draft changed")).toHaveCount(0);
  expect((await pose()).eye[0]).toBeGreaterThanOrEqual(0);
  await page.screenshot({path:info.outputPath("dense-flight-mid.png")});

  await request("s");
  await expect(canvas).toHaveAttribute("data-page","-1:0",{timeout:90000});
  await expect(canvas).toHaveAttribute("data-lod","0");
  await expect(canvas).not.toHaveAttribute("data-requested-lod",/.+/);
  await expect(page.getByText("Geometry: Mid · Near exceeded the page budget")).toHaveCount(0);
  await button("Edit map").click();
  await expect(page.getByRole("combobox",{name:"Horizon"})).toHaveValue("0");
  await expect(page.getByRole("combobox",{name:"Geometry"})).toHaveValue("0");
  await expect(page.getByRole("button",{name:"View 3D",exact:true})).toBeVisible();
  expect(errors).toEqual([]);
});
