import { expect, test } from "@playwright/test";

test("both Venator side bays remain resident, with separately animated shutters in Models", async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/models.html?model=star-wars%2Fvenator");
  const canvas = page.getByLabel("3D model");
  const locations = page.getByLabel("Camera locations", { exact: true });
  const ready = () => expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45_000 });
  await ready();
  await page.getByLabel("Rendering quality", { exact: true }).selectOption("hd");
  await ready();
  await expect(locations.locator("option")).toHaveCount(7);
  const camera = async (id: string) => {
    await locations.selectOption(id);
    await ready();
    await expect(canvas).toHaveAttribute("data-camera-location", id);
  };
  const still = (name: string) =>
    canvas.screenshot({
      path: info.outputPath(name + ".jpg"),
      type: "jpeg",
      quality: 91,
    });
  await camera("portAftbay-context");
  await still("port-hangar-context");
  await camera("portAftbay");
  await still("port-hangar-inside");
  await camera("portAftbay-approach");
  await still("port-hangar-open");

  await page.getByRole("button", { name: "Interact", exact: true }).click();
  const panel = page.getByRole("region", { name: "Live controls" });
  const controls = panel.getByLabel("Control", { exact: true });
  const current = panel.getByLabel("Current position");
  await controls.selectOption({ label: "Port hangar doors" });
  await expect(current).toHaveAttribute("data-current", "1");
  await panel.getByRole("button", { name: "Closed", exact: true }).click();
  await expect(current).toHaveAttribute("data-current", "0", { timeout: 12_000 });
  await still("port-hangar-closed");
  await controls.selectOption({ label: "Starboard hangar doors" });
  await expect(current).toHaveAttribute("data-current", "1");
  await camera("aftbay-approach");
  await still("starboard-independent-open");
  await controls.selectOption({ label: "Port hangar doors" });
  await expect(current).toHaveAttribute("data-current", "0");
  await camera("portAftbay-approach");
  const slider = panel.getByLabel("Target position");
  const area = await slider.boundingBox();
  if (!area) throw Error("Missing port door slider");
  await slider.click({ position: { x: area.width * 0.25, y: area.height * 0.5 } });
  const target = Number(await slider.inputValue()) / 100;
  expect(target).toBeGreaterThan(0.19);
  expect(target).toBeLessThan(0.31);
  await expect
    .poll(async () => Number(await current.getAttribute("data-current")), {
      timeout: 12_000,
    })
    .toBeCloseTo(target, 4);
  await still("port-hangar-diamond");
  await panel.getByRole("button", { name: "Open", exact: true }).click();
  await expect(current).toHaveAttribute("data-current", "1", { timeout: 12_000 });

  const detail = page.getByLabel("Mesh LOD", { exact: true });
  const counter = page.getByRole("region", { name: "Model preview" }).locator("[data-triangles]");
  let previous = Number(await counter.getAttribute("data-triangles"));
  for (const lod of ["mid", "far"]) {
    await detail.selectOption(lod);
    await expect
      .poll(async () => Number(await counter.getAttribute("data-triangles")), {
        timeout: 45_000,
      })
      .toBeLessThan(previous);
    previous = Number(await counter.getAttribute("data-triangles"));
    await expect(locations.locator("option")).toHaveCount(7);
    await camera("portAftbay-approach");
    await still("port-hangar-" + lod);
  }
  expect(errors).toEqual([]);
});
