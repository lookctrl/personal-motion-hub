import { Check, ChevronRight, Copy } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { formatDate } from "../utils";
import { useToast } from "./Toast";

type Timing = { createdAt?: string; finishedAt?: string | null; durationMs?: number | null; status?: string };

function localStamp(iso?: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  return formatDate(iso, true) + ":" + String(date.getSeconds()).padStart(2, "0");
}

export function MessageTime({ at, label }: { at?: string | null; label: string }) {
  const full = localStamp(at);
  if (!full || !at) return null;
  return (
    <time className="chat-stamp" dateTime={at} title={label + " " + full} aria-label={label + " " + full}>
      {full.slice(11, 16)}
    </time>
  );
}

export function CopyMessage({ text, label = "复制消息" }: { text: string; label?: string }) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(timer);
  }, [copied]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast("已复制", "success");
    } catch {
      toast("复制失败，请选中文字手动复制", "error");
    }
  }
  return (
    <button className="chat-icon chat-copy" type="button" title={copied ? "已复制" : label}
      aria-label={label} onClick={copy}>
      {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
    </button>
  );
}

export function UserMessage({ text, at, supplemental, children }: {
  text: string; at?: string; supplemental?: boolean; children?: ReactNode;
}) {
  return (
    <div className="chat-sent">
      <div className="chat-user">
        {supplemental && <small>本轮补充</small>}
        {text}
        {children}
      </div>
      <div className="chat-sent-meta">
        <MessageTime at={at} label="发送时间" />
        <CopyMessage text={text} />
      </div>
    </div>
  );
}

function endLabel(status?: string) {
  return status === "failed" || status === "cancelled" ? "结束时间" : "完成时间";
}

export function FinishedTime({ turn }: { turn: Timing }) {
  return <MessageTime label={endLabel(turn.status)} at={turn.finishedAt} />;
}

export function formatElapsed(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return [hours ? hours + "小时" : "", hours || minutes ? minutes + "分钟" : "", seconds % 60 + "秒"]
    .filter(Boolean).join(" ");
}

export function TurnDuration({ turn, children }: { turn: Timing; children?: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  const ms = turn.durationMs ?? (Date.parse(turn.finishedAt || "") - Date.parse(turn.createdAt || ""));
  const label = Number.isFinite(ms) && ms >= 0 ? "用时 " + formatElapsed(Math.floor(ms / 1000)) : "";
  if (!children) return label ? <span className="chat-elapsed">{label}</span> : null;
  return (
    <details className="chat-elapsed" onToggle={(e) => setExpanded(e.currentTarget.open)}>
      <summary>{label || "执行过程"}<ChevronRight size={14} aria-hidden="true" /></summary>
      {expanded && <div className="chat-activity">{children}</div>}
    </details>
  );
}
