import { useEffect, useState } from "react";
import { api } from "../api/client";

export default function Admin() {
  const [status, setStatus] = useState("checking...");

  // Proves the server-side admin guard: a non-admin session would get 403 here.
  useEffect(() => {
    api<{ ok: boolean }>("/admin/ping")
      .then(() => setStatus("ok"))
      .catch((e: Error) => setStatus(`failed: ${e.message}`));
  }, []);

  return (
    <>
      <h1>Admin</h1>
      <p className="muted">Admin API: {status}</p>
    </>
  );
}
