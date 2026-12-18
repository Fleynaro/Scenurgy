/** Source-identified public exterior features from station A, now inside the expanded red
 * study area. This is an explicit replacement set, not a generic preference for one tile's
 * styling. Other features in the same geo tile stay at the documented archive level.
 * A view/diagnostic preset must never determine whether this real zebra/lawn/curb exists. */
export const reviewedAnchorIds:ReadonlySet<string>=new Set(["11852634","711474","2104640","14280480","1850470","3689226","4708163","3873103","2073061"]);
export const reviewedSourceFragment=(tile:string,id:string,ref:number)=>ref===1&&tile==="15/21490/9902"&&reviewedAnchorIds.has(id);
export const reviewedAnchorMesh=(part:string)=>part==="perm/kondratovo/observed-east-pavement-kerb"||
 /\/(?:road|vegetation)-(\d+)-/.exec(part)?.[1]!==undefined&&reviewedAnchorIds.has(/\/(?:road|vegetation)-(\d+)-/.exec(part)![1]!);
