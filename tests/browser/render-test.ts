import { test as base } from "@playwright/test";
export { expect, type Page, type TestInfo } from "@playwright/test";

// Some minimal Linux hosts cannot start Chromium's native gamepad monitor.
// Babylon both polls and subscribes during boot, before the first frame.
// Opt in only for rendering suites: browsers with ordinary devices keep
// Playwright's original fixture, as do input and worker contract tests.
export const test: typeof base =
  process.env.SCENURGY_NO_GAMEPADS === "1"
    ? base.extend({
        context: async ({ context }, use) => {
          // The same page-only shim is shared by the provider capture tools.
          // It does not replace the scene, WebGL runtime, physics or workers.
          await context.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
          await use(context);
        },
      })
    : base;
