"""Select unchanged pavement triangles wholly described by public imagery.
Road medians, width, original meshes and neighboring triangle data are inputs.
"""
import argparse
import hashlib
import json
from pathlib import Path
from shapely.geometry import LineString,Polygon
from shapely.ops import substring,unary_union

HERE=Path(__file__).parent
SOURCE=HERE/'surfaces.generated.json'
# Inside the ends of the paired photo stations' projections, never the full
# lengths of the two axes. A triangle that crosses a cap keeps the old material.
WITNESSES={
 "3497149":{"finish":"rolledGravel","window":[22.05,206.20],"panoramas":["1408444061","1408451798","1408458950"],"date":"2025-09-25"},
 "11855555":{"finish":"compactedEarth","window":[24.40,238.45],"panoramas":["1408475384","1408480974","1408484595","1408488466"],"date":"2025-09-25"},
}
def main():
 parser=argparse.ArgumentParser()
 parser.add_argument('--check',action='store_true')
 opt=parser.parse_args()
 data=json.loads(SOURCE.read_text(encoding='utf-8'));layout={};metrics={}
 for axis,entry in WITNESSES.items():
  line=LineString(max(data['axes'][axis]['parts'],key=lambda x:LineString(x).length))
  a,b=entry['window'];zone=substring(line,a,b).buffer(3.355,cap_style='flat',join_style='mitre',mitre_limit=3)
  selected=[];area=0
  for key,cell in data['cells'].items():
   for ix,v in enumerate(cell.get('road',[])):
    t=Polygon(v)
    # 5 mm geometric allowance covers ENU rounding, not a lane-width expansion.
    if not zone.covers(t):
     continue
    rec=layout.setdefault(key,{})
    if str(ix) in rec:
     raise ValueError(f'Observed intervals overlap at {key}/{ix}')
    rec[str(ix)]={'axis':axis,'finish':entry['finish'],'vertices':v}
    selected.append(t);area+=t.area
  span=line.intersection(unary_union(selected)).length
  if span < 100:
   raise ValueError(f'No continuous observed reach for {axis}')
  metrics[axis]={**entry,"wholeTriangleCount":len(selected),"m2":round(area,3),"centerlineCoverageM":round(span,3)}
 result={'sourceSha256':hashlib.sha256(SOURCE.read_bytes().replace(b"\r\n",b"\n")).hexdigest(),'segments':metrics,'cells':layout}
 text=json.dumps(result,separators=(',',':'),sort_keys=True)+'\n'
 file=HERE/'observed-ground.generated.json'
 if opt.check:
  if text != file.read_text(encoding='utf-8'):
   raise SystemExit('Observed soil/gravel tags do not match the current archive mesh')
 else:
  file.write_text(text,encoding='utf-8',newline='\n')
 print([(a,x['wholeTriangleCount'],x['centerlineCoverageM'],x['m2']) for a,x in metrics.items()])
if __name__=='__main__':
 main()
