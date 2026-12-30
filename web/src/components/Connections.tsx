import { useState } from "react";
import { Pencil, Plus, RefreshCw } from "lucide-react";
import { api } from "../api";
import type { WorkspaceSettings, CodexConnection } from "../types";
import { MotionStagger } from "./MotionStagger";
import { useToast } from "./Toast";

type Agent = WorkspaceSettings["agent"];
type Edit = Pick<CodexConnection, "name" | "command" | "home"> & { id?: string; activate: boolean };

export function Connections({
  agent,
  onChange,
  refresh,
}: {
  agent: Agent;
  onChange: (next: Agent) => void;
  refresh: () => void;
}) {
  const [edit, setEdit] = useState<Edit>();
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();
  async function apply(request: () => Promise<Agent>) {
    if (saving) return;
    setSaving(true);
    try {
      onChange(await request());
      setEdit(undefined);
      toast("连接已更新，运行中的回合保持原连接", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "连接更新失败", "error");
    } finally {
      setSaving(false);
    }
  }
  function begin(c?: CodexConnection) {
    setEdit(
      c
        ? { id: c.id, name: c.name, command: c.command, home: c.home, activate: c.id === agent.active }
        : { name: "", command: "", home: "", activate: false },
    );
  }
  return (
    <MotionStagger className="ws connection-layout" maxDelayMs={210}>
      <section className="settings-panel">
        <header>
          <h2>Codex App Server</h2>
          <div className="ws-bar">
            <button
              type="button"
              className="icon-button ghost tiny"
              title="刷新状态"
              aria-label="刷新状态"
              onClick={refresh}
            >
              <RefreshCw size={14} />
            </button>
            <button type="button" className="btn primary" disabled={!!edit} onClick={() => begin()}>
              <Plus size={15} />
              新增连接
            </button>
          </div>
        </header>
        {edit && (
          <form
            className="connection-edit"
            onSubmit={(e) => {
              e.preventDefault();
              void apply(() => api.workspaces.saveConnection(edit));
            }}
          >
            <h3>{edit.id ? "编辑连接" : "新增连接"}</h3>
            <label>
              名称
              <input
                autoFocus
                required
                maxLength={80}
                placeholder="例如，工作账号"
                value={edit.name}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              />
            </label>
            <label>
              可执行文件
              <input
                value={edit.command}
                placeholder="留空自动查找 codex 或 tcodex"
                onChange={(e) => setEdit({ ...edit, command: e.target.value })}
              />
            </label>
            <label>
              CODEX_HOME
              <input
                value={edit.home}
                placeholder="留空沿用本机配置"
                onChange={(e) => setEdit({ ...edit, home: e.target.value })}
              />
            </label>
            <div className="ws-bar">
              {edit.id !== agent.active && (
                <label className="connection-check">
                  <input
                    type="checkbox"
                    checked={edit.activate}
                    onChange={(e) => setEdit({ ...edit, activate: e.target.checked })}
                  />
                  保存后启用
                </label>
              )}
              <span className="ws-spacer" />
              <button
                type="button"
                className="btn secondary"
                disabled={saving}
                onClick={() => setEdit(undefined)}
              >
                取消
              </button>
              <button className="btn primary" disabled={saving || !edit.name.trim()}>
                保存连接
              </button>
            </div>
          </form>
        )}
        {agent.connections.map((c) => (
          <div className="connection-entry" key={c.id}>
            <div className="ws-bar">
              <strong>{c.name}</strong>
              {c.id === agent.active && <span className="ws-ok">当前使用</span>}
              <span className="ws-spacer" />
              {!c.executable && <span className="ws-alert">未找到程序</span>}
              {c.id !== agent.active && (
                <button
                  className="btn tiny secondary"
                  disabled={!!edit || saving}
                  onClick={() => apply(() => api.workspaces.activateConnection(c.id))}
                >
                  启用
                </button>
              )}
              <button className="btn secondary tiny" disabled={!!edit} onClick={() => begin(c)}>
                <Pencil size={12} />
                编辑
              </button>
            </div>
            <div>
              <small>本机程序</small>
              <code>{c.executable || c.command || "自动查找"}</code>
            </div>
            <div>
              <small>配置目录</small>
              <code>{c.resolvedHome}</code>
            </div>
          </div>
        ))}
      </section>
      <section className="settings-panel">
        <header>
          <h2>会话 · {agent.sessions.length}</h2>
          <small>stdio</small>
        </header>
        {agent.sessions.length === 0 && <small>暂无活动会话</small>}
        {agent.sessions.map((s) => (
          <a href={"/studio?project=" + s.projectId} className="ws-line connection-session" key={s.projectId}>
            <span>
              {s.connectionName}
              <small>
                {s.projectId.slice(0, 8)} · PID {s.pid}
              </small>
            </span>
            <span>{s.busy ? "运行中" : "空闲"}</span>
          </a>
        ))}
      </section>
    </MotionStagger>
  );
}
