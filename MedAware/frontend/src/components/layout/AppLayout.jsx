import React, { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  CalendarCheck2,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  Settings,
  Stethoscope,
  User,
  X,
} from "lucide-react";
import { BrandLogo } from "../../assets/HealthcareIllustrations";
import { useAuth } from "../../hooks/useAuth";
import { useMedication } from "../../hooks/useMedication";
import { cn } from "../../utils/cn";
import { getTodayDisplayDate } from "../../utils/dateUtils";

const NAV_ITEMS = [
  { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
  { label: "My Medicines", path: "/medicines", icon: Pill },
  { label: "Medication Schedule", path: "/schedule", icon: CalendarClock },
  { label: "Medication History", path: "/medication-history", icon: History },
  { label: "AI Health Assistant", path: "/assistant", icon: Bot },
  { label: "Symptom History", path: "/symptoms", icon: Activity },
  { label: "Reports & Analytics", path: "/reports", icon: BarChart3 },
  { label: "Consult Doctor", path: "/doctors", icon: Stethoscope },
  { label: "Consultations", path: "/consultations", icon: CalendarCheck2 },
  { label: "Settings", path: "/settings", icon: Settings },
];

const ROUTE_TITLES = {
  "/dashboard": "Overview",
  "/medicines": "My Medicines",
  "/medicines/scan": "Scan Medical Bill",
  "/schedule": "Medication Schedule",
  "/medication-history": "Medication History",
  "/assistant": "AI Health Assistant",
  "/symptoms": "Symptom History",
  "/reports": "Reports & Analytics",
  "/reports/preview": "Doctor Report Preview",
  "/doctors": "Consult Doctor",
  "/consultations": "Consultations",
  "/settings": "Settings",
};

function getRouteTitle(pathname) {
  if (ROUTE_TITLES[pathname]) return ROUTE_TITLES[pathname];
  if (pathname.startsWith("/medicines/")) return "Medicine Details";
  if (pathname.startsWith("/doctors/")) return "Doctor Profile";
  return "MedAware";
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const {
    notifications,
    metrics,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
  } = useMedication();
  const navigate = useNavigate();
  const location = useLocation();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const notifRef = useRef(null);
  const profileRef = useRef(null);

  const pageTitle = getRouteTitle(location.pathname);
  const todayFormatted = getTodayDisplayDate();

  useEffect(() => {
    function handleOutsideClick(e) {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const handleLogout = async () => {
    await logout();
    toast.success("You have been logged out.");
    navigate("/login", { replace: true });
  };

  const renderNavLinks = (collapsed = false, onNavigate = undefined) => (
    <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto scrollbar-thin" aria-label="Application navigation">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.path}
            to={item.path}
            onClick={onNavigate}
            title={collapsed ? item.label : undefined}
            className={({ isActive }) =>
              cn(
                "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488]",
                isActive
                  ? "bg-teal-50 text-[#0D9488] font-semibold"
                  : "text-[#64748B] hover:bg-slate-100/80 hover:text-[#0F172A]",
                collapsed && "justify-center px-2"
              )
            }
          >
            <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
            {!collapsed && <span className="truncate">{item.label}</span>}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex flex-col border-r border-slate-200/80 bg-white transition-all duration-200 sticky top-0 h-screen shrink-0",
          sidebarCollapsed ? "w-20" : "w-64"
        )}
      >
        <div
          className={cn(
            "h-16 flex items-center border-b border-slate-100 px-4",
            sidebarCollapsed ? "justify-center" : "justify-between"
          )}
        >
          <NavLink to="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
            <BrandLogo className="h-9 w-9 shrink-0" />
            {!sidebarCollapsed && (
              <span className="text-lg font-extrabold text-[#0F172A] tracking-tight">
                MedAware
              </span>
            )}
          </NavLink>

          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label="Collapse sidebar"
              className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        {sidebarCollapsed && (
          <div className="flex justify-center pt-3">
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              aria-label="Expand sidebar"
              className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {renderNavLinks(sidebarCollapsed)}

        <div className="border-t border-slate-100 p-3">
          <button
            type="button"
            onClick={handleLogout}
            title={sidebarCollapsed ? "Logout" : undefined}
            className={cn(
              "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-[#64748B] hover:bg-red-50 hover:text-[#EF4444] transition-colors",
              sidebarCollapsed && "justify-center px-2"
            )}
          >
            <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
            {!sidebarCollapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileDrawerOpen(false)}
              className="fixed inset-0 bg-slate-900/45 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "tween", duration: 0.22 }}
              className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white h-full shadow-elevated"
            >
              <div className="h-16 flex items-center justify-between border-b border-slate-100 px-4">
                <div className="flex items-center gap-2.5">
                  <BrandLogo className="h-8 w-8" />
                  <span className="text-lg font-extrabold text-[#0F172A]">
                    MedAware
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Close navigation drawer"
                  className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {renderNavLinks(false, () => setMobileDrawerOpen(false))}

              <div className="border-t border-slate-100 p-3">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-[#64748B] hover:bg-red-50 hover:text-[#EF4444]"
                >
                  <LogOut className="h-5 w-5" />
                  <span>Logout</span>
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 h-16 border-b border-slate-200/80 bg-white/95 backdrop-blur-md px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-xl p-2 text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-[#0F172A] truncate">
                {pageTitle}
              </h1>
              <p className="hidden sm:block text-xs text-[#64748B]">
                {todayFormatted}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Notifications */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((prev) => !prev);
                  setProfileOpen(false);
                }}
                aria-label={`View notifications (${metrics.unreadNotificationsCount} unread)`}
                className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-[#64748B] hover:text-[#0F172A] hover:bg-slate-50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488]"
              >
                <Bell className="h-5 w-5" />
                {metrics.unreadNotificationsCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-bold text-white ring-2 ring-white">
                    {metrics.unreadNotificationsCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 max-w-[92vw] rounded-2xl border border-slate-200 bg-white p-4 shadow-elevated z-40">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div>
                      <span className="text-sm font-bold text-[#0F172A]">
                        Notification Centre
                      </span>
                      <span className="ml-2 text-xs text-[#64748B]">
                        ({metrics.unreadNotificationsCount} unread)
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      {metrics.unreadNotificationsCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllNotificationsRead}
                          className="text-xs font-semibold text-[#0D9488] hover:text-[#0F766E]"
                        >
                          Mark all read
                        </button>
                      )}
                      {notifications.length > 0 && (
                        <button
                          type="button"
                          onClick={clearNotifications}
                          className="text-xs font-semibold text-[#64748B] hover:text-[#EF4444]"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 space-y-2.5 max-h-80 overflow-y-auto scrollbar-thin">
                    {notifications.length === 0 ? (
                      <div className="py-6 text-center text-xs text-[#64748B]">
                        No notifications right now (simulated alerts).
                      </div>
                    ) : (
                      notifications.map((item) => (
                        <div
                          key={item.id}
                          className={cn(
                            "rounded-xl p-3 border text-left transition-colors",
                            item.unread
                              ? "border-teal-100 bg-teal-50/40"
                              : "border-slate-100 bg-slate-50/40"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-[#0F172A]">
                              {item.title}
                            </p>
                            <span className="text-[11px] text-[#64748B] shrink-0">
                              {item.time}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#64748B]">
                            {item.description}
                          </p>
                          {item.unread && (
                            <div className="mt-2 flex justify-end">
                              <button
                                type="button"
                                onClick={() => markNotificationRead(item.id)}
                                className="text-[11px] font-semibold text-[#0D9488] hover:underline"
                              >
                                Mark as Read
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Dropdown */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((prev) => !prev);
                  setNotifOpen(false);
                }}
                aria-expanded={profileOpen}
                aria-label="User account menu"
                className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white px-2.5 py-1.5 hover:bg-slate-50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488]"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0D9488] text-xs font-bold text-white">
                  {user?.avatarInitials || "AM"}
                </div>
                <div className="hidden md:block text-left">
                  <p className="text-xs font-semibold text-[#0F172A] leading-tight">
                    {user?.fullName || "Alex Morgan"}
                  </p>
                  <p className="text-[11px] text-[#64748B] leading-tight">
                    {user?.planLabel || "Personal Care"}
                  </p>
                </div>
                <ChevronDown className="h-4 w-4 text-[#64748B]" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-slate-200 bg-white p-2 shadow-elevated z-40">
                  <div className="px-3 py-2 border-b border-slate-100">
                    <p className="text-xs font-semibold text-[#0F172A] truncate">
                      {user?.fullName || "Alex Morgan"}
                    </p>
                    <p className="text-[11px] text-[#64748B] truncate">
                      {user?.email || "alex.morgan@medaware.demo"}
                    </p>
                  </div>
                  <div className="py-1">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate("/settings");
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#0F172A] hover:bg-slate-50"
                    >
                      <User className="h-4 w-4 text-[#64748B]" />
                      Profile & Settings
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#EF4444] hover:bg-red-50"
                    >
                      <LogOut className="h-4 w-4" />
                      Logout
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
