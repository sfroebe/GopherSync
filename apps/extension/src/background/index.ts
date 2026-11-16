import { normalizeSchedule, MAX_IMPORT_BYTES } from "@gophersync/shared";
import { WEB_URL } from "../lib/config";
type Handoff = { payload: unknown; expiresAt: number };
let queue = Promise.resolve();
// Serialize consume operations so a token is never redeemed twice, including concurrent tabs.
chrome.runtime.onMessage.addListener((message: unknown, sender, reply) => {
  if (
    sender.id !== chrome.runtime.id ||
    typeof message !== "object" ||
    message === null
  )
    return;
  const m = message as Record<string, unknown>;
  if (m.type !== "gs-create-handoff" && m.type !== "gs-consume-handoff") return;
  queue = queue.then(async () => {
    try {
      if (m.type === "gs-create-handoff") {
        if (sender.url !== chrome.runtime.getURL("popup.html"))
          throw new Error("Only the extension preview can initiate an import.");
        if (JSON.stringify(m.payload).length > MAX_IMPORT_BYTES)
          throw new Error("Import exceeds 1 MB.");
        const payload = normalizeSchedule(m.payload),
          token = crypto.randomUUID();
        // Keep only the latest handoff. Session storage is cleared on browser restart and never exposed to page scripts.
        await chrome.storage.session.clear();
        await chrome.storage.session.set({
          [token]: { payload, expiresAt: Date.now() + 5 * 60 * 1000 },
        });
        await chrome.tabs.create({ url: `${WEB_URL}/import?handoff=${token}` });
        reply({ ok: true });
      } else {
        const url = new URL(sender.url ?? "");
        if (
          url.origin !== new URL(WEB_URL).origin ||
          url.pathname !== "/import" ||
          typeof m.handoff !== "string" ||
          !/^[a-f0-9-]{36}$/.test(m.handoff)
        )
          throw new Error("Invalid handoff origin.");
        const stored = await chrome.storage.session.get(m.handoff),
          handoff = stored[m.handoff] as Handoff | undefined;
        await chrome.storage.session.remove(m.handoff);
        if (!handoff || handoff.expiresAt < Date.now())
          throw new Error(
            "This import expired or was already opened. Return to the extension to send it again.",
          );
        reply({ ok: true, payload: normalizeSchedule(handoff.payload) });
      }
    } catch (e) {
      reply({
        ok: false,
        error: e instanceof Error ? e.message : "Handoff failed.",
      });
    }
  });
  return true;
});
