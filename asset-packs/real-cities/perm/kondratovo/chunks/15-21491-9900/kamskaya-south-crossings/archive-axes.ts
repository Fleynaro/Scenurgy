import type {AreaTile} from "../../../area/types";

/** Replace the clipped cartographic axis only when the photographed crossing
 * is drawn. Archive inspection keeps the original regardless of camera/LOD. */
export function withoutKamskayaSouthDetailAxis(tiles:readonly AreaTile[]):readonly AreaTile[]{
 return tiles.map(t=>{
  if(t.key!=="15/21490/9902")return t;
  const streets=t.streets.filter(f=>f.kind!=="crossing"||f.id!=="740830");
  return streets.length===t.streets.length?t:{...t,streets};
 });
}
