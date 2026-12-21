import assert from "node:assert/strict";
import test from "node:test";
import { createsDependencyCycle } from "./task-dependencies.ts";

const tasks = [
  { id: "a", dependencies: [] },
  { id: "b", dependencies: ["c"] },
  { id: "c", dependencies: ["a"] },
  { id: "d", dependencies: [] },
];

test("detects self, direct, and indirect dependencies that would form a cycle", () => {
  for (const id of ["a", "b", "c"]) {
    assert.equal(createsDependencyCycle(tasks, "a", id), true);
  }
  assert.equal(createsDependencyCycle(tasks, "a", "d"), false);
});

test("traversal terminates when an existing legacy cycle is unrelated to the edited task", () => {
  const legacy = [...tasks, { id: "e", dependencies: ["f"] }, { id: "f", dependencies: ["e"] }];
  assert.equal(createsDependencyCycle(legacy, "a", "e"), false);
});
