import { expect, it } from "vitest";
import { workroomCatalog } from "../../../apps/client/composition/site/workroom.edition";

it("links the exact workroom recipient without preloading its native providers", async () => {
  const { siteForLock } = await import("../../../apps/client/composition/site-installation");
  const kit = await siteForLock(workroomCatalog);
  expect(kit.metadata.lock).toBe(workroomCatalog);
  expect(kit.stock.form("rooms:Gallery")?.provider).toBe("rooms:build.Gallery");
  expect(kit.stock.form("built:OpenHouse")?.provider).toBe("built:build.OpenHouse");
}, 18_000);
