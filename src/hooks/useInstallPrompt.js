import { useEffect, useState } from "react";
import {
  isAndroidDevice,
  isIosDevice,
  isStandaloneDisplay,
} from "../utils/installSupport.js";

const DISMISS_KEY = "agprice-install-dismissed";

const wasDismissed = () => {
  try {
    return sessionStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
};

export function useInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState(
    () => window.__agpriceInstallPrompt || null
  );
  const [installed, setInstalled] = useState(() => isStandaloneDisplay());
  const [dismissed, setDismissed] = useState(() => wasDismissed());

  useEffect(() => {
    const syncPrompt = () => {
      setDeferredPrompt(window.__agpriceInstallPrompt || null);
    };
    const onInstalled = () => {
      window.__agpriceInstallPrompt = null;
      setDeferredPrompt(null);
      setInstalled(true);
    };

    syncPrompt();
    window.addEventListener("agprice-install-ready", syncPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("agprice-install-ready", syncPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const dismiss = () => {
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Закрытие баннера не должно мешать работе прайса.
    }
    setDismissed(true);
  };

  const install = async () => {
    const promptEvent = deferredPrompt || window.__agpriceInstallPrompt;
    if (!promptEvent?.prompt) return;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    window.__agpriceInstallPrompt = null;
    setDeferredPrompt(null);
    if (choice?.outcome === "accepted") setInstalled(true);
  };

  const ios = isIosDevice();
  const android = isAndroidDevice();
  const canPrompt = Boolean(deferredPrompt);
  const visible = !installed && !dismissed && (canPrompt || ios || android);

  return {
    visible,
    canPrompt,
    ios,
    android,
    install,
    dismiss,
  };
}
