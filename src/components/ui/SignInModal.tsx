"use client";

import { ArrowRight, Code2, LoaderCircle, ShieldCheck, X } from "lucide-react";
import { useState } from "react";

interface SignInModalProps {
  close: () => void;
  onSignedIn: () => Promise<void> | void;
}

export default function SignInModal({ close, onSignedIn }: SignInModalProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [step, setStep] = useState<"email" | "password" | "setup">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const lookup = async () => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/lookup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not find your account.");
      setStep(result.mode === "setup" ? "setup" : "password");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not check this account.");
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      if (step === "setup" && password !== confirm) throw new Error("The passwords do not match.");
      const endpoint = step === "setup" ? "/api/auth/first-password" : "/api/auth/login";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not sign in.");
      await onSignedIn();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    void (step === "email" ? lookup() : submit());
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <form className="modal-card signin-card" onSubmit={handleSubmit}>
        <button type="button" className="modal-close icon-button" onClick={close} aria-label="Close">
          <X size={16} />
        </button>
        <span className="modal-icon">
          <Code2 size={20} />
        </span>
        <div className="modal-kicker">YOUR JOURNEY, SAVED</div>
        <h2>{step === "setup" ? "Set your password" : step === "password" ? "Welcome back" : "Welcome to trackdsa"}</h2>
        <p>
          {step === "email"
            ? "Enter the email address the admin added for you."
            : step === "setup"
              ? "Choose a password for your invited account, then finish setting up your profile."
              : "Enter your password to continue to your DSA tracker."}
        </p>
        <label className="form-label">
          Email address
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            readOnly={step !== "email"}
            required
          />
        </label>
        {step !== "email" && (
          <label className="form-label">
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={step === "setup" ? "At least 10 characters" : "Your password"}
              autoComplete={step === "setup" ? "new-password" : "current-password"}
              required
            />
          </label>
        )}
        {step === "setup" && (
          <label className="form-label">
            Confirm password
            <input
              type="password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              placeholder="Type it again"
              autoComplete="new-password"
              required
            />
          </label>
        )}
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="button button-primary modal-submit" disabled={busy}>
          {busy ? (
            <LoaderCircle className="spin" size={16} />
          ) : (
            <>
              {step === "email" ? <ArrowRight size={16} /> : <ShieldCheck size={16} />}
              {step === "email" ? "Continue with email" : step === "setup" ? "Set password" : "Sign in"}
            </>
          )}
        </button>
        {step !== "email" && (
          <button
            type="button"
            className="link-button auth-back"
            onClick={() => {
              setStep("email");
              setPassword("");
              setConfirm("");
              setError("");
            }}
          >
            Use a different email
          </button>
        )}
        <div className="modal-privacy">
          <ShieldCheck size={13} />
          Accounts are created by your trackdsa admin.
        </div>
      </form>
    </div>
  );
}
