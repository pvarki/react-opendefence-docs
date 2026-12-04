import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { usePwaInstall } from "./install";

function firePrompt() {
  let prompted = false;
  const e = new Event("beforeinstallprompt", { cancelable: true });
  Object.assign(e, {
    prompt: () => {
      prompted = true;
      return Promise.resolve();
    },
  });
  act(() => {
    window.dispatchEvent(e);
  });
  return { event: e, wasPrompted: () => prompted };
}

describe("usePwaInstall", () => {
  it("captures beforeinstallprompt, installs once, then resets", async () => {
    const { result } = renderHook(() => usePwaInstall());
    expect(result.current.canInstall).toBe(false);

    const { event, wasPrompted } = firePrompt();
    expect(event.defaultPrevented).toBe(true);
    expect(result.current.canInstall).toBe(true);

    await act(() => result.current.install());
    expect(wasPrompted()).toBe(true);
    // Prompt events are single-use — the button must disappear after.
    expect(result.current.canInstall).toBe(false);
  });

  it("clears the pending prompt on appinstalled", () => {
    const { result } = renderHook(() => usePwaInstall());
    firePrompt();
    expect(result.current.canInstall).toBe(true);

    act(() => {
      window.dispatchEvent(new Event("appinstalled"));
    });
    expect(result.current.canInstall).toBe(false);
  });
});

describe("manual install hints", () => {
  const UA = {
    iphone:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    macSafari:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
    macChrome:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  };

  function withDevice(ua: string, touchPoints: number, run: () => void) {
    Object.defineProperty(navigator, "userAgent", {
      value: ua,
      configurable: true,
    });
    Object.defineProperty(navigator, "maxTouchPoints", {
      value: touchPoints,
      configurable: true,
    });
    try {
      run();
    } finally {
      // Drop the own-property overrides; the prototype getters come back.
      delete (navigator as unknown as Record<string, unknown>).userAgent;
      delete (navigator as unknown as Record<string, unknown>).maxTouchPoints;
    }
  }

  const hints = () => {
    const { result } = renderHook(() => usePwaInstall());
    return [result.current.showIosHint, result.current.showMacHint];
  };

  it("iPhone gets the Home Screen hint", () => {
    withDevice(UA.iphone, 5, () => expect(hints()).toEqual([true, false]));
  });

  it("an iPad posing as a Mac still gets the Home Screen hint", () => {
    withDevice(UA.macSafari, 5, () => expect(hints()).toEqual([true, false]));
  });

  it("desktop Safari gets the Add to Dock hint", () => {
    withDevice(UA.macSafari, 0, () => expect(hints()).toEqual([false, true]));
  });

  it("Chrome on a Mac gets neither (it has its own prompt)", () => {
    withDevice(UA.macChrome, 0, () => expect(hints()).toEqual([false, false]));
  });
});
