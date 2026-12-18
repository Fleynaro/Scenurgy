import {it,expect} from "vitest";
import {exteriorCoverage} from "../../asset-packs/real-cities/perm/kondratovo/stream/exterior-coverage";
import {promotedGroups,promotedAddressGroups} from "../../asset-packs/real-cities/perm/kondratovo/area/district";
import {partialAddressIds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/accepted-addresses.generated";
import {addressLoads} from "../../asset-packs/real-cities/perm/kondratovo/stream/owners.generated";
import rows from "../../asset-packs/real-cities/perm/kondratovo/stream-data/manifest.json";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
/** A source group is only claimed composed once the full model AND the runtime have it.
 * An unrecognized source-builder family must fail the build until its loader is wired. */
it("exposes every and only confirmed exterior owners in both full and on-demand Models, with one real gameplay address per owner",async()=>{
 expect(exteriorCoverage(Object.keys(addressLoads))).toEqual({reviewed:promotedAddressGroups.size,partiallyReviewed:partialAddressIds.length,streetFixtures:1});
 expect(Object.keys(addressLoads).sort()).toEqual([...promotedGroups].sort());
 const inventory=new Set(areaTiles.flatMap(t=>t.buildings.map(b=>b.id)));
 for(const id of promotedAddressGroups)expect(inventory.has(id)).toBe(true);
 for(const id of partialAddressIds){expect(promotedGroups.has(id)).toBe(true);expect(promotedAddressGroups.has(id)).toBe(false);expect(inventory.has(id)).toBe(true);}
 const whereabouts=new Map<string,number>();for(const row of rows)for(const id of row.owners??[])whereabouts.set(id,(whereabouts.get(id)??0)+1);
 for(const id of promotedGroups){expect(whereabouts.get(id)).toBe(1);expect(typeof await addressLoads[id]!()).toBe("function");}
});