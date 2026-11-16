import { useEffect, useState, type FormEvent } from "react";
import { LogOut, ShieldCheck, Trash2, LockKeyhole, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { profileSchema, type StoredSchedule } from "@gophersync/shared";
import { useAuth } from "../contexts/AuthContext";
import { useData } from "../contexts/DataContext";
import { Modal, Notice, Spinner } from "../components/ui";
import { errorMessage } from "../lib/storage";
export default function Settings() {
  const { user, signOut } = useAuth(),
    data = useData(),
    profile = data.profiles.find((p) => p.id === user!.id);
  const [name, setName] = useState(""),
    [username, setUsername] = useState(""),
    [discoverable, setDiscoverable] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [remove, setRemove] = useState<StoredSchedule | null>(null);
  const savedName = profile?.display_name,
    savedUsername = profile?.username;
  useEffect(() => {
    if (savedName && savedUsername) {
      setName(savedName);
      setUsername(savedUsername);
      setDiscoverable(data.discoverable);
    }
  }, [savedName, savedUsername, data.discoverable]);
  async function action(fn: () => Promise<void>, message: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      setNotice(message);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  function save(e: FormEvent) {
    e.preventDefault();
    const parsed = profileSchema.safeParse({ display_name: name, username });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    void action(
      () => data.saveProfile({ ...parsed.data, discoverable }),
      "Your profile has been updated.",
    );
  }
  if (data.loading) return <Spinner />;
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">MAKE YOURSELF AT HOME.</span>
          <h1>
            Your settings<span className="gold-period">.</span>
          </h1>
          <p>A little about you. A clear choice about sharing.</p>
        </div>
      </div>
      {error && <Notice>{error}</Notice>}
      {notice && <Notice kind="success">{notice}</Notice>}
      <div className="settings-layout">
        <section className="card">
          <h2>Profile</h2>
          <p className="muted">Help your friends find the right you.</p>
          <form onSubmit={save} className="stack-form">
            <label>
              Display name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={80}
                required
                autoComplete="name"
              />
            </label>
            <label>
              Username
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase())}
                minLength={3}
                maxLength={30}
                pattern="[a-z0-9_]{3,30}"
                required
                autoComplete="username"
              />
              <small>3–30 lowercase letters, numbers, or underscores.</small>
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={discoverable}
                onChange={(e) => setDiscoverable(e.target.checked)}
              />
              <span>
                Let signed-in users find me by username
                <small>
                  Search exposes only your name, username, and avatar.
                </small>
              </span>
            </label>
            <button className="button primary" type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save profile"}
            </button>
          </form>
        </section>
        <section className="card">
          <h2>
            <ShieldCheck size={20} /> Schedule sharing
          </h2>
          <p className="muted">
            Every semester starts private. Share each one with your accepted
            friends when you’re ready.
          </p>
          {data.schedules
            .filter((s) => s.ownerId === user!.id)
            .map((s) => (
              <div key={s.id} className="semester-setting">
                <div className="section-heading">
                  <div>
                    <strong>{s.semester}</strong>
                    <span className="muted small-text">
                      {s.title} · {s.courses.length} courses
                    </span>
                  </div>
                  <button
                    className="icon-button"
                    aria-label={`Delete ${s.semester}`}
                    disabled={busy}
                    onClick={() => setRemove(s)}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
                <label className="sharing-select">
                  <span>
                    {s.visibility === "private" ? (
                      <LockKeyhole size={16} />
                    ) : (
                      <Users size={16} />
                    )}{" "}
                    Visibility
                  </span>
                  <select
                    aria-label={`${s.semester} visibility`}
                    value={s.visibility}
                    disabled={busy}
                    onChange={(e) =>
                      void action(
                        () =>
                          data.share(
                            s.id,
                            e.target.value as "private" | "friends",
                          ),
                        "Sharing preference updated.",
                      )
                    }
                  >
                    <option value="private">Only me</option>
                    <option value="friends">Accepted friends</option>
                  </select>
                </label>
                <Link to="/import" className="text-button">
                  Replace this semester’s classes
                </Link>
              </div>
            ))}
          {!data.schedules.some((s) => s.ownerId === user!.id) && (
            <p className="muted">
              No imported semesters yet.{" "}
              <Link to="/import" className="text-link">
                Import your first schedule.
              </Link>
            </p>
          )}
          <div className="notice notice-info">
            <ShieldCheck size={18} />
            <span>
              Friends can read shared classes. Only you can edit or delete your
              schedule.
            </span>
          </div>
        </section>
      </div>
      <div className="signout-card">
        <div>
          <strong>All set for now?</strong>
          <p className="muted">
            Your real account data stays safely in Supabase.
          </p>
        </div>
        <button
          className="button secondary"
          disabled={busy}
          onClick={() => void action(signOut, "Signed out.")}
        >
          <LogOut size={16} /> Sign out
        </button>
      </div>
      {remove && (
        <Modal
          title={`Delete ${remove.semester}?`}
          onClose={() => setRemove(null)}
        >
          <p>
            This permanently removes the semester’s courses and meetings from
            your account. You can import the original file again later.
          </p>
          <div className="dialog-actions">
            <button
              className="button secondary"
              onClick={() => setRemove(null)}
            >
              Keep schedule
            </button>
            <button
              className="button danger"
              disabled={busy}
              onClick={() =>
                void action(async () => {
                  await data.removeSchedule(remove.id);
                  setRemove(null);
                }, "Schedule deleted.")
              }
            >
              Delete schedule
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
