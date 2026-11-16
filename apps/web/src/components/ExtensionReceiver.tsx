import { useEffect, useState } from "react";
import { normalizeSchedule, MAX_IMPORT_BYTES } from "@gophersync/shared";
import { sessionWrite } from "../lib/storage";
/** Receives only schedule data. Auth sessions are never sent to the extension. */
export function ExtensionReceiver() {
  const [handoff] = useState(() => {
    const url = new URL(window.location.href);
    return url.pathname === "/import" ? url.searchParams.get("handoff") : null;
  });
  useEffect(() => {
    if (!handoff || !/^[a-f0-9-]{36}$/.test(handoff)) return;
    let done = false;
    const receive = (event: MessageEvent<unknown>) => {
      if (
        done ||
        event.source !== window ||
        event.origin !== window.location.origin ||
        typeof event.data !== "object" ||
        event.data === null
      )
        return;
      const d = event.data as Record<string, unknown>;
      if (d.type !== "gs-import-delivery" || d.handoff !== handoff) return;
      try {
        if (JSON.stringify(d.payload).length > MAX_IMPORT_BYTES)
          throw new Error("Import too large");
        const payload = normalizeSchedule(d.payload);
        sessionWrite("gs-pending-import", JSON.stringify(payload));
        sessionWrite("gs-return-to", "/import");
        done = true;
        const url = new URL(window.location.href);
        url.searchParams.delete("handoff");
        window.history.replaceState(
          null,
          "",
          `${url.pathname}${url.search}${url.hash}`,
        );
        window.dispatchEvent(new Event("gs-pending-import"));
      } catch {
        /* The import page permits a manual file retry; untrusted messages never reach the backend. */
      }
    };
    window.addEventListener("message", receive);
    const ready = () => {
      if (!done)
        window.postMessage(
          { type: "gs-import-ready", handoff },
          window.location.origin,
        );
    };
    ready();
    const timer = window.setInterval(ready, 500),
      stop = window.setTimeout(() => window.clearInterval(timer), 15000);
    return () => {
      window.removeEventListener("message", receive);
      clearInterval(timer);
      clearTimeout(stop);
    };
  }, [handoff]);
  return null;
}
