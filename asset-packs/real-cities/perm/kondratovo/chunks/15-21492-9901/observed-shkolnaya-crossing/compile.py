"""Clip the archived crossing and approaches against the previously published deck."""
import argparse,runpy,json,math
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString,Polygon,Point
HERE=Path(__file__).resolve().parent
SCHOOL=HERE.parent/'yablokova-school-link'
COMMON=runpy.run_path(str(HERE.parent/'yablokova-public-advance'/'compile-public-advance.py'))
ribbon,tris=COMMON['ribbon'],COMMON['tris']
def read(p):return json.loads(Path(p).read_text(encoding="utf-8"))
def main():
 s=read(HERE/'source.json')
 previous=read(SCHOOL/'school-link.generated.json')
 allp=previous['cells']['x10-z9']
 def serialized(lines):
  return unary_union([Polygon([(x/1000,z/1000) for x,z in t]) for t in lines])
 highway=serialized(allp['352128'])
 oldwalk=unary_union([serialized(v) for k,v in allp.items() if k!='352128'])
 a,b=s['crossing']['points']; d=math.dist(a,b);tx=(b[0]-a[0])/d;tz=(b[1]-a[1])/d
 assert s['walks'][0]['points'][-1]==a and s['walks'][1]['points'][0]==b
 assert s['walks'][1]['points'][-1]==read(SCHOOL/'school-link.source.json')['walks'][0]['points'][0]
 claim=highway.union(oldwalk)
 surf={}
 for p in s['walks']:
  part=ribbon(p['points'],p['widthM']).difference(claim)
  surf[p['id']]=part
  claim=claim.union(part)
 def pt(u,v):return [a[0]+u*tx-v*tz,a[1]+u*tz+v*tx]
 # The archived line starts on the deck and continues beyond it to the mapped footway.
 pad=ribbon([a,b],1.75).difference(claim)
 if pad.area>.02:surf['signed-edge-pad']=pad
 # Both source lines share b. Their clip caps have differing bearings; a
 # half-width joint eliminates the pavement notch without adding a route.
 seam=Point(b).buffer(.875,quad_segs=12)
 joined=claim.union(pad)
 joint=seam.difference(joined)
 assert joint.area>.02
 surf['signed-edge-joint']=joint
 seamGap=seam.difference(joined.union(joint)).area
 assert seamGap<1e-8
 axis=LineString([a,b]); active=highway.buffer(-.040).intersection(axis)
 assert active.geom_type=='LineString'
 lo=axis.project(active.boundary.geoms[0]); hi=axis.project(active.boundary.geoms[1])
 lo,hi=min(lo,hi),max(lo,hi)
 step=(hi-lo-.36)/6
 for i in range(6):
  # Six visible bars, clipped to the unchanged road deck with a narrow border.
  u=lo+.20+i*step; v0=-1.24+.025*(i%3);v1=1.28-.02*(i%2);w=.48
  q=Polygon([pt(u,v0),pt(u+w,v0),pt(u+w,v1),pt(u,v1)])
  q=q.intersection(highway.buffer(-.040))
  assert q.area>.72, (i,q.area)
  surf['stripe-'+str(i)]=q
 # The tiny west anchor can lie wholly on the already-published deck.
 empty=[name for name,p in surf.items() if p.area<=.012]
 surf={name:p for name,p in surf.items() if name not in empty}
 cells={name:tris(p) for name,p in surf.items()}
 faces=[xy for item in cells.values() for tri in item for xy in tri]
 bounds=[(f(p[j] for p in faces)+e)/1000 for f,e in ((min,-.3),(max,.3)) for j in (0,1)]
 p=previous['bounds']['x10-z9']
 assert p[0]<=bounds[0]<=bounds[2]<=p[2] and p[1]<=bounds[1]<=bounds[3]<=p[3]
 walks=[v for k,v in surf.items() if not k.startswith('stripe')]
 assert max((a.intersection(b).area for a in walks for b in [highway,oldwalk]),default=0)<=1e-8
 return {'bounds':bounds,'triangles':cells,'metrics':{'paintAreaM2':round(sum(v.area for k,v in surf.items() if k.startswith('stripe')),4),'walkM2':round(sum(p.area for p in walks),4),'alreadyOnDeck':empty,'pavingJointGapM2':round(seamGap,8),'pavingRampStartM':round(hi+.04,5),'pavingRampEndM':round(d-.06,5),'walkLengthsM':{p['id']:round(LineString(p['points']).length,4) for p in s['walks']}}}
if __name__=='__main__':
 cli=argparse.ArgumentParser(description=__doc__);cli.add_argument('--check',action='store_true')
 result=json.dumps(main(),separators=(',',':'),sort_keys=True)+'\n';dst=HERE/'generated.json'
 if cli.parse_args().check: assert dst.read_text(encoding='utf-8')==result
 else: dst.write_text(result,encoding='utf-8')
 print(main()['metrics'])
