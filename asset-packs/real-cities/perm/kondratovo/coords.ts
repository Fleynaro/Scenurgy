/** The archive uses ellipsoidal Mercator, not EPSG:3857. The local engineering
 * frame is the same WGS84 ECEF->ENU frame returned by mapToGame HTTP. */
export type PlanPoint = readonly [east: number, north: number];
export const anchor = Object.freeze({ latitude: 57.977484, longitude: 56.103061 });
const rad=Math.PI/180, a=6378137, e2=.0066943799901413165, e=Math.sqrt(e2),lon0=anchor.longitude*rad,lat0=anchor.latitude*rad;
/** Differential map scale at the origin; for diagnostics only, never accumulate it across tiles. */
export const metricScale = 2*Math.PI*a*Math.cos(lat0)/Math.sqrt(1-e2*Math.sin(lat0)**2);
/** @param lon Longitude radians. @param lat Geodetic latitude radians. @returns Earth-centred vector on WGS84. */
function ecef(lon:number,lat:number):readonly [number,number,number]{
 const s=Math.sin(lat),c=Math.cos(lat),n=a/Math.sqrt(1-e2*s*s);
 return [n*c*Math.cos(lon),n*c*Math.sin(lon),n*(1-e2)*s];
}
const home=ecef(lon0,lat0);
/** @param row Archive tile row. @param u East tile fraction. @param v South tile fraction.
 * @param col Archive column. @param z Source zoom, not game chunk LOD.
 * @returns East/north metres at ellipsoidal zero height; physical terrain is a separate survey. */
export function sourcePoint(row: number, u: number, v: number, col = 21490, z = 15): PlanPoint {
 if(![u,v].every(Number.isFinite)||![row,col,z].every(Number.isInteger)||z<0||z>30)throw Error("Invalid archive tile coordinate");
 const n=2**z,lon=((col+u)/n*360-180)*rad,my=(.5-(row+v)/n)*2*Math.PI;
 let lat=Math.atan(Math.sinh(my));for(let i=0;i<7;i++)lat=Math.atan(Math.sinh(my+e*Math.atanh(e*Math.sin(lat))));
 return angularPoint(lon,lat);
}
/** @param lon Degrees east (GeoJSON order). @param lat Degrees north. @returns The same metre frame as source tiles. */
export function geoPoint(lon:number,lat:number):PlanPoint{
 if(!Number.isFinite(lon)||!Number.isFinite(lat)||Math.abs(lat)>90||Math.abs(lon)>180)throw Error('Invalid longitude or latitude');
 return angularPoint(lon*rad,lat*rad);
}
function angularPoint(lon:number,lat:number):PlanPoint{
 const p=ecef(lon,lat),dx=p[0]-home[0],dy=p[1]-home[1],dz=p[2]-home[2];
 return [-Math.sin(lon0)*dx+Math.cos(lon0)*dy, -Math.sin(lat0)*Math.cos(lon0)*dx-Math.sin(lat0)*Math.sin(lon0)*dy+Math.cos(lat0)*dz];
}
