import { useEffect, useState } from "react";
import { api } from "../api/client";
import { useAuth } from "../hooks/useAuth";

export default function Overview() {
  const { user } = useAuth();
  const [status, setStatus] = useState("checking...");

  useEffect(() => {
    api<{ status: string }>("/health")
      .then((d) => setStatus(d.status))
      .catch((e: Error) => setStatus(`unreachable: ${e.message}`));
  }, []);

  return (
    <>
      <h1>Overview</h1>
      <p>
        Signed in as {user?.email} ({user?.role}).
      </p>
      <p className="muted">API status: {status}</p>
    </>
  );
}
