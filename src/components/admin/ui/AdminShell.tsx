import { useContext, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { Menu, X } from "lucide-react";
import {
  ACTIVITY,
  CONTENT_NAV,
  NEWS_DRAFTS,
  OVERVIEW,
  PUBLISHING,
  type AdminNavItem,
} from "../../../lib/admin/routes.ts";
import { EXPIRY_NOTICE_MINUTES, formatMinutesLeft, useSessionMinutesLeft } from "../../../lib/admin/session.ts";
import { UnsavedGuardContext } from "../../../lib/admin/useUnsavedGuard.ts";
import ErrorBoundary from "../../ErrorBoundary.tsx";
import Button from "./Button.tsx";
import { FOCUS_RING } from "./fieldContext.ts";
import InlineAlert from "./InlineAlert.tsx";

function NavItem({ to, label }: AdminNavItem) {
  return (
    <li>
      <NavLink
        to={to}
        end={to === OVERVIEW.to}
        className={({ isActive }) =>
          `flex min-h-11 items-center rounded-md px-3 text-small font-medium transition-colors duration-150 lg:min-h-9 ${FOCUS_RING} ${
            isActive ? "bg-accent-subtle text-accent-hover" : "text-text-secondary hover:text-text-primary"
          }`
        }
      >
        {label}
      </NavLink>
    </li>
  );
}

interface AdminShellProps {
  token: string;
  onLogout: () => void;
  children: ReactNode;
}

/** The signed-in admin frame: sidebar from 1024px up, top bar with a menu below that. */
export default function AdminShell({ token, onLogout, children }: AdminShellProps) {
  const minutesLeft = useSessionMinutesLeft(token);
  const { pathname } = useLocation();
  const { leave } = useContext(UnsavedGuardContext);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLElement>(null);
  const previousPath = useRef(pathname);

  // Leaves focus alone on the first load, so the first Tab reaches the skip link.
  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    setMenuOpen(false);
    (main.current?.querySelector("h1") ?? main.current)?.focus();
  }, [pathname]);

  // Not a plain hash jump: that would add a history entry and break Back.
  const skipToContent = (event: MouseEvent) => {
    event.preventDefault();
    main.current?.focus();
  };

  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !menuOpen) return;
    setMenuOpen(false);
    menuButton.current?.focus();
  };

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <a
        href="#admin-main"
        onClick={skipToContent}
        className={`sr-only rounded-md bg-accent-strong px-4 py-2 text-small font-medium text-text-primary focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-10 focus:px-4 focus:py-2 ${FOCUS_RING}`}
      >
        跳到主要內容
      </a>

      <header
        onKeyDown={closeOnEscape}
        className="border-b border-border lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r"
      >
        <div className="flex items-center justify-between px-6 py-2 lg:px-7 lg:pb-2 lg:pt-8">
          <p className="text-small font-medium text-text-primary">Mrama 後台</p>
          <button
            ref={menuButton}
            type="button"
            aria-expanded={menuOpen}
            aria-controls="admin-menu"
            onClick={() => setMenuOpen((open) => !open)}
            className={`inline-flex h-11 items-center gap-2 rounded-md px-3 text-small font-medium text-text-secondary hover:text-text-primary lg:hidden ${FOCUS_RING}`}
          >
            {menuOpen ? <X size={16} aria-hidden="true" /> : <Menu size={16} aria-hidden="true" />}
            選單
          </button>
        </div>

        <div id="admin-menu" className={`${menuOpen ? "flex" : "hidden"} flex-col gap-4 px-4 pb-4 lg:flex lg:flex-1`}>
          <nav aria-label="後台導覽">
            <ul className="space-y-1">
              <NavItem {...OVERVIEW} />
              <NavItem {...NEWS_DRAFTS} />
              <li>
                <p id="admin-nav-content" className="px-3 pb-1 pt-4 text-small text-text-secondary">
                  內容
                </p>
                <ul aria-labelledby="admin-nav-content" className="space-y-1 pb-4">
                  {CONTENT_NAV.map((item) => (
                    <NavItem key={item.to} {...item} />
                  ))}
                </ul>
              </li>
              <NavItem {...PUBLISHING} />
              <NavItem {...ACTIVITY} />
            </ul>
          </nav>
          <div className="border-t border-border pt-4 lg:mt-auto">
            {minutesLeft !== null && (
              <p className="px-3 pb-3 text-small text-text-secondary">{formatMinutesLeft(minutesLeft)}</p>
            )}
            <Button variant="secondary" onClick={() => leave(onLogout)} className="w-full">
              登出
            </Button>
          </div>
        </div>
      </header>

      <main ref={main} id="admin-main" tabIndex={-1} className="min-w-0 px-6 py-8 outline-none lg:px-12 lg:py-12">
        <div className="max-w-[960px]">
          {/* Sticky, so it is seen from the middle of a long form. No countdown: it would be read out every minute. */}
          {minutesLeft !== null && minutesLeft <= EXPIRY_NOTICE_MINUTES && (
            <div className="sticky top-4 z-10 mb-8">
              <InlineAlert
                tone="warning"
                title={
                  minutesLeft > 0
                    ? `工作階段將於 ${EXPIRY_NOTICE_MINUTES} 分鐘內到期，請先儲存`
                    : "工作階段已到期，下次儲存或載入時會請你重新登入"
                }
              />
            </div>
          )}
          {/* Keyed so an error, or one page's state, never carries over to the next page. */}
          <ErrorBoundary
            key={pathname}
            fallback={<InlineAlert title="這個畫面發生錯誤">請重新整理，或從導覽前往其他畫面。</InlineAlert>}
          >
            {children}
          </ErrorBoundary>
        </div>
      </main>
    </div>
  );
}
