import { createHash } from "node:crypto";
import { expect, test } from "./render-test";

test("Nimbus parks in Models and flies from the actual cockpit in Space flight", async ({
  page,
}, info) => {
  test.setTimeout(105_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/models.html");
  await page.getByLabel("Asset pack").selectOption("star-wars");
  const key = "star-wars/alpha3-vwing";
  const name = "Alpha-3 Nimbus-class V-wing";
  await page.getByRole("link", { name, exact: true }).click();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  const button = (label: string) => page.getByRole("button", { name: label, exact: true });
  const canvas = page.getByLabel("3D model", { exact: true });
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 40_000 });

  // Use the resident drawing's actual live controls, not a preset reload.
  await page.getByLabel("Camera angle").selectOption("right");
  await button("Interact").click();
  const control = page.getByLabel("Control", { exact: true });
  await control.selectOption({ label: "Fold wings and land" });
  const panel = page.getByRole("region", { name: "Live controls" });
  const current = panel.getByLabel("Current position");
  const settled = async (value: "0" | "1") => {
    await expect(panel.locator(".interaction-card")).toHaveAttribute("data-moving", "false", {
      timeout: 12_000,
    });
    await expect(current).toHaveAttribute("data-current", value);
  };
  const frame = async () => {
    const pixels = await canvas.evaluate((el) =>
      el instanceof HTMLCanvasElement ? el.toDataURL() : "",
    );
    expect(pixels.length).toBeGreaterThan(2500);
    return createHash("sha256").update(pixels).digest("hex");
  };
  await settled("0");
  const before = await frame();
  await panel.getByRole("button", { name: "Parked", exact: true }).click();
  await settled("1");
  await expect.poll(frame).not.toBe(before);
  await panel.getByRole("button", { name: "Flight", exact: true }).click();
  await settled("0");

  // Use the unmocked Models handoff. The game receives the selected scalar
  // recipe, not the scene, canvas, or transient stroke from the workbench.
  const popup = page.waitForEvent("popup");
  await button("Space flight").click();
  const space = await popup;
  space.on("pageerror", (error) => errors.push(error.message));
  await expect(space.getByLabel("Pilot ship")).toHaveValue(key, { timeout: 20_000 });
  await expect(space.getByLabel("Ship preset")).toHaveValue("current");
  await space.getByLabel("First nearby ship").selectOption("");
  await space.getByLabel("Second nearby ship").selectOption("");
  await space.getByLabel("Ship geometry").selectOption("eco");
  await space.getByLabel("Materials").selectOption("standard");
  await space.getByRole("button", { name: "Start flight", exact: true }).click();

  const flying = space.getByLabel("Space flight viewport", { exact: true });
  await expect(flying).toHaveAttribute("data-ready", "true", { timeout: 50_000 });
  await expect(flying).toHaveAttribute("data-player", "alpha3-vwing");
  await expect(flying).toHaveAttribute("data-bodies", "1");
  await expect(flying).toHaveAttribute("data-seat", "true");
  await expect(flying).toHaveAttribute("data-exhausts", "2");
  await flying.focus();
  await space.keyboard.press("KeyC");
  await expect(flying).toHaveAttribute("data-camera", "Cockpit");
  const initialPosition = await flying.getAttribute("data-position");
  expect(initialPosition).toBeTruthy();
  await space.keyboard.down("KeyW");
  try {
    await expect
      .poll(async () => Number(await flying.getAttribute("data-speed-mps")), { timeout: 10_000 })
      .toBeGreaterThan(1);
    await expect(flying).not.toHaveAttribute("data-position", initialPosition ?? "");
  } finally {
    await space.keyboard.up("KeyW");
  }

  if (process.env.NIMBUS_SAVE_E2E === "1") {
    await info.attach("nimbus-live-cockpit", {
      body: await space.screenshot({ type: "jpeg", quality: 92 }),
      contentType: "image/jpeg",
    });
  }
  await space.close();
  expect(errors).toEqual([]);
});
