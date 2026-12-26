import { t } from "./i18n";
import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/noto-sans-arabic/400.css";
import "@fontsource/noto-sans-arabic/600.css";
import "@fontsource/noto-sans-arabic/800.css";
import "@fontsource/readex-pro/400.css";
import "@fontsource/readex-pro/500.css";
import "@fontsource/readex-pro/600.css";
import "@fontsource/markazi-text/600.css";
import "./style.css";
import "./horse-card.css";
import { applyTheme, readTheme } from "./theme";
import { watchTextZoom } from "./text-zoom";
applyTheme(readTheme());
import { installFormMessages } from "./form-messages";
import { watchKeyboard } from "./keyboard";
import { Capacitor } from "@capacitor/core";
installFormMessages(document);
watchTextZoom();
watchKeyboard(window);
// إسطبلي (العطل 36): هوامش شريط الجوال السفلي لصفحات التطبيق المثبّت وحده (style.css)، والموقع كما هو.
if (Capacitor.isNativePlatform()) document.documentElement.classList.add("native-app");
import App from "./App";
import { UpdateGate } from "./updates";
import { QaBanner } from "./qa-banner";
class Boundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main>
        <h1>{t("pageFailed")}</h1>
        <button onClick={() => location.reload()}>{t("retry")}</button>
      </main>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("root")!).render(
  <Boundary>
    <QaBanner />
    <UpdateGate>
      <App />
    </UpdateGate>
  </Boundary>,
);
