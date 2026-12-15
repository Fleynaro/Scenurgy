"""Test telemetry and state; do not use a timing value as a job identity."""
import json
from pathlib import Path
import sys

if not __debug__:
    raise SystemExit("Keep Python assertions enabled")
folder=Path(sys.argv[1])
arm=sys.argv[2]
assert arm in ("A","B")

def get(name):
    return json.loads((folder/(name+".json")).read_text())

jobs=get("workers")
record=get("record")
summary=get("summary")
assert get("flight")["variant"]==arm
reference=json.loads((Path(__file__).parent/"summary.json").read_text())["exact"]
assert record["repliesIncludingInitial"]==len(jobs)==33
assert len(set(a["id"] for a in jobs))==len(jobs)
assert {q["slot"] for q in jobs}=={1,2}
assert all(not q.get("claim") for q in jobs if q["crop"])
clocks=get("clocks")
# "at" belongs to a *passive* listener, not to the gateway's response
# handler. Join terminal post markers by ID and translate time origins.
posted={q["id"]: q["startedPost"] + (w["origin"]-clocks["client"]["origin"])
        for w in clocks["remotes"] for q in w["jobs"]}
assert len(posted)==len(jobs) and all(j["id"] in posted for j in jobs)
lead=[]
callbackSkew=[]
earlyBeforePost=[]
normalAfterPost=[]
for ref, window in zip(reference,record["scenario"]["windows"],strict=True):
    ticket=sorted([q for q in jobs if q["epoch"]==ref["epoch"]], key=lambda x:x["id"])
    centre,*owners=ticket
    assert window["bytes"]==ref["bytes"]
    assert sum(window["classes"].values())==ref["instances"]
    assert not centre["crop"] and [centre["x"],centre["z"]]==window["page"]
    assert all(q["crop"] for q in owners)
    assert [str(q["x"])+":"+str(q["z"]) for q in owners]==[p["key"] for p in ref["claims"]]
    assert [q["instances"] for q in owners]==[p["instances"] for p in ref["claims"]]
    if arm=="B" and ref["epoch"]>1:
        claim=centre["claim"]
        early=owners[0]
        assert (claim["x"],claim["z"])==(early["x"],early["z"])
        assert early["slot"]!=centre["slot"]
        # Worker.onmessage (the real gateway) and this listener run in
        # one message event. The gateway may submit the job before the
        # timing listener runs, so observer delivery is not causality.
        assert centre["sent"]<=early["sent"]<centre["at"]-1
        assert centre["sent"]<=claim["at"]<centre["at"]-1
        # Keep the 1 ms passive-callback diagnostic; do NOT stretch it to
        # fit a slow dispatch. It is not our source for actual causality.
        callbackSkew.append(round(claim["at"]-early["sent"],3))
        before=posted[centre["id"]]-early["sent"]
        assert before>1
        earlyBeforePost.append(round(before,1))
        lead.append(round(centre["at"]-early["sent"],1))
        owners=owners[1:]
    else:
        assert "claim" not in centre
    # The real worker's terminal post *must* precede each conventional
    # dispatch. This criterion is independent of the gateway's callback
    # duration (which includes decoding and can be longer than 5 ms).
    for o in owners:
        lag=o["sent"]-posted[centre["id"]]
        assert lag>=0, (o,centre,lag)
        normalAfterPost.append(lag)
overall = record["overall"]
out=dict(arm=arm,lead=lead,beforeTerminalPostMs=earlyBeforePost,
         passiveSkewMs=callbackSkew,withinOneMs=all(abs(q)<=1 for q in callbackSkew),
         minimumNormalAfterPostMs=round(min(normalAfterPost),3),
         cold=overall["startup"], flight=overall["flight"],
         hold=overall["totals"]["clipped"],p50=overall["clipped"]["p50"],
         p95=overall["clipped"]["p95"],tick=overall["tick"],
         centre=record["totals"]["centre"]["wall"],ownerTail=record["totals"]["owners"]["wall"],
         stage=overall["totals"]["stage"],peakPssMiB=overall["pssMiB"],
         peakRolesMiB=overall["rolesAtPeakMiB"],loads=overall["hostLoad1m"],
         samples=overall["pssSamples"],bundle=record["scenario"]["bundle"])
print(json.dumps(out,indent=2))
