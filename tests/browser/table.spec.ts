import { test } from "@playwright/test";
import { reviewFurniture } from "./studio-furniture";

test("Studio captures two extension table variants and retains the real tabletop attribution at Far", ({
  page,
}, info) =>
  reviewFurniture(page, info, {
    id: "leaf-table",
    name: "Extension dining table",
    part: "leaf",
    samples: ["banquet", "compact"],
  }));
