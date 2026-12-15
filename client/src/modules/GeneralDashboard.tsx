import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Wedding, User, AuditLog } from '../types';
import * as XLSX from 'xlsx';
import {
  Plus, Calendar, MapPin, Users2, ArrowRight, Sparkles,
  Building2, Search, AlertCircle, Shield, Settings,
  Database, History, Download, Upload, Trash2, CheckCircle2, Edit3,
  FileSpreadsheet, RefreshCw, Save, X, MessageSquare, Bell, BellRing, LogOut,
  FileText, LayoutGrid, PanelLeftClose, PanelLeft, ChevronDown,
  Users, Phone, Mail, ExternalLink, Laptop, Heart, ArrowUpRight, UserCheck, Archive, Copy, Check
} from 'lucide-react';
import { WhatsAppHubModule } from './WhatsAppHubModule';
import { CalendarioModule } from './CalendarioModule';
import { UserProfileModal } from '../components/UserProfileModal';
import { CouponsAdminPanel } from '../components/CouponsAdminPanel';
import { VivaLaBrideModule } from './VivaLaBrideModule';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  sendBrowserNotification
} from '../utils/browserNotifications';

export const GeneralDashboard: React.FC = () => {
  const { user, token, setCurrentWedding, logout, notifications, refreshNotifications, refreshUserData, generalDashboardTab, setGeneralDashboardTab, activeModule, setActiveModule } = useAuth();
  const activeTab = generalDashboardTab || 'weddings';
  const setActiveTab = (t: string) => setGeneralDashboardTab(t);
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [browserPermission, setBrowserPermission] = useState<'granted' | 'denied' | 'default' | 'unsupported'>(getBrowserNotificationPermission());

  useEffect(() => {
    if (showNotifMenu) {
      setBrowserPermission(getBrowserNotificationPermission());
    }
  }, [showNotifMenu]);

  // Collapsable sidebar state (persisted)
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('lazo_dashboard_sidebar_open');
      if (saved !== null) return saved === 'true';
      return window.innerWidth >= 1024;
    }
    return true;
  });

  const handleToggleSidebar = () => {
    setSidebarOpen(prev => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        localStorage.setItem('lazo_dashboard_sidebar_open', String(next));
      }
      return next;
    });
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        handleToggleSidebar();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const [weddings, setWeddings] = useState<Wedding[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'BODAS' | 'DESPEDIDAS' | 'BABY_SHOWER' | 'OTROS'>('ALL');
  const [serviceTierFilter, setServiceTierFilter] = useState<'ALL' | 'COORDINACION' | 'VIRTUAL' | 'ARCHIVED'>('ALL');
  const [showCategoryMenu, setShowCategoryMenu] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Admin: Users management state
  const [usersList, setUsersList] = useState<any[]>([]);
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [userForm, setUserForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'COORDINADOR' as User['role'],
    phone: '',
    wedding_id: '',
    assigned_wedding_ids: [] as string[],
    assigned_role: '',
    salutation: 'AUTO' as 'AUTO' | 'NOVIO' | 'NOVIA' | 'PAREJA',
    send_welcome_email: true
  });
  const [userError, setUserError] = useState('');
  const [sendingWelcomeId, setSendingWelcomeId] = useState<string | null>(null);
  const [shareAccessData, setShareAccessData] = useState<{
    name: string;
    email: string;
    phone?: string;
    role: User['role'];
    password?: string;
    weddingName?: string;
  } | null>(null);
  const [copiedAccessMsg, setCopiedAccessMsg] = useState(false);

  const buildWelcomeAccessMessage = (info: {
    name: string;
    email: string;
    role: User['role'];
    password?: string;
    weddingName?: string;
  }) => {
    const appUrl = typeof window !== 'undefined' ? window.location.origin : 'https://lazostudio.mx';
    const firstName = (info.name || '').trim().split(/\s+/)[0] || 'Hola';
    const pwdLine = info.password
      ? `🔑 Contraseña temporal: ${info.password}`
      : `🔑 Usa tu contraseña actual (si no la recuerdas, da clic en "¿Olvidaste tu contraseña?")`;

    if (info.role === 'NOVIOS') {
      const eventLine = info.weddingName ? ` para *${info.weddingName}*` : '';
      return (
        `¡Hola ${firstName}! ✨\n\n` +
        `Ya está listo tu acceso privado a *LAZO by Viva la Bride*${eventLine}.\n\n` +
        `Desde aquí podrás ver tu checklist, lista de invitados, acomodo de mesas, minuto a minuto y presupuesto en tiempo real:\n\n` +
        `🌐 Entra aquí: ${appUrl}\n` +
        `📧 Correo: ${info.email}\n` +
        `${pwdLine}\n\n` +
        `Cualquier duda, aquí estoy para apoyarte.`
      );
    }

    const roleLabel = info.role === 'COORDINADOR' ? 'Coordinación' : info.role === 'STAFF' ? 'Staff' : 'Equipo';
    return (
      `¡Hola ${firstName}! ✨\n\n` +
      `Ya tienes activo tu acceso de *${roleLabel}* en *LAZO — Viva la Bride*.\n\n` +
      `🌐 Entra aquí: ${appUrl}\n` +
      `📧 Correo: ${info.email}\n` +
      `${pwdLine}\n\n` +
      `Ya tienes asignados tus eventos listos para operar (incluyendo Modo Día de la Boda y Escáner QR).`
    );
  };

  const buildWhatsAppAccessUrl = (info: {
    name: string;
    email: string;
    phone?: string;
    role: User['role'];
    password?: string;
    weddingName?: string;
  }) => {
    let cleaned = (info.phone || '').replace(/\D/g, '');
    if (cleaned.length === 10) cleaned = '52' + cleaned;
    if (cleaned.length === 13 && cleaned.startsWith('521')) cleaned = '52' + cleaned.slice(3);
    const text = buildWelcomeAccessMessage(info);
    return cleaned
      ? `https://wa.me/${cleaned}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  const handleCopyAccessMessage = async (text: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedAccessMsg(true);
      setTimeout(() => setCopiedAccessMsg(false), 2000);
    } catch {}
  };

  // Segmentación y filtros de Usuarios & Accesos
  const [userFilterSegment, setUserFilterSegment] = useState<'ALL' | 'EQUIPO' | 'NOVIOS_VLB' | 'NOVIOS_VIRTUAL'>('ALL');
  const [userSearchQuery, setUserSearchQuery] = useState('');

  // Modal de Upgrade: Novios Virtuales -> Coordinación VLB
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeUser, setUpgradeUser] = useState<any>(null);
  const [upgradeWedding, setUpgradeWedding] = useState<any>(null);
  const [upgradePackage, setUpgradePackage] = useState('Coordinación Viva la Bride');
  const [upgradeCoordinatorId, setUpgradeCoordinatorId] = useState('');
  const [upgradeWhatsapp, setUpgradeWhatsapp] = useState(true);
  const [upgradeLayout, setUpgradeLayout] = useState(true);
  const [upgradeLoading, setUpgradeLoading] = useState(false);
  const [upgradeFeedback, setUpgradeFeedback] = useState<string | null>(null);

  // Admin: Catalogs & Master VLB Templates state
  const [vendorTypes, setVendorTypes] = useState<string[]>([]);
  const [newVendorType, setNewVendorType] = useState('');
  const [meetingPackages, setMeetingPackages] = useState<{ name: string; maxMeetings: number; description: string; includes?: string[] }[]>([]);
  const [newPackage, setNewPackage] = useState({
    name: '',
    maxMeetings: 4,
    isUnlimited: false,
    description: '',
    includesText: ''
  });
  const [editingPkgIdx, setEditingPkgIdx] = useState<number | null>(null);
  const [editingPkgDraft, setEditingPkgDraft] = useState({
    name: '',
    maxMeetings: 4,
    isUnlimited: false,
    description: '',
    includesText: ''
  });
  const [masterChecklist, setMasterChecklist] = useState<{ title: string; category: string; priority: string; responsible?: string; event_type?: string }[]>([]);
  const [selectedTemplateType, setSelectedTemplateType] = useState<'Boda Completa' | 'Boda Civil' | 'Despedida de Soltera' | 'Baby Shower' | 'XV Años' | 'Otros' | 'Requisitos Ceremoniales'>('Boda Completa');
  const [expandedPhases, setExpandedPhases] = useState<Record<string, boolean>>({});
  const [templateSearchQuery, setTemplateSearchQuery] = useState('');
  const [showQuickAddActivity, setShowQuickAddActivity] = useState(false);
  const [allPhasesExpanded, setAllPhasesExpanded] = useState(false);
  const [showTemplateToolsDropdown, setShowTemplateToolsDropdown] = useState(false);
  const [newMasterTask, setNewMasterTask] = useState({
    title: '',
    category: 'Checklist General',
    priority: 'Alta'
  });
  const [editingTaskIdx, setEditingTaskIdx] = useState<number | null>(null);
  const [editingTaskDraft, setEditingTaskDraft] = useState({
    title: '',
    category: 'Checklist General',
    priority: 'Alta'
  });

  const [masterCivilReqs, setMasterCivilReqs] = useState<string[]>([]);
  const [newMasterCivilReq, setNewMasterCivilReq] = useState('');
  const [editingCivilIdx, setEditingCivilIdx] = useState<number | null>(null);
  const [editingCivilText, setEditingCivilText] = useState('');

  const [masterReligiousReqs, setMasterReligiousReqs] = useState<string[]>([]);
  const [newMasterReligiousReq, setNewMasterReligiousReq] = useState('');
  const [editingReligiousIdx, setEditingReligiousIdx] = useState<number | null>(null);
  const [editingReligiousText, setEditingReligiousText] = useState('');

  const [importingExcel, setImportingExcel] = useState(false);
  const [syncingTemplates, setSyncingTemplates] = useState(false);
  const [catalogMsg, setCatalogMsg] = useState('');

  // Admin: Global Audit & Backups state
  const [globalLogs, setGlobalLogs] = useState<AuditLog[]>([]);
  const [backupsList, setBackupsList] = useState<{ filename: string; size: number; created_at: string }[]>([]);
  const [plannerTasks, setPlannerTasks] = useState<any[]>([]);
  const [showCompletedPlannerTasks, setShowCompletedPlannerTasks] = useState(false);
  const [plannerPanelOpen, setPlannerPanelOpen] = useState(false);
  const [collapsedPlannerWeddings, setCollapsedPlannerWeddings] = useState<Record<string, boolean>>({});

  const fetchPlannerTasks = async () => {
    if (!token || (user?.role !== 'ADMINISTRADOR' && user?.role !== 'COORDINADOR')) return;
    try {
      const res = await fetch('/api/admin/planner-tasks', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const d = await res.json();
        setPlannerTasks(d.tasks || []);
      }
    } catch {}
  };

  const handleTogglePlannerTask = async (taskId: string) => {
    if (!token) return;
    setPlannerTasks(prev =>
      prev.map(t =>
        t.id === taskId
          ? { ...t, status: String(t.status || '').toLowerCase().includes('complet') ? 'Pendiente' : 'Completada' }
          : t
      )
    );
    try {
      await fetch(`/api/admin/planner-tasks/${taskId}/toggle`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch {
      fetchPlannerTasks();
    }
  };

  const handleDeletePlannerTask = async (taskId: string) => {
    if (!token) return;
    setPlannerTasks(prev => prev.filter(t => t.id !== taskId));
    try {
      await fetch(`/api/admin/planner-tasks/${taskId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch {
      fetchPlannerTasks();
    }
  };
  const [restoreMsg, setRestoreMsg] = useState('');

  // New wedding / event form
  const [formData, setFormData] = useState({
    event_type: 'Boda Completa',
    name: '',
    partner_1_name: '',
    partner_2_name: '',
    wedding_date: '',
    ceremony_venue: '',
    reception_venue: '',
    ceremony_time: '15:00',
    reception_time: '18:00',
    estimated_guests: '150',
    package_type: 'Integral',
    has_whatsapp_rsvp: false,
    has_layout_2d: false,
    allow_novios_rsvp: null as boolean | null,
    notes: '',
    checklist_option: 'full' as 'full' | 'empty'
  });
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  // Edit wedding / event form
  const [editingWedding, setEditingWedding] = useState<Wedding | null>(null);
  const [editFormData, setEditFormData] = useState({
    event_type: 'Boda Completa',
    name: '',
    partner_1_name: '',
    partner_2_name: '',
    wedding_date: '',
    ceremony_venue: '',
    reception_venue: '',
    ceremony_time: '15:00',
    reception_time: '18:00',
    estimated_guests: '150',
    package_type: 'Integral',
    has_whatsapp_rsvp: false,
    has_layout_2d: false,
    allow_novios_rsvp: null as boolean | null,
    whatsapp_group_url: '',
    status: 'PLANNING',
    notes: ''
  });
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Helper to compute default event name from type and celebrants
  const getAutoEventName = (type: string, p1: string, p2: string) => {
    const cleanP1 = p1.trim();
    const cleanP2 = p2.trim();
    if (type === 'Despedida de Soltera') {
      return cleanP1 ? `Despedida ${cleanP1}` : 'Despedida';
    } else if (type === 'Baby Shower') {
      return cleanP1 ? `Baby Shower ${cleanP1}` : 'Baby Shower';
    } else if (type === 'Bautizo / Primera Comunión') {
      return cleanP1 ? `Bautizo ${cleanP1}` : 'Bautizo';
    } else if (type === 'XV Años / Aniversario') {
      return cleanP1 ? `XV Años ${cleanP1}` : 'XV Años';
    } else if (type === 'Boda Civil') {
      return cleanP1 && cleanP2 ? `Boda Civil ${cleanP1} & ${cleanP2}` : (cleanP1 ? `Boda Civil ${cleanP1}` : 'Boda Civil');
    } else if (type.includes('Boda')) {
      return cleanP1 && cleanP2 ? `${cleanP1} & ${cleanP2}` : (cleanP1 || cleanP2 || '');
    }
    return cleanP1 ? `${type} ${cleanP1}` : type;
  };

  const handleOpenEditModal = (e: React.MouseEvent, w: Wedding) => {
    e.stopPropagation();
    setEditingWedding(w);
    setEditError('');
    setEditFormData({
      event_type: w.event_type || 'Boda Completa',
      name: w.name || '',
      partner_1_name: w.partner_1_name || '',
      partner_2_name: w.partner_2_name || '',
      wedding_date: w.wedding_date ? w.wedding_date.split('T')[0] : '',
      ceremony_venue: w.ceremony_venue || '',
      reception_venue: w.reception_venue || '',
      ceremony_time: w.ceremony_time || '15:00',
      reception_time: w.reception_time || '18:00',
      estimated_guests: String(w.estimated_guests || 0),
      package_type: w.package_type || 'Integral',
      has_whatsapp_rsvp: Boolean(w.has_whatsapp_rsvp),
      has_layout_2d: Boolean(w.has_layout_2d),
      allow_novios_rsvp: w.allow_novios_rsvp !== undefined && w.allow_novios_rsvp !== null ? Boolean(w.allow_novios_rsvp) : null,
      whatsapp_group_url: w.whatsapp_group_url || '',
      status: w.status || 'PLANNING',
      notes: w.notes || ''
    });
  };

  const handleSaveEditWedding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWedding) return;
    setEditError('');
    setSavingEdit(true);

    try {
      const res = await fetch(`/api/weddings/${editingWedding.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          ...editFormData,
          estimated_guests: parseInt(editFormData.estimated_guests, 10) || 0
        })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error al actualizar el evento.');
      }
      setEditingWedding(null);
      await fetchWeddings();
    } catch (err: any) {
      setEditError(err.message || 'Error al guardar los cambios.');
    } finally {
      setSavingEdit(false);
    }
  };

  const fetchWeddings = async () => {
    try {
      const res = await fetch('/api/weddings', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setWeddings(data.weddings || []);
      }
    } catch (err) {
      console.error('Error fetching weddings:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchUsers = async () => {
    if (user?.role !== 'ADMINISTRADOR') return;
    try {
      const res = await fetch('/api/auth/users', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setUsersList(data.users || []);
      }
    } catch {}
  };

  const fetchCatalogs = async () => {
    try {
      const res = await fetch('/api/catalogs', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        const rawTypes: string[] = Array.isArray(data.catalogs?.vendor_types) ? data.catalogs.vendor_types : [];
        const sortedTypes = [...rawTypes].sort((a, b) => {
          const aIsOther = a.toLowerCase() === 'otro' || a.toLowerCase() === 'otros';
          const bIsOther = b.toLowerCase() === 'otro' || b.toLowerCase() === 'otros';
          if (aIsOther && !bIsOther) return 1;
          if (!aIsOther && bIsOther) return -1;
          return a.localeCompare(b, 'es', { sensitivity: 'base' });
        });
        setVendorTypes(sortedTypes);
        setMeetingPackages(data.catalogs?.meeting_packages || []);
        setMasterChecklist(data.catalogs?.master_checklist || []);
        setMasterCivilReqs(data.catalogs?.master_civil_requirements || []);
        setMasterReligiousReqs(data.catalogs?.master_religious_requirements || []);
      }
    } catch {}
  };

  const fetchAuditAndBackups = async () => {
    if (user?.role !== 'ADMINISTRADOR') return;
    try {
      const [audRes, bkpRes] = await Promise.all([
        fetch('/api/admin/audit', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/admin/backups', { headers: { Authorization: `Bearer ${token}` } })
      ]);
      if (audRes.ok) {
        const d = await audRes.json();
        setGlobalLogs(d.logs || []);
      }
      if (bkpRes.ok) {
        const b = await bkpRes.json();
        setBackupsList(b.backups || []);
      }
    } catch {}
  };

  useEffect(() => {
    if (token) {
      fetchWeddings();
      fetchCatalogs();
      fetchPlannerTasks();
      if (user?.role === 'ADMINISTRADOR') {
        fetchUsers();
        fetchAuditAndBackups();
      }
    }
  }, [token, user?.role]);

  const handleCreateWedding = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    setCreating(true);

    try {
      const payload = {
        ...formData,
        populate_checklist: formData.checklist_option === 'full'
      };
      const res = await fetch('/api/weddings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error al crear la boda.');
      }
      setShowCreateModal(false);
      setFormData({
        event_type: 'Boda Completa',
        name: '',
        partner_1_name: '',
        partner_2_name: '',
        wedding_date: '',
        ceremony_venue: '',
        reception_venue: '',
        ceremony_time: '15:00',
        reception_time: '18:00',
        estimated_guests: '150',
        package_type: 'Integral',
        has_whatsapp_rsvp: false,
        has_layout_2d: false,
        allow_novios_rsvp: null,
        notes: '',
        checklist_option: 'full'
      });
      await fetchWeddings();
      await refreshUserData();
    } catch (err: any) {
      setCreateError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteWedding = async (e: React.MouseEvent, w: Wedding) => {
    e.stopPropagation();
    if (!window.confirm(`¿Estás segura de eliminar la boda "${w.name}"? Esta acción borrará todos sus registros.`)) return;
    try {
      const res = await fetch(`/api/weddings/${w.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        await fetchWeddings();
        await refreshUserData();
      }
    } catch {}
  };

  const handleOpenNewUser = () => {
    setEditingUser(null);
    setUserError('');
    setUserForm({
      name: '',
      email: '',
      password: '',
      role: 'COORDINADOR',
      phone: '',
      wedding_id: '',
      assigned_wedding_ids: weddings.map(w => w.id),
      assigned_role: 'Coordinadora Senior',
      salutation: 'AUTO',
      send_welcome_email: true
    });
    setShowUserModal(true);
  };

  const handleOpenEditUser = (u: any) => {
    setEditingUser(u);
    setUserError('');
    setUserForm({
      name: u.name,
      email: u.email,
      password: '',
      role: u.role,
      phone: u.phone || '',
      wedding_id: u.wedding_id || '',
      assigned_wedding_ids: Array.isArray(u.assigned_wedding_ids) ? u.assigned_wedding_ids : [],
      assigned_role: u.assignments?.[0]?.assigned_role || (u.role === 'COORDINADOR' ? 'Coordinadora General' : 'Staff Operativo Día Boda'),
      salutation: u.salutation || 'AUTO',
      send_welcome_email: false
    });
    setShowUserModal(true);
  };

  const handleResendWelcome = async (u: any) => {
    const confirmMsg = `¿Deseas enviar el correo de bienvenida y acceso a ${u.name} (${u.email})?\n\nSe enviará también una copia de respaldo automática a vivalabride.mex@gmail.com.`;
    if (!window.confirm(confirmMsg)) return;

    setSendingWelcomeId(u.id);
    try {
      const res = await fetch(`/api/auth/users/${u.id}/resend-welcome`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({})
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al enviar correo.');
      alert(data.message || 'Correo de bienvenida enviado exitosamente.');
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSendingWelcomeId(null);
    }
  };

  const handleDeleteUser = async (u: any) => {
    if (u.id === user?.id) {
      alert('No puedes eliminar tu propia cuenta activa de Administrador.');
      return;
    }
    if (!window.confirm(`¿Estás segura de eliminar al usuario "${u.name}" (${u.email})?`)) return;
    try {
      const res = await fetch(`/api/auth/users/${u.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Error al eliminar usuario.');
        return;
      }
      await fetchUsers();
      await fetchWeddings();
    } catch {}
  };

  const handleToggleAssignedWedding = (wId: string) => {
    const exists = userForm.assigned_wedding_ids.includes(wId);
    const updated = exists
      ? userForm.assigned_wedding_ids.filter(id => id !== wId)
      : [...userForm.assigned_wedding_ids, wId];
    setUserForm({ ...userForm, assigned_wedding_ids: updated });
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserError('');
    try {
      const url = editingUser ? `/api/auth/users/${editingUser.id}` : '/api/auth/users';
      const method = editingUser ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          ...userForm,
          wedding_id: userForm.role === 'NOVIOS' ? (userForm.wedding_id || null) : null
        })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error al guardar usuario.');
      }
      const savedSnapshot = {
        name: userForm.name,
        email: userForm.email,
        phone: userForm.phone,
        role: userForm.role,
        password: userForm.password ? userForm.password : undefined,
        weddingName:
          userForm.role === 'NOVIOS'
            ? weddings.find(w => w.id === userForm.wedding_id)?.name
            : undefined
      };
      const shouldOfferShare = !editingUser || Boolean(userForm.password);
      setShowUserModal(false);
      await fetchUsers();
      await fetchWeddings();
      if (shouldOfferShare) {
        setCopiedAccessMsg(false);
        setShareAccessData(savedSnapshot);
      }
    } catch (err: any) {
      setUserError(err.message);
    }
  };

  // Helper para categorizar usuarios en los 3 segmentos principales:
  // 1. 'EQUIPO': Administradores, Coordinadoras y Staff
  // 2. 'NOVIOS_VLB': Novios con Coordinación Presencial Viva la Bride
  // 3. 'NOVIOS_VIRTUAL': Novios con Suite Digital / Planner Virtual autónomo
  const getUserCategory = (u: any): 'EQUIPO' | 'NOVIOS_VLB' | 'NOVIOS_VIRTUAL' => {
    if (u.role === 'ADMINISTRADOR' || u.role === 'COORDINADOR' || u.role === 'STAFF') {
      return 'EQUIPO';
    }
    if (u.role === 'NOVIOS') {
      const linkedWedding = weddings.find(w => w.id === u.wedding_id);
      if (linkedWedding && isVirtualWedding(linkedWedding)) {
        return 'NOVIOS_VIRTUAL';
      }
      return 'NOVIOS_VLB';
    }
    return 'NOVIOS_VIRTUAL';
  };

  const handleOpenUpgrade = (u: any) => {
    const w = weddings.find(w => w.id === u.wedding_id);
    if (!w) {
      alert('Este usuario no tiene una boda vinculada. Primero asígnale una boda para upgradear el servicio.');
      return;
    }
    setUpgradeUser(u);
    setUpgradeWedding(w);
    setUpgradePackage(
      w.package_type && !isVirtualWedding(w) ? w.package_type : 'Coordinación Viva la Bride'
    );
    setUpgradeWhatsapp(Boolean(w.has_whatsapp_rsvp));
    setUpgradeLayout(Boolean(w.has_layout_2d));
    setUpgradeCoordinatorId('');
    setShowUpgradeModal(true);
  };

  const handleSaveUpgrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upgradeWedding || !token) return;
    setUpgradeLoading(true);
    try {
      // 1. Actualizar paquete de la boda a Coordinación VLB
      const res = await fetch(`/api/weddings/${upgradeWedding.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          package_type: upgradePackage,
          has_whatsapp_rsvp: upgradeWhatsapp,
          has_layout_2d: upgradeLayout
        })
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Error al actualizar boda.');
      }

      // 2. Asignar coordinadora del equipo si se seleccionó
      if (upgradeCoordinatorId) {
        try {
          await fetch(`/api/weddings/${upgradeWedding.id}/team`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
              user_id: upgradeCoordinatorId,
              assigned_role: 'Coordinadora Principal'
            })
          });
        } catch {}
      }

      await fetchWeddings();
      await fetchUsers();
      setShowUpgradeModal(false);
      setUpgradeFeedback(`¡La boda "${upgradeWedding.name}" ha sido migrada con éxito a Coordinación Viva la Bride!`);
      setTimeout(() => setUpgradeFeedback(null), 6000);
    } catch (err: any) {
      alert(err.message || 'Error al procesar el cambio a Coordinación VLB.');
    } finally {
      setUpgradeLoading(false);
    }
  };

  const handleSwitchToVirtual = async (u: any) => {
    const w = weddings.find(w => w.id === u.wedding_id);
    if (!w) return;
    if (!window.confirm(`¿Deseas cambiar la boda "${w.name}" al plan "Planner Virtual Autónomo"?`)) return;
    try {
      const res = await fetch(`/api/weddings/${w.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          package_type: 'Planner Virtual'
        })
      });
      if (res.ok) {
        await fetchWeddings();
        await fetchUsers();
        setUpgradeFeedback(`La boda "${w.name}" se cambió a Planner Virtual Autónomo.`);
        setTimeout(() => setUpgradeFeedback(null), 5000);
      }
    } catch {}
  };

  const saveCatalogKey = async (key: string, values: any[]) => {
    try {
      const res = await fetch(`/api/catalogs/${key}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ values })
      });
      if (res.ok) {
        setCatalogMsg('Catálogo actualizado y sincronizado en todo LAZO.');
        setTimeout(() => setCatalogMsg(''), 3000);
        await fetchCatalogs();
      }
    } catch {}
  };

  const handleAddVendorType = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVendorType.trim()) return;
    if (vendorTypes.includes(newVendorType.trim())) return;
    const updated = [...vendorTypes, newVendorType.trim()].sort((a, b) => {
      const aIsOther = a.toLowerCase() === 'otro' || a.toLowerCase() === 'otros';
      const bIsOther = b.toLowerCase() === 'otro' || b.toLowerCase() === 'otros';
      if (aIsOther && !bIsOther) return 1;
      if (!aIsOther && bIsOther) return -1;
      return a.localeCompare(b, 'es', { sensitivity: 'base' });
    });
    setVendorTypes(updated);
    setNewVendorType('');
    saveCatalogKey('vendor_types', updated);
  };

  const handleRemoveVendorType = (t: string) => {
    const updated = vendorTypes.filter(x => x !== t);
    setVendorTypes(updated);
    saveCatalogKey('vendor_types', updated);
  };

  const handleAddPackage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPackage.name.trim()) return;
    const includesList = newPackage.includesText
      .split('\n')
      .map(line => line.replace(/^[-•*]\s*/, '').trim())
      .filter(Boolean);
    const parsedMeetings = isNaN(Number(newPackage.maxMeetings)) ? 0 : Math.max(0, Number(newPackage.maxMeetings));
    const maxMtg = newPackage.isUnlimited ? 999 : parsedMeetings;
    const desc = newPackage.description.trim() || (maxMtg >= 999 ? 'Reuniones ilimitadas de planeación' : maxMtg === 0 ? 'Acceso autónomo sin reuniones 1 a 1 incluidas' : `${maxMtg} reuniones de coordinación y avance`);
    const updated = [
      ...meetingPackages,
      {
        name: newPackage.name.trim(),
        maxMeetings: maxMtg,
        description: desc,
        includes: includesList
      }
    ];
    setMeetingPackages(updated);
    setNewPackage({ name: '', maxMeetings: 4, isUnlimited: false, description: '', includesText: '' });
    saveCatalogKey('meeting_packages', updated);
  };

  const handleStartEditPackage = (idx: number) => {
    const pkg = meetingPackages[idx];
    setEditingPkgIdx(idx);
    setEditingPkgDraft({
      name: pkg.name,
      maxMeetings: pkg.maxMeetings >= 999 ? 6 : pkg.maxMeetings,
      isUnlimited: pkg.maxMeetings >= 999,
      description: pkg.description || '',
      includesText: Array.isArray(pkg.includes) ? pkg.includes.join('\n') : ''
    });
  };

  const handleSaveEditPackage = (idx: number) => {
    if (!editingPkgDraft.name.trim()) return;
    const includesList = editingPkgDraft.includesText
      .split('\n')
      .map(line => line.replace(/^[-•*]\s*/, '').trim())
      .filter(Boolean);
    const parsedMeetings = isNaN(Number(editingPkgDraft.maxMeetings)) ? 0 : Math.max(0, Number(editingPkgDraft.maxMeetings));
    const maxMtg = editingPkgDraft.isUnlimited ? 999 : parsedMeetings;
    const desc = editingPkgDraft.description.trim() || (maxMtg >= 999 ? 'Reuniones ilimitadas de planeación' : maxMtg === 0 ? 'Acceso autónomo sin reuniones 1 a 1 incluidas' : `${maxMtg} reuniones de coordinación y avance`);
    const updated = meetingPackages.map((p, i) =>
      i === idx
        ? {
            name: editingPkgDraft.name.trim(),
            maxMeetings: maxMtg,
            description: desc,
            includes: includesList
          }
        : p
    );
    setMeetingPackages(updated);
    setEditingPkgIdx(null);
    saveCatalogKey('meeting_packages', updated);
  };

  const handleRemovePackage = (name: string) => {
    if (!window.confirm(`¿Eliminar el paquete "${name}"?`)) return;
    const updated = meetingPackages.filter(p => p.name !== name);
    setMeetingPackages(updated);
    saveCatalogKey('meeting_packages', updated);
  };

  const getCategoriesForType = (type: string) => {
    switch (type) {
      case 'Boda Civil':
        return ['Trámites y Documentación Civil', '3 - 4 meses', '1 - 2 meses', 'Semana del evento'];
      case 'Despedida de Soltera':
        return ['Concepto y Temática', '2 - 3 meses', '1 mes', 'Semana del evento'];
      case 'Baby Shower':
        return ['Organización y Temática', '1 - 2 meses', 'Semana del evento'];
      case 'XV Años':
        return ['10 - 12 meses', '6 - 8 meses', '3 - 4 meses', '1 - 2 meses', 'Semana del evento'];
      case 'Otros':
        return ['Planeación General', 'Semana del evento'];
      case 'Requisitos Ceremoniales':
        return ['Requisitos de Ceremonia Civil', 'Requisitos de Ceremonia Religiosa'];
      default: // Boda Completa
        return [
          'Checklist General',
          '12 - 16 meses',
          '10 - 11 meses',
          '8 - 9 meses',
          '6 - 7 meses',
          '4 - 5 meses',
          '2 - 3 meses',
          '1 mes',
          '15 días',
          '1 semana'
        ];
    }
  };

  const togglePhase = (phase: string) => {
    setExpandedPhases(prev => ({
      ...prev,
      [phase]: prev[phase] === undefined ? false : !prev[phase]
    }));
  };

  const handleToggleAllPhases = () => {
    const nextState = !allPhasesExpanded;
    setAllPhasesExpanded(nextState);
    const phases = getCategoriesForType(selectedTemplateType);
    const newMap: Record<string, boolean> = {};
    phases.forEach(p => {
      newMap[p] = nextState;
    });
    setExpandedPhases(newMap);
  };

  const templateOptions: {
    key: 'Boda Completa' | 'Boda Civil' | 'Despedida de Soltera' | 'Baby Shower' | 'XV Años' | 'Otros' | 'Requisitos Ceremoniales';
    name: string;
    typeLabel: 'Plantilla' | 'Requisitos';
    desc: string;
  }[] = [
    { key: 'Boda Completa', name: 'Boda Completa', typeLabel: 'Plantilla', desc: 'Cronograma integral estándar para bodas de principio a fin.' },
    { key: 'Boda Civil', name: 'Boda Civil', typeLabel: 'Plantilla', desc: 'Trámites legales, juzgado y celebración íntima.' },
    { key: 'Despedida de Soltera', name: 'Despedida de Soltera', typeLabel: 'Plantilla', desc: 'Organización de despedida formal, brunch o viaje con amigas.' },
    { key: 'Baby Shower', name: 'Baby Shower', typeLabel: 'Plantilla', desc: 'Celebración y bienvenida del bebé con familiares y amigos.' },
    { key: 'XV Años', name: 'XV Años', typeLabel: 'Plantilla', desc: 'Planeación completa de quinceañera: ceremonia, vals y fiesta.' },
    { key: 'Otros', name: 'Otros Eventos', typeLabel: 'Plantilla', desc: 'Bautizos, aniversarios, cumpleaños y eventos corporativos.' },
    { key: 'Requisitos Ceremoniales', name: 'Requisitos Ceremoniales', typeLabel: 'Requisitos', desc: 'Trámites específicos exclusivamente para ceremonias civiles y religiosas.' },
  ];

  const getTemplateCount = (key: string) => {
    if (key === 'Requisitos Ceremoniales') {
      return masterCivilReqs.length + masterReligiousReqs.length;
    }
    return masterChecklist.filter(item => {
      const et = (item.event_type || 'Boda Completa').toLowerCase();
      const target = key.toLowerCase();
      if (target.includes('civil')) return et.includes('civil');
      if (target.includes('despedida')) return et.includes('despedida');
      if (target.includes('baby')) return et.includes('baby');
      if (target.includes('xv') || target.includes('quince')) return et.includes('xv') || et.includes('quince');
      if (target.includes('otro')) return et.includes('otro');
      return !et.includes('civil') && !et.includes('despedida') && !et.includes('baby') && !et.includes('xv') && !et.includes('quince') && !et.includes('otro');
    }).length;
  };

  const handleAddMasterTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMasterTask.title.trim()) return;
    const updated = [
      ...masterChecklist,
      {
        title: newMasterTask.title.trim(),
        category: newMasterTask.category,
        priority: newMasterTask.priority,
        responsible: 'Lazo Studio',
        event_type: selectedTemplateType
      }
    ];
    setMasterChecklist(updated);
    setNewMasterTask({ ...newMasterTask, title: '' });
    saveCatalogKey('master_checklist', updated);
  };

  const handleStartEditMasterTask = (idx: number) => {
    const item = masterChecklist[idx];
    setEditingTaskIdx(idx);
    setEditingTaskDraft({
      title: item.title,
      category: item.category || 'Checklist General',
      priority: item.priority || 'Alta'
    });
  };

  const handleSaveEditMasterTask = (idx: number) => {
    if (!editingTaskDraft.title.trim()) return;
    const updated = masterChecklist.map((item, i) =>
      i === idx
        ? {
            ...item,
            title: editingTaskDraft.title.trim(),
            category: editingTaskDraft.category,
            priority: editingTaskDraft.priority
          }
        : item
    );
    setMasterChecklist(updated);
    setEditingTaskIdx(null);
    saveCatalogKey('master_checklist', updated);
  };

  const handleRemoveMasterTask = async (index: number) => {
    const itemToRemove = masterChecklist[index];
    if (!itemToRemove) return;
    const updated = masterChecklist.filter((_, i) => i !== index);
    setMasterChecklist(updated);

    try {
      const res = await fetch('/api/catalogs/master_checklist/task', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          title: itemToRemove.title,
          category: itemToRemove.category,
          updatedList: updated
        })
      });
      if (res.ok) {
        setCatalogMsg('Actividad eliminada de la plantilla y de los eventos activos.');
        setTimeout(() => setCatalogMsg(''), 3000);
        await fetchCatalogs();
      } else {
        await saveCatalogKey('master_checklist', updated);
      }
    } catch {
      await saveCatalogKey('master_checklist', updated);
    }
  };

  const handleAddMasterCivilReq = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMasterCivilReq.trim()) return;
    const updated = [...masterCivilReqs, newMasterCivilReq.trim()];
    setMasterCivilReqs(updated);
    setNewMasterCivilReq('');
    saveCatalogKey('master_civil_requirements', updated);
  };

  const handleSaveEditCivilReq = (idx: number) => {
    if (!editingCivilText.trim()) return;
    const updated = masterCivilReqs.map((r, i) => (i === idx ? editingCivilText.trim() : r));
    setMasterCivilReqs(updated);
    setEditingCivilIdx(null);
    saveCatalogKey('master_civil_requirements', updated);
  };

  const handleRemoveMasterCivilReq = (index: number) => {
    const updated = masterCivilReqs.filter((_, i) => i !== index);
    setMasterCivilReqs(updated);
    saveCatalogKey('master_civil_requirements', updated);
  };

  const handleAddMasterReligiousReq = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMasterReligiousReq.trim()) return;
    const updated = [...masterReligiousReqs, newMasterReligiousReq.trim()];
    setMasterReligiousReqs(updated);
    setNewMasterReligiousReq('');
    saveCatalogKey('master_religious_requirements', updated);
  };

  const handleSaveEditReligiousReq = (idx: number) => {
    if (!editingReligiousText.trim()) return;
    const updated = masterReligiousReqs.map((r, i) => (i === idx ? editingReligiousText.trim() : r));
    setMasterReligiousReqs(updated);
    setEditingReligiousIdx(null);
    saveCatalogKey('master_religious_requirements', updated);
  };

  const handleRemoveMasterReligiousReq = (index: number) => {
    const updated = masterReligiousReqs.filter((_, i) => i !== index);
    setMasterReligiousReqs(updated);
    saveCatalogKey('master_religious_requirements', updated);
  };

  // Download Excel Template with current Master VLB Templates
  const handleDownloadTemplatesExcel = () => {
    const rows: any[] = [];
    masterChecklist.forEach(item => {
      rows.push({
        MODULO: 'CHECKLIST',
        ETAPA_O_MES: item.category || 'Checklist General',
        ACTIVIDAD_O_REQUISITO: item.title,
        RESPONSABLE: item.responsible || 'Lazo Studio',
        PRIORIDAD: item.priority || 'Alta'
      });
    });
    masterCivilReqs.forEach(req => {
      rows.push({
        MODULO: 'CIVIL',
        ETAPA_O_MES: 'Requisitos Civil',
        ACTIVIDAD_O_REQUISITO: req,
        RESPONSABLE: 'Lazo Studio',
        PRIORIDAD: 'Alta'
      });
    });
    masterReligiousReqs.forEach(req => {
      rows.push({
        MODULO: 'RELIGIOSA',
        ETAPA_O_MES: 'Requisitos Iglesia',
        ACTIVIDAD_O_REQUISITO: req,
        RESPONSABLE: 'Lazo Studio',
        PRIORIDAD: 'Alta'
      });
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 16 },
      { wch: 24 },
      { wch: 60 },
      { wch: 22 },
      { wch: 14 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Plantillas Lazo Studio');
    XLSX.writeFile(wb, 'Plantillas_Maestras_Lazo_Studio.xlsx');
  };

  // Upload Excel file and automatically classify rows to Checklist, Civil, or Religiosa
  const handleUploadTemplatesExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingExcel(true);
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const data = new Uint8Array(evt.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const allRows: any[] = [];

        workbook.SheetNames.forEach(sheetName => {
          const sheet = workbook.Sheets[sheetName];
          const jsonRows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: '' });
          jsonRows.forEach(r => {
            allRows.push({ ...r, _sheet: sheetName });
          });
        });

        const res = await fetch('/api/catalogs/templates/import', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            rows: allRows,
            replaceExisting: false,
            syncToWeddings: true
          })
        });
        const result = await res.json();
        if (res.ok) {
          setCatalogMsg(result.message);
          setTimeout(() => setCatalogMsg(''), 6000);
          await fetchCatalogs();
          await fetchWeddings();
        } else {
          alert(result.error || 'Error al importar Excel de plantillas.');
        }
      } catch (err) {
        alert('Error al leer el archivo Excel.');
      } finally {
        setImportingExcel(false);
        e.target.value = '';
      }
    };
    reader.readAsArrayBuffer(file);
  };

  // Push current Master Templates to all active weddings
  const handleSyncTemplatesToWeddings = async () => {
    setSyncingTemplates(true);
    try {
      const res = await fetch('/api/catalogs/templates/sync', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setCatalogMsg(data.message);
        setTimeout(() => setCatalogMsg(''), 5000);
        await fetchWeddings();
      }
    } catch {} finally {
      setSyncingTemplates(false);
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const res = await fetch('/api/admin/backup', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `lazo_vlb_backup_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        window.URL.revokeObjectURL(url);
        await fetchAuditAndBackups();
      }
    } catch {}
  };

  const handleRestoreBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!confirm('¿Estás segura de restaurar este respaldo? Reemplazará el estado actual de la base de datos con el contenido del archivo.')) {
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const json = JSON.parse(reader.result as string);
        const res = await fetch('/api/admin/restore', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify(json)
        });
        const data = await res.json();
        if (res.ok) {
          setRestoreMsg(data.message);
          await fetchWeddings();
          await fetchUsers();
          await fetchCatalogs();
          await fetchAuditAndBackups();
        } else {
          alert(data.error || 'Error al restaurar respaldo.');
        }
      } catch {
        alert('El archivo seleccionado no es un respaldo JSON válido de LAZO.');
      }
    };
    reader.readAsText(file);
  };

  const formatWeddingCountdown = (dateStr: string) => {
    if (!dateStr) return 'Fecha por definir';
    const parts = dateStr.split('-');
    let target: Date;
    if (parts.length === 3) {
      target = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    } else {
      target = new Date(dateStr);
    }
    const now = new Date();
    target.setHours(0, 0, 0, 0);
    now.setHours(0, 0, 0, 0);
    const diffDays = Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const formattedDate = `${target.getDate()} ${months[target.getMonth()]} ${target.getFullYear()}`;

    if (diffDays > 0) return `Faltan ${diffDays} días · ${formattedDate}`;
    if (diffDays === 0) return `¡Hoy es la boda! · ${formattedDate}`;
    return `Realizada · ${formattedDate}`;
  };

  const toTitleCase = (str: string) => {
    if (!str) return '';
    return str
      .toLowerCase()
      .split(' ')
      .map(w => (w === '&' || w === 'y' ? '&' : w.charAt(0).toUpperCase() + w.slice(1)))
      .join(' ');
  };

  const renderCoupleNames = (w: Wedding) => {
    const rawName = (w.name || '').trim();
    const eventType = (w.event_type || '').toLowerCase();
    const p1Raw = (w.partner_1_name || '').trim();
    const p2Raw = (w.partner_2_name || '').trim();

    let line1 = '';
    let line2 = '';
    let hasAmpersand = false;

    const clean = (s: string) => toTitleCase(s.trim());

    // 1. Si contiene '&' o ' y ' (ej. "Sofía & Alejandro", "Boda Civil Dani & Carlos")
    if (rawName.includes('&') || rawName.includes(' y ')) {
      const isAmp = rawName.includes('&');
      const delimiter = isAmp ? '&' : ' y ';
      const parts = rawName.split(delimiter);
      line1 = clean(parts[0]);
      line2 = clean(parts.slice(1).join(delimiter));
      hasAmpersand = true;
    }
    // 2. Si ambos contrayentes están registrados y el nombre no los separa
    else if (p1Raw && p2Raw) {
      line1 = clean(p1Raw);
      line2 = clean(p2Raw);
      hasAmpersand = true;
    }
    // 3. Despedida de Soltera
    else if (eventType.includes('despedida') || rawName.toLowerCase().startsWith('despedida')) {
      line1 = 'Despedida';
      let rest = rawName.replace(/^despedida(\s+de\s+soltera|\s+de|\s+)?/i, '').trim();
      if (!rest) rest = p1Raw || 'Soltera';
      line2 = clean(rest);
    }
    // 4. Baby Shower
    else if (eventType.includes('baby') || rawName.toLowerCase().startsWith('baby')) {
      line1 = 'Baby Shower';
      let rest = rawName.replace(/^baby\s*shower(\s+de|\s+)?/i, '').trim();
      if (!rest) rest = p1Raw || 'Bebé';
      line2 = clean(rest);
    }
    // 5. Bautizo / Primera Comunión
    else if (eventType.includes('bautizo') || rawName.toLowerCase().startsWith('bautizo')) {
      line1 = 'Bautizo';
      let rest = rawName.replace(/^bautizo(\s+de|\s+)?/i, '').trim();
      if (!rest) rest = p1Raw || 'Celebración';
      line2 = clean(rest);
    }
    else if (eventType.includes('comuni') || rawName.toLowerCase().startsWith('comuni') || rawName.toLowerCase().startsWith('primera com')) {
      line1 = 'Primera Comunión';
      let rest = rawName.replace(/^(primera\s+comuni[oó]n|comuni[oó]n)(\s+de|\s+)?/i, '').trim();
      if (!rest) rest = p1Raw || 'Celebración';
      line2 = clean(rest);
    }
    // 6. XV Años / Aniversario
    else if (eventType.includes('xv') || rawName.toLowerCase().startsWith('xv') || rawName.toLowerCase().startsWith('mis xv')) {
      line1 = 'XV Años';
      let rest = rawName.replace(/^(xv\s+a[nñ]os|mis\s+xv)(\s+de|\s+)?/i, '').trim();
      if (!rest) rest = p1Raw || 'Quinceañera';
      line2 = clean(rest);
    }
    else if (eventType.includes('aniversario') || rawName.toLowerCase().startsWith('aniversario')) {
      line1 = 'Aniversario';
      let rest = rawName.replace(/^aniversario(\s+de|\s+)?/i, '').trim();
      if (!rest) rest = p1Raw || 'Celebración';
      line2 = clean(rest);
    }
    // 7. Boda Civil sin ampersand
    else if (eventType.includes('civil') || rawName.toLowerCase().startsWith('boda civil')) {
      line1 = 'Boda Civil';
      let rest = rawName.replace(/^boda\s+civil(\s+de|\s+)?/i, '').trim();
      if (!rest) rest = p1Raw || 'Civil';
      line2 = clean(rest);
    }
    // 8. Cualquier nombre con múltiples palabras
    else if (rawName.includes(' ')) {
      const words = rawName.split(' ');
      line1 = clean(words[0]);
      line2 = clean(words.slice(1).join(' '));
    }
    // 9. Nombre único
    else {
      line1 = clean(rawName || p1Raw || 'Evento');
      line2 = clean(p1Raw && p1Raw !== rawName ? p1Raw : (w.event_type || 'Exclusivo'));
    }

    return (
      <>
        <div className="text-[#4E3841] break-words">{line1}</div>
        <div className="text-[#A86B60] break-words">
          {hasAmpersand && <span className="italic text-[#C48B81] mr-1.5">&</span>}
          {line2}
        </div>
      </>
    );
  };

  const userName = user?.name ? user.name.split(' ')[0] : 'Equipo';
  const unreadCount = Array.isArray(notifications) ? notifications.filter(n => !n.read).length : 0;

  const handleMarkAsRead = async (id: string) => {
    try {
      await fetch(`/api/notifications/${id}/read`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (refreshNotifications) await refreshNotifications();
    } catch {}
  };

  const sidebarNavItems = [
    { id: 'calendario', label: 'Calendario General', icon: Calendar },
    { id: 'whatsapp', label: 'WhatsApp Hub', icon: MessageSquare },
    ...(user?.role === 'ADMINISTRADOR'
      ? [
          { id: 'plantillas', label: 'Plantillas', icon: FileText },
          { id: 'catalogos', label: 'Catálogos', icon: LayoutGrid },
          { id: 'usuarios', label: 'Usuarios & Accesos', icon: Users },
          { id: 'ajustes', label: 'Ajustes', icon: Settings },
        ]
      : []),
  ];

  const isVirtualWedding = (w: Wedding) =>
    Boolean(
      w.package_type &&
      (w.package_type.toLowerCase().includes('virtual') || w.package_type.toLowerCase().includes('autónomo'))
    );

  const isPastGracePeriod = (w: Wedding) => {
    if (!w.wedding_date) return false;
    const match = String(w.wedding_date).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return false;
    const eventDate = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (isNaN(eventDate.getTime())) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diffDays = Math.floor((today.getTime() - eventDate.getTime()) / (1000 * 60 * 60 * 24));
    return diffDays > 7;
  };

  const isArchivedWedding = (w: Wedding) =>
    w.status === 'ARCHIVED' || w.status === 'CANCELLED' || w.status === 'COMPLETED' || isPastGracePeriod(w);

  const activeWeddings = weddings.filter(w => !isArchivedWedding(w));
  const archivedWeddings = weddings.filter(w => isArchivedWedding(w));

  const countVirtual = activeWeddings.filter(isVirtualWedding).length;
  const countCoordination = activeWeddings.filter(w => !isVirtualWedding(w)).length;
  const countArchived = archivedWeddings.length;

  const countBodas = activeWeddings.filter(w => !w.event_type || w.event_type.toLowerCase().includes('boda')).length;
  const countDespedidas = activeWeddings.filter(w => w.event_type?.toLowerCase().includes('despedida')).length;
  const countBabyShowers = activeWeddings.filter(w => w.event_type?.toLowerCase().includes('baby')).length;
  const countOtros = activeWeddings.filter(w => {
    const t = (w.event_type || '').toLowerCase();
    return t && !t.includes('boda') && !t.includes('despedida') && !t.includes('baby');
  }).length;

  const baseWeddings = serviceTierFilter === 'ARCHIVED' ? archivedWeddings : activeWeddings;

  const filteredWeddings = baseWeddings.filter(w => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (w.name && w.name.toLowerCase().includes(q)) ||
      (w.event_type && w.event_type.toLowerCase().includes(q)) ||
      (w.partner_1_name && w.partner_1_name.toLowerCase().includes(q)) ||
      (w.partner_2_name && w.partner_2_name.toLowerCase().includes(q)) ||
      (w.ceremony_venue && w.ceremony_venue.toLowerCase().includes(q)) ||
      (w.reception_venue && w.reception_venue.toLowerCase().includes(q)) ||
      (w.wedding_date && w.wedding_date.includes(q));

    let matchesCategory = true;
    const type = (w.event_type || 'Boda Completa').toLowerCase();
    if (categoryFilter === 'BODAS') {
      matchesCategory = type.includes('boda');
    } else if (categoryFilter === 'DESPEDIDAS') {
      matchesCategory = type.includes('despedida');
    } else if (categoryFilter === 'BABY_SHOWER') {
      matchesCategory = type.includes('baby');
    } else if (categoryFilter === 'OTROS') {
      matchesCategory = !type.includes('boda') && !type.includes('despedida') && !type.includes('baby');
    }

    let matchesServiceTier = true;
    if (serviceTierFilter === 'COORDINACION') {
      matchesServiceTier = !isVirtualWedding(w);
    } else if (serviceTierFilter === 'VIRTUAL') {
      matchesServiceTier = isVirtualWedding(w);
    }

    return matchesSearch && matchesCategory && matchesServiceTier;
  });

  const handleReactivateWedding = async (e: React.MouseEvent, w: Wedding) => {
    e.stopPropagation();
    if (!confirm(`¿Deseas reactivar el evento "${w.name}" y moverlo a la lista de eventos activos?`)) return;
    try {
      const res = await fetch(`/api/weddings/${w.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ status: 'PLANNING' })
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Error al reactivar evento.');
      }
      await fetchWeddings();
    } catch (err: any) {
      alert(err.message || 'Error al reactivar evento.');
    }
  };

  const getCategoryLabel = () => {
    switch (categoryFilter) {
      case 'BODAS':
        return { label: 'Bodas', count: countBodas };
      case 'DESPEDIDAS':
        return { label: 'Despedidas de Soltera', count: countDespedidas };
      case 'BABY_SHOWER':
        return { label: 'Baby Showers', count: countBabyShowers };
      case 'OTROS':
        return { label: 'Otros Eventos', count: countOtros };
      default:
        return { label: 'Todos los eventos', count: activeWeddings.length };
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      if (sidebarOpen) {
        document.body.style.overflow = 'hidden';
      } else {
        document.body.style.overflow = '';
      }
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [sidebarOpen]);

  return (
    <div className="min-h-screen bg-[#FAF7F6] flex flex-col md:flex-row text-[#4E3841] max-w-full overflow-x-hidden">
      {/* Mobile Backdrop Overlay for GeneralDashboard */}
      {sidebarOpen && (
        <div
          onClick={handleToggleSidebar}
          className="fixed inset-0 bg-[#8F606A]/40 z-40 backdrop-blur-xs md:hidden transition-opacity duration-300"
        />
      )}

      {/* 1. Sidebar Izquierdo Fijo/Acoplado — Sigue la pantalla y nunca se corta al hacer scroll */}
      <aside
        className={`shrink-0 bg-[#FAF7F6] border-r border-[#ECE2E4] flex flex-col transition-all duration-300 ${
          // Mobile: drawer
          `fixed top-0 bottom-0 left-0 w-80 max-w-[85vw] h-full shadow-2xl z-50 md:shadow-none md:fixed md:top-0 md:bottom-0 md:left-0 md:h-screen md:z-30 ${
            sidebarOpen
              ? 'translate-x-0 opacity-100'
              : '-translate-x-full opacity-0 pointer-events-none md:translate-x-0 md:opacity-100 md:pointer-events-auto'
          } ` +
          // Desktop:
          (sidebarOpen ? 'md:w-64 lg:w-72 p-6' : 'md:w-16 lg:w-[4.25rem] p-2.5')
        }`}
      >
        <div className={`mb-6 flex flex-col transition-all ${sidebarOpen ? 'px-2' : 'items-center gap-2.5'}`}>
          {sidebarOpen ? (
            <div className="w-full flex items-center justify-between">
              <div
                onClick={() => setActiveTab('weddings')}
                className="flex items-center space-x-2 cursor-pointer"
                title="Ir a Eventos · LAZO Studio"
              >
                <img
                  src="/lazo-logo.png"
                  alt="LAZO — Studio Planning"
                  className="h-9 sm:h-11 w-auto object-contain select-none"
                />
              </div>
              <button
                onClick={handleToggleSidebar}
                aria-label="Contraer menú lateral"
                className="p-1.5 text-[#8C767E] hover:text-[#4E3841] hover:bg-[#F2ECE7] rounded-xl transition cursor-pointer"
                title="Contraer menú lateral (⌘B)"
              >
                <PanelLeftClose className="w-5 h-5 text-[#C48B81] hidden md:block" />
                <X className="w-5 h-5 text-[#C48B81] md:hidden" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2.5 w-full">
              <div
                onClick={() => setActiveTab('weddings')}
                className="cursor-pointer flex items-center justify-center p-1 rounded-xl hover:bg-[#F2ECE7] transition"
                title="Ir a Eventos · LAZO Studio"
              >
                <img
                  src="/lazo-logo.png"
                  alt="LAZO — Studio Planning"
                  className="h-6 sm:h-7 w-auto max-w-[46px] object-contain select-none"
                />
              </div>
              <button
                onClick={handleToggleSidebar}
                aria-label="Expandir menú lateral"
                className="p-2 text-[#8C767E] hover:text-[#C48B81] hover:bg-[#F2ECE7] rounded-xl transition cursor-pointer"
                title="Expandir menú lateral (⌘B)"
              >
                <PanelLeft className="w-5 h-5 text-[#C48B81]" />
              </button>
            </div>
          )}
        </div>

        <nav className={`space-y-1.5 flex-1 ${!sidebarOpen ? 'flex flex-col items-center' : ''}`}>
          {sidebarNavItems.map(item => {
            const Icon = item.icon;
            const active = activeTab === item.id || (item.id === 'usuarios' && activeTab === 'equipo');
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id as any);
                  if (item.id === 'usuarios' || item.id === 'equipo' || item.id === 'ajustes') {
                    fetchAuditAndBackups();
                  }
                  if (typeof window !== 'undefined' && window.innerWidth < 768) {
                    setSidebarOpen(false);
                  }
                }}
                title={item.label}
                className={`flex items-center transition-all cursor-pointer ${
                  sidebarOpen
                    ? 'w-full space-x-3.5 px-4 py-3 rounded-2xl text-sm'
                    : 'w-10 h-10 justify-center rounded-xl p-2.5'
                } ${
                  active
                    ? 'bg-[#F7EDEB] text-[#C48B81] font-semibold shadow-xs'
                    : 'text-[#8C767E] hover:bg-[#F2ECE7] hover:text-[#4E3841] font-medium'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#C48B81]' : 'text-[#8C767E]'}`} />
                {sidebarOpen && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className={`pt-4 border-t border-[#ECE2E4] flex items-center text-xs text-[#8C767E] transition-all ${
          sidebarOpen ? 'px-3 justify-between' : 'justify-center p-2'
        }`}>
          {sidebarOpen && <span>Lazo Studio · Planning</span>}
          <span className="w-2 h-2 rounded-full bg-[#6E8C70]" title="Sistema Activo" />
        </div>
      </aside>

      {/* 2. Área Principal de Contenido — Adaptada al sidebar fijo */}
      <main className={`flex-1 min-w-0 max-w-full overflow-x-hidden p-3.5 sm:p-8 lg:p-10 overflow-y-auto transition-all duration-300 ${
        sidebarOpen ? 'md:ml-64 lg:ml-72' : 'md:ml-16 lg:ml-[4.25rem]'
      }`}>
        {/* Barra Superior Móvil: Siempre visible en móvil con Logo, Menú, Notificaciones y Perfil */}
        <div className="flex md:hidden items-center justify-between gap-3 pb-3 mb-5 border-b border-[#ECE2E4]">
          <div className="flex items-center space-x-2.5">
            <button
              onClick={handleToggleSidebar}
              aria-label="Abrir menú"
              className="p-2 rounded-xl border border-[#ECE2E4] bg-[#FFFFFF] hover:bg-[#F2ECE7] text-[#4E3841] transition shadow-2xs cursor-pointer shrink-0"
              title="Menú"
            >
              <PanelLeft className="w-5 h-5 text-[#C48B81]" />
            </button>
            <div
              onClick={() => setActiveTab('weddings')}
              className="flex items-center cursor-pointer"
              title="LAZO Studio"
            >
              <img
                src="/lazo-logo.png"
                alt="LAZO"
                className="h-7 w-auto object-contain select-none"
              />
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {/* Switcher Móvil: Lazo ⇄ VLB (EXCLUSIVO ADMINISTRADOR) */}
            {user?.role === 'ADMINISTRADOR' && (
              <div className="flex items-center bg-[#F3EDE6] p-0.5 rounded-full border border-[#EAE3DA] shadow-2xs shrink-0">
                <button
                  onClick={() => {
                    setActiveTab('weddings');
                    setActiveModule('lazo');
                  }}
                  className={`px-2 py-1 rounded-full text-[11px] font-semibold transition ${
                    activeTab !== 'vlb' ? 'bg-[#FFFFFF] text-[#4E3841] shadow-xs' : 'text-[#8C767E]'
                  }`}
                >
                  Lazo
                </button>
                <button
                  onClick={() => {
                    setActiveTab('vlb');
                    setActiveModule('vlb');
                  }}
                  className={`px-2 py-1 rounded-full text-[11px] font-semibold transition ${
                    activeTab === 'vlb' ? 'bg-[#9C665C] text-[#FFFFFF] shadow-xs' : 'text-[#8C767E]'
                  }`}
                >
                  VLB
                </button>
              </div>
            )}

            {/* Campana de Notificaciones Móvil */}
            <div className="relative">
              <button
                onClick={() => setShowNotifMenu(!showNotifMenu)}
                className="p-2 text-[#8C767E] hover:text-[#4E3841] hover:bg-[#F2ECE7] rounded-full transition cursor-pointer relative"
                title="Notificaciones"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#C48B81]" />
                )}
              </button>

              {showNotifMenu && (
                <div className="absolute right-0 mt-2 w-72 bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#ECE2E4] py-2 z-50">
                  <div className="px-4 py-2.5 border-b border-[#F2ECE7] flex items-center justify-between">
                    <span className="font-serif text-base font-semibold text-[#4E3841]">Notificaciones</span>
                    {unreadCount > 0 && (
                      <span className="text-xs bg-[#F7EDEB] text-[#A86B60] px-2.5 py-0.5 rounded-full font-medium">
                        {unreadCount} nuevas
                      </span>
                    )}
                  </div>

                  {/* Banner de Activación de Notificaciones de Escritorio (Web Push) */}
                  {browserPermission === 'default' && (
                    <div className="mx-3 my-2 p-2.5 bg-gradient-to-r from-[#FAF6F2] to-[#FBF4F3] border border-[#EAD2D0] rounded-xl flex items-center justify-between gap-2 shadow-2xs">
                      <div className="flex items-center space-x-2 min-w-0">
                        <div className="p-1.5 bg-[#C83460]/10 text-[#C83460] rounded-lg shrink-0">
                          <BellRing className="w-3.5 h-3.5 text-[#C83460]" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-[#4E3841] truncate">
                            Alertas en tu pantalla
                          </div>
                          <div className="text-[9px] text-[#8C767E] leading-tight">
                            Avisos al firmar o confirmar
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          const perm = await requestBrowserNotificationPermission();
                          setBrowserPermission(perm);
                        }}
                        className="px-2 py-1 bg-[#C83460] hover:bg-[#a6264d] text-white text-[10px] font-bold rounded-lg transition shadow-2xs shrink-0 cursor-pointer"
                      >
                        Activar
                      </button>
                    </div>
                  )}

                  {browserPermission === 'granted' && (
                    <div className="px-3 py-1.5 bg-[#F0FDF4] border-b border-[#DCFCE7] flex items-center justify-between text-[10px] text-[#166534]">
                      <span className="flex items-center gap-1 font-medium">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A] animate-pulse" />
                        Alertas activas
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          sendBrowserNotification('¡Prueba de Notificación Lazo Studio! ✨', {
                            body: 'Tus alertas en pantalla están funcionando al 100%. Te avisaremos aquí en tiempo real.',
                            tag: 'lazo-test-notif'
                          });
                        }}
                        className="font-semibold text-[#C83460] hover:underline cursor-pointer"
                      >
                        Probar alerta
                      </button>
                    </div>
                  )}

                  {browserPermission === 'denied' && (
                    <div className="px-3 py-1.5 bg-[#FFFBEB] border-b border-[#FEF3C7] text-[10px] text-[#92400E]">
                      ⚠️ Notificaciones bloqueadas en navegador. Habilítalas en el candado 🔒.
                    </div>
                  )}
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#F2ECE7]">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-center text-xs text-[#8C767E]">
                        No hay notificaciones pendientes.
                      </div>
                    ) : (
                      notifications.map(n => (
                        <div
                          key={n.id}
                          onClick={() => handleMarkAsRead(n.id)}
                          className={`p-3 text-xs cursor-pointer hover:bg-[#FAF7F6] transition ${!n.read ? 'bg-[#F7EDEB]/50' : ''}`}
                        >
                          <div className="font-semibold text-[#4E3841] mb-0.5">{n.title}</div>
                          <div className="text-[11px] text-[#8C767E] leading-snug">{n.message}</div>
                          <div className="text-[10px] text-[#8C767E] mt-1">{new Date(n.created_at).toLocaleDateString()}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Avatar circular con punto de estado */}
            <div
              onClick={() => setShowProfileModal(true)}
              className="relative cursor-pointer group"
              title={`Mi Perfil · ${user?.name || ''}`}
            >
              {user?.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt={user?.name}
                  className="w-8 h-8 rounded-full object-cover border border-[#CCDACC] shadow-2xs"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-[#F7EDEB] text-[#A86B60] font-serif font-bold text-xs flex items-center justify-center border border-[#ECD9D5]">
                  {userName.charAt(0)}
                </div>
              )}
              <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#6E8C70] border-2 border-[#FAF8F5]" />
            </div>

            {/* Salir */}
            <button
              onClick={logout}
              title="Cerrar sesión"
              className="p-2 text-[#8C767E] hover:text-[#4E3841] hover:bg-[#F2ECE7] rounded-full transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* PESTAÑA PRINCIPAL: BODAS */}
        {activeTab === 'weddings' && (
          <div>
            {/* Cabecera Editorial */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
              <div>
                <span className="text-[10px] uppercase tracking-[0.22em] font-semibold text-[#8C767E] block mb-1">
                  Estudio de Planeación · Temporada 2026–2027
                </span>
                <h1 className="font-editorial text-3xl sm:text-4xl font-normal text-[#4E3841] tracking-tight">
                  Hola, {userName}
                </h1>
              </div>

              {/* Switcher Plataforma & Botón de Agregar Evento */}
              <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                {user?.role === 'ADMINISTRADOR' && (
                  <div className="hidden md:flex items-center bg-[#F3EDE6] p-1 rounded-full border border-[#EAE3DA] shadow-2xs shrink-0">
                    <button
                      onClick={() => {
                        setActiveTab('weddings');
                        setActiveModule('lazo');
                      }}
                      className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                        activeTab !== 'vlb'
                          ? 'bg-[#FFFFFF] text-[#4E3841] shadow-xs'
                          : 'text-[#8C767E] hover:text-[#4E3841]'
                      }`}
                      title="Módulo de Bodas, Invitados y Logística"
                    >
                      <Heart className="w-3.5 h-3.5 text-[#C48B81]" />
                      <span className="hidden sm:inline">Lazo Planning</span>
                      <span className="sm:hidden">Lazo</span>
                    </button>
                    <button
                      onClick={() => {
                        setActiveTab('vlb');
                        setActiveModule('vlb');
                      }}
                      className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                        activeTab === 'vlb'
                          ? 'bg-[#9C665C] text-[#FFFFFF] shadow-xs'
                          : 'text-[#8C767E] hover:text-[#4E3841]'
                      }`}
                      title="Papelería Social & Stands de Bienvenida"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#CCDACC]" />
                      <span className="hidden sm:inline">Viva la Bride</span>
                      <span className="sm:hidden">VLB</span>
                    </button>
                  </div>
                )}

                <button
                  onClick={() => setShowCreateModal(true)}
                  className="w-full sm:w-auto inline-flex items-center justify-center bg-[#8F606A] hover:bg-[#7B505A] text-[#FFFFFF] px-6 py-2.5 rounded-full text-sm font-semibold shadow-xs hover:shadow-md hover:shadow-[#8F606A]/20 transition cursor-pointer"
                >
                  <span>Agregar evento</span>
                </button>

                {/* Controles de perfil y notificaciones visibles SOLO en escritorio */}
                <div className="hidden md:flex items-center space-x-3.5">
                  <div
                    onClick={() => setShowProfileModal(true)}
                    className="relative cursor-pointer group"
                    title={`Mi Perfil · ${user?.name || ''}`}
                  >
                    {user?.avatar_url ? (
                      <img
                        src={user.avatar_url}
                        alt={user?.name}
                        className="w-10 h-10 rounded-full object-cover border border-[#CCDACC] shadow-2xs group-hover:ring-2 group-hover:ring-[#C48B81] transition"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-[#F7EDEB] text-[#A86B60] font-serif font-bold text-base flex items-center justify-center border border-[#ECD9D5] shadow-2xs group-hover:ring-2 group-hover:ring-[#C48B81] transition">
                        {userName.charAt(0)}
                      </div>
                    )}
                    <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#6E8C70] border-2 border-[#FAF8F5]" title="En línea" />
                  </div>

                  {/* Botón rápido en barra superior para activar alertas de escritorio */}
                  {browserPermission === 'default' && (
                    <button
                      type="button"
                      onClick={async () => {
                        const perm = await requestBrowserNotificationPermission();
                        setBrowserPermission(perm);
                      }}
                      className="hidden md:inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#FBEFF2] hover:bg-[#F7E2E7] text-[#C83460] border border-[#F2D2DA] transition shadow-2xs cursor-pointer"
                      title="Activar notificaciones de escritorio en tu pantalla"
                    >
                      <BellRing className="w-3.5 h-3.5 text-[#C83460] animate-bounce" />
                      <span>Activar Notificaciones</span>
                    </button>
                  )}

                  {/* Campana de Notificaciones Escritorio */}
                  <div className="relative">
                    <button
                      onClick={() => setShowNotifMenu(!showNotifMenu)}
                      className="p-2.5 text-[#8C767E] hover:text-[#4E3841] hover:bg-[#F2ECE7] rounded-full transition cursor-pointer relative"
                      title="Notificaciones"
                    >
                      <Bell className="w-5 h-5" />
                      {unreadCount > 0 && (
                        <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#C48B81]" />
                      )}
                    </button>

                    {showNotifMenu && (
                      <div className="absolute right-0 mt-2 w-80 bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#ECE2E4] py-2 z-50">
                        <div className="px-4 py-2.5 border-b border-[#F2ECE7] flex items-center justify-between">
                          <span className="font-serif text-lg font-semibold text-[#4E3841]">Notificaciones</span>
                          {unreadCount > 0 && (
                            <span className="text-xs bg-[#F7EDEB] text-[#A86B60] px-2.5 py-0.5 rounded-full font-medium">
                              {unreadCount} nuevas
                            </span>
                          )}
                        </div>

                        {/* Banner de Activación de Notificaciones de Escritorio (Web Push) */}
                        {browserPermission === 'default' && (
                          <div className="mx-3 my-2 p-3 bg-gradient-to-r from-[#FAF6F2] to-[#FBF4F3] border border-[#EAD2D0] rounded-xl flex items-center justify-between gap-2 shadow-2xs">
                            <div className="flex items-center space-x-2.5 min-w-0">
                              <div className="p-2 bg-[#C83460]/10 text-[#C83460] rounded-lg shrink-0">
                                <BellRing className="w-4 h-4 text-[#C83460]" />
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-[#4E3841] truncate">
                                  Alertas en tu pantalla
                                </div>
                                <div className="text-[10px] text-[#8C767E] leading-tight">
                                  Recibe avisos al firmar contratos o confirmar invitados
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={async (e) => {
                                e.stopPropagation();
                                const perm = await requestBrowserNotificationPermission();
                                setBrowserPermission(perm);
                              }}
                              className="px-2.5 py-1.5 bg-[#C83460] hover:bg-[#a6264d] text-white text-[11px] font-bold rounded-lg transition shadow-2xs shrink-0 cursor-pointer"
                            >
                              Activar
                            </button>
                          </div>
                        )}

                        {browserPermission === 'granted' && (
                          <div className="px-4 py-1.5 bg-[#F0FDF4] border-b border-[#DCFCE7] flex items-center justify-between text-[11px] text-[#166534]">
                            <span className="flex items-center gap-1 font-medium">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A] animate-pulse" />
                              Alertas de escritorio activas
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                sendBrowserNotification('¡Prueba de Notificación Lazo Studio! ✨', {
                                  body: 'Tus alertas en pantalla están funcionando al 100%. Te avisaremos aquí en tiempo real.',
                                  tag: 'lazo-test-notif'
                                });
                              }}
                              className="text-[10px] font-semibold text-[#C83460] hover:underline cursor-pointer"
                            >
                              Probar alerta
                            </button>
                          </div>
                        )}

                        {browserPermission === 'denied' && (
                          <div className="px-4 py-1.5 bg-[#FFFBEB] border-b border-[#FEF3C7] text-[10px] text-[#92400E]">
                            ⚠️ Notificaciones bloqueadas en tu navegador. Puedes habilitarlas en el candado 🔒 de la barra de direcciones.
                          </div>
                        )}
                        <div className="max-h-72 overflow-y-auto divide-y divide-[#F2ECE7]">
                          {notifications.length === 0 ? (
                            <div className="p-5 text-center text-sm text-[#8C767E]">
                              No hay notificaciones pendientes.
                            </div>
                          ) : (
                            notifications.map(n => (
                              <div
                                key={n.id}
                                onClick={() => handleMarkAsRead(n.id)}
                                className={`p-3.5 text-sm cursor-pointer hover:bg-[#FAF7F6] transition ${!n.read ? 'bg-[#F7EDEB]/50' : ''}`}
                              >
                                <div className="font-semibold text-[#4E3841] mb-0.5">{n.title}</div>
                                <div className="text-xs text-[#8C767E] leading-snug">{n.message}</div>
                                <div className="text-xs text-[#8C767E] mt-1">{new Date(n.created_at).toLocaleDateString()}</div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Salir */}
                  <button
                    onClick={logout}
                    title="Cerrar sesión"
                    className="p-2.5 text-[#8C767E] hover:text-[#4E3841] hover:bg-[#F2ECE7] rounded-full transition cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Franja Ejecutiva: Próximo Evento + KPIs del Estudio */}
            {!loading && activeWeddings.length > 0 && (() => {
              const todayStr = new Date().toISOString().split('T')[0];
              const upcomingSorted = [...activeWeddings]
                .filter(w => w.wedding_date && w.wedding_date >= todayStr)
                .sort((a, b) => (a.wedding_date || '').localeCompare(b.wedding_date || ''));
              const nextEvent = upcomingSorted[0] || activeWeddings[0];
              const virtualProCount = activeWeddings.filter(
                w => isVirtualWedding(w) && (Boolean(w.has_whatsapp_rsvp) || Boolean(w.has_layout_2d))
              ).length;

              return (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                  {/* Próximo Evento — Luminoso en Higo Suave (cero negro) */}
                  <button
                    type="button"
                    onClick={() => setCurrentWedding(nextEvent)}
                    className="md:col-span-1 text-left bg-[#F2E8EA] text-[#4E3841] rounded-3xl p-5 border border-[#E3D1D5] shadow-2xs hover:bg-[#ECE0E3] hover:border-[#D9C2C7] transition cursor-pointer flex flex-col justify-between group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] uppercase tracking-[0.18em] font-semibold text-[#855C65]">
                        Próximo Evento
                      </span>
                      <ArrowRight className="w-4 h-4 text-[#C48B81] transition-transform group-hover:translate-x-1" />
                    </div>
                    <div className="mt-2">
                      <div className="font-editorial text-2xl text-[#4E3841] leading-snug">
                        {nextEvent.name}
                      </div>
                      <div className="text-xs text-[#855C65] mt-1 font-normal">
                        {formatWeddingCountdown(nextEvent.wedding_date)}
                      </div>
                    </div>
                  </button>

                  {/* Coordinación VLB */}
                  <button
                    type="button"
                    onClick={() => setServiceTierFilter('COORDINACION')}
                    className="text-left bg-white rounded-3xl p-5 border border-[#ECE2E4] hover:border-[#C48B81]/60 shadow-2xs transition cursor-pointer flex flex-col justify-between"
                  >
                    <span className="text-[10px] uppercase tracking-[0.18em] font-semibold text-[#8C767E]">
                      Coordinación VLB
                    </span>
                    <div className="mt-2">
                      <div className="font-editorial text-3xl text-[#4E3841]">{countCoordination}</div>
                      <div className="text-[11px] text-[#8C767E] font-light mt-0.5">
                        Eventos presenciales activos
                      </div>
                    </div>
                  </button>

                  {/* Planner Virtual */}
                  <button
                    type="button"
                    onClick={() => setServiceTierFilter('VIRTUAL')}
                    className="text-left bg-white rounded-3xl p-5 border border-[#ECE2E4] hover:border-[#C48B81]/60 shadow-2xs transition cursor-pointer flex flex-col justify-between"
                  >
                    <span className="text-[10px] uppercase tracking-[0.18em] font-semibold text-[#8C767E]">
                      Planner Virtual
                    </span>
                    <div className="mt-2">
                      <div className="font-editorial text-3xl text-[#4E3841]">{countVirtual}</div>
                      <div className="text-[11px] text-[#8C767E] font-light mt-0.5">
                        {virtualProCount > 0 ? `${virtualProCount} en Lazo Pro (2D + RSVP)` : 'Novios en suite digital'}
                      </div>
                    </div>
                  </button>
                </div>
              );
            })()}

            {/* Barra Única de Filtros & Búsqueda */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-7">
              <div className="inline-flex flex-wrap items-center p-1 bg-white border border-[#ECE2E4] rounded-full shadow-2xs w-fit">
                <button
                  type="button"
                  onClick={() => setServiceTierFilter('ALL')}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium transition cursor-pointer select-none ${
                    serviceTierFilter === 'ALL'
                      ? 'bg-[#8F606A] text-white shadow-2xs'
                      : 'text-[#8C767E] hover:text-[#4E3841]'
                  }`}
                >
                  Todos ({activeWeddings.length})
                </button>
                <button
                  type="button"
                  onClick={() => setServiceTierFilter('COORDINACION')}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium transition cursor-pointer select-none ${
                    serviceTierFilter === 'COORDINACION'
                      ? 'bg-[#8F606A] text-white shadow-2xs'
                      : 'text-[#8C767E] hover:text-[#4E3841]'
                  }`}
                >
                  Coordinación VLB ({countCoordination})
                </button>
                <button
                  type="button"
                  onClick={() => setServiceTierFilter('VIRTUAL')}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium transition cursor-pointer select-none ${
                    serviceTierFilter === 'VIRTUAL'
                      ? 'bg-[#8F606A] text-white shadow-2xs'
                      : 'text-[#8C767E] hover:text-[#4E3841]'
                  }`}
                >
                  Planner Virtual ({countVirtual})
                </button>
                {countArchived > 0 && (
                  <button
                    type="button"
                    onClick={() => setServiceTierFilter('ARCHIVED')}
                    className={`px-4 py-1.5 rounded-full text-xs font-medium transition cursor-pointer select-none inline-flex items-center gap-1.5 ${
                      serviceTierFilter === 'ARCHIVED'
                        ? 'bg-[#8F606A] text-white shadow-2xs'
                        : 'text-[#8C767E] hover:text-[#4E3841]'
                    }`}
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>Archivados ({countArchived})</span>
                  </button>
                )}
              </div>

              <div className="relative w-full lg:w-72">
                <Search className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C767E]" />
                <input
                  type="text"
                  placeholder="Buscar evento..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-white border border-[#ECE2E4] rounded-full text-xs text-[#4E3841] placeholder-[#7D6F6B]/70 focus:outline-none focus:border-[#C48B81] shadow-2xs transition"
                />
              </div>
            </div>

            {/* Resumen Global: Pendientes Equipo VLB (de todas las bodas) */}
            {plannerTasks.length > 0 && (() => {
              const pendingVlb = plannerTasks.filter(t => !String(t.status || '').toLowerCase().includes('complet'));
              const visibleVlb = showCompletedPlannerTasks ? plannerTasks : pendingVlb;
              return (
                <div className="mb-6 bg-white rounded-[1.5rem] border border-[#ECE2E4] shadow-2xs overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setPlannerPanelOpen(prev => !prev)}
                    className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FAF7F6]/70 transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-2 h-2 rounded-full bg-[#8F606A]" />
                      <span className="font-editorial text-lg text-[#4E3841]">Pendientes Equipo VLB</span>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F2E8EA] text-[#8F606A]">
                        {pendingVlb.length} pendientes
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 text-xs text-[#8C767E]">
                      {plannerPanelOpen && (
                        <span
                          onClick={e => {
                            e.stopPropagation();
                            setShowCompletedPlannerTasks(v => !v);
                          }}
                          className="hover:text-[#4E3841] underline cursor-pointer"
                        >
                          {showCompletedPlannerTasks ? 'Solo pendientes' : `Ver todos (${plannerTasks.length})`}
                        </span>
                      )}
                      <span className="px-3 py-1 rounded-full bg-[#FAF7F6] border border-[#ECE2E4] text-[#4E3841] font-medium text-[11px]">
                        {plannerPanelOpen ? 'Contraer ▴' : 'Ver pendientes ▾'}
                      </span>
                    </div>
                  </button>

                  {plannerPanelOpen && (
                    <div className="px-5 pb-4 pt-2 border-t border-[#F2E8EA] max-h-96 overflow-y-auto space-y-4">
                      {visibleVlb.length === 0 ? (
                        <div className="py-4 text-xs text-[#8C767E] text-center">
                          ¡Todo al día! No hay pendientes internos sin completar.
                        </div>
                      ) : (
                        (() => {
                          const byWedding = new Map<string, { weddingId: string; weddingName: string; tasks: any[] }>();
                          for (const t of visibleVlb) {
                            const key = String(t.wedding_id || 'other');
                            if (!byWedding.has(key)) {
                              byWedding.set(key, {
                                weddingId: key,
                                weddingName: t.wedding_name || 'Sin boda',
                                tasks: []
                              });
                            }
                            byWedding.get(key)!.tasks.push(t);
                          }
                          return Array.from(byWedding.values()).map(group => {
                            const linkedWedding = weddings.find(w => w.id === group.weddingId);
                            const groupPending = group.tasks.filter(
                              t => !String(t.status || '').toLowerCase().includes('complet')
                            ).length;
                            const isGroupCollapsed = Boolean(collapsedPlannerWeddings[group.weddingId]);
                            return (
                              <div key={group.weddingId} className="rounded-2xl border border-[#ECE2E4] bg-[#FAF7F6]/60 overflow-hidden">
                                <div
                                  role="button"
                                  tabIndex={0}
                                  onClick={() =>
                                    setCollapsedPlannerWeddings(prev => ({
                                      ...prev,
                                      [group.weddingId]: !prev[group.weddingId]
                                    }))
                                  }
                                  onKeyDown={e => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      setCollapsedPlannerWeddings(prev => ({
                                        ...prev,
                                        [group.weddingId]: !prev[group.weddingId]
                                      }));
                                    }
                                  }}
                                  className={`px-4 py-2.5 bg-[#FAF7F6] hover:bg-[#F2E8EA]/50 flex items-center justify-between gap-2 cursor-pointer transition ${
                                    isGroupCollapsed ? '' : 'border-b border-[#ECE2E4]'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="text-[11px] text-[#8C767E] shrink-0">
                                      {isGroupCollapsed ? '▸' : '▾'}
                                    </span>
                                    <span className="font-editorial text-[15px] text-[#4E3841] font-medium truncate">
                                      {group.weddingName}
                                    </span>
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white border border-[#ECE2E4] text-[#8F606A] shrink-0">
                                      {groupPending} {groupPending === 1 ? 'pendiente' : 'pendientes'}
                                    </span>
                                  </div>
                                  {linkedWedding && (
                                    <button
                                      type="button"
                                      onClick={e => {
                                        e.stopPropagation();
                                        setCurrentWedding(linkedWedding);
                                      }}
                                      className="text-[11px] font-semibold text-[#8F606A] hover:underline shrink-0 cursor-pointer"
                                    >
                                      Abrir boda →
                                    </button>
                                  )}
                                </div>
                                {!isGroupCollapsed && (
                                  <div className="divide-y divide-[#F2E8EA] bg-white px-4">
                                    {group.tasks.map(t => {
                                      const isDone = String(t.status || '').toLowerCase().includes('complet');
                                      const displayTitle = String(t.title || '').replace(/^(?:\s*\[?vlb\]?[\s:\-]*)+/i, '').trim() || t.title;
                                      return (
                                        <div key={t.id} className="py-2.5 flex items-start justify-between gap-3 group">
                                          <button
                                            type="button"
                                            onClick={() => handleTogglePlannerTask(t.id)}
                                            className="flex items-start gap-2.5 text-left flex-1 min-w-0 cursor-pointer"
                                          >
                                            <span
                                              className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition ${
                                                isDone ? 'bg-[#577355] border-[#577355] text-white' : 'border-[#C48B81] bg-white'
                                              }`}
                                            >
                                              {isDone && <CheckCircle2 className="w-3 h-3" />}
                                            </span>
                                            <div className="min-w-0">
                                              <div className={`text-xs sm:text-sm ${isDone ? 'line-through text-[#8C767E]' : 'text-[#4E3841] font-medium'}`}>
                                                {displayTitle}
                                              </div>
                                              <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-[#8C767E]">
                                                {t.due_date && <span>📅 {t.due_date}</span>}
                                                {t.notes && <span className="truncate">{t.notes}</span>}
                                              </div>
                                            </div>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleDeletePlannerTask(t.id)}
                                            className="p-1.5 rounded-lg text-[#8C767E] hover:text-rose-600 opacity-0 group-hover:opacity-100 transition cursor-pointer shrink-0"
                                            title="Eliminar pendiente"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          });
                        })()
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Grid de Tarjetas de Eventos Limpias y Claras con Separación Editorial */}
            {loading ? (
              <div className="py-20 text-center text-[#8C767E] text-sm">Cargando eventos...</div>
            ) : filteredWeddings.length === 0 ? (
              <div className="bg-[#FFFFFF] rounded-3xl p-12 text-center border border-dashed border-[#ECE2E4]">
                <h3 className="font-serif text-xl font-semibold text-[#4E3841]">No se encontraron eventos</h3>
                <p className="text-[#8C767E] text-sm mt-1">Crea un nuevo evento o ajusta tus filtros de búsqueda.</p>
              </div>
            ) : (
              <div className="space-y-10">
                {/* 1. SECCIÓN: COORDINACIÓN VIVA LA BRIDE */}
                {(serviceTierFilter === 'ALL' || serviceTierFilter === 'COORDINACION') && (
                  <div>
                    {/* Encabezado Minimalista de Sección */}
                    <div className="flex items-center justify-between border-b border-[#ECE2E4] pb-2.5 mb-5">
                      <h3 className="font-editorial text-xl text-[#4E3841]">
                        Coordinación Viva la Bride
                      </h3>
                      <span className="text-[11px] text-[#8C767E] font-light">
                        {filteredWeddings.filter(w => !isVirtualWedding(w)).length} {filteredWeddings.filter(w => !isVirtualWedding(w)).length === 1 ? 'evento' : 'eventos'}
                      </span>
                    </div>

                    {filteredWeddings.filter(w => !isVirtualWedding(w)).length === 0 ? (
                      <div className="p-8 text-center rounded-2xl bg-[#FAF7F6] border border-dashed border-[#ECE2E4] text-xs text-[#8C767E]">
                        No hay eventos de Coordinación Viva la Bride con los filtros actuales.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5 xl:gap-6">
                        {filteredWeddings.filter(w => !isVirtualWedding(w)).map(w => {
                          const totalGuests = w.total_guests || w.estimated_guests || 0;
                          const confirmedGuests = w.confirmed_guests || w.total_confirmed_seats || 0;
                          const confirmedPct = totalGuests > 0 ? Math.min(100, Math.round((confirmedGuests / totalGuests) * 100)) : 0;
                          const countdownText = formatWeddingCountdown(w.wedding_date);
                          const venueName = w.reception_venue || w.ceremony_venue || 'Sede por confirmar';
                          const isNonWedding = Boolean(w.event_type && !w.event_type.toLowerCase().includes('boda'));
                          const p1Initial = (w.partner_1_name || w.name || 'L').trim().charAt(0).toUpperCase();
                          const p2Initial = !isNonWedding && w.partner_2_name?.trim() ? w.partner_2_name.trim().charAt(0).toUpperCase() : '';
                          const monogram = p2Initial ? `${p1Initial} & ${p2Initial}` : p1Initial;
                          const featureParts = [
                            totalGuests > 0
                              ? confirmedPct > 0
                                ? `${totalGuests} inv. · ${confirmedPct}%`
                                : `${totalGuests} invitados`
                              : null,
                            Boolean(w.has_whatsapp_rsvp) ? 'WhatsApp' : null,
                            Boolean(w.has_layout_2d) ? 'Plano 2D' : null
                          ].filter(Boolean);

                          return (
                            <div
                              key={w.id}
                              onClick={() => setCurrentWedding(w)}
                              className="luxury-card bg-[#FFFFFF] rounded-3xl p-5 sm:p-6 border border-[#ECE2E4] transition-all duration-300 flex flex-col justify-between group cursor-pointer hover:border-[#DFCBC4] hover:-translate-y-0.5 hover:shadow-[0_14px_34px_rgba(43,40,38,0.06)]"
                            >
                              <div>
                                {/* Header: Square 1:1 Editorial Photo/Monogram + Couple Name + Actions */}
                                <div className="flex items-start justify-between gap-3 mb-4">
                                  <div className="flex items-center gap-4 min-w-0 flex-1">
                                    <div className="w-16 h-16 sm:w-20 sm:h-20 xl:w-24 xl:h-24 rounded-2xl bg-[#F5ECEE] border border-[#ECE2E4] overflow-hidden shrink-0 flex items-center justify-center shadow-2xs">
                                      {w.cover_photo_url ? (
                                        <img
                                          src={w.cover_photo_url}
                                          alt={w.name}
                                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                                          style={{ objectPosition: w.cover_photo_position || 'center 35%' }}
                                        />
                                      ) : (
                                        <span className="font-editorial text-xl tracking-[0.08em] text-[#7D6A63]/85 select-none">
                                          {monogram}
                                        </span>
                                      )}
                                    </div>

                                    <div className="min-w-0 flex-1">
                                      <span className="block text-[10px] uppercase font-medium tracking-[0.16em] text-[#A86B60] mb-1 truncate">
                                        {w.package_type || w.event_type || 'Integral'}
                                      </span>
                                      <div className="font-editorial text-2xl font-normal leading-[1.14] text-[#4E3841]">
                                        {renderCoupleNames(w)}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-0.5 shrink-0">
                                    {(user?.role === 'ADMINISTRADOR' || user?.role === 'COORDINADOR') && (
                                      <button
                                        type="button"
                                        onClick={(e) => handleOpenEditModal(e, w)}
                                        className="p-1.5 rounded-full text-stone-400 hover:text-[#4E3841] hover:bg-[#FAF7F6] transition cursor-pointer"
                                        title="Editar evento"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    {user?.role === 'ADMINISTRADOR' && (
                                      <button
                                        type="button"
                                        onClick={(e) => handleDeleteWedding(e, w)}
                                        className="p-1.5 rounded-full text-stone-300 hover:text-[#944B43] hover:bg-[#FAF0EE] transition opacity-0 group-hover:opacity-100 cursor-pointer"
                                        title="Eliminar este evento"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                <p className="text-xs text-[#5E524E] font-medium tabular-nums">
                                  {countdownText}
                                </p>

                                <div className="flex items-center space-x-1.5 text-xs text-[#8C767E] mt-1.5 mb-5 truncate">
                                  <MapPin className="w-3.5 h-3.5 text-[#C48B81] shrink-0" />
                                  <span className="truncate">{venueName}</span>
                                </div>

                                <div className="w-full h-1 bg-[#F3EAE5] rounded-full overflow-hidden mb-4">
                                  <div
                                    className="h-full bg-gradient-to-r from-[#C48B81] to-[#D8A69E] rounded-full transition-all duration-500"
                                    style={{ width: `${Math.max(confirmedPct > 0 ? confirmedPct : 10, 4)}%` }}
                                  />
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-2 pt-1">
                                <span className="text-[11px] text-[#8C767E] font-normal truncate tabular-nums">
                                  {featureParts.length > 0 ? featureParts.join(' · ') : 'En planeación'}
                                </span>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setCurrentWedding(w);
                                  }}
                                  className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium text-[#4E3841] bg-[#FFFFFF] hover:bg-[#FAF7F6] border border-[#E3D1D5] transition group-hover:border-[#C48B81] group-hover:text-[#A86B60] cursor-pointer shrink-0"
                                >
                                  <span>{isNonWedding ? 'Abrir Evento' : 'Abrir Boda'}</span>
                                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* 2. SECCIÓN: PLANNER VIRTUAL AUTÓNOMO */}
                {(serviceTierFilter === 'ALL' || serviceTierFilter === 'VIRTUAL') && (
                  <div className="pt-2">
                    {/* Encabezado Minimalista de Sección */}
                    <div className="flex items-center justify-between border-b border-[#ECE2E4] pb-2.5 mb-5">
                      <h3 className="font-editorial text-xl text-[#4E3841]">
                        Planner Virtual
                      </h3>
                      <span className="text-[11px] text-[#8C767E] font-light">
                        {filteredWeddings.filter(w => isVirtualWedding(w)).length} {filteredWeddings.filter(w => isVirtualWedding(w)).length === 1 ? 'evento' : 'eventos'}
                      </span>
                    </div>

                    {filteredWeddings.filter(w => isVirtualWedding(w)).length === 0 ? (
                      <div className="p-8 text-center rounded-2xl bg-[#FAF7F6] border border-dashed border-[#ECE2E4] text-xs text-[#8C767E]">
                        No hay eventos de Planner Virtual con los filtros actuales.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5 xl:gap-6">
                        {filteredWeddings.filter(w => isVirtualWedding(w)).map(w => {
                          const totalGuests = w.total_guests || w.estimated_guests || 0;
                          const confirmedGuests = w.confirmed_guests || w.total_confirmed_seats || 0;
                          const confirmedPct = totalGuests > 0 ? Math.min(100, Math.round((confirmedGuests / totalGuests) * 100)) : 0;
                          const countdownText = formatWeddingCountdown(w.wedding_date);
                          const venueName = w.reception_venue || w.ceremony_venue || 'Sede por confirmar';
                          const isNonWedding = Boolean(w.event_type && !w.event_type.toLowerCase().includes('boda'));
                          const isPro = Boolean(w.has_whatsapp_rsvp) || Boolean(w.has_layout_2d);
                          const p1Initial = (w.partner_1_name || w.name || 'L').trim().charAt(0).toUpperCase();
                          const p2Initial = !isNonWedding && w.partner_2_name?.trim() ? w.partner_2_name.trim().charAt(0).toUpperCase() : '';
                          const monogram = p2Initial ? `${p1Initial} & ${p2Initial}` : p1Initial;
                          const featureParts = [
                            totalGuests > 0
                              ? confirmedPct > 0
                                ? `${totalGuests} inv. · ${confirmedPct}%`
                                : `${totalGuests} invitados`
                              : null,
                            Boolean(w.has_whatsapp_rsvp) ? 'WhatsApp' : null,
                            Boolean(w.has_layout_2d) ? 'Plano 2D' : null
                          ].filter(Boolean);

                          return (
                            <div
                              key={w.id}
                              onClick={() => setCurrentWedding(w)}
                              className="luxury-card bg-[#FFFFFF] rounded-3xl p-5 sm:p-6 border border-[#ECE2E4] transition-all duration-300 flex flex-col justify-between group cursor-pointer hover:border-[#D5C9C1] hover:-translate-y-0.5 hover:shadow-[0_14px_34px_rgba(43,40,38,0.06)]"
                            >
                              <div>
                                {/* Header: Square 1:1 Editorial Photo/Monogram + Couple Name + Actions */}
                                <div className="flex items-start justify-between gap-3 mb-4">
                                  <div className="flex items-center gap-4 min-w-0 flex-1">
                                    <div className="w-16 h-16 sm:w-20 sm:h-20 xl:w-24 xl:h-24 rounded-2xl bg-[#F5ECEE] border border-[#ECE2E4] overflow-hidden shrink-0 flex items-center justify-center shadow-2xs">
                                      {w.cover_photo_url ? (
                                        <img
                                          src={w.cover_photo_url}
                                          alt={w.name}
                                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                                          style={{ objectPosition: w.cover_photo_position || 'center 35%' }}
                                        />
                                      ) : (
                                        <span className="font-editorial text-xl tracking-[0.08em] text-[#7D6A63]/85 select-none">
                                          {monogram}
                                        </span>
                                      )}
                                    </div>

                                    <div className="min-w-0 flex-1">
                                      <span className={`block text-[10px] uppercase font-medium tracking-[0.16em] mb-1 truncate ${
                                        isPro ? 'text-[#4E3841]' : 'text-[#8C767E]'
                                      }`}>
                                        {isPro ? 'Lazo Pro' : 'Plan Esencial'}
                                      </span>
                                      <div className="font-editorial text-2xl font-normal leading-[1.14] text-[#4E3841]">
                                        {renderCoupleNames(w)}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-0.5 shrink-0">
                                    {(user?.role === 'ADMINISTRADOR' || user?.role === 'COORDINADOR') && (
                                      <button
                                        type="button"
                                        onClick={(e) => handleOpenEditModal(e, w)}
                                        className="p-1.5 rounded-full text-stone-400 hover:text-[#4E3841] hover:bg-[#FAF7F6] transition cursor-pointer"
                                        title="Editar evento"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    {user?.role === 'ADMINISTRADOR' && (
                                      <button
                                        type="button"
                                        onClick={(e) => handleDeleteWedding(e, w)}
                                        className="p-1.5 rounded-full text-stone-300 hover:text-[#944B43] hover:bg-[#FAF0EE] transition opacity-0 group-hover:opacity-100 cursor-pointer"
                                        title="Eliminar este evento"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                <p className="text-xs text-[#5E524E] font-medium tabular-nums">
                                  {countdownText}
                                </p>

                                <div className="flex items-center space-x-1.5 text-xs text-[#8C767E] mt-1.5 mb-5 truncate">
                                  <MapPin className="w-3.5 h-3.5 text-[#C48B81] shrink-0" />
                                  <span className="truncate">{venueName}</span>
                                </div>

                                <div className="w-full h-1 bg-[#F2E8EA] rounded-full overflow-hidden mb-4">
                                  <div
                                    className="h-full bg-[#7D6F6B] rounded-full transition-all duration-500"
                                    style={{ width: `${Math.max(confirmedPct > 0 ? confirmedPct : 10, 4)}%` }}
                                  />
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-2 pt-1">
                                <span className="text-[11px] text-[#8C767E] font-normal truncate tabular-nums">
                                  {featureParts.length > 0 ? featureParts.join(' · ') : 'Lazo Suite'}
                                </span>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setCurrentWedding(w);
                                  }}
                                  className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium text-[#4E3841] bg-[#FFFFFF] hover:bg-[#FAF7F6] border border-[#E3D1D5] transition group-hover:border-[#7D6F6B] cursor-pointer shrink-0"
                                >
                                  <span>{isNonWedding ? 'Abrir Evento' : 'Abrir Boda'}</span>
                                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* 3. SECCIÓN: EVENTOS ARCHIVADOS Y CANCELADOS */}
                {serviceTierFilter === 'ARCHIVED' && (
                  <div>
                    {/* Encabezado de Sección */}
                    <div className="flex items-center justify-between border-b border-[#ECE2E4] pb-3 mb-6">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-2xl bg-[#F0ECE9] text-[#8C767E] flex items-center justify-center font-bold text-base shadow-2xs border border-[#E0D8D0]">
                          <Archive className="w-4 h-4 text-[#8C767E]" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-editorial text-2xl font-normal text-[#4E3841] tracking-tight">
                              Eventos Archivados y Cancelados
                            </h3>
                            <span className="text-[10px] uppercase font-bold tracking-wider text-[#8C767E] bg-[#F0ECE9] px-2.5 py-0.5 rounded-full border border-[#E0D8D0]">
                              Histórico
                            </span>
                          </div>
                          <p className="text-[11px] text-[#8C767E] mt-0.5">
                            Eventos cancelados o concluidos retirados del flujo de planeación activo
                          </p>
                        </div>
                      </div>
                    </div>

                    {filteredWeddings.length === 0 ? (
                      <div className="bg-[#FFFFFF] rounded-3xl p-12 text-center border border-dashed border-[#ECE2E4]">
                        <p className="text-[#8C767E] text-sm">No hay eventos archivados o cancelados que coincidan con la búsqueda.</p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5 xl:gap-6">
                        {filteredWeddings.map(w => {
                          const isCancelled = w.status === 'CANCELLED';
                          const venueName = w.reception_venue || w.ceremony_venue || 'Sede no especificada';

                          return (
                            <div
                              key={w.id}
                              onClick={() => setCurrentWedding(w)}
                              className="luxury-card bg-[#FFFFFF] rounded-3xl p-6 sm:p-7 border border-[#ECE2E4] opacity-90 hover:opacity-100 transition-all duration-300 flex flex-col justify-between group cursor-pointer hover:border-[#D1C7BD]"
                            >
                              <div>
                                <div className="flex items-start justify-between gap-2 mb-4">
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-1.5 mb-2">
                                      {isCancelled ? (
                                        <span className="inline-flex items-center text-[10px] uppercase font-bold tracking-wider text-[#9B1C1C] bg-[#FDE8E8] px-2.5 py-0.5 rounded-full border border-[#F8B4B4]">
                                          Cancelado
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center text-[10px] uppercase font-bold tracking-wider text-stone-600 bg-stone-100 px-2.5 py-0.5 rounded-full border border-stone-200">
                                          Archivado
                                        </span>
                                      )}
                                      <span className="inline-flex items-center text-[10px] uppercase font-semibold text-[#8C767E] bg-[#FAF7F6] px-2 py-0.5 rounded-full border border-[#ECE2E4]">
                                        {w.package_type || w.event_type || 'Evento'}
                                      </span>
                                    </div>
                                    <div className="font-atteron text-3xl sm:text-[34px] font-normal leading-[1.2] text-[#4E3841]">
                                      {renderCoupleNames(w)}
                                    </div>
                                  </div>

                                  <div className="flex items-center space-x-1 shrink-0">
                                    {(user?.role === 'ADMINISTRADOR' || user?.role === 'COORDINADOR') && (
                                      <button
                                        type="button"
                                        onClick={(e) => handleOpenEditModal(e, w)}
                                        className="p-1.5 text-stone-400 hover:text-[#A86B60] hover:bg-[#F7EDEB] rounded-lg transition cursor-pointer"
                                        title="Editar estado o notas del evento"
                                      >
                                        <Edit3 className="w-4 h-4" />
                                      </button>
                                    )}
                                    {user?.role === 'ADMINISTRADOR' && (
                                      <button
                                        type="button"
                                        onClick={(e) => handleDeleteWedding(e, w)}
                                        className="p-1.5 text-stone-300 hover:text-rose-600 hover:bg-[#FBF4F3] rounded-lg transition cursor-pointer"
                                        title="Eliminar permanentemente este evento"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                <div className="space-y-1.5 mb-4 text-xs text-[#8C767E]">
                                  <div className="flex items-center space-x-1.5">
                                    <Calendar className="w-3.5 h-3.5 text-[#C48B81] shrink-0" />
                                    <span>Fecha: {w.wedding_date || 'Sin fecha'}</span>
                                  </div>
                                  <div className="flex items-center space-x-1.5 truncate">
                                    <MapPin className="w-3.5 h-3.5 text-[#C48B81] shrink-0" />
                                    <span className="truncate">{venueName}</span>
                                  </div>
                                </div>

                                {w.notes && (
                                  <p className="text-xs text-[#8C767E] italic bg-[#FAF7F6] p-2.5 rounded-xl border border-[#ECE2E4] mb-4 line-clamp-2">
                                    "{w.notes}"
                                  </p>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#F5EFE9]">
                                <button
                                  type="button"
                                  onClick={(e) => handleReactivateWedding(e, w)}
                                  className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#A86B60] bg-[#FAF3F0] hover:bg-[#F7EDEB] border border-[#ECD9D5] transition cursor-pointer"
                                  title="Reactivar y mover a eventos activos"
                                >
                                  <RefreshCw className="w-3 h-3" />
                                  <span>Reactivar evento</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setCurrentWedding(w);
                                  }}
                                  className="inline-flex items-center space-x-1 px-3.5 py-1.5 rounded-full text-xs font-semibold text-[#4E3841] bg-[#FFFFFF] hover:bg-[#FAF7F6] border border-[#ECE2E4] transition shadow-2xs group-hover:border-[#7D6F6B] cursor-pointer"
                                >
                                  <span>Abrir Evento</span>
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* PESTAÑA VIVA LA BRIDE (PAPELERÍA SOCIAL & STANDS - EXCLUSIVO ADMINISTRADOR) */}
        {activeTab === 'vlb' && user?.role === 'ADMINISTRADOR' && (
          <div className="py-2">
            <VivaLaBrideModule onBackToLazo={() => setActiveTab('weddings')} />
          </div>
        )}

        {/* PESTAÑA: CALENDARIO GENERAL (GOOGLE CALENDAR EXPERIENCE) */}
        {/* PESTAÑA: CALENDARIO GENERAL */}
        {activeTab === 'calendario' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-4 border-b border-[#ECE2E4]">
              <div className="flex items-center space-x-3.5">
                <div>
                  <h1 className="text-2xl font-serif font-bold text-[#4E3841] tracking-tight">
                    Calendario General
                  </h1>
                  <p className="text-xs text-[#8C767E] mt-0.5">
                    Visión unificada de citas planning, bodas, citas externas, open houses, listas de tareas y sincronización Google Calendar.
                  </p>
                </div>
              </div>
            </div>

            <CalendarioModule onToggleSidebar={handleToggleSidebar} />
          </div>
        )}

        {/* PESTAÑA: WHATSAPP HUB */}
        {activeTab === 'whatsapp' && (
          <div className="space-y-2">
            <div className="flex items-center justify-end pb-1 md:hidden">
              <button
                onClick={() => setActiveTab('weddings')}
                className="text-xs font-semibold text-[#C48B81] hover:underline cursor-pointer"
              >
                ← Volver a Eventos
              </button>
            </div>
            <WhatsAppHubModule />
          </div>
        )}

        {/* PESTAÑA: USUARIOS Y ACCESOS */}
        {(activeTab === 'usuarios' || activeTab === 'equipo') && user?.role === 'ADMINISTRADOR' && (() => {
          const teamUsers = usersList.filter(u => getUserCategory(u) === 'EQUIPO');
          const noviosVlbUsers = usersList.filter(u => getUserCategory(u) === 'NOVIOS_VLB');
          const noviosVirtualUsers = usersList.filter(u => getUserCategory(u) === 'NOVIOS_VIRTUAL');

          const filteredUsersList = usersList.filter(u => {
            const cat = getUserCategory(u);
            if (userFilterSegment !== 'ALL' && cat !== userFilterSegment) {
              return false;
            }

            const q = userSearchQuery.trim().toLowerCase();
            if (!q) return true;

            const linkedWedding = weddings.find(w => w.id === u.wedding_id);
            const weddingName = linkedWedding?.name?.toLowerCase() || '';
            const name = u.name?.toLowerCase() || '';
            const email = u.email?.toLowerCase() || '';
            const phone = u.phone?.toLowerCase() || '';

            return name.includes(q) || email.includes(q) || phone.includes(q) || weddingName.includes(q);
          });

          return (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* Feedback toast de upgrade exitoso */}
              {upgradeFeedback && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-medium flex items-center justify-between shadow-xs">
                  <div className="flex items-center space-x-2.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span>{upgradeFeedback}</span>
                  </div>
                  <button
                    onClick={() => setUpgradeFeedback(null)}
                    className="text-emerald-700 hover:text-emerald-900 text-xs font-bold px-2 py-1 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Cabecera Principal */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#ECE2E4]">
                <div>
                  <div className="flex items-center space-x-2.5">
                    <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#4E3841]">
                      Usuarios & Accesos
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#F7EDEB] text-[#A86B60] border border-[#ECD9D5]">
                      Control Total
                    </span>
                  </div>
                  <p className="text-xs text-[#8C767E] mt-1">
                    Gestión centralizada de cuentas: Equipo Viva la Bride, Novios con Coordinación Presencial y Novios con Suite Digital Virtual.
                  </p>
                </div>

                <div className="flex items-center space-x-2.5">
                  <button
                    onClick={() => setActiveTab('weddings')}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[#8C767E] hover:text-[#4E3841] hover:bg-[#F2ECE7] transition cursor-pointer"
                  >
                    ← Volver a Eventos
                  </button>
                  <button
                    onClick={handleOpenNewUser}
                    className="inline-flex items-center space-x-2 px-4 py-2.5 bg-[#8F606A] hover:bg-[#7B505A] text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Nuevo Usuario / Cuenta</span>
                  </button>
                </div>
              </div>

              {/* 3 Métricas Rápidas en Tarjetas Segmentadas */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div
                  onClick={() => setUserFilterSegment(userFilterSegment === 'EQUIPO' ? 'ALL' : 'EQUIPO')}
                  className={`p-4 rounded-2xl border transition cursor-pointer ${
                    userFilterSegment === 'EQUIPO'
                      ? 'bg-[#F7EDEB] border-[#C48B81] shadow-xs'
                      : 'bg-white border-[#ECE2E4] hover:border-[#C48B81]/40 hover:bg-[#FAF7F6]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#A86B60]">
                      Equipo Viva la Bride
                    </span>
                    <span className="w-2 h-2 rounded-full bg-[#C48B81]" />
                  </div>
                  <div className="text-2xl font-bold text-[#4E3841] mt-2">
                    {teamUsers.length}
                  </div>
                  <p className="text-[11px] text-[#8C767E] mt-0.5">
                    Admin, Coordinadoras y Staff en sitio
                  </p>
                </div>

                <div
                  onClick={() => setUserFilterSegment(userFilterSegment === 'NOVIOS_VLB' ? 'ALL' : 'NOVIOS_VLB')}
                  className={`p-4 rounded-2xl border transition cursor-pointer ${
                    userFilterSegment === 'NOVIOS_VLB'
                      ? 'bg-[#FBF6ED] border-[#C29B38] shadow-xs'
                      : 'bg-white border-[#ECE2E4] hover:border-[#C29B38]/40 hover:bg-[#FAF7F6]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#8E6D38]">
                      Novios VLB (Presencial)
                    </span>
                    <span className="w-2 h-2 rounded-full bg-[#C29B38]" />
                  </div>
                  <div className="text-2xl font-bold text-[#4E3841] mt-2">
                    {noviosVlbUsers.length}
                  </div>
                  <p className="text-[11px] text-[#8C767E] mt-0.5">
                    Coordinación activa en sitio + suite digital
                  </p>
                </div>

                <div
                  onClick={() => setUserFilterSegment(userFilterSegment === 'NOVIOS_VIRTUAL' ? 'ALL' : 'NOVIOS_VIRTUAL')}
                  className={`p-4 rounded-2xl border transition cursor-pointer ${
                    userFilterSegment === 'NOVIOS_VIRTUAL'
                      ? 'bg-[#F0F4F8] border-[#3A5A78] shadow-xs'
                      : 'bg-white border-[#ECE2E4] hover:border-[#3A5A78]/40 hover:bg-[#FAF7F6]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#3A5A78]">
                      Novios Virtuales
                    </span>
                    <span className="w-2 h-2 rounded-full bg-[#3A5A78]" />
                  </div>
                  <div className="text-2xl font-bold text-[#4E3841] mt-2">
                    {noviosVirtualUsers.length}
                  </div>
                  <p className="text-[11px] text-[#8C767E] mt-0.5">
                    Suite digital autónoma (Lazo Studio)
                  </p>
                </div>
              </div>

              {/* Contenedor Principal: Filtros y Tabla */}
              <div className="luxury-card rounded-3xl p-5 sm:p-7 border border-[#ECE2E4] space-y-5">
                {/* Barra de Filtro Segmentado y Buscador */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-[#F5EFEB]">
                  {/* Segmented Control Pills */}
                  <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#FAF7F6] rounded-2xl border border-[#ECE2E4]">
                    <button
                      type="button"
                      onClick={() => setUserFilterSegment('ALL')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center space-x-1.5 ${
                        userFilterSegment === 'ALL'
                          ? 'bg-[#8F606A] text-white shadow-2xs'
                          : 'text-[#8C767E] hover:text-[#4E3841]'
                      }`}
                    >
                      <span>Todos</span>
                      <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                        userFilterSegment === 'ALL' ? 'bg-white/20 text-white' : 'bg-[#F2E8EA] text-[#8C767E]'
                      }`}>
                        {usersList.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setUserFilterSegment('EQUIPO')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center space-x-1.5 ${
                        userFilterSegment === 'EQUIPO'
                          ? 'bg-[#8F606A] text-white shadow-2xs'
                          : 'text-[#8C767E] hover:text-[#4E3841]'
                      }`}
                    >
                      <span>Equipo VLB</span>
                      <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                        userFilterSegment === 'EQUIPO' ? 'bg-white/20 text-white' : 'bg-[#F7EDEB] text-[#A86B60]'
                      }`}>
                        {teamUsers.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setUserFilterSegment('NOVIOS_VLB')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center space-x-1.5 ${
                        userFilterSegment === 'NOVIOS_VLB'
                          ? 'bg-[#8E6D38] text-white shadow-2xs'
                          : 'text-[#8C767E] hover:text-[#4E3841]'
                      }`}
                    >
                      <span>Novios VLB</span>
                      <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                        userFilterSegment === 'NOVIOS_VLB' ? 'bg-white/20 text-white' : 'bg-[#FBF6ED] text-[#8E6D38]'
                      }`}>
                        {noviosVlbUsers.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setUserFilterSegment('NOVIOS_VIRTUAL')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center space-x-1.5 ${
                        userFilterSegment === 'NOVIOS_VIRTUAL'
                          ? 'bg-[#3A5A78] text-white shadow-2xs'
                          : 'text-[#8C767E] hover:text-[#4E3841]'
                      }`}
                    >
                      <span>Novios Virtuales</span>
                      <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                        userFilterSegment === 'NOVIOS_VIRTUAL' ? 'bg-white/20 text-white' : 'bg-[#F0F4F8] text-[#3A5A78]'
                      }`}>
                        {noviosVirtualUsers.length}
                      </span>
                    </button>
                  </div>

                  {/* Buscador Rápido */}
                  <div className="relative min-w-[260px] sm:w-72">
                    <Search className="w-4 h-4 text-[#8C767E] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={userSearchQuery}
                      onChange={e => setUserSearchQuery(e.target.value)}
                      placeholder="Buscar por nombre, email, teléfono..."
                      className="w-full pl-9 pr-3 py-2 bg-[#FAF7F6] border border-[#ECE2E4] rounded-xl text-xs text-[#4E3841] placeholder:text-[#8C767E]/70 focus:outline-none focus:ring-2 focus:ring-[#C48B81]"
                    />
                    {userSearchQuery && (
                      <button
                        onClick={() => setUserSearchQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[#8C767E] hover:text-[#4E3841] cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                {/* Tabla de Usuarios */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#ECE2E4] text-[11px] font-bold uppercase tracking-wider text-[#8C767E]">
                        <th className="py-3 px-4">Usuario / Contacto</th>
                        <th className="py-3 px-4">Tipo & Segmento</th>
                        <th className="py-3 px-4">WhatsApp</th>
                        <th className="py-3 px-4">Boda / Cobertura</th>
                        <th className="py-3 px-4 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F5EFEB] text-xs">
                      {filteredUsersList.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-sm text-[#8C767E]">
                            No se encontraron usuarios en esta categoría o búsqueda.
                          </td>
                        </tr>
                      ) : (
                        filteredUsersList.map(u => {
                          const cat = getUserCategory(u);
                          const linkedWedding = weddings.find(w => w.id === u.wedding_id);
                          const assignedWeddingNames = Array.isArray(u.assigned_wedding_ids)
                            ? weddings.filter(w => u.assigned_wedding_ids.includes(w.id)).map(w => w.name)
                            : [];

                          return (
                            <tr key={u.id} className="hover:bg-[#FAF7F6]/80 transition">
                              {/* 1. Nombre & Avatar */}
                              <td className="py-3.5 px-4 font-semibold text-[#4E3841]">
                                <div className="flex items-center space-x-3">
                                  {u.avatar_url ? (
                                    <img
                                      src={u.avatar_url}
                                      alt={u.name}
                                      className="w-9 h-9 rounded-full object-cover border border-[#ECE2E4] shadow-2xs shrink-0"
                                    />
                                  ) : (
                                    <div className={`w-9 h-9 rounded-full font-serif font-bold text-sm flex items-center justify-center shrink-0 border ${
                                      cat === 'EQUIPO'
                                        ? 'bg-[#F7EDEB] text-[#A86B60] border-[#EEDAD6]'
                                        : cat === 'NOVIOS_VLB'
                                        ? 'bg-[#FBF6ED] text-[#8E6D38] border-[#ECDDBF]'
                                        : 'bg-[#F0F4F8] text-[#3A5A78] border-[#D0E0EC]'
                                    }`}>
                                      {u.name?.charAt(0)?.toUpperCase() || 'U'}
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <div className="font-semibold text-[#4E3841] truncate leading-snug flex items-center space-x-1.5">
                                      <span>{u.name}</span>
                                      {u.role === 'NOVIOS' && (
                                        <span className="text-[9px] px-1.5 py-0.2 rounded font-medium bg-[#FAF7F6] border border-[#ECE2E4] text-[#8C767E]">
                                          {u.salutation === 'NOVIO'
                                            ? 'Novio'
                                            : u.salutation === 'NOVIA'
                                            ? 'Novia'
                                            : u.salutation === 'PAREJA'
                                            ? 'Pareja'
                                            : (/[&+/]|(\s+(y|e)\s+)/i.test(u.name || '') ? 'Pareja' : (u.name?.trim()?.split(/\s+/)[0]?.toLowerCase()?.endsWith('a') ? 'Novia' : 'Novio'))}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-[#8C767E] font-mono truncate">
                                      {u.email}
                                    </div>
                                  </div>
                                </div>
                              </td>

                              {/* 2. Tipo & Segmento */}
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                {cat === 'EQUIPO' ? (
                                  <span className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                                    u.role === 'ADMINISTRADOR'
                                      ? 'bg-stone-900 text-white border-stone-800'
                                      : u.role === 'COORDINADOR'
                                      ? 'bg-[#F7EDEB] text-[#A86B60] border-[#ECD9D5]'
                                      : 'bg-[#F5EFEB] text-[#8C767E] border-[#ECE2E4]'
                                  }`}>
                                    <span>{u.role === 'ADMINISTRADOR' ? 'Admin' : u.role === 'COORDINADOR' ? 'Coordinadora VLB' : 'Staff'}</span>
                                  </span>
                                ) : cat === 'NOVIOS_VLB' ? (
                                  <div className="space-y-1">
                                    <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#FBF6ED] text-[#8E6D38] border border-[#ECDDBF]">
                                      <span>Coordinación VLB</span>
                                    </span>
                                    {linkedWedding?.package_type && (
                                      <div className="text-[10px] text-[#8E6D38]/80 font-medium pl-1">
                                        {linkedWedding.package_type}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <div className="space-y-1">
                                    <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F0F4F8] text-[#3A5A78] border border-[#D0E0EC]">
                                      <span>Planner Virtual</span>
                                    </span>
                                    <div className="text-[10px] text-[#3A5A78]/80 font-medium pl-1">
                                      Autónomo
                                    </div>
                                  </div>
                                )}
                              </td>

                              {/* 3. WhatsApp / Teléfono */}
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                {u.phone ? (
                                  <a
                                    href={`https://wa.me/${u.phone.replace(/[^0-9]/g, '')}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center space-x-1.5 text-xs text-[#4E3841] hover:text-emerald-700 transition"
                                  >
                                    <Phone className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>{u.phone}</span>
                                  </a>
                                ) : (
                                  <span className="text-[#8C767E] text-xs">—</span>
                                )}
                              </td>

                              {/* 4. Boda / Cobertura */}
                              <td className="py-3.5 px-4">
                                {u.role === 'NOVIOS' ? (
                                  linkedWedding ? (
                                    <div className="space-y-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setCurrentWedding(linkedWedding);
                                        }}
                                        className="font-medium text-[#4E3841] hover:text-[#C48B81] hover:underline text-left transition flex items-center space-x-1 group cursor-pointer"
                                      >
                                        <span className="truncate max-w-[200px]">{linkedWedding.name}</span>
                                        <ArrowRight className="w-3 h-3 text-[#C48B81] opacity-0 group-hover:opacity-100 transition-opacity" />
                                      </button>
                                      <div className="text-[11px] text-[#8C767E] flex items-center space-x-2">
                                        <span>{linkedWedding.wedding_date || 'Fecha por definir'}</span>
                                        {linkedWedding.has_whatsapp_rsvp && (
                                          <span className="text-[9px] px-1.5 py-0.2 bg-emerald-50 text-emerald-700 rounded-full border border-emerald-200">
                                            RSVP
                                          </span>
                                        )}
                                        {linkedWedding.has_layout_2d && (
                                          <span className="text-[9px] px-1.5 py-0.2 bg-[#F7EDEB] text-[#A86B60] rounded-full border border-[#EEDAD6]">
                                            Plano 2D
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full text-[10px] font-medium border border-amber-200">
                                      Sin boda asignada
                                    </span>
                                  )
                                ) : u.role === 'ADMINISTRADOR' ? (
                                  <span className="text-xs text-[#8C767E] italic">
                                    Acceso total a todas las bodas
                                  </span>
                                ) : assignedWeddingNames.length > 0 ? (
                                  <div className="text-xs text-[#4E3841] font-medium max-w-[220px] truncate" title={assignedWeddingNames.join(', ')}>
                                    {assignedWeddingNames.length} {assignedWeddingNames.length === 1 ? 'boda' : 'bodas'}: {assignedWeddingNames.join(', ')}
                                  </div>
                                ) : (
                                  <span className="text-[#8C767E] text-xs">Sin bodas asignadas</span>
                                )}
                              </td>

                              {/* 5. Acciones */}
                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center space-x-1.5">
                                  {/* Acción destacada: Upgradear a VLB si es Novio Virtual */}
                                  {cat === 'NOVIOS_VIRTUAL' && linkedWedding && (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenUpgrade(u)}
                                      title="Upgradear servicio a Coordinación Presencial Viva la Bride"
                                      className="inline-flex items-center space-x-1 px-3 py-1.5 bg-gradient-to-r from-[#C48B81] to-[#A86B60] hover:from-[#2B2826] hover:to-[#935B50] text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
                                    >
                                      <Sparkles className="w-3.5 h-3.5" />
                                      <span>Cambiar a VLB</span>
                                    </button>
                                  )}

                                  {/* Opción si ya es VLB pero quieren cambiar a virtual */}
                                  {cat === 'NOVIOS_VLB' && linkedWedding && (
                                    <button
                                      type="button"
                                      onClick={() => handleSwitchToVirtual(u)}
                                      title="Cambiar a Planner Virtual Autónomo"
                                      className="inline-flex items-center space-x-1 px-2.5 py-1 text-[11px] text-[#8C767E] hover:text-[#4E3841] bg-[#FAF7F6] hover:bg-[#F2ECE7] border border-[#ECE2E4] rounded-lg transition cursor-pointer"
                                    >
                                      <span>A Virtual</span>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCopiedAccessMsg(false);
                                      setShareAccessData({
                                        name: u.name,
                                        email: u.email,
                                        phone: u.phone,
                                        role: u.role,
                                        weddingName: linkedWedding?.name
                                      });
                                    }}
                                    title="Copiar o enviar mensaje de acceso por WhatsApp"
                                    className="inline-flex items-center space-x-1 text-[#354B38] hover:text-[#243526] bg-[#E8F1E9] hover:bg-[#D7E6D9] font-semibold px-2.5 py-1 rounded-lg border border-[#D3E3D5] transition cursor-pointer"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5" />
                                    <span>WhatsApp</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleResendWelcome(u)}
                                    disabled={sendingWelcomeId === u.id}
                                    title="Enviar o reenviar correo de bienvenida y accesos (con copia de respaldo a Lazo Studio Monterrey)"
                                    className="inline-flex items-center space-x-1 text-[#C48B81] hover:text-[#A86B60] font-semibold px-2.5 py-1 rounded-lg hover:bg-[#FAF7F6] border border-[#ECE2E4] transition cursor-pointer"
                                  >
                                    <Mail className="w-3.5 h-3.5" />
                                    <span>{sendingWelcomeId === u.id ? 'Enviando...' : 'Reenviar Acceso'}</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditUser(u)}
                                    className="inline-flex items-center space-x-1 text-[#8C767E] hover:text-[#4E3841] font-semibold px-2.5 py-1 rounded-lg hover:bg-stone-100 transition cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>Editar</span>
                                  </button>

                                  {u.id !== user?.id && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteUser(u)}
                                      className="inline-flex items-center space-x-1 text-rose-600 hover:text-rose-800 font-semibold px-2 py-1 rounded-lg hover:bg-rose-50 transition cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          );
        })()}

      {/* PESTAÑA: PLANTILLAS LAZO STUDIO */}
      {activeTab === 'plantillas' && user?.role === 'ADMINISTRADOR' && (() => {
        const activeOption = templateOptions.find(o => o.key === selectedTemplateType) || templateOptions[0];
        const isCeremonial = selectedTemplateType === 'Requisitos Ceremoniales';
        const phasesForActive = getCategoriesForType(selectedTemplateType);

        const currentTasksWithIdx = masterChecklist
          .map((item, originalIdx) => ({ item, originalIdx }))
          .filter(({ item }) => {
            const et = (item.event_type || 'Boda Completa').toLowerCase();
            const target = selectedTemplateType.toLowerCase();
            if (target.includes('civil')) return et.includes('civil');
            if (target.includes('despedida')) return et.includes('despedida');
            if (target.includes('baby')) return et.includes('baby');
            if (target.includes('xv') || target.includes('quince')) return et.includes('xv') || et.includes('quince');
            if (target.includes('otro')) return et.includes('otro');
            return !et.includes('civil') && !et.includes('despedida') && !et.includes('baby') && !et.includes('xv') && !et.includes('quince') && !et.includes('otro');
          });

        return (
          <div className="space-y-6">
            {/* Header Principal de Plantillas */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#ECE2E4]">
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#4E3841]">
                    Plantillas de Actividades
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F7EDEB] text-[#A86B60] border border-[#ECD9D5]">
                    Lazo Studio
                  </span>
                </div>
                <p className="text-xs text-[#8C767E] mt-1">
                  Consulta y personaliza rápidamente el checklist de cada tipo de evento antes de asignarlo.
                </p>
              </div>

              {/* Herramientas Secundarias Agrupadas */}
              <div className="flex items-center gap-2 self-start sm:self-auto">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowTemplateToolsDropdown(!showTemplateToolsDropdown)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-[#FAF7F6] border border-[#ECE2E4] rounded-full text-xs font-semibold text-[#4E3841] transition shadow-2xs cursor-pointer select-none"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#C48B81]" />
                    <span>Herramientas Excel</span>
                    <ChevronDown className={`w-3.5 h-3.5 text-[#C48B81] transition-transform duration-200 ${showTemplateToolsDropdown ? 'rotate-180' : ''}`} />
                  </button>

                  {showTemplateToolsDropdown && (
                    <>
                      <div
                        className="fixed inset-0 z-20"
                        onClick={() => setShowTemplateToolsDropdown(false)}
                      />
                      <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-[#ECE2E4] py-1.5 z-30 transition">
                        <button
                          type="button"
                          onClick={() => {
                            setShowTemplateToolsDropdown(false);
                            handleDownloadTemplatesExcel();
                          }}
                          className="w-full text-left px-4 py-2.5 text-xs hover:bg-[#FAF7F6] text-[#4E3841] flex items-center gap-2 transition cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-[#C48B81]" />
                          <span>Descargar Excel</span>
                        </button>

                        <label className="w-full text-left px-4 py-2.5 text-xs hover:bg-[#FAF7F6] text-[#4E3841] flex items-center gap-2 transition cursor-pointer">
                          <Upload className="w-3.5 h-3.5 text-[#C48B81]" />
                          <span>{importingExcel ? 'Cargando...' : 'Subir Excel'}</span>
                          <input
                            type="file"
                            accept=".xlsx,.xls,.csv"
                            onChange={e => {
                              setShowTemplateToolsDropdown(false);
                              handleUploadTemplatesExcel(e);
                            }}
                            disabled={importingExcel}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleSyncTemplatesToWeddings}
                  disabled={syncingTemplates}
                  className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-full bg-[#8F606A] hover:bg-[#7B505A] text-white text-xs font-semibold shadow-xs transition cursor-pointer"
                  title="Sincronizar cambios a eventos activos"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingTemplates ? 'animate-spin' : ''}`} />
                  <span>{syncingTemplates ? 'Sincronizando...' : 'Aplicar a Eventos'}</span>
                </button>
              </div>
            </div>

            {catalogMsg && (
              <div className="p-4 rounded-2xl bg-[#E5EDE6] border border-[#D5E2D7] text-[#384C3A] text-xs font-semibold flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 text-[#384C3A] shrink-0" />
                <span>{catalogMsg}</span>
              </div>
            )}

            {/* Selector Visual Rápido por Tipo de Evento (Cuadrícula de Tarjetas Limpias) */}
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#8C767E] mb-2.5">
                Selecciona el tipo de evento a consultar:
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5">
                {templateOptions.map(opt => {
                  const count = getTemplateCount(opt.key);
                  const active = selectedTemplateType === opt.key;
                  const phaseCount = getCategoriesForType(opt.key).length;

                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        setSelectedTemplateType(opt.key);
                        setShowQuickAddActivity(false);
                        const cats = getCategoriesForType(opt.key);
                        if (cats.length > 0) {
                          setNewMasterTask(prev => ({ ...prev, category: cats[0] }));
                        }
                      }}
                      className={`p-3 rounded-2xl text-left border transition cursor-pointer flex flex-col justify-between select-none ${
                        active
                          ? 'bg-white border-[#C48B81] shadow-md ring-2 ring-[#C48B81]/15'
                          : 'bg-[#FAF7F6] border-[#ECE2E4] hover:bg-white hover:border-[#CCDACC]'
                      }`}
                    >
                      <div>
                        <div className={`text-[10px] font-bold uppercase tracking-wider ${
                          active ? 'text-[#C48B81]' : 'text-[#8C767E]'
                        }`}>
                          {opt.typeLabel}
                        </div>
                        <div className="font-serif text-sm font-bold text-[#4E3841] mt-0.5 leading-snug">
                          {opt.name}
                        </div>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between text-[11px]">
                        <span className={`px-2 py-0.5 rounded-full font-bold ${
                          active ? 'bg-[#F7EDEB] text-[#A86B60]' : 'bg-[#F2E8EA] text-[#8C767E]'
                        }`}>
                          {count} {opt.key === 'Requisitos Ceremoniales' ? 'req.' : 'act.'}
                        </span>
                        {opt.key !== 'Requisitos Ceremoniales' && (
                          <span className="text-[10px] text-[#A39690]">{phaseCount} fases</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* PANEL ENFOCADO: 1. SI ES REQUISITOS CEREMONIALES */}
            {isCeremonial ? (
              <div className="bg-white rounded-3xl border border-[#ECE2E4] p-5 sm:p-7 shadow-2xs space-y-6">
                <div className="pb-4 border-b border-[#F2ECE7]">
                  <div className="flex items-center gap-3">
                    <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#4E3841]">
                      Requisitos Ceremoniales
                    </h3>
                    <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-[#F7EDEB] text-[#A86B60]">
                      {masterCivilReqs.length + masterReligiousReqs.length} requisitos
                    </span>
                  </div>
                  <p className="text-xs text-[#8C767E] mt-1">
                    Documentación oficial de Registro Civil y requisitos eclesiásticos exclusivos para bodas y ceremonias.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Requisitos Ceremonia Civil */}
                  <div className="p-5 rounded-2xl bg-[#FAF7F6] border border-[#ECE2E4]">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="font-serif text-base font-bold text-[#4E3841]">
                        Requisitos de Ceremonia Civil
                      </h4>
                      <span className="text-[11px] font-semibold text-[#A86B60] bg-[#F7EDEB] px-2 py-0.5 rounded-full">
                        {masterCivilReqs.length}
                      </span>
                    </div>
                    <p className="text-xs text-[#8C767E] mb-3">
                      Documentación requerida para el acta de matrimonio ante el Juez.
                    </p>

                    <form onSubmit={handleAddMasterCivilReq} className="flex gap-2 mb-3">
                      <input
                        type="text"
                        placeholder="Nuevo requisito civil (ej. Exámenes prenupciales)..."
                        value={newMasterCivilReq}
                        onChange={e => setNewMasterCivilReq(e.target.value)}
                        className="flex-1 px-3 py-2 border border-[#ECE2E4] rounded-xl text-xs bg-white text-[#4E3841] focus:outline-none focus:border-[#C48B81]"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 bg-[#8F606A] hover:bg-[#1A1817] text-white text-xs font-semibold rounded-xl transition cursor-pointer shrink-0"
                      >
                        Agregar
                      </button>
                    </form>

                    <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1 divide-y divide-[#ECE2E4]">
                      {masterCivilReqs.map((req, idx) => (
                        <div key={idx} className="pt-2 first:pt-0 flex items-center justify-between gap-2 text-xs">
                          {editingCivilIdx === idx ? (
                            <div className="flex-1 flex items-center gap-2">
                              <input
                                type="text"
                                value={editingCivilText}
                                onChange={e => setEditingCivilText(e.target.value)}
                                className="flex-1 px-2.5 py-1 border border-[#ECE2E4] rounded-lg text-xs bg-white text-[#4E3841]"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveEditCivilReq(idx)}
                                className="px-2.5 py-1 bg-[#8F606A] text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                              >
                                Guardar
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCivilIdx(null)}
                                className="p-1 text-[#8C767E]"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-center gap-2 flex-1 min-w-0">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#C48B81] shrink-0" />
                                <span className="text-[#4E3841] font-medium leading-relaxed">{req}</span>
                              </div>
                              <div className="flex items-center space-x-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCivilIdx(idx);
                                    setEditingCivilText(req);
                                  }}
                                  className="text-[#8C767E] hover:text-[#4E3841] p-1 rounded transition cursor-pointer"
                                  title="Editar"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveMasterCivilReq(idx)}
                                  className="text-[#8C767E] hover:text-rose-600 p-1 rounded transition cursor-pointer"
                                  title="Eliminar"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Requisitos Ceremonia Religiosa */}
                  <div className="p-5 rounded-2xl bg-[#FAF7F6] border border-[#ECE2E4]">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="font-serif text-base font-bold text-[#4E3841]">
                        Requisitos de Ceremonia Religiosa
                      </h4>
                      <span className="text-[11px] font-semibold text-[#A86B60] bg-[#F7EDEB] px-2 py-0.5 rounded-full">
                        {masterReligiousReqs.length}
                      </span>
                    </div>
                    <p className="text-xs text-[#8C767E] mb-3">
                      Requisitos eclesiásticos y trámites para matrimonio por la iglesia.
                    </p>

                    <form onSubmit={handleAddMasterReligiousReq} className="flex gap-2 mb-3">
                      <input
                        type="text"
                        placeholder="Nuevo requisito religioso (ej. Fe de bautismo actualizada)..."
                        value={newMasterReligiousReq}
                        onChange={e => setNewMasterReligiousReq(e.target.value)}
                        className="flex-1 px-3 py-2 border border-[#ECE2E4] rounded-xl text-xs bg-white text-[#4E3841] focus:outline-none focus:border-[#C48B81]"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 bg-[#8F606A] hover:bg-[#1A1817] text-white text-xs font-semibold rounded-xl transition cursor-pointer shrink-0"
                      >
                        Agregar
                      </button>
                    </form>

                    <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1 divide-y divide-[#ECE2E4]">
                      {masterReligiousReqs.map((req, idx) => (
                        <div key={idx} className="pt-2 first:pt-0 flex items-center justify-between gap-2 text-xs">
                          {editingReligiousIdx === idx ? (
                            <div className="flex-1 flex items-center gap-2">
                              <input
                                type="text"
                                value={editingReligiousText}
                                onChange={e => setEditingReligiousText(e.target.value)}
                                className="flex-1 px-2.5 py-1 border border-[#ECE2E4] rounded-lg text-xs bg-white text-[#4E3841]"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveEditReligiousReq(idx)}
                                className="px-2.5 py-1 bg-[#8F606A] text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                              >
                                Guardar
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingReligiousIdx(null)}
                                className="p-1 text-[#8C767E]"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-center gap-2 flex-1 min-w-0">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#C48B81] shrink-0" />
                                <span className="text-[#4E3841] font-medium leading-relaxed">{req}</span>
                              </div>
                              <div className="flex items-center space-x-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingReligiousIdx(idx);
                                    setEditingReligiousText(req);
                                  }}
                                  className="text-[#8C767E] hover:text-[#4E3841] p-1 rounded transition cursor-pointer"
                                  title="Editar"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveMasterReligiousReq(idx)}
                                  className="text-[#8C767E] hover:text-rose-600 p-1 rounded transition cursor-pointer"
                                  title="Eliminar"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* PANEL ENFOCADO: 2. PLANTILLA DEL EVENTO SELECCIONADO */
              <div className="bg-white rounded-3xl border border-[#ECE2E4] p-5 sm:p-7 shadow-2xs space-y-4">
                {/* Barra Superior de la Plantilla Activa */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#F2ECE7]">
                  <div>
                    <div className="flex items-center gap-3">
                      <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#4E3841]">
                        {activeOption.name}
                      </h3>
                      <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-[#F7EDEB] text-[#A86B60]">
                        {currentTasksWithIdx.length} actividades
                      </span>
                    </div>
                    <p className="text-xs text-[#8C767E] mt-1">
                      {activeOption.desc}
                    </p>
                  </div>

                  {/* Buscador interno y botón de agregar */}
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <div className="relative flex-1 sm:w-60">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#8C767E]" />
                      <input
                        type="text"
                        placeholder="Buscar actividad..."
                        value={templateSearchQuery}
                        onChange={e => setTemplateSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-[#FAF7F6] border border-[#ECE2E4] rounded-full text-xs text-[#4E3841] placeholder-[#7D6F6B]/70 focus:outline-none focus:border-[#C48B81]"
                      />
                      {templateSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setTemplateSearchQuery('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8C767E] hover:text-[#4E3841]"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowQuickAddActivity(!showQuickAddActivity)}
                      className="px-4 py-2 bg-[#8F606A] hover:bg-[#1A1817] text-white rounded-full text-xs font-semibold transition cursor-pointer shrink-0 flex items-center gap-1.5 shadow-2xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Nueva actividad</span>
                    </button>
                  </div>
                </div>

                {/* Formulario Desplegable Rápido (Solo se abre con '+ Nueva actividad') */}
                {showQuickAddActivity && (
                  <form
                    onSubmit={e => {
                      handleAddMasterTask(e);
                      setShowQuickAddActivity(false);
                    }}
                    className="p-4 rounded-2xl bg-[#FAF7F6] border border-[#ECE2E4] transition"
                  >
                    <div className="text-xs font-semibold text-[#4E3841] mb-2.5">
                      Agregar actividad a la plantilla de {activeOption.name}:
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <select
                        value={newMasterTask.category}
                        onChange={e => setNewMasterTask({ ...newMasterTask, category: e.target.value })}
                        className="sm:w-1/3 px-3 py-2 bg-white border border-[#ECE2E4] rounded-xl text-xs text-[#4E3841] focus:outline-none focus:border-[#C48B81]"
                      >
                        {phasesForActive.map(cat => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        placeholder="Nombre de la actividad (ej. Degustación de banquete)..."
                        value={newMasterTask.title}
                        onChange={e => setNewMasterTask({ ...newMasterTask, title: e.target.value })}
                        className="flex-1 px-3 py-2 bg-white border border-[#ECE2E4] rounded-xl text-xs text-[#4E3841] focus:outline-none focus:border-[#C48B81]"
                        autoFocus
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="submit"
                          className="px-4 py-2 bg-[#8F606A] hover:bg-[#7B505A] text-white text-xs font-semibold rounded-xl transition cursor-pointer"
                        >
                          Guardar
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowQuickAddActivity(false)}
                          className="px-3 py-2 bg-white border border-[#ECE2E4] text-[#8C767E] text-xs font-semibold rounded-xl hover:bg-[#F2ECE7] transition cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {/* Fila de Resumen de Fases y Toggle de Expandir Todo */}
                <div className="flex items-center justify-between py-2 text-xs text-[#8C767E]">
                  <span>Fases mensuales organizadas cronológicamente:</span>
                  <button
                    type="button"
                    onClick={handleToggleAllPhases}
                    className="hover:text-[#4E3841] font-semibold underline decoration-[#C48B81]/40 transition cursor-pointer"
                  >
                    {allPhasesExpanded ? 'Colapsar todas' : 'Expandir todas'}
                  </button>
                </div>

                {/* Acordeones Mensuales por Fase */}
                <div className="space-y-3">
                  {phasesForActive.map((phase, phaseIdx) => {
                    const phaseTasks = currentTasksWithIdx.filter(({ item }) => {
                      const matchesCategory = (item.category || '').toLowerCase() === phase.toLowerCase();
                      if (!matchesCategory) return false;
                      if (!templateSearchQuery.trim()) return true;
                      return item.title.toLowerCase().includes(templateSearchQuery.toLowerCase());
                    });

                    // Si hay búsqueda activa y no hay coincidencias en esta fase, la ocultamos para despejar
                    if (templateSearchQuery.trim() && phaseTasks.length === 0) {
                      return null;
                    }

                    const isOpen = expandedPhases[phase] !== undefined ? expandedPhases[phase] : (allPhasesExpanded || phaseIdx === 0);

                    return (
                      <div
                        key={phase}
                        className="bg-white rounded-2xl border border-[#ECE2E4] overflow-hidden transition-all shadow-2xs"
                      >
                        <div
                          onClick={() => togglePhase(phase)}
                          className="p-3.5 sm:p-4 flex items-center justify-between cursor-pointer hover:bg-[#FAF7F6] transition select-none bg-[#FAF7F6]/50"
                        >
                          <div className="flex items-center gap-3">
                            <div className={`w-6 h-6 rounded-full flex items-center justify-center font-serif font-bold text-xs ${
                              isOpen ? 'bg-[#F7EDEB] text-[#A86B60]' : 'bg-[#F2ECE7] text-[#8C767E]'
                            }`}>
                              {phaseIdx + 1}
                            </div>
                            <h4 className="font-serif text-sm sm:text-base font-bold text-[#4E3841]">
                              {phase}
                            </h4>
                          </div>

                          <div className="flex items-center gap-3">
                            <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                              phaseTasks.length > 0 ? 'bg-[#F7EDEB] text-[#A86B60]' : 'bg-[#F2ECE7] text-[#8C767E]'
                            }`}>
                              {phaseTasks.length} {phaseTasks.length === 1 ? 'actividad' : 'actividades'}
                            </span>
                            <ChevronDown className={`w-4 h-4 text-[#8C767E] transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
                          </div>
                        </div>

                        {isOpen && (
                          <div className="px-4 py-2 border-t border-[#F2ECE7] divide-y divide-[#F2ECE7]">
                            {phaseTasks.length === 0 ? (
                              <div className="py-3 text-center text-xs text-[#8C767E] italic">
                                No hay actividades en esta fase.
                              </div>
                            ) : (
                              phaseTasks.map(({ item, originalIdx }) => (
                                <div key={originalIdx} className="py-2.5 flex items-center justify-between gap-3 text-xs group">
                                  {editingTaskIdx === originalIdx ? (
                                    <div className="flex-1 flex flex-col sm:flex-row items-center gap-2">
                                      <select
                                        value={editingTaskDraft.category}
                                        onChange={e => setEditingTaskDraft({ ...editingTaskDraft, category: e.target.value })}
                                        className="w-full sm:w-1/3 px-2.5 py-1.5 border border-[#ECE2E4] rounded-lg text-xs bg-[#FAF7F6] text-[#4E3841]"
                                      >
                                        {phasesForActive.map(cat => (
                                          <option key={cat} value={cat}>{cat}</option>
                                        ))}
                                      </select>
                                      <input
                                        type="text"
                                        value={editingTaskDraft.title}
                                        onChange={e => setEditingTaskDraft({ ...editingTaskDraft, title: e.target.value })}
                                        className="w-full sm:flex-1 px-2.5 py-1.5 border border-[#ECE2E4] rounded-lg text-xs bg-[#FAF7F6] text-[#4E3841]"
                                      />
                                      <div className="flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => handleSaveEditMasterTask(originalIdx)}
                                          className="px-3 py-1 bg-[#8F606A] text-white rounded-lg text-xs font-semibold cursor-pointer"
                                        >
                                          Guardar
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setEditingTaskIdx(null)}
                                          className="p-1 text-[#8C767E] hover:text-[#4E3841]"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    <>
                                      <div className="flex items-center gap-2.5 flex-1 min-w-0">
                                        <span className="w-1.5 h-1.5 rounded-full bg-[#C48B81] shrink-0" />
                                        <span className="text-[#4E3841] font-medium leading-relaxed">
                                          {item.title}
                                        </span>
                                      </div>
                                      <div className="flex items-center space-x-1 opacity-70 group-hover:opacity-100 transition shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => handleStartEditMasterTask(originalIdx)}
                                          className="text-[#8C767E] hover:text-[#4E3841] p-1.5 rounded-lg hover:bg-[#F2ECE7] transition cursor-pointer"
                                          title="Editar actividad"
                                        >
                                          <Edit3 className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveMasterTask(originalIdx)}
                                          className="text-[#8C767E] hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition cursor-pointer"
                                          title="Eliminar actividad"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </>
                                  )}
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* PESTAÑA: CATÁLOGOS */}
      {activeTab === 'catalogos' && user?.role === 'ADMINISTRADOR' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-[#ECE2E4]">
            <div className="flex items-center space-x-3.5">
              <div>
                <h2 className="font-serif text-2xl font-bold text-[#4E3841]">Catálogos Lazo Studio</h2>
                <p className="text-xs text-[#8C767E] mt-0.5">Especialidades de proveedores y paquetes de reuniones de novios.</p>
              </div>
            </div>
            <button
              onClick={() => setActiveTab('weddings')}
              className="text-xs font-semibold text-[#C48B81] hover:underline cursor-pointer"
            >
              ← Volver a Bodas
            </button>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Catálogo de Tipos de Proveedor */}
            <div className="luxury-card rounded-3xl p-6 border border-stone-200">
              <span className="text-[10px] uppercase font-bold tracking-widest text-stone-400">Catálogo Operativo</span>
              <h3 className="font-serif text-xl font-bold text-stone-900 mt-0.5">Especialidades de Proveedores</h3>
              <form onSubmit={handleAddVendorType} className="flex gap-2 mt-4 mb-4">
                <input
                  type="text"
                  placeholder="Agregar categoría (ej. Pirotecnia)..."
                  value={newVendorType}
                  onChange={e => setNewVendorType(e.target.value)}
                  className="flex-1 px-3 py-2 border border-stone-300 rounded-xl text-xs"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#8F606A] text-white text-xs font-semibold rounded-xl hover:bg-[#A86B60] shadow-xs transition cursor-pointer"
                >
                  Agregar
                </button>
              </form>
              <div className="flex flex-wrap gap-2">
                {vendorTypes.map(t => (
                  <span
                    key={t}
                    className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-stone-100 text-stone-800 text-xs font-medium border border-stone-200"
                  >
                    <span>{t}</span>
                    <button
                      onClick={() => handleRemoveVendorType(t)}
                      className="text-stone-400 hover:text-rose-600 ml-1"
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Catálogo de Paquetes y Modalidades de Servicio */}
            <div className="luxury-card rounded-3xl p-6 border border-stone-200">
              <span className="text-[10px] uppercase font-bold tracking-widest text-stone-400">Estructura Comercial SaaS</span>
              <h3 className="font-serif text-xl font-bold text-stone-900 mt-0.5">Modalidades y Paquetes de Servicio</h3>
              <p className="text-xs text-stone-500 mt-1">
                Lazo Studio soporta tanto novios externos (Planner Virtual) como clientes de coordinación presencial con reuniones asignadas.
              </p>

              {/* Modalidad Digital Base fija */}
              <div className="mt-4 p-4 rounded-2xl bg-gradient-to-br from-[#FAF8F5] to-[#F7EDEB]/60 border border-[#ECD9D5]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#6E8C70]" />
                    <span className="font-serif font-bold text-sm text-[#4E3841]">Planner Virtual Autónomo</span>
                  </div>
                  <span className="text-[10px] uppercase font-bold text-[#A86B60] bg-white px-2.5 py-0.5 rounded-full border border-[#ECD9D5]">
                    Modalidad Base SaaS
                  </span>
                </div>
                <p className="text-xs text-[#8C767E] mt-1.5 leading-relaxed">
                  Para novios que solo compran el acceso a la plataforma digital. Incluye la suite completa de Checklist, Presupuesto, Invitados, Mesas, Proveedores y Cronograma (0 reuniones con equipo Lazo Studio).
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] text-[#A86B60]">
                  <span className="bg-white/80 px-2 py-0.5 rounded-lg border border-[#ECD9D5]">✓ Suite digital completa</span>
                  <span className="bg-white/80 px-2 py-0.5 rounded-lg border border-[#ECD9D5]">✓ Sin reuniones incluidas</span>
                  <span className="bg-white/80 px-2 py-0.5 rounded-lg border border-[#ECD9D5]">✓ Upsell a Envío RSVP e Invitaciones</span>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-[#ECE2E4]">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#4E3841]">
                    Paquetes de Coordinación Viva la Bride
                  </div>
                  <span className="text-[11px] text-[#8C767E]">
                    Con reuniones 1 a 1 incluidas
                  </span>
                </div>
                <p className="text-xs text-[#8C767E] mb-3">
                  Crea o personaliza los paquetes comerciales para clientes que contratan asesoría o coordinación presencial con Viva la Bride.
                </p>
              </div>

              <form onSubmit={handleAddPackage} className="space-y-2.5 mb-5 p-4 rounded-2xl bg-[#F9F6F2] border border-[#ECE2E4]">
                <div className="text-[10px] font-bold uppercase tracking-widest text-[#A86B60]">Crear Nuevo Paquete de Coordinación</div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <div className="sm:col-span-5">
                    <input
                      type="text"
                      placeholder="Nombre del paquete (ej. Integral)"
                      value={newPackage.name}
                      onChange={e => setNewPackage({ ...newPackage, name: e.target.value })}
                      className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs bg-white"
                    />
                  </div>
                  <div className="sm:col-span-4 flex items-center gap-2">
                    {!newPackage.isUnlimited && (
                      <input
                        type="number"
                        min={0}
                        placeholder="Reuniones"
                        value={newPackage.maxMeetings}
                        onChange={e => {
                          const val = e.target.value === '' ? 0 : parseInt(e.target.value, 10);
                          setNewPackage({ ...newPackage, maxMeetings: isNaN(val) ? 0 : Math.max(0, val) });
                        }}
                        className="w-20 px-2.5 py-2 border border-stone-300 rounded-xl text-xs bg-white"
                      />
                    )}
                    <label className="flex items-center space-x-1.5 text-xs text-stone-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={newPackage.isUnlimited}
                        onChange={e => setNewPackage({ ...newPackage, isUnlimited: e.target.checked })}
                        className="rounded border-stone-300 text-stone-900"
                      />
                      <span>Ilimitadas</span>
                    </label>
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="submit"
                      className="w-full px-3 py-2 bg-[#8F606A] text-white text-xs font-semibold rounded-xl hover:bg-[#A86B60] shadow-xs transition cursor-pointer"
                    >
                      + Añadir Paquete
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="Descripción breve (ej. 6 reuniones detalladas con equipo Lazo Studio)"
                  value={newPackage.description}
                  onChange={e => setNewPackage({ ...newPackage, description: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs bg-white"
                />
                <textarea
                  rows={3}
                  placeholder={"Todo lo que incluye este paquete (escribe un punto por renglón):\n• Seguimiento de proveedores y pagos\n• Confirmación de invitados (RSVP) y layout\n• Coordinación integral Día Boda"}
                  value={newPackage.includesText}
                  onChange={e => setNewPackage({ ...newPackage, includesText: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs bg-white"
                />
              </form>

              <div className="space-y-3">
                {meetingPackages.map((pkg, idx) => (
                  <div key={idx} className="p-4 rounded-2xl bg-stone-50 border border-stone-200 text-xs">
                    {editingPkgIdx === idx ? (
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-widest text-[#A86B60]">Editando Paquete</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                          <div className="sm:col-span-6">
                            <label className="block text-[10px] font-bold text-stone-500 uppercase mb-1">Nombre del Paquete</label>
                            <input
                              type="text"
                              value={editingPkgDraft.name}
                              onChange={e => setEditingPkgDraft({ ...editingPkgDraft, name: e.target.value })}
                              className="w-full px-3 py-1.5 border border-stone-300 rounded-xl text-xs bg-white"
                            />
                          </div>
                          <div className="sm:col-span-6">
                            <label className="block text-[10px] font-bold text-stone-500 uppercase mb-1">Cantidad de Reuniones</label>
                            <div className="flex items-center gap-2.5">
                              {!editingPkgDraft.isUnlimited && (
                                <input
                                  type="number"
                                  min={0}
                                  value={editingPkgDraft.maxMeetings}
                                  onChange={e => {
                                    const val = e.target.value === '' ? 0 : parseInt(e.target.value, 10);
                                    setEditingPkgDraft({ ...editingPkgDraft, maxMeetings: isNaN(val) ? 0 : Math.max(0, val) });
                                  }}
                                  className="w-24 px-3 py-1.5 border border-stone-300 rounded-xl text-xs bg-white"
                                />
                              )}
                              <label className="flex items-center space-x-1.5 text-xs text-stone-700 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={editingPkgDraft.isUnlimited}
                                  onChange={e => setEditingPkgDraft({ ...editingPkgDraft, isUnlimited: e.target.checked })}
                                  className="rounded border-stone-300 text-stone-900"
                                />
                                <span>Reuniones ilimitadas</span>
                              </label>
                            </div>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-stone-500 uppercase mb-1">Descripción Breve</label>
                          <input
                            type="text"
                            value={editingPkgDraft.description}
                            onChange={e => setEditingPkgDraft({ ...editingPkgDraft, description: e.target.value })}
                            placeholder="Resumen corto del paquete..."
                            className="w-full px-3 py-1.5 border border-stone-300 rounded-xl text-xs bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-stone-500 uppercase mb-1">
                            Todo lo que incluye (escribe un beneficio por renglón)
                          </label>
                          <textarea
                            rows={4}
                            value={editingPkgDraft.includesText}
                            onChange={e => setEditingPkgDraft({ ...editingPkgDraft, includesText: e.target.value })}
                            placeholder={"Escribe cada servicio o entregable en un renglón:\nSesiones de planeación\nConfirmación de invitados RSVP\nCoordinación Día Boda"}
                            className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs bg-white"
                          />
                        </div>
                        <div className="flex justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setEditingPkgIdx(null)}
                            className="px-3 py-1.5 rounded-xl border border-stone-300 text-stone-600 hover:bg-stone-100 text-xs font-medium"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEditPackage(idx)}
                            className="px-4 py-1.5 rounded-xl bg-[#8F606A] text-white hover:bg-[#A86B60] text-xs font-semibold shadow-xs transition cursor-pointer"
                          >
                            Guardar Cambios
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-stone-900 text-sm">
                              {pkg.name}{' '}
                              <span className="text-xs font-semibold text-[#A86B60] bg-[#EFE2DF] px-2 py-0.5 rounded-full ml-1">
                                {pkg.maxMeetings >= 999 ? 'Ilimitadas' : `${pkg.maxMeetings} reuniones`}
                              </span>
                            </div>
                            <div className="text-stone-500 text-[11px] mt-0.5">{pkg.description}</div>
                          </div>
                          <div className="flex items-center space-x-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleStartEditPackage(idx)}
                              className="text-stone-500 hover:text-stone-900 p-1.5 rounded-lg hover:bg-stone-200/60 transition"
                              title="Editar paquete y lo que incluye"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemovePackage(pkg.name)}
                              className="text-stone-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition"
                              title="Eliminar paquete"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                        {Array.isArray(pkg.includes) && pkg.includes.length > 0 && (
                          <ul className="mt-2.5 pt-2.5 border-t border-stone-200/80 space-y-1 text-[11px] text-stone-700">
                            {pkg.includes.map((inc, i) => (
                              <li key={i} className="flex items-start space-x-1.5">
                                <span className="text-[#A86B60] font-bold">✓</span>
                                <span>{inc}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PESTAÑA: AJUSTES Y COPIAS DE SEGURIDAD */}
      {activeTab === 'ajustes' && user?.role === 'ADMINISTRADOR' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#ECE2E4]">
            <div className="flex items-center space-x-3.5 min-w-0">
              <div>
                <h2 className="font-serif text-2xl font-bold text-[#4E3841]">Ajustes y Copias de Seguridad</h2>
                <p className="text-xs text-[#8C767E] mt-0.5">Respaldo general del sistema, restauración de base de datos y auditoría global.</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  window.location.href = '/?preview_landing=1';
                }}
                className="px-3.5 py-1.5 rounded-full bg-[#8F606A] hover:bg-[#191716] text-white text-xs font-medium transition cursor-pointer"
              >
                Ver Vista Previa de Portada →
              </button>
              <button
                onClick={() => setActiveTab('weddings')}
                className="text-xs font-semibold text-[#C48B81] hover:underline cursor-pointer"
              >
                ← Volver a Eventos
              </button>
            </div>
          </div>

          {/* Códigos de Descuento / Cupones MercadoPago */}
          <CouponsAdminPanel token={token} />

          {/* Simplified Backup Card */}
          <div className="luxury-card rounded-3xl p-6 border border-stone-200">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-widest text-stone-400">Protección de Información</span>
                <h3 className="font-serif text-xl font-bold text-stone-900 mt-0.5">Copia de Seguridad Integral (LAZO + Viva la Bride)</h3>
                <p className="text-xs text-stone-500 mt-1">
                  Descarga a tu computadora un respaldo completo de toda tu plataforma: bodas, invitados, mesas, pagos y presupuesto, así como tus cotizaciones, proyectos, documentos y catálogo de Viva la Bride.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={handleDownloadBackup}
                  className="inline-flex items-center space-x-2 px-4 py-2.5 bg-[#8F606A] hover:bg-[#7B505A] text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Descargar Copia de Seguridad</span>
                </button>
                <label className="inline-flex items-center space-x-2 px-4 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold uppercase tracking-wider rounded-xl border border-stone-300 cursor-pointer transition">
                  <Upload className="w-4 h-4" />
                  <span>Cargar Copia Anterior</span>
                  <input type="file" accept=".json" onChange={handleRestoreBackupFile} className="hidden" />
                </label>
              </div>
            </div>

            {restoreMsg && (
              <div className="mt-4 p-3 rounded-xl bg-[#E5EDE6] border border-[#D5E2D7] text-[#384C3A] text-xs font-semibold">
                {restoreMsg}
              </div>
            )}
          </div>

          {/* Global Audit Trail */}
          <div className="luxury-card rounded-3xl p-6 border border-stone-200">
            <div className="flex items-center space-x-2 mb-4">
              <History className="w-5 h-5 text-stone-700" />
              <h3 className="font-serif text-xl font-bold text-stone-900">Bitácora Global de Actividad Lazo Studio</h3>
            </div>
            <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 text-[11px] font-bold uppercase tracking-wider text-stone-400">
                    <th className="py-2.5 px-3">Fecha / Hora</th>
                    <th className="py-2.5 px-3">Usuario</th>
                    <th className="py-2.5 px-3">Boda</th>
                    <th className="py-2.5 px-3">Acción</th>
                    <th className="py-2.5 px-3">Detalle Operativo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-xs">
                  {globalLogs.map(log => (
                    <tr key={log.id} className="hover:bg-stone-50">
                      <td className="py-2.5 px-3 text-stone-500 font-mono text-[11px]">
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-stone-800">{log.user_name}</td>
                      <td className="py-2.5 px-3 text-stone-600">{log.wedding_name || 'Global Lazo'}</td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-800 font-mono text-[10px] font-bold">
                          {log.action}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-stone-700">{log.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Crear / Editar Usuario */}
      {showUserModal && (
        <div className="fixed inset-0 bg-stone-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200 max-h-[90vh] overflow-y-auto">
            <h3 className="font-serif text-xl font-bold text-stone-900 mb-4">
              {editingUser ? 'Editar Usuario' : 'Crear Nuevo Usuario'}
            </h3>
            {userError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 text-rose-800 text-xs border border-rose-200">
                {userError}
              </div>
            )}
            <form onSubmit={handleSaveUser} className="space-y-3">
              <div className="flex items-center space-x-3 pb-3 border-b border-stone-100">
                {userForm.avatar_url ? (
                  <img
                    src={userForm.avatar_url}
                    alt={userForm.name}
                    className="w-12 h-12 rounded-full object-cover border border-[#CCDACC] shadow-2xs shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-[#EFE2DF] text-[#A86B60] font-serif font-bold text-lg flex items-center justify-center border border-[#ECE2E4] shrink-0">
                    {userForm.name?.charAt(0)?.toUpperCase() || 'U'}
                  </div>
                )}
                <div>
                  <div className="text-xs font-bold text-stone-800">{userForm.name || 'Nuevo Miembro'}</div>
                  <div className="text-[11px] text-stone-500">
                    {userForm.avatar_url ? 'Foto de perfil personalizada activa' : 'Sin foto cargada (usa inicial)'}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Nombre Completo *</label>
                <input
                  type="text"
                  required
                  value={userForm.name}
                  onChange={e => setUserForm({ ...userForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={userForm.email}
                  onChange={e => setUserForm({ ...userForm, email: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  {editingUser ? 'Nueva Contraseña (dejar en blanco para mantener actual)' : 'Contraseña *'}
                </label>
                <input
                  type="password"
                  required={!editingUser}
                  value={userForm.password}
                  onChange={e => setUserForm({ ...userForm, password: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Rol *</label>
                  <select
                    value={userForm.role}
                    onChange={e => setUserForm({ ...userForm, role: e.target.value as User['role'] })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs"
                  >
                    <option value="ADMINISTRADOR">ADMINISTRADOR</option>
                    <option value="COORDINADOR">COORDINADOR</option>
                    <option value="STAFF">STAFF</option>
                    <option value="NOVIOS">NOVIOS</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">WhatsApp / Teléfono</label>
                  <input
                    type="text"
                    placeholder="+52 55..."
                    value={userForm.phone}
                    onChange={e => setUserForm({ ...userForm, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Tratamiento / Identificación (Novio, Novia o Pareja)
                </label>
                <select
                  value={userForm.salutation}
                  onChange={e => setUserForm({ ...userForm, salutation: e.target.value as any })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs bg-white text-stone-800"
                >
                  <option value="AUTO">Automático (Detectar por el nombre)</option>
                  <option value="NOVIO">Novio (Masculino: "¡Bienvenido a tu portal!")</option>
                  <option value="NOVIA">Novia (Femenino: "¡Bienvenida a tu portal!")</option>
                  <option value="PAREJA">Pareja / Ambos (Plural: "¡Bienvenidos a su portal!")</option>
                </select>
                <p className="text-[10px] text-stone-500 mt-1">
                  Garantiza que el saludo sea exacto ("Bienvenido" o "Bienvenida") según quién esté registrado.
                </p>
              </div>
              {userForm.role === 'NOVIOS' && (
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Asignar Boda Exclusiva *</label>
                  <select
                    required
                    value={userForm.wedding_id}
                    onChange={e => setUserForm({ ...userForm, wedding_id: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs"
                  >
                    <option value="">Selecciona la boda de estos novios...</option>
                    {weddings.map(w => (
                      <option key={w.id} value={w.id}>{w.name} ({w.wedding_date})</option>
                    ))}
                  </select>
                </div>
              )}
              {(userForm.role === 'COORDINADOR' || userForm.role === 'STAFF') && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">Cargo / Función en el Equipo Lazo</label>
                    <input
                      type="text"
                      placeholder="Ej. Coordinadora Senior, Staff Día Boda..."
                      value={userForm.assigned_role}
                      onChange={e => setUserForm({ ...userForm, assigned_role: e.target.value })}
                      className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">Bodas Asignadas a este Miembro</label>
                    <div className="max-h-36 overflow-y-auto space-y-1.5 p-2.5 border border-stone-200 rounded-xl bg-stone-50">
                      {weddings.map(w => (
                        <label key={w.id} className="flex items-center space-x-2 text-xs text-stone-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={userForm.assigned_wedding_ids.includes(w.id)}
                            onChange={() => handleToggleAssignedWedding(w.id)}
                            className="rounded border-stone-300 text-stone-900"
                          />
                          <span>{w.name} <span className="text-stone-400">({w.wedding_date})</span></span>
                        </label>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {!editingUser && (
                <div className="p-3 bg-[#FAF7F4] border border-[#ECE2E4] rounded-xl text-xs space-y-1">
                  <label className="flex items-center space-x-2 font-semibold text-[#4E3841] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={userForm.send_welcome_email}
                      onChange={e => setUserForm({ ...userForm, send_welcome_email: e.target.checked })}
                      className="rounded border-[#C48B81] text-[#C48B81] focus:ring-[#C48B81]"
                    />
                    <span>Enviar correo de bienvenida con credenciales de acceso</span>
                  </label>
                  <p className="text-[11px] text-[#8C767E] pl-5">
                    Se enviará el correo editorial a la persona y una copia de respaldo automática a vivalabride.mex@gmail.com.
                  </p>
                </div>
              )}

              <div className="flex justify-end space-x-2 pt-4 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setShowUserModal(false)}
                  className="px-4 py-2 text-xs text-stone-600 hover:bg-stone-100 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold bg-[#8F606A] hover:bg-[#7B505A] text-white rounded-xl shadow-xs transition cursor-pointer"
                >
                  Guardar Usuario
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Upgradear a Coordinación Viva la Bride */}
      {showUpgradeModal && upgradeWedding && (
        <div className="fixed inset-0 bg-stone-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-stone-200 animate-in fade-in zoom-in-95 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-stone-100">
              <div className="space-y-1">
                <span className="text-[10px] uppercase font-bold tracking-widest text-[#C48B81]">
                  MIGRACIÓN DE SERVICIO
                </span>
                <h3 className="font-serif text-2xl font-bold text-[#4E3841]">
                  Cambiar a Coordinación VLB
                </h3>
              </div>
              <button
                onClick={() => setShowUpgradeModal(false)}
                className="text-stone-400 hover:text-stone-700 p-1.5 rounded-xl hover:bg-stone-100 transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Banner explicativo de seguridad y conservación de datos */}
            <div className="mt-4 p-3.5 bg-[#FBF6ED] rounded-2xl border border-[#ECDDBF] text-xs text-[#8E6D38] space-y-1">
              <div className="font-bold flex items-center space-x-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Conserva el 100% de los datos de los novios</span>
              </div>
              <p className="text-[11px] leading-relaxed text-[#786036]">
                Los novios mantendrán su usuario ({upgradeUser?.email}), contraseña, lista de invitados, presupuestos y mesas intactos. La plataforma activará el sello oficial de Viva la Bride.
              </p>
            </div>

            <form onSubmit={handleSaveUpgrade} className="mt-5 space-y-4">
              {/* Resumen de Boda */}
              <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 text-xs text-stone-700 space-y-0.5">
                <div><span className="font-bold">Boda:</span> {upgradeWedding.name}</div>
                <div><span className="font-bold">Fecha:</span> {upgradeWedding.wedding_date || 'Por definir'}</div>
                <div><span className="font-bold">Cuenta de Novios:</span> {upgradeUser?.name} ({upgradeUser?.email})</div>
              </div>

              {/* 1. Nuevo Paquete de Coordinación */}
              <div>
                <label className="block text-xs font-bold text-stone-800 uppercase tracking-wider mb-1">
                  Paquete de Coordinación Presencial *
                </label>
                <select
                  required
                  value={upgradePackage}
                  onChange={e => setUpgradePackage(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs bg-white text-stone-900 focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                >
                  <option value="Coordinación Viva la Bride">Coordinación Viva la Bride (General)</option>
                  <option value="Coordinación Integral">Coordinación Integral Viva la Bride</option>
                  <option value="Coordinación Esencial">Coordinación Esencial Viva la Bride</option>
                  <option value="Coordinación Intermedia">Coordinación Intermedia Viva la Bride</option>
                  <option value="Coordinación Día D">Coordinación Día D Viva la Bride</option>
                  {meetingPackages
                    .filter(p => !p.name.toLowerCase().includes('virtual') && !p.name.toLowerCase().includes('autónomo'))
                    .map(p => (
                      <option key={p.name} value={p.name}>{p.name}</option>
                    ))}
                </select>
              </div>

              {/* 2. Asignar Coordinadora de Viva la Bride */}
              <div>
                <label className="block text-xs font-bold text-stone-800 uppercase tracking-wider mb-1">
                  Asignar Coordinadora Principal (Opcional)
                </label>
                <select
                  value={upgradeCoordinatorId}
                  onChange={e => setUpgradeCoordinatorId(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs bg-white text-stone-900 focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                >
                  <option value="">(Asignar coordinadora después)</option>
                  {usersList
                    .filter(u => u.role === 'COORDINADOR' || u.role === 'ADMINISTRADOR')
                    .map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.role === 'ADMINISTRADOR' ? 'Admin' : 'Coordinadora'})
                      </option>
                    ))}
                </select>
                <p className="text-[11px] text-stone-500 mt-1">
                  Puedes asignarle una coordinadora de Viva la Bride ahora o después desde la boda.
                </p>
              </div>

              {/* 3. Add-ons de la Boda */}
              <div className="space-y-2 pt-2 border-t border-stone-100">
                <span className="block text-xs font-bold text-stone-700 uppercase tracking-wider">
                  Módulos Adicionales para los Novios
                </span>
                <label className="flex items-center space-x-2.5 text-xs text-stone-800 cursor-pointer p-2 rounded-xl bg-stone-50 border border-stone-200">
                  <input
                    type="checkbox"
                    checked={upgradeWhatsapp}
                    onChange={e => setUpgradeWhatsapp(e.target.checked)}
                    className="rounded border-stone-300 text-[#C48B81]"
                  />
                  <div>
                    <span className="font-semibold">Confirmación por WhatsApp Automática</span>
                    <p className="text-[10px] text-stone-500">Permite enviar y recibir RSVPs por WhatsApp oficial</p>
                  </div>
                </label>
                <label className="flex items-center space-x-2.5 text-xs text-stone-800 cursor-pointer p-2 rounded-xl bg-stone-50 border border-stone-200">
                  <input
                    type="checkbox"
                    checked={upgradeLayout}
                    onChange={e => setUpgradeLayout(e.target.checked)}
                    className="rounded border-stone-300 text-[#C48B81]"
                  />
                  <div>
                    <span className="font-semibold">Plano de Mesas 2D Interactivo</span>
                    <p className="text-[10px] text-stone-500">Diseñador visual de distribución de mesas y asientos</p>
                  </div>
                </label>
              </div>

              {/* Acciones */}
              <div className="flex items-center justify-end space-x-2 pt-4 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setShowUpgradeModal(false)}
                  className="px-4 py-2 text-xs font-medium text-stone-600 hover:bg-stone-100 rounded-xl transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={upgradeLoading}
                  className="inline-flex items-center space-x-1.5 px-5 py-2.5 bg-gradient-to-r from-[#C48B81] to-[#A86B60] hover:from-[#2B2826] hover:to-[#935B50] text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer disabled:opacity-60"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{upgradeLoading ? 'Actualizando...' : 'Confirmar Upgrade a Viva la Bride'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Agregar Evento */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-stone-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-stone-200 animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-stone-100">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-widest text-[#A86B60]">Lazo Studio</span>
                <h3 className="font-serif text-2xl font-bold text-stone-900">Agregar Evento</h3>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-stone-400 hover:text-stone-700 p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            {createError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 text-rose-800 text-xs border border-rose-200 flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{createError}</span>
              </div>
            )}

            <form onSubmit={handleCreateWedding} className="mt-6 space-y-4">
              {/* Selector de Tipo de Evento */}
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Tipo de Evento *</label>
                <select
                  value={formData.event_type}
                  onChange={e => {
                    const newType = e.target.value;
                    const autoName = getAutoEventName(newType, formData.partner_1_name, formData.partner_2_name);
                    setFormData({ ...formData, event_type: newType, name: autoName });
                  }}
                  className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs font-medium text-[#4E3841] bg-[#FAF7F6] focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                >
                  <option value="Boda Completa">Boda Completa</option>
                  <option value="Boda Civil">Boda Civil</option>
                  <option value="Despedida de Soltera">Despedida de Soltera</option>
                  <option value="Baby Shower">Baby Shower</option>
                  <option value="Reunión / Fiesta Privada">Reunión / Fiesta Privada</option>
                  <option value="Bautizo / Primera Comunión">Bautizo / Primera Comunión</option>
                  <option value="XV Años / Aniversario">XV Años / Aniversario</option>
                  <option value="Otro Evento">Otro Evento</option>
                </select>
              </div>

              {/* Nombre del Evento */}
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Nombre del Evento *</label>
                <input
                  type="text"
                  required
                  placeholder={
                    formData.event_type.includes('Boda')
                      ? 'Ej. Sofía & Alejandro'
                      : formData.event_type === 'Despedida de Soltera'
                      ? 'Ej. Despedida Mariana'
                      : formData.event_type === 'Baby Shower'
                      ? 'Ej. Baby Shower Mateo'
                      : 'Ej. Nombre del evento'
                  }
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                />
              </div>

              {/* Celebrantes / Novios */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    {formData.event_type.toLowerCase().includes('boda')
                      ? 'Novia / Contrayente 1 *'
                      : 'Festejada(o) / Anfitrión(a) *'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={
                      formData.event_type.toLowerCase().includes('boda')
                        ? 'Sofía'
                        : 'Mariana'
                    }
                    value={formData.partner_1_name}
                    onChange={e => {
                      const newP1 = e.target.value;
                      const autoName = getAutoEventName(formData.event_type, newP1, formData.partner_2_name);
                      setFormData({ ...formData, partner_1_name: newP1, name: autoName });
                    }}
                    className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    {formData.event_type.toLowerCase().includes('boda')
                      ? 'Novio / Contrayente 2'
                      : 'Acompañante / Co-anfitrión (opcional)'}
                  </label>
                  <input
                    type="text"
                    placeholder={
                      formData.event_type.toLowerCase().includes('boda')
                        ? 'Alejandro'
                        : 'Opcional'
                    }
                    value={formData.partner_2_name}
                    onChange={e => {
                      const newP2 = e.target.value;
                      const autoName = getAutoEventName(formData.event_type, formData.partner_1_name, newP2);
                      setFormData({ ...formData, partner_2_name: newP2, name: autoName });
                    }}
                    className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                  />
                </div>
              </div>

              {/* Fecha e Invitados Estimados */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Fecha del Evento *</label>
                  <input
                    type="date"
                    required
                    value={formData.wedding_date}
                    onChange={e => setFormData({ ...formData, wedding_date: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Invitados Estimados</label>
                  <input
                    type="number"
                    value={formData.estimated_guests}
                    onChange={e => setFormData({ ...formData, estimated_guests: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                  />
                </div>
              </div>

              {/* Sedes / Ubicaciones */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    {formData.event_type.toLowerCase().includes('boda')
                      ? 'Lugar Ceremonia'
                      : 'Sede Principal'}
                  </label>
                  <input
                    type="text"
                    placeholder={
                      formData.event_type.toLowerCase().includes('boda')
                        ? 'Parroquia o Templo'
                        : 'Salón o Terraza'
                    }
                    value={formData.ceremony_venue}
                    onChange={e => setFormData({ ...formData, ceremony_venue: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    {formData.event_type.toLowerCase().includes('boda')
                      ? 'Lugar Recepción'
                      : 'Sede Secundaria (opcional)'}
                  </label>
                  <input
                    type="text"
                    placeholder={
                      formData.event_type.toLowerCase().includes('boda')
                        ? 'Hacienda o Salón'
                        : 'Opcional'
                    }
                    value={formData.reception_venue}
                    onChange={e => setFormData({ ...formData, reception_venue: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4E3841] mb-1.5">
                  Modalidad de Servicio / Paquete
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2">
                  <label
                    onClick={() => setFormData({ ...formData, package_type: 'Planner Virtual' })}
                    className={`p-3 rounded-2xl border cursor-pointer transition flex flex-col justify-between ${
                      formData.package_type === 'Planner Virtual'
                        ? 'bg-white border-[#C48B81] ring-2 ring-[#C48B81]/15 shadow-xs'
                        : 'bg-[#FAF7F6] border-[#ECE2E4] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="create_service_tier"
                        checked={formData.package_type === 'Planner Virtual'}
                        onChange={() => setFormData({ ...formData, package_type: 'Planner Virtual' })}
                        className="accent-[#C48B81]"
                      />
                      <span className="font-semibold text-xs text-[#4E3841]">Planner Virtual Autónomo</span>
                    </div>
                    <p className="text-[11px] text-[#8C767E] mt-1 pl-5 leading-snug">
                      Novios externos · Suite digital completa (0 reuniones con equipo)
                    </p>
                  </label>

                  <label
                    onClick={() => {
                      const firstCoordPkg = meetingPackages.find(p => p.name !== 'Planner Virtual')?.name || 'Integral';
                      setFormData({ ...formData, package_type: firstCoordPkg });
                    }}
                    className={`p-3 rounded-2xl border cursor-pointer transition flex flex-col justify-between ${
                      formData.package_type !== 'Planner Virtual'
                        ? 'bg-white border-[#C48B81] ring-2 ring-[#C48B81]/15 shadow-xs'
                        : 'bg-[#FAF7F6] border-[#ECE2E4] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="create_service_tier"
                        checked={formData.package_type !== 'Planner Virtual'}
                        onChange={() => {
                          const firstCoordPkg = meetingPackages.find(p => p.name !== 'Planner Virtual')?.name || 'Integral';
                          setFormData({ ...formData, package_type: firstCoordPkg });
                        }}
                        className="accent-[#C48B81]"
                      />
                      <span className="font-semibold text-xs text-[#4E3841]">Coordinación Viva la Bride</span>
                    </div>
                    <p className="text-[11px] text-[#8C767E] mt-1 pl-5 leading-snug">
                      Clientes presenciales · Con sesiones 1 a 1 incluidas
                    </p>
                  </label>
                </div>

                {formData.package_type !== 'Planner Virtual' && (
                  <div className="mt-2.5 p-3 rounded-2xl bg-[#FAF7F6] border border-[#ECE2E4] animate-in fade-in duration-150">
                    <label className="block text-[11px] font-bold uppercase text-[#8C767E] tracking-wider mb-1.5">
                      Paquete de Coordinación Presencial:
                    </label>
                    <select
                      value={formData.package_type}
                      onChange={e => setFormData({ ...formData, package_type: e.target.value })}
                      className="w-full px-3.5 py-2 border border-[#ECE2E4] rounded-xl text-xs bg-white text-[#4E3841] focus:border-[#C48B81] focus:outline-none"
                    >
                      {meetingPackages.filter(p => p.name !== 'Planner Virtual').length > 0 ? (
                        meetingPackages.filter(p => p.name !== 'Planner Virtual').map(p => (
                          <option key={p.name} value={p.name}>
                            {p.name} ({p.maxMeetings >= 999 ? 'Reuniones ilimitadas' : `${p.maxMeetings} reuniones`})
                          </option>
                        ))
                      ) : (
                        <>
                          <option value="Esencial">Esencial (2 reuniones)</option>
                          <option value="Integral">Integral (4 reuniones)</option>
                          <option value="Exclusivo">Exclusivo (Reuniones ilimitadas)</option>
                        </>
                      )}
                    </select>
                  </div>
                )}

                {/* Módulos y Servicios Adicionales (Add-ons Activables) */}
                <div className="mt-3 p-3.5 rounded-2xl bg-[#FAF7F6] border border-[#ECE2E4] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase text-[#8C767E] tracking-wider">
                      Módulos Adicionales (Add-ons)
                    </span>
                    <span className="text-[10px] text-[#A86B60] font-semibold bg-[#F7EDEB] px-2 py-0.5 rounded-full border border-[#ECD9D5]">
                      Activación Flexible
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    {/* Add-on 1: Confirmaciones RSVP WhatsApp */}
                    <label className={`flex items-start justify-between p-2.5 rounded-xl border transition cursor-pointer ${
                      formData.has_whatsapp_rsvp
                        ? 'bg-white border-[#16A34A] ring-1 ring-[#16A34A]/20 shadow-2xs'
                        : 'bg-white border-[#ECE2E4] hover:border-[#D1C7BD]'
                    }`}>
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span className="text-xs font-semibold text-[#4E3841]">RSVP WhatsApp</span>
                        </div>
                        <p className="text-[10px] text-[#8C767E] leading-tight">
                          Invitaciones y confirmaciones automáticas
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={formData.has_whatsapp_rsvp}
                        onChange={e => setFormData({ ...formData, has_whatsapp_rsvp: e.target.checked })}
                        className="mt-1 h-4 w-4 rounded text-[#16A34A] focus:ring-[#16A34A] accent-[#16A34A] cursor-pointer"
                      />
                    </label>

                    {/* Add-on 2: Plano 2D Interactivo */}
                    <label className={`flex items-start justify-between p-2.5 rounded-xl border transition cursor-pointer ${
                      formData.has_layout_2d
                        ? 'bg-white border-[#C48B81] ring-1 ring-[#C48B81]/20 shadow-2xs'
                        : 'bg-white border-[#ECE2E4] hover:border-[#D1C7BD]'
                    }`}>
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span className="text-xs font-semibold text-[#4E3841]">Plano 2D Layout</span>
                        </div>
                        <p className="text-[10px] text-[#8C767E] leading-tight">
                          Distribución a escala y planimetría técnica
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={formData.has_layout_2d}
                        onChange={e => setFormData({ ...formData, has_layout_2d: e.target.checked })}
                        className="mt-1 h-4 w-4 rounded text-[#C48B81] focus:ring-[#C48B81] accent-[#C48B81] cursor-pointer"
                      />
                    </label>

                    {/* Control de Envío RSVP para Novios */}
                    <div className="sm:col-span-2 mt-1 p-2.5 rounded-xl border border-[#ECE2E4] bg-white">
                      <div className="flex items-center justify-between">
                        <div className="min-w-0 pr-3">
                          <span className="text-xs font-semibold text-[#4E3841] block">
                            Permitir a los novios enviar RSVP por WhatsApp
                          </span>
                          <span className="text-[10px] text-[#8C767E] leading-tight block mt-0.5">
                            {(formData.allow_novios_rsvp !== null ? formData.allow_novios_rsvp : formData.package_type === 'Planner Virtual')
                              ? '✓ Novios autorizados: Los novios pueden ver botones y enviar mensajes desde su panel.'
                              : '🔒 Exclusivo Coordinación & Admin: Solo la coordinadora y administradores envían y gestionan las confirmaciones (Recomendado).'}
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={formData.allow_novios_rsvp !== null ? formData.allow_novios_rsvp : formData.package_type === 'Planner Virtual'}
                          onChange={e => setFormData({ ...formData, allow_novios_rsvp: e.target.checked })}
                          className="h-4 w-4 rounded text-[#C48B81] focus:ring-[#C48B81] accent-[#C48B81] cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4E3841] mb-1.5">
                  Asignación Inicial de Checklist
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 bg-[#FAF7F6] border border-[#ECE2E4] rounded-2xl">
                  <label
                    onClick={() => setFormData({ ...formData, checklist_option: 'full' })}
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition ${
                      formData.checklist_option === 'full'
                        ? 'bg-white border-[#C48B81] shadow-xs'
                        : 'bg-white/60 border-[#ECE2E4] hover:border-[#C48B81]/50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="checklist_option"
                      checked={formData.checklist_option === 'full'}
                      onChange={() => setFormData({ ...formData, checklist_option: 'full' })}
                      className="mt-0.5 accent-[#C48B81]"
                    />
                    <div>
                      <div className="text-xs font-semibold text-[#4E3841]">
                        Plantilla Completa Maestro
                      </div>
                      <div className="text-[11px] text-[#8C767E] mt-0.5 leading-snug">
                        Carga Checklist General y etapas operativas.
                      </div>
                    </div>
                  </label>

                  <label
                    onClick={() => setFormData({ ...formData, checklist_option: 'empty' })}
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition ${
                      formData.checklist_option === 'empty'
                        ? 'bg-white border-[#C48B81] shadow-xs'
                        : 'bg-white/60 border-[#ECE2E4] hover:border-[#C48B81]/50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="checklist_option"
                      checked={formData.checklist_option === 'empty'}
                      onChange={() => setFormData({ ...formData, checklist_option: 'empty' })}
                      className="mt-0.5 accent-[#C48B81]"
                    />
                    <div>
                      <div className="text-xs font-semibold text-[#4E3841]">
                        Checklist en Blanco
                      </div>
                      <div className="text-[11px] text-[#8C767E] mt-0.5 leading-snug">
                        Decidiré manualmente qué actividades asignar.
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Notas Iniciales</label>
                <textarea
                  rows={2}
                  placeholder="Detalles de estilo, requerimientos o preferencias del evento..."
                  value={formData.notes}
                  onChange={e => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                />
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2.5 text-xs font-medium text-stone-600 hover:bg-stone-100 rounded-xl transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-6 py-2.5 text-xs font-semibold bg-[#8F606A] hover:bg-[#7B505A] text-white rounded-xl shadow-xs transition disabled:opacity-50 cursor-pointer"
                >
                  {creating ? 'Guardando...' : 'Crear Evento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Editar Evento */}
      {editingWedding && (
        <div className="fixed inset-0 bg-stone-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-stone-200 animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-stone-100">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-widest text-[#A86B60]">Lazo Studio</span>
                <h3 className="font-serif text-2xl font-bold text-stone-900">Editar Datos del Evento</h3>
              </div>
              <button
                onClick={() => setEditingWedding(null)}
                className="text-stone-400 hover:text-stone-700 p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            {editError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 text-rose-800 text-xs border border-rose-200 flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleSaveEditWedding} className="mt-6 space-y-4">
              {/* Tipo de Evento */}
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Tipo de Evento *</label>
                <select
                  value={editFormData.event_type}
                  onChange={e => {
                    const newType = e.target.value;
                    const autoName = getAutoEventName(newType, editFormData.partner_1_name, editFormData.partner_2_name);
                    setEditFormData({ ...editFormData, event_type: newType, name: autoName });
                  }}
                  className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs font-medium text-[#4E3841] bg-[#FAF7F6] focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                >
                  <option value="Boda Completa">Boda Completa</option>
                  <option value="Boda Civil">Boda Civil</option>
                  <option value="Despedida de Soltera">Despedida de Soltera</option>
                  <option value="Baby Shower">Baby Shower</option>
                  <option value="Reunión / Fiesta Privada">Reunión / Fiesta Privada</option>
                  <option value="Bautizo / Primera Comunión">Bautizo / Primera Comunión</option>
                  <option value="XV Años / Aniversario">XV Años / Aniversario</option>
                  <option value="Otro Evento">Otro Evento</option>
                </select>
              </div>

              {/* Nombre del Evento */}
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Nombre del Evento *</label>
                <input
                  type="text"
                  required
                  value={editFormData.name}
                  onChange={e => setEditFormData({ ...editFormData, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                />
              </div>

              {/* Celebrantes / Novios */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    {editFormData.event_type.toLowerCase().includes('boda')
                      ? 'Novia / Contrayente 1 *'
                      : 'Festejada(o) / Anfitrión(a) *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={editFormData.partner_1_name}
                    onChange={e => {
                      const newP1 = e.target.value;
                      const autoName = getAutoEventName(editFormData.event_type, newP1, editFormData.partner_2_name);
                      setEditFormData({ ...editFormData, partner_1_name: newP1, name: autoName });
                    }}
                    className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    {editFormData.event_type.toLowerCase().includes('boda')
                      ? 'Novio / Contrayente 2'
                      : 'Acompañante / Co-anfitrión (opcional)'}
                  </label>
                  <input
                    type="text"
                    value={editFormData.partner_2_name}
                    onChange={e => {
                      const newP2 = e.target.value;
                      const autoName = getAutoEventName(editFormData.event_type, editFormData.partner_1_name, newP2);
                      setEditFormData({ ...editFormData, partner_2_name: newP2, name: autoName });
                    }}
                    className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                  />
                </div>
              </div>

              {/* Fecha e Invitados Estimados */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Fecha del Evento *</label>
                  <input
                    type="date"
                    required
                    value={editFormData.wedding_date}
                    onChange={e => setEditFormData({ ...editFormData, wedding_date: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Invitados Estimados</label>
                  <input
                    type="number"
                    value={editFormData.estimated_guests}
                    onChange={e => setEditFormData({ ...editFormData, estimated_guests: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                  />
                </div>
              </div>

              {/* Sedes / Ubicaciones */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    {editFormData.event_type.toLowerCase().includes('boda')
                      ? 'Lugar Ceremonia'
                      : 'Sede Principal'}
                  </label>
                  <input
                    type="text"
                    value={editFormData.ceremony_venue}
                    onChange={e => setEditFormData({ ...editFormData, ceremony_venue: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    {editFormData.event_type.toLowerCase().includes('boda')
                      ? 'Lugar Recepción'
                      : 'Sede Secundaria (opcional)'}
                  </label>
                  <input
                    type="text"
                    value={editFormData.reception_venue}
                    onChange={e => setEditFormData({ ...editFormData, reception_venue: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                  />
                </div>
              </div>

              {/* Horas */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Hora Inicio / Ceremonia</label>
                  <input
                    type="time"
                    value={editFormData.ceremony_time}
                    onChange={e => setEditFormData({ ...editFormData, ceremony_time: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Hora Recepción</label>
                  <input
                    type="time"
                    value={editFormData.reception_time}
                    onChange={e => setEditFormData({ ...editFormData, reception_time: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                  />
                </div>
              </div>

              {/* Paquete y Estado */}
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4E3841] mb-1.5">Modalidad de Servicio / Paquete</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2">
                    <label
                      onClick={() => setEditFormData({ ...editFormData, package_type: 'Planner Virtual' })}
                      className={`p-2.5 rounded-xl border cursor-pointer transition flex items-center gap-2 ${
                        editFormData.package_type === 'Planner Virtual'
                          ? 'bg-white border-[#C48B81] ring-1 ring-[#C48B81] shadow-2xs font-semibold text-[#4E3841]'
                          : 'bg-[#FAF7F6] border-[#ECE2E4] text-[#8C767E]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="edit_service_tier"
                        checked={editFormData.package_type === 'Planner Virtual'}
                        onChange={() => setEditFormData({ ...editFormData, package_type: 'Planner Virtual' })}
                        className="accent-[#C48B81]"
                      />
                      <span className="text-xs">Planner Virtual Autónomo</span>
                    </label>

                    <label
                      onClick={() => {
                        const firstCoord = meetingPackages.find(p => p.name !== 'Planner Virtual')?.name || 'Integral';
                        setEditFormData({ ...editFormData, package_type: firstCoord });
                      }}
                      className={`p-2.5 rounded-xl border cursor-pointer transition flex items-center gap-2 ${
                        editFormData.package_type !== 'Planner Virtual'
                          ? 'bg-white border-[#C48B81] ring-1 ring-[#C48B81] shadow-2xs font-semibold text-[#4E3841]'
                          : 'bg-[#FAF7F6] border-[#ECE2E4] text-[#8C767E]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="edit_service_tier"
                        checked={editFormData.package_type !== 'Planner Virtual'}
                        onChange={() => {
                          const firstCoord = meetingPackages.find(p => p.name !== 'Planner Virtual')?.name || 'Integral';
                          setEditFormData({ ...editFormData, package_type: firstCoord });
                        }}
                        className="accent-[#C48B81]"
                      />
                      <span className="text-xs">Coordinación Viva la Bride</span>
                    </label>
                  </div>

                  {editFormData.package_type !== 'Planner Virtual' && (
                    <div className="mb-2">
                      <select
                        value={editFormData.package_type}
                        onChange={e => setEditFormData({ ...editFormData, package_type: e.target.value })}
                        className="w-full px-3.5 py-2 border border-[#ECE2E4] rounded-xl text-xs bg-white text-[#4E3841] focus:border-[#C48B81] focus:outline-none"
                      >
                        {meetingPackages.filter(p => p.name !== 'Planner Virtual').map(p => (
                          <option key={p.name} value={p.name}>
                            {p.name} ({p.maxMeetings >= 999 ? 'Reuniones ilimitadas' : `${p.maxMeetings} reuniones`})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Módulos y Servicios Adicionales (Add-ons Activables) en Edición */}
                  <div className="mt-3 p-3 rounded-2xl bg-[#FAF7F6] border border-[#ECE2E4] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase text-[#8C767E] tracking-wider">
                        Módulos Adicionales (Add-ons)
                      </span>
                      <span className="text-[10px] text-[#A86B60] font-semibold bg-[#F7EDEB] px-2 py-0.5 rounded-full border border-[#ECD9D5]">
                        Activar con 1 Clic
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {/* Add-on 1: Confirmaciones RSVP WhatsApp */}
                      <label className={`flex items-start justify-between p-2.5 rounded-xl border transition cursor-pointer ${
                        editFormData.has_whatsapp_rsvp
                          ? 'bg-white border-[#16A34A] ring-1 ring-[#16A34A]/20 shadow-2xs'
                          : 'bg-white border-[#ECE2E4] hover:border-[#D1C7BD]'
                      }`}>
                        <div className="min-w-0 pr-2">
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <span className="text-xs font-semibold text-[#4E3841]">RSVP WhatsApp</span>
                          </div>
                          <p className="text-[10px] text-[#8C767E] leading-tight">
                            Invitaciones y confirmaciones automáticas
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={editFormData.has_whatsapp_rsvp}
                          onChange={e => setEditFormData({ ...editFormData, has_whatsapp_rsvp: e.target.checked })}
                          className="mt-1 h-4 w-4 rounded text-[#16A34A] focus:ring-[#16A34A] accent-[#16A34A] cursor-pointer"
                        />
                      </label>

                      {/* Add-on 2: Plano 2D Interactivo */}
                      <label className={`flex items-start justify-between p-2.5 rounded-xl border transition cursor-pointer ${
                        editFormData.has_layout_2d
                          ? 'bg-white border-[#C48B81] ring-1 ring-[#C48B81]/20 shadow-2xs'
                          : 'bg-white border-[#ECE2E4] hover:border-[#D1C7BD]'
                      }`}>
                        <div className="min-w-0 pr-2">
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <span className="text-xs font-semibold text-[#4E3841]">Plano 2D Layout</span>
                          </div>
                          <p className="text-[10px] text-[#8C767E] leading-tight">
                            Distribución a escala y planimetría técnica
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={editFormData.has_layout_2d}
                          onChange={e => setEditFormData({ ...editFormData, has_layout_2d: e.target.checked })}
                          className="mt-1 h-4 w-4 rounded text-[#C48B81] focus:ring-[#C48B81] accent-[#C48B81] cursor-pointer"
                        />
                      </label>

                      {/* Control de Envío RSVP para Novios */}
                      <div className="sm:col-span-2 mt-1 p-2.5 rounded-xl border border-[#ECE2E4] bg-white">
                        <div className="flex items-center justify-between">
                          <div className="min-w-0 pr-3">
                            <span className="text-xs font-semibold text-[#4E3841] block">
                              Permitir a los novios enviar RSVP por WhatsApp
                            </span>
                            <span className="text-[10px] text-[#8C767E] leading-tight block mt-0.5">
                              {(editFormData.allow_novios_rsvp !== null ? editFormData.allow_novios_rsvp : editFormData.package_type === 'Planner Virtual')
                                ? '✓ Novios autorizados: Los novios pueden ver botones y enviar mensajes desde su panel.'
                                : '🔒 Exclusivo Coordinación & Admin: Solo la coordinadora y administradores envían y gestionan las confirmaciones (Recomendado).'}
                            </span>
                          </div>
                          <input
                            type="checkbox"
                            checked={editFormData.allow_novios_rsvp !== null ? editFormData.allow_novios_rsvp : editFormData.package_type === 'Planner Virtual'}
                            onChange={e => setEditFormData({ ...editFormData, allow_novios_rsvp: e.target.checked })}
                            className="h-4 w-4 rounded text-[#C48B81] focus:ring-[#C48B81] accent-[#C48B81] cursor-pointer"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Estado del Evento</label>
                  <select
                    value={editFormData.status}
                    onChange={e => setEditFormData({ ...editFormData, status: e.target.value as any })}
                    className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                  >
                    <option value="PLANNING">En Planeación</option>
                    <option value="UPCOMING">Próximo</option>
                    <option value="COMPLETED">Completado</option>
                    <option value="CANCELLED">Cancelado</option>
                    <option value="ARCHIVED">Archivado</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Link del Grupo de WhatsApp (botón directo en Portal de Novios)
                </label>
                <input
                  type="url"
                  value={editFormData.whatsapp_group_url}
                  onChange={e => setEditFormData({ ...editFormData, whatsapp_group_url: e.target.value })}
                  placeholder="https://chat.whatsapp.com/..."
                  className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                />
                <p className="text-[10px] text-stone-500 mt-1">
                  En WhatsApp abre el grupo → Info del grupo → Invitar vía enlace → Copiar enlace y pégalo aquí.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Notas del Evento</label>
                <textarea
                  rows={2}
                  value={editFormData.notes}
                  onChange={e => setEditFormData({ ...editFormData, notes: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-[#C48B81] focus:outline-none"
                />
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setEditingWedding(null)}
                  className="px-4 py-2.5 text-xs font-medium text-stone-600 hover:bg-stone-100 rounded-xl transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-6 py-2.5 text-xs font-semibold bg-[#8F606A] hover:bg-[#7B505A] text-white rounded-xl shadow-xs transition disabled:opacity-50 cursor-pointer"
                >
                  {savingEdit ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Compartir Acceso Privado por WhatsApp o Copiar */}
      {shareAccessData && (
        <div className="fixed inset-0 z-50 bg-[#8F606A]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl border border-[#ECE2E4] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-[#FAF7F6] border-b border-[#ECE2E4] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-[#E8F1E9] border border-[#D3E3D5] flex items-center justify-center">
                  <MessageSquare className="w-4 h-4 text-[#354B38]" />
                </div>
                <div>
                  <h3 className="font-novios text-xl text-[#4E3841]">Acceso listo para enviar</h3>
                  <p className="text-xs text-[#8C767E]">
                    {shareAccessData.name} · {shareAccessData.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShareAccessData(null)}
                className="w-8 h-8 rounded-full hover:bg-[#F2E8EA] flex items-center justify-center text-[#6B5D59] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="rounded-2xl bg-[#FAF7F6] border border-[#ECE2E4] p-4 text-xs text-[#4E3841] whitespace-pre-line leading-relaxed font-sans">
                {buildWelcomeAccessMessage(shareAccessData)}
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <a
                  href={buildWhatsAppAccessUrl(shareAccessData)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#354B38] hover:bg-[#2A3D2C] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition shadow-xs"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Enviar por WhatsApp</span>
                </a>
                <button
                  type="button"
                  onClick={() => handleCopyAccessMessage(buildWelcomeAccessMessage(shareAccessData))}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#FAF7F6] hover:bg-[#F2E8EA] text-[#4E3841] border border-[#E3D1D5] text-xs font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  {copiedAccessMsg ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4 text-[#C48B81]" />}
                  <span>{copiedAccessMsg ? 'Mensaje copiado' : 'Copiar mensaje'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* User Profile & Password Modal */}
      <UserProfileModal
        isOpen={showProfileModal}
        onClose={() => setShowProfileModal(false)}
      />
      </main>
    </div>
  );
};
