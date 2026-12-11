import { expect, test } from "@playwright/test";
import type { Locator } from "@playwright/test";

/** @param status - Ordinary player status exposed by the running renderer.
 * @param coarse - Number of pieces expected to have a live coarse display.
 * @returns Total triangles of the completed installation, sampled from the same rendered state.
 * A pending transfer or an absent metric must never look like a completed zero-triangle model. */
async function renderedTriangles(status: Locator, coarse: number): Promise<number> {
  let triangles = 0;
  await expect
    .poll(
      async () => {
        const installed = await status.evaluate((node) => {
          const { lodReady, coarsePieces, pieces, triangles } = node.dataset;
          return { lodReady, coarsePieces, pieces, triangles };
        });
        if (
          installed.lodReady !== "true" ||
          installed.coarsePieces !== String(coarse) ||
          installed.pieces !== "5" ||
          !/^[1-9]\d*$/u.test(installed.triangles ?? "")
        )
          return false;
        triangles = Number(installed.triangles);
        return Number.isSafeInteger(triangles);
      },
      {
        timeout: 30_000,
        message: "Waiting for all five pieces to finish switching display detail",
      },
    )
    .toBe(true);
  return triangles;
}

/** Use the normal orbit control and published assets. The World identity and table's
 * logical neighbours must survive replacing every GPU-facing display model twice. */
test("wheel distance switches furniture detail and preserves the published assembly", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/world.html");
  await page.getByLabel("World type").selectOption("furnishing");
  await page.getByLabel("World seed").fill("41001");
  await page.getByRole("button", { name: "Generate world" }).click();
  const status = page.getByRole("status", { name: "World status" });
  await expect(status).toHaveText("5 pieces ready", { timeout: 45_000 });
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await expect(status).toHaveAttribute("data-recipe", /\S/u);
  const recipe = await status.getAttribute("data-recipe");
  if (!recipe) throw Error("Missing published assembly recipe");
  const canvas = page.getByLabel("Generated furniture layout");

  await expect(status).toHaveAttribute("data-lod-ready", "true", { timeout: 30_000 });
  const assignment =
    /layout:worktop · .+ · interior:.+ · Assigned seats – layout:seat1, layout:seat2, layout:seat3, layout:seat4$/u;
  await canvas.click();
  await expect(status).toHaveText(assignment);
  // Clear the selection so a stale result cannot satisfy the second pick after zooming back in.
  await canvas.click({ position: { x: 8, y: 8 } });
  await expect(status).toHaveText("5 pieces ready");

  // Large physical wheel deltas reach the orbit controller's bounded range. Hover again
  // before each wheel because the browser may also have scrolled the containing page.
  await canvas.hover();
  await page.mouse.wheel(0, 12_000);
  const far = await renderedTriangles(status, 5);
  await expect(status).toHaveAttribute("data-recipe", recipe);
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await canvas.screenshot({ path: info.outputPath("furniture-far.png") });
  await canvas.hover();
  await page.mouse.wheel(0, -12_000);
  const near = await renderedTriangles(status, 0);
  expect(near).toBeGreaterThan(far);
  await expect(status).toHaveAttribute("data-recipe", recipe);
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await canvas.screenshot({ path: info.outputPath("furniture-near.png") });

  // The center ray still resolves the tabletop owner and its four published relationships.
  await canvas.click();
  await expect(status).toHaveText(assignment);
  await info.attach("rendered-detail-counts", {
    body: JSON.stringify({ far, near, pieces: 5, recipe }),
    contentType: "application/json",
  });
});
