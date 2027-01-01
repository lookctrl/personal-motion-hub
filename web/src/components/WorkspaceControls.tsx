import { useEffect, useState } from "react";
import { api } from "../api";
import type { WorkspaceSettings } from "../types";
import { MotionStagger } from "./MotionStagger";
import { Connections } from "./Connections";
import { CategoryManager } from "./CreationCategories";
import { useToast } from "./Toast";

export function WorkspacePreferences({
  initial,
  agentOnly,
}: {
  initial: WorkspaceSettings;
  agentOnly: boolean;
}) {
  const [settings, setSettings] = useState(initial);
  const [root, setRoot] = useState(initial.projectsRoot);
  const [busy, setBusy] = useState("");
  const { toast } = useToast();
  const { sidecar, agent, skill } = settings;

  async function perform(action: "save" | "install" | "refresh") {
    setBusy(action);
    try {
      if (action === "save") await api.workspaces.saveSettings({ projectsRoot: root.trim() });
      if (action === "install") await api.workspaces.installSkill();
      const updated = await api.workspaces.settings();
      setSettings(updated);
      if (action === "save") {
        setRoot(updated.projectsRoot);
        toast("工作区设置已保存", "success");
      }
      if (action === "install") toast("工作区技能已更新", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "操作失败", "error");
    } finally {
      setBusy("");
    }
  }

  useEffect(() => {
    if (!agentOnly) return;
    let live = true;
    const read = () =>
      api.workspaces
        .settings()
        .then((s) => {
          if (live) setSettings(s);
        })
        .catch(() => {});
    void read();
    const timer = window.setInterval(read, 5000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [agentOnly]);

  if (agentOnly)
    return (
      <Connections
        agent={agent}
        onChange={(updated) => setSettings((prev) => ({ ...prev, agent: updated }))}
        refresh={() => perform("refresh")}
      />
    );

  return (
    <MotionStagger key="workspace" className="ws-settings ws" maxDelayMs={220}>
      <section className="settings-panel">
        <header>
          <h2>项目工作区</h2>
        </header>
        <label>
          项目根目录
          <input value={root} onChange={(e) => setRoot(e.target.value)} disabled={!!busy} />
        </label>
        <small>新项目存放在此目录。已有项目保留原位置。</small>
        <button className="btn primary" disabled={!!busy || !root.trim()} onClick={() => perform("save")}>
          {busy === "save" ? "保存中…" : "保存设置"}
        </button>
      </section>
      <section className="settings-panel">
        <header>
          <h2>运行状态</h2>
          <button className="btn secondary tiny" disabled={!!busy} onClick={() => perform("refresh")}>
            刷新状态
          </button>
        </header>
        <div className="ws-line">
          <strong>HyperFrames · {sidecar.port}</strong>
          <span className={sidecar.available ? "ws-ok" : "ws-alert"}>
            {sidecar.available ? "在线" : "离线"}
          </span>
        </div>
        <div className="ws-line">
          <span>HyperFrames CLI</span>
          <span>{sidecar.cliInstalled ? "已安装" : "未安装"}</span>
        </div>
      </section>
      <CategoryManager />
      <section className="settings-panel ws-skill">
        <header>
          <h2>personal-motion-hub 技能</h2>
          <button
            className="btn secondary"
            disabled={!!busy || !skill.sourceExists}
            onClick={() => perform("install")}
          >
            {busy === "install" ? "安装中…" : "安装 / 更新"}
          </button>
        </header>
        {skill.targets.map((t) => (
          <div className="ws-line" key={t.path}>
            <code>{t.path}</code>
            <span className={t.current ? "ws-ok" : ""}>
              {t.current ? "已是最新" : t.installed ? "可更新" : "未安装"}
            </span>
          </div>
        ))}
      </section>
    </MotionStagger>
  );
}
