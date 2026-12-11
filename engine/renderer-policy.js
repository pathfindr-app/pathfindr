/* One presentation owner. MapLibre still owns camera/input; legacy pixels are fallback-only. */
(() => {
  let mode =
      new URLSearchParams(location.search).get("renderer") === "legacy"
        ? "legacy"
        : "pending",
    reason = "";
  function set(next) {
    if (next === mode) return;
    mode = next;
    document.documentElement.dataset.mapRenderer = mode;
    window.dispatchEvent(
      new CustomEvent("pathfindr:rendererchange", { detail: { mode, reason } }),
    );
  }
  window.PathfindrRendererPolicy = Object.freeze({
    get mode() {
      return mode;
    },
    get cinematic() {
      return mode !== "legacy";
    },
    pending() {
      if (mode !== "legacy") set("pending");
    },
    ready() {
      if (mode !== "legacy") set("cinema");
    },
    fallback(error) {
      reason =
        error?.message || String(error || "Cinematic renderer unavailable");
      set("legacy");
    },
    state: () => ({ mode, reason }),
  });
  document.documentElement.dataset.mapRenderer = mode;
})();
