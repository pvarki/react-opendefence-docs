import { useSyncExternalStore } from "react";

/** Chromium-only event; not in lib.dom. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
}

let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Wire up capture — called once at module load, exported for tests. */
export function listenForInstallPrompt(target: Window = window) {
  target.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    emit();
  });
  target.addEventListener("appinstalled", () => {
    deferred = null;
    emit();
  });
}

if (typeof window !== "undefined") listenForInstallPrompt();

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as { standalone?: boolean }).standalone === true
  );
}

// iPadOS Safari reports itself as a Mac; touch points give it away.
function isIos(): boolean {
  const ua = navigator.userAgent;
  return (
    /iphone|ipad|ipod/i.test(ua) ||
    (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
  );
}

/** Desktop Safari (macOS Sonoma+) installs via File → Add to Dock. */
function isMacSafari(): boolean {
  const ua = navigator.userAgent;
  return (
    /macintosh/i.test(ua) &&
    navigator.maxTouchPoints <= 1 &&
    /version\/[\d.]+.*safari/i.test(ua) &&
    !/chrome|chromium|crios|edg|firefox|fxios|opr/i.test(ua)
  );
}

/**
 * Install-to-home-screen state. `canInstall` goes true when Chromium fires
 * `beforeinstallprompt` (and false again once installed or prompted);
 * `showIosHint` covers iOS/iPadOS Safari and `showMacHint` desktop Safari,
 * which have no prompt API — only manual instructions.
 */
export function usePwaInstall() {
  const event = useSyncExternalStore(subscribe, () => deferred);
  const manual = !event && !isStandalone();
  return {
    canInstall: !!event,
    showIosHint: manual && isIos(),
    showMacHint: manual && isMacSafari(),
    install: async () => {
      const e = deferred;
      // A prompt event is single-use: clear it either way. If the user
      // accepts, `appinstalled` keeps it cleared.
      deferred = null;
      emit();
      await e?.prompt();
    },
  };
}
