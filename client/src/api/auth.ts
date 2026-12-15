import { api } from "./client";

export type User = { id: string; email: string; role: "user" | "admin" };

export const fetchMe = () => api<User>("/auth/me");
export const login = (email: string, password: string) =>
  api<User>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
export const logout = () => api<void>("/auth/logout", { method: "POST" });
