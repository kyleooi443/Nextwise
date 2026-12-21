import assert from "node:assert/strict";
import test from "node:test";
import { createSeedState } from "../data/seed.ts";
import { loadWorkspace, saveWorkspace } from "./workspace-storage.ts";

const key = "workspace";
const fallback = createSeedState();

function browserWith(raw) {
  return {
    localStorage: {
      getItem: () => raw,
      setItem: (_, value) => { raw = value; },
    },
  };
}

test("fallback changes cannot overwrite unreadable workspace data", () => {
  for (const raw of ["", "{truncated", '{"version":2}', '{"version":1,"preferences":[],"tasks":[],"blocks":[]}']) {
    const browser = browserWith(raw);
    const loaded = loadWorkspace(browser, key, fallback);
    assert.equal(loaded.state, fallback);
    assert.equal(saveWorkspace(browser, key, { ...fallback, tasks: [] }, loaded.canSave), false);
    assert.equal(browser.localStorage.getItem(key), raw);
  }
});

test("storage read errors disable writes for that session", () => {
  const browser = browserWith(null);
  const read = browser.localStorage.getItem;
  browser.localStorage.getItem = () => { throw new Error("Storage unavailable"); };
  const loaded = loadWorkspace(browser, key, fallback);
  browser.localStorage.getItem = read;
  assert.equal(saveWorkspace(browser, key, fallback, loaded.canSave), false);
  assert.equal(browser.localStorage.getItem(key), null);
});

test("new and legacy workspaces can be saved", () => {
  for (const raw of [null, JSON.stringify({ ...fallback, sessions: undefined, revisions: undefined })]) {
    const browser = browserWith(raw);
    const loaded = loadWorkspace(browser, key, fallback);
    assert.equal(saveWorkspace(browser, key, loaded.state, loaded.canSave), true);
    assert.deepEqual(JSON.parse(browser.localStorage.getItem(key)), JSON.parse(JSON.stringify(fallback)));
  }
});
