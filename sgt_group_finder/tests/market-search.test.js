const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function fixture() {
  const store = { geminiKey: "test" };
  const storage = {
    get: async () => structuredClone(store),
    set: async data => Object.assign(store, structuredClone(data)),
    remove: async key => delete store[key]
  };
  let lock = Promise.resolve();
  const env = vm.createContext({
    chrome: { storage: { local: storage, session: storage } },
    navigator: { locks: { request: (_, callback) => {
      const next = lock.then(callback);
      lock = next.catch(() => {});
      return next;
    } } },
    AbortController, structuredClone, URL, session: async () => ({ uid: 1 }),
    readBlocks: async () => ({ urls: new Set() }),
    destinationLookup: () => () => 0, updateCountryBlocks: async () => 0,
    existingGroups: async () => [], titleOnlyReviews: async () => [],
    releaseTitleReviews: async () => {}
  });
  for (const file of ["shared/keyword_history", "background/country", "background/search-tools", "background/ai-worker", "background/protection"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", file + ".js"), "utf8"), env);
  }
  return { store, env, history: vm.runInContext("KeywordHistory", env) };
}

test("saved keyword rankings are scoped to user, country and industry", async () => {
  const { history } = fixture();
  await history.record(1, 2, 3, "Bangkok chips");
  await history.record(1, 2, 3, "Bangkok Chips");
  await history.record(2, 2, 3, "Other");
  const top = await history.best(1, 2, 3);
  assert.equal(top[0].count, 2);
  assert.equal((await history.best(1, 4, 3)).length, 0);
  assert.equal((await history.best(1, 2, 4)).length, 0);
  const terms = ["Electronics", "Bangkok chips"];
  assert.equal(history.rank(terms, top)[0], terms[1]);
  assert.equal(history.rank(terms, top, terms[0])[0], terms[0]);
  await history.clear(1);
  assert.equal((await history.best(1, 2, 3)).length, 0);
  assert.equal((await history.best(2, 2, 3)).length, 1);
});

test("localized queries keep local spelling and avoid adding the country twice", () => {
  const { env } = fixture();
  const thai = env.targetMarket("TH", "Thailand");
  assert.equal(thai.query("อะไหล่"), "อะไหล่ ไทย");
  assert.equal(thai.query("อะไหล่ กรุงเทพ"), "อะไหล่ กรุงเทพ");
  assert.equal(env.targetMarket("JP", "Japan").query("電子部品"), "電子部品 日本");
  assert.equal(env.targetMarket("DE", "Germany").query("Elektronik"), "Elektronik Deutschland");
  assert.equal(env.targetMarket("VN", "Vietnam").query("linh kiện Việt Nam"), "linh kiện");
});

test("cooldown and restriction lock prevent further automatic tabs", async () => {
  const { store, env } = fixture();
  let opened = 0;
  env.chrome.tabs = { create: async () => ({ id: ++opened }) };
  const controller = new AbortController();
  const url = "https://www.facebook.com/search/groups/?q=abc";
  await env.changeProtection(state => { state.used = 29; });
  await env.openFacebookPage(url, controller.signal);
  await assert.rejects(env.openFacebookPage(url, controller.signal), /hết lượt/);
  env.controller = controller;
  vm.runInContext("aiController = controller", env);
  await assert.rejects(env.checkFacebookPage({url:"https://www.facebook.com/checkpoint/123"}, null, controller.signal), /xác minh/);
  assert.equal(controller.signal.aborted, true);
  await assert.rejects(env.openFacebookPage(url, new AbortController().signal), /xác minh/);
  assert.equal(store.fbProtection.used, 30);
  assert.equal(opened, 1);
  await assert.rejects(env.checkFacebookPage({url}, {warning:"limited"}, new AbortController().signal), /hạn chế/);
  assert.match(store.fbProtection.warning, /hạn chế/);
});

test("recent results avoid opening a duplicate page for the same user", async () => {
  const { env } = fixture();
  let opened = 0;
  env.collectFacebook = async () => { opened++; return [{name:"Market"}]; };
  async function collect(uid) {
    const tools = await env.searchTools({uid}, "fast", true, 1, "test", []);
    await tools.collect("test", new AbortController().signal, 5);
    await tools.flush();
  }
  await collect(1);
  await collect(1);
  assert.equal(opened, 1);
  await collect(2);
  assert.equal(opened, 2);
});

test("last available tab cannot be claimed twice, and its results survive", async () => {
  const { store, env } = fixture();
  let opened = 0;
  env.chrome.tabs = { create: async () => ({ id: ++opened }) };
  await env.changeProtection(state => { state.used = 29; });
  env.collectFacebook = async (q, signal) => {
    await env.openFacebookPage("https://www.facebook.com/search/groups/", signal);
    return [{url:"a", name:"Bangkok chips"}];
  };
  env.gemini = async () => [{id:0, industryId:3, status:"approved", countryMatch:true}];
  await env.runSearch({ uid:1, countryId:2, countryCode:"TH", country:"Thailand",
    industryId:3, industry:"Chips", industries:[[3,"Chips"]], keyword:"chips",
    suggested:["Bangkok chips","Bangkok market"], mode:"fast", model:"gemini-test", limit:5, useCache:false });
  assert.equal(opened, 1);
  assert.equal(store.fbProtection.used, 30);
  assert.equal(store.aiJob.stats.limitReached, true);
  assert.equal(store.aiJob.results[0].item.url, "a");
});

test("manual pause saves completed queries and resume reuses them", async () => {
  const { env, store } = fixture();
  const calls = [];
  env.collectFacebook = async q => {
    calls.push(q);
    if (calls.length === 2) vm.runInContext("aiController.abort(new Error('pause',{cause:'pause'}))", env);
    return [];
  };
  const input = {uid:1, countryId:2, countryCode:"TH", country:"Thailand",
    industryId:3, industry:"Chips", industries:[[3,"Chips"]], keyword:"chips",
    suggested:["Bangkok chips","Bangkok market"], mode:"fast", model:"gemini-test", limit:5, useCache:false};
  await env.runSearch(input);
  assert.equal(store.aiJob.paused, true);
  assert.equal(store.pausedSearch.entries.length, 2);
  await env.runSearch(store.pausedSearch.request, store.pausedSearch.entries);
  assert.equal(store.aiJob.running, false);
  assert.equal(store.pausedSearch, undefined);
  assert.equal(calls.length, 2);
});

function reuseFixture() {
  const {store, env} = fixture();
  for (const file of ["shared/group_url", "shared/blacklist", "background/reuse", "background/world-search"]) {
    vm.runInContext(readFile(file),env);
  }
  function readFile(file) {
    return fs.readFileSync(path.join(__dirname, "..", file + ".js"), "utf8");
  }
  const url = key => "https://facebook.com/groups/" + key;
  const input = {uid:1, countryId:2, countryCode:"TH", country:"Thailand", industryId:3,
    industry:"Chips", industries:[[3,"Chips"]], keyword:"chips", mode:"fast", model:"gemini-test",
    otherCountries:[{id:2,code:"TH",name:"Thailand"}], suggested:["Bangkok chips"], limit:1, useCache:true};
  const calls = [];
  env.handlers = { AI_EXISTING: async () => ({rows:[{url:url("known"),industry_id:[3],country_id:[2]}]}) };
  env.collectFacebook = async (query,signal,size) => { calls.push(size); return []; };
  env.groupIntroduction = async () => { calls.push("about"); return ""; };
  env.gemini = async () => [{id:0, industryId:3, countryId:2, countryMatch:true, keywordMatch:true, status:"approved"}];
  store.feBlacklist = [url("manual")];
  store.feCountryBlocks = ["good","known","manual","unknown","wrong"].map(key => ({
    uid:1, countryId:key === "wrong" ? 2 : 8, sourceIndustryId:3,
    name:key === "unknown" ? "Chips" : "Bangkok chips", url:url(key)
  }));
  return {env,store,calls,input,url};
}

test("the first page starts the ten-minute window across midnight and browser restart", async () => {
  const {env,store} = fixture();
  env.now = Date.parse("2026-12-17T16:59:59Z");
  vm.runInContext("Date.now = () => now",env);
  env.chrome.tabs = {create: async () => ({id:1})};
  const open = () => env.openFacebookPage("https://www.facebook.com/search/groups/",new AbortController().signal);
  for (let n=0;n<29;n++) await open();
  const deadline = env.now + 600000;
  assert.equal(store.fbProtection.resetAt,deadline);
  env.now += 480000;
  await open();
  assert.equal(store.fbProtection.resetAt,deadline);
  env.chrome.storage.session = {get:async () => ({})};
  env.now = deadline - 1;
  await assert.rejects(open(),/hết lượt/);
  await env.changeProtection(state => {state.warning="checkpoint";});
  env.now++;
  const state = await env.protectionState();
  assert.equal(state.used,0);
  assert.equal(state.resetAt,0);
  assert.equal(state.limit,30);
  assert.equal(state.warning,"checkpoint");
  assert.throws(()=>env.checkAccount(state),/checkpoint/);
  await env.changeProtection(state => {state.warning="";});
  await open();
  assert.equal(store.fbProtection.used,1);
});

for (const countryId of [2,0]) {
  test("cooldown forces saved data even with cache off, market " + countryId, async () => {
    const {env,store,calls,input} = reuseFixture();
    await env.changeProtection(state => {state.used = state.limit;});
    await env.runSearch({...input, countryId, limit:5, useCache:false});
    assert.equal(store.aiJob.results.length,1,store.aiJob.text);
    assert.equal(store.aiJob.stats.searches,0);
    assert.equal(store.aiJob.stats.about,0);
    assert.equal(store.aiJob.cachePreference,false);
    assert.deepEqual(calls,[]);
    assert.equal(store.fbProtection.used,30);
  });
  test("local pool first, then reuse verdict without any Facebook or Gemini call, market " + countryId, async () => {
    const {env,store,calls,input,url} = reuseFixture();
    input.countryId = countryId;
    await env.runSearch(input);
    assert.deepEqual(store.aiJob.results.map(r => r.item.url), [url("good")],store.aiJob.text);
    assert.deepEqual(calls, []);
    store.feCountryBlocks = [];
    await env.runSearch(input);
    assert.deepEqual(store.aiJob.results.map(r => r.item.url), [url("good")],store.aiJob.text);
    assert.equal(store.aiJob.stats.calls,0);
    assert.deepEqual(calls, []);
    store.feBlacklist.push(url("good"));
    await env.runSearch(input);
    assert.equal(store.aiJob.results.length,0);
  });
}

test("ask Facebook only for the shortfall after local checks", async () => {
  const {env,store,calls,input,url} = reuseFixture();
  env.collectFacebook = async (query,signal,size) => {
    calls.push(size);
    return [{url:url("new"+calls.length),name:"Bangkok chips"}];
  };
  await env.runSearch({...input,limit:3});
  assert.equal(store.aiJob.stats.reused,1,store.aiJob.text);
  assert.deepEqual(calls,[2,1]);
  calls.length = 0;
  const next = reuseFixture();
  next.env.collectFacebook = env.collectFacebook;
  await next.env.runSearch({...input,limit:2});
  assert.deepEqual(calls,[1]);
});

test("foreign market uses card location and requires confirmation for missing evidence", async () => {
  const { store, env } = fixture();
  env.collectFacebook = async () => [
    { url:"a", name:"Chip traders", cardText:"Bangkok" },
    { url:"b", name:"Chip sellers", cardText:"" },
    { url:"c", name:"Chip buyers", cardText:"Hanoi" }
  ];
  env.gemini = async () => [
    { id:0, industryId:3, status:"approved", countryMatch:true },
    { id:1, industryId:3, status:"pending", countryMatch:false }
  ];
  await env.runSearch({ uid:1, countryId:2, countryCode:"TH", country:"Thailand",
    industryId:3, industry:"Chips", industries:[[3,"Chips"]], keyword:"chips",
    suggested:["Bangkok chips"], mode:"fast", model:"gemini-test", limit:5, useCache:false });
  const job = store.aiJob;
  assert.deepEqual(job.results.map(r => r.item.url), ["a","b"], job.text);
  const country = { id:2, code:"TH", name:"Thailand" };
  assert.equal(env.checkedGroup(job,1,country,"a").searchQuery, "Bangkok chips");
  assert.equal(env.checkedGroup(job,1,country,"b"), null);
  assert.equal(env.checkedGroup(job,1,country,"b",true).url, "b");
  assert.equal(env.checkedGroup(job,1,country,"c",true), null);
});
for (const countryId of [2,0]) {
  test("fill 15 approved groups after filtering, country " + countryId, async () => {
    const {env,store,input,url} = reuseFixture();
    let calls = 0;
    const rows = Array.from({length:18}, (_,i) => ({
      url:url("group"+i), name:"Bangkok chips " + i
    }));
    env.collectFacebook = async () => {
      calls++;
      if (calls === 1) return rows.slice(0,15);
      if (calls === 2) return [];
      return [rows[0], ...rows.slice(15)];
    };
    env.gemini = async (key,prompt) => {
      const data = JSON.parse(prompt.includes("Data: ") ? prompt.split("Data: ").pop() : prompt.split("\n").pop());
      return (data.cards || data).map(({id,name}) => ({
        id, industryId:3, countryId:2, countryMatch:true,
        status:/ [012]$/.test(name) ? "rejected" : "approved"
      }));
    };
    await env.runSearch({...input, countryId, limit:15, useCache:false, mode:"balanced",
      suggested:["Bangkok chips","Bangkok snacks","Bangkok market","Bangkok sellers"]});
    const results = store.aiJob.results;
    assert.equal(results.length,15,store.aiJob.text);
    assert.equal(new Set(results.map(r=>r.item.url)).size,15);
    assert.ok(results.every(r=>r.verdict.status === "approved"));
    assert.equal(calls,4);
  });
}

for (const countryId of [2,0]) {
  test("member range applies to fresh and saved groups, country " + countryId, async () => {
    const {env,store,input,url} = reuseFixture();
    store.feCountryBlocks = [];
    env.collectFacebook = async () => [0,999,2001,1000,2000].map(members => ({
      url:url("size"+members), name:"Bangkok chips", members
    }));
    env.gemini = async () => [0,1].map(id => ({id,industryId:3,countryId:2,countryMatch:true,status: "approved"}));
    const request = {...input,countryId,minMembers:1000,maxMembers:2000};
    await env.runSearch(request);
    assert.equal(store.aiJob.results[0]?.item.members,1000,store.aiJob.text);
    await env.runSearch({...request,minMembers:2000});
    assert.equal(store.aiJob.results[0]?.item.members,2000,store.aiJob.text);
    await env.runSearch({...request,maxMembers:9999,minMembers:5000});
    assert.equal(store.aiJob.results.length,0,store.aiJob.text);
  });
}

test("single member bounds and invalid ranges", async () => {
  const {env,input} = reuseFixture();
  assert.equal(env.matchesMembers({maxMembers:50},{members:50}),true);
  assert.equal(env.matchesMembers({maxMembers:50},{}),false);
  assert.equal(env.matchesMembers({minMembers:50},{members:49}),false);
  assert.equal(env.matchesMembers({},{}),true);
  await assert.rejects(env.runSearch({...input,minMembers:200,maxMembers:100}));
});

test("unused budget resets and the next page starts a new window", async () => {
  const {env,store} = fixture();
  env.now = 1000000;
  vm.runInContext("Date.now = () => now",env);
  await env.changeProtection(state => {state.used = 7;});
  env.now += 599999;
  assert.equal((await env.protectionState()).used,7);
  env.now++;
  assert.equal((await env.protectionState()).used,0);
  assert.equal(store.fbProtection.resetAt,0);
  env.now += 50000;
  await env.changeProtection(state => {state.used++;});
  assert.equal(store.fbProtection.resetAt,env.now + 600000);
});

test("upgrade preserves an existing cooldown deadline", async () => {
  const {env,store} = fixture();
  const deadline = Date.now() + 50000;
  store.fbProtection = {used:30,restUntil:deadline};
  assert.equal((await env.protectionState()).resetAt,deadline);
  assert.equal(store.fbProtection.used,30);
});
