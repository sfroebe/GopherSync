import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { DataProvider } from "./contexts/DataContext";
import { Layout } from "./components/Layout";
import { Spinner } from "./components/ui";
import Landing from "./pages/Landing";
import { ExtensionReceiver } from "./components/ExtensionReceiver";
import AuthCallback from "./pages/AuthCallback";
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Friends = lazy(() => import("./pages/Friends"));
const ImportPage = lazy(() => import("./pages/ImportPage"));
const Settings = lazy(() => import("./pages/Settings"));
function Protected() {
  const { user, loading } = useAuth();
  if (loading) return <Spinner label="Restoring your session…" />;
  return user ? (
    <DataProvider key={user.id}>
      <Layout />
    </DataProvider>
  ) : window.location.pathname === "/import" &&
    new URLSearchParams(window.location.search).has("handoff") ? (
    <Landing />
  ) : (
    <Navigate to="/" replace />
  );
}
export default function App() {
  return (
    <AuthProvider>
      <ExtensionReceiver />
      <Suspense fallback={<Spinner />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route element={<Protected />}>
            <Route path="/calendar" element={<Dashboard />} />
            <Route path="/friends" element={<Friends />} />
            <Route path="/import" element={<ImportPage />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
          <Route
            path="*"
            element={
              <div className="fatal">
                <h1>That page wandered off.</h1>
                <a href="/calendar">Return to your calendar</a>
              </div>
            }
          />
        </Routes>
      </Suspense>
    </AuthProvider>
  );
}
