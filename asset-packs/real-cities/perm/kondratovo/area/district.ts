import type {GalleryValues,GalleryModel} from "@scenurgy/asset-sdk";
import {southwestHousingSourceIds} from "../chunks/15-21490-9903/houses-block-southwest";
import {northHousingSourceIds} from "../chunks/15-21490-9902/houses-block-north";
import {westHousingSourceIds} from "../chunks/15-21490-9903/houses-block-west";
import {areaTiles} from "./catalog.generated";
import {archiveDistrict} from "./draw";
import meta from "./manifest.json";
/** These stable archive groups have dedicated address geometry. Never batch gray facades over them. */
export const promotedGroups=new Set(["105887111","57228419","57228191","105861801","1580612844","105887807",...southwestHousingSourceIds,...northHousingSourceIds,...westHousingSourceIds]);
export function buildRegionalContext(v:GalleryValues):GalleryModel {
 const region=archiveDistrict(areaTiles,promotedGroups,v.northContext==="on",undefined,v.archiveBuildings!=="off");
 return {...region,facts:{...region.facts,"Исходных чанков":areaTiles.filter(t=>t.available).length,
 "Зданий / групп по карте":areaTiles.reduce((s,t)=>s+t.buildings.length,0),"Групп с отдельными фасадами":promotedGroups.size,
 "Площадь контура, км²":+(meta.extentM2/1e6).toFixed(3),
 "Граница выбранной области":"По пользовательской схеме, погрешность границы около "+meta.borderUncertaintyM+" м; положения домов взяты из геометрии.",
 "Непроверенные объёмы":"Серые модели показывают форму карты, но не подтверждают материал и вид фасада."}};
}
