import { Navigate, Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Notice, Spinner } from "../components/ui";
import { sessionRead } from "../lib/storage";
export default function AuthCallback() {
  const { user, loading, error } = useAuth();
  if (loading) return <Spinner label="Completing sign-in…" />;
  const next = sessionRead("gs-return-to");
  return user ? (
    <Navigate
      to={
        next && ["/calendar", "/friends", "/import", "/settings"].includes(next)
          ? next
          : "/calendar"
      }
      replace
    />
  ) : (
    <div className="auth-error">
      <Notice>
        {error ??
          "Sign-in could not be completed. The link may have expired; please try signing in again."}
      </Notice>
      <Link className="button secondary" to="/">
        Back to sign in
      </Link>
    </div>
  );
}
