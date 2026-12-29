import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import cotestLogo from "../assets/cotest-logo.jpg";
import { useAuth } from "../hooks/useAuth";
import "../pages/Workspace.css";

export default function Layout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  async function handleSignOut() {
    navigate("/", { replace: true });
    await signOut();
  }

  return (
    <div className="ws-app">
      <aside className="ws-sidebar">
        <Link to="/" className="ws-brand">
          <img src={cotestLogo} alt="CoTest logo" />
          <h2>CoTest</h2>
        </Link>

        <nav className="ws-nav" aria-label="Workspace">
          <NavLink to="/overview" end>
            Dashboard
          </NavLink>
          <NavLink to="/crawl">Crawl &amp; Generate</NavLink>
          <NavLink to="/review">Review Queue</NavLink>
          {user?.role === "admin" && <NavLink to="/admin">Admin</NavLink>}
        </nav>

        <div className="ws-sidebar-spacer" />

        <div className="ws-user-box">
          <span className="ws-user-email" title={user?.email}>
            {user?.email}
          </span>
          <button type="button" className="ws-logout-btn" onClick={handleSignOut}>
            Log out
          </button>
        </div>
      </aside>

      <div className="ws-content">
        <Outlet />
      </div>
    </div>
  );
}
