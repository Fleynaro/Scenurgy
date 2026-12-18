"""Compile the two exterior cottage groups from one authorized street-source page."""
import argparse, json, math, runpy
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString, Point, Polygon, shape
from shapely.ops import transform
here=Path(__file__).resolve().parent
lib=runpy.run_path(str(here.parents[2]/"area/capture-area.py"))
ap=argparse.ArgumentParser(description=__doc__); ap.add_argument("page",type=Path)
page=json.loads(ap.parse_args().page.read_text(encoding="utf-8-sig"))
assert page["tile"]=="15/21491/9902"
def get(i):return next(f for f in page["features"] if f["source"]["index"]==i)
def g(i):return transform(lib["enu"],shape(get(i)["geometry"]))
def point(v):return [round(float(x),6) for x in v]
def vtx(p,y):return point([*p[:1],y,p[1]])
def tris(geo,fn):
 return [[vtx(p,fn(p)) for p in list(t.exterior.coords)[:3]]
         for g0 in lib["geoms"](geo,"Polygon") for t in lib["geoms"](constrained_delaunay_triangles(g0),"Polygon") if t.area>1e-8]
# End face in the original signed ring, plus shape and visible eave height.
settings={931:(3,"gable",3.80),1045:(7,"halfHip",4.39),930:(4,"shed",2.32),1043:(7,"archive",3)}
def pack(i):
 f=get(i); original=g(i); right={930:931,1043:1045}.get(i); parent=g(right) if right else None
 p=original.difference(parent) if parent else original
 assert p.geom_type=="Polygon" and not p.interiors
 h=f["properties"]["height"]; front,kind,eave=settings[i]
 ref=list(original.exterior.coords)[:-1]; guide=LineString([ref[front],ref[(front+1)%len(ref)]])
 raw=list(p.exterior.coords)[:-1]; opposite=raw[1:]+raw[:1]
 if parent is not None:
  front=max(range(len(raw)),key=lambda j:LineString([raw[j],opposite[j]]).intersection(guide.buffer(.00001)).length)
 shared=[j for j,(a,b) in enumerate(zip(raw,opposite)) if parent is not None and
        Point([(a[k]+b[k])*.5 for k in range(2)]).distance(parent.boundary)<.00001]
 a,b=raw[front],raw[(front+1)%len(raw)]; length=math.dist(a,b)
 u=((b[0]-a[0])/length,(b[1]-a[1])/length); n=(u[1],-u[0])
 dot=lambda p,c:p[0]*c[0]+p[1]*c[1]
 a0,b0=min(dot(q,u) for q in raw),max(dot(q,u) for q in raw)
 c0,d0=min(dot(q,n) for q in raw),max(dot(q,n) for q in raw); mid=(a0+b0)*.5
 slope=(h-eave)/((b0-a0)*.5)
 at=lambda x,y:(x*u[0]+y*n[0],x*u[1]+y*n[1])
 planes=[(slope,0,eave-a0*slope),(-slope,0,eave+b0*slope)]
 if kind=="halfHip":
  # The witnessed short end slopes start above the uninterrupted masonry band.
  run=(d0-c0)*.16; rise=(h-eave)*.63
  planes.extend([(0,rise/run,h-rise-c0*rise/run),(0,-rise/run,h-rise+d0*rise/run)])
 if kind=="shed":planes=[(0,(h-eave)/(d0-c0),eave-(h-eave)*c0/(d0-c0))]
 if kind=="archive":planes=[(0,0,h)]
 def y(q):
  x,z=dot(q,u),dot(q,n);return min(c*x+d*z+e for c,d,e in planes)
 def clip(poly,cp):
  result=[]
  for j,z in enumerate(poly):
   w=poly[(j+1)%len(poly)]; s=cp[0]*z[0]+cp[1]*z[1]+cp[2];t=cp[0]*w[0]+cp[1]*w[1]+cp[2]
   if s> -1e-8:result.append(z)
   if s*t< -1e-15:
    q=s/(s-t); result.append((z[0]+(w[0]-z[0])*q,z[1]+(w[1]-z[1])*q))
  return result
 roof=[]; margins=[]
 for c,pl in enumerate(planes):
  pp=[(a0-3,c0-3),(b0+3,c0-3),(b0+3,d0+3),(a0-3,d0+3)]
  for q,other in enumerate(planes):
   if q!=c:pp=clip(pp,[b-a for a,b in zip(pl,other)])
  if len(pp)>=3:roof+=tris(p.intersection(Polygon([at(*q) for q in pp])),y)
 for j,a in enumerate(raw):
  b=raw[(j+1)%len(raw)]; cuts=[0.,1.]
  for c,pl in enumerate(planes):
   for other in planes[c+1:]:
    def v(q):return (pl[0]-other[0])*dot(q,u)+(pl[1]-other[1])*dot(q,n)+pl[2]-other[2]
    s,t=v(a),v(b)
    if s*t< -1e-14:cuts.append(s/(s-t))
  qs=[(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t) for t in sorted(set(cuts))]
  margins.append([vtx(q,y(q)) for q in qs])
 proj=lambda t:Polygon([(x,z) for x,_,z in t]).area
 assert abs(sum(map(proj,roof))-p.area)<.00015
 return {"index":i,"id":f["source"]["id"],"partId":f["source"]["partId"],"height":h,"front":front,
         "form":kind,"eave":eave,"sourceAreaM2":round(original.area,6),"sharedEdges":shared,"planAreaM2":round(p.area,6),"ring":[point(r) for r in raw],
         "roof":roof,"cap":tris(p,lambda q:h),"margins":margins}
ids=(931,930,1045,1043)
assert 0<g(931).intersection(g(930)).area<.03 and 0<g(1045).intersection(g(1043)).area<.15
out={"schema":"scenurgy.slobodskaya-east-cottages.v1","tile":page["tile"],"frame":page["frame"]["id"],
 "vectorSha256":page["source"]["vectorSha256"],"parts":list(map(pack,ids)),
 "witness":["1408459296_648985820_23_1759224874","1408459976_648988852_23_1759224881"],
 "unchangedRoad":{"id":"16017385","lastPublicPoint":[505.881906,54.622709],"unconfirmedBarrierIndex":650}}
(here/"source.json").write_text(json.dumps(out,separators=(",",":"),allow_nan=False)+"\n",encoding="utf-8",newline="\n")
