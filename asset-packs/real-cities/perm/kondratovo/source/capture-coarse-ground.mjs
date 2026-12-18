/** Read ONLY the necessary pixel window of an explicitly supplied local GeoTIFF. No remote URLs,
 * raster thumbnails, SDK keys, or full-city samples are included with the resulting local QA input. */
import fs from "node:fs";import path from "node:path";import crypto from "node:crypto";import {createRequire} from "node:module";import {pathToFileURL,fileURLToPath} from "node:url";
const args=process.argv.slice(2),[source,project]=args.filter(s=>!s.startsWith("--")),check=args.includes("--check");
if(!source||!project)throw Error("capture-coarse-ground.mjs <local TIFF> <local mapToGame checkout> [--check]");
const local=fileURLToPath(new URL("../",import.meta.url)),output=path.join(local,"terrain","coarse-grid.json"),receipt=JSON.parse(fs.readFileSync(path.join(local,"stream-data","receipt.json"),"utf8"));
const R=createRequire(path.resolve(project,"package.json")),driver=await import(pathToFileURL(R.resolve("geotiff")).href);
const raster=await driver.fromFile(path.resolve(source));try{
const im=await raster.getImage(),keys=im.getGeoKeys();if(keys?.GeographicTypeGeoKey!==4326||keys.GTModelTypeGeoKey!==2||im.getSamplesPerPixel()!==1||im.fileDirectory.hasTag("ModelTransformation"))throw Error("Need one unrotated geographic band in WGS84");
const [oLon,oLat]=im.getOrigin(),[dx,dy]=im.getResolution();if(!(dx>0&&dy<0))throw Error("Unsupported orientation");
const shift=im.pixelIsArea()?.5:0,lon0=56.103061,lat0=57.977484,rad=Math.PI/180,ae=6378137,e2=.0066943799901413165,ph=lat0*rad,lo=lon0*rad;
function ecef(lon,lat){const s=Math.sin(lat),c=Math.cos(lat),r=ae/Math.sqrt(1-e2*s*s);return [r*c*Math.cos(lon),r*c*Math.sin(lon),r*(1-e2)*s];}
const home=ecef(lo,ph);
function enu(lon,lat){const p=ecef(lon*rad,lat*rad),x=p[0]-home[0],y=p[1]-home[1],z=p[2]-home[2];return [-Math.sin(lo)*x+Math.cos(lo)*y,-Math.sin(ph)*(Math.cos(lo)*x+Math.sin(lo)*y)+Math.cos(ph)*z];}
function geodetic(e,n){let lon=lon0+e/59170,lat=lat0+n/111377;for(let k=0;k<4;k++){const [x,z]=enu(lon,lat);lon+=(e-x)/59170;lat+=(n-z)/111377;}return [lon,lat];}
function sourceAt(lon,lat){return [(lon-oLon)/dx-shift,(lat-oLat)/dy-shift];}
const [x0,z0,x1,z1]=receipt.sceneBox,corners=[[x0-6,z0-6],[x0-6,z1+6],[x1+6,z0-6],[x1+6,z1+6]].map(([e,n])=>sourceAt(...geodetic(e,n)));
const [xMin,yMin]=[0,1].map(k=>Math.floor(Math.min(...corners.map(c=>c[k])))-1),[xMax,yMax]=[0,1].map(k=>Math.ceil(Math.max(...corners.map(c=>c[k])))+2);
if(xMin<0||yMin<0||xMax>im.getWidth()||yMax>im.getHeight())throw Error("Local archive is not fully covered; do not extrapolate");
const width=xMax-xMin,height=yMax-yMin,raw=await im.readRasters({samples:[0],interleave:true,window:[xMin,yMin,xMax,yMax]}),nodata=im.getGDALNoData(),valid=h=>Number.isFinite(h)&&(nodata===null||h!==nodata);
if(!Array.from(raw).every(valid))throw Error("NoData inside local review window. Do not bridge it as real height.");
const [ac,ar]=sourceAt(lon0,lat0),cx=Math.floor(ac),cy=Math.floor(ar),u=ac-cx,v=ar-cy,at=(c,r)=>raw[(r-yMin)*width+(c-xMin)];
const reference=(1-v)*((1-u)*at(cx,cy)+u*at(cx+1,cy))+v*((1-u)*at(cx,cy+1)+u*at(cx+1,cy+1));
const firstLon=oLon+(xMin+shift)*dx,firstLat=oLat+(yMin+shift)*dy;
const points=[];for(let r=0;r<height;r++)for(let c=0;c<width;c++){const [e,n]=enu(firstLon+c*dx,firstLat+r*dy);points.push([Math.round(e*100),Math.round(n*100),Math.round((raw[r*width+c]-reference)*100)]);}
const data={revision:1,source:"Local single-band GeoTIFF in MapToGame backup; candidate relative relief, not a surveyed street datum.",sha256:crypto.createHash("sha256").update(fs.readFileSync(source)).digest("hex"),crs:"EPSG:4326",verticalCrs:keys.VerticalCSTypeGeoKey??null,verticalUnits:keys.VerticalUnitsGeoKey??null,pixelType:im.pixelIsArea()?"area":"point",sourceWindow:[xMin,yMin,xMax,yMax],sourceStepDegrees:[dx,dy],sourceFirstWgs84:[firstLon,firstLat],sourceUnitsAssumption:"MapToGame interprets samples as metres; vertical unit and datum are not declared by the source GeoTIFF.",anchor:[lon0,lat0],anchorSample:+reference.toFixed(4),columns:width,rows:height,packed:"[eastCm,northCm,relativeHeightCm] from source pixels. Quantisation is storage precision, not measurement accuracy.",points};
const body=JSON.stringify(data)+"\n";if(check){if(fs.readFileSync(output,"utf8")!==body)throw Error("Derived small relief crop differs");}else{fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,body);}
const heights=points.map(p=>p[2]/100);console.log(JSON.stringify({status:check?"verified":"saved",dimensions:[width,height],samples:points.length,estimatedSampleSpacingM:[Math.hypot(points[1][0]-points[0][0],points[1][1]-points[0][1])/100,Math.hypot(points[width][0]-points[0][0],points[width][1]-points[0][1])/100],absoluteReference:+reference.toFixed(3),relativeRangeM:[Math.min(...heights),Math.max(...heights)],verticalCrs:data.verticalCrs,datum:"unknown",extent:"rectangular cover including support rim; not a survey of private plots"}));
}finally{await raster.close();}