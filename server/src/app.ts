import express from "express";

// App is exported without listen() so tests can call it directly.
export const app = express();
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});
