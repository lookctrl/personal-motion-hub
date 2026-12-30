import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import type { StudioConversation } from "../types";
import { WorkspaceActions } from "./WorkspaceActions";
import { RichText } from "./CodexConversation";

export function ArchivedChat({ id }: { id: string }) {
  const [chat, setChat] = useState<StudioConversation>();
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    api.studio
      .conversation(id)
      .then((data) => {
        if (live) setChat(data);
      })
      .catch((err) => {
        if (live) setError(err.message);
      });
    return () => {
      live = false;
    };
  }, [id]);
  return (
    <div className="ws codex-home chat-archive">
      <header className="chat-header">
        <WorkspaceActions current={id} />
        <strong className="ws-title">{chat?.title}</strong>
        <small>只读归档</small>
        <span className="ws-spacer" />
        {chat?.projectId && <Link to={"/studio-legacy?project=" + chat.projectId}>查看原项目</Link>}
      </header>
      <div className="ws-scroll chat-history">
        <div className="chat-feed">
          {!chat && <p>{error || "正在读取对话…"}</p>}
          {chat?.turns.map((turn) => (
            <article className="chat-turn" key={turn.id}>
              <div className="chat-user">{turn.userText}</div>
              <RichText text={turn.assistantText || turn.error || ""} />
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
