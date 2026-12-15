import assert from "node:assert/strict";
import vm from "node:vm";
import { install, beginTrace, endTrace, reduce, names, cpu } from "./timing.mjs";

const pids = { 1:"renderer", 2:"gpu", 3:"browser" };
const marks = { generate:1, ready:2, fly:3, fence:20 };
const ts = (n) => 30000000 + n * 1000;
const anchors = names.map((n) => ({ name:"scenurgy-short-trace:" + n, cat:"blink.user_timing",
  ph:"R", pid:1, tid:4, ts:ts(marks[n]), args:{ url:"private-example" } }));
const event = { name:"RunTask", cat:"toplevel", ph:"X", pid:1, tid:4, ts:ts(4), dur:4000, tdur:2100 };
const data = { traceEvents:[...anchors,event,
  { ...event, cat:"gpu", pid:2, tid:12, tdur:undefined },
  { ...event, cat:"toplevel", pid:31, tid:12 },
  { ...event, ph:"B" },
] };
const result = reduce(data,marks,pids,["toplevel","gpu","blink.user_timing"]);
assert.equal(result.available,true);
assert.equal(result.error,0);
assert.equal(result.unsupported,1);
assert.deepEqual(result.spans,[[1,"renderer.main","toplevel",true,4,8,2.1],
  [2,"gpu.other","gpu",true,4,8,null]]);
assert(!JSON.stringify(result).includes("private-example"));
assert.throws(() => reduce({traceEvents:[...data.traceEvents,anchors[0]]},marks,pids,[]));
assert.throws(() => reduce(data,{...marks,fence:22},pids,[]));
assert.throws(() => reduce(data,marks,{...pids,1:"gpu"},[]));
assert.deepEqual(cpu([{type:"renderer",id:1,cpuTime:3}],
                     [{type:"renderer",id:1,cpuTime:3.5},{type:"gpu",id:2,cpuTime:4}]),
                 { renderer:500,gpu:null,browser:null });
assert.equal(cpu([{type:"renderer",id:1,cpuTime:3}],
                 [{type:"renderer",id:3,cpuTime:3.5}]).renderer,null);

let at=0, click, observer, ready;
class Perf {
  static supportedEntryTypes = ["longtask"];
  constructor(cb) { observer = this; this.cb=cb; }
  observe(x) { assert.deepEqual(JSON.parse(JSON.stringify(x)),{type:"longtask"}); }
  takeRecords() { return [{startTime:4,duration:50}]; }
  disconnect() { this.closed=true; }
}
class Mutation {
  constructor(cb) { ready = this; this.cb=cb; }
  observe() {}
  disconnect() { this.closed=true; }
}
const bench = { start(){return "started";},gpuReady(){ this.done=true;return 19; } };
const ctx = vm.createContext({ window:{ scenurgyUrbanBench:bench }, PerformanceObserver:Perf,
  MutationObserver:Mutation,
  performance:{ now:()=>at, mark:()=>({startTime:at}),timeOrigin:123 },
  document:{ addEventListener(_,f){click=f;}, removeEventListener(){} } });
vm.runInContext("(" + install.toString() + ")(true)",ctx);
at=1;
click({ target:{ closest:()=>({textContent:"Generate"}) } });
at=2;
ready.cb([{target:{matches:()=>true}}]);
at=3;
assert.equal(bench.start(),"started");
observer.cb({getEntries:()=>[{startTime:2,duration:52}]},null,{droppedEntriesCount:2});
at=60;
assert.equal(bench.gpuReady(),19);
const observed=JSON.parse(JSON.stringify(ctx.window.scenurgyShortTrace()));
assert.deepEqual(observed,{origin:123,marks:{generate:1,ready:2,fly:3,fence:60},
  supported:true,overflow:0,browserDrops:2,records:[[2,52],[4,50]]});
assert(ready.closed && observer.closed);
const capBench={start(){},gpuReady(){this.done=true;}};
ctx.window.scenurgyUrbanBench=capBench;
vm.runInContext("(" + install.toString() + ")(false)",ctx);
at=1;click({target:{closest:()=>({textContent:"Generate"})}});
at=2;ready.cb([{target:{matches:()=>true}}]);
at=3;capBench.start();
observer.cb({getEntries:()=>Array.from({length:513},()=>({startTime:4,duration:50}))});
at=60;capBench.gpuReady();
const capped=ctx.window.scenurgyShortTrace();
assert.equal(capped.records.length,512);
assert.equal(capped.overflow,2);
assert.equal(capped.browserDrops,null);
Perf.supportedEntryTypes=[];
ctx.window.scenurgyUrbanBench={start(){},gpuReady(){}};
vm.runInContext("(" + install.toString() + ")(false)",ctx);
assert.equal(ctx.window.scenurgyShortTrace().supported,false);

let calls = [];
let completion;
const mock = {
  once(_, cb) { completion=cb; },
  off() {},
  async send(name,arg) {
    calls.push(name);
    if (name==="Tracing.getCategories") return {categories:["blink.user_timing","toplevel"]};
    if (name==="Tracing.start") {
      assert.equal(arg.traceConfig.enableArgumentFilter,true);
      return {};
    }
    if (name==="Tracing.end") completion({stream:"test-stream",dataLossOccurred:true});
    if (name==="IO.read") throw Error("must not read incomplete stream");
    return {};
  },
};
const started = await beginTrace(mock);
assert.equal(started.started,true);
assert.deepEqual(await endTrace(mock,started,marks,pids),{available:false,reason:"buffer-lost"});
assert.deepEqual(calls,["Tracing.getCategories","Tracing.start","Tracing.end","IO.close"]);
console.log("observer, clock, trace filtering and refusal controls passed");
