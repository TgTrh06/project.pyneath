import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "katex/dist/katex.min.css";
import { App } from "./app/App";
import { AppProviders } from "./app/AppProviders";
import "./index.css";
import { initializeTheme } from "./shared/theme/theme";

initializeTheme();
createRoot(document.getElementById("root")!).render(
    <StrictMode>
        <AppProviders>
            <App />
        </AppProviders>
    </StrictMode>
);
