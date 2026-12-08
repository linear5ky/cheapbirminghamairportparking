import { useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  BookmarkCheck,
  Briefcase,
  BookOpen,
  CalendarPlus,
  ChevronDown,
  Globe,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Package,
  ScrollText,
  Settings,
  Tag,
  Truck,
  User,
  UserPlus,
  Users,
  UsersRound
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";

const iconClass = "h-[18px] w-[18px] shrink-0 opacity-90";

/** @typedef {{ type: 'link', to: string, label: string, permission: string | null, icon: import('react').ComponentType<{ className?: string }> }} NavLinkItem */
/** @typedef {{ type: 'group', id: string, label: string, icon: import('react').ComponentType<{ className?: string }>, children: { to: string, label: string, permission: string, icon: import('react').ComponentType<{ className?: string }> }[] }} NavGroupItem */

/** @type {(NavLinkItem | NavGroupItem)[]} */
const navStructure = [
  { type: "link", to: "/admin/dashboard", label: "Dashboard", permission: null, icon: LayoutDashboard },
  { type: "link", to: "/admin/users", label: "Users", permission: "users:manage", icon: Users },
  { type: "link", to: "/admin/operators", label: "Operators", permission: "operators:read", icon: UsersRound },
  { type: "link", to: "/admin/suppliers", label: "Suppliers", permission: "suppliers:read", icon: Truck },
  {
    type: "group",
    id: "promotions",
    label: "Promotions",
    icon: Megaphone,
    children: [
      { to: "/admin/agents", label: "Agents", permission: "agents:read", icon: UserPlus },
      { to: "/admin/promotions", label: "Promotions", permission: "promotions:read", icon: Tag }
    ]
  },
  { type: "link", to: "/admin/websites", label: "Domains", permission: "websites:read", icon: Globe },
  {
    type: "group",
    id: "bookings",
    label: "Bookings",
    icon: BookmarkCheck,
    children: [
      { to: "/admin/bookings", label: "All bookings", permission: null, icon: BookmarkCheck },
      {
        to: "/admin/bookings/supplier",
        label: "Supplier bookings",
        permission: "bookings:read",
        icon: Briefcase
      },
      { to: "/admin/bookings/new", label: "Add booking", permission: "bookings:write", icon: CalendarPlus }
    ]
  },
  { type: "link", to: "/admin/products", label: "Products", permission: null, icon: Package },
  { type: "link", to: "/admin/settings", label: "Settings", permission: "settings:write", icon: Settings },
  { type: "link", to: "/admin/audit", label: "Audit log", permission: "audit:read", icon: ScrollText },
  { type: "link", to: "/admin/documentation", label: "Documentation", permission: null, icon: BookOpen }
];

function hasPerm(user, permission) {
  if (permission == null) return true;
  return Boolean(user?.permissions?.includes(permission));
}

function filterNav(structure, user) {
  return structure
    .map((item) => {
      if (item.type === "link") {
        return hasPerm(user, item.permission) ? item : null;
      }
      const children = item.children.filter((c) => hasPerm(user, c.permission));
      return children.length ? { ...item, children } : null;
    })
    .filter(Boolean);
}

function userInitials(user) {
  const f = String(user?.firstName ?? "").trim();
  const l = String(user?.lastName ?? "").trim();
  if (f && l) return `${f[0]}${l[0]}`.toUpperCase();
  if (f.length >= 2) return f.slice(0, 2).toUpperCase();
  const email = String(user?.email ?? "").trim();
  if (email.length >= 2) return email.slice(0, 2).toUpperCase();
  return "?";
}

function userDisplayName(user) {
  const f = String(user?.firstName ?? "").trim();
  const l = String(user?.lastName ?? "").trim();
  const full = `${f} ${l}`.trim();
  return full || user?.email || "User";
}

function AdminUserMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const initials = userInitials(user);
  const name = userDisplayName(user);
  const roleLabel = user?.role ? String(user.role) : "";

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-2 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Account menu for ${name}`}
        onClick={() => setOpen((v) => !v)}
      >
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-brand-800 text-sm font-semibold text-white shadow-inner"
          aria-hidden
        >
          {initials}
        </span>
        <span className="hidden max-w-[140px] truncate text-left text-sm font-medium text-slate-800 sm:block">
          {name}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>

      {open ? (
        <div
          className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg ring-1 ring-slate-900/5"
          role="menu"
          aria-orientation="vertical"
        >
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="truncate font-semibold text-slate-900">{name}</p>
            {user?.email ? (
              <p className="mt-0.5 truncate text-xs text-slate-500">{user.email}</p>
            ) : null}
            {roleLabel ? (
              <span className="mt-2 inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium capitalize text-slate-700">
                {roleLabel}
              </span>
            ) : null}
          </div>
          <div className="py-1">
            <Link
              to="/admin/profile"
              role="menuitem"
              className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              onClick={() => setOpen(false)}
            >
              <User className="h-4 w-4 text-slate-400" aria-hidden />
              Profile
            </Link>
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-medium text-rose-700 transition hover:bg-rose-50"
              onClick={() => {
                setOpen(false);
                void logout();
              }}
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden />
              Log out
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export const AdminLayout = () => {
  const { user } = useAuth();
  const location = useLocation();

  // The public pages may have loaded the third-party Tawk.to chat script. Reload into the admin
  // area without it rather than run it alongside a staff session.
  useEffect(() => {
    if (window.Tawk_API) window.location.reload();
  }, []);

  const visibleNav = useMemo(() => filterNav(navStructure, user), [user]);

  const promotionsPathsActive =
    location.pathname.startsWith("/admin/agents") || location.pathname.startsWith("/admin/promotions");
  const bookingsPathsActive = location.pathname.startsWith("/admin/bookings");

  const [openGroups, setOpenGroups] = useState({
    promotions: promotionsPathsActive,
    bookings: bookingsPathsActive
  });

  useEffect(() => {
    if (promotionsPathsActive) setOpenGroups((o) => ({ ...o, promotions: true }));
  }, [promotionsPathsActive]);

  useEffect(() => {
    if (bookingsPathsActive) setOpenGroups((o) => ({ ...o, bookings: true }));
  }, [bookingsPathsActive]);

  /** Browser tab title while using the admin shell (restored on leave). */
  useEffect(() => {
    const prev = document.title;
    const next = String(import.meta.env.VITE_ADMIN_TITLE || "").trim() || "Booking Admin";
    document.title = next;
    return () => {
      document.title = prev;
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="flex w-full items-center justify-between px-3 py-3 sm:px-4 sm:py-3.5">
          <Link
            to="/admin/dashboard"
            aria-label="Dashboard"
            className="flex min-w-0 shrink-0 items-center text-slate-900 no-underline hover:opacity-90"
          >
            <img
              src={`${import.meta.env.BASE_URL}admin-logo.png`}
              alt=""
              width={180}
              height={45}
              className="block h-auto max-w-full shrink-0 object-cover object-left"
              decoding="async"
              aria-hidden
            />
          </Link>
          <AdminUserMenu />
        </div>
      </header>

      <div className="grid w-full gap-6 px-3 py-6 sm:px-4 lg:grid-cols-[248px_1fr]">
        <aside className="card flex flex-col p-3 lg:sticky lg:top-[6.5rem] lg:z-10 lg:min-h-[calc(100vh-6.5rem-1.5rem)] lg:max-h-[calc(100vh-6.5rem-1.5rem)] lg:overflow-hidden lg:self-start">
          <nav
            className="flex flex-col gap-1 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-0.5"
            aria-label="Primary"
          >
            {visibleNav.map((item) => {
              if (item.type === "link") {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === "/admin/dashboard"}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                        isActive ? "bg-brand-100 text-brand-900" : "text-slate-700 hover:bg-slate-100"
                      }`
                    }
                  >
                    <Icon className={iconClass} aria-hidden />
                    {item.label}
                  </NavLink>
                );
              }

              const GroupIcon = item.icon;
              const groupActive = item.children.some((c) => location.pathname === c.to);
              const sectionOpen = openGroups[item.id] ?? false;

              return (
                <div key={item.id} className="rounded-lg">
                  <button
                    type="button"
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition ${
                      groupActive ? "bg-slate-100 text-slate-900" : "text-slate-700 hover:bg-slate-100"
                    }`}
                    aria-expanded={sectionOpen}
                    aria-controls={`nav-group-${item.id}`}
                    id={`nav-group-trigger-${item.id}`}
                    onClick={() => setOpenGroups((o) => ({ ...o, [item.id]: !o[item.id] }))}
                  >
                    <GroupIcon className={iconClass} aria-hidden />
                    <span className="min-w-0 flex-1">{item.label}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${sectionOpen ? "rotate-180" : ""}`}
                      aria-hidden
                    />
                  </button>
                  {sectionOpen ? (
                    <div
                      id={`nav-group-${item.id}`}
                      role="group"
                      aria-labelledby={`nav-group-trigger-${item.id}`}
                      className="ml-3 mt-0.5 space-y-0.5 border-l-2 border-slate-200 py-1 pl-2"
                    >
                      {item.children.map((child) => {
                        const ChildIcon = child.icon;
                        return (
                          <NavLink
                            key={child.to}
                            to={child.to}
                            end={child.to === "/admin/bookings"}
                            className={({ isActive }) =>
                              `flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition ${
                                isActive
                                  ? "bg-brand-100 font-medium text-brand-900"
                                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                              }`
                            }
                          >
                            <ChildIcon className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
                            {child.label}
                          </NavLink>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </nav>
        </aside>

        <main className="min-w-0 space-y-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
