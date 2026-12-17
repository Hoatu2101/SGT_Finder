const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const manifest = JSON.parse(read("manifest.json"));

async function openPopup({ legacy = false, signedIn = true, offline = false, failCatalog = false } = {}) {
  const html = read(manifest.action.default_popup);
  const events = {};
  const element = () => ({
    value:"", textContent:"", dataset:{}, children:[], classList:{toggle(){}, add(){}},
    addEventListener(){}, focus(){}, append(){}, setAttribute(){},
    replaceChildren(...children) { this.children = children; this.value = children[0]?.value || ""; }
  });
  const nodes = Object.fromEntries([...html.matchAll(/<[^>]*\bid="([^"]+)"[^>]*>/g)]
    .map(([tag,id]) => [id, {...element(), hidden:tag.includes("hidden")}]));
  const store = {};
  const storage = {
    get:async () => structuredClone(store),
    set:async value => Object.assign(store,structuredClone(value)),
    remove:async key => delete store[key]
  };
  let listener;
  const chrome = {
    storage:{ local:storage, session:storage, onChanged:{addListener(){}} },
    runtime:{
      getURL: p => "chrome-extension://test/" + p,
      getManifest: () => legacy ? {version:"1.5.3"} : manifest,
      onMessage:{addListener(fn){listener=fn;}},
      sendMessage(message) {
        if (legacy && message.type === "AI_PROTECTION") return Promise.resolve(undefined);
        return new Promise(resolve => {
          if (!listener(message, {url:this.getURL(manifest.action.default_popup)}, resolve)) resolve(undefined);
        });
      }
    }
  };
  const worker = vm.createContext({chrome, navigator:{locks:{request:(_,fn)=>fn()}}, AbortController, URL, structuredClone, fetch:async (url, options) => {
    if (offline) throw new Error("offline");
    const {params} = JSON.parse(options.body);
    if (failCatalog && params.model === "sgt.fe.industry") {
      failCatalog = false;
      throw new Error("offline");
    }
    let result = [];
    if (url.endsWith("get_session_info")) result = signedIn ? {uid:1,db:"social360"} : {};
    if (url.endsWith("authenticate")) result = params.password === "test" ? {uid:1} : {};
    if (params.model === "sgt.social.country") result = [{id:2,name:"Thailand",code:"TH"}];
    if (params.model === "sgt.fe.industry") result = [{id:3,name:"Electronics"}];
    return {json:async () => ({result})};
  }});
  worker.importScripts = (...files) => files.forEach(f => vm.runInContext(read("background/"+f),worker,{filename:f}));
  vm.runInContext(read(manifest.background.service_worker),worker);
  nodes.loginForm.addEventListener = (name,fn) => { events[name]=fn; };
  const popup = vm.createContext({chrome, clearTimeout, document:{
    getElementById:id=>nodes[id], createElement:element, addEventListener:(name,fn)=>{events[name]=fn;}
  }});
  for (const [,file] of html.matchAll(/<script src="([^"]+)"/g)) {
    vm.runInContext(read("popup/"+file),popup,{filename:file});
  }
  await events.DOMContentLoaded();
  return {nodes,store,worker,popup,send:chrome.runtime.sendMessage.bind(chrome.runtime),
    submit:()=>events.submit({preventDefault(){}})};
}

test("stop button clears an orphaned running job and a paused search", async () => {
  const {nodes,store,popup} = await openPopup();
  for (const paused of [false,true]) {
    store.aiJob = {uid:1,batch:Date.now(),countryId:2,running:!paused,paused,preview:[{name:"A"}]};
    if (paused) store.pausedSearch = {entries:[]};
    popup.job = structuredClone(store.aiJob);
    vm.runInContext("renderJob(job)",popup);
    assert.equal(nodes.stop.hidden,false);
    await nodes.stop.onclick();
    assert.equal(store.aiJob.running,false);
    assert.equal(store.aiJob.paused,false);
    assert.equal(store.pausedSearch,undefined);
    assert.equal(nodes.stop.hidden,true);
    assert.equal(nodes.aiSearch.disabled,false);
    assert.match(nodes.notice.textContent,/Đã dừng tìm/);
  }
});

test("popup detects interrupted verification and persists the stopped state", async () => {
  const {nodes,store,popup} = await openPopup();
  store.aiJob = {uid:1,batch:Date.now(),countryId:2,running:true};
  popup.job = structuredClone(store.aiJob);
  await vm.runInContext("renderJob(job); checkRunningJob(currentJob)",popup);
  assert.equal(store.aiJob.running,false);
  assert.equal(nodes.stop.hidden,true);
  assert.match(nodes.notice.textContent,/gián đoạn/);
});

test("stop at 4/4 works before a late Gemini response and leaves the next job alone", async () => {
  const {nodes,store,worker,popup,send} = await openPopup();
  store.geminiKey = "test";
  worker.existingGroups = async () => [];
  worker.collectFacebook = async () => [{name:"Bangkok electronics",url:"https://facebook.com/groups/test"}];
  let ready, release;
  const verifying = new Promise(resolve => {ready = resolve;});
  const delayed = new Promise(resolve => {release = resolve;});
  worker.gemini = async () => {
    if (store.aiJob.text.startsWith("4/4")) { ready(); return delayed; }
    return [{id:0,industryId:3}];
  };
  const request = {type:"AI_START",uid:1,countryId:2,countryCode:"TH",country:"Thailand",
    industryId:3,industry:"Electronics",industries:[[3,"Electronics"]],keyword:"electronics",
    suggested:["Bangkok electronics"],limit:1,useCache:false};
  const task = send(request);
  await Promise.race([verifying,task.then(r=>{throw Error(r.error || store.aiJob.text);})]);
  popup.job = structuredClone(store.aiJob);
  vm.runInContext("renderJob(job)",popup);
  await nodes.stop.onclick();
  assert.equal(store.aiJob.running,false);
  assert.equal(nodes.stop.hidden,true);
  assert.equal(nodes.livePreview.hidden,true);
  assert.equal(nodes.aiSearch.disabled,false);
  worker.collectFacebook = async () => [];
  assert.equal((await send(request)).ok,true);
  const latest = structuredClone(store.aiJob);
  release([]);
  await task;
  assert.deepEqual(store.aiJob,latest);
});

test("cooldown changes the search action and preserves the cache preference", async () => {
  const {nodes,popup} = await openPopup();
  nodes.useCache.checked = false;
  popup.setTimeout = () => 0;
  vm.runInContext("showProtection({used:30,limit:30,restUntil:Date.now()+600000})",popup);
  assert.match(nodes.pageCount.textContent,/10:00/);
  assert.match(nodes.aiSearch.textContent,/dữ liệu có sẵn/);
  assert.equal(nodes.aiSearch.disabled,false);
  assert.equal(nodes.cacheChoice.hidden,true);
  vm.runInContext("showProtection({used:0,limit:30})",popup);
  assert.equal(nodes.cacheChoice.hidden,false);
  assert.equal(nodes.useCache.checked,false);
  assert.match(nodes.aiSearch.textContent,/Facebook/);
});

test("valid session opens the main screen with protection ready", async () => {
  const {nodes} = await openPopup();
  assert.equal(nodes.loginBox.hidden, true);
  assert.equal(nodes.mainBox.hidden, false);
  assert.equal(nodes.accountWarning.textContent, "");
  assert.match(nodes.pageCount.textContent, /0\/30/);
  assert.equal(nodes.updatePanel.hidden, true);
});

test("older worker cannot send a signed-in user back to login", async () => {
  const {nodes} = await openPopup({legacy:true});
  assert.equal(nodes.loginBox.hidden, true);
  assert.equal(nodes.mainBox.hidden, false);
  assert.equal(nodes.updatePanel.hidden, false);
  assert.equal(nodes.aiSearch.disabled, true);
  assert.match(nodes.accountWarning.textContent, /Tải lại tiện ích/);
});

test("wrong password then successful sign-in", async () => {
  const {nodes,submit} = await openPopup({signedIn:false});
  assert.equal(nodes.loginBox.hidden, false);
  nodes.password.value = "wrong";
  await submit();
  assert.match(nodes.status.textContent, /mật khẩu/);
  nodes.password.value = "test";
  await submit();
  assert.equal(nodes.password.value, "");
  assert.equal(nodes.loginBox.hidden, true);
  assert.match(nodes.pageCount.textContent, /0\/30/);
});

test("connection failure has a specific message", async () => {
  const {nodes} = await openPopup({offline:true});
  assert.match(nodes.status.textContent, /Không kết nối được Social360/);
  assert.equal(nodes.retrySession.hidden, false);
});

test("catalog failure retries without asking for credentials", async () => {
  const {nodes} = await openPopup({failCatalog:true});
  assert.equal(nodes.loginBox.hidden, true);
  assert.match(nodes.status.textContent, /chưa tải được danh mục/);
  assert.equal(nodes.retrySession.hidden, false);
  await nodes.retrySession.onclick();
  assert.equal(nodes.retrySession.hidden, true);
  assert.equal(nodes.mainBox.hidden, false);
  assert.match(nodes.pageCount.textContent, /0\/30/);
});
