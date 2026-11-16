import { useEffect, useState } from "react";
import { normalizeSchedule, MAX_IMPORT_BYTES } from "@gophersync/shared";
import { sessionWrite } from "../lib/storage";
import { Notice } from "./ui";
/** Receives only schedule data. Auth sessions are never sent to the extension. */
export function ExtensionReceiver() {
  const [failure, setFailure] = useState("");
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
      if (d.handoff !== handoff) return;
      if (d.type === "gs-import-error") {
        done = true;
        setFailure(
          typeof d.error === "string"
            ? d.error.slice(0, 500)
            : "The extension import could not be received. Try again from the extension.",
        );
        return;
      }
      if (d.type !== "gs-import-delivery") return;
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
        done = true;
        setFailure(
          "The extension sent an invalid schedule. Try again or import a CSV/ICS file.",
        );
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
      stop = window.setTimeout(() => {
        window.clearInterval(timer);
        if (!done)
          setFailure(
            "No extension import arrived. Reload the unpacked extension and send a fresh preview.",
          );
      }, 15000);
    return () => {
      window.removeEventListener("message", receive);
      clearInterval(timer);
      clearTimeout(stop);
    };
  }, [handoff]);
  return failure ? (
    <div className="handoff-notice">
      <Notice>{failure}</Notice>
    </div>
  ) : null;
}
