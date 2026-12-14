const IFRAME_API_URL = "https://www.youtube.com/iframe_api";
let apiPromise;

export function loadYouTubeIframeApi() {
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }

  if (apiPromise) {
    return apiPromise;
  }

  apiPromise = new Promise((resolve, reject) => {
    const previousReadyCallback = window.onYouTubeIframeAPIReady;
    const script =
      document.querySelector(`script[src="${IFRAME_API_URL}"]`) ??
      document.createElement("script");
    const wasAlreadyPresent = script.isConnected;

    function handleApiReady() {
      try {
        if (typeof previousReadyCallback === "function") {
          previousReadyCallback();
        }
      } finally {
        if (window.YT?.Player) {
          script.removeEventListener("error", handleScriptError);
          resolve(window.YT);
        } else {
          if (window.onYouTubeIframeAPIReady === handleApiReady) {
            window.onYouTubeIframeAPIReady = previousReadyCallback;
          }
          script.remove();
          apiPromise = null;
          reject(new Error("YouTube's IFrame Player API did not initialize."));
        }
      }
    }

    function handleScriptError() {
      if (window.onYouTubeIframeAPIReady === handleApiReady) {
        window.onYouTubeIframeAPIReady = previousReadyCallback;
      }
      script.remove();
      apiPromise = null;
      reject(new Error("YouTube's IFrame Player API could not be loaded."));
    }

    window.onYouTubeIframeAPIReady = handleApiReady;
    script.addEventListener("error", handleScriptError, { once: true });

    if (!wasAlreadyPresent) {
      script.src = IFRAME_API_URL;
      script.async = true;
      document.head.appendChild(script);
    }
  });

  return apiPromise;
}
