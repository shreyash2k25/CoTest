import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ApiError } from "../api/client";
import cotestLogo from "../assets/cotest-logo.jpg";
import { useAuth } from "../hooks/useAuth";
import "./Login.css";

type FieldErrors = { email?: string; password?: string };

export default function Login() {
  const { user, signIn } = useAuth();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/overview";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);
  const [lightOff, setLightOff] = useState(false);
  const [pulling, setPulling] = useState(false);

  if (user) return <Navigate to={from} replace />;

  function toggleCord() {
    setLightOff((prev) => !prev);
    setPulling(true);
    window.setTimeout(() => setPulling(false), 200);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const next: FieldErrors = {};
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) next.email = "Enter a valid email address";
    if (!password) next.password = "Password is required";
    setErrors(next);
    setFormError("");
    if (next.email || next.password) return;

    setPending(true);
    try {
      await signIn(email.trim(), password);
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(
          err.status === 401
            ? "Invalid email or password"
            : err.status === 429
              ? "Too many attempts. Wait a few minutes and try again."
              : err.message,
        );
      } else {
        setFormError("Cannot reach the server. Try again.");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={lightOff ? "si-page si-off" : "si-page"}>
      <div className="si-glow" aria-hidden="true" />

      <div className="si-lamp">
        <svg viewBox="0 0 200 300" width="200" height="300" aria-hidden="true">
          <defs>
            <radialGradient id="si-g" cx="50%" cy="60%" r="60%">
              <stop offset="0" stopColor="#fff0bd" stopOpacity=".9" />
              <stop offset=".45" stopColor="#ffbe55" stopOpacity=".45" />
              <stop offset="1" stopColor="#ffd9a0" stopOpacity=".16" />
            </radialGradient>
            <linearGradient id="si-m" x1="0" x2="1">
              <stop offset="0" stopColor="#3a2408" />
              <stop offset=".35" stopColor="#f0c675" />
              <stop offset=".65" stopColor="#9a6a24" />
              <stop offset="1" stopColor="#2c1a05" />
            </linearGradient>
          </defs>
          <path d="M100 0V134" stroke="#3b332b" strokeWidth="5" />
          <path d="M100 0V134" stroke="#76695a" strokeWidth="5" strokeDasharray="1.5 3.5" />
          <path d="M95 132h10l2 24H93z" fill="#14100c" />
          <rect x="89" y="155" width="22" height="24" rx="2" fill="url(#si-m)" />
          <path d="M87 160l26-2M87 166l26-2M87 172l26-2" stroke="#e9b861" strokeWidth="2" />
          <path
            className="si-glass"
            d="M92 178c0 13-22 15-22 39v10c0 18 13 27 30 27s30-9 30-27v-10c0-24-22-26-22-39z"
            fill="url(#si-g)"
            stroke="#ffe7c0"
            strokeOpacity=".5"
          />
          <path d="M97 178L94 204M103 178l4 62" stroke="#c9a878" strokeWidth=".8" fill="none" />
          <path
            className="si-fil"
            d="M94 204 L108 204.0 L92 207.2 L108 210.4 L92 213.6 L108 216.8 L92 220.0 L108 223.2 L92 226.4 L108 229.6 L92 232.8 L108 236.0 L107 240"
            fill="none"
            stroke="#fff1b8"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M76 213v18q1 9 7 14M124 213v14"
            stroke="#fff"
            strokeOpacity=".6"
            strokeWidth="3"
            fill="none"
            strokeLinecap="round"
          />
        </svg>

        <button
          id="cord"
          type="button"
          className={pulling ? "si-cord si-pull" : "si-cord"}
          aria-label={lightOff ? "Show password" : "Hide password"}
          aria-pressed={lightOff}
          onClick={toggleCord}
        >
          <svg viewBox="0 0 44 130" width="44" height="130" aria-hidden="true">
            <path d="M38 2C24 16 14 22 14 40V118" fill="none" stroke="#b08a52" strokeWidth="1" />
            <rect x="12.5" y="116" width="3" height="11" rx="1.5" fill="#d8ad66" />
          </svg>
        </button>
      </div>

      <Link to="/" className="si-brand">
        <img src={cotestLogo} alt="" />
        <span>CoTest</span>
      </Link>

      <form className="si-form" onSubmit={onSubmit} noValidate>
        <label htmlFor="email">Email</label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={Boolean(errors.email)}
        />
        {errors.email && <p className="si-error">{errors.email}</p>}

        <label htmlFor="password">Password</label>
        <input
          id="password"
          type={lightOff ? "password" : "text"}
          autoComplete="current-password"
          spellCheck={false}
          autoCapitalize="off"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={Boolean(errors.password)}
        />
        {errors.password && <p className="si-error">{errors.password}</p>}

        {formError && (
          <p className="si-error" role="alert">
            {formError}
          </p>
        )}

        <button type="submit" className="si-go" disabled={pending}>
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <p className="si-hint">Pull the cord to hide your password. Access is invite-only.</p>
    </div>
  );
}
