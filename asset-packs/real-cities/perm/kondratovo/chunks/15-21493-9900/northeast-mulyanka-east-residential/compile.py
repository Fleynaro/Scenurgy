"""Bake original road/landscape positions and unscaled building envelopes."""
import argparse,json
from math import floor
from shapely.affinity import rotate,translate
from pathlib import Path
from shapely import unary_union,constrained_delaunay_triangles
from shapely.geometry import Polygon,LineString,Point,box
P=Path(__file__).parent
def read(p):return json.loads(p.read_text(encoding="utf-8"))
def pieces(s):
 if s.geom_type=="Polygon" and not s.is_empty:yield s
 elif hasattr(s,"geoms"):
  for g in s.geoms:yield from pieces(g)
def polygon(r):return Polygon(r[0],r[1:])
def tris(poly,scale):
 return [q for p in pieces(poly) for t in constrained_delaunay_triangles(p).geoms
  if t.area>2e-6 and Polygon(q:=[[round(x*scale,4 if scale==1 else 0),round(y*scale,4 if scale==1 else 0)]
   for x,y in t.exterior.coords[:3]]).area>0]
def verify(raw,id):
 ev=raw["facade"][id]
 ar=raw["building"][id]["rings"][0]
 # Verify positive-facing normals against the actual stations for the newly
 # read sides, not against the direction of their chosen thumbnail.
 for k,rec in ev["typedNormals"].items():
  fa,fb=ar[int(k):int(k)+2];vx,vz=fb[0]-fa[0],fb[1]-fa[1]
  L=(vx*vx+vz*vz)**.5;out=(-vz/L,vx/L)
  assert sum(u*v for u,v in zip(out,rec["normal"]))>.99999
  q=rec["camera"];f=sum((c-(fa[i]+fb[i])*.5)*out[i] for i,c in enumerate(q))
  assert f>1.1 and abs(f-rec["cameraFrontM"])<.0002
 q=ev["entry"]
 target=Point(q["center"]);stage=LineString(raw["route"][q["approach"]]["axis"])
 assert LineString(ar[q["edge"]:q["edge"]+2]).distance(target)<.0001 and stage.distance(target)<5
def bake(raw):
 window=unary_union([box(*q) for q in raw.get("siteWindows",[raw["bounds"]])])
 houses={i:polygon(q["rings"]) for i,q in raw["building"].items()}
 assert all(q.is_valid and window.contains(q) for q in houses.values())
 share=raw["sharedFacade"];a,b=share["a"],share["b"]
 def edge(i,k):
  return LineString(raw["building"][i]["rings"][0][k:k+2])
 seam=edge(a,share["aEdge"])
 assert seam.equals(edge(b,share["bEdge"])) and houses[a].intersection(houses[b]).area<1e-8
 building=unary_union(list(houses.values()))
 group=lambda category:unary_union([LineString(x["axis"]).buffer(x["nominalWidthM"]/2,cap_style="flat",join_style="round",quad_segs=3) for x in raw["route"].values() if x["group"]==category]).intersection(window)
 portal=raw["facade"]["105884744"]["portal"]
 arcade=Polygon(portal["footprint"])
 assert arcade.is_valid and arcade.area>38 and set(map(int,portal["opening"]))=={3,31}
 solid=building.difference(arcade)
 road=group("road").difference(solid)
 walk=group("walk").difference(unary_union([building,road]))
 green=unary_union([polygon(k) for q in raw["green"].values() for k in q["polygon"]]).intersection(window).difference(unary_union([building,road,walk]))
 for id in ("105878937","105884744"):
  verify(raw,id)

 passage_axis=LineString(raw["route"][portal["route"]]["axis"]).intersection(houses["105884744"])
 assert passage_axis.geom_type=="LineString" and abs(passage_axis.length-portal["axisLengthM"])<.001
 assert passage_axis.difference(road.buffer(.004)).length<.003
 for q in raw["junctions"]:
  # An interior surveyed shared point need not be duplicated as a vertex
  # of the other line. A short gap below mapped road width is recorded.
  for k in ("a","b"):
   axis=raw["route"][q[k]]["axis"]
   assert LineString(axis).distance(Point(q["at"]))<q.get("tolM",.002), (q,k,LineString(axis).distance(Point(q["at"])))
  assert unary_union([road,walk]).buffer(.004).covers(Point(q["at"]))
 assert all(a.intersection(b).area<1e-7 for a,b in [(road,walk),(road,green),(road,solid),(walk,green),(walk,building),(green,building)])
 court=read(P/"observed-court-source.json")
 assert all(raw["route"][k]["group"]=="walk" for k in court["linkedSourcePaths"])
 # This inferred surface can replace grass underneath, but cannot take over
 # the surveyed public crossings, drive lanes or measured house outlines.
 rubber=unary_union([Polygon(q) for q in court["nominalRubberRings"]]).difference(unary_union([building,road,walk]).buffer(.035)).intersection(window)
 green=green.difference(rubber)
 assert rubber.is_valid and rubber.area>375
 assert max(rubber.intersection(g).area for g in (road,walk,building,green))<1e-8
 for fixture in court["fixtures"]:
  w,h=fixture["half"];x,y=fixture["at"]
  footprint=translate(rotate(box(-w,-h,w,h),fixture["bearing"],origin=(0,0)),x,y)
  assert rubber.covers(footprint), (fixture["id"],float(footprint.difference(rubber).area))
 lawn_evidence=read(P/"observed-park-lawn.json")
 # Only fill photo-supported blank patches: keep archived lawn, property
 # boundaries, park fixtures, and public pavement all in their previous slots.
 lawn=Polygon(lawn_evidence["nominalLawnRing"]).intersection(window).difference(unary_union([building,road,walk,rubber,green]))
 assert lawn.is_valid and lawn.area>280
 assert max(lawn.intersection(g).area for g in (building,road,walk,rubber,green))<1e-8
 lawns=unary_union([green,lawn])
 for g in lawn_evidence["observedShrubMasses"]:
  footprint=Point(g["at"]).buffer(g["r"]+.025)
  assert lawns.covers(footprint), (g["at"],round(footprint.difference(lawns).area,6))
 # Let the viewer retain a modest untextured base for this disconnected preview
 # region. This is like the other neutral outer pads, not reconstructed terrain.
 layers={"road":road,"walk":walk,"green":green,"rubber":rubber,"observedLawn":lawn,"site":window}
 owner={};cells={};bounds={}
 def grow(k,x,z):
  a=bounds.get(k,[x,z,x,z]);bounds[k]=[min(a[0],x),min(a[1],z),max(a[2],x),max(a[3],z)]
 for e in range(floor(raw["bounds"][0]/96),floor(raw["bounds"][2]/96)+1):
  for n in range(floor(raw["bounds"][1]/96),floor(raw["bounds"][3]/96)+1):
   k=f"x{e}-z{n}";cell=box(96*e,96*n,96*(e+1),96*(n+1))
   for q,v in layers.items():
    ts=tris(v.intersection(cell),1000)
    if not ts:continue
    cells.setdefault(k,{})[q]=ts
    for x,z in (p for t in ts for p in t):grow(k,x/1000,z/1000)
 for i,q in houses.items():
  rx,rz,RX,RZ=q.bounds;k=f"x{floor(((rx+RX)/2)/96)}-z{floor(((rz+RZ)/2)/96)}"
  grow(k,rx,rz);grow(k,RX,RZ)
  roof=tris(q,1);assert abs(sum(Polygon(t).area for t in roof)-q.area)<.02
  owner[i]=dict(cell=k,bounds=[rx,rz,RX,RZ],roof=roof)
 # Place sparse procedural samples only well inside retained verified green;
 # the archive does not locate the individual tree trunks.
 tree=[]
 for i in ("3497135","4320361","4320359","3497133","3155407","1524102","4320364","1884142","3497134","3155404","3155403","1524100"):
  q=unary_union([polygon(r) for r in raw["green"][i]["polygon"]]).intersection(green).buffer(-2.2)
  if q.is_empty:continue
  t=q.representative_point();x,z=round(t.x,3),round(t.y,3)
  k=f"x{floor(x/96)}-z{floor(z/96)}"
  tree.append(dict(ref=i,cell=k,e=x,n=z))
 metrics=dict(photoLawnM2=round(lawn.area,3),photoShrubMasses=len(lawn_evidence["observedShrubMasses"]),courtRubberM2=round(rubber.area,3),courtApparatus=len(court["fixtures"]),groups=len(owner),reviewedFaces=sum(len(q["face"]) for q in raw["facade"].values()),
  roadM2=round(road.area,3),walkM2=round(walk.area,3),greenM2=round(green.area,3),junctions=len(raw["junctions"]),
  hiddenSeamM=round(seam.length,4),arcadeM2=round(arcade.area,4),arcadeAxisM=round(passage_axis.length,3),archiveOverlapM2=round(houses[a].intersection(houses[b]).area,7))
 return dict(bounds=bounds,cells=cells,owners=owner,trees=tree,metrics=metrics)
if __name__=="__main__":
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--check",action="store_true");args=parser.parse_args()
 result=bake(read(P/"source.json"))
 payload=(json.dumps(result,sort_keys=True,separators=(",",":"))+"\n").encode()
 out=P/"generated.json"
 if args.check and out.read_text(encoding="utf-8").encode()!=payload:raise SystemExit("East Mulyanka residential bake changed")
 if not args.check:out.write_bytes(payload)
 print(result["metrics"],result["bounds"],"trees",len(result["trees"]))
