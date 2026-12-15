"""Read one completed stock flight. Do not schedule or draw anything."""
import json
import sys
from pathlib import Path

base = "52c3e2f89e6d8570aa42b0c9630760afb3dd0e04"
tree = "c40a69f40c013bfcc071a242bb155529d77604f2"
root = Path(sys.argv[1])
if not __debug__:
    raise SystemExit("Assertions required")

def read(name):
    return json.loads((root / (name + ".json")).read_text())

trace = read("centre")
stages = read("record")
clocks = read("clocks")["client"]["intervals"]
ticks = trace["pump"]
events = read("flight")["rows"]
jobs = read("workers")
assert stages["pin"] == base
assert len(stages["phases"]) == 4
assert len(trace["groups"]) > 0
assert all(row[5] == (6 if row[1] else 3) and row[6:] == [64, 2097152] for row in ticks)
load = (root / "load").read_text().splitlines()
assert len(load) == 6
delta = [int(b)-int(a) for a,b in zip(load[1].split()[1:9],load[4].split()[1:9])]
host = dict(start=load[0],end=load[3],load1=[float(load[i].split()[0]) for i in (2,5)],
            hostStealPct=round(100*delta[7]/sum(delta),2))

def at(epoch, name):
    return next(v["at"] for v in events if v["name"] == name and v.get("epoch") == epoch)

def stamp(epoch, size):
    (one,) = [row for row in trace["stamps"] if row[0] == epoch and len(row)==size]
    return one

def stats(groups):
    elapsed = [g[2]-g[1] for g in groups if g[1] > 0]
    return dict(groups=len(groups),occurrences=sum(g[3] for g in groups),
                incomingBytes=sum(g[5] for g in groups),
                setupMs=round(sum(elapsed),2),largestSetupMs=round(max(elapsed, default=0),2))

def prefix(groups, allowed):
    n=0
    while n<len(groups) and allowed(groups[n]):
        n+=1
    return groups[:n]

def centre(g):
    return g[3] == g[4]

def preparedAlone(g):
    # Entire instance vector, new mesh, disabled, no old template or image.
    return centre(g) and g[1] and g[5] and not (g[6] or g[7]) and g[9]

def isolated(g):
    # Also exclude reuse of any active mesh's material for the strict count.
    return preparedAlone(g) and not g[8]

def measure(phase):
    e = phase["epoch"]
    _, admitted, tagged, n, owners, sourceBytes = stamp(e,6)
    _, done = stamp(e,2)
    _, live, taggedLive, old = stamp(e,4)
    pages = [j for j in jobs if j["epoch"]==e]
    (visible,) = [j for j in pages if not j["crop"]]
    external = [j for j in pages if j["crop"]]
    packet, uploaded = at(e,"packet"), at(e,"uploaded")
    assert visible["instances"] == n and len(external) == owners and owners
    assert admitted<=tagged<=min(j["sent"] for j in external)<=done<=packet<=live<=uploaded
    assert phase["cacheHits"]==0
    # Stop the provisional interval before final assembly, distinct from the
    # final passive response listener (whose delivery order is not fixed).
    groups = [g for g in trace["groups"] if g[0] == e]
    assert all(g[3]>0 and 0<=g[4]<=g[3] for g in groups)
    assert all(not g[1] or (live<=g[1]<=g[2]<=uploaded and g[9]) for g in groups)
    assert groups and any(centre(g) for g in groups)
    running=old
    for g in groups:
        running+=g[5]
        assert running == g[10] <= 192*1024*1024
    assert running == phase["maxOverlap"]
    owned=[g for g in groups if centre(g)]
    mixed=[g for g in groups if 0<g[4]<g[3]]
    outside=[g for g in groups if g[4]==0]
    isolatedGroups=[g for g in groups if isolated(g)]
    prefixOwned=prefix(groups,preparedAlone)
    prefixPrivate=prefix(groups,isolated)
    # Existing callbacks, not extrapolated RAF cadence or microtasks.
    # Only batches starting with an empty upload queue and no retired mesh
    # or outstanding presentation fence. No projected extra spare callbacks.
    calls=[q for q in ticks if tagged<=q[0]<done]
    free=[q for q in calls if q[2] and not (q[3] or q[4])]
    draws=[(x,y) for k,x,y,_ in clocks if k=="draw" and x<done and y>tagged]
    frameMs=sum(max(0,min(y,done)-max(x,tagged)) for k,x,y,_ in clocks if k in ("frame","spare"))
    # Do not add synthetic GPU time. These are optimistic service envelopes,
    # not a replay result or a promise that the main thread is idle.
    tail=done-tagged
    stage=uploaded-packet
    def envelope(candidates, overshoot=False):
        k=0
        # Compare tightly capped work and one allowed last overshoot (like
        # the stock draw loop). Both models omit grouping and yield overhead.
        for tick in free:
            at,_,_,_,_,limit,steps,cap=tick
            remaining=min(done-at,limit)
            while k<len(candidates) and steps and remaining>0 and cap>0:
                g=candidates[k]
                duration=g[2]-g[1]
                if not overshoot and (duration>remaining+1e-7 or g[5]>cap):
                    break
                remaining-=duration
                cap-=g[5]
                steps-=1
                k+=1
        report=stats(candidates[:k])
        if k<len(candidates):
            g=candidates[k]
            report["blockedAt"]=dict(index=k,setupMs=round(g[2]-g[1],2),bytes=g[5])
        return report
    # Longest possible overlap without advancing grouping or shader barriers.
    # Its duration contains frame gaps, not just submitted work.
    span=(prefixOwned[-1][2]-prefixOwned[0][1]) if prefixOwned else 0
    return dict(epoch=e,page=phase["page"],centreInstances=n,centreChargeBytes=sourceBytes,
                owners=owners,oldBytes=old,overlap=running,hold=phase["clipped"],
                admissionTagMs=round(tagged-admitted,2),liveTagMs=round(taggedLive-live,2),
                tailMs=round(tail,2),stageMs=round(stage,2),looseCeilingMs=round(min(stage,tail),2),
                createSpanMs=round(span,2),prefixCeilingMs=round(min(span,tail),2),
                callbacks=len(calls),clearEmpty=len(free),activeBudget=sum(q[5] for q in free),
                insideFrameMs=round(frameMs,2),draws=len(draws),
                retained=sum(not g[1] for g in groups),mixed=stats(mixed),external=stats(outside),
                central=stats(owned),eligible=stats([g for g in groups if preparedAlone(g)]),
                newPrefix=stats(prefixOwned),strictSubset=stats(isolatedGroups),
                strictPrefix=stats(prefixPrivate),fit=envelope(prefixOwned),strictFit=envelope(prefixPrivate),
                postBudgetFit=envelope(prefixOwned,True),postBudgetStrictFit=envelope(prefixPrivate,True))
rows=[measure(ph) for ph in stages["phases"]]
result=dict(base=base,tree=tree,host=host,rows=rows)
result["totals"]={k:round(sum(row[k] for row in rows),2) for k in (
    "hold","tailMs","stageMs","looseCeilingMs","createSpanMs","prefixCeilingMs",
    "callbacks","clearEmpty","activeBudget","insideFrameMs","draws","retained")}
for field in ("central","eligible","newPrefix","strictSubset","strictPrefix","fit","strictFit",
              "postBudgetFit","postBudgetStrictFit","external","mixed"):
    result["totals"][field]={k:round(sum(row[field][k] for row in rows),2)
                            for k in ("groups","occurrences","incomingBytes","setupMs")}
print(json.dumps(result,indent=2))
