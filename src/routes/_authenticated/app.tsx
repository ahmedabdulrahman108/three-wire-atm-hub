import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, Outlet, useNavigate, useParams } from "@tanstack/react-router";
import {
  Activity, Briefcase, Calendar, ChevronRight, Image, Inbox, List, Mail, Map as MapIcon, Monitor, Settings, SlidersHorizontal, type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import logo from "@/assets/threewire-logo.png.asset.json";
import { AccountProvider, useDebounced } from "@/components/threewire/ui";
import { supabase } from "@/integrations/supabase/client";
import { getAccount, searchMachines, type Account } from "@/lib/db";
import { findGroupForRoute, navTree, routeMeta, type IconName } from "@/lib/nav";
import { canOpenRoute, homeRoute, ROLE_LABELS } from "@/lib/permissions";

export const Route = createFileRoute("/_authenticated/app")({
  component: PortalShell,
});

const ICONS: Record<IconName, LucideIcon> = {
  desktop: Monitor, briefcase: Briefcase, mail: Mail, calendar: Calendar, sliders: SlidersHorizontal, inbox: Inbox, chart: Activity, list: List,
  map: MapIcon, settings: Settings, image: Image,
};

function PortalShell() {
  const account = useQuery({ queryKey: ["account"], queryFn: getAccount });
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  };

  if (account.isPending) return <div className="tw-center-screen"><div className="row-loading">Loading…</div></div>;
  if (account.isError || !account.data) {
    return (
      <div className="tw-center-screen">
        <div className="surface-card tw-center-card">
          <h2 className="card-title">The portal could not load your account</h2>
          <p className="card-subtitle">Check your connection and try again.</p>
          <div className="btn-row" style={{ justifyContent: "center", marginTop: 14 }}>
            <button type="button" className="btn btn-primary" onClick={() => void account.refetch()}>Try again</button>
            <button type="button" className="btn btn-secondary" onClick={() => void signOut()}>Sign Out</button>
          </div>
        </div>
      </div>
    );
  }
  if (!account.data.role) {
    return (
      <div className="tw-center-screen">
        <div className="surface-card tw-center-card">
          <h2 className="card-title">Your account is not active yet</h2>
          <p className="card-subtitle">Ask the Operations Manager to activate {account.data.email} and give it a role, then sign in again.</p>
          <button type="button" className="btn btn-secondary" style={{ marginTop: 14 }} onClick={() => void signOut()}>Sign Out</button>
        </div>
      </div>
    );
  }
  return (
    <AccountProvider value={account.data}>
      <Shell account={account.data} onSignOut={() => void signOut()} />
    </AccountProvider>
  );
}

function Shell({ account, onSignOut }: { account: Account; onSignOut: () => void }) {
  const params = useParams({ strict: false });
  const onVisitPhotos = params.visitId !== undefined;
  const route = params.page ?? (onVisitPhotos ? "visit-photos" : "dashboard");
  const meta = routeMeta[route] ?? (onVisitPhotos ? { title: "Visit Photos", section: "Create Visit" } : { title: "Dashboard", section: "Overview" });
  const navigate = useNavigate();
  const [openGroup, setOpenGroup] = useState<string | null>(findGroupForRoute(route));
  const [userOpen, setUserOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounced = useDebounced(term.trim());
  const isBank = account.role === "bank";

  const items = navTree
    .map((item) => (item.children ? { ...item, children: item.children.filter((c) => canOpenRoute(account.role, c.route)) } : item))
    .filter((item) => (item.children ? item.children.length > 0 : canOpenRoute(account.role, item.route ?? "")));

  useEffect(() => {
    const group = findGroupForRoute(route);
    if (group) setOpenGroup(group);
    document.body.classList.remove("mobile-nav-open");
    window.scrollTo({ top: 0 });
  }, [route]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", localStorage.getItem("threewire_theme") === "dark" ? "dark" : "light");
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    const onClick = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!userRef.current?.contains(t)) setUserOpen(false);
      if (!searchRef.current?.contains(t)) setSearchOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
      document.body.classList.remove("sidebar-collapsed", "mobile-nav-open");
    };
  }, []);

  const machines = useQuery({ queryKey: ["machine-search", debounced, 4], queryFn: () => searchMachines(debounced, 4), enabled: canOpenRoute(account.role, "setup-machines") && debounced.length > 0 });
  const lower = term.trim().toLowerCase();
  const pages = lower
    ? Object.entries(routeMeta)
        .filter(([r, m]) => canOpenRoute(account.role, r) && (m.title.toLowerCase().includes(lower) || m.section.toLowerCase().includes(lower)))
        .slice(0, 5)
    : [];
  const terminals = lower ? machines.data ?? [] : [];

  const toggleSidebar = () => document.body.classList.toggle(window.innerWidth <= 900 ? "mobile-nav-open" : "sidebar-collapsed");
  const toggleTheme = () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("threewire_theme", next);
  };
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => {});
    else void document.exitFullscreen?.().catch(() => {});
  };
  const closeSearch = () => {
    setSearchOpen(false);
    setTerm("");
  };

  return (
    <div className="app-shell">
      <div className="sidebar-backdrop" onClick={() => document.body.classList.remove("mobile-nav-open")} />

      <aside className="sidebar" aria-label="Main navigation">
        <Link to="/app/$page" params={{ page: items[0]?.route ?? homeRoute(account.role) }} className="sidebar-brand">
          <img src={logo.url} alt="Three Wire ATM Services" className="sidebar-brand-logo" />
        </Link>
        <nav className="sidebar-scroll">
          <ul className="nav-list">
            {items.map((item) => {
              const Icon = ICONS[item.icon];
              const active = item.route === route || (item.children?.some((c) => c.route === route) ?? false);
              const open = item.children !== undefined && openGroup === item.id;
              return (
                <li key={item.id} className={`nav-item ${active ? "is-active" : ""} ${open ? "is-open" : ""}`}>
                  {item.children ? (
                    <button type="button" className="nav-link" aria-expanded={open} onClick={() => {
                      if (window.innerWidth > 900) document.body.classList.remove("sidebar-collapsed");
                      setOpenGroup(open ? null : item.id);
                    }}>
                      <Icon className="nav-icon" strokeWidth={1.9} />
                      <span className="nav-label">{item.label}</span>
                      <ChevronRight className="nav-chevron" strokeWidth={2} />
                    </button>
                  ) : (
                    <Link to="/app/$page" params={{ page: item.route ?? "dashboard" }} className="nav-link" style={{ textDecoration: "none" }}>
                      <Icon className="nav-icon" strokeWidth={1.9} />
                      <span className="nav-label">{item.label}</span>
                    </Link>
                  )}
                  {item.children ? (
                    <ul className="nav-submenu">
                      {item.children.map((child) => (
                        <li key={child.id}>
                          <Link to="/app/$page" params={{ page: child.route }} className={`nav-sublink ${child.route === route ? "is-active" : ""}`} style={{ textDecoration: "none" }}>
                            <span>{child.label}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>

      <div className="main-wrapper">
        <header className="topbar">
          <div className="topbar-left">
            <button type="button" className="icon-btn" aria-label="Toggle navigation menu" title="Toggle sidebar" onClick={toggleSidebar}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
            <div className="topbar-heading">
              <h1 className="page-title">{meta.title}</h1>
              <span className="section-pill">{meta.section}</span>
            </div>
          </div>

          <div className="topbar-right">
            {isBank ? null : (
              <div className="search-box" ref={searchRef}>
                <label className="search-trigger" htmlFor="globalSearch">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                  <input id="globalSearch" ref={inputRef} className="search-input" type="search" placeholder="Search pages or ATM serial..." autoComplete="off" value={term}
                    onChange={(e) => { setTerm(e.target.value); setSearchOpen(true); }} onFocus={() => setSearchOpen(true)} />
                  <span className="kbd-hint">Ctrl K</span>
                </label>
                <div className={`search-dropdown ${searchOpen && lower ? "is-open" : ""}`} role="listbox">
                  {pages.length ? <div className="search-group-label">Pages</div> : null}
                  {pages.map(([r, m]) => (
                    <button key={r} type="button" className="search-result-item" onClick={() => { closeSearch(); void navigate({ to: "/app/$page", params: { page: r } }); }}>
                      <span>{m.title}</span><span className="search-result-meta">{m.section}</span>
                    </button>
                  ))}
                  {terminals.length ? <div className="search-group-label">Terminals</div> : null}
                  {terminals.map((m) => (
                    <button key={m.id} type="button" className="search-result-item" onClick={() => { closeSearch(); void navigate({ to: "/app/$page", params: { page: "setup-machines" }, search: { serial: m.serial } }); }}>
                      <span dir="auto">{m.name}</span><span className="search-result-meta">{m.serial}</span>
                    </button>
                  ))}
                  {!pages.length && !terminals.length ? (
                    <div style={{ padding: 14, textAlign: "center", color: "var(--text-muted)", fontSize: 13 }}>{machines.isFetching ? "Searching…" : "No matching pages or ATM serials"}</div>
                  ) : null}
                </div>
              </div>
            )}

            <button type="button" className="icon-btn" aria-label="Toggle color theme" title="Switch Light / Dark theme" onClick={toggleTheme}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" /></svg>
            </button>
            <button type="button" className="icon-btn" aria-label="Toggle fullscreen" title="Fullscreen" onClick={toggleFullscreen}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 3 21 3 21 9" /><polyline points="9 21 3 21 3 15" /><line x1="21" y1="3" x2="14" y2="10" /><line x1="3" y1="21" x2="10" y2="14" />
              </svg>
            </button>

            <div className="user-menu-wrap" ref={userRef}>
              <button type="button" className="user-btn" aria-haspopup="true" aria-expanded={userOpen} onClick={() => setUserOpen((v) => !v)}>
                <span className="user-avatar">{account.fullName.slice(0, 2).toUpperCase()}</span>
                <span className="user-name-label">{account.fullName}</span>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
              </button>
              <div className={`user-dropdown ${userOpen ? "is-open" : ""}`} role="menu">
                <div className="user-dropdown-head">
                  <strong>{account.role ? ROLE_LABELS[account.role] : "Three Wire Portal"}</strong>
                  <span>{account.email}</span>
                </div>
                <button type="button" className="dropdown-action is-danger" role="menuitem" onClick={onSignOut}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" />
                  </svg>
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>

      <div id="chartTooltip" className="chart-tooltip" aria-hidden="true" />
    </div>
  );
}
