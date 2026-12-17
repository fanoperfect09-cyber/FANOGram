import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import PwaBanner from "./components/PwaBanner.jsx";
import { registerPwa } from "./pwa.js";
import { initI18n } from "./i18n.js";
import "./styles.css";

initI18n();
registerPwa();

createRoot(document.getElementById("root")).render(
  <>
    <App />
    <PwaBanner />
  </>
);
