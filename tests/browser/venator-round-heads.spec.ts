import { expect, test } from "@playwright/test";

test("the rounded tower heads remain visible outside and clear through both fitted bridges", async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/models.html?model=star-wars%2Fvenator");
  const canvas = page.getByLabel("3D model");
  const ready = () => expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45_000 });
  await ready();
  const cameras = page.getByLabel("Camera locations", { exact: true });
  const selected = cameras.locator("option[value='bridgeDeck-exterior']");
  await expect(selected).toHaveCount(0);
  await page.getByLabel("Preset", { exact: true }).selectOption({ label: "Republic flight deck" });
  await expect(selected).toHaveCount(1, { timeout: 45_000 });
  for (const [location, capture] of [
    ["bridgeDeck-exterior", "round-heads-near"],
    ["bridgeDeck", "round-heads-inside"],
    ["portBridgeDeck", "round-heads-port-inside"],
    ["portBridgeDeck-bow", "round-heads-port-bow"],
  ]) {
    await cameras.selectOption(location!);
    await ready();
    await expect(canvas).toHaveAttribute("data-camera-location", location!);
    await canvas.screenshot({ path: info.outputPath(capture + ".png") });
    if (location === "bridgeDeck-exterior") {
      const area = await canvas.boundingBox();
      if (!area) throw Error("Missing model viewport");
      // Sweep upward and toward the flank to expose the new nose's actual
      // outline and the narrow shoulder under the old long equipment deck.
      const ax = area.x + area.width * 0.44,
        ay = area.y + area.height * 0.3;
      for (const [lift, turn, name] of [
        [152, 165, "oblique"],
        [133, -145, "plan"],
      ] as const) {
        await page.mouse.move(ax, ay);
        await page.mouse.down();
        await page.mouse.move(ax + turn, ay + lift, { steps: 12 });
        await page.mouse.up();
        await page.waitForTimeout(500); // Render the settled Babylon orbit, not an inertial intermediate.
        await canvas.screenshot({ path: info.outputPath("round-heads-" + name + ".png") });
      }
    }
  }
  await page.getByLabel("Mesh LOD", { exact: true }).selectOption("mid");
  await ready();
  await cameras.selectOption("bridgeDeck-exterior");
  await expect(canvas).toHaveAttribute("data-camera-location", "bridgeDeck-exterior");
  await canvas.screenshot({ path: info.outputPath("round-heads-mid.png") });
  expect(errors).toEqual([]);
});
