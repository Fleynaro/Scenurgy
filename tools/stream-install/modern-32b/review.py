"""Seal the new A pilot, or compare its held-out exact identities with a fresh pair."""
import json
import math
import sys
from pathlib import Path

BASE="32b801df28fbd08f29b1a19fa1215463cb140627"
TREE="513a0818c110e50699aa0ea98fe71090d4029a5d"
PAGES=[[-2,0],[-1,0],[0,0],[0,-1],[1,-1]]


def load(path):
    return json.loads(path.read_text())


def r(x):return round(x,1)


def stats(xs):
    vals=sorted(xs)
    assert vals and vals[0]>=0 and all(math.isfinite(v) for v in vals)
    def rank(f):return r(vals[math.ceil(f*len(vals))-1])
    return dict(n=len(vals),p50=rank(.5),p95=rank(.95),max=rank(1))


def steal(path):
    fields=path.read_text().splitlines()
    a,b=([int(n) for n in s.split()[1:9]] for s in (fields[1],fields[4]))
    delta=[y-x for x,y in zip(a,b)]
    assert len(delta)==8 and min(delta)>=0 and sum(delta)>0
    return round(100*delta[7]/sum(delta),2)


def trial(root,name):
    path=root/name
    summary=load(path/"summary.json")
    breakdown=load(path/"breakdown.json")
    run=load(path/"flight.json")
    process=load(path/"process-pss.json")
    manifest={row.split()[1]:row.split()[0] for row in (root/"build.sha256").read_text().splitlines()}
    bundle=[manifest[f"{name[0]}/browser/{p}.js"] for p in ("app","generation.worker")]
    identity=summary["common"]
    assert identity["bundle"]==bundle and breakdown["scenario"]==identity and breakdown["pin"]==BASE
    common={k:v for k,v in identity.items() if k!="bundle"}
    assert common["scenario"]==dict(name="Hillside homes",x="-2",z="0",radius="0",horizon="0",lod="1",count=4)
    assert common["processes"]=={"browser":1,"zygote":2,"network.mojom.networkservice":1,"gpu":1,"renderer":1}
    assert common["chromium"]=="134.0.6998.35" and "SwiftShader" in common["renderer"]
    assert [w["page"]for w in common["windows"]]==PAGES
    assert all(w["seed"]==909 and w["workers"]==2 and w["focus"]==[0,1,15,0] for w in common["windows"])
    assert len(common["fenceViews"])==4 and run["variant"]=="A" and not run["errors"]
    assert process["complete"] and process["samples"]>0
    samples=summary["samples"];obs=summary["summary"]
    assert [z["epoch"] for z in samples]==[2,3,4,5]
    assert all(not z["hits"] and not z["preview"] for z in samples)
    assert all(not z["glActivation"]["bufferData"] and not z["glActivation"]["texImage2D"] for z in samples)
    jobs=sorted(breakdown["observations"],key=lambda j:j["id"])
    assert [j["id"] for j in jobs]==list(range(1,len(jobs)+1))
    groups=[[j for j in jobs if j["epoch"]==i] for i in range(1,6)]
    centres=[g[0] for g in groups]
    assert len(jobs)==sum(map(len,groups))
    assert all(j["page"]==p and not j["crop"] and j["slot"]==1 for j,p in zip(centres,PAGES))
    assert all(j["crop"] and j["slot"] in (1,2) for group in groups for j in group[1:])
    claims=[{k:j[k]for k in ("id","epoch","crop","page","instances")} for j in jobs]
    clocks=load(path/"clocks.json")["client"]["intervals"]
    def gaps(key,edge):
        ts=[span[edge] for span in clocks if span[0]==key]
        return stats([b-a for a,b in zip(ts,ts[1:])])
    disc=stats([x["dt"] for x in run["rows"] if x["name"]=="tick"])
    hold=[z["clipped"] for z in samples]
    row=dict(name=name,bundle=bundle,hostStealPct=steal(path/"load"),startupMs=obs["startup"],
             gatewayMs=obs["initial"]["workerRequest"], coldCentreMs=centres[0]["service"],
             warmCentreMs=r(sum(j["service"]for j in centres[1:])),
             holdMs=hold,hold=stats(hold),totalHoldMs=r(sum(hold)),
             tick=disc,frame=gaps("frame",1),draw=gaps("draw",2),flightToLastGpuMs=obs["flight"],
             pssMiB=obs["pssMiB"],rolesMiB=obs["rolesAtPeakMiB"],slotHistory=[
                 "".join(str(j["slot"]) for j in group[1:]) for group in groups],
             guardToCommitMs=[x["guardToCommit"]for x in breakdown["phases"]])
    return (common,claims),row


if __name__=="__main__":
    if not __debug__:raise SystemExit("Run with assertions")
    root,mode=Path(sys.argv[1]),sys.argv[2]
    assert (root/"pin").read_text().split()==[BASE,TREE]
    names={"smoke":["A0"],"AB":["A1","B1"],"BA":["B2","A2"]}[mode]
    data=[trial(root,n)for n in names]
    (common,claims),_=data[0]
    for (other,requests),row in data:
        assert (other,requests)==(common,claims),row["name"]
    if mode!="smoke":
        ref=load(root/"smoke.json")
        assert (ref["pin"],ref["tree"])==(BASE,TREE)
        assert (ref["scenario"],ref["claims"])==(common,claims)
    print(json.dumps(dict(pin=BASE,tree=TREE,mode=mode,scenario=common,claims=claims,trials=[
        row for _,row in data]),indent=2,allow_nan=False))
