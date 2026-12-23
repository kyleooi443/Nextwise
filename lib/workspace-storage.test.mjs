import assert from "node:assert/strict";
import test from "node:test";
import { createSeedState } from "../data/seed.ts";
import { createWorkspaceStore } from "./workspace-storage.ts";

const fallback = createSeedState();
const empty = { ...fallback, tasks: [] };
const add = id => state => ({ ...state, tasks: [...state.tasks, { ...fallback.tasks[0], id }] });

function database(legacy = null) {
  const records = new Map();
  let queue = Promise.resolve();
  const browser = { localStorage: { getItem: () => legacy } };
  function transact(key, apply, write) {
    return queue = queue.then(() => {
      const next = apply(records.get(key));
      if (next !== undefined) {
        assert.equal(write, true);
        records.set(key, next);
      }
    });
  }
  return { records, browser, tab: (key = "workspace") => createWorkspaceStore(browser, key, empty, transact) };
}

test("unreadable legacy or current data cannot be overwritten by fallback changes", async () => {
  for (const raw of ["", "{truncated", '{"version":2}', '{"version":1,"preferences":[],"tasks":[],"blocks":[]}']) {
    const db = database(raw);
    assert.equal((await db.tab().update(add("local"))).canSave, false);
    assert.equal(db.records.size, 0);
    const current = database();
    current.records.set("workspace", raw);
    assert.equal((await current.tab().update(add("local"))).canSave, false);
    assert.equal(current.records.get("workspace"), raw);
  }
});

test("legacy read errors disable writes for the session", async () => {
  const db = database();
  db.browser.localStorage.getItem = () => { throw new Error("Storage unavailable"); };
  const tab = db.tab();
  assert.equal((await tab.update(add("local"))).canSave, false);
  assert.equal(db.records.size, 0);
});

test("legacy tasks migrate on first change and never replace newer data", async () => {
  const db = database(JSON.stringify({ ...fallback, sessions: undefined, revisions: undefined }));
  const tab = db.tab();
  assert.deepEqual((await tab.refresh()).state.sessions, []);
  assert.equal(db.records.size, 0);
  await tab.update(state => ({ ...state, tasks: [] }));
  assert.equal((await db.tab().refresh()).state.tasks.length, 0);
});

test("two stale tabs retain simultaneous additions and isolate workspace keys", async () => {
  const db = database();
  const a = db.tab(), b = db.tab();
  await Promise.all([a.update(add("first")), b.update(add("second"))]);
  for (const tab of [a, b, db.tab()]) {
    assert.deepEqual((await tab.refresh()).state.tasks.map(t => t.id), ["first", "second"]);
  }
  assert.deepEqual((await db.tab("other").refresh()).state.tasks, []);
});

test("remote edits invalidate stale undo and refreshing never writes back", async () => {
  const db = database();
  const a = db.tab(), b = db.tab();
  const local = await a.update(add("first"));
  await b.update(state => ({ ...state, preferences: { ...state.preferences, name: "New name" } }));
  const raw = db.records.get("workspace");
  const result = await a.update(state => state === local.state ? empty : state);
  assert.equal(result.state.preferences.name, "New name");
  assert.equal((await a.refresh()).state, result.state);
  assert.equal(db.records.get("workspace"), raw);
});

test("a failed commit retains subsequent edits in memory", async () => {
  const store = createWorkspaceStore(database().browser, "workspace", empty, async (_, apply) => {
    apply();
    throw new Error("quota");
  });
  await store.update(add("a"));
  await store.update(add("b"));
  assert.equal((await store.refresh()).canSave, false);
  assert.deepEqual((await store.refresh()).state.tasks.map(t => t.id), ["a", "b"]);
});
