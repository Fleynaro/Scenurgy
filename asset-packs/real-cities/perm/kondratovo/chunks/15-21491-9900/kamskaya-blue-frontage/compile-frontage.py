"""Export the small photographed public-facing context of the Kamskaya row."""
import json, math, sys
from pathlib import Path
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

here=Path(__file__).parent
base=Path(sys.argv[1])
load=lambda p:json.loads(p.read_text(encoding="utf-8-sig"))
poses=load(base/"kamskaya-blue-house-meta.json")["blue"]

def mm(v):return [round(float(c),3) for c in v]

def locate(picks):
    rays=[]
    for i,px,py in picks:
        v=poses[i]
        pitch=-math.atan2(2.4,v["d"]);r=math.tan(math.pi/8)
        u=(2*(px+.5)/784-1)*r
        t=(240-py-.5)*r/392
        yaw=math.radians(v["yaw"])+math.atan2(u,math.cos(pitch)-t*math.sin(pitch))
        A,B=math.cos(yaw),-math.sin(yaw)
        rays.append((A,B,A*v["e"]+B*v["n"],v["p"]["id"],px,py))
    aa=sum(a*a for a,b,*_ in rays); ab=sum(a*b for a,b,*_ in rays)
    bb=sum(b*b for a,b,*_ in rays); ac=sum(a*c for a,b,c,*_ in rays); bc=sum(b*c for a,b,c,*_ in rays)
    det=aa*bb-ab*ab
    assert det>.25
    at=((ac*bb-bc*ab)/det,(bc*aa-ac*ab)/det)
    residual=max(abs(a*at[0]+b*at[1]-c) for a,b,c,*_ in rays)
    return at,residual,[{"station":sid,"pixel":[px,py]} for _,_,_,sid,px,py in rays]

# The large tree's visible ground contact, and the same fence post next
# to the red masonry return, read independently in three public bearings.
tree,tree_error,tree_refs=locate([(0,316,413),(1,61,329),(4,225,270)])
end,end_error,fence_refs=locate([(2,544,258),(4,610,232),(5,345,193)])
assert tree_error<.5 and end_error<.12
house=load(here.parent/"kamskaya-blue-timber/house.generated.json")["groups"]["1580452604"]
courts=load(here.parent/"kamskaya-house-23/house.generated.json")["groups"]["4178889903"]
a,b=house["facade"][0],house["facade"][-1]
d=math.dist(a[:2],b[:2]);length=9.
axis=LineString([end,(end[0]+length*(a[0]-b[0])/d,end[1]+length*(a[1]-b[1])/d)])
# Only the corroborated run in front of the red return; beyond this point
# the imagery has vehicle occlusion, so neither a gate nor a turn is inferred.
roads=unary_union([Polygon(t) for ts in load(here.parent/"west-kamskaya-continuation/link.generated.json")["cells"].values() for t in ts])
sidewalk=unary_union([Polygon(t) for rr in load(here.parent/"west-kamskaya-sidewalk/sidewalk.generated.json")["cells"].values() for r in rr if r["kind"]=="walk" for t in r["triangles"]])
houses=unary_union(
    [Polygon([(t[0],t[1]),(t[2],t[3]),(t[4],t[5])]) for t in house["plans"]] +
    [Polygon([(t[1],t[2]),(t[3],t[4]),(t[5],t[6])]) for t in courts["tops"]])
hard=unary_union([roads,sidewalk,houses])
clearance={"treeToPublicWalkM":Point(tree).distance(sidewalk),"fenceToPublicWalkM":axis.distance(sidewalk),
           "treeToSourceRoadM":Point(tree).distance(roads),"fenceToSourceRoadM":axis.distance(roads),
           "fenceToModelledHouseM":axis.distance(houses)}
assert Point(tree).distance(hard)>2.0 and axis.distance(hard)>4.0
height,radius,trunk=6.3,2.38,.145
bounds=Point(tree).buffer(radius+.90).union(axis.buffer(.12)).bounds
out={"frame":"perm-kondratovo-enu-v1","owner":"x0-z6","bounds":mm(bounds),
     "tree":{"at":mm(tree),"heightM":height,"crownRadiusM":radius,"trunkRadiusM":trunk,
             "maxBearingResidualM":round(tree_error,3),"picks":tree_refs},
     "fence":{"axis":[mm(q) for q in axis.coords],"observedLengthM":length,"heightM":1.66,
              "northPostBearingResidualM":round(end_error,3),"southEnd":"partial run before occlusion","picks":fence_refs},
     "minimumDistances":{k:round(v,3) for k,v in clearance.items()}}
(here/"relation.generated.json").write_text(json.dumps(out,separators=(",",":"))+"\n",encoding="utf-8")
print(out)