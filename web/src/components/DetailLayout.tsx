import type { ReactNode } from "react";

type DetailLayoutProps = {
  header: ReactNode;
  media: ReactNode;
  mediaFooter?: ReactNode;
  children: ReactNode;
  className?: string;
};

export function DetailLayout({
  header,
  media,
  mediaFooter,
  children,
  className = "",
}: DetailLayoutProps) {
  return (
    <div className={`detail-layout ${className}`}>
      <header className="detail-layout-head">{header}</header>
      <div className="detail-layout-body">
        <section className="detail-stage-column">
          <div className="detail-stage-shell">{media}</div>
          {mediaFooter ? <div className="detail-stage-extra">{mediaFooter}</div> : null}
        </section>
        <aside className="detail-info-column">{children}</aside>
      </div>
    </div>
  );
}
