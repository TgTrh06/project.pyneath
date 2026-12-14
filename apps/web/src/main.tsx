import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { AppProviders } from "./app/AppProviders";
import "./shared/styles/global.css";
import "./shared/styles/renovation.css";
import "./shared/styles/editorial-tokens.css";
import { initializeTheme } from "./shared/theme/theme";

initializeTheme();
createRoot(document.getElementById("root")!).render(
    <StrictMode>
        <AppProviders>
            <App />
        </AppProviders>
    </StrictMode>
);
