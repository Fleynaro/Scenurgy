"""Report one failed acquisition without changing any comparison or admission gate."""
import hashlib
import json
import math
import sys
from pathlib import Path


def load(path):
    return json.loads(path.read_text())


def r(value):
    return round(value,2)


def intersect(a,b,c,d):
    return max(0, min(b,d)-max(a,c))


def union(parts):
    total,end=0,None
    for a,b in sorted(parts):
        total += max(0,b-max(a,end if end is not None else a))
        end=max(b,end if end is not None else b)
    return total


def collect(folder):
    d=Path(__file__).resolve().parent
    control=load(d.parent.parent/"browser.json")
    roles=control["scenario"]["processes"]
    run=load(folder/"flight.json")
    scenario=load(folder/"summary.json")["common"]
    timing=load(folder/"timing.json")
    before=load(folder/"preflight.json")
    shape=load(d.parent.parent.parent.parent/"centre-split/summary.json")
    assert before["admit"] and len(before["intervals"])==3
    assert control["pin"]==shape["base"]=="52c3e2f89e6d8570aa42b0c9630760afb3dd0e04"
    assert not run["errors"] and run["last"]=="0:0" and run["variant"]=="A"
    for k in ("renderer","chromium","start"):
        assert scenario[k]==control["scenario"][k]
    assert scenario["processes"]!=roles
    assert scenario["processes"]==dict(roles,**{"tracing.mojom.tracingservice":1})
    for k in ("windows","fenceViews"):
        assert scenario[k]==control["scenario"][k][:len(scenario[k])]
    assert len(scenario["windows"])==3 and len(scenario["fenceViews"])==2
    assert scenario["bundle"]==load(d.parent.parent/"noise/contract.json")["buildA"]
    assert run["png"]==hashlib.sha256((folder/"end.png").read_bytes()).hexdigest()
    assert timing["mode"]=="trace" and timing["trace"]==dict(available=False,reason="buffer-lost")
    loads=(folder/"load").read_text().splitlines()
    def cpus(line):
        p=line.split()
        assert p[0]=="cpu"
        return [int(v) for v in p[1:9]]
    differential=[b-a for a,b in zip(cpus(loads[1]),cpus(loads[4]))]
    assert len(differential)==8 and min(differential)>=0 and sum(differential)>0
    steal=r(100*differential[7]/sum(differential))
    assert steal>5
    marks=timing["browser"]["marks"]
    tasks=timing["browser"]["records"]
    assert timing["browser"]["supported"] and len(tasks)==37 and not timing["browser"]["overflow"]
    assert all(math.isfinite(a) and math.isfinite(b) and b>=50 for a,b in tasks)
    client=load(folder/"clocks.json")["client"]
    assert client["origin"]==timing["browser"]["origin"]
    rows=run["rows"]
    jobs=sorted(load(folder/"workers.json"),key=lambda q:q["id"])
    assert [j["id"] for j in jobs]==list(range(1,21))
    for i in range(3):
        c,*owners=[j for j in jobs if j["epoch"]==i+1]
        assert not c["crop"] and c["slot"]==1
        assert [c["x"],c["z"]]==scenario["windows"][i]["page"]
        assert c["instances"]==shape["pages"][i]["centralInstances"]
        assert all(o["crop"] and o["slot"] in (1,2) for o in owners)
        assert [([o["x"],o["z"]],o["instances"]) for o in owners]==[
            ([int(n) for n in q["key"].split(":")],q["instances"]) for q in shape["claims"][i]]

    def event(epoch,name):
        found,=[x for x in rows if x.get("epoch")==epoch and x["name"]==name]
        return found["at"]
    def cover(a,b):
        pieces=[(max(a,l),min(b,l+u)) for l,u in tasks if intersect(a,b,l,l+u)]
        return dict(count=len(pieces),wallMs=r(union(pieces)))

    start=event(0,"start")
    assert marks["generate"]<marks["ready"]<marks["fly"]<=start<event(3,"gpu")<=marks["fence"]
    seq=[t for t in rows if t["name"]=="tick"]
    frames=[(l,u)for k,l,u,_ in client["intervals"] if k=="frame"]
    assert len(frames)==len(seq) and all(l<=t["at"]<=u for t,(l,u) in zip(seq,frames))
    swap=next(i for i,(l,u)in enumerate(frames) if l<=event(2,"commit")<=u)
    collision=next(i for i in range(swap+1,len(seq)) if seq[i]["blocked"])
    approach=seq[swap+1:collision+1]
    assert len(approach)==15
    first_end=event(2,"gpu")
    second_send=jobs[13]["sent"]
    assert all(t["at"]-t["dt"]>=first_end and t["at"]<=second_send and not t["blocked"] for t in approach[1:-1])
    worst=max(approach[1:-1],key=lambda t:t["dt"])
    guard=sorted((t for t in seq[collision+1:] if t["at"]-t["dt"]>=second_send
                  and t["at"]<=event(3,"commit")),key=lambda t:t["dt"])
    p95=guard[math.ceil(.95*len(guard))-1]
    phases=[]
    last=start
    for epoch in (2,3):
        current=[j for j in jobs if j["epoch"]==epoch]
        central=current[0]
        packet=event(epoch,"packet")
        reply=max(j["at"] for j in current)
        assert reply<=packet+1
        phase=[
            ("free",central["sent"]),("centre",central["at"]),("owners",min(reply,packet)),("delivery",packet),
            ("stage",event(epoch,"uploaded")),("drain",event(epoch,"warm")),("warm",event(epoch,"prepared")),
            ("publish",event(epoch,"commit")),("project",event(epoch,"render")),("fence",event(epoch,"gpu")),
        ]
        for name,t in phase:
            assert last<=t
            phases.append((epoch,name,last,t))
            last=t
    def window(a,b):
        overlap={}
        for k,l,u,_ in client["intervals"]:
            overlap[k]=overlap.get(k,0)+intersect(a,b,l,u)
        overlap["outsideObserved"]=b-a-overlap["frame"]-overlap["spare"]
        assert overlap["outsideObserved"]>=-.2
        return dict(wallMs=r(b-a),fromFlyStartMs=[r(a-start),r(b-start)],longtasks=cover(a,b),
                    phases=[dict(epoch=e,name=k,ms=r(intersect(a,b,l,u))) for e,k,l,u in phases if intersect(a,b,l,u)],
                    clientMs={k:r(v) for k,v in overlap.items() if r(v)})

    return dict(
        status="rejected", pin=control["pin"], crossings=2, exactReplies=20, endpointPng=run["png"],
        refs={"probe": "391bc590abe304097839bb6565dc9899ae90ccdb"},
        blockers=dict(preflight=before, postflightStealPct=steal, stopThresholdPct=5,
                      trace=timing["trace"], addedRoles={"tracing.mojom.tracingservice":1}),
        observation=dict(count=len(tasks),browserDrops=timing["browser"]["browserDrops"],overflow=timing["browser"]["overflow"],
                         enableToReady=window(marks["generate"],marks["ready"]),
                         processCpuWideWindow=timing["processCpu"],
                         worstSteadyApproach=window(worst["at"]-worst["dt"],worst["at"]),
                         pendingP95=window(p95["at"]-p95["dt"],p95["at"]),nPending=len(guard),
                         phases=[dict(epoch=e,phase=k,wallMs=r(u-l),longtasks=cover(l,u)) for e,k,l,u in phases]),
    )


if __name__=="__main__":
    if not __debug__:
        raise SystemExit("Enable assertions")
    print(json.dumps(collect(Path(sys.argv[1])),indent=2,allow_nan=False))
