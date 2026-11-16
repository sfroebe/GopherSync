import { WEB_URL } from "../lib/config";
const url = new URL(window.location.href),
  handoff = url.searchParams.get("handoff");
if (
  window.location.origin === new URL(WEB_URL).origin &&
  url.pathname === "/import" &&
  handoff
) {
  let consumed = false;
  window.addEventListener("message", (event: MessageEvent<unknown>) => {
    if (
      consumed ||
      event.source !== window ||
      event.origin !== new URL(WEB_URL).origin ||
      typeof event.data !== "object" ||
      event.data === null
    )
      return;
    const data = event.data as Record<string, unknown>;
    if (data.type !== "gs-import-ready" || data.handoff !== handoff) return;
    consumed = true;
    void chrome.runtime
      .sendMessage({ type: "gs-consume-handoff", handoff })
      .then((response: { ok: boolean; payload?: unknown; error?: string }) => {
        window.postMessage(
          {
            type: response.ok ? "gs-import-delivery" : "gs-import-error",
            handoff,
            payload: response.payload,
            error: response.error,
          },
          new URL(WEB_URL).origin,
        );
      })
      .catch(() => {
        window.postMessage(
          {
            type: "gs-import-error",
            handoff,
            error: "Extension handoff failed. Try again from the extension.",
          },
          new URL(WEB_URL).origin,
        );
      });
  });
}
