import { normalizeSchedule, type ScheduleImport } from "@gophersync/shared";
import {
  isHistoricalScheduleUrl,
  observedToImport,
  parseObservedMyu,
  type ObservedMeeting,
} from "../lib/myu";
import { WEB_URL } from "../lib/config";
let preview: ScheduleImport | null = null;
const status = document.querySelector<HTMLElement>("#status")!,
  list = document.querySelector<HTMLElement>("#preview")!,
  send = document.querySelector<HTMLButtonElement>("#send")!,
  extract = document.querySelector<HTMLButtonElement>("#extract")!,
  fixture = document.querySelector<HTMLButtonElement>("#fixture")!;
function message(text: string, error = false) {
  status.textContent = text;
  status.className = error ? "error" : "";
}
function render(meetings: ObservedMeeting[], synthetic = false) {
  preview = observedToImport(
    meetings,
    `${synthetic ? "Fixture" : "MyU"} week ${meetings.map((m) => m.date).sort()[0]}`,
  );
  list.replaceChildren();
  for (const c of preview.courses) {
    for (const m of c.meetings) {
      const row = document.createElement("li");
      const strong = document.createElement("strong");
      strong.textContent = `${c.code} · ${m.type}`;
      const small = document.createElement("span");
      small.textContent = `${m.startDate} · ${m.startTime}–${m.endTime} · ${m.location}`;
      row.append(strong, small);
      list.append(row);
    }
  }
  send.disabled = false;
  message(
    synthetic
      ? "Synthetic fixture preview. No real MyU data."
      : "Visible meetings only. Review every date before continuing.",
  );
}
extract.addEventListener("click", () => {
  void (async () => {
    preview = null;
    send.disabled = true;
    extract.disabled = true;
    message("Inspecting visible schedule…");
    try {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!tab.id || !isHistoricalScheduleUrl(tab.url ?? ""))
        throw new Error(
          "Open the historically known MyU schedule endpoint. Current dashboard/iframe integration is not verified; use CSV/ICS if the adapter does not recognize your page.",
        );
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["myu.js"],
      });
      const response = (await chrome.tabs.sendMessage(tab.id, {
        type: "gs-extract",
      })) as { ok: boolean; meetings?: ObservedMeeting[]; error?: string };
      if (!response.ok || !response.meetings)
        throw new Error(response.error ?? "No schedule returned.");
      render(response.meetings);
    } catch (e) {
      message(e instanceof Error ? e.message : "Extraction failed.", true);
    } finally {
      extract.disabled = false;
    }
  })();
});
fixture.addEventListener("click", () => {
  void fetch(chrome.runtime.getURL("observed-week.html"))
    .then((r) => r.text())
    .then((text) =>
      render(
        parseObservedMyu(new DOMParser().parseFromString(text, "text/html")),
        true,
      ),
    )
    .catch((e) => message(String(e), true));
});
send.addEventListener("click", () => {
  void (async () => {
    if (!preview) return;
    send.disabled = true;
    try {
      const response = (await chrome.runtime.sendMessage({
        type: "gs-create-handoff",
        payload: normalizeSchedule(preview),
      })) as { ok: boolean; error?: string };
      if (!response.ok) throw new Error(response.error);
      message(
        "Opened GopherSync. Sign in there, review, and confirm Save schedule.",
      );
    } catch (e) {
      message(
        e instanceof Error ? e.message : "Could not open GopherSync.",
        true,
      );
      send.disabled = false;
    }
  })();
});
(document.querySelector("#web-link") as HTMLAnchorElement).href =
  `${WEB_URL}/calendar`;
