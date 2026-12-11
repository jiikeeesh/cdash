'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, useRef } from 'react';
import { useAuth } from '../lib/auth-context';
import { useTheme, PRESET_COLORS } from '../lib/theme-context';
import { useNotifications } from '../lib/notification-context';

export type Role = 'admin' | 'moderator' | 'user';

interface NavItem {
  href: string;
  label: string;
  roles: Role[];
  icon: React.ReactNode;
}

const navItems: NavItem[] = [
  {
    href: '/dashboard',
    label: 'Dashboard',
    roles: ['admin', 'moderator', 'user'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/>
        <rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>
      </svg>
    ),
  },
  {
    href: '/dashboard/tasks',
    label: 'Tasks',
    roles: ['admin', 'moderator', 'user'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
      </svg>
    ),
  },
  {
    href: '/dashboard/calendar',
    label: 'Calendar',
    roles: ['admin', 'moderator', 'user'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
        <line x1="16" y1="2" x2="16" y2="6"/>
        <line x1="8" y1="2" x2="8" y2="6"/>
        <line x1="3" y1="10" x2="21" y2="10"/>
      </svg>
    ),
  },
  {
    href: '/dashboard/messages',
    label: 'Messages',
    roles: ['admin', 'moderator', 'user'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
      </svg>
    ),
  },
  {
    href: '/dashboard/users',
    label: 'Users',
    roles: ['admin', 'moderator'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
        <circle cx="9" cy="7" r="4"/>
        <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>
      </svg>
    ),
  },
];

import { UserPresenceStatus } from '../lib/presence';

export interface StatusItem {
  id: UserPresenceStatus;
  label: string;
  badge: string;
  desc: string;
  dotClass: string;
  emoji: string;
}

export const STATUS_OPTIONS: StatusItem[] = [
  { id: 'active', label: 'Live / Active', badge: 'Active', desc: 'Online and working', dotClass: 'status-dot-active', emoji: '🟢' },
  { id: 'away', label: 'Away', badge: 'Away', desc: 'Stepped away temporarily', dotClass: 'status-dot-away', emoji: '🟡' },
  { id: 'busy', label: 'Busy', badge: 'Busy', desc: 'In focused work / meeting', dotClass: 'status-dot-busy', emoji: '🔴' },
  { id: 'dnd', label: 'Do Not Disturb', badge: 'DND', desc: 'Mute alerts & notifications', dotClass: 'status-dot-dnd', emoji: '⛔' },
  { id: 'ooo', label: 'Out of Office', badge: 'Out of Office', desc: 'Vacation, sick leave, travel', dotClass: 'status-dot-ooo', emoji: '🟣' },
];

function roleBadgeClass(role: Role) {
  return `sidebar-role-badge role-badge-${role}`;
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { currentUser, logout, loading, updateStatus } = useAuth();
  const { mode, toggleMode, themeColor, setThemeColor, setIsThemeModalOpen, applyUserTheme } = useTheme();
  const { unreadCount, setIsDrawerOpen } = useNotifications();
  const router = useRouter();
  const pathname = usePathname();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarMinimized, setIsSidebarMinimized] = useState(false);
  const [currentTime, setCurrentTime] = useState<Date | null>(null);
  const [isProfileSheetOpen, setIsProfileSheetOpen] = useState(false);
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  const [onlineCount, setOnlineCount] = useState(0);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // User presence status (live/active, away, busy, dnd, out of office)
  const [userStatus, setUserStatusState] = useState<UserPresenceStatus>('active');
  const userStatusRef = useRef<UserPresenceStatus>('active');
  const [isStatusMenuOpen, setIsStatusMenuOpen] = useState(false);
  const statusMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    userStatusRef.current = userStatus;
  }, [userStatus]);

  // Restore saved status on client mount and sync with currentUser.status
  useEffect(() => {
    if (currentUser?.status && STATUS_OPTIONS.some((s) => s.id === currentUser.status)) {
      setUserStatusState(currentUser.status as UserPresenceStatus);
    } else if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('cdash_user_status') as UserPresenceStatus | null;
      if (saved && STATUS_OPTIONS.some((s) => s.id === saved)) {
        setUserStatusState(saved);
      }
    }
  }, [currentUser?.status]);

  // Close status dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (statusMenuRef.current && !statusMenuRef.current.contains(e.target as Node)) {
        setIsStatusMenuOpen(false);
      }
    }
    if (isStatusMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isStatusMenuOpen]);

  // Handle status update
  const handleStatusChange = async (newStatus: UserPresenceStatus) => {
    userStatusRef.current = newStatus;
    setUserStatusState(newStatus);
    setIsStatusMenuOpen(false);
    if (typeof window !== 'undefined') {
      localStorage.setItem('cdash_user_status', newStatus);
    }
    if (currentUser) {
      updateStatus(newStatus);
      try {
        await fetch('/api/presence', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: currentUser.id, status: newStatus, manual: true }),
        });
      } catch (e) {}
    }
  };

  const currentStatusConfig = STATUS_OPTIONS.find((s) => s.id === userStatus) || STATUS_OPTIONS[0];

  // Apply user's database-persisted theme preferences on mount/login across any device
  useEffect(() => {
    if (currentUser?.themeMode || currentUser?.themeColor) {
      applyUserTheme(currentUser.themeMode, currentUser.themeColor);
    }
  }, [currentUser?.id]);

  useEffect(() => {
    setCurrentTime(new Date());
    const timer = setInterval(() => setCurrentTime(new Date()), 30000); // update every 30s instead of every 1s
    return () => clearInterval(timer);
  }, []);

  // Close sidebar & profile sheet on route change
  useEffect(() => {
    setIsSidebarOpen(false);
    setIsProfileSheetOpen(false);
    setIsStatusMenuOpen(false);
  }, [pathname]);

  // Presence heartbeat & online count polling
  useEffect(() => {
    if (!currentUser) return;

    const pingAndFetchPresence = async () => {
      try {
        const currentSt = userStatusRef.current;
        const pingRes = await fetch('/api/presence', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUser.id,
            status: currentSt,
            tzOffsetMinutes: new Date().getTimezoneOffset(),
          }),
        });
        if (pingRes.ok) {
          const pingData = await pingRes.json();
          if (pingData.status && pingData.status !== userStatusRef.current) {
            userStatusRef.current = pingData.status;
            setUserStatusState(pingData.status);
            if (typeof window !== 'undefined') {
              localStorage.setItem('cdash_user_status', pingData.status);
            }
          }
        }

        const res = await fetch(`/api/presence?userId=${currentUser.id}&role=${currentUser.role}&status=${userStatusRef.current}`);
        if (res.ok) {
          const data = await res.json();
          const count = data.totalOnline || 0;
          setOnlineCount((prev) => (prev === count ? prev : count));
        }
      } catch (e) {}
    };

    pingAndFetchPresence();
    const interval = setInterval(pingAndFetchPresence, 20000); // 20s heartbeat
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        pingAndFetchPresence();
      }
    };
    const handlePageHide = () => {
      try {
        const payload = JSON.stringify({ userId: currentUser.id, action: 'logout' });
        if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
          navigator.sendBeacon('/api/presence', new Blob([payload], { type: 'application/json' }));
        }
      } catch {}
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', pingAndFetchPresence);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', pingAndFetchPresence);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [currentUser?.id, currentUser?.role]);

  // Poll for pending requests count (admin/moderator)
  useEffect(() => {
    if (!currentUser || currentUser.role === 'user') return;
    const fetchRequests = async () => {
      try {
        const url = currentUser.role === 'moderator'
          ? `/api/requests?requestedById=${currentUser.id}`
          : '/api/requests';
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          const pending = data.filter((r: any) => r.status === 'pending').length;
          setPendingRequestsCount((prev) => (prev === pending ? prev : pending));
        }
      } catch (err) {}
    };

    fetchRequests();
    const interval = setInterval(fetchRequests, 20000); // 20s interval
    return () => clearInterval(interval);
  }, [currentUser]);

  useEffect(() => {
    if (!mounted || loading) return; // Do not redirect while session is hydrating
    if (!currentUser) {
      router.replace('/login');
    } else if (currentUser.isFirstLogin) {
      router.replace('/change-password');
    }
  }, [currentUser, loading, mounted, router]);

  if (!mounted || loading || !currentUser) {
    return (
      <div className="page-redirect">
        <div className="spinner spinner-dark" />
      </div>
    );
  }

  const initials = currentUser.fullName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const visibleNav = navItems.filter((item) => item.roles.includes(currentUser.role as Role));

  async function handleLogout() {
    try {
      await fetch('/api/presence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: currentUser!.id, action: 'logout' }),
      });
    } catch (e) {}
    logout();
    router.push('/login');
  }

  const pageTitle = navItems.find((n) => n.href === pathname)?.label ?? 'Dashboard';

  return (
    <div className="app-shell">
      {/* Mobile Sidebar Overlay */}
      {isSidebarOpen && (
        <div 
          className="sidebar-overlay" 
          onClick={() => setIsSidebarOpen(false)}
        />
      )}
      
      {/* Sidebar (Desktop) */}
      <aside className={`sidebar ${isSidebarOpen ? 'open' : ''}${isSidebarMinimized ? ' sidebar-minimized' : ''}`}>
        {/* Logo */}
        <div className="sidebar-header">
          <div className="sidebar-logo">
            <div className="sidebar-logo-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
                <rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>
              </svg>
            </div>
            <div className="sidebar-logo-text-wrap">
              <div className="sidebar-logo-text">CompanyDash</div>
              <div className="sidebar-logo-sub">Work Management</div>
            </div>
          </div>
          {/* Minimize / Maximize toggle – desktop & tablet only */}
          <button
            type="button"
            className="sidebar-toggle-btn"
            onClick={() => setIsSidebarMinimized((prev) => !prev)}
            aria-label={isSidebarMinimized ? 'Expand sidebar' : 'Collapse sidebar'}
            title={isSidebarMinimized ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              style={{ transform: isSidebarMinimized ? 'rotate(180deg)' : 'none', transition: 'transform 0.3s ease' }}
            >
              <path d="M15 18l-6-6 6-6"/>
            </svg>
          </button>
        </div>

        {/* User info */}
        <div className="sidebar-user">
          <div style={{ position: 'relative', display: 'inline-flex' }}>
            <div className="sidebar-avatar">{initials}</div>
            <span className={`status-avatar-badge ${currentStatusConfig.dotClass}`} />
          </div>
          <div className="sidebar-user-info sidebar-collapsible-text">
            <div className="sidebar-user-name">{currentUser.fullName}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
              <span className={roleBadgeClass(currentUser.role as Role)}>{currentUser.role}</span>
              <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.7)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <span className={`status-indicator-dot ${currentStatusConfig.dotClass}`} style={{ width: 6, height: 6 }} />
                {currentStatusConfig.badge}
              </span>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="sidebar-nav">
          <div className="sidebar-nav-label sidebar-collapsible-text">Navigation</div>
          {visibleNav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`sidebar-nav-item${pathname === item.href ? ' active' : ''}`}
              title={item.label}
            >
              <span className="nav-icon">{item.icon}</span>
              <span className="sidebar-collapsible-text">{item.label}</span>
              {item.href === '/dashboard/users' && pendingRequestsCount > 0 && (
                <span
                  className="sidebar-collapsible-text"
                  style={{
                    marginLeft: 'auto',
                    background: 'var(--warning, #f59e0b)',
                    color: '#fff',
                    borderRadius: 999,
                    padding: '1px 7px',
                    fontSize: 11,
                    fontWeight: 700,
                    lineHeight: '16px',
                  }}
                >
                  {pendingRequestsCount}
                </span>
              )}
            </Link>
          ))}

          {/* Elevated Sign Out Button directly under Navigation */}
          <div className="sidebar-signout-wrap">
            <button 
              type="button" 
              className="logout-btn" 
              onClick={handleLogout} 
              id="sidebar-logout"
              title="Sign out"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>
              </svg>
              <span className="sidebar-collapsible-text">Sign out</span>
            </button>
          </div>
        </nav>
      </aside>

      {/* Main Content */}
      <div className={`main-content${isSidebarMinimized ? ' main-content-expanded' : ''}`}>
        {/* Topbar */}
        <header className="topbar">
          {/* Desktop Topbar Content */}
          <div className="topbar-desktop-content" style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="topbar-left">
              <button 
                className="mobile-menu-btn" 
                onClick={() => setIsSidebarOpen(true)}
                aria-label="Open menu"
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="3" y1="12" x2="21" y2="12"></line>
                  <line x1="3" y1="6" x2="21" y2="6"></line>
                  <line x1="3" y1="18" x2="21" y2="18"></line>
                </svg>
              </button>
              <div>
                <div className="topbar-title">{pageTitle}</div>
                <div className="topbar-subtitle">
                  {currentTime ? currentTime.toLocaleString('en-US', { 
                    weekday: 'long', 
                    year: 'numeric', 
                    month: 'long', 
                    day: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true
                  }) : ''}
                </div>
              </div>
            </div>
            <div className="topbar-actions">
              {/* Online Users Presence Indicator (Admin: all, Moderator: assigned) */}
              {currentUser.role !== 'user' && (
                <Link
                  href="/dashboard"
                  className="topbar-btn-ghost"
                  title={currentUser.role === 'admin' ? `${onlineCount} team members online across the company` : `${onlineCount} of your assigned users are currently online`}
                  style={{
                    position: 'relative',
                    padding: '6px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 7,
                    borderRadius: 20,
                    fontSize: 12,
                    fontWeight: 600,
                    color: 'var(--success-dark)',
                    background: 'var(--success-light)',
                    borderColor: 'rgba(16, 185, 129, 0.35)',
                    textDecoration: 'none',
                    cursor: 'pointer',
                  }}
                >
                  <span className="presence-pulse-dot-inline" />
                  <span>{onlineCount} Online</span>
                </Link>
              )}

              {/* Notification Center Bell Trigger */}
              <button
                type="button"
                className="topbar-btn-ghost"
                onClick={() => setIsDrawerOpen(true)}
                title="Notifications"
                aria-label="Notifications"
                style={{
                  padding: '7px 11px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  borderRadius: 'var(--radius-md)',
                  cursor: 'pointer',
                  position: 'relative',
                }}
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
                  <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
                </svg>
                {unreadCount > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: 4,
                      right: 4,
                      minWidth: 16,
                      height: 16,
                      borderRadius: 10,
                      background: 'var(--error)',
                      color: 'white',
                      fontSize: 10,
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '0 4px',
                      boxShadow: '0 0 6px rgba(239, 68, 68, 0.6)',
                    }}
                  >
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {/* Quick Dark/Light Mode Toggle */}
              <button 
                type="button" 
                className="topbar-btn-ghost"
                onClick={toggleMode}
                title={mode === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
                aria-label={mode === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
                style={{ padding: '7px 11px', display: 'flex', alignItems: 'center', gap: 6, borderRadius: 'var(--radius-md)', cursor: 'pointer' }}
              >
                {mode === 'light' ? (
                  <>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
                    <span style={{ fontSize: 13, fontWeight: 500 }}>Dark</span>
                  </>
                ) : (
                  <>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
                    <span style={{ fontSize: 13, fontWeight: 500 }}>Light</span>
                  </>
                )}
              </button>

              {/* Theme Color Customizer Button */}
              <button 
                type="button" 
                className="topbar-btn-ghost"
                onClick={() => setIsThemeModalOpen(true)}
                title="Change Workspace Theme & Colors"
                aria-label="Change Workspace Theme & Colors"
                style={{ padding: '7px 11px', display: 'flex', alignItems: 'center', gap: 7, borderRadius: 'var(--radius-md)', cursor: 'pointer' }}
              >
                <div style={{ width: 14, height: 14, borderRadius: '50%', background: 'var(--brand-600)', border: '1.5px solid white', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }} />
                <span style={{ fontSize: 13, fontWeight: 500 }}>Color</span>
              </button>

              <div style={{ width: 1, height: 22, background: 'var(--neutral-200)', margin: '0 4px' }} />

              {/* User Profile & Interactive Status Menu (Replaces redundant Sign out in topbar) */}
              <div ref={statusMenuRef} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ fontSize: 13, color: 'var(--neutral-500)', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span>Hi,</span> <strong style={{ color: 'var(--neutral-800)' }}>{currentUser.fullName.split(' ')[0]}</strong>
                </div>

                {/* Avatar with Status Badge */}
                <div 
                  onClick={() => setIsStatusMenuOpen((prev) => !prev)}
                  style={{ position: 'relative', cursor: 'pointer', display: 'inline-flex' }}
                  title="Click to view profile & change status"
                >
                  <div className="sidebar-avatar" style={{ width: 34, height: 34, fontSize: 12 }}>
                    {initials}
                  </div>
                  <span className={`status-avatar-badge ${currentStatusConfig.dotClass}`} />
                </div>

                {/* Status Trigger Pill */}
                <button
                  type="button"
                  onClick={() => setIsStatusMenuOpen((prev) => !prev)}
                  className="topbar-status-pill"
                  title="Change your status"
                  aria-expanded={isStatusMenuOpen}
                >
                  <span className={`status-indicator-dot ${currentStatusConfig.dotClass}`} />
                  <span>{currentStatusConfig.badge}</span>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ transform: isStatusMenuOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s ease' }}>
                    <path d="M6 9l6 6 6-6"/>
                  </svg>
                </button>

                {/* Status & Profile Dropdown Menu */}
                {isStatusMenuOpen && (
                  <div className="profile-popover-menu" role="dialog" aria-label="User Status and Profile Menu">
                    {/* User Mini Card */}
                    <div style={{ padding: '8px 10px 10px', borderBottom: '1px solid var(--neutral-100)', marginBottom: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ position: 'relative' }}>
                          <div className="sidebar-avatar" style={{ width: 34, height: 34, fontSize: 12 }}>
                            {initials}
                          </div>
                          <span className={`status-avatar-badge ${currentStatusConfig.dotClass}`} />
                        </div>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--neutral-900)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {currentUser.fullName}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                            <span className={roleBadgeClass(currentUser.role as Role)} style={{ fontSize: 9, padding: '1px 6px' }}>
                              {currentUser.role}
                            </span>
                            <span style={{ fontSize: 11, color: 'var(--neutral-400)' }}>@{currentUser.username}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Status Options Title */}
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--neutral-400)', textTransform: 'uppercase', letterSpacing: '0.6px', padding: '4px 10px 6px' }}>
                      Set Your Status
                    </div>

                    {/* Status Options List */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      {STATUS_OPTIONS.map((opt) => {
                        const isSelected = userStatus === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleStatusChange(opt.id)}
                            className={`status-option-item ${isSelected ? 'active' : ''}`}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                              <span className={`status-indicator-dot ${opt.dotClass}`} style={{ width: 10, height: 10 }} />
                              <div>
                                <div style={{ fontSize: 12, fontWeight: isSelected ? 700 : 500 }}>
                                  {opt.label}
                                </div>
                                <div style={{ fontSize: 11, color: 'var(--neutral-400)', marginTop: 1 }}>
                                  {opt.desc}
                                </div>
                              </div>
                            </div>
                            {isSelected && (
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" color="var(--brand-600)">
                                <polyline points="20 6 9 17 4 12"/>
                              </svg>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Divider */}
                    <div style={{ height: 1, background: 'var(--neutral-100)', margin: '6px 0' }} />

                    {/* Quick Settings Item */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsStatusMenuOpen(false);
                        setIsThemeModalOpen(true);
                      }}
                      className="status-option-item"
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M12 2a7 7 0 0 0-7 7c0 2.38 1.19 4.47 3 5.74V17a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2v-2.26c1.81-1.27 3-3.36 3-5.74a7 7 0 0 0-7-7z"/></svg>
                        <span>Workspace Theme & Colors</span>
                      </div>
                    </button>

                    {/* Sign out inside menu */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsStatusMenuOpen(false);
                        handleLogout();
                      }}
                      className="status-option-item"
                      style={{ color: 'var(--error)' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600 }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>
                        </svg>
                        <span>Sign out</span>
                      </div>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Instagram-Style Mobile Topbar */}
          <div className="insta-mobile-topbar">
            <Link href="/dashboard" className="insta-header-brand">
              <div className="insta-header-logo-icon">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>
                </svg>
              </div>
              <span>CompanyDash</span>
            </Link>

            <div className="insta-header-actions">
              {/* User Status Trigger on Mobile Header */}
              <button
                type="button"
                className="topbar-status-pill"
                onClick={() => setIsStatusMenuOpen(prev => !prev)}
                title="Change your presence status"
                style={{ padding: '4px 8px', fontSize: 11.5, gap: 5, borderRadius: 20 }}
              >
                <span className={`status-indicator-dot ${currentStatusConfig.dotClass}`} style={{ width: 7, height: 7 }} />
                <span>{currentStatusConfig.badge}</span>
              </button>

              {/* Notification Bell */}
              <button
                type="button"
                className="insta-header-action-btn"
                onClick={() => setIsDrawerOpen(true)}
                title="Notifications"
                aria-label="Notifications"
                style={{ position: 'relative' }}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
                  <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
                </svg>
                {unreadCount > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: -1,
                      right: -1,
                      minWidth: 15,
                      height: 15,
                      borderRadius: 10,
                      background: 'var(--error)',
                      color: 'white',
                      fontSize: 9,
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '0 3px',
                      boxShadow: '0 0 5px rgba(239, 68, 68, 0.6)',
                    }}
                  >
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {/* Quick Light/Dark Switch */}
              <button 
                type="button"
                className="insta-header-action-btn"
                onClick={toggleMode}
                title={mode === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
                aria-label={mode === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
              >
                {mode === 'light' ? (
                  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
                ) : (
                  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="page-body">{children}</main>

        {/* Instagram-Style Bottom Navigation Bar (Mobile) */}
        <nav className="insta-bottom-nav" aria-label="Mobile Navigation">
          {/* Home */}
          <Link 
            href="/dashboard" 
            className={`insta-nav-tab${pathname === '/dashboard' ? ' active' : ''}`}
            aria-label="Home"
          >
            {pathname === '/dashboard' ? (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/>
              </svg>
            ) : (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6h-4v6H4a1 1 0 0 1-1-1V9.5z"/>
              </svg>
            )}
          </Link>

          {/* Tasks */}
          <Link 
            href="/dashboard/tasks" 
            className={`insta-nav-tab${pathname.startsWith('/dashboard/tasks') ? ' active' : ''}`}
            aria-label="Tasks"
          >
            {pathname.startsWith('/dashboard/tasks') ? (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-9 14l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z"/>
              </svg>
            ) : (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
              </svg>
            )}
          </Link>

          {/* Calendar */}
          <Link 
            href="/dashboard/calendar" 
            className={`insta-nav-tab${pathname.startsWith('/dashboard/calendar') ? ' active' : ''}`}
            aria-label="Calendar"
          >
            {pathname.startsWith('/dashboard/calendar') ? (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <path d="M19 3h-1V1h-2v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11zM7 10h5v5H7z"/>
              </svg>
            ) : (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                <line x1="16" y1="2" x2="16" y2="6"/>
                <line x1="8" y1="2" x2="8" y2="6"/>
                <line x1="3" y1="10" x2="21" y2="10"/>
              </svg>
            )}
          </Link>

          {/* Messages */}
          <Link 
            href="/dashboard/messages" 
            className={`insta-nav-tab${pathname.startsWith('/dashboard/messages') ? ' active' : ''}`}
            aria-label="Messages"
          >
            {pathname.startsWith('/dashboard/messages') ? (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <path d="M20 2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 9h12v2H6V9zm8 5H6v-2h8v2zm4-6H6V6h12v2z"/>
              </svg>
            ) : (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
              </svg>
            )}
          </Link>

          {/* Users (admin & moderator only) */}
          {currentUser.role !== 'user' && (
            <Link 
              href="/dashboard/users" 
              className={`insta-nav-tab${pathname.startsWith('/dashboard/users') ? ' active' : ''}`}
              aria-label="Users"
            >
              {pathname.startsWith('/dashboard/users') ? (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/>
                </svg>
              ) : (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                  <circle cx="9" cy="7" r="4"/>
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>
                </svg>
              )}
              {pendingRequestsCount > 0 && (
                <span className="insta-tab-badge">{pendingRequestsCount}</span>
              )}
            </Link>
          )}

          {/* Profile Tab */}
          <button 
            type="button"
            className="insta-nav-tab insta-profile-tab-btn" 
            onClick={() => setIsProfileSheetOpen((prev) => !prev)}
            aria-label="Open profile menu"
          >
            <div className={`insta-avatar-ring ${isProfileSheetOpen ? 'active' : ''}`}>
              <div className="insta-avatar-inner">{initials}</div>
            </div>
          </button>
        </nav>

        {/* Instagram Profile Bottom Sheet */}
        {isProfileSheetOpen && (
          <>
            <div 
              className="insta-sheet-backdrop" 
              onClick={() => setIsProfileSheetOpen(false)}
            />
            <div className="insta-sheet" role="dialog" aria-modal="true">
              <div className="insta-sheet-handle" />
              
              <div className="insta-sheet-profile-header">
                <div className="insta-sheet-avatar-wrap">
                  <div className="insta-sheet-avatar">{initials}</div>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--neutral-900)' }}>
                    {currentUser.fullName}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--neutral-400)', marginTop: 2 }}>
                    @{currentUser.username}
                  </div>
                  <div style={{ marginTop: 6 }}>
                    <span className={roleBadgeClass(currentUser.role as Role)}>
                      {currentUser.role}
                    </span>
                  </div>
                </div>
              </div>

              {/* Mobile Status Selector */}
              <div style={{
                background: 'var(--neutral-100)',
                borderRadius: 'var(--radius-lg)',
                padding: '12px 14px',
                marginBottom: 16,
                border: '1px solid var(--neutral-200)',
              }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: 8 }}>
                  Your Current Status
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                  {STATUS_OPTIONS.map((opt) => {
                    const isSelected = userStatus === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleStatusChange(opt.id)}
                        style={{
                          padding: '8px 10px',
                          borderRadius: 'var(--radius-md)',
                          border: isSelected ? '1.5px solid var(--brand-600)' : '1px solid var(--neutral-300)',
                          background: isSelected ? 'var(--brand-50, rgba(99, 102, 241, 0.1))' : 'var(--bg-surface)',
                          color: isSelected ? 'var(--brand-600)' : 'var(--neutral-700)',
                          fontSize: 12,
                          fontWeight: isSelected ? 700 : 500,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 7,
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <span className={`status-indicator-dot ${opt.dotClass}`} style={{ width: 8, height: 8 }} />
                        <span>{opt.badge}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Elevated Sign out button */}
              <button 
                type="button"
                onClick={handleLogout}
                className="btn btn-outline" 
                style={{
                  width: '100%',
                  borderColor: 'rgba(239, 68, 68, 0.3)',
                  color: 'var(--error)',
                  background: 'rgba(239, 68, 68, 0.05)',
                  justifyContent: 'center',
                  padding: '11px',
                  marginBottom: 16,
                  fontWeight: 600,
                  fontSize: 14,
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginRight: 6 }}>
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>
                </svg>
                Sign out
              </button>

              {/* Details as Icons */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'var(--neutral-700)' }}>
                  <div style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--neutral-100)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--neutral-500)', flexShrink: 0 }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
                      <polyline points="22,6 12,13 2,6"/>
                    </svg>
                  </div>
                  <span style={{ wordBreak: 'break-all' }}>{currentUser.email}</span>
                </div>

                {currentUser.department && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'var(--neutral-700)' }}>
                    <div style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--neutral-100)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--neutral-500)', flexShrink: 0 }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="2" y="7" width="20" height="14" rx="2"/>
                        <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
                      </svg>
                    </div>
                    <span>{currentUser.department}</span>
                  </div>
                )}

                {currentTime && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'var(--neutral-700)' }}>
                    <div style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--neutral-100)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--neutral-500)', flexShrink: 0 }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <circle cx="12" cy="12" r="10"/>
                        <polyline points="12 6 12 12 16 14"/>
                      </svg>
                    </div>
                    <span>
                      {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {currentTime.toLocaleDateString([], { month: 'short', day: 'numeric' })}
                    </span>
                  </div>
                )}
              </div>

              {/* Theme & Workspace Appearance in Profile Drawer */}
              <div style={{
                background: 'var(--neutral-100)',
                borderRadius: 'var(--radius-lg)',
                padding: '14px',
                border: '1px solid var(--neutral-200)',
                marginBottom: 18,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--neutral-900)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M12 2a7 7 0 0 0-7 7c0 2.38 1.19 4.47 3 5.74V17a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2v-2.26c1.81-1.27 3-3.36 3-5.74a7 7 0 0 0-7-7z"/><line x1="9" y1="21" x2="15" y2="21"/></svg>
                    Theme & Color
                  </div>
                  {/* Mode switch pill */}
                  <button
                    type="button"
                    onClick={toggleMode}
                    style={{
                      border: '1px solid var(--neutral-300)',
                      background: 'var(--bg-surface)',
                      borderRadius: 20,
                      padding: '4px 10px',
                      fontSize: 12,
                      fontWeight: 600,
                      color: 'var(--neutral-800)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5,
                      cursor: 'pointer',
                    }}
                  >
                    {mode === 'light' ? '☀️ Light' : '🌙 Dark'}
                  </button>
                </div>

                {/* Quick Swatches */}
                <div style={{ fontSize: 11, color: 'var(--neutral-400)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Workspace Color
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                  {PRESET_COLORS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setThemeColor(preset.id)}
                      title={preset.name}
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: '50%',
                        background: preset.primary,
                        border: themeColor === preset.id ? '2.5px solid white' : '1.5px solid rgba(0,0,0,0.1)',
                        boxShadow: themeColor === preset.id ? `0 0 0 2px ${preset.primary}` : 'none',
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    />
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileSheetOpen(false);
                      setIsThemeModalOpen(true);
                    }}
                    title="Custom Color"
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      background: 'conic-gradient(red, yellow, lime, aqua, blue, magenta, red)',
                      border: themeColor === 'custom' ? '2.5px solid white' : '1.5px solid rgba(0,0,0,0.1)',
                      boxShadow: themeColor === 'custom' ? '0 0 0 2px var(--brand-600)' : 'none',
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsProfileSheetOpen(false);
                    setIsThemeModalOpen(true);
                  }}
                  className="btn btn-outline btn-sm"
                  style={{ width: '100%', justifyContent: 'center', fontSize: 12, padding: '7px' }}
                >
                  Custom Color & Theme Settings…
                </button>
              </div>

              {/* Close sheet */}
              <button 
                type="button"
                onClick={() => setIsProfileSheetOpen(false)}
                className="btn btn-outline" 
                style={{ width: '100%', justifyContent: 'center', padding: '10px' }}
              >
                Close
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
