import {
  ArrowRight,
  CalendarDays,
  Check,
  ShieldCheck,
  Users,
  Sparkles,
} from "lucide-react";
import { Link, Navigate } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { supabase } from "../lib/supabase";
import { Logo, Notice, Spinner } from "../components/ui";
import { errorMessage, sessionRead } from "../lib/storage";
export default function Landing() {
  const { user, loading, error, signIn, enterDemo } = useAuth(),
    [localError, setLocalError] = useState(""),
    [busy, setBusy] = useState(false);
  if (loading) return <Spinner label="Restoring your session…" />;
  if (user)
    return (
      <Navigate
        to={sessionRead("gs-pending-import") ? "/import" : "/calendar"}
        replace
      />
    );
  return (
    <div className="landing">
      <header className="landing-nav">
        <Logo />
        <span className="eyebrow">FOR YOUR GOPHER CIRCLE</span>
      </header>
      <main className="landing-main">
        <section className="landing-copy">
          <span className="pill">
            <Sparkles size={14} /> Less back-and-forth. More together.
          </span>
          <h1>
            Your classes.
            <br />
            Your friends.
            <br />
            <em>Your time together.</em>
          </h1>
          <p>
            Find a study session, a coffee break, or just a moment to catch up.
            Bring your class schedules into one shared view.
          </p>
          {(error || localError) && <Notice>{error || localError}</Notice>}
          <button
            className="button primary google-button"
            disabled={busy || !supabase}
            onClick={() => {
              setBusy(true);
              void signIn().catch((e) => {
                setLocalError(errorMessage(e));
                setBusy(false);
              });
            }}
          >
            <svg viewBox="0 0 20 20" width="19" height="19" aria-hidden="true">
              <path
                fill="currentColor"
                d="M19 10.2c0-.7-.1-1.4-.2-2.1H10v3.7h5a4.3 4.3 0 0 1-1.8 2.8c-.8.5-1.8.8-3.2.8A5.5 5.5 0 1 1 13.6 6l2.8-2.8A9.4 9.4 0 1 0 10 19.5c5.5 0 9-3.9 9-9.3Z"
              />
            </svg>
            {busy ? "Opening Google…" : "Continue with Google"}
            <ArrowRight size={18} />
          </button>
          {!supabase && !error && (
            <>
              <button
                className="button secondary demo-button"
                onClick={enterDemo}
              >
                Explore the local demo <ArrowRight size={16} />
              </button>
              <small className="muted">
                Google sign-in becomes available after Supabase setup.
              </small>
            </>
          )}
          <div className="landing-trust">
            <ShieldCheck size={17} />
            <span>
              Private until you choose to share. No Google Calendar access.
            </span>
          </div>
        </section>
        <section
          className="landing-preview"
          aria-label="Illustrated group schedule"
        >
          <div className="preview-heading">
            <div>
              <span className="eyebrow">
                A LITTLE LESS “WHEN ARE YOU FREE?”
              </span>
              <h3>A week in sync.</h3>
            </div>
            <CalendarDays size={23} />
          </div>
          <div className="preview-people">
            <span>
              <i style={{ background: "#7a0019" }} />
              You
            </span>
            <span>
              <i style={{ background: "#397c78" }} />
              Nick
            </span>
            <span>
              <i style={{ background: "#7064a8" }} />
              Will
            </span>
          </div>
          <div className="preview-grid">
            <div className="preview-days">
              <span>MON</span>
              <span>TUE</span>
              <span>WED</span>
            </div>
            <div className="preview-class p-one">
              CSCI 2021 <small>9:05 – 10:00 AM</small>
            </div>
            <div className="preview-class p-two">
              ECON 1101 <small>9:30 – 10:45 AM</small>
            </div>
            <div className="preview-class p-three">
              MATH 2263 <small>10:10 – 12:00 PM</small>
            </div>
            <div className="preview-class p-four">
              CSCI 1933 <small>10:00 – 11:00 AM</small>
            </div>
            <div className="preview-free">
              <Check size={18} />
              <div>
                <strong>Everyone's free</strong>
                <small>12:00 – 1:00 PM · Coffee, anyone?</small>
              </div>
            </div>
          </div>
          <div className="preview-caption">
            <Users size={16} /> Your circle, on the same page.
          </div>
        </section>
      </main>
      <section className="landing-features">
        {[
          {
            n: "01",
            title: "Bring your semester",
            text: "Import your classes from CSV or an iCalendar file.",
          },
          {
            n: "02",
            title: "Find your people",
            text: "Connect by username. Share only with accepted friends.",
          },
          {
            n: "03",
            title: "Make room for life",
            text: "See overlaps and find time that works for everyone.",
          },
        ].map((f) => (
          <article key={f.n}>
            <span>{f.n}</span>
            <h3>{f.title}</h3>
            <p>{f.text}</p>
          </article>
        ))}
      </section>
      <footer className="landing-footer">
        <span>GopherSync · Built for Gophers, by Gophers.</span>
        <Link to="/">Independent project · Not affiliated with UMN</Link>
      </footer>
    </div>
  );
}
