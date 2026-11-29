import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  Building2,
  ClipboardCheck,
  Factory,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  QrCode,
  ShieldAlert,
  Sparkles,
  Trash2,
  Truck,
  X
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import { api } from '../services/api';
import { UserRole } from '../types';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" />, roles: ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'COLLECTION_AGENT', 'TREATMENT_OPERATOR'] },
  { to: '/hospitals', label: 'Hospitals', icon: <Building2 className="h-4 w-4" />, roles: ['SUPER_ADMIN', 'HOSPITAL_ADMIN'] },
  { to: '/waste', label: 'Segregation & Waste', icon: <Trash2 className="h-4 w-4" />, roles: ['SUPER_ADMIN', 'HOSPITAL_ADMIN'] },
  { to: '/requests', label: 'Collection Requests', icon: <ClipboardCheck className="h-4 w-4" />, roles: ['SUPER_ADMIN', 'HOSPITAL_ADMIN'] },
  { to: '/fleet', label: 'Vehicles & Dispatch', icon: <Truck className="h-4 w-4" />, roles: ['SUPER_ADMIN'] },
  { to: '/routes', label: 'Route Optimization', icon: <MapPin className="h-4 w-4" />, roles: ['SUPER_ADMIN', 'COLLECTION_AGENT'] },
  { to: '/collector', label: 'Collector Field App', icon: <Truck className="h-4 w-4" />, roles: ['COLLECTION_AGENT', 'SUPER_ADMIN'] },
  { to: '/tracking', label: 'QR Traceability', icon: <QrCode className="h-4 w-4" />, roles: ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'COLLECTION_AGENT', 'TREATMENT_OPERATOR'] },
  { to: '/facility', label: 'Treatment Facility', icon: <Factory className="h-4 w-4" />, roles: ['TREATMENT_OPERATOR', 'SUPER_ADMIN'] },
  { to: '/analytics', label: 'Analytics & Reports', icon: <Activity className="h-4 w-4" />, roles: ['SUPER_ADMIN', 'HOSPITAL_ADMIN'] },
  { to: '/intelligence', label: 'AI & Predictions', icon: <Sparkles className="h-4 w-4" />, roles: ['SUPER_ADMIN', 'HOSPITAL_ADMIN'] },
  { to: '/audit', label: 'Audit & Settings', icon: <ShieldAlert className="h-4 w-4" />, roles: ['SUPER_ADMIN'] }
];

interface NotificationDoc {
  _id: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export const DashboardLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const { connected, lastEventTs } = useSocket();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationDoc[]>([]);

  const fetchNotifications = async () => {
    try {
      const res = await api.get('/notifications');
      setNotifications(res.data.data || []);
    } catch {
      // ignore transient poll errors
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, [lastEventTs]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markAsRead = async (id: string) => {
    await api.patch(`/notifications/${id}/read`);
    setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const allowedNav = NAV_ITEMS.filter((item) => user && item.roles.includes(user.role));

  return (
    <div className="min-h-screen bg-[#0F0F0F] text-white flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <header className="lg:hidden flex items-center justify-between border-b border-white/10 bg-[#1A0B14] px-4 py-3 no-print">
        <button
          onClick={() => setSidebarOpen(true)}
          aria-label="Open menu"
          className="rounded-lg p-2 text-white hover:bg-white/10 cursor-pointer"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#E50914]" />
          <span className="font-bold tracking-tight">BioTrackRx</span>
        </div>
        <button
          onClick={() => setNotifOpen(!notifOpen)}
          className="relative rounded-lg p-2 text-white hover:bg-white/10 cursor-pointer"
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 rounded-full bg-[#E50914] px-1.5 text-[10px] font-bold">
              {unreadCount}
            </span>
          )}
        </button>
      </header>

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 transform bg-[#1A0B14] border-r border-white/10 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-[#E50914]" />
              <span className="text-lg font-bold tracking-tight">BioTrackRx</span>
            </div>
            <p className="text-xs text-[#A1A1AA] mt-0.5">BMW Rules 2016 Platform</p>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-[#A1A1AA] hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {allowedNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#E50914] text-white'
                    : 'text-[#A1A1AA] hover:bg-white/5 hover:text-white'
                }`
              }
            >
              {item.icon}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-white/10 p-4 space-y-3">
          <div className="rounded-xl bg-[#0F0F0F] p-3 border border-white/10">
            <p className="text-xs font-semibold text-white truncate">{user?.name}</p>
            <p className="text-[11px] text-[#E50914] font-semibold mt-0.5">
              {user?.role.replace(/_/g, ' ')}
            </p>
            <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[#A1A1AA]">
              <span
                className={`h-2 w-2 rounded-full ${
                  connected ? 'bg-[#10B981]' : 'bg-[#FACC15]'
                }`}
              />
              <span>{connected ? 'Live Socket Connected' : 'Polling Mode'}</span>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#0F0F0F] hover:border-[#E50914] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Desktop Topbar */}
        <div className="hidden lg:flex items-center justify-between border-b border-white/10 bg-[#0F0F0F] px-8 py-4 no-print">
          <div className="flex items-center gap-3">
            <span className="rounded-full bg-[#6A0D25]/40 border border-[#E50914]/40 px-3 py-1 text-xs font-semibold text-white">
              Software-Only Demo Mode (Chennai Fictional Network)
            </span>
          </div>
          <div className="relative">
            <button
              onClick={() => setNotifOpen(!notifOpen)}
              className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#1A0B14] px-3.5 py-2 text-xs font-semibold text-white hover:border-[#E50914] cursor-pointer"
            >
              <Bell className="h-4 w-4 text-[#E50914]" />
              <span>Notifications</span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[#E50914] px-1.5 py-0.5 text-[10px]">
                  {unreadCount}
                </span>
              )}
            </button>
            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 max-h-96 overflow-y-auto rounded-2xl border border-white/15 bg-[#1A0B14] p-4 shadow-2xl z-50">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-bold">Alerts & Updates</span>
                  <button
                    onClick={() => setNotifOpen(false)}
                    className="text-xs text-[#A1A1AA] hover:text-white cursor-pointer"
                  >
                    Close
                  </button>
                </div>
                {notifications.length === 0 ? (
                  <p className="text-xs text-[#A1A1AA]">No notifications yet.</p>
                ) : (
                  <div className="space-y-2">
                    {notifications.map((n) => (
                      <div
                        key={n._id}
                        onClick={() => !n.isRead && markAsRead(n._id)}
                        className={`rounded-xl border p-3 text-xs cursor-pointer transition-colors ${
                          n.isRead
                            ? 'border-white/10 bg-[#0F0F0F] text-[#A1A1AA]'
                            : 'border-[#E50914]/50 bg-[#6A0D25]/25 text-white'
                        }`}
                      >
                        <p className="font-semibold">{n.title}</p>
                        <p className="mt-1 opacity-90">{n.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
