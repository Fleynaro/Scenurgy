"""Offline stage attribution for one complete browser route. Times in ms."""
import json
import sys
from pathlib import Path

root = Path(sys.argv[1])
def read(stem):
    return json.loads((root / (stem+".json")).read_text())

trace = read("flight")
events = trace["rows"]
jobs = read("workers")
guards = read("guards")
clock = read("clocks")
summary = read("summary")
spans = clock["client"]["intervals"]
if not __debug__:
    raise SystemExit("Keep Python assertions enabled.")
assert trace["variant"]=="A" and not trace["errors"]
assert len(summary["samples"])==4 and len(summary["common"]["windows"])==5
assert [w["page"] for w in summary["common"]["windows"]]==[[-2,0],[-1,0],[0,0],[0,-1],[1,-1]]
assert trace["before"]["horizon"]=="0" and trace["before"]["apron"]=="0"
assert all(w["seed"]==909 and w["workers"]==2 and w["focus"]==[0,1,15,0] for w in summary["common"]["windows"])
assert all(q["kind"]=="compute.completed" for q in jobs)
assert all(s[1]<=s[2] for s in spans)
assert len(clock["remotes"])==2
def row(e,n):
    return next(item for item in events if item.get("epoch")==e and item["name"]==n)
def r(x):
    return round(x,1)
def length(a,b,c,d):
    return max(0,min(d,b)-max(a,c))
def partition(a,b):
    # "frame" encloses poll, pump, draw. Spare pumps run outside RAF.
    assert b>=a
    totals = {k:0. for k in ("frame","draw","pump","poll","spare")}
    samples=0
    max_draw=0
    max_pump=0
    for k,start,end,clear in spans:
        v=length(start,end,a,b)
        totals[k]+=v
        if k=="draw" and v:
            samples+=1
            max_draw=max(max_draw,v)
        if k in ("pump","spare"):
            max_pump=max(max_pump,v)
    frame=totals.pop("frame")
    totals["otherFrame"]=frame-totals["draw"]-totals["pump"]-totals["poll"]
    totals["betweenFrames"]=b-a-frame-totals["spare"]
    assert min(totals.values())>=-0.3, totals
    return dict(wall=r(b-a),**{k:r(v) for k,v in totals.items()},draws=samples,peakDraw=r(max_draw),peakPump=r(max_pump))

timings={}
for slot in clock["remotes"]:
    delta=slot["origin"]-clock["client"]["origin"]
    for record in slot["jobs"]:
        key=record["id"]
        assert key not in timings
        timings[key]={k:record[k]+delta for k in ("received","startedPost","posted")}
        timings[key]["epoch"]=record["epoch"]
assert len(jobs)==len(timings) and {t["id"] for t in jobs}==set(timings)
observations=[]
for q in jobs:
    t=timings[q["id"]]
    assert t["epoch"]==q["epoch"]
    # Independent realm clocks are quantized. Clamp only sub-ms skew.
    sent=q["sent"]
    received=t["received"]
    post=t["startedPost"]
    at=q["at"]
    assert min(received-sent,post-received,at-post,t["posted"]-post)>-1,(q,t)
    post=min(at,max(sent,post))
    received=min(post,max(sent,received))
    observations.append(dict(id=q["id"],slot=q["slot"],epoch=q["epoch"],crop=q["crop"],page=[q['x'],q['z']],instances=q["instances"],
        roundTrip=r(at-sent),inbound=r(received-sent),service=r(post-received),compute=r(q["workerMs"]),
        outgoingCall=r(t["posted"]-t["startedPost"]),outbound=r(at-post),outboundAttribution=partition(post,at)))

phases=[]
previous=row(0,"start")["at"]
for sample in summary["samples"]:
    e=sample["epoch"]
    ticket=[j for j in jobs if j["epoch"]==e]
    layers=[j for j in observations if j["epoch"]==e]
    centres=[j for j in ticket if not j["crop"]]
    assert len(centres)==1
    center=centres[0]
    packet,uploaded,warm,prepared,commit,render=[row(e,n)["at"] for n in ("packet","uploaded","warm","prepared","commit","render")]
    guard=next(g for g in guards if previous<g<=commit)
    last=max(j["at"] for j in ticket)
    assert abs(guard-center["sent"])<100 and last<=packet+1
    bounds=[("centre",center["sent"],center["at"]),("owners",center["at"],last),("delivery",last,max(last,packet)),
            ("staging",packet,uploaded),("drain",uploaded,warm),("warm",warm,prepared),("publish",prepared,commit)]
    ph={name:partition(a,b) for name,a,b in bounds}
    first=next(start for name,start,end,clear in spans if name in ("pump","spare") and start>=packet)
    assert first<=uploaded
    ph.update(firstPump=r(first-packet),epoch=e,page=[center["x"],center["z"]],guardToCommit=r(commit-guard),lead=r(guard-center["sent"]),
              clipped=sample["clipped"],maxOverlap=sample["overlapBytes"],slices=sample["slices"],
              workerReplies=len(layers),cacheHits=sample["hits"],
              serialSums={k:r(sum(j[k] for j in layers)) for k in ("compute","inbound","service","outbound","outgoingCall")},
              maxOutbound=max(layers,key=lambda j:j["outbound"])["id"])
    phases.append(ph)
    previous=render

sections=("centre","owners","delivery","staging","drain","warm","publish")
totals={name:{k:r(sum(p[name][k] for p in phases)) for k in ("wall","draw","pump","spare","poll","otherFrame","betweenFrames","draws")} for name in sections}
assert abs(sum(x["wall"] for x in totals.values()) - sum(x["guardToCommit"]+x["lead"] for x in phases)) <4
# Do not report instrumentation placeholders from the old materials experiment.
# The stock materials implementation has no per-constructor timing hooks.
for key in ("initial", "totals"):
    for name in ("materials", "sceneEntries", "constructorMs", "setup", "slowSetup", "slowConstructor"):
        summary["summary"][key].pop(name, None)
report=dict(pin="a3ac8af56739595dfd8b10547f0e4aec7260f53e",scenario=summary["common"],overall=summary["summary"],totals=totals,phases=phases,observations=observations)
# Detailed replay retains every job in the scratch output; the repository
# record contains only the four crossing rows, identity evidence and aggregates.
if "--compact" in sys.argv:
    report.pop("observations")
    report["centres"] = [{k:v for k,v in job.items() if k!="outboundAttribution"}
                         for job in observations if not job["crop"] and job["epoch"]>1]
    report["repliesIncludingInitial"] = len(jobs)
print(json.dumps(report,indent=2))
