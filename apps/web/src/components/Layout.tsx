import {
  CalendarDays,
  Users,
  Upload,
  Settings,
  LogOut,
  ArrowUpRight,
  ShieldCheck,
  Menu,
  X,
} from "lucide-react";
import { NavLink, Outlet, Link } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { useData } from "../contexts/DataContext";
import { Avatar, Logo, Notice } from "./ui";
import { errorMessage } from "../lib/storage";
export function Layout() {
  const { user, demo, signOut } = useAuth(),
    data = useData(),
    [open, setOpen] = useState(false),
    [error, setError] = useState("");
  const me = data.profiles.find((p) => p.id === user?.id);
  const pending = data.requests.filter(
    (r) => r.recipient_id === user?.id,
  ).length;
  const nav = [
    { to: "/calendar", label: "Calendar", icon: CalendarDays },
    { to: "/friends", label: "Friends", icon: Users },
    { to: "/import", label: "Import schedule", icon: Upload },
    { to: "/settings", label: "Settings", icon: Settings },
  ];
  return (
    <div className="app-layout">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <header className="mobile-header">
        <Logo />
        <button
          className="icon-button"
          aria-label={open ? "Close navigation" : "Open navigation"}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
      </header>
      {open && (
        <button
          className="nav-backdrop"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
        />
      )}
      <aside className={`sidebar ${open ? "is-open" : ""}`}>
        <Link to="/calendar" className="logo-link" aria-label="GopherSync home">
          <Logo />
        </Link>
        <div className="campus-label">UNIVERSITY OF MINNESOTA</div>
        <nav aria-label="Main navigation">
          {nav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `nav-link ${isActive ? "active" : ""}`
              }
            >
              <Icon size={19} />
              <span>{label}</span>
              {label === "Friends" && pending > 0 && (
                <span className="nav-count">{pending}</span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-note">
          <span className="gold-icon">
            <ShieldCheck size={22} />
          </span>
          <h3>Your schedule. Your circle.</h3>
          <p>Only accepted friends can see schedules you choose to share.</p>
          <Link to="/settings">
            Sharing preferences <ArrowUpRight size={14} />
          </Link>
        </div>
        <div className="sidebar-profile">
          <Avatar name={me?.display_name ?? "Gopher"} />
          <div>
            <strong>{me?.display_name ?? "Your account"}</strong>
            <span>@{me?.username ?? "gopher"}</span>
          </div>
          <button
            className="icon-button"
            title="Sign out"
            aria-label="Sign out"
            onClick={() => {
              void signOut().catch((e) => setError(errorMessage(e)));
            }}
          >
            <LogOut size={18} />
          </button>
        </div>
      </aside>
      <div className="app-main">
        <div className="topbar">
          <span className="topbar-campus">
            Twin Cities <span> / </span> Your time, together
          </span>
          <div className="privacy-indicator">
            <span className="status-dot" />
            {demo ? "Local demo" : "Private by design"}
          </div>
        </div>
        {demo && (
          <div className="demo-banner">
            <strong>DEMO MODE</strong> Sample people and schedules. Changes stay
            in this browser.
          </div>
        )}
        <main id="main-content" tabIndex={-1}>
          {error && <Notice>{error}</Notice>}
          {data.error && (
            <Notice>
              {data.error}{" "}
              <button
                className="text-button"
                onClick={() => void data.refresh()}
              >
                Retry
              </button>
            </Notice>
          )}
          <Outlet />
        </main>
        <footer className="app-footer">
          <span>Made for the moments between classes.</span>
          <span>Independent student project · UMN Twin Cities</span>
        </footer>
      </div>
    </div>
  );
}
