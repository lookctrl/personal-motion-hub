import { Suspense, useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import { CommandPalette } from "./CommandPalette";
import { Sidebar } from "./Sidebar";

export function WorkbenchLayout() {
  const [commandOpen, setCommandOpen] = useState(false);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="workbench">
      <Sidebar onOpenCommand={() => setCommandOpen(true)} />
      <main className="main-shell">
        <Suspense fallback={<div className="page-loading">加载中…</div>}>
          <Outlet />
        </Suspense>
      </main>
      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
    </div>
  );
}
