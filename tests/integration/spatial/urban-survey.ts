import { expect } from "vitest";
import type { Cell } from "@scenurgy/settlement-pack";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { packetHash } from "../../../apps/client/compute/site/packet";
import {
  supportsDryApproaches,
  supportsFrontierArms,
  frontierSide,
  verifyFrontierStock,
  buildFrontierBlock,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
const stop = new AbortController().signal;

// Read every inhabited plot and its real street landing, not only a count
// or opaque digest from a plan. Also measure the immediate port peer just
// beyond the local survey even if no house is registered on that page.
export async function signedSurvey(field: SiteFrontier) {
  const { plan } = field,
    port = field.ports.find((p) => p.id === plan.blockStreets?.[0]?.port);
  if (!field.growth || !plan.districts?.length || !port)
    throw Error("Expected authenticated district");
  const addresses = new Map<string, Cell>();
  const visit = ([x, z]: Cell) => {
    const page: Cell = [Math.floor(x / frontierSide), Math.floor(z / frontierSide)];
    addresses.set(page.join(":"), page);
  };
  visit([port.at[0] + port.out[0], port.at[1] + port.out[1]]);
  for (const plot of plan.districts) {
    visit(plot.item.at);
    visit(plot.front);
    expect(field.sample(...plot.front)).toMatchObject({
      port: plot.port,
      road: true,
      water: false,
      bridge: false,
    });
  }
  const observed = [];
  for (const page of addresses.values()) {
    const { geometry } = buildFrontierBlock(field, page);
    if (!geometry) throw Error("Missing district page");
    expect(verifyFrontierStock(field, page, geometry)).toBe(true);
    expect(supportsFrontierArms(field, page, geometry)).toBe(true);
    const measured = await readSiteSurfaces(
      geometry,
      {
        placed: field.growth.plots(page).map((p) => p.item),
        size: frontierSide,
        cellSize: plan.cellSize,
      },
      stop,
    );
    if (!measured) throw Error("Missing physical page");
    const earth = measured.contacts.find((c) => c.owner === null);
    expect(supportsDryApproaches(field, geometry, earth, page)).toBe(true);
    const hashes = await Promise.all(
      [...geometry.batches, ...measured.contacts].flatMap((m) => [
        packetHash(m.positions.slice().buffer),
        packetHash(m.indices.slice().buffer),
      ]),
    );
    observed.push({ page, owners: geometry.owners, hashes });
  }
  return observed;
}
