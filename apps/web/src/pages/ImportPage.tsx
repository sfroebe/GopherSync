import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Check,
  FileSpreadsheet,
  UploadCloud,
  Puzzle,
  ShieldCheck,
  Download,
  BookOpen,
} from "lucide-react";
import { DateTime } from "luxon";
import {
  normalizeSchedule,
  parseScheduleFile,
  MAX_IMPORT_BYTES,
  type ScheduleImport,
  type ImportMetadata,
} from "@gophersync/shared";
import { useAuth } from "../contexts/AuthContext";
import { useData } from "../contexts/DataContext";
import { Notice } from "../components/ui";
import { errorMessage, sessionRead, sessionRemove } from "../lib/storage";
const now = DateTime.now().setZone("America/Chicago"),
  year = now.year,
  fall = now.month >= 7;
const defaultMetadata: ImportMetadata = {
  title: "My classes",
  semester: `${fall ? "Fall" : "Spring"} ${year}`,
  startDate: `${year}-${fall ? "09-01" : "01-01"}`,
  endDate: `${year}-${fall ? "12-31" : "05-31"}`,
  timezone: "America/Chicago",
};
export default function ImportPage() {
  const { user, demo } = useAuth(),
    data = useData();
  const [metadata, setMetadata] = useState(defaultMetadata),
    [file, setFile] = useState<{ name: string; text: string } | null>(null),
    [preview, setPreview] = useState<ScheduleImport | null>(null),
    [error, setError] = useState(""),
    [success, setSuccess] = useState(false),
    [busy, setBusy] = useState(false),
    [replace, setReplace] = useState(false),
    [fromExtension, setFromExtension] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const existing = data.schedules.find(
    (s) => s.ownerId === user!.id && s.semester === preview?.semester,
  );
  useEffect(() => {
    const load = () => {
      const pending = sessionRead("gs-pending-import");
      if (!pending) return;
      try {
        const s = normalizeSchedule(JSON.parse(pending));
        setPreview(s);
        setMetadata(s);
        setFromExtension(true);
        setError("");
        setSuccess(false);
      } catch {
        sessionRemove("gs-pending-import");
        setError(
          "The extension data was invalid. Please try again or import a file.",
        );
      }
    };
    load();
    window.addEventListener("gs-pending-import", load);
    return () => window.removeEventListener("gs-pending-import", load);
  }, []);
  async function choose(selected: File | undefined) {
    if (!selected) return;
    setError("");
    setPreview(null);
    setSuccess(false);
    setFromExtension(false);
    setReplace(false);
    if (selected.size > MAX_IMPORT_BYTES) {
      setFile(null);
      setError("File exceeds the 1 MB import limit.");
      return;
    }
    try {
      setFile({ name: selected.name, text: await selected.text() });
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  function update<K extends keyof ImportMetadata>(
    key: K,
    value: ImportMetadata[K],
  ) {
    setMetadata((old) => ({ ...old, [key]: value }));
    setPreview(null);
    setReplace(false);
    setSuccess(false);
  }
  function validate(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess(false);
    if (!file) {
      setError(
        "Choose a CSV, iCalendar (.ics), or GopherSync JSON file first.",
      );
      return;
    }
    try {
      const s = file.name.toLowerCase().endsWith(".json")
        ? normalizeSchedule(JSON.parse(file.text))
        : parseScheduleFile(file.text, file.name, metadata);
      setPreview(s);
      setMetadata(s);
      setReplace(false);
    } catch (e) {
      setPreview(null);
      setError(errorMessage(e));
    }
  }
  async function save() {
    if (!preview) return;
    if (existing && !replace) {
      setError("Confirm that you want to replace the existing semester.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await data.importSchedule(preview, replace);
      sessionRemove("gs-pending-import");
      setSuccess(true);
      setPreview(null);
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">YOUR SEMESTER, WITHOUT THE TYPING.</span>
          <h1>
            Bring your classes<span className="gold-period">.</span>
          </h1>
          <p>One quick import. A whole semester of possibilities.</p>
        </div>
        <span className="pill">
          <ShieldCheck size={15} /> Private by default
        </span>
      </div>
      {error && <Notice>{error}</Notice>}
      {success && (
        <Notice kind="success">
          {demo ? "Saved to your local demo." : "Your schedule has been saved."}{" "}
          <Link className="text-link" to="/calendar">
            Open your calendar →
          </Link>
        </Notice>
      )}
      <div className="import-layout">
        <section className="card">
          <div className="section-heading">
            <div>
              <h2>Import a schedule</h2>
              <p className="muted">
                CSV, iCalendar, or a GopherSync extension export · up to 1 MB
              </p>
            </div>
            <FileSpreadsheet size={25} className="muted" />
          </div>
          <form onSubmit={validate}>
            <label
              className="dropzone"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void choose(e.dataTransfer.files[0]);
              }}
            >
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.ics,.json,text/csv,text/calendar,application/json"
                onChange={(e) => void choose(e.target.files?.[0])}
                aria-label="Schedule file"
              />
              <UploadCloud size={32} />
              <strong>{file?.name ?? "Choose a file or drop it here"}</strong>
              <span>Your schedule stays on this device until you confirm.</span>
            </label>
            <div className="import-fields">
              <label>
                Schedule title
                <input
                  value={metadata.title}
                  required
                  maxLength={100}
                  onChange={(e) => update("title", e.target.value)}
                />
              </label>
              <label>
                Semester
                <input
                  list="semesters"
                  value={metadata.semester}
                  required
                  maxLength={60}
                  onChange={(e) => update("semester", e.target.value)}
                />
                <datalist id="semesters">
                  {[
                    ...new Set([
                      ...data.schedules
                        .filter((s) => s.ownerId === user!.id)
                        .map((s) => s.semester),
                      `Fall ${year}`,
                      `Spring ${year + 1}`,
                    ]),
                  ].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </datalist>
              </label>
              <label>
                Semester starts
                <input
                  type="date"
                  value={metadata.startDate}
                  required
                  onChange={(e) => update("startDate", e.target.value)}
                />
              </label>
              <label>
                Semester ends
                <input
                  type="date"
                  value={metadata.endDate}
                  required
                  onChange={(e) => update("endDate", e.target.value)}
                />
              </label>
              <label className="full-width">
                Schedule timezone
                <input
                  value={metadata.timezone}
                  required
                  onChange={(e) => update("timezone", e.target.value)}
                />
                <small>
                  Use an IANA timezone, such as America/Chicago. Review semester
                  dates before importing.
                </small>
              </label>
            </div>
            <div className="form-footer">
              <a href="/sample-schedule.csv" className="text-button" download>
                <Download size={15} /> Sample CSV
              </a>
              <a href="/sample-schedule.ics" className="text-button" download>
                Sample ICS
              </a>
              <button className="button primary" type="submit" disabled={busy}>
                Preview import <ArrowRight size={16} />
              </button>
            </div>
          </form>
        </section>
        <aside className="import-help">
          <div className="card extension-card">
            <span className="extension-icon">
              <Puzzle size={25} />
            </span>
            <span className="eyebrow">THE CHROME COMPANION</span>
            <h2>
              From MyU to
              <br />
              your circle.
            </h2>
            <p>
              The unpacked extension can preview observed MyU meetings and send
              a one-time handoff to this page. Sign in here to approve and save.
            </p>
            <ol>
              <li>
                Run <code>npm run build</code>.
              </li>
              <li>
                Open <code>chrome://extensions</code> and enable Developer mode.
              </li>
              <li>
                Load unpacked: <code>apps/extension/dist</code>.
              </li>
              <li>Open a schedule page, then click the extension.</li>
            </ol>
            <p className="small-text">
              Current MyU compatibility still needs verification. The extension
              labels visible-week extraction and never infers an entire semester
              from one week.
            </p>
          </div>
          <div className="import-tip">
            <BookOpen size={19} />
            <div>
              <strong>A few file tips</strong>
              <p>
                CSV uses one row per meeting pattern. iCalendar supports timed
                events and weekly recurrence, including exception dates.
                Unsupported recurrence is reported for correction.
              </p>
            </div>
          </div>
        </aside>
      </div>
      {preview && (
        <section className="card import-preview" aria-label="Import preview">
          <div className="section-heading">
            <div>
              <span className="eyebrow">LOOK GOOD?</span>
              <h2>{preview.title}</h2>
              <p className="muted">
                {preview.semester} · {preview.startDate} to {preview.endDate} ·{" "}
                {preview.timezone}
              </p>
            </div>
            <span className="pill">
              <Check size={15} />
              {preview.courses.length} courses
            </span>
          </div>
          {fromExtension && (
            <Notice kind="info">
              Received from the extension. Review all dates and meetings before
              saving; this handoff does not sign you in or change your sharing
              preferences.
            </Notice>
          )}
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Course</th>
                  <th>Meeting pattern</th>
                  <th>Time</th>
                  <th>Location</th>
                </tr>
              </thead>
              <tbody>
                {preview.courses.flatMap((c, ci) =>
                  c.meetings.map((m, mi) => (
                    <tr key={`${ci}-${mi}`}>
                      <td>
                        <strong>
                          {c.code}
                          {c.section && ` · ${c.section}`}
                        </strong>
                        <small>{c.title}</small>
                      </td>
                      <td>
                        {m.weekdays
                          .map(
                            (d) =>
                              ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][
                                d
                              ],
                          )
                          .join(", ")}
                        <small>
                          {m.type} · {m.startDate} – {m.endDate}
                          {m.exceptions.length > 0 &&
                            ` · ${m.exceptions.length} excluded dates`}
                        </small>
                      </td>
                      <td>
                        {m.startTime} – {m.endTime}
                      </td>
                      <td>{m.location || "—"}</td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>
          {existing && (
            <label className="replacement-confirm checkbox-label">
              <input
                type="checkbox"
                checked={replace}
                onChange={(e) => setReplace(e.target.checked)}
              />
              <span>
                Replace my existing {preview.semester} schedule.
                <small>
                  All courses and meetings in this semester will be replaced.
                  Sharing preference is preserved.
                </small>
              </span>
            </label>
          )}
          <div className="form-footer">
            <button
              className="text-button"
              disabled={busy}
              onClick={() => {
                setPreview(null);
                sessionRemove("gs-pending-import");
              }}
            >
              Discard preview
            </button>
            <span className="muted small-text">
              {existing
                ? "Replaces this semester atomically"
                : "New schedules start private"}
            </span>
            <button
              className="button primary"
              disabled={busy || Boolean(existing && !replace)}
              onClick={() => void save()}
            >
              {busy
                ? "Saving…"
                : existing
                  ? "Confirm replacement"
                  : "Save schedule"}
              <Check size={16} />
            </button>
          </div>
        </section>
      )}
    </>
  );
}
