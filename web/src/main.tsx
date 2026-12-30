import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { ActionDialogProvider } from "./components/ActionDialog";
import { ThemeProvider } from "./theme";
import { ToastProvider } from "./components/Toast";
import "./styles.css";
import "./workspace.css";
import "./codex.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ThemeProvider>
      <ToastProvider>
        <BrowserRouter>
          <ActionDialogProvider>
            <App />
          </ActionDialogProvider>
        </BrowserRouter>
      </ToastProvider>
    </ThemeProvider>
  </React.StrictMode>,
);
