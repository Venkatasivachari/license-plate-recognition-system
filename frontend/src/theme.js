// Theme controller — one key, one attribute, no flash.
// Dark is the default; light is a true black-on-white sheet.
const STORAGE_KEY = "nexplate-theme";
const EVENT = "nexplate-theme";
let transitionTimer;

export function getStoredTheme() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    /* storage can be unavailable in private mode */
  }
  return "dark";
}

export function applyTheme(theme) {
  const next = theme === "light" ? "light" : "dark";
  const root = document.documentElement;
  if (root.dataset.theme && root.dataset.theme !== next) {
    root.classList.add("theme-transitioning");
    window.clearTimeout(transitionTimer);
    transitionTimer = window.setTimeout(() => {
      root.classList.remove("theme-transitioning");
    }, 260);
  }
  if (root.dataset.theme !== next) root.dataset.theme = next;
  root.style.colorScheme = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* keep the in-memory theme even if storage is blocked */
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: next }));
  return next;
}

export function toggleTheme(theme = getStoredTheme()) {
  return applyTheme(theme === "dark" ? "light" : "dark");
}

export function subscribeTheme(listener) {
  const handler = (event) => listener(event.detail);
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}

// Applied before React paints so the first frame is already correct.
applyTheme(getStoredTheme());
