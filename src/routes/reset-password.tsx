import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import logo from "@/assets/threewire-logo.png.asset.json";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Three Wire | Reset Password" },
      { name: "description", content: "Choose a new password for your Three Wire ATM account." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Three Wire | Reset Password" },
      { property: "og:description", content: "Choose a new password for your Three Wire ATM account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [ready, setReady] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // The emailed link signs the visitor in with a recovery session; without it there is nothing to reset.
  useEffect(() => {
    const fromLink = window.location.hash.includes("type=recovery");
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (fromLink && session)) setReady(true);
    });
    void supabase.auth.getSession().then(({ data: s }) => setReady((r) => r ?? s.session !== null));
    return () => data.subscription.unsubscribe();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    if (password !== again) return setError("The two passwords do not match.");
    setBusy(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) return setError(err.message);
    void navigate({ to: "/app/$page", params: { page: "dashboard" }, replace: true });
  };

  return (
    <div className="login-scope">
      <main className="login-shell">
        <div className="login-wrapper">
          <section className="login-card" aria-label="Reset password">
            <div className="login-brand"><img src={logo.url} alt="Three Wire ATM Services" className="login-brand-logo" /></div>
            <div className="login-header">
              <h1 className="login-title">Choose a New Password</h1>
              <p className="login-subtitle">{ready === false ? "This reset link is no longer valid." : "Enter the new password for your account."}</p>
            </div>
            {ready === false ? (
              <Link to="/auth" className="forgot-link">Back to sign in</Link>
            ) : (
              <form onSubmit={submit}>
                <div className="form-group">
                  <label className="form-label" htmlFor="newPassword">New Password</label>
                  <div className="input-wrap">
                    <input id="newPassword" type="password" className="form-input" style={{ paddingLeft: 14 }} autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="newPasswordAgain">Repeat Password</label>
                  <div className="input-wrap">
                    <input id="newPasswordAgain" type="password" className="form-input" style={{ paddingLeft: 14 }} autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} />
                  </div>
                </div>
                <div className="login-row" style={{ justifyContent: "flex-end" }}>
                  <button type="submit" className="btn-login" disabled={busy || ready === null}><span>{busy ? "Saving…" : "Save Password"}</span></button>
                </div>
                {error ? <div role="alert" className="tw-notice">{error}</div> : null}
              </form>
            )}
          </section>
          <footer className="login-footer">&copy; 2026 Three Wire ATM.</footer>
        </div>
      </main>
    </div>
  );
}
