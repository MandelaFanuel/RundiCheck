import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Bell,
  Briefcase,
  CalendarCheck,
  Camera,
  CheckCircle2,
  FileText,
  HelpCircle,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Moon,
  Settings,
  Sun,
  User,
  Users,
  X,
} from 'lucide-react';
import { checkAuth, fetchNotifications, markNotificationsRead, updateUserProfile } from '../services/api';
import { enablePushNotifications } from '../services/push';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../contexts/ThemeContext';

interface CurrentUser {
  id?: number;
  username?: string;
  email?: string;
  first_name?: string;
  last_name?: string;
  full_name?: string;
  position?: string | null;
  department?: string | null;
  phone_number?: string | null;
  profile_photo_url?: string | null;
  is_staff?: boolean;
  is_superuser?: boolean;
}

interface ProfileForm {
  first_name: string;
  last_name: string;
  email: string;
  position: string;
  department: string;
  phone_number: string;
  profile_photo: File | null;
}

interface AppNotification {
  id: number;
  event_type: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

const emptyProfileForm: ProfileForm = {
  first_name: '',
  last_name: '',
  email: '',
  position: '',
  department: '',
  phone_number: '',
  profile_photo: null,
};

const Header: React.FC = () => {
  const { logout } = useAuth();
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [showProfileSettings, setShowProfileSettings] = useState(false);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [profileForm, setProfileForm] = useState<ProfileForm>(emptyProfileForm);
  const [profilePreview, setProfilePreview] = useState<string | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [toastNotifications, setToastNotifications] = useState<AppNotification[]>([]);
  const { theme, toggleTheme } = useTheme();

  const syncCurrentUser = useCallback(async () => {
    const cachedUser = localStorage.getItem('user');
    if (cachedUser) {
      try {
        setCurrentUser(JSON.parse(cachedUser));
      } catch {
        localStorage.removeItem('user');
      }
    }

    if (!localStorage.getItem('token')) return;

    try {
      const data = await checkAuth();
      if (data?.user) {
        localStorage.setItem('user', JSON.stringify(data.user));
        setCurrentUser(data.user);
      }
    } catch {
      return;
    }
  }, []);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    syncCurrentUser();
    const refreshInterval = window.setInterval(syncCurrentUser, 10000);
    window.addEventListener('rundicheck:user-updated', syncCurrentUser);
    return () => {
      window.clearInterval(refreshInterval);
      window.removeEventListener('rundicheck:user-updated', syncCurrentUser);
    };
  }, [location.pathname, syncCurrentUser]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname, location.search]);

  const syncNotifications = useCallback(async () => {
    if (!localStorage.getItem('token')) return;
    try {
      const data = await fetchNotifications({ unread: true });
      const unread = Array.isArray(data) ? data : [];
      setNotifications(unread);
      setToastNotifications((current) => {
        const known = new Set(current.map((item) => item.id));
        const incoming = unread.filter((item) => !known.has(item.id)).slice(0, 3);
        return [...incoming, ...current].slice(0, 3);
      });
    } catch {
      return;
    }
  }, []);

  const handleNotificationsClick = useCallback(async () => {
    try {
      await enablePushNotifications({ requestPermission: true });
      await syncNotifications();
    } catch {
      await syncNotifications();
    }
  }, [syncNotifications]);

  useEffect(() => {
    syncNotifications();
    const interval = window.setInterval(syncNotifications, 4000);
    return () => window.clearInterval(interval);
  }, [syncNotifications]);

  useEffect(() => {
    if (!localStorage.getItem('token')) return;
    enablePushNotifications().catch(() => undefined);
  }, [currentUser?.id]);

  useEffect(() => {
    return () => {
      if (profilePreview) URL.revokeObjectURL(profilePreview);
    };
  }, [profilePreview]);

  const isEmployeeDashboard = location.pathname.startsWith('/employee-dashboard');
  const isAdminRoute = ['/dashboard', '/employees', '/attendance'].some((path) => location.pathname.startsWith(path));
  const isAdmin = Boolean(currentUser?.id && (currentUser.is_staff || currentUser.is_superuser));
  const showAdminNavigation = isAdmin || isAdminRoute;
  const navItems = showAdminNavigation ? [
    { path: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { path: '/employees', label: 'Employés', icon: <Users className="w-4 h-4" /> },
    { path: '/attendance', label: 'Présences', icon: <CalendarCheck className="w-4 h-4" /> },
    { path: '/dashboard?view=leaves', label: 'Congés', icon: <FileText className="w-4 h-4" /> },
    { path: '/dashboard?view=warnings', label: 'Avertissements', icon: <MessageSquare className="w-4 h-4" /> },
    { path: '/dashboard?view=history', label: 'Historique', icon: <History className="w-4 h-4" /> },
  ] : [
    { path: '/employee-dashboard', label: 'Mon dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { path: '/employee-dashboard?view=leaves', label: 'Mes congés', icon: <FileText className="w-4 h-4" /> },
    { path: '/employee-dashboard?view=warnings', label: 'Avertissements', icon: <MessageSquare className="w-4 h-4" /> },
    { path: '/employee-dashboard?view=history', label: 'Historique', icon: <History className="w-4 h-4" /> },
  ];

  const activePath = `${location.pathname}${location.search}`;
  const isActive = (path: string) => activePath === path || (!path.includes('?') && location.pathname === path && !location.search);
  const homePath = showAdminNavigation ? '/dashboard' : '/employee-dashboard';

  const fullName = useMemo(() => {
    const composed = `${currentUser?.first_name || ''} ${currentUser?.last_name || ''}`.trim();
    return composed || currentUser?.full_name || currentUser?.username || 'Utilisateur';
  }, [currentUser]);

  const initials = useMemo(() => (
    fullName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join('')
      .toUpperCase()
  ), [fullName]);

  const openProfileSettings = () => {
    setProfileForm({
      first_name: currentUser?.first_name || '',
      last_name: currentUser?.last_name || '',
      email: currentUser?.email || '',
      position: currentUser?.position || '',
      department: currentUser?.department || '',
      phone_number: currentUser?.phone_number || '',
      profile_photo: null,
    });
    setProfilePreview(null);
    setProfileMessage(null);
    setShowUserMenu(false);
    setShowProfileSettings(true);
  };

  const handleProfilePhoto = (file?: File) => {
    if (!file) return;
    if (profilePreview) URL.revokeObjectURL(profilePreview);
    setProfileForm((form) => ({ ...form, profile_photo: file }));
    setProfilePreview(URL.createObjectURL(file));
  };

  const buildProfilePayload = () => {
    const payload = new FormData();
    Object.entries(profileForm).forEach(([key, value]) => {
      if (value !== null) {
        payload.append(key, value as string | Blob);
      }
    });
    return payload;
  };

  const handleProfileSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setProfileSaving(true);
    setProfileMessage(null);
    try {
      const updatedUser = await updateUserProfile(buildProfilePayload());
      localStorage.setItem('user', JSON.stringify(updatedUser));
      setCurrentUser(updatedUser);
      setProfileMessage({ type: 'success', text: 'Profil mis à jour avec succès.' });
      window.dispatchEvent(new CustomEvent('rundicheck:user-updated', { detail: updatedUser }));
      setTimeout(() => setShowProfileSettings(false), 900);
    } catch (error: any) {
      setProfileMessage({
        type: 'error',
        text: error.response?.data ? JSON.stringify(error.response.data) : 'Impossible de mettre à jour le profil.',
      });
    } finally {
      setProfileSaving(false);
    }
  };

  const UserAvatar = ({ large = false }: { large?: boolean }) => (
    <div className={`${large ? 'h-20 w-20' : 'h-9 w-9'} rounded-full bg-indigo-600 overflow-hidden flex items-center justify-center ring-2 ring-indigo-400/30 shadow-sm`}>
      {(profilePreview && large) || currentUser?.profile_photo_url ? (
        <img
          src={(large && profilePreview) || currentUser?.profile_photo_url || ''}
          alt={fullName}
          className="h-full w-full object-cover"
        />
      ) : (
        <span className={`${large ? 'text-xl' : 'text-sm'} font-bold text-white`}>{initials}</span>
      )}
    </div>
  );

  if (location.pathname === '/login' || location.pathname === '/register') {
    return null;
  }

  return (
    <>
      <motion.header
        initial={{ y: -100 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.5 }}
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          scrolled
            ? 'bg-white/90 backdrop-blur-md shadow-lg border-b border-slate-100'
            : 'bg-white/80 backdrop-blur-sm border-b border-slate-100'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className={`h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-sm transition-colors hover:bg-slate-50 lg:hidden ${
                  isEmployeeDashboard ? 'hidden' : 'inline-flex'
                }`}
                aria-label="Ouvrir la navigation"
                aria-expanded={mobileNavOpen}
              >
                <Menu className="h-5 w-5" />
              </button>

              <Link to={homePath} className="flex min-w-0 items-center gap-2 group">
                <div className="relative shrink-0">
                  <img
                    src="/images/RundiCheck.png"
                    alt="RundiCheck Logo"
                    className="logo-mark h-9 w-auto object-contain transition-transform group-hover:scale-105"
                  />
                  <div className="absolute -inset-1 bg-indigo-500/20 blur-xl rounded-full opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
                <span className="brand-wordmark truncate font-bold text-lg sm:text-xl text-slate-800">
                  RundiCheck
                </span>
              </Link>
            </div>

            <nav className="hidden lg:flex items-center gap-1">
              {navItems.map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`relative px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 flex items-center gap-2 ${
                    isActive(item.path)
                      ? 'text-indigo-600 bg-indigo-50'
                      : 'text-slate-600 hover:text-indigo-600 hover:bg-slate-50'
                  }`}
                >
                  {item.icon}
                  {item.label}
                  {isActive(item.path) && (
                    <motion.div
                      layoutId="activeNav"
                      className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 rounded-full"
                      transition={{ duration: 0.3 }}
                    />
                  )}
                </Link>
              ))}
            </nav>

            <div className="flex items-center gap-2 sm:gap-3">
              <button
                onClick={toggleTheme}
                className="relative p-2 text-slate-500 hover:text-indigo-600 transition-colors rounded-lg hover:bg-slate-100"
                aria-label="Changer le thème"
              >
                {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
              </button>
              <button
                onClick={handleNotificationsClick}
                className="relative p-2 text-slate-500 hover:text-indigo-600 transition-colors rounded-lg hover:bg-slate-100"
                aria-label="Notifications"
              >
                <Bell className="w-5 h-5" />
                {notifications.length > 0 && <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full animate-pulse" />}
              </button>

              <div className="relative">
                <button
                  onClick={() => setShowUserMenu((value) => !value)}
                  className="flex items-center gap-2 p-1 rounded-xl hover:bg-slate-100 transition-colors"
                >
                  <UserAvatar />
                  <span className="hidden sm:inline max-w-[150px] truncate text-sm font-semibold text-slate-700">{fullName}</span>
                </button>

                <AnimatePresence>
                  {showUserMenu && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setShowUserMenu(false)} />
                      <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="absolute right-0 mt-2 w-[min(22rem,calc(100vw-1.5rem))] bg-white rounded-xl shadow-xl border border-slate-100 overflow-hidden z-50"
                      >
                        <div className="p-4 border-b border-slate-100 flex items-center gap-3">
                          <UserAvatar />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">{fullName}</p>
                            <p className="text-xs text-slate-500 truncate">{currentUser?.email || 'Email non défini'}</p>
                          </div>
                        </div>
                        <div className="py-2">
                          <button onClick={openProfileSettings} className="w-full flex items-center gap-3 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-indigo-600 transition-colors">
                            <Settings className="w-4 h-4" />
                            Settings
                          </button>
                          <button className="w-full flex items-center gap-3 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-indigo-600 transition-colors">
                            <HelpCircle className="w-4 h-4" />
                            Aide
                          </button>
                          <hr className="my-1" />
                          <button onClick={logout} className="w-full flex items-center gap-3 px-4 py-2 text-sm text-rose-600 hover:bg-rose-50 transition-colors">
                            <LogOut className="w-4 h-4" />
                            Déconnexion
                          </button>
                        </div>
                      </motion.div>
                    </>
                  )}
                </AnimatePresence>
              </div>

            </div>
          </div>
        </div>
      </motion.header>

      <div className="h-16" />

      <AnimatePresence>
        {mobileNavOpen && !isEmployeeDashboard && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[80] bg-slate-950/45 backdrop-blur-[2px] lg:hidden"
              onClick={() => setMobileNavOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="fixed left-0 top-0 z-[90] flex h-dvh w-[min(19rem,86vw)] flex-col border-r border-slate-200 bg-white shadow-2xl lg:hidden"
            >
              <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
                <Link to={homePath} onClick={() => setMobileNavOpen(false)} className="flex min-w-0 items-center gap-2">
                  <img src="/images/RundiCheck.png" alt="RundiCheck Logo" className="logo-mark h-8 w-auto object-contain" />
                  <span className="truncate text-lg font-bold text-slate-900">RundiCheck</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
                  aria-label="Fermer la navigation"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="flex-1 space-y-1 overflow-y-auto p-3">
                {navItems.map((item) => (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={() => setMobileNavOpen(false)}
                    className={`flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold transition-colors ${
                      isActive(item.path)
                        ? 'bg-indigo-50 text-indigo-600'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-indigo-600'
                    }`}
                  >
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </Link>
                ))}
              </nav>
              <div className="border-t border-slate-200 p-3">
                <button
                  onClick={logout}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <LogOut className="h-4 w-4" />
                  Déconnexion
                </button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="fixed right-3 top-20 z-[70] w-[min(24rem,calc(100vw-1.5rem))] space-y-2">
        <AnimatePresence>
          {toastNotifications.map((notification) => (
            <motion.div
              key={notification.id}
              initial={{ opacity: 0, y: -12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.98 }}
              className="rounded-xl border border-indigo-200 bg-white p-4 shadow-xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{notification.title}</p>
                  {notification.message && <p className="mt-1 text-sm text-slate-500">{notification.message}</p>}
                </div>
                <button
                  onClick={async () => {
                    setToastNotifications((current) => current.filter((item) => item.id !== notification.id));
                    setNotifications((current) => current.filter((item) => item.id !== notification.id));
                    await markNotificationsRead([notification.id]);
                  }}
                  className="rounded-lg px-2 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
                >
                  OK
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {showProfileSettings && (
          <motion.div className="fixed inset-0 z-[60] bg-slate-950/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.form onSubmit={handleProfileSubmit} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} className="w-full sm:max-w-2xl bg-white rounded-t-2xl sm:rounded-2xl shadow-xl max-h-[92vh] overflow-auto">
              <div className="p-5 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Settings du profil</h2>
                  <p className="text-sm text-slate-500">Identité, rôle, contact et photo</p>
                </div>
                <button type="button" onClick={() => setShowProfileSettings(false)} className="p-2 rounded-lg hover:bg-slate-100" aria-label="Fermer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <UserAvatar large />
                  <label className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                    <Camera className="w-4 h-4" />
                    Modifier la photo
                    <input type="file" accept="image/*" className="hidden" onChange={(event) => handleProfilePhoto(event.target.files?.[0])} />
                  </label>
                </div>

                {profileMessage && (
                  <div className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${
                    profileMessage.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}>
                    {profileMessage.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                    {profileMessage.text}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1">
                    <span className="text-xs font-semibold text-slate-500">Prénom</span>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input required value={profileForm.first_name} onChange={(event) => setProfileForm({ ...profileForm, first_name: event.target.value })} className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500" />
                    </div>
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-semibold text-slate-500">Nom</span>
                    <input required value={profileForm.last_name} onChange={(event) => setProfileForm({ ...profileForm, last_name: event.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-semibold text-slate-500">Email</span>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input required type="email" value={profileForm.email} onChange={(event) => setProfileForm({ ...profileForm, email: event.target.value })} className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500" />
                    </div>
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-semibold text-slate-500">Rôle / fonction</span>
                    <div className="relative">
                      <Briefcase className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input value={profileForm.position} onChange={(event) => setProfileForm({ ...profileForm, position: event.target.value })} className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500" />
                    </div>
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-semibold text-slate-500">Département</span>
                    <input value={profileForm.department} onChange={(event) => setProfileForm({ ...profileForm, department: event.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-semibold text-slate-500">Téléphone</span>
                    <input value={profileForm.phone_number} onChange={(event) => setProfileForm({ ...profileForm, phone_number: event.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500" />
                  </label>
                </div>
              </div>

              <div className="p-5 border-t border-slate-200 flex justify-end gap-3">
                <button type="button" onClick={() => setShowProfileSettings(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 font-medium hover:bg-slate-50">Annuler</button>
                <button type="submit" disabled={profileSaving} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-60">
                  {profileSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                  Enregistrer
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default Header;
