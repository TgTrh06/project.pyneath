export class CyclicTaskDependencyError extends Error {
  constructor(message = 'Task dependency graph contains a cycle') {
    super(message);
  }
}

export interface TaskDependencyEdge {
  taskId: string;
  dependsOnTaskId: string;
}

/** Validates that a directed dependency graph (taskId -> dependsOnTaskId) is a strict DAG. */
export function assertAcyclicTaskGraph(edges: readonly TaskDependencyEdge[]): void {
  const adjacency = new Map<string, Set<string>>();
  const nodes = new Set<string>();

  for (const edge of edges) {
    if (edge.taskId === edge.dependsOnTaskId) {
      throw new CyclicTaskDependencyError('A task cannot depend on itself');
    }
    nodes.add(edge.taskId);
    nodes.add(edge.dependsOnTaskId);
    const deps = adjacency.get(edge.taskId) ?? new Set<string>();
    deps.add(edge.dependsOnTaskId);
    adjacency.set(edge.taskId, deps);
  }

  // 0 = unvisited, 1 = visiting, 2 = visited
  const state = new Map<string, number>();

  function dfs(node: string): void {
    state.set(node, 1);
    const deps = adjacency.get(node);
    if (deps) {
      for (const dep of deps) {
        const depState = state.get(dep) ?? 0;
        if (depState === 1) {
          throw new CyclicTaskDependencyError();
        }
        if (depState === 0) {
          dfs(dep);
        }
      }
    }
    state.set(node, 2);
  }

  for (const node of nodes) {
    if ((state.get(node) ?? 0) === 0) {
      dfs(node);
    }
  }
}
