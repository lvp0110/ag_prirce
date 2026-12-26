export const isStandaloneDisplay = (
  media = window.matchMedia("(display-mode: standalone)"),
  standaloneFlag = window.navigator.standalone
) => media.matches || standaloneFlag === true;

export const isIosDevice = (
  ua = navigator.userAgent || "",
  platform = navigator.platform,
  maxTouchPoints = navigator.maxTouchPoints
) => {
  const iOsUa = /iphone|ipad|ipod/i.test(ua);
  const iPadOs = platform === "MacIntel" && maxTouchPoints > 1;
  return iOsUa || iPadOs;
};

export const isAndroidDevice = (ua = navigator.userAgent || "") =>
  /android/i.test(ua);
