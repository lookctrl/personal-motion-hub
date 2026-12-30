import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createSpring, createTimeline } from "animejs";
import {
  Bot,
  Check,
  ChevronDown,
  Eye,
  Search,
  Server,
  Sparkles,
  X,
} from "lucide-react";
import { clearMotionStyles, prefersReducedMotion } from "../motion";
import { MOTION_TOKENS } from "../motionTokens";
import type { StudioProvider } from "../types";

type AgentModelMenuProps = {
  providers: StudioProvider[];
  providerId: string;
  modelId: string;
  disabled?: boolean;
  onSelect: (providerId: string, modelId: string) => void;
};

function contextLabel(value?: number | null): string {
  if (!value) return "";
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (value >= 1_000) return `${Math.round(value / 1_000)}K`;
  return String(value);
}

export function AgentModelMenu({
  providers,
  providerId,
  modelId,
  disabled = false,
  onSelect,
}: AgentModelMenuProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const popoverId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const timelineRef = useRef<ReturnType<typeof createTimeline> | null>(null);
  const currentProvider = providers.find((provider) => provider.id === providerId);
  const currentModel = currentProvider?.models.find((model) => model.id === modelId);

  const groups = useMemo(() => {
    const term = query.trim().toLowerCase();
    return providers
      .map((provider) => ({
        provider,
        models: provider.models.filter((model) => {
          if (!term) return true;
          return (
            model.id.toLowerCase().includes(term) ||
            model.label.toLowerCase().includes(term) ||
            provider.label.toLowerCase().includes(term)
          );
        }),
      }))
      .filter((group) => group.models.length > 0);
  }, [providers, query]);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) return;
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  useLayoutEffect(() => {
    if (!open || !popoverRef.current) return;
    const popover = popoverRef.current;
    timelineRef.current?.cancel();
    if (prefersReducedMotion()) {
      clearMotionStyles([popover]);
      searchRef.current?.focus();
      return;
    }
    popover.style.opacity = "0";
    popover.style.transform = "translateY(8px) scale(0.98)";
    const timeline = createTimeline();
    timeline.add(
      popover,
      {
        opacity: [0, 1],
        y: [8, 0],
        scale: [0.98, 1],
        ease: createSpring(MOTION_TOKENS.surfaceSpring),
      },
      0,
    );
    timelineRef.current = timeline;
    window.setTimeout(() => searchRef.current?.focus(), 0);
    return () => {
      timeline.cancel();
      if (timelineRef.current === timeline) timelineRef.current = null;
    };
  }, [open]);

  const choose = (nextProviderId: string, nextModelId: string) => {
    onSelect(nextProviderId, nextModelId);
    setOpen(false);
    setQuery("");
  };

  return (
    <div ref={rootRef} className={`agent-model-menu ${open ? "is-open" : ""}`}>
      <button
        type="button"
        className="agent-composer-pill agent-model-trigger"
        aria-label="选择 Agent 模型"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? popoverId : undefined}
        disabled={disabled || providers.length === 0}
        onClick={() => setOpen((value) => !value)}
      >
        <Bot size={14} />
        <span>
          <strong>{currentModel?.label || "选择模型"}</strong>
          <small>{currentProvider?.label || "未连接"}</small>
        </span>
        <ChevronDown size={13} />
      </button>

      {open ? (
        <div
          ref={popoverRef}
          id={popoverId}
          className="agent-model-popover"
          role="listbox"
          aria-label="Agent 模型"
        >
          <div className="agent-model-popover-head">
            <div>
              <strong>模型</strong>
              <span>{providers.length} 个 Provider</span>
            </div>
            <button
              type="button"
              className="icon-button ghost tiny"
              onClick={() => setOpen(false)}
              aria-label="关闭"
            >
              <X size={14} />
            </button>
          </div>
          <label className="agent-model-search">
            <Search size={14} />
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索模型或 Agent"
              aria-label="搜索模型"
            />
          </label>
          <div className="agent-model-groups">
            {groups.map(({ provider, models }) => (
              <section key={provider.id} className="agent-model-group">
                <header>
                  <span className={`agent-provider-dot ${provider.available ? "is-ready" : ""}`} />
                  <strong>{provider.label}</strong>
                  <small>{provider.type.toUpperCase()}</small>
                </header>
                {models.map((model) => {
                  const selected = provider.id === providerId && model.id === modelId;
                  return (
                    <button
                      key={`${provider.id}-${model.id}`}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      disabled={!provider.available}
                      className={selected ? "is-selected" : ""}
                      onClick={() => choose(provider.id, model.id)}
                    >
                      <span className="agent-model-icon">
                        {provider.type === "api" ? <Server size={14} /> : <Sparkles size={14} />}
                      </span>
                      <span className="agent-model-copy">
                        <strong>{model.label}</strong>
                        <small>{model.description || model.id}</small>
                        <span>
                          {model.capabilities.vision ? (
                            <em><Eye size={10} /> 视觉</em>
                          ) : null}
                          {model.contextWindow ? (
                            <em>{contextLabel(model.contextWindow)} 上下文</em>
                          ) : null}
                          {model.capabilities.reasoning ? <em>推理</em> : null}
                        </span>
                      </span>
                      {selected ? <Check size={15} /> : null}
                    </button>
                  );
                })}
              </section>
            ))}
            {groups.length === 0 ? <p className="agent-model-empty">没有匹配的模型</p> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
