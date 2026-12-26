import { createRoot } from "react-dom/client";
// إسطبلي (الجولة السابعة): الأنماط بترتيب src/main.tsx، ومعها horse-card.css (كانت غائبة، فكانت بطاقة الخيل تُقاس بلا تنسيقها).
import "@fontsource/noto-sans-arabic/400.css";
import "@fontsource/noto-sans-arabic/600.css";
import "@fontsource/noto-sans-arabic/800.css";
import "@fontsource/readex-pro/400.css";
import "@fontsource/readex-pro/500.css";
import "@fontsource/readex-pro/600.css";
import "@fontsource/markazi-text/600.css";
import "../../src/style.css";
import "../../src/horse-card.css";
import App from "../../src/App";
import { watchTextZoom } from "../../src/text-zoom";
watchTextZoom();
createRoot(document.getElementById("root")!).render(<App />);
