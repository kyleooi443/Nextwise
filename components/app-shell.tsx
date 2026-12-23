"use client";

import Link from "next/link";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { BrandSymbol } from "@/components/brand-symbol";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Bell, CalendarDays, ChartNoAxesColumnIncreasing, CheckSquare2, CircleHelp, Command, Focus, Inbox, LayoutDashboard, ListTodo, Menu, Search, Settings, UserRound, X } from "lucide-react";
import { useNextwise } from "@/components/app-provider";
import { describeScheduleChanges } from "@/lib/today";
import type { ViewKey } from "@/types/nextwise";

const items: { label: string; href: string; key: ViewKey; icon: typeof LayoutDashboard }[] = [
  { label: "Today", href: "/today", key: "today", icon: LayoutDashboard },
  { label: "Inbox", href: "/inbox", key: "inbox", icon: Inbox },
  { label: "Timeline", href: "/timeline", key: "timeline", icon: CalendarDays },
  { label: "Focus", href: "/focus", key: "focus", icon: Focus },
  { label: "Review", href: "/review", key: "review", icon: CheckSquare2 },
  { label: "Insights", href: "/insights", key: "insights", icon: ChartNoAxesColumnIncreasing },
  { label: "Settings", href: "/settings", key: "settings", icon: Settings },
];
const mobileItems = new Set<ViewKey>(["today", "inbox", "timeline", "review"]);

function Brand() {
  return <Link href="/today" className="brand" aria-label="nextwise home"><BrandSymbol /><span>nextwise</span></Link>;
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { state, isGuest, resetDemo, storageWarning } = useNextwise();
  const [query, setQuery] = useState("");
  const [utilitiesOpen, setUtilitiesOpen] = useState(false);
  const [dismissedRevisionId, setDismissedRevisionId] = useState<string | undefined>();
  const [mobileOpen, setMobileOpen] = useState(false);
  const utilitiesRef = useRef<HTMLDivElement>(null);
  const utilitiesButton = useRef<HTMLButtonElement>(null);
  const mobileMenuButton = useRef<HTMLButtonElement>(null);
  const mobileCloseButton = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const active = items.find((item) => item.href === pathname)?.key ?? "today";
  const revision = state.revisions[0];
  const planText = revision && !revision.undoneAt
    ? active === "today" ? describeScheduleChanges(revision) : revision.explanation
    : "";
  const hasPendingUpdate = revision && !revision.accepted && Boolean(planText);
  const showPlanBanner = active !== "timeline" && hasPendingUpdate
    && revision.id !== dismissedRevisionId
    && (active !== "today" || !state.preferences.contextPanelOpen);

  useEffect(() => {
    if (pathname === "/focus") return;
    function onShortcut(event: KeyboardEvent) {
      if (mobileOpen || document.querySelector("dialog[open]")) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setUtilitiesOpen(true);
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, [pathname, mobileOpen]);

  useEffect(() => {
    if (!utilitiesOpen) return;
    searchRef.current?.focus();

    function onOutsidePointer(event: globalThis.PointerEvent) {
      if (event.target instanceof Node && !utilitiesRef.current?.contains(event.target)) setUtilitiesOpen(false);
    }

    document.addEventListener("pointerdown", onOutsidePointer);
    return () => document.removeEventListener("pointerdown", onOutsidePointer);
  }, [utilitiesOpen]);

  useLayoutEffect(() => {
    if (!mobileOpen) return;
    mobileCloseButton.current?.focus({ preventScroll: true });
    const size = window.matchMedia("(max-width: 760px)");
    const close = () => setMobileOpen(false);
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMobileNavigation();
    };
    size.addEventListener("change", close);
    document.addEventListener("keydown", dismiss);
    return () => {
      size.removeEventListener("change", close);
      document.removeEventListener("keydown", dismiss);
    };
  }, [mobileOpen]);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUtilitiesOpen(false);
    router.push(`/inbox${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`);
  }

  function closeMobileNavigation() {
    setMobileOpen(false);
    requestAnimationFrame(() => mobileMenuButton.current?.focus());
  }

  if (pathname === "/focus") return children;
  const mobileIndex = items.filter(item => mobileItems.has(item.key)).findIndex(item => item.key === active);

  return (
    <div className={`app-frame${active === "today" ? " today-frame" : ""}`}>
      <div className="app-main" inert={mobileOpen}>
        <header className="navigation-dock">
          <button ref={mobileMenuButton} className="mobile-menu icon-button" type="button" aria-label="Open navigation" aria-controls="mobile-navigation" aria-expanded={mobileOpen} onClick={() => { setUtilitiesOpen(false); setMobileOpen(true); }}><Menu size={19} aria-hidden="true" /></button>
          <Brand />
          <nav className="dock-links" id="workspace-navigation" aria-label="Primary navigation">
            <span className="dock-indicator" aria-hidden="true" style={{
              "--dock-index": items.findIndex(item => item.key === active),
              "--mobile-index": Math.max(0, mobileIndex),
            } as React.CSSProperties} data-hidden-mobile={mobileIndex < 0} />
            {items.map(({ label, href, key, icon: Icon }) => <Link key={key} href={href} className={`nav-link ${active === key ? "active" : ""}`} aria-label={label} data-mobile={mobileItems.has(key) || undefined} aria-current={active === key ? "page" : undefined}><Icon size={18} strokeWidth={1.8} aria-hidden="true" /><span>{label}</span></Link>)}
          </nav>
          <div className="profile-trigger" ref={utilitiesRef} onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setUtilitiesOpen(false);
          }} onKeyDown={(event) => {
            if (event.key !== "Escape" || !utilitiesOpen) return;
            setUtilitiesOpen(false);
            utilitiesButton.current?.focus();
          }}>
            <button className="top-profile" ref={utilitiesButton} type="button" onClick={() => setUtilitiesOpen((open) => !open)} aria-expanded={utilitiesOpen} aria-controls="workspace-utilities" aria-label="Search, notifications, and profile">
              <span className="avatar" aria-hidden="true">{state.preferences.name.split(" ").map((part) => part[0]).slice(0, 2).join("")}</span>
              {hasPendingUpdate && <span className="notification-dot" />}
            </button>
            <div className="profile-menu" id="workspace-utilities" inert={!utilitiesOpen}>
              <form className="global-search" onSubmit={search} role="search">
                <Search size={16} aria-hidden="true" />
                <input ref={searchRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tasks or projects…" aria-label="Search tasks or projects" />
                <span className="search-shortcut" aria-hidden="true"><Command size={12} /> K</span>
              </form>
              <section className="utility-notifications" aria-labelledby="utility-notifications-title">
                <h2 id="utility-notifications-title"><Bell size={15} aria-hidden="true" /> Notifications</h2>
                <p>{state.tasks.filter((task) => task.status === "todo").length} tasks ready to work on</p>
                {planText && <p className="notice-update">{planText}</p>}
                <Link href="/timeline" onClick={() => setUtilitiesOpen(false)}>View timeline</Link>
              </section>
              {isGuest && <div className="guest-note">
                <span>You’re not signed in</span>
                <Link href="/settings?account=login" onClick={() => setUtilitiesOpen(false)}>Sign in</Link>
              </div>}
              <Link href="/settings" onClick={() => setUtilitiesOpen(false)}><UserRound size={15} /> Profile & preferences</Link>
              <button type="button" onClick={() => { resetDemo(); setUtilitiesOpen(false); }}><ListTodo size={15} /> Reset demo data</button>
              {!isGuest && <SignOutButton />}
            </div>
          </div>
        </header>
        {showPlanBanner && <div className="plan-banner"><span className="banner-marker" /><span>{planText}</span><Link href="/timeline">Review plan</Link><button className="icon-button" aria-label="Dismiss plan update" onClick={() => setDismissedRevisionId(revision.id)}><X size={14} /></button></div>}
        <main id="main-content" className="main-content">
          {storageWarning && <div className="storage-warning" role="status">Browser storage could not be read or saved. Changes are available for this session only.</div>}
          {children}
        </main>
        {active !== "today" && active !== "focus" && <Link className="mobile-focus-shortcut" href="/focus"><Focus size={16} /><span>Focus</span></Link>}
      </div>

      <div className="mobile-drawer-backdrop" inert={!mobileOpen} onClick={closeMobileNavigation}>
        <nav className="mobile-drawer" id="mobile-navigation" aria-label="Mobile navigation" onClick={(event) => event.stopPropagation()}>
          <div className="mobile-drawer-head"><Brand /><button ref={mobileCloseButton} className="icon-button" type="button" aria-label="Close navigation" onClick={closeMobileNavigation}><X size={18} /></button></div>
          {items.map(({ label, href, key, icon: Icon }) => <Link key={key} href={href} className={`nav-link ${active === key ? "active" : ""}`} aria-current={active === key ? "page" : undefined} onClick={() => setMobileOpen(false)}><Icon size={18} />{label}</Link>)}
          <button className="button button-primary drawer-focus" type="button" onClick={() => { router.push("/focus"); setMobileOpen(false); }}><Focus size={16} />Start focus</button>
        </nav>
      </div>
      <a className="help-link" href="mailto:hello@nextwise.app" aria-label="Contact support"><CircleHelp size={16} /></a>
    </div>
  );
}
