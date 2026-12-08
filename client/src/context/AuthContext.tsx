import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { User, Wedding, NotificationItem, UserRole } from '../types';
import { WorkspaceTab } from '../components/Sidebar';
import { sendBrowserNotification } from '../utils/browserNotifications';

export interface AppRoute {
  type: 'wedding' | 'dashboard';
  weddingId?: string;
  tab: string;
}

// Parses URL pathname or hash into structured route
export const parseLocation = (pathname: string, hash: string): AppRoute => {
  let path = pathname || '/';
  if (hash && hash.startsWith('#/')) {
    path = hash.slice(1);
  }

  // Remove trailing slashes
  const clean = path.replace(/\/+$/, '') || '/';
  const parts = clean.split('/').filter(Boolean);

  // Match /boda/:weddingId/:tab?
  if (parts[0] === 'boda' && parts[1]) {
    return {
      type: 'wedding',
      weddingId: parts[1],
      tab: parts[2] || 'resumen'
    };
  }

  // Known dashboard tabs: /calendario, /whatsapp, /plantillas, /catalogos, /usuarios, /equipo, /ajustes, /bodas
  const knownDashboard = ['calendario', 'whatsapp', 'plantillas', 'catalogos', 'usuarios', 'equipo', 'ajustes', 'bodas', 'weddings'];
  if (parts[0] && knownDashboard.includes(parts[0])) {
    return {
      type: 'dashboard',
      tab: parts[0] === 'bodas' ? 'weddings' : parts[0] === 'equipo' ? 'usuarios' : parts[0]
    };
  }

  if (parts[0] === 'dashboard' && parts[1]) {
    return {
      type: 'dashboard',
      tab: parts[1] === 'bodas' ? 'weddings' : parts[1]
    };
  }

  return {
    type: 'dashboard',
    tab: 'weddings'
  };
};

export const buildRouteUrl = (route: AppRoute): string => {
  if (route.type === 'wedding' && route.weddingId) {
    return `/boda/${route.weddingId}/${route.tab || 'resumen'}`;
  }
  if (route.tab && route.tab !== 'weddings') {
    return `/${route.tab}`;
  }
  return '/';
};

interface AuthContextType {
  user: User | null;
  token: string | null;
  assignedWeddings: Wedding[];
  currentWedding: Wedding | null;
  setCurrentWedding: (wedding: Wedding | null) => void;
  activeTab: WorkspaceTab;
  setActiveTab: (tab: WorkspaceTab) => void;
  generalDashboardTab: string;
  setGeneralDashboardTab: (tab: string) => void;
  navigateToNotification: (notif: NotificationItem) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  loginWithPartnerCode: (code: string) => Promise<void>;
  logout: () => Promise<void>;
  switchUserDemo: (role: UserRole) => Promise<void>;
  notifications: NotificationItem[];
  refreshUserData: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  activeModule: 'lazo' | 'vlb';
  setActiveModule: (mod: 'lazo' | 'vlb') => void;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlToken = params.get('auth_token') || params.get('token');
      if (urlToken) {
        localStorage.setItem('lazo_token', urlToken);
        const cleanParams = new URLSearchParams(window.location.search);
        cleanParams.delete('auth_token');
        cleanParams.delete('token');
        const searchStr = cleanParams.toString() ? `?${cleanParams.toString()}` : '';
        window.history.replaceState({}, '', `${window.location.pathname}${searchStr}`);
        return urlToken;
      }
      return localStorage.getItem('lazo_token');
    }
    return null;
  });
  const [assignedWeddings, setAssignedWeddings] = useState<Wedding[]>([]);
  const [currentWedding, setCurrentWeddingState] = useState<Wedding | null>(null);
  const [activeTab, setActiveTabState] = useState<WorkspaceTab>('resumen');
  const [generalDashboardTab, setGeneralDashboardTabState] = useState<string>('weddings');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeModule, setActiveModuleState] = useState<'lazo' | 'vlb'>('lazo');

  // Hard security lock: ONLY ADMINISTRADOR can have activeModule === 'vlb'
  useEffect(() => {
    if (user) {
      if (user.role !== 'ADMINISTRADOR') {
        setActiveModuleState('lazo');
        if (typeof window !== 'undefined') {
          localStorage.setItem('vlb_active_module', 'lazo');
        }
      } else {
        if (typeof window !== 'undefined') {
          const saved = localStorage.getItem('vlb_active_module');
          if (saved === 'vlb' || saved === 'lazo') {
            setActiveModuleState(saved);
          }
        }
      }
    }
  }, [user]);

  const setActiveModule = useCallback((mod: 'lazo' | 'vlb') => {
    if (user?.role !== 'ADMINISTRADOR') {
      setActiveModuleState('lazo');
      if (typeof window !== 'undefined') {
        localStorage.setItem('vlb_active_module', 'lazo');
      }
      return;
    }
    setActiveModuleState(mod);
    if (typeof window !== 'undefined') {
      localStorage.setItem('vlb_active_module', mod);
    }
  }, [user]);

  const assignedWeddingsRef = useRef<Wedding[]>([]);
  assignedWeddingsRef.current = assignedWeddings;

  const currentWeddingRef = useRef<Wedding | null>(null);
  currentWeddingRef.current = currentWedding;

  const activeTabRef = useRef<WorkspaceTab>(activeTab);
  activeTabRef.current = activeTab;

  const generalDashboardTabRef = useRef<string>(generalDashboardTab);
  generalDashboardTabRef.current = generalDashboardTab;

  // Change active tab within wedding workspace and push to browser history
  const setActiveTab = useCallback((tab: WorkspaceTab) => {
    setActiveTabState(tab);
    const targetWedding = currentWeddingRef.current;
    if (targetWedding) {
      const newUrl = `/boda/${targetWedding.id}/${tab}`;
      if (window.location.pathname !== newUrl) {
        window.history.pushState({ type: 'wedding', weddingId: targetWedding.id, tab }, '', newUrl);
      }
    }
  }, []);

  // Change general dashboard tab and push to browser history
  const setGeneralDashboardTab = useCallback((tab: string) => {
    setGeneralDashboardTabState(tab);
    const newUrl = tab === 'weddings' ? '/' : `/${tab}`;
    if (window.location.pathname !== newUrl) {
      window.history.pushState({ type: 'dashboard', tab }, '', newUrl);
    }
  }, []);

  // Select or clear wedding and sync browser URL
  const setCurrentWedding = useCallback((wedding: Wedding | null) => {
    const prevWedding = currentWeddingRef.current;
    setCurrentWeddingState(wedding);
    if (wedding) {
      const isSameWedding = Boolean(prevWedding && prevWedding.id === wedding.id);
      const tab = isSameWedding ? (activeTabRef.current || 'resumen') : 'resumen';
      if (!isSameWedding) {
        setActiveTabState('resumen');
      }
      const newUrl = `/boda/${wedding.id}/${tab}`;
      if (window.location.pathname !== newUrl) {
        if (isSameWedding) {
          window.history.replaceState({ type: 'wedding', weddingId: wedding.id, tab }, '', newUrl);
        } else {
          window.history.pushState({ type: 'wedding', weddingId: wedding.id, tab }, '', newUrl);
        }
      }
    } else {
      const tab = generalDashboardTabRef.current || 'weddings';
      const newUrl = tab === 'weddings' ? '/' : `/${tab}`;
      if (window.location.pathname !== newUrl) {
        window.history.pushState({ type: 'dashboard', tab }, '', newUrl);
      }
    }
  }, []);

  // Fetch user profile and sync with current URL route
  const fetchProfile = async (authToken: string) => {
    try {
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        const weddings: Wedding[] = data.assignedWeddings || [];
        setAssignedWeddings(weddings);

        // Parse initial URL from browser
        const initialRoute = parseLocation(window.location.pathname, window.location.hash);

        if (initialRoute.type === 'wedding' && initialRoute.weddingId) {
          let found = weddings.find(w => w.id === initialRoute.weddingId);
          if (!found) {
            try {
              const resWed = await fetch(`/api/weddings/${initialRoute.weddingId}`, {
                headers: { Authorization: `Bearer ${authToken}` }
              });
              if (resWed.ok) {
                const dWed = await resWed.json();
                if (dWed.wedding) found = dWed.wedding;
              }
            } catch {}
          }
          if (found) {
            setCurrentWeddingState(found);
            setActiveTabState((initialRoute.tab as WorkspaceTab) || 'resumen');
            return;
          }
        }

        if (data.user.role !== 'NOVIOS' && initialRoute.type === 'dashboard' && initialRoute.tab !== 'weddings') {
          setCurrentWeddingState(null);
          setGeneralDashboardTabState(initialRoute.tab);
          return;
        }

        // Auto select current wedding ONLY for Novios; Admin, Coordinador & Staff land on GeneralDashboard
        if (data.user.role === 'NOVIOS' && weddings.length > 0) {
          const preferred =
            (data.user.wedding_id && weddings.find(w => w.id === data.user.wedding_id)) ||
            weddings[0];
          setCurrentWeddingState(preferred);
          setActiveTabState('resumen');
          const targetUrl = `/boda/${preferred.id}/resumen`;
          if (window.location.pathname !== targetUrl) {
            window.history.replaceState({ type: 'wedding', weddingId: preferred.id, tab: 'resumen' }, '', targetUrl);
          }
        } else {
          // Admin, Coordinador & Staff at root / -> GeneralDashboard ("Hola, Nombre")
          setCurrentWeddingState(null);
          setGeneralDashboardTabState('weddings');
        }
      } else {
        localStorage.removeItem('lazo_token');
        setToken(null);
        setUser(null);
      }
    } catch (err) {
      console.error('Error fetching profile:', err);
    } finally {
      setLoading(false);
    }
  };

  const knownNotifIdsRef = useRef<Set<string>>(new Set());
  const isInitialNotifFetchRef = useRef<boolean>(true);

  const fetchNotifications = async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/notifications', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        const incoming: NotificationItem[] = data.notifications || [];
        setNotifications(incoming);

        // Disparar notificación nativa de navegador para nuevas alertas
        if (!isInitialNotifFetchRef.current) {
          incoming.forEach(n => {
            if (!n.read && !knownNotifIdsRef.current.has(n.id)) {
              if ((n as any).creator_id && user && (n as any).creator_id === user.id) {
                return;
              }
              sendBrowserNotification(n.title, {
                body: n.message,
                link: n.link,
                tag: n.id
              });
            }
          });
        }

        // Registrar IDs conocidos
        incoming.forEach(n => knownNotifIdsRef.current.add(n.id));
        isInitialNotifFetchRef.current = false;
      }
    } catch (err) {
      console.error('Error fetching notifications:', err);
    }
  };

  // Sondeo periódico en segundo plano para recibir alertas nativas de escritorio (cada 10s)
  useEffect(() => {
    if (!token) return;
    const interval = setInterval(() => {
      fetchNotifications();
    }, 10000);
    return () => clearInterval(interval);
  }, [token]);

  // Browser Back / Forward button handler (popstate event)
  useEffect(() => {
    const handlePopState = async () => {
      const route = parseLocation(window.location.pathname, window.location.hash);

      if (route.type === 'wedding' && route.weddingId) {
        let match = assignedWeddingsRef.current.find(w => w.id === route.weddingId);
        if (!match && token) {
          try {
            const res = await fetch(`/api/weddings/${route.weddingId}`, {
              headers: { Authorization: `Bearer ${token}` }
            });
            if (res.ok) {
              const data = await res.json();
              if (data.wedding) match = data.wedding;
            }
          } catch {}
        }
        if (match) {
          setCurrentWeddingState(match);
          setActiveTabState((route.tab as WorkspaceTab) || 'resumen');
        }
      } else {
        setCurrentWeddingState(null);
        setGeneralDashboardTabState(route.tab || 'weddings');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [token]);

  useEffect(() => {
    if (token) {
      fetchProfile(token);
      fetchNotifications();
    } else {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (currentWedding) {
      localStorage.setItem('lazo_active_wedding', currentWedding.id);
    } else {
      localStorage.removeItem('lazo_active_wedding');
    }
  }, [currentWedding]);

  const login = async (email: string, password: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Error al iniciar sesión.');
    }
    localStorage.setItem('lazo_token', data.token);
    setToken(data.token);
    await fetchProfile(data.token);
    await fetchNotifications();
  };

  const loginWithPartnerCode = async (code: string) => {
    const res = await fetch('/api/auth/partner-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: code.trim().toUpperCase() })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Código de pareja no válido.');
    }
    localStorage.setItem('lazo_token', data.token);
    setToken(data.token);
    if (data.wedding) {
      setAssignedWeddings([data.wedding]);
      setCurrentWeddingState(data.wedding);
    }
    await fetchProfile(data.token);
    await fetchNotifications();
  };

  const logout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {}
    localStorage.removeItem('lazo_token');
    localStorage.removeItem('lazo_active_wedding');
    setToken(null);
    setUser(null);
    setCurrentWeddingState(null);
    setAssignedWeddings([]);
    window.history.pushState({}, '', '/');
  };

  // Demo Switcher for fast test and QA
  const switchUserDemo = async (role: UserRole) => {
    const credentials: Record<UserRole, { email: string; pass: string }> = {
      ADMINISTRADOR: { email: 'admin@vlb.studio', pass: 'admin123' },
      COORDINADOR: { email: 'coordinador@vlb.studio', pass: 'coord123' },
      STAFF: { email: 'staff@vlb.studio', pass: 'staff123' },
      NOVIOS: { email: 'novios.sofia@vlb.studio', pass: 'novios123' }
    };
    const cred = credentials[role];
    if (cred) {
      await login(cred.email, cred.pass);
    }
  };

  const navigateToNotification = async (notif: NotificationItem) => {
    // 1. Mark as read on server
    try {
      if (token && !notif.read) {
        await fetch(`/api/notifications/${notif.id}/read`, {
          method: 'PUT',
          headers: { Authorization: `Bearer ${token}` }
        });
        setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, read: 1 } : n));
      }
    } catch {}

    // 2. Select the relevant wedding
    let targetWedding: Wedding | null = null;
    if (notif.wedding_id) {
      targetWedding = assignedWeddings.find(w => w.id === notif.wedding_id) || null;
      if (!targetWedding && token) {
        try {
          const res = await fetch(`/api/weddings/${notif.wedding_id}`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (res.ok) {
            const data = await res.json();
            if (data.wedding) targetWedding = data.wedding;
          }
        } catch {}
      }
    }

    // 3. Determine target workspace tab based on link or title
    const title = (notif.title || '').toLowerCase();
    const link = (notif.link || '').toLowerCase();
    const msg = (notif.message || '').toLowerCase();

    let targetTab: WorkspaceTab = 'resumen';
    if (
      link.includes('meeting') ||
      title.includes('reunión') ||
      title.includes('reunion') ||
      msg.includes('reunión') ||
      msg.includes('reunion')
    ) {
      targetTab = 'reuniones';
    } else if (link.includes('timeline') || title.includes('timeline') || title.includes('cronograma')) {
      targetTab = 'timeline';
    } else if (link.includes('guest') || title.includes('invitado') || msg.includes('invitado') || msg.includes('rsvp')) {
      targetTab = 'invitados';
    } else if (link.includes('table') || title.includes('mesa') || msg.includes('mesa')) {
      targetTab = 'mesas';
    } else if (link.includes('checklist') || title.includes('tarea') || title.includes('checklist')) {
      targetTab = 'checklist';
    } else if (link.includes('proveedor') || title.includes('proveedor') || msg.includes('pago')) {
      targetTab = 'proveedores';
    } else if (link.includes('document') || title.includes('documento')) {
      targetTab = 'documentos';
    }

    if (targetWedding) {
      setCurrentWeddingState(targetWedding);
      setActiveTabState(targetTab);
      const newUrl = `/boda/${targetWedding.id}/${targetTab}`;
      window.history.pushState({ type: 'wedding', weddingId: targetWedding.id, tab: targetTab }, '', newUrl);
    } else {
      setActiveTab(targetTab);
    }
  };

  const refreshUserData = async () => {
    if (token) await fetchProfile(token);
  };

  const refreshNotifications = async () => {
    await fetchNotifications();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        assignedWeddings,
        currentWedding,
        setCurrentWedding,
        activeTab,
        setActiveTab,
        generalDashboardTab,
        setGeneralDashboardTab,
        navigateToNotification,
        login,
        loginWithPartnerCode,
        logout,
        switchUserDemo,
        notifications,
        refreshUserData,
        refreshNotifications,
        activeModule,
        setActiveModule,
        loading
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
