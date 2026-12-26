import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
);

if ("serviceWorker" in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let refreshing = false;

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  const watchForUpdate = (registration) => {
    const check = () => {
      registration.update().catch(() => {});
    };
    check();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") check();
    });
  };

  navigator.serviceWorker
    .register(`${import.meta.env.BASE_URL}sw.js`)
    .then(watchForUpdate)
    .catch(() => {
      // Установка локального приложения остаётся доступной через иконки манифеста.
    });
}
