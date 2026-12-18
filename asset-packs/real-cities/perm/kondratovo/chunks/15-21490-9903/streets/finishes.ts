/** Decoration of this instance only, bound to its true physical vector. North of the
 * tile is another crossing photographed by the user; no paint is copied from that one.
 * Station B inside this tile also shows alternating worn white/ochre strips here.
 * Scale along the road and photometric shade remain estimates, not provider HD markings. */
export const crossingFinish:Readonly<Record<string,{yellow:boolean;extent:number;source:string}>>={
 "13263930":{yellow:true,extent:3.2,source:"public panorama B · facing north"}
};
