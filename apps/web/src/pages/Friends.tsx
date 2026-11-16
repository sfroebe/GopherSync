import { useState, type FormEvent } from "react";
import {
  Search,
  UserPlus,
  Users,
  Check,
  X,
  Clock3,
  Trash2,
} from "lucide-react";
import type { Profile } from "@gophersync/shared";
import { useAuth } from "../contexts/AuthContext";
import { useData } from "../contexts/DataContext";
import { Avatar, Empty, Modal, Notice, Spinner } from "../components/ui";
import { errorMessage } from "../lib/storage";
export default function Friends() {
  const { user } = useAuth(),
    data = useData();
  const [query, setQuery] = useState(""),
    [results, setResults] = useState<Profile[] | null>(null),
    [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [remove, setRemove] = useState<Profile | null>(null);
  const friends = data.friendships
    .map((f) =>
      data.profiles.find(
        (p) => p.id === (f.user_low === user!.id ? f.user_high : f.user_low),
      ),
    )
    .filter((p): p is Profile => Boolean(p));
  const incoming = data.requests.filter((r) => r.recipient_id === user!.id),
    outgoing = data.requests.filter((r) => r.sender_id === user!.id);
  async function act(key: string, fn: () => Promise<void>, message: string) {
    setBusy(key);
    setError("");
    setNotice("");
    try {
      await fn();
      setNotice(message);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy("");
    }
  }
  async function search(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(q)) {
      setError("Enter at least 3 letters, numbers, or underscores.");
      return;
    }
    setBusy("search");
    setError("");
    try {
      setResults(await data.search(q));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy("");
    }
  }
  const person = (id: string) =>
    data.profiles.find((p) => p.id === id) ?? {
      id,
      display_name: "Gopher",
      username: "gopher",
      avatar_url: null,
    };
  if (data.loading) return <Spinner />;
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">GOOD COMPANY. BETTER TIMING.</span>
          <h1>
            Your people<span className="gold-period">.</span>
          </h1>
          <p>Bring your circle together, one friend at a time.</p>
        </div>
        <span className="pill">
          <Users size={15} />
          {friends.length} friends
        </span>
      </div>
      {error && <Notice>{error}</Notice>}
      {notice && <Notice kind="success">{notice}</Notice>}
      <section className="card search-card">
        <h2>Find a Gopher</h2>
        <p className="muted">
          Search the first 3 or more characters of a username.
        </p>
        <form onSubmit={search} className="search-form">
          <div className="input-icon">
            <Search size={18} />
            <label className="sr-only" htmlFor="friend-search">
              Search username
            </label>
            <input
              id="friend-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. nickchen"
              maxLength={30}
              autoComplete="off"
            />
          </div>
          <button
            className="button primary"
            disabled={Boolean(busy)}
            type="submit"
          >
            {busy === "search" ? "Searching…" : "Search"}
          </button>
        </form>
        {results !== null && (
          <div className="search-results">
            {results.length ? (
              results.map((p) => {
                const connected = friends.some((f) => f.id === p.id),
                  pending = data.requests.some((r) =>
                    [r.sender_id, r.recipient_id].includes(p.id),
                  );
                return (
                  <div className="person-row" key={p.id}>
                    <Avatar name={p.display_name} />
                    <div>
                      <strong>{p.display_name}</strong>
                      <span>@{p.username}</span>
                    </div>
                    <button
                      className="button secondary small"
                      disabled={Boolean(busy) || connected || pending}
                      onClick={() =>
                        void act(
                          p.id,
                          () => data.request(p.id),
                          "Friend request sent.",
                        )
                      }
                    >
                      <UserPlus size={15} />
                      {connected
                        ? "Friends"
                        : pending
                          ? "Pending"
                          : "Add friend"}
                    </button>
                  </div>
                );
              })
            ) : (
              <p className="muted">
                No discoverable users found. Check the username and try again.
              </p>
            )}
          </div>
        )}
      </section>
      <div className="two-column">
        <section className="card">
          <div className="section-heading">
            <h2>Friend requests</h2>
            <span className="count">{incoming.length}</span>
          </div>
          {incoming.length ? (
            incoming.map((r) => {
              const p = person(r.sender_id);
              return (
                <div className="person-row" key={r.id}>
                  <Avatar name={p.display_name} />
                  <div>
                    <strong>{p.display_name}</strong>
                    <span>@{p.username}</span>
                  </div>
                  <button
                    className="icon-button accept-button"
                    aria-label={`Accept ${p.display_name}`}
                    disabled={Boolean(busy)}
                    onClick={() =>
                      void act(
                        r.id,
                        () => data.respond(r.id, true),
                        `${p.display_name} is now in your circle.`,
                      )
                    }
                  >
                    <Check size={18} />
                  </button>
                  <button
                    className="icon-button"
                    aria-label={`Decline ${p.display_name}`}
                    disabled={Boolean(busy)}
                    onClick={() =>
                      void act(
                        r.id,
                        () => data.respond(r.id, false),
                        "Request declined.",
                      )
                    }
                  >
                    <X size={18} />
                  </button>
                </div>
              );
            })
          ) : (
            <Empty title="All caught up.">
              New friend requests will appear here.
            </Empty>
          )}
          <h3 className="subheading">
            <Clock3 size={16} /> Sent requests
          </h3>
          {outgoing.length ? (
            outgoing.map((r) => {
              const p = person(r.recipient_id);
              return (
                <div className="person-row" key={r.id}>
                  <Avatar name={p.display_name} />
                  <div>
                    <strong>{p.display_name}</strong>
                    <span>Waiting for @{p.username}</span>
                  </div>
                  <button
                    className="text-button"
                    disabled={Boolean(busy)}
                    onClick={() =>
                      void act(
                        r.id,
                        () => data.cancel(r.id),
                        "Request canceled.",
                      )
                    }
                  >
                    Cancel
                  </button>
                </div>
              );
            })
          ) : (
            <p className="muted small-text">No pending outgoing requests.</p>
          )}
        </section>
        <section className="card">
          <div className="section-heading">
            <h2>Your circle</h2>
            <span className="count">{friends.length}</span>
          </div>
          {friends.length ? (
            friends.map((p) => (
              <div className="person-row" key={p.id}>
                <Avatar name={p.display_name} />
                <div>
                  <strong>{p.display_name}</strong>
                  <span>
                    @{p.username} ·{" "}
                    {data.schedules.some((s) => s.ownerId === p.id)
                      ? "Sharing classes"
                      : "No shared schedules"}
                  </span>
                </div>
                <button
                  className="icon-button"
                  aria-label={`Remove ${p.display_name}`}
                  onClick={() => setRemove(p)}
                  disabled={Boolean(busy)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))
          ) : (
            <Empty title="Every circle starts with a friend.">
              Search a username to send your first request.
            </Empty>
          )}
          <p className="privacy-copy">
            Accepting a request connects you. Each person still chooses whether
            to share their schedule.
          </p>
        </section>
      </div>
      {remove && (
        <Modal title="Remove this friend?" onClose={() => setRemove(null)}>
          <p>
            {remove.display_name} will lose access to your shared schedules, and
            you’ll lose access to theirs.
          </p>
          <div className="dialog-actions">
            <button
              className="button secondary"
              onClick={() => setRemove(null)}
            >
              Keep friend
            </button>
            <button
              className="button danger"
              disabled={Boolean(busy)}
              onClick={() =>
                void act(
                  remove.id,
                  async () => {
                    await data.unfriend(remove.id);
                    setRemove(null);
                  },
                  "Friend removed.",
                )
              }
            >
              Remove friend
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
