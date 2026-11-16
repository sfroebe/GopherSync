import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  CalendarDays,
  Plus,
  Users,
  LockKeyhole,
  ChevronDown,
  Check,
} from "lucide-react";
import { DateTime } from "luxon";
import { useAuth } from "../contexts/AuthContext";
import { useData } from "../contexts/DataContext";
import { readStorage, writeStorage } from "../lib/storage";
import { Avatar, Empty, Spinner } from "../components/ui";
import {
  WeeklyCalendar,
  USER_COLORS,
  type CalendarPerson,
} from "../components/WeeklyCalendar";
export default function Dashboard() {
  const { user } = useAuth(),
    data = useData(),
    me = data.profiles.find((p) => p.id === user!.id);
  const semesters = useMemo(
    () =>
      [...new Set(data.schedules.map((s) => s.semester))].sort((a, b) => {
        const sa = data.schedules.find((s) => s.semester === a)!,
          sb = data.schedules.find((s) => s.semester === b)!;
        return sb.startDate.localeCompare(sa.startDate);
      }),
    [data.schedules],
  );
  const [choice, setChoice] = useState(""),
    semester = semesters.includes(choice)
      ? choice
      : (semesters.find((v) =>
          data.schedules.some(
            (s) =>
              s.semester === v &&
              s.startDate <= DateTime.now().toISODate()! &&
              s.endDate >= DateTime.now().toISODate()!,
          ),
        ) ??
        semesters[0] ??
        "");
  const schedules = useMemo(
    () => data.schedules.filter((s) => s.semester === semester),
    [data.schedules, semester],
  );
  const people = useMemo<CalendarPerson[]>(() => {
    const ids = [...new Set(schedules.map((s) => s.ownerId))].sort((a, b) =>
      a === user!.id ? -1 : b === user!.id ? 1 : a.localeCompare(b),
    );
    return ids.map((id, index) => ({
      ...(data.profiles.find((p) => p.id === id) ?? {
        id,
        display_name: "Gopher",
        username: "gopher",
        avatar_url: null,
      }),
      color: USER_COLORS[index % USER_COLORS.length],
    }));
  }, [schedules, data.profiles, user]);
  const storageKey = `gs-selected-${user!.id}`;
  const [selection, setSelection] = useState<string[] | null>(() => {
    try {
      const raw = readStorage(storageKey);
      const v = raw ? JSON.parse(raw) : null;
      return Array.isArray(v) && v.every((x) => typeof x === "string")
        ? v
        : null;
    } catch {
      return null;
    }
  });
  const selected = useMemo(
    () =>
      people
        .map((p) => p.id)
        .filter((id) => selection === null || selection.includes(id)),
    [people, selection],
  );
  useEffect(() => {
    if (selection !== null) writeStorage(storageKey, JSON.stringify(selection));
  }, [selection, storageKey]);
  const [weekends, setWeekends] = useState(
    readStorage("gs-weekends") === "true",
  );
  const toggle = (id: string) =>
    setSelection((old) => {
      const base = old ?? people.map((p) => p.id);
      return base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
    });
  if (data.loading) return <Spinner label="Loading your circle’s schedules…" />;
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            A LITTLE PLANNING. A LOT MORE POSSIBILITY.
          </span>
          <h1>
            Your week, in sync<span className="gold-period">.</span>
          </h1>
          <p>
            Hey {me?.display_name.split(" ")[0] ?? "Gopher"}. Let’s find some
            time together.
          </p>
        </div>
        <Link className="button primary" to="/import">
          <Plus size={17} /> Import schedule
        </Link>
      </div>
      <section className="schedule-strip" aria-label="Schedule visibility">
        <div className="strip-heading">
          <div>
            <h2>
              Your circle <span>{people.length}</span>
            </h2>
            <p>Choose whose week you want to see.</p>
          </div>
          <div className="select-wrapper">
            <CalendarDays size={16} />
            <label className="sr-only" htmlFor="semester">
              Semester
            </label>
            <select
              id="semester"
              value={semester}
              onChange={(e) => setChoice(e.target.value)}
              disabled={!semesters.length}
            >
              {semesters.length ? (
                semesters.map((s) => <option key={s}>{s}</option>)
              ) : (
                <option value="">No semesters yet</option>
              )}
            </select>
            <ChevronDown size={14} />
          </div>
        </div>
        <div className="people-row">
          {people.map((p) => {
            const s = schedules.find((s) => s.ownerId === p.id)!;
            return (
              <label
                className={`person-toggle ${selected.includes(p.id) ? "is-selected" : ""}`}
                key={p.id}
                style={{ "--person-color": p.color } as React.CSSProperties}
              >
                <input
                  type="checkbox"
                  checked={selected.includes(p.id)}
                  onChange={() => toggle(p.id)}
                  aria-label={`Show ${p.display_name} schedule`}
                />
                <Avatar name={p.display_name} color={p.color} />
                <span className="person-info">
                  <strong>
                    {p.display_name}
                    {p.id === user!.id && <small> (you)</small>}
                  </strong>
                  <span>
                    {s.courses.length} courses
                    {s.visibility === "private" && (
                      <>
                        {" "}
                        · <LockKeyhole size={10} /> Private
                      </>
                    )}
                  </span>
                </span>
                <span className="person-check" aria-hidden="true">
                  {selected.includes(p.id) && <Check size={13} />}
                </span>
              </label>
            );
          })}
          <Link to="/friends" className="add-person">
            <span>
              <Plus size={17} />
            </span>{" "}
            Add friends
          </Link>
        </div>
      </section>
      {schedules.length ? (
        <WeeklyCalendar
          key={semester}
          schedules={schedules}
          people={people}
          selected={selected}
          weekends={weekends}
          onWeekends={() =>
            setWeekends((old) => {
              writeStorage("gs-weekends", String(!old));
              return !old;
            })
          }
        />
      ) : (
        <div className="card">
          <Empty title="Your semester starts here.">
            Import a class schedule to bring your week to life, or connect with
            friends who are sharing theirs.
          </Empty>
          <div className="empty-actions">
            <Link className="button primary" to="/import">
              Import your classes <ArrowUpRight size={16} />
            </Link>
            <Link className="button secondary" to="/friends">
              <Users size={16} /> Find friends
            </Link>
          </div>
        </div>
      )}
      <div className="dashboard-note">
        <LockKeyhole size={15} />
        <span>
          {data.schedules.some(
            (s) => s.ownerId === user!.id && s.visibility === "friends",
          )
            ? "Your shared semesters are visible to accepted friends."
            : "Your schedule is private. Share it with friends when you’re ready."}
        </span>
        <Link to="/settings">
          Manage sharing <ArrowUpRight size={14} />
        </Link>
      </div>
    </>
  );
}
