import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

export default function Layout() {
  const { user, signOut } = useAuth();
  return (
    <div>
      <header className="topbar">
        <strong>CoTest</strong>
        <nav>
          <NavLink to="/" end>
            Overview
          </NavLink>
          {user?.role === "admin" && <NavLink to="/admin">Admin</NavLink>}
        </nav>
        <span className="spacer" />
        <span className="muted">{user?.email}</span>
        <button type="button" className="btn btn-secondary" onClick={signOut}>
          Log out
        </button>
      </header>
      <main className="page">
        <Outlet />
      </main>
    </div>
  );
}
