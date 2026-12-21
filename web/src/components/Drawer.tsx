import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

type DrawerProps = {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  width?: "wide" | "normal";
};

export function Drawer({ open, onClose, children, width = "normal" }: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div className="drawer-layer" role="dialog" aria-modal="true">
      <button className="drawer-backdrop" type="button" aria-label="关闭详情" onClick={onClose} />
      <aside className={`drawer-panel drawer-${width}`}>
        <div className="drawer-scroll">{children}</div>
        <button className="icon-button drawer-close" type="button" onClick={onClose} aria-label="关闭">
          <X size={18} />
        </button>
      </aside>
    </div>,
    document.body,
  );
}

type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  width?: number;
};

export function Modal({ open, onClose, title, description, children, width = 520 }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="modal-layer" role="dialog" aria-modal="true">
      <button className="modal-backdrop" type="button" aria-label="关闭弹窗" onClick={onClose} />
      <div className="modal-panel" style={{ maxWidth: width }}>
        <div className="modal-head">
          <div>
            <h2>{title}</h2>
            {description ? <p>{description}</p> : null}
          </div>
          <button className="icon-button ghost" type="button" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
