import { expect, test } from "@playwright/test";

/** Actual game inputs only. The data receipt is emitted after the model-mounted
 * canvas textures upload; it cannot start an event, seed a contact or inject a hit. */
for (const [era, side, model] of [
  ["empire", "rebels", "x-wing"],
  ["empire", "rebels", "a-wing"],
  ["republic", "republic", "eta-2-jedi-starfighter"],
] as const)
  test("pilot flies " + model + " with fitted live instruments", async ({ page }, info) => {
    test.setTimeout(180000);
    await page.setViewportSize({ width: 1400, height: 850 });
    const errors: string[] = [];
    const capture = (name: string) =>
      page.screenshot({
        ...(process.env.FLEET_FRAMES && {
          path: process.env.FLEET_FRAMES + "/" + model + "-" + name + ".png",
        }),
      });
    page.on("pageerror", (e) => errors.push(e.message));
    if (process.env.SCENURGY_NO_GAMEPADS === "1")
      await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
    await page.goto("/games.html");
    await page.getByRole("link", { name: "Space flight" }).click();
    await page.getByRole("button", { name: "Fleet battle" }).click();
    await page.getByLabel("Era", { exact: true }).selectOption(era);
    await page.getByLabel("Your faction").selectOption(side);
    await page.getByLabel("Pilot ship").selectOption("star-wars/" + model);
    await page.getByLabel("Arena seed").fill("859");
    await page.getByLabel("Fighters per side").selectOption("6");
    await page.getByLabel("Ship geometry").selectOption("high");
    await page.getByLabel("Materials").selectOption("hd");
    await page.getByRole("button", { name: "Start battle" }).click();
    const canvas = page.getByLabel("Space flight viewport", { exact: true });
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 90000 });
    await canvas.focus();
    await page.keyboard.press("KeyC");
    await expect(canvas).toHaveAttribute("data-camera", "Cockpit");
    type Receipt = {
      faces: string[];
      stick?: number[];
      throttle?: number;
      energy: number;
      boost: boolean;
      lamps: Partial<Record<"boost" | "damage" | "threat", number>>;
      contacts: number;
      target?: string;
      threat?: string;
      scopeIdent?: string;
      aft: boolean;
      pursuing: boolean;
      damagePart?: string;
      damage?: { x: number; y: number; z: number };
    };
    const receipt = async () =>
      JSON.parse((await canvas.getAttribute("data-cockpit-panel")) ?? "null") as Receipt | null;
    await expect
      .poll(async () => (await receipt())?.faces.length ?? 0, { timeout: 15000 })
      .toBeGreaterThan(0);
    await expect.poll(async () => (await receipt())?.contacts ?? 0).toBeGreaterThan(0);
    // Keep the readable fallback if this ship does not provide a physical hull display.
    const ownBadge = page.locator(".battle-pilot");
    if ((await receipt())?.faces.includes("systems")) await expect(ownBadge).toBeHidden();
    else {
      await expect(ownBadge).toBeVisible();
      await expect(ownBadge).toHaveCSS("top", "72px");
    }
    await expect.poll(async () => (await receipt())?.lamps.boost ?? 0).toBeLessThan(0.1);
    await info.attach("untriggered-drive-lens", {
      body: await capture("standby"),
      contentType: "image/png",
    });
    await page.keyboard.down("KeyW");
    await page.keyboard.down("KeyD");
    await page.keyboard.down("ShiftLeft");
    try {
      await expect
        .poll(
          async () => {
            const p = await receipt();
            return (
              !!p?.boost &&
              p.energy < 1 &&
              (p.lamps.boost === undefined || p.lamps.boost > 1) &&
              !!p.stick?.some((x) => Math.abs(x) > 0.01) &&
              Number(p.throttle) > 0.01
            );
          },
          { timeout: 10000 },
        )
        .toBe(true);
      await info.attach("boost-banked-cockpit", {
        body: await capture("boost"),
        contentType: "image/png",
      });
    } finally {
      await page.keyboard.up("KeyD");
      await page.keyboard.up("ShiftLeft");
      await page.keyboard.up("KeyW");
    }
    if (model === "a-wing") {
      // Only accept two distinct phases on a real fitted warning circuit during the same
      // flight. No artificially injected hit and no simulation-clock manipulation.
      let high = false,
        low = false;
      const until = Date.now() + 65000;
      while (Date.now() < until && !(high && low)) {
        const p = await receipt();
        if (p?.damage && p.lamps.damage !== undefined) {
          const lit = p.lamps.damage > 1.28;
          const dim = p.lamps.damage < 0.45;
          if ((lit && !high) || (dim && !low)) {
            const key = lit ? "warning-lit" : "warning-dim";
            await info.attach(key, { body: await capture(key), contentType: "image/png" });
            await info.attach(key + "-receipt", {
              body: JSON.stringify(p),
              contentType: "application/json",
            });
            high ||= lit;
            low ||= dim;
          }
        }
        if (!(high && low)) await page.waitForTimeout(70);
      }
      expect([high, low]).toEqual([true, true]);
    }
    if (model === "eta-2-jedi-starfighter") {
      // Events can occur in any order; each milestone is recorded at the moment it
      // actually appears, with no spawn, damage or physics injection from the test.
      const seen = new Set<string>();
      const until = Date.now() + 65000;
      while (Date.now() < until && seen.size < 3) {
        const p = await receipt();
        if (p)
          for (const [key, yes] of [
            ["identified", p.target],
            ["aft-pursuit", p.aft && p.pursuing && p.threat && p.scopeIdent === p.threat],
            ["hull-contact", p.damage && p.damagePart],
          ] as const) {
            if (!yes || seen.has(key)) continue;
            seen.add(key);
            await info.attach(key, { body: await capture(key), contentType: "image/png" });
            await info.attach(key + "-receipt", {
              body: JSON.stringify(p),
              contentType: "application/json",
            });
          }
        if (seen.size < 3) await page.waitForTimeout(125);
      }
      expect([...seen].sort()).toEqual(["aft-pursuit", "hull-contact", "identified"]);
    }
    await page.keyboard.press("KeyC");
    await expect(canvas).not.toHaveAttribute("data-cockpit-panel", /.+/);
    await expect(ownBadge).toBeVisible();
    expect(errors).toEqual([]);
  });
