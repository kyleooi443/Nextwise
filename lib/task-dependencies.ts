import type { Task } from "../types/nextwise";

export function createsDependencyCycle(tasks: Task[], taskId: string, dependencyId: string): boolean {
  const dependencies = new Map(tasks.map((task) => [task.id, task.dependencies]));
  const pending = [dependencyId];
  const visited = new Set<string>();

  while (pending.length) {
    const id = pending.pop()!;
    if (id === taskId) return true;
    if (visited.has(id)) continue;
    visited.add(id);
    for (const next of dependencies.get(id) ?? []) pending.push(next);
  }

  return false;
}
