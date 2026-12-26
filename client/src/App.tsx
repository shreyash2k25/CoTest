import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import RequireAuth from "./components/RequireAuth";
import { AuthProvider } from "./hooks/useAuth";
import Admin from "./pages/Admin";
import Crawl from "./pages/Crawl";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Overview from "./pages/Overview";
import ReviewQueue from "./pages/ReviewQueue";

// The router (BrowserRouter / MemoryRouter) is supplied by the caller so tests can control the URL.
export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route element={<RequireAuth />}>
          <Route element={<Layout />}>
            <Route path="overview" element={<Overview />} />
            <Route path="crawl" element={<Crawl />} />
            <Route path="review" element={<ReviewQueue />} />
            <Route element={<RequireAuth role="admin" />}>
              <Route path="admin" element={<Admin />} />
            </Route>
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
