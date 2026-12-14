import { test } from "@playwright/test";
import { reviewFurniture } from "./studio-furniture";

test("Studio captures two spindle chair variants with real seat attribution and releases each preview", ({
  page,
}, info) =>
  reviewFurniture(page, info, {
    id: "spindle-chair",
    name: "Spindle dining chair",
    part: "seat",
    samples: ["windsor", "country-ash"],
  }));
