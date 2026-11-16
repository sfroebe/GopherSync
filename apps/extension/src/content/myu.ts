import { isHistoricalScheduleUrl, parseObservedMyu } from "../lib/myu";
const scope = globalThis as typeof globalThis & {
  __gsParserInstalled?: boolean;
};
if (!scope.__gsParserInstalled) {
  scope.__gsParserInstalled = true;
  chrome.runtime.onMessage.addListener((message: unknown, sender, reply) => {
    if (
      sender.id !== chrome.runtime.id ||
      typeof message !== "object" ||
      message === null ||
      !("type" in message) ||
      message.type !== "gs-extract"
    )
      return;
    try {
      if (!isHistoricalScheduleUrl(window.location.href))
        throw new Error(
          "This is not the historically verified MyU schedule URL. Use CSV/ICS until current page integration is verified.",
        );
      reply({ ok: true, meetings: parseObservedMyu(document) });
    } catch (e) {
      reply({
        ok: false,
        error: e instanceof Error ? e.message : "Extraction failed.",
      });
    }
  });
}
