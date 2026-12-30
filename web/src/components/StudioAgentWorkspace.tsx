import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useSearchParams } from "react-router-dom";
import {
  Bot,
  Check,
  CircleAlert,
  CircleX,
  Clock3,
  History,
  Layers3,
  LoaderCircle,
  MessageSquarePlus,
  Play,
  Send,
  ShieldCheck,
  Square,
  Sparkles,
  WandSparkles,
  Wrench,
} from "lucide-react";
import { api, notifyDataChanged } from "../api";
import { AgentModelMenu } from "./AgentModelMenu";
import { MotionStagger } from "./MotionStagger";
import type {
  CreativeTurnPayload,
  StudioArtifact,
  StudioConversation,
  StudioConversationSummary,
  StudioProject,
  StudioProvider,
  StudioProviderModel,
  StudioTurn,
} from "../types";
import { formatDuration, relativeTime } from "../utils";
import { useToast } from "./Toast";

type StudioAgentWorkspaceProps = {
  onOpenProject: (project: StudioProject) => void;
  onProjectsChanged: () => void | Promise<void>;
};

function defaultProvider(
  providers: StudioProvider[],
  preferredId = "",
): StudioProvider | null {
  return (
    providers.find((provider) => provider.id === preferredId && provider.available) ??
    providers.find((provider) => provider.id === "tcodex" && provider.available) ??
    providers.find((provider) => provider.available) ??
    providers[0] ??
    null
  );
}

function defaultModel(provider: StudioProvider | null): StudioProviderModel | null {
  return provider?.models.find((model) => model.isDefault) ?? provider?.models[0] ?? null;
}

function latestCreativeArtifact(
  conversation: StudioConversation | null,
  turnId?: string,
): StudioArtifact | null {
  if (!conversation) return null;
  for (let index = conversation.artifacts.length - 1; index >= 0; index -= 1) {
    const artifact = conversation.artifacts[index];
    if (artifact.kind !== "creative-turn") continue;
    if (turnId && artifact.turnId !== turnId) continue;
    return artifact;
  }
  return null;
}

function asCreativePayload(artifact: StudioArtifact | null): CreativeTurnPayload | null {
  if (!artifact) return null;
  const payload = artifact.payload;
  if (
    typeof payload.assistantMessage !== "string" ||
    typeof payload.readyToPlan !== "boolean" ||
    typeof payload.project !== "object" ||
    typeof payload.storyboard !== "object"
  ) {
    return null;
  }
  return payload as CreativeTurnPayload;
}

function eventMessage(turn: StudioTurn, conversation: StudioConversation): string {
  const events = conversation.events.filter((event) => event.turnId === turn.id);
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const message = events[index].payload.message;
    if (typeof message === "string" && message.trim()) return message.trim();
  }
  return turn.status === "queued" ? "等待模型" : "正在理解需求";
}

function resizeDimensions(width: number, height: number): string {
  const pixels = width * height;
  if (pixels <= 1_000_000) return "720p";
  if (pixels <= 2_500_000) return "1080p";
  if (pixels <= 4_500_000) return "1440p";
  return "4K";
}

function contextWindowLabel(value?: number | null): string {
  if (!value) return "上下文";
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  return `${Math.round(value / 1000)}K`;
}

function ConversationTurn({
  turn,
  conversation,
  onQuestion,
}: {
  turn: StudioTurn;
  conversation: StudioConversation;
  onQuestion: (answer: string) => void;
}) {
  const artifact = latestCreativeArtifact(conversation, turn.id);
  const payload = asCreativePayload(artifact);
  const running = turn.status === "queued" || turn.status === "running";
  const toolEvents = conversation.events.filter(
    (event) =>
      event.turnId === turn.id &&
      (event.type === "agent.tool_requests" || event.type === "agent.tool_result"),
  );

  return (
    <div className="agent-turn">
      <div className="agent-message user">
        <p>{turn.userText}</p>
        <span>{relativeTime(turn.createdAt)}</span>
      </div>

      {turn.assistantText ? (
        <div className="agent-message assistant">
          <div className="agent-message-author">
            <Bot size={14} />
            <span>{turn.modelId}</span>
          </div>
          <p>{turn.assistantText}</p>
        </div>
      ) : running ? (
        <div className="agent-run-state">
          <LoaderCircle className="spin" size={14} />
          <span>{eventMessage(turn, conversation)}</span>
        </div>
      ) : null}

      {payload?.questions.length ? (
        <div className="agent-question-list">
          {payload.questions.map((question) => (
            <button
              key={`${turn.id}-${question.question}`}
              type="button"
              onClick={() => onQuestion(question.recommendedAnswer)}
              title={question.recommendedAnswer}
            >
              <CircleAlert size={14} />
              <span>{question.question}</span>
              <strong>{question.recommendedAnswer}</strong>
            </button>
          ))}
        </div>
      ) : null}

      {toolEvents.length ? (
        <div className="agent-tool-trace">
          {toolEvents.slice(-5).map((event) => (
            <span key={event.id} className={event.payload.ok === false ? "is-error" : ""}>
              <Wrench size={11} />
              {String(event.payload.message || event.type)}
            </span>
          ))}
        </div>
      ) : null}

      {turn.error ? (
        <div className="agent-turn-error">
          <CircleAlert size={14} />
          <span>{turn.error}</span>
        </div>
      ) : turn.status === "cancelled" ? (
        <div className="agent-cancelled-state">
          <CircleX size={14} />
          <span>本轮已停止</span>
        </div>
      ) : null}
    </div>
  );
}

export function StudioAgentWorkspace({
  onOpenProject,
  onProjectsChanged,
}: StudioAgentWorkspaceProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();
  const [providers, setProviders] = useState<StudioProvider[]>([]);
  const [providerId, setProviderId] = useState("");
  const [modelId, setModelId] = useState("");
  const [conversations, setConversations] = useState<StudioConversationSummary[]>([]);
  const [conversation, setConversation] = useState<StudioConversation | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [materializing, setMaterializing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const timelineRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const conversationId = searchParams.get("conversation");

  const provider = providers.find((item) => item.id === providerId) ?? null;
  const model = provider?.models.find((item) => item.id === modelId) ?? null;
  const running = Boolean(
    conversation?.turns.some((turn) => turn.status === "queued" || turn.status === "running"),
  );
  const latestArtifact = latestCreativeArtifact(conversation);
  const creative = asCreativePayload(latestArtifact);
  const latestTurn =
    conversation?.turns.find((turn) => turn.id === latestArtifact?.turnId) ??
    conversation?.turns.at(-1) ??
    null;

  const chooseProvider = useCallback(
    (nextProviderId: string) => {
      const nextProvider = providers.find((item) => item.id === nextProviderId) ?? null;
      const nextModel = defaultModel(nextProvider);
      setProviderId(nextProviderId);
      setModelId(nextModel?.id ?? "");
    },
    [providers],
  );

  const chooseModel = useCallback(
    (nextProviderId: string, nextModelId: string) => {
      setProviderId(nextProviderId);
      setModelId(nextModelId);
    },
    [],
  );

  const refreshConversationList = useCallback(async () => {
    const response = await api.studio.conversations();
    setConversations(response.items);
  }, []);

  useEffect(() => {
    let alive = true;
    Promise.all([api.studio.providers(), api.studio.conversations()])
      .then(([providerCatalog, conversationList]) => {
        if (!alive) return;
        setProviders(providerCatalog.providers);
        setConversations(conversationList.items);
        const selected = defaultProvider(
          providerCatalog.providers,
          providerCatalog.defaults.providerId,
        );
        setProviderId(selected?.id ?? "");
        const preferredModel = selected?.models.find(
          (model) => model.id === providerCatalog.defaults.modelId,
        );
        setModelId(preferredModel?.id ?? defaultModel(selected)?.id ?? "");
      })
      .catch((error) => {
        if (alive) {
          toast(error instanceof Error ? error.message : "加载创作 Agent 失败", "error");
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [toast]);

  useEffect(() => {
    if (!conversationId) {
      setConversation(null);
      return;
    }
    let alive = true;
    api.studio
      .conversation(conversationId)
      .then((next) => {
        if (!alive) return;
        setConversation(next);
        chooseProvider(next.providerId);
        setModelId(next.modelId);
      })
      .catch((error) => {
        if (!alive) return;
        toast(error instanceof Error ? error.message : "加载创作会话失败", "error");
        setSearchParams({}, { replace: true });
      });
    return () => {
      alive = false;
    };
  }, [chooseProvider, conversationId, setSearchParams, toast]);

  useEffect(() => {
    if (!conversation?.id || !running) return;
    let alive = true;
    const poll = async () => {
      try {
        const next = await api.studio.conversation(conversation.id);
        if (!alive) return;
        setConversation(next);
        if (!next.turns.some((turn) => turn.status === "queued" || turn.status === "running")) {
          void refreshConversationList();
          notifyDataChanged();
        }
      } catch {
        // The next interval retries; the composer remains available.
      }
    };
    const timer = window.setInterval(() => void poll(), 800);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [conversation?.id, refreshConversationList, running]);

  useEffect(() => {
    const node = timelineRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [conversation?.turns.length, conversation?.events.length]);

  const newConversation = () => {
    setConversation(null);
    setMessage("");
    setSearchParams({}, { replace: true });
    window.setTimeout(() => composerRef.current?.focus(), 0);
  };

  const openConversation = (id: string) => {
    setSearchParams({ conversation: id });
  };

  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    const text = message.trim();
    if (!text || sending || running) return;
    if (!provider?.available) {
      toast(provider?.detail || "当前 Provider 不可用", "error");
      return;
    }
    if (!model) {
      toast("请选择模型", "error");
      return;
    }
    setSending(true);
    try {
      let active = conversation;
      if (!active) {
        active = await api.studio.createConversation({
          providerId: provider.id,
          modelId: model.id,
        });
        setConversation(active);
        setSearchParams({ conversation: active.id }, { replace: true });
      }
      const result = await api.studio.startTurn(active.id, {
        message: text,
        providerId: provider.id,
        modelId: model.id,
      });
      setConversation(result.conversation);
      setMessage("");
      void refreshConversationList();
    } catch (error) {
      toast(error instanceof Error ? error.message : "发送失败", "error");
    } finally {
      setSending(false);
    }
  };

  const materialize = async () => {
    if (!conversation || !latestArtifact?.turnId || !creative?.readyToPlan || creative.questions.length) {
      return;
    }
    setMaterializing(true);
    try {
      const result = await api.studio.materializeTurn(conversation.id, latestArtifact.turnId);
      setConversation(result.conversation);
      notifyDataChanged();
      await onProjectsChanged();
      onOpenProject(result.project);
      toast("创作计划已进入动效画布", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "无法采用创作计划", "error");
    } finally {
      setMaterializing(false);
    }
  };

  const cancel = async () => {
    if (!conversation) return;
    const activeTurn = [...conversation.turns]
      .reverse()
      .find((turn) => turn.status === "queued" || turn.status === "running");
    if (!activeTurn) return;
    setCancelling(true);
    try {
      const next = await api.studio.cancelTurn(conversation.id, activeTurn.id);
      setConversation(next);
      toast("已请求停止本轮", "info");
    } catch (error) {
      toast(error instanceof Error ? error.message : "无法停止本轮", "error");
    } finally {
      setCancelling(false);
    }
  };

  const usageLabel = useMemo(() => {
    if (!creative) return "等待第一版结构";
    return `${creative.storyboard.scenes.length} 个镜头 · ${creative.script.sections.length} 段脚本`;
  }, [creative]);

  if (loading) {
    return (
      <section className="agent-studio agent-studio-skeleton" aria-label="正在加载动效工作台">
        <div className="agent-skeleton-toolbar">
          <i className="shimmer" />
          <i className="shimmer" />
        </div>
        <div className="agent-skeleton-grid">
          <div>
            <i className="shimmer short" />
            <span className="shimmer" />
            <span className="shimmer" />
            <span className="shimmer short" />
          </div>
          <div>
            <i className="shimmer short" />
            <span className="shimmer" />
            <span className="shimmer" />
            <span className="shimmer" />
            <span className="shimmer short" />
          </div>
          <div>
            <i className="shimmer short" />
            <span className="shimmer" />
            <span className="shimmer short" />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="agent-studio">
      <MotionStagger className="agent-studio-reveal" maxDelayMs={220}>
        <div className="agent-studio-toolbar">
          <div className="agent-toolbar-context">
            <Bot size={14} />
            <span>{provider?.label || "Agent"}</span>
            {!provider?.available && provider?.detail ? (
              <small className="agent-provider-warning">{provider.detail}</small>
            ) : null}
          </div>
          <div className="agent-toolbar-actions">
          <details className="agent-history">
            <summary className="btn secondary tiny">
              <History size={14} />
              历史会话
            </summary>
            <div className="agent-history-popover">
              <div className="agent-history-head">
                <strong>历史会话</strong>
                <span>{conversations.length}</span>
              </div>
              {conversations.length ? (
                conversations.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={item.id === conversation?.id ? "active" : ""}
                    onClick={(event) => {
                      openConversation(item.id);
                      event.currentTarget.closest("details")?.removeAttribute("open");
                    }}
                  >
                    <span>{item.title}</span>
                    <small>{relativeTime(item.updatedAt)}</small>
                  </button>
                ))
              ) : (
                <p>暂无历史会话</p>
              )}
            </div>
          </details>
          <button className="btn secondary tiny" type="button" onClick={newConversation}>
            <MessageSquarePlus size={14} />
            新创作
          </button>
          </div>
        </div>

        <div className="agent-studio-grid">
        <section className="agent-thread">
          <header className="agent-section-head">
            <div>
              <span>创作对话</span>
              <strong>{conversation?.title || "新创作"}</strong>
            </div>
            {running ? (
              <span className="agent-live-status">
                <LoaderCircle className="spin" size={12} />
                运行中
              </span>
            ) : latestTurn?.status === "succeeded" ? (
              <span className="agent-ready-status">
                <Check size={12} />
                计划已生成
              </span>
            ) : null}
          </header>

          <div className="agent-timeline" ref={timelineRef}>
            {!conversation || conversation.turns.length === 0 ? (
              <div className="agent-empty-thread">
                <div className="agent-empty-mark">
                  <Sparkles size={22} />
                </div>
                <strong>从一个创作意图开始</strong>
                <p>描述内容、参考风格、时长和必须出现的信息，Agent 会持续整理脚本、分镜与素材方案。</p>
              </div>
            ) : (
              conversation.turns.map((turn) => (
                <ConversationTurn
                  key={turn.id}
                  turn={turn}
                  conversation={conversation}
                  onQuestion={(answer) => {
                    setMessage(answer);
                    composerRef.current?.focus();
                  }}
                />
              ))
            )}
          </div>

          <form className="agent-composer" onSubmit={(event) => void send(event)}>
            <textarea
              ref={composerRef}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder={conversation ? "继续补充或修改本轮方案" : "描述你想做的动效视频，或粘贴参考视频链接"}
              rows={3}
              disabled={sending}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void send();
                }
              }}
            />
            <div className="agent-composer-footer deep-agent-footer">
              <div className="agent-composer-tools">
                <span className="agent-composer-pill is-static">
                  <ShieldCheck size={13} />
                  只读
                </span>
                <AgentModelMenu
                  providers={providers}
                  providerId={providerId}
                  modelId={modelId}
                  onSelect={chooseModel}
                />
                <span className="agent-composer-pill is-static agent-context-pill">
                  <span>{contextWindowLabel(model?.contextWindow)}</span>
                </span>
              </div>
              {running ? (
                <button
                  className="icon-button agent-send is-stop"
                  type="button"
                  disabled={cancelling}
                  onClick={() => void cancel()}
                  aria-label="停止本轮"
                  title="停止本轮"
                >
                  {cancelling ? <LoaderCircle className="spin" size={15} /> : <Square size={13} />}
                </button>
              ) : (
                <button
                  className="icon-button agent-send"
                  type="submit"
                  disabled={sending || !message.trim() || !provider?.available}
                  aria-label="发送"
                  title="发送"
                >
                  {sending ? <LoaderCircle className="spin" size={16} /> : <Send size={16} />}
                </button>
              )}
            </div>
          </form>
        </section>

        <section className="agent-canvas">
          <header className="agent-section-head">
            <div>
              <span>创意画布</span>
              <strong>{creative?.project.title || "脚本与分镜"}</strong>
            </div>
            <span className="soft-badge">{usageLabel}</span>
          </header>

          {creative ? (
            <div className="agent-canvas-body">
              <MotionStagger
                className={`agent-storyboard is-${creative.project.aspectRatio.replace(":", "-")}`}
                maxDelayMs={260}
              >
                {creative.storyboard.scenes.map((scene, index) => (
                  <article key={`${scene.headline}-${index}`} className="agent-frame">
                    <div className="agent-frame-visual">
                      <span>{String(index + 1).padStart(2, "0")}</span>
                      <strong>{scene.headline}</strong>
                      {scene.body ? <p>{scene.body}</p> : null}
                      <Play size={14} />
                    </div>
                    <footer>
                      <span>{scene.sceneKind}</span>
                      <small>{formatDuration(scene.durationSeconds)}</small>
                    </footer>
                  </article>
                ))}
              </MotionStagger>
            </div>
          ) : running ? (
            <div className="agent-canvas-empty">
              <div className="agent-canvas-skeleton">
                <i />
                <i />
                <i />
              </div>
              <span>Agent 正在组织脚本与分镜</span>
            </div>
          ) : (
            <div className="agent-canvas-empty">
              <Layers3 size={26} />
              <strong>画布等待创作计划</strong>
              <span>模型生成的结构会在这里实时形成可检查的分镜序列。</span>
            </div>
          )}
        </section>

        <aside className="agent-context">
          <header className="agent-section-head">
            <div>
              <span>项目上下文</span>
              <strong>{creative ? "当前方案" : "创作约束"}</strong>
            </div>
          </header>

          <div className="agent-context-scroll">
            {creative ? (
              <>
                <section className="agent-context-section">
                  <div className="agent-context-title">
                    <span>输出规格</span>
                    <strong>
                      {resizeDimensions(creative.project.width, creative.project.height)}
                    </strong>
                  </div>
                  <div className="agent-spec-grid">
                    <div>
                      <span>画幅</span>
                      <strong>{creative.project.aspectRatio}</strong>
                    </div>
                    <div>
                      <span>帧率</span>
                      <strong>{creative.project.fps} fps</strong>
                    </div>
                    <div>
                      <span>时长</span>
                      <strong>{formatDuration(creative.project.durationSeconds)}</strong>
                    </div>
                    <div>
                      <span>结构</span>
                      <strong>{creative.storyboard.scenes.length} 镜</strong>
                    </div>
                    <div>
                      <span>配乐</span>
                      <strong>
                        {creative.project.bgmEnabled
                          ? creative.project.bgmId
                            ? "已选择"
                            : "待选择"
                          : "无"}
                      </strong>
                    </div>
                  </div>
                </section>

                {creative.project.referenceVideoIds.length ||
                creative.project.referenceStyleSummary ? (
                  <section className="agent-context-section">
                    <div className="agent-context-title">
                      <span>参考视频</span>
                      <strong>{creative.project.referenceVideoIds.length}</strong>
                    </div>
                    {creative.project.referenceStyleSummary ? (
                      <p className="agent-reference-summary">
                        {creative.project.referenceStyleSummary}
                      </p>
                    ) : null}
                    <ul className="agent-plan-notes">
                      <li>只迁移抽象风格，不复用画面、音轨、文案或镜头顺序。</li>
                    </ul>
                  </section>
                ) : null}

                <section className="agent-context-section">
                  <div className="agent-context-title">
                    <span>脚本段落</span>
                    <strong>{creative.script.sections.length}</strong>
                  </div>
                  <div className="agent-script-list">
                    {creative.script.sections.slice(0, 7).map((section, index) => (
                      <div key={`${section.title}-${index}`}>
                        <span>{String(index + 1).padStart(2, "0")}</span>
                        <div>
                          <strong>{section.title}</strong>
                          <p>{section.onScreenText || section.narration}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {creative.assumptions.length || creative.warnings.length ? (
                  <section className="agent-context-section">
                    <div className="agent-context-title">
                      <span>检查项</span>
                      <strong>{creative.assumptions.length + creative.warnings.length}</strong>
                    </div>
                    <ul className="agent-plan-notes">
                      {creative.assumptions.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                      {creative.warnings.map((item) => (
                        <li key={item} className="is-warning">
                          {item}
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}

                <section className="agent-context-section agent-checksum">
                  <div>
                    <span>计划哈希</span>
                    <code>{latestArtifact?.hash.slice(0, 16)}</code>
                  </div>
                  <div>
                    <span>Agent</span>
                    <strong>{latestTurn?.modelId}</strong>
                  </div>
                </section>
              </>
            ) : (
              <section className="agent-context-section">
                <div className="agent-context-title">
                  <span>可检查约束</span>
                  <strong>5 分钟</strong>
                </div>
                <ul className="agent-plan-notes">
                  <li>正式动效库优先，候选素材完成适配与冒烟并经用户确认后才转正。</li>
                  <li>画面相关修改会生成新的计划版本。</li>
                  <li>只有用户确认后才会转正候选素材或收录作品。</li>
                </ul>
              </section>
            )}
          </div>

          <div className="agent-context-actions">
            {conversation?.project ? (
              <button
                className="btn secondary"
                type="button"
                onClick={() => onOpenProject(conversation.project as StudioProject)}
              >
                <WandSparkles size={15} />
                打开动效项目
              </button>
            ) : null}
            <button
              className="btn primary"
              type="button"
              disabled={
                materializing ||
                running ||
                !creative?.readyToPlan ||
                Boolean(creative?.questions.length)
              }
              onClick={() => void materialize()}
            >
              {materializing ? (
                <LoaderCircle className="spin" size={15} />
              ) : creative?.readyToPlan ? (
                <Check size={15} />
              ) : (
                <Clock3 size={15} />
              )}
              采用计划
            </button>
          </div>
        </aside>
        </div>
      </MotionStagger>
    </section>
  );
}
