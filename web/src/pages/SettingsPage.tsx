import { useEffect, useState } from "react";
import { Check, Database, Eye, EyeOff, FolderCog, LoaderCircle, Save, Server } from "lucide-react";
import { api } from "../api";
import { WorkspacePreferences } from "../components/WorkspaceControls";
import { MotionNavPill } from "../components/MotionNavPill";
import { MotionStagger } from "../components/MotionStagger";
import { PlatformSelect } from "../components/PlatformSelect";
import { useToast } from "../components/Toast";
import type { DownloaderSettings, PlatformSettings } from "../types";

const TABS = [
  { value: "workspace", label: "工作区" },
  { value: "agents", label: "Agent 接入" },
  { value: "music", label: "AI 音乐" },
  { value: "system", label: "下载与存储" },
] as const;
type SettingsTab = (typeof TABS)[number]["value"];

export function SettingsPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<SettingsTab>(
    () => TABS.find((t) => t.value === new URLSearchParams(location.search).get("tab"))?.value || "workspace",
  );
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [error, setError] = useState("");
  const [downloader, setDownloader] = useState<DownloaderSettings | null>(null);
  const [cookieText, setCookieText] = useState("");
  const [saving, setSaving] = useState(false);
  const [musicApiKey, setMusicApiKey] = useState("");
  const [showMusicApiKey, setShowMusicApiKey] = useState(false);
  const [musicSaving, setMusicSaving] = useState(false);
  useEffect(() => {
    let live = true;
    Promise.all([api.settings.get(), api.collected.settings()])
      .then(([s, d]) => {
        if (live) {
          setSettings(s);
          setDownloader(d);
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, []);
  const saveDownloader = async () => {
    if (!downloader) return;
    setSaving(true);
    try {
      const next = await api.collected.saveSettings({
        cookieMode: downloader.cookieMode,
        browser: downloader.browser,
        cookieText,
      });
      setDownloader(next);
      setCookieText("");
      toast("下载设置已保存", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "保存下载设置失败", "error");
    } finally {
      setSaving(false);
    }
  };

  const saveMusicGeneration = async () => {
    if (!settings) return;
    setMusicSaving(true);
    try {
      const next = await api.settings.saveMusicGeneration({
        endpoint: settings.musicGeneration.endpoint,
        model: settings.musicGeneration.model,
        apiKey: musicApiKey,
        timeoutSeconds: settings.musicGeneration.timeoutSeconds,
      });
      setSettings({ ...settings, musicGeneration: next });
      setMusicApiKey("");
      toast("AI 音乐配置已保存", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "保存 AI 音乐配置失败", "error");
    } finally {
      setMusicSaving(false);
    }
  };

  if (!settings) return <div className="page-loading">{error || "正在加载设置…"}</div>;
  return (
    <div className="page settings-page">
      <header className="page-head">
        <h1>设置</h1>
      </header>
      <MotionNavPill
        className="settings-tabs"
        ariaLabel="设置分类"
        value={tab}
        onChange={setTab}
        items={TABS.map((t) => ({ ...t, content: t.label }))}
      />
      {(tab === "workspace" || tab === "agents") && (
        <WorkspacePreferences initial={settings.workspace} agentOnly={tab === "agents"} />
      )}
      {tab === "system" ? (
        <MotionStagger className="settings-defaults" maxDelayMs={240}>
          <section className="settings-panel">
            <header>
              <div>
                <span>参考视频</span>
                <h2>下载设置</h2>
              </div>
            </header>
            {downloader ? (
              <div className="settings-form-grid">
                <div className="studio-field">
                  <span>Cookie 来源</span>
                  <PlatformSelect
                    label="Cookie"
                    value={downloader.cookieMode}
                    options={[
                      { value: "none", label: "不使用 Cookie" },
                      { value: "browser", label: "读取浏览器" },
                      { value: "file", label: "使用已保存文件" },
                    ]}
                    onChange={(cookieMode) => setDownloader({ ...downloader, cookieMode })}
                  />
                </div>
                <div className="studio-field">
                  <span>浏览器</span>
                  <PlatformSelect
                    label="浏览器"
                    value={downloader.browser}
                    options={["chrome", "safari", "edge", "firefox", "chromium", "brave"].map((value) => ({
                      value,
                      label: value[0].toUpperCase() + value.slice(1),
                    }))}
                    onChange={(browser) => setDownloader({ ...downloader, browser })}
                  />
                </div>
                <label className="studio-field settings-span-2">
                  <span>Cookie 文本</span>
                  <textarea
                    value={cookieText}
                    onChange={(event) => setCookieText(event.target.value)}
                    placeholder={
                      downloader.hasCookieFile ? "已保存 Cookie 文件，留空保持不变" : "粘贴浏览器 Cookie"
                    }
                    rows={5}
                  />
                </label>
              </div>
            ) : null}
            <footer className="settings-editor-actions">
              <button
                className="btn primary"
                type="button"
                disabled={saving}
                onClick={() => void saveDownloader()}
              >
                {saving ? <LoaderCircle className="spin" size={14} /> : <Save size={14} />}
                保存下载设置
              </button>
            </footer>
          </section>

          <section className="settings-panel">
            <header>
              <div>
                <span>本机</span>
                <h2>存储与运行环境</h2>
              </div>
            </header>
            <div className="settings-storage-list">
              <div>
                <FolderCog size={15} />
                <span>项目目录</span>
                <code>{settings.system.root}</code>
              </div>
              <div>
                <Database size={15} />
                <span>数据目录</span>
                <code>{settings.system.dataDir}</code>
              </div>
              <div>
                <Server size={15} />
                <span>数据库</span>
                <code>{settings.system.database}</code>
              </div>
              <div>
                <Check size={15} />
                <span>FFmpeg</span>
                <strong>{settings.system.ffmpeg ? "可用" : "缺失"}</strong>
              </div>
            </div>
          </section>
        </MotionStagger>
      ) : null}

      {tab === "music" ? (
        <MotionStagger className="settings-defaults settings-music" maxDelayMs={220}>
          <section className="settings-panel settings-span-2">
            <header>
              <div>
                <span>生成服务</span>
                <h2>AI 背景音乐</h2>
              </div>
            </header>
            <div className="settings-form-grid">
              <label className="studio-field settings-span-2">
                <span>生成 Endpoint</span>
                <input
                  value={settings.musicGeneration.endpoint}
                  onChange={(event) =>
                    setSettings({
                      ...settings,
                      musicGeneration: {
                        ...settings.musicGeneration,
                        endpoint: event.target.value,
                      },
                    })
                  }
                  placeholder="https://example.com/v1/music/generations"
                />
              </label>
              <label className="studio-field">
                <span>模型</span>
                <input
                  value={settings.musicGeneration.model}
                  onChange={(event) =>
                    setSettings({
                      ...settings,
                      musicGeneration: {
                        ...settings.musicGeneration,
                        model: event.target.value,
                      },
                    })
                  }
                  placeholder="music-model"
                />
              </label>
              <label className="studio-field">
                <span>超时（秒）</span>
                <input
                  type="number"
                  min={30}
                  max={900}
                  value={settings.musicGeneration.timeoutSeconds}
                  onChange={(event) =>
                    setSettings({
                      ...settings,
                      musicGeneration: {
                        ...settings.musicGeneration,
                        timeoutSeconds: Math.min(900, Math.max(30, Number(event.target.value) || 300)),
                      },
                    })
                  }
                />
              </label>
              <label className="studio-field settings-span-2">
                <span>API Key</span>
                <div className="settings-secret-input">
                  <input
                    type={showMusicApiKey ? "text" : "password"}
                    value={musicApiKey}
                    onChange={(event) => setMusicApiKey(event.target.value)}
                    placeholder={settings.musicGeneration.hasApiKey ? "已保存，留空保持不变" : "可选"}
                  />
                  <button
                    type="button"
                    className="icon-button ghost tiny"
                    onClick={() => setShowMusicApiKey((value) => !value)}
                    aria-label={showMusicApiKey ? "隐藏 API Key" : "显示 API Key"}
                  >
                    {showMusicApiKey ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </label>
            </div>
            <footer className="settings-editor-actions">
              <button
                className="btn primary"
                type="button"
                disabled={
                  musicSaving ||
                  !settings.musicGeneration.endpoint.trim() ||
                  !settings.musicGeneration.model.trim()
                }
                onClick={() => void saveMusicGeneration()}
              >
                {musicSaving ? <LoaderCircle className="spin" size={14} /> : <Save size={14} />}
                保存 AI 音乐配置
              </button>
            </footer>
          </section>
        </MotionStagger>
      ) : null}
    </div>
  );
}
