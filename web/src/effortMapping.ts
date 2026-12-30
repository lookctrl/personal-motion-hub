import type { ChatModel, WorkspaceSettings } from "./types";

const labels = new Map([
  ["none", "关闭"],
  ["minimal", "最低"],
  ["low", "简单"],
  ["medium", "中度"],
  ["high", "深度"],
  ["xhigh", "极高"],
  ["ultra", "超高"],
  ["max", "最高"],
]);

export function effortLabel(value: string) {
  return labels.get(value) ?? value;
}

// Both the menu and the outgoing turn resolve from the same catalog snapshot.
export function modelSelection(
  agent: WorkspaceSettings["agent"],
  draft: { modelId: string; effort: string },
  live?: ChatModel[],
) {
  const models = live?.length ? live : agent.models;
  const fallback = agent.localModel || models.find((m) => m.default)?.id || "";
  const id = draft.modelId || fallback;
  const current = models.find((m) => m.id === id) ?? agent.models.find((m) => m.id === id);
  const efforts = [...new Set(current?.efforts ?? [])];
  const configured = id === fallback ? agent.localEffort : undefined;
  const effort =
    [draft.effort, configured, current?.defaultEffort, "medium"].find((v) => v && efforts.includes(v)) ??
    efforts[0] ??
    "";
  return { models, fallback, current, efforts, effort };
}
