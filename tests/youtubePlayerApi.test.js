import assert from "node:assert/strict";
import { it } from "node:test";
import { loadYouTubeIframeApi } from "../src/youtubePlayerApi.js";

it("loads the official IFrame API once and resolves after its ready callback", async () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  let appendedScript;
  let previousCallbackCount = 0;
  const eventListeners = new Map();
  const script = {
    isConnected: false,
    addEventListener(name, callback) {
      eventListeners.set(name, callback);
    },
    removeEventListener(name) {
      eventListeners.delete(name);
    },
    remove() {
      this.isConnected = false;
    },
  };
  const fakeWindow = {
    YT: undefined,
    onYouTubeIframeAPIReady: () => {
      previousCallbackCount += 1;
    },
  };

  globalThis.window = fakeWindow;
  globalThis.document = {
    querySelector(selector) {
      assert.equal(
        selector,
        'script[src="https://www.youtube.com/iframe_api"]',
      );
      return null;
    },
    createElement(tagName) {
      assert.equal(tagName, "script");
      return script;
    },
    head: {
      appendChild(element) {
        appendedScript = element;
        element.isConnected = true;
      },
    },
  };

  try {
    const apiPromise = loadYouTubeIframeApi();

    assert.equal(loadYouTubeIframeApi(), apiPromise);
    assert.equal(appendedScript, script);
    assert.equal(script.src, "https://www.youtube.com/iframe_api");
    assert.equal(script.async, true);

    fakeWindow.YT = { Player: function Player() {} };
    fakeWindow.onYouTubeIframeAPIReady();

    assert.equal(await apiPromise, fakeWindow.YT);
    assert.equal(previousCallbackCount, 1);
    assert.equal(eventListeners.has("error"), false);
  } finally {
    if (originalWindow) {
      Object.defineProperty(globalThis, "window", originalWindow);
    } else {
      delete globalThis.window;
    }

    if (originalDocument) {
      Object.defineProperty(globalThis, "document", originalDocument);
    } else {
      delete globalThis.document;
    }
  }
});
