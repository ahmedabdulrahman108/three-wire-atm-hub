import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import logo from "@/assets/threewire-logo.png.asset.json";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Three Wire | Login" },
      { name: "description", content: "Sign in to the Three Wire ATM operations portal." },
      { property: "og:title", content: "Three Wire | Login" },
      { property: "og:description", content: "Sign in to the Three Wire ATM operations portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

const UserIcon = () => (
  <svg className="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" />
  </svg>
);
const MailIcon = () => (
  <svg className="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><polyline points="22,6 12,13 2,6" />
  </svg>
);
const LockIcon = ({ size }: { size?: number }) => (
  <svg className={size ? undefined : "input-icon"} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

function AuthPage() {
  const navigate = useNavigate();
  // Until the first Operations Manager exists, the page offers to create that account.
  const hasManager = useQuery({
    queryKey: ["has-any-manager"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("has_any_manager");
      if (error) throw new Error(error.message);
      return data;
    },
  });
  const setup = hasManager.data === false;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSent, setForgotSent] = useState(false);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/app/$page", params: { page: "dashboard" }, replace: true });
    });
  }, [navigate]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      if (setup) {
        if (password.length < 8) return setNotice({ ok: false, text: "Password must be at least 8 characters." });
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: window.location.origin, data: { full_name: fullName.trim() } },
        });
        if (error) return setNotice({ ok: false, text: error.message });
        if (data.session) return void navigate({ to: "/app/$page", params: { page: "dashboard" }, replace: true });
        await hasManager.refetch();
        return setNotice({ ok: true, text: "Account created. Open the confirmation link sent to your email, then sign in here." });
      }
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) {
        return setNotice({ ok: false, text: /confirm/i.test(error.message) ? "Confirm your email first using the link we sent you." : "Wrong email or password." });
      }
      void navigate({ to: "/app/$page", params: { page: "dashboard" }, replace: true });
    } finally {
      setBusy(false);
    }
  };

  const sendReset = async () => {
    if (!forgotEmail.trim()) return;
    await supabase.auth.resetPasswordForEmail(forgotEmail.trim(), { redirectTo: `${window.location.origin}/reset-password` });
    setForgotSent(true);
  };

  return (
    <div className="login-scope">
      <main className="login-shell">
        <div className="login-wrapper">
          <section className="login-card" aria-label="Sign in">
            <div className="login-brand">
              <img src={logo.url} alt="Three Wire ATM Services" className="login-brand-logo" />
            </div>

            <div className="login-header">
              <h1 className="login-title">{setup ? "Set Up the Portal" : "Welcome Back!"}</h1>
              <p className="login-subtitle">{setup ? "Create the Operations Manager account. It has every permission." : "Sign in to continue to ATM Operations."}</p>
            </div>

            <form onSubmit={submit} noValidate={false}>
              {setup ? (
                <div className="form-group">
                  <label className="form-label" htmlFor="txtfullname">Full Name</label>
                  <div className="input-wrap">
                    <UserIcon />
                    <input id="txtfullname" type="text" className="form-input" placeholder="Enter Full Name" autoComplete="name" required maxLength={100} value={fullName} onChange={(e) => setFullName(e.target.value)} />
                  </div>
                </div>
              ) : null}

              <div className="form-group">
                <label className="form-label" htmlFor="txtemail">Email</label>
                <div className="input-wrap">
                  <MailIcon />
                  <input id="txtemail" type="email" className="form-input" placeholder="Enter Email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="txtpassword">Password</label>
                <div className="input-wrap">
                  <LockIcon />
                  <input id="txtpassword" type={showPassword ? "text" : "password"} className="form-input has-toggle" placeholder="Enter Password" autoComplete={setup ? "new-password" : "current-password"} required value={password} onChange={(e) => setPassword(e.target.value)} />
                  <button type="button" className="toggle-password" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((v) => !v)}>
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />
                    </svg>
                  </button>
                </div>
              </div>

              <div className="login-row" style={{ justifyContent: "flex-end" }}>
                <button type="submit" className="btn-login" disabled={busy || hasManager.isPending}>
                  <span>{busy ? "Please wait…" : setup ? "Create Account" : "Log In"}</span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" />
                  </svg>
                </button>
              </div>

              {notice ? <div role="alert" className={`tw-notice ${notice.ok ? "is-ok" : ""}`}>{notice.text}</div> : null}

              <div className="login-divider" />

              <div className="login-aux">
                {setup ? <span /> : (
                  <a href="#forgot" className="forgot-link" onClick={(e) => { e.preventDefault(); setForgotEmail(email); setForgotSent(false); setForgotOpen(true); }}>
                    <LockIcon size={14} />
                    <span>Forgot your password?</span>
                  </a>
                )}
                <span className="env-badge"><span className="env-dot" />ATM Network Online</span>
              </div>
            </form>
          </section>

          <footer className="login-footer">&copy; 2026 Three Wire ATM.</footer>
        </div>
      </main>

      {forgotOpen ? (
        <div className="modal-backdrop is-open" role="dialog" aria-modal="true" aria-labelledby="forgotTitle" onMouseDown={(e) => e.target === e.currentTarget && setForgotOpen(false)}>
          <div className="modal-box">
            <div className="modal-head">
              <h3 id="forgotTitle">Reset Password</h3>
              <button type="button" className="modal-close" aria-label="Close" onClick={() => setForgotOpen(false)}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
              </button>
            </div>
            <p className="modal-desc">Enter your account email and we will send you a link to choose a new password.</p>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="resetIdentity">Email</label>
              <div className="input-wrap">
                <MailIcon />
                <input id="resetIdentity" type="email" className="form-input" placeholder="e.g. ops.manager@threewireatm.com" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} />
              </div>
            </div>
            <div className={`alert-inline ${forgotSent ? "is-visible" : ""}`}>If this email has an account, a reset link is on its way.</div>
            <div className="modal-actions">
              <button type="button" className="btn-secondary" onClick={() => setForgotOpen(false)}>Cancel</button>
              <button type="button" className="btn-login" style={{ height: 38, padding: "0 16px" }} onClick={() => void sendReset()}>Send Link</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
