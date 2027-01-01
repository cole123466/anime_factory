import type {
  CanvasNode, CanvasRepository, Connection, MoveHistoryEntry,
} from '../domain/index.ts';
import type { DragHistoryPort } from '../application/index.ts';

/**
 * canvas infrastructure 适配器（本地内存实现，stacked 于 domain #1 / application #2）。
 *
 * - InMemoryCanvasRepository 实现 domain 的 CanvasRepository 端口；
 * - InMemoryDragHistory 实现 application 的 DragHistoryPort。
 * 两者只做存储与栈语义，不含拖动规则（规则在 domain/application）。
 * 后续接本地持久化/API 时替换本文件实现，端口不变。
 *
 * 语义依据：一次完整拖动 = 一步撤销（原站实测，见 domain/drag.ts）；
 * 新拖动使 redo 栈失效、历史上限为工程默认值（非原站实测，待校准）。
 */

/** 工程默认值（非实测）：防止长会话历史无界增长。 */
export const DRAG_HISTORY_LIMIT = 100;

const cloneEntry = (entry: MoveHistoryEntry): MoveHistoryEntry => ({
  type: entry.type,
  ids: [...entry.ids],
  from: new Map([...entry.from].map(([id, p]) => [id, { ...p }])),
  to: new Map([...entry.to].map(([id, p]) => [id, { ...p }])),
});

const cloneNode = (node: CanvasNode): CanvasNode => ({ ...node, position: { ...node.position } });
const cloneConnection = (c: Connection): Connection => ({ ...c });

export class InMemoryDragHistory implements DragHistoryPort {
  private done: MoveHistoryEntry[] = [];
  private undone: MoveHistoryEntry[] = [];
  private readonly limit: number;

  constructor(limit: number = DRAG_HISTORY_LIMIT) {
    if (!Number.isInteger(limit) || limit < 1) throw new Error('history limit must be a positive integer');
    this.limit = limit;
  }

  push(entry: MoveHistoryEntry): void {
    this.done.push(cloneEntry(entry));
    if (this.done.length > this.limit) this.done.splice(0, this.done.length - this.limit);
    // 新一步使 redo 失效：不能重做到已被新拖动分叉掉的未来。
    this.undone = [];
  }

  undo(): MoveHistoryEntry | null {
    const entry = this.done.pop();
    if (!entry) return null;
    this.undone.push(entry);
    return cloneEntry(entry);
  }

  redo(): MoveHistoryEntry | null {
    const entry = this.undone.pop();
    if (!entry) return null;
    this.done.push(entry);
    return cloneEntry(entry);
  }

  get canUndo(): boolean { return this.done.length > 0; }
  get canRedo(): boolean { return this.undone.length > 0; }
  get size(): number { return this.done.length; }
}

interface ProjectSnapshot {
  nodes: CanvasNode[];
  connections: Connection[];
}

export class InMemoryCanvasRepository implements CanvasRepository {
  private readonly projects = new Map<string, ProjectSnapshot>();

  constructor(seed: Readonly<Record<string, ProjectSnapshot>> = {}) {
    for (const [projectId, snapshot] of Object.entries(seed)) {
      this.projects.set(projectId, {
        nodes: snapshot.nodes.map(cloneNode),
        connections: snapshot.connections.map(cloneConnection),
      });
    }
  }

  async load(projectId: string): Promise<ProjectSnapshot> {
    const snapshot = this.projects.get(projectId);
    // 未知项目按空画布处理（新建空白项目），不抛错打断呈现层。
    if (!snapshot) return { nodes: [], connections: [] };
    return {
      nodes: snapshot.nodes.map(cloneNode),
      connections: snapshot.connections.map(cloneConnection),
    };
  }

  async save(projectId: string, nodes: CanvasNode[], connections: Connection[]): Promise<void> {
    this.projects.set(projectId, {
      nodes: nodes.map(cloneNode),
      connections: connections.map(cloneConnection),
    });
  }
}
