import React, { useState, useEffect, useMemo } from 'react';
import {
  Lock,
  Unlock,
  KeyRound,
  ShieldCheck,
  TrendingUp,
  DollarSign,
  Users,
  Car,
  FileText,
  Calendar,
  MapPin,
  CheckCircle2,
  Clock,
  Settings,
  Plus,
  Edit3,
  Trash2,
  Eye,
  RefreshCw,
  Copy,
  Check,
  ChevronDown,
  X,
  AlertCircle,
  HelpCircle,
  Sparkles,
  PieChart,
  Banknote,
  Wallet
} from 'lucide-react';
import {
  VlbEventSettlement,
  VlbFinanceSettings,
  VlbCarProvider,
  VlbStationeryProvider
} from '../types/vlb';
import {
  calculateEventSettlement,
  DEFAULT_FINANCE_SETTINGS
} from '../utils/vlbFinanceCalculator';
import { User } from '../types';

interface VlbFinanceModuleProps {
  user?: User;
  onBack?: () => void;
}

export const VlbFinanceModule: React.FC<VlbFinanceModuleProps> = ({ user, onBack }) => {
  // ----------------------------------------
  // ESTADOS PRINCIPALES DE DATOS
  // ----------------------------------------
  const [settlements, setSettlements] = useState<VlbEventSettlement[]>([]);
  const [settings, setSettings] = useState<VlbFinanceSettings>(DEFAULT_FINANCE_SETTINGS);
  const [loading, setLoading] = useState<boolean>(true);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Sub-vista: 'events' (Liquidación de Eventos) | 'payroll' (Nómina Operativa) | 'profits' (Reparto de Utilidades)
  const [activeSubView, setActiveSubView] = useState<'events' | 'payroll' | 'profits'>('events');
  const [payrollRecipientFilter, setPayrollRecipientFilter] = useState<'ALL' | 'SCARLETTE' | 'VICTORIA' | 'EXTERNAL'>('ALL');
  const [payrollStatusFilter, setPayrollStatusFilter] = useState<'ALL' | 'PENDING' | 'PAID'>('PENDING');

  // ----------------------------------------
  // FILTROS
  // ----------------------------------------
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<'ALL' | 'PENDIENTE' | 'LIQUIDADO'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // ----------------------------------------
  // MODALES
  // ----------------------------------------
  const [detailModalSettlement, setDetailModalSettlement] = useState<VlbEventSettlement | null>(null);
  const [editModalSettlement, setEditModalSettlement] = useState<VlbEventSettlement | null>(null);
  const [isNewEventModal, setIsNewEventModal] = useState<boolean>(false);
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);
  const [copiedBreakdownId, setCopiedBreakdownId] = useState<string | null>(null);
  const [availableWeddings, setAvailableWeddings] = useState<Array<{ id: string; couple_name?: string; bride_name?: string; groom_name?: string; wedding_date?: string; venue?: string }>>([]);

  // Popup Calculadora de Insumos de Taller Multi-Producto (Menús, Capitanes, Fotos...)
  const [showWorkshopCostCalc, setShowWorkshopCostCalc] = useState<boolean>(false);
  const [workshopCostItems, setWorkshopCostItems] = useState<Array<{ id: string; name: string; pieces: number; unitCost: number }>>([
    { id: '1', name: 'Menús de mesa', pieces: 50, unitCost: 4.50 },
    { id: '2', name: 'Capitanes / Números de mesa', pieces: 12, unitCost: 8.00 },
    { id: '3', name: 'Fotos estilo Polaroid (firmas)', pieces: 40, unitCost: 4.80 }
  ]);

  // Popup Calculadora y Desglose de Gastos de Barra & Stands
  const [showStandsExpenseCalc, setShowStandsExpenseCalc] = useState<boolean>(false);
  const [standsExpenseItems, setStandsExpenseItems] = useState<Array<{ id: string; name: string; amount: number }>>([]);

  // Modo de servicio en formulario: 'STANDS' | 'PAPELERIA' | 'MIXTO'
  const [modalServiceMode, setModalServiceMode] = useState<'STANDS' | 'PAPELERIA' | 'MIXTO'>('MIXTO');

  // Cierre Inteligente: Cerrar cualquier modal activo con tecla Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showStandsExpenseCalc) {
          setShowStandsExpenseCalc(false);
        } else if (showWorkshopCostCalc) {
          setShowWorkshopCostCalc(false);
        } else if (editModalSettlement) {
          setEditModalSettlement(null);
          setIsNewEventModal(false);
        } else if (detailModalSettlement) {
          setDetailModalSettlement(null);
        } else if (showSettingsModal) {
          setShowSettingsModal(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showStandsExpenseCalc, showWorkshopCostCalc, editModalSettlement, detailModalSettlement, showSettingsModal]);

  // Formulario de Ajustes
  const [settingsForm, setSettingsForm] = useState({
    staff_rate: 450,
    freight_rate: 500,
    stationery_rate: 200,
    stationery_labor_pct: 25,
    company_fund_pct: 60,
    partners_profit_pct: 40
  });

  // Formulario de Evento (Edición / Creación)
  const [eventForm, setEventForm] = useState<Partial<VlbEventSettlement>>({
    event_name: '',
    event_date: new Date().toISOString().split('T')[0],
    venue: '',
    service_amount: 0,
    stands_amount: 0,
    stationery_amount: 0,
    freight_charged: 0,
    extra_services: 0,
    supplies_expense: 0,
    supplies_services_expense: 0,
    supplies_stationery_expense: 0,
    supplies_breakdown_json: '',
    car_provider: 'NINGUNA_EXTERNO',
    stationery_provider: 'NINGUNA',
    stationery_labor_payout: 0,
    staff_scarlette: false,
    staff_victoria: false,
    external_staff_count: 0,
    external_staff_names: '',
    status: 'PENDIENTE',
    notes: ''
  });

  const handleOpenEdit = (item: VlbEventSettlement) => {
    setEditModalSettlement(item);
    setIsNewEventModal(false);
    const standsAmt = item.stands_amount ?? item.service_amount ?? 0;
    const statAmt = item.stationery_amount ?? 0;
    const supServ = item.supplies_services_expense ?? (item.supplies_expense || 0);
    const supStat = item.supplies_stationery_expense ?? 0;

    if (statAmt > 0 && standsAmt === 0) {
      setModalServiceMode('PAPELERIA');
    } else if (standsAmt > 0 && statAmt === 0) {
      setModalServiceMode('STANDS');
    } else {
      setModalServiceMode('MIXTO');
    }

    // Inicializar desglose de gastos de barra si existe
    if (item.supplies_breakdown_json) {
      try {
        const parsed = JSON.parse(item.supplies_breakdown_json);
        if (Array.isArray(parsed)) {
          setStandsExpenseItems(parsed);
        } else {
          setStandsExpenseItems([]);
        }
      } catch {
        setStandsExpenseItems([]);
      }
    } else if (supServ > 0) {
      setStandsExpenseItems([
        { id: 'item_init', name: 'Insumos y consumibles de barra', amount: supServ }
      ]);
    } else {
      setStandsExpenseItems([]);
    }

    setEventForm({
      event_name: item.event_name,
      event_date: item.event_date,
      venue: item.venue || '',
      service_amount: item.service_amount || (standsAmt + statAmt),
      stands_amount: standsAmt,
      stationery_amount: statAmt,
      freight_charged: item.freight_charged || 0,
      extra_services: item.extra_services || 0,
      supplies_expense: item.supplies_expense || (supServ + supStat),
      supplies_services_expense: supServ,
      supplies_stationery_expense: supStat,
      supplies_breakdown_json: item.supplies_breakdown_json || '',
      car_provider: item.car_provider || 'NINGUNA_EXTERNO',
      stationery_provider: item.stationery_provider || 'NINGUNA',
      stationery_labor_payout: item.stationery_labor_payout ?? 0,
      staff_scarlette: Boolean(item.staff_scarlette),
      staff_victoria: Boolean(item.staff_victoria),
      external_staff_count: item.external_staff_count || 0,
      external_staff_names: item.external_staff_names || '',
      status: item.status || 'PENDIENTE',
      notes: item.notes || ''
    });
  };

  const handleOpenNew = () => {
    setIsNewEventModal(true);
    setEditModalSettlement(null);
    setModalServiceMode('MIXTO');
    setStandsExpenseItems([]);
    setEventForm({
      event_name: '',
      event_date: new Date().toISOString().split('T')[0],
      venue: '',
      service_amount: 0,
      stands_amount: 0,
      stationery_amount: 0,
      freight_charged: 0,
      extra_services: 0,
      supplies_expense: 0,
      supplies_services_expense: 0,
      supplies_stationery_expense: 0,
      supplies_breakdown_json: '',
      car_provider: 'NINGUNA_EXTERNO',
      stationery_provider: 'NINGUNA',
      stationery_labor_payout: 0,
      staff_scarlette: false,
      staff_victoria: false,
      external_staff_count: 0,
      external_staff_names: '',
      status: 'PENDIENTE',
      notes: ''
    });
  };

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // ----------------------------------------
  // CARGA DE DATOS DESDE EL SERVIDOR
  // ----------------------------------------
  const token = typeof window !== 'undefined'
    ? (localStorage.getItem('lazo_token') || localStorage.getItem('token') || sessionStorage.getItem('token'))
    : null;

  const apiFetch = async (url: string, options: RequestInit = {}) => {
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.headers || {})
      }
    });
    return res;
  };

  const loadData = async () => {
    setLoading(true);
    try {
      // 1. Cargar Settings
      const setRes = await apiFetch('/api/vlb/finance/settings');
      if (setRes.ok) {
        const setData = await setRes.json();
        setSettings(setData.settings);
        setSettingsForm({
          staff_rate: setData.settings.staff_rate,
          freight_rate: setData.settings.freight_rate,
          stationery_rate: setData.settings.stationery_rate,
          stationery_labor_pct: setData.settings.stationery_labor_pct ?? 25,
          company_fund_pct: setData.settings.company_fund_pct,
          partners_profit_pct: setData.settings.partners_profit_pct
        });
      }

      // 2. Cargar Liquidaciones
      const stlRes = await apiFetch('/api/vlb/finance/settlements');
      if (stlRes.ok) {
        const stlData = await stlRes.json();
        setSettlements(stlData.settlements || []);
      }

      // 3. Cargar Bodas de Lazo Studio para autocompletado opcional de eventos
      try {
        const wedRes = await apiFetch('/api/weddings');
        if (wedRes.ok) {
          const wedData = await wedRes.json();
          const wedList = Array.isArray(wedData) ? wedData : Array.isArray(wedData?.weddings) ? wedData.weddings : [];
          if (wedList.length > 0) {
            setAvailableWeddings(wedList);
          }
        }
      } catch {}
    } catch (err: any) {
      console.error('Error al cargar datos financieros:', err);
      showToast('Error al conectar con el servidor financiero.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // ----------------------------------------
  // OPERACIONES CRUD DE LIQUIDACIÓN
  // ----------------------------------------
  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventForm.event_name?.trim()) {
      showToast('El nombre del evento es requerido.', 'error');
      return;
    }
    if (!eventForm.event_date?.trim()) {
      showToast('La fecha del evento es requerida.', 'error');
      return;
    }

    try {
      const isEdit = !isNewEventModal && editModalSettlement?.id;
      const url = isEdit
        ? `/api/vlb/finance/settlements/${editModalSettlement!.id}`
        : '/api/vlb/finance/settlements';
      const method = isEdit ? 'PUT' : 'POST';

      const statAmt = Number(eventForm.stationery_amount) || 0;
      const hasStationery = modalServiceMode !== 'STANDS' && statAmt > 0;

      const payload = {
        ...eventForm,
        stationery_provider: hasStationery ? (eventForm.stationery_provider || 'NINGUNA') : 'NINGUNA',
        stationery_labor_payout: hasStationery ? (Number(eventForm.stationery_labor_payout) || 0) : 0
      };

      const res = await apiFetch(url, {
        method,
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Error al guardar liquidación.');
      }

      const data = await res.json();
      showToast(isEdit ? 'Liquidación actualizada correctamente ✨' : 'Evento registrado exitosamente ✨');
      setEditModalSettlement(null);
      setIsNewEventModal(false);
      loadData();
    } catch (err: any) {
      showToast(err.message || 'Error al guardar.', 'error');
    }
  };

  const handleDeleteSettlement = async (id: string, name: string) => {
    if (!window.confirm(`¿Estás segura de eliminar la liquidación del evento "${name}"? Esta acción no se puede revertir.`)) {
      return;
    }

    try {
      const res = await apiFetch(`/api/vlb/finance/settlements/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Error al eliminar registro.');
      showToast('Liquidación eliminada.');
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleSyncOrders = async () => {
    try {
      const res = await apiFetch('/api/vlb/finance/sync-orders', { method: 'POST' });
      const data = await res.json();
      showToast(data.message || 'Sincronización completada.');
      loadData();
    } catch (err: any) {
      showToast('Error al sincronizar pedidos.', 'error');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/vlb/finance/settings', {
        method: 'PUT',
        body: JSON.stringify(settingsForm)
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Error al guardar configuración.');
      }

      const data = await res.json();
      setSettings(data.settings);
      setShowSettingsModal(false);
      showToast('Tarifas operativas actualizadas exitosamente ✨');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  // ----------------------------------------
  // CÁLCULOS DINÁMICOS & FILTROS
  // ----------------------------------------
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    settlements.forEach(s => {
      if (s.event_date && s.event_date.length >= 7) {
        set.add(s.event_date.substring(0, 7)); // YYYY-MM
      }
    });
    return Array.from(set).sort().reverse();
  }, [settlements]);

  const filteredSettlements = useMemo(() => {
    return settlements.filter(s => {
      if (selectedMonth !== 'ALL' && !(s.event_date || '').startsWith(selectedMonth)) {
        return false;
      }
      if (selectedStatus !== 'ALL' && s.status !== selectedStatus) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = s.event_name?.toLowerCase().includes(q);
        const matchesVenue = s.venue?.toLowerCase().includes(q);
        const matchesNotes = s.notes?.toLowerCase().includes(q);
        if (!matchesName && !matchesVenue && !matchesNotes) return false;
      }
      return true;
    });
  }, [settlements, selectedMonth, selectedStatus, searchQuery]);

  // Cálculos de cada evento filtrado
  const settlementsWithCalc = useMemo(() => {
    return filteredSettlements.map(item => ({
      item,
      calc: calculateEventSettlement(item, settings)
    }));
  }, [filteredSettlements, settings]);

  // Desglose individual por persona de staff externo (para controlar pago persona por persona)
  const getExternalStaffMembers = (item: VlbEventSettlement, totalExternalPayout: number) => {
    const count = Math.max(0, Number(item.external_staff_count || 0));
    const parsedNames = String(item.external_staff_names || '')
      .split(/[,&/+]|\s+y\s+/i)
      .map(s => s.trim())
      .filter(Boolean);
    const totalSlots = Math.max(count, parsedNames.length);
    if (totalSlots === 0 || totalExternalPayout <= 0) return [];

    let paidMap: Record<string, { paid?: boolean; paid_at?: string | null }> | null = null;
    if (item.paid_external_json) {
      try {
        const parsed = JSON.parse(item.paid_external_json);
        if (parsed && typeof parsed === 'object') paidMap = parsed;
      } catch {}
    }

    const perPersonAmount = Math.round((totalExternalPayout / totalSlots) * 100) / 100;
    const members: Array<{ name: string; amount: number; isPaid: boolean; paidAt?: string | null }> = [];
    for (let i = 0; i < totalSlots; i++) {
      const name = parsedNames[i] || `Staff Externo #${i + 1}`;
      const entry = paidMap ? paidMap[name] : undefined;
      const isPaid = entry !== undefined ? Boolean(entry.paid) : Boolean(item.paid_external);
      const paidAt = entry !== undefined ? (entry.paid_at || null) : (item.paid_external ? item.paid_external_at : null);
      members.push({ name, amount: perPersonAmount, isPaid, paidAt });
    }
    return members;
  };

  // Resumen Global Acumulado (KPIs)
  const globalKpis = useMemo(() => {
    return settlementsWithCalc.reduce(
      (acc, { item, calc }) => {
        acc.totalRevenue += calc.totalRevenue;
        acc.totalStands += calc.standsAmount;
        acc.totalStationery += calc.stationeryAmount;
        acc.totalSupplies += calc.suppliesExpense;
        acc.totalSuppliesServices += calc.suppliesServicesExpense;
        acc.totalSuppliesStationery += calc.suppliesStationeryExpense;
        acc.totalExpenses += calc.totalExpenses;
        acc.totalNetProfit += calc.netProfit;
        acc.totalCompanyFund += calc.companyFundAmount;

        // Scarlette (Nómina operativa separada de utilidades)
        const scarletteOp = calc.scarletteShiftPayout + calc.scarletteFreightPayout + calc.scarletteStationeryPayout;
        acc.totalScarlette += calc.scarletteTotalPayout;
        acc.totalScarletteProfit += calc.scarletteProfitShare;
        acc.totalScarletteOp += scarletteOp;
        if (scarletteOp > 0) {
          if (item.paid_scarlette) {
            acc.paidScarlette += scarletteOp;
          } else {
            acc.pendingScarlette += scarletteOp;
            acc.pendingScarletteCount += 1;
          }
        }

        // Victoria (Nómina operativa separada de utilidades)
        const victoriaOp = calc.victoriaShiftPayout + calc.victoriaFreightPayout + calc.victoriaStationeryPayout;
        acc.totalVictoria += calc.victoriaTotalPayout;
        acc.totalVictoriaProfit += calc.victoriaProfitShare;
        acc.totalVictoriaOp += victoriaOp;
        if (victoriaOp > 0) {
          if (item.paid_victoria) {
            acc.paidVictoria += victoriaOp;
          } else {
            acc.pendingVictoria += victoriaOp;
            acc.pendingVictoriaCount += 1;
          }
        }

        // Staff Externo (contabilizado persona por persona)
        acc.totalExternal += calc.externalTotalPayout;
        const extMembers = getExternalStaffMembers(item, calc.externalTotalPayout);
        extMembers.forEach(m => {
          if (m.isPaid) {
            acc.paidExternal += m.amount;
          } else {
            acc.pendingExternal += m.amount;
            acc.pendingExternalCount += 1;
          }
        });

        return acc;
      },
      {
        totalRevenue: 0,
        totalStands: 0,
        totalStationery: 0,
        totalSupplies: 0,
        totalSuppliesServices: 0,
        totalSuppliesStationery: 0,
        totalExpenses: 0,
        totalNetProfit: 0,
        totalCompanyFund: 0,
        totalScarlette: 0,
        totalScarletteProfit: 0,
        totalScarletteOp: 0,
        paidScarlette: 0,
        pendingScarlette: 0,
        pendingScarletteCount: 0,
        totalVictoria: 0,
        totalVictoriaProfit: 0,
        totalVictoriaOp: 0,
        paidVictoria: 0,
        pendingVictoria: 0,
        pendingVictoriaCount: 0,
        totalExternal: 0,
        paidExternal: 0,
        pendingExternal: 0,
        pendingExternalCount: 0,
      }
    );
  }, [settlementsWithCalc]);

  // Toggle individual de dispersión de nómina (soporta persona individual para Staff Externo)
  const handleTogglePayout = async (
    settlementId: string,
    target: 'scarlette' | 'victoria' | 'external',
    newStatus?: boolean,
    personName?: string
  ) => {
    const nowIso = new Date().toISOString();
    setSettlements(prev => prev.map(s => {
      if (s.id !== settlementId) return s;
      if (target === 'external' && personName) {
        let map: Record<string, { paid: boolean; paid_at: string | null }> = {};
        const parsedNames = String(s.external_staff_names || '')
          .split(/[,&/+]|\s+y\s+/i)
          .map(x => x.trim())
          .filter(Boolean);
        const totalSlots = Math.max(Number(s.external_staff_count || 0), parsedNames.length);
        const members: string[] = [];
        for (let i = 0; i < totalSlots; i++) {
          members.push(parsedNames[i] || `Staff Externo #${i + 1}`);
        }
        if (!members.includes(personName)) members.push(personName);
        if (s.paid_external_json) {
          try {
            const parsed = JSON.parse(s.paid_external_json);
            if (parsed && typeof parsed === 'object') map = { ...parsed };
          } catch {}
        } else if (Boolean(s.paid_external)) {
          members.forEach(m => {
            map[m] = { paid: true, paid_at: s.paid_external_at || nowIso };
          });
        }
        const nextVal = newStatus !== undefined ? newStatus : !Boolean(map[personName]?.paid);
        map[personName] = { paid: nextVal, paid_at: nextVal ? nowIso : null };
        const allPaid = members.length > 0 && members.every(m => Boolean(map[m]?.paid));
        return {
          ...s,
          paid_external_json: JSON.stringify(map),
          paid_external: allPaid,
          paid_external_at: allPaid ? nowIso : null,
        };
      }

      const key = `paid_${target}` as keyof VlbEventSettlement;
      const keyDate = `paid_${target}_at` as keyof VlbEventSettlement;
      const nextVal = newStatus !== undefined ? newStatus : !Boolean(s[key]);
      if (target === 'external') {
        const parsedNames = String(s.external_staff_names || '')
          .split(/[,&/+]|\s+y\s+/i)
          .map(x => x.trim())
          .filter(Boolean);
        const totalSlots = Math.max(Number(s.external_staff_count || 0), parsedNames.length);
        const map: Record<string, { paid: boolean; paid_at: string | null }> = {};
        for (let i = 0; i < totalSlots; i++) {
          const m = parsedNames[i] || `Staff Externo #${i + 1}`;
          map[m] = { paid: nextVal, paid_at: nextVal ? nowIso : null };
        }
        return {
          ...s,
          paid_external: nextVal,
          paid_external_at: nextVal ? nowIso : null,
          paid_external_json: JSON.stringify(map),
        };
      }
      return {
        ...s,
        [key]: nextVal,
        [keyDate]: nextVal ? nowIso : null,
      };
    }));

    try {
      const res = await apiFetch(`/api/vlb/finance/settlements/${settlementId}/payout-toggle`, {
        method: 'PATCH',
        body: JSON.stringify({ target, paid: newStatus, personName })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.settlement) {
          setSettlements(prev => prev.map(s => s.id === settlementId ? data.settlement : s));
          if (detailModalSettlement && detailModalSettlement.id === settlementId) {
            setDetailModalSettlement(data.settlement);
          }
        }
      } else {
        loadData();
      }
    } catch {
      loadData();
    }
  };

  // Formateador de moneda MXN (declarado antes de los useMemo que lo usan)
  const fmt = (num: number) => {
    return `$${Number(num || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatMonthName = (yearMonth: string) => {
    try {
      const [y, m] = yearMonth.split('-');
      const months = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
      return `${months[parseInt(m, 10) - 1]} ${y}`;
    } catch {
      return yearMonth;
    }
  };

  // Lista unificada para la vista de Control de Nómina
  const payrollDisbursements = useMemo(() => {
    const list: Array<{
      id: string;
      settlementId: string;
      eventName: string;
      eventDate: string;
      venue: string;
      target: 'scarlette' | 'victoria' | 'external';
      personName?: string;
      beneficiaryName: string;
      amount: number;
      isPaid: boolean;
      paidAt?: string | null;
      concepts: string[];
      profitShare: number;
      operationalAmount: number;
      settlementItem: VlbEventSettlement;
    }> = [];

    settlementsWithCalc.forEach(({ item, calc }) => {
      // Scarlette (solo nómina operativa del evento; utilidades van en su propia pestaña)
      const scarletteOp = calc.scarletteShiftPayout + calc.scarletteFreightPayout + calc.scarletteStationeryPayout;
      if (scarletteOp > 0) {
        const concepts: string[] = [];
        if (calc.scarletteShiftPayout > 0) concepts.push(`Turno Staff ($${calc.scarletteShiftPayout})`);
        if (calc.scarletteFreightPayout > 0) {
          concepts.push(`Flete / Carro ($${calc.scarletteFreightPayout})${item.car_provider === 'AMBAS_COMPLETO' ? ' (Ambas tarifa completa)' : item.car_provider === 'AMBAS_DIVIDIDO' ? ' (Ambas dividido 50/50)' : ''}`);
        }
        if (calc.scarletteStationeryPayout > 0) concepts.push(`Taller Papelería ($${calc.scarletteStationeryPayout})`);
        if (item.notes) concepts.push(`Nota: ${item.notes}`);

        list.push({
          id: `${item.id}_scarlette`,
          settlementId: item.id,
          eventName: item.event_name,
          eventDate: item.event_date,
          venue: item.venue || '',
          target: 'scarlette',
          beneficiaryName: 'Scarlette Olivo',
          amount: scarletteOp,
          isPaid: Boolean(item.paid_scarlette),
          paidAt: item.paid_scarlette_at,
          concepts,
          profitShare: calc.scarletteProfitShare,
          operationalAmount: scarletteOp,
          settlementItem: item
        });
      }

      // Victoria (solo nómina operativa del evento; utilidades van en su propia pestaña)
      const victoriaOp = calc.victoriaShiftPayout + calc.victoriaFreightPayout + calc.victoriaStationeryPayout;
      if (victoriaOp > 0) {
        const concepts: string[] = [];
        if (calc.victoriaShiftPayout > 0) concepts.push(`Turno Staff ($${calc.victoriaShiftPayout})`);
        if (calc.victoriaFreightPayout > 0) {
          concepts.push(`Flete / Carro ($${calc.victoriaFreightPayout})${item.car_provider === 'AMBAS_COMPLETO' ? ' (Ambas tarifa completa)' : item.car_provider === 'AMBAS_DIVIDIDO' ? ' (Ambas dividido 50/50)' : ''}`);
        }
        if (calc.victoriaStationeryPayout > 0) concepts.push(`Taller Papelería ($${calc.victoriaStationeryPayout})`);
        if (item.notes) concepts.push(`Nota: ${item.notes}`);

        list.push({
          id: `${item.id}_victoria`,
          settlementId: item.id,
          eventName: item.event_name,
          eventDate: item.event_date,
          venue: item.venue || '',
          target: 'victoria',
          beneficiaryName: 'Victoria',
          amount: victoriaOp,
          isPaid: Boolean(item.paid_victoria),
          paidAt: item.paid_victoria_at,
          concepts,
          profitShare: calc.victoriaProfitShare,
          operationalAmount: victoriaOp,
          settlementItem: item
        });
      }

      // Staff Externo (separado por persona para marcar pagos individuales)
      if (calc.externalTotalPayout > 0) {
        const extMembers = getExternalStaffMembers(item, calc.externalTotalPayout);
        extMembers.forEach((member, idx) => {
          const staffConcepts = [`1 turno de apoyo (${fmt(member.amount)})`];
          if (item.notes) {
            staffConcepts.push(`Nota: ${item.notes}`);
          }

          list.push({
            id: `${item.id}_external_${idx}_${member.name}`,
            settlementId: item.id,
            eventName: item.event_name,
            eventDate: item.event_date,
            venue: item.venue || '',
            target: 'external',
            personName: member.name,
            beneficiaryName: `Staff: ${member.name}`,
            amount: member.amount,
            isPaid: member.isPaid,
            paidAt: member.paidAt,
            concepts: staffConcepts,
            profitShare: 0,
            operationalAmount: member.amount,
            settlementItem: item
          });
        });
      }
    });

    return list;
  }, [settlementsWithCalc, settings.staff_rate]);

  const filteredDisbursements = useMemo(() => {
    return payrollDisbursements.filter(d => {
      if (payrollRecipientFilter !== 'ALL') {
        if (payrollRecipientFilter === 'SCARLETTE' && d.target !== 'scarlette') return false;
        if (payrollRecipientFilter === 'VICTORIA' && d.target !== 'victoria') return false;
        if (payrollRecipientFilter === 'EXTERNAL' && d.target !== 'external') return false;
      }
      if (payrollStatusFilter === 'PENDING' && d.isPaid) return false;
      if (payrollStatusFilter === 'PAID' && !d.isPaid) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          (d.eventName || '').toLowerCase().includes(q) ||
          (d.beneficiaryName || '').toLowerCase().includes(q) ||
          (d.venue || '').toLowerCase().includes(q) ||
          (d.settlementItem.notes && d.settlementItem.notes.toLowerCase().includes(q)) ||
          (d.settlementItem.external_staff_names && d.settlementItem.external_staff_names.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [payrollDisbursements, payrollRecipientFilter, payrollStatusFilter, searchQuery]);

  const copyWhatsAppSummary = (item: VlbEventSettlement, calc: ReturnType<typeof calculateEventSettlement>) => {
    let breakdownText = '';
    if (item.supplies_breakdown_json) {
      try {
        const parsed = JSON.parse(item.supplies_breakdown_json);
        if (Array.isArray(parsed) && parsed.length > 0) {
          breakdownText = `   • Desglose Insumos Barra:\n` + parsed.map((it: any) => `     - ${it.name}: ${fmt(it.amount)}`).join('\n') + '\n';
        }
      } catch {}
    }

    const text = `🌸 *LIQUIDACIÓN OPERATIVA VIVA LA BRIDE*\n💍 *Evento:* ${item.event_name}\n📅 *Fecha:* ${item.event_date}${item.venue ? ` · ${item.venue}` : ''}\n\n` +
      `💳 *Ingreso Total:* ${fmt(calc.totalRevenue)}\n` +
      `   • Stands & Servicios: ${fmt(calc.standsAmount)}\n` +
      `   • Papelería Social: ${fmt(calc.stationeryAmount)}\n` +
      (item.freight_charged > 0 ? `   • Flete Cobrado: ${fmt(item.freight_charged)}\n` : '') +
      (item.extra_services > 0 ? `   • Extras: ${fmt(item.extra_services)}\n` : '') +
      `\n📦 *Insumos Directos:* ${fmt(calc.suppliesExpense)}\n` +
      `   • Insumos Stands / Bar: ${fmt(calc.suppliesServicesExpense)}\n` +
      breakdownText +
      `   • Insumos Papelería: ${fmt(calc.suppliesStationeryExpense)}\n` +
      (calc.stationeryAmount > 0 ? `   ✨ Margen Operativo Papelería: ${fmt(calc.stationeryNetMargin)}\n` : '') +
      `\n🛠️ *Operación & Mano de Obra:*\n` +
      (calc.stationeryAmount > 0 && calc.stationeryPayout > 0 ? `   • Elaboración Papelería: ${fmt(calc.stationeryPayout)} (${calc.stationeryBeneficiary === 'AMBAS' ? 'Ambas 50/50' : calc.stationeryBeneficiary})\n` : '') +
      `   • Flete / Carro: ${fmt(calc.freightPayout)} (${calc.freightBeneficiary === 'AMBAS_COMPLETO' ? 'Ambas completo' : calc.freightBeneficiary === 'AMBAS_DIVIDIDO' ? 'Ambas dividido 50/50' : calc.freightBeneficiary})\n` +
      `   • Staff Externo (${calc.externalStaffCount}p${item.external_staff_names ? ` - ${item.external_staff_names}` : ''}): ${fmt(calc.externalStaffPayout)}\n` +
      `   • Turno Scarlette: ${fmt(calc.scarletteShiftPayout)}\n` +
      `   • Turno Victoria: ${fmt(calc.victoriaShiftPayout)}\n` +
      `---------------------------\n` +
      `📉 *Total Gastos:* ${fmt(calc.totalExpenses)}\n` +
      `💎 *Ganancia Neta:* ${fmt(calc.netProfit)}\n\n` +
      `🏛️ *Fondo Empresa (60%):* ${fmt(calc.companyFundAmount)}\n` +
      `🤝 *Bolsa Utilidades (40%):* ${fmt(calc.partnersProfitPool)}\n\n` +
      `💰 *PAGO FINAL SCARLETTE:* ${fmt(calc.scarletteTotalPayout)}\n` +
      `   (Turno: ${fmt(calc.scarletteShiftPayout)} + Carro: ${fmt(calc.scarletteFreightPayout)}${calc.scarletteStationeryPayout > 0 ? ` + Papel: ${fmt(calc.scarletteStationeryPayout)}` : ''} + Utilidad 50%: ${fmt(calc.scarletteProfitShare)})\n\n` +
      `💰 *PAGO FINAL VICTORIA:* ${fmt(calc.victoriaTotalPayout)}\n` +
      `   (Turno: ${fmt(calc.victoriaShiftPayout)} + Carro: ${fmt(calc.victoriaFreightPayout)}${calc.victoriaStationeryPayout > 0 ? ` + Papel: ${fmt(calc.victoriaStationeryPayout)}` : ''} + Utilidad 50%: ${fmt(calc.victoriaProfitShare)})\n\n` +
      `💼 *PAGO STAFF / MAQUILA EXTERNA:* ${fmt(calc.externalTotalPayout)}${item.external_staff_names ? ` (${item.external_staff_names})` : ''}` +
      (item.notes ? `\n\n📝 *Notas:* ${item.notes}` : '');

    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedBreakdownId(item.id);
      setTimeout(() => setCopiedBreakdownId(null), 3000);
      showToast('Resumen copiado para WhatsApp ✨');
    }
  };

  // ----------------------------------------
  // VISTA PRINCIPAL (SOLO ADMINISTRADORES)
  // ----------------------------------------
  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Toast Notification */}
      {toastMessage && (
        <div className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-2xl shadow-xl flex items-center space-x-2 text-xs font-bold border transition ${
          toastMessage.type === 'error'
            ? 'bg-[#FFF0F2] text-[#C83460] border-[#F5C2CD]'
            : 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]'
        }`}>
          {toastMessage.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* HEADER DE CONTROL */}
      <div className="bg-[#FFFFFF] p-6 rounded-3xl border border-[#EAE3DA] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center space-x-2">
            <span className="text-[10px] font-bold text-[#E84E6D] bg-[#FFF6F8] px-2.5 py-0.5 rounded-full border border-[#F5C2CD] uppercase tracking-wider">
              Dirección & Socias
            </span>
            <span className="text-[10px] font-bold text-[#8C767E] bg-[#FCFAF7] px-2.5 py-0.5 rounded-full border border-[#EAE3DA] uppercase">
              60% Empresa · 40% Socias (50/50)
            </span>
          </div>
          <h1 className="font-serif text-2xl font-bold text-[#4E3841] flex items-center space-x-2">
            <span>Nómina, Gastos & Reparto de Utilidades</span>
          </h1>
          <p className="text-xs text-[#8C767E]">
            Cálculo automatizado de turnos de staff, asignación de carro/papelería, fondo de reserva y liquidación neta por evento.
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2.5 self-start md:self-auto">
          <button
            onClick={handleOpenNew}
            className="px-3.5 py-2 rounded-xl bg-[#8F606A] hover:bg-[#58352F] text-[#FFFFFF] text-xs font-bold transition flex items-center space-x-1.5 shadow-2xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#CCDACC]" />
            <span>Nuevo Evento</span>
          </button>

          <button
            onClick={handleSyncOrders}
            className="px-3 py-2 rounded-xl bg-[#FCFAF7] hover:bg-[#FAF6F2] text-[#70443D] border border-[#EAE3DA] text-xs font-semibold transition flex items-center space-x-1.5 cursor-pointer shadow-2xs"
            title="Sincronizar pedidos de Viva la Bride no registrados aún"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#9C665C]" />
            <span>Sincronizar Pedidos</span>
          </button>

          <button
            onClick={() => setShowSettingsModal(true)}
            className="px-3 py-2 rounded-xl bg-[#FCFAF7] hover:bg-[#FAF6F2] text-[#70443D] border border-[#EAE3DA] text-xs font-semibold transition flex items-center space-x-1.5 cursor-pointer shadow-2xs"
            title="Ajustar tarifas operativas"
          >
            <Settings className="w-3.5 h-3.5 text-[#9C665C]" />
            <span>Tarifas</span>
          </button>

          <div
            className="px-3 py-2 rounded-xl bg-[#FAF6F2] text-[#70443D] border border-[#EAE3DA] text-xs font-bold flex items-center space-x-1.5 shadow-2xs"
            title="Módulo visible exclusivamente para usuarios con rol de Administrador"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#1EBE5D]" />
            <span>Exclusivo Admin</span>
          </div>
        </div>
      </div>

      {/* TARJETAS DE RESUMEN GLOBAL (KPIs) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Ingresos Totales */}
        <div className="bg-[#FFFFFF] p-4 rounded-3xl border border-[#EAE3DA] shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[#8C767E]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Ingreso Total Venta</span>
            <TrendingUp className="w-4 h-4 text-[#1EBE5D]" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-serif text-[#4E3841]">
            {fmt(globalKpis.totalRevenue)}
          </div>
          <div className="text-[10px] text-[#8C767E] flex flex-wrap items-center justify-between gap-1 pt-0.5 border-t border-[#F7F3EE]">
            <span>Stands: {fmt(globalKpis.totalStands)}</span>
            <span className="text-[#E84E6D]">Papel: {fmt(globalKpis.totalStationery)}</span>
          </div>
        </div>

        {/* Ganancia Neta Real */}
        <div className="bg-[#FFFFFF] p-4 rounded-3xl border border-[#EAE3DA] shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[#8C767E]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Ganancia Neta Real</span>
            <Sparkles className="w-4 h-4 text-[#C83460]" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-serif text-[#C83460]">
            {fmt(globalKpis.totalNetProfit)}
          </div>
          <div className="text-[10px] text-[#8C767E]">
            Gastos Totales: {fmt(globalKpis.totalExpenses)}
          </div>
        </div>

        {/* Fondo Empresa VLB (60%) */}
        <div className="bg-[#FAF6F2] p-4 rounded-3xl border border-[#EAE3DA] shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[#8C767E]">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9C665C]">Fondo Empresa (60%)</span>
            <PieChart className="w-4 h-4 text-[#9C665C]" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-serif text-[#9C665C]">
            {fmt(globalKpis.totalCompanyFund)}
          </div>
          <div className="text-[10px] text-[#8C767E]">
            Reserva fija, reinversión & taller
          </div>
        </div>

        {/* Total Insumos */}
        <div className="bg-[#FFFFFF] p-4 rounded-3xl border border-[#EAE3DA] shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[#8C767E]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Insumos y Materiales</span>
            <DollarSign className="w-4 h-4 text-[#8C767E]" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-serif text-[#4E3841]">
            {fmt(globalKpis.totalSupplies)}
          </div>
          <div className="text-[10px] text-[#8C767E] flex flex-wrap items-center justify-between gap-1 pt-0.5 border-t border-[#F7F3EE]">
            <span>Stands: {fmt(globalKpis.totalSuppliesServices)}</span>
            <span className="text-[#E84E6D]">Papel: {fmt(globalKpis.totalSuppliesStationery)}</span>
          </div>
        </div>
      </div>

      {/* TARJETAS DE NÓMINA OPERATIVA & STAFF */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Scarlette */}
        <div className="bg-[#FFFFFF] p-5 rounded-3xl border-2 border-[#EAE3DA] shadow-xs space-y-2 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#70443D] uppercase tracking-wider">Nómina Operativa</span>
            <div className="flex items-center space-x-1 text-[10px]">
              <span className="font-bold text-[#E84E6D] bg-[#FFF6F8] px-2 py-0.5 rounded-full border border-[#F5C2CD]">
                Op. por pagar: {fmt(globalKpis.pendingScarlette)}
              </span>
            </div>
          </div>
          <h3 className="font-serif text-lg font-bold text-[#4E3841]">Scarlette Olivo</h3>
          <div className="text-2xl font-bold font-serif text-[#70443D]">
            {fmt(globalKpis.totalScarletteOp)}
          </div>
          <div className="space-y-1 text-[11px] pt-1.5 border-t border-[#EAE3DA]">
            <div className="flex justify-between text-[#8C767E]">
              <span>• Turnos, Carro & Taller:</span>
              <span className="font-semibold text-[#4E3841]">{fmt(globalKpis.totalScarletteOp)}</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveSubView('profits')}
              className="w-full flex justify-between text-[#8C767E] hover:text-[#9C665C] transition cursor-pointer"
            >
              <span>• Utilidad acumulada (20%):</span>
              <span className="font-bold text-[#9C665C] underline decoration-dotted">{fmt(globalKpis.totalScarletteProfit)}</span>
            </button>
          </div>
        </div>

        {/* Victoria */}
        <div className="bg-[#FFFFFF] p-5 rounded-3xl border-2 border-[#EAE3DA] shadow-xs space-y-2 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#70443D] uppercase tracking-wider">Nómina Operativa</span>
            <div className="flex items-center space-x-1 text-[10px]">
              <span className="font-bold text-[#70443D] bg-[#FCFAF7] px-2 py-0.5 rounded-full border border-[#EAE3DA]">
                Op. por pagar: {fmt(globalKpis.pendingVictoria)}
              </span>
            </div>
          </div>
          <h3 className="font-serif text-lg font-bold text-[#4E3841]">Victoria</h3>
          <div className="text-2xl font-bold font-serif text-[#70443D]">
            {fmt(globalKpis.totalVictoriaOp)}
          </div>
          <div className="space-y-1 text-[11px] pt-1.5 border-t border-[#EAE3DA]">
            <div className="flex justify-between text-[#8C767E]">
              <span>• Turnos, Carro & Taller:</span>
              <span className="font-semibold text-[#4E3841]">{fmt(globalKpis.totalVictoriaOp)}</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveSubView('profits')}
              className="w-full flex justify-between text-[#8C767E] hover:text-[#9C665C] transition cursor-pointer"
            >
              <span>• Utilidad acumulada (20%):</span>
              <span className="font-bold text-[#9C665C] underline decoration-dotted">{fmt(globalKpis.totalVictoriaProfit)}</span>
            </button>
          </div>
        </div>

        {/* Staff Externo */}
        <div className="bg-[#FFFFFF] p-5 rounded-3xl border border-[#EAE3DA] shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#8C767E] uppercase tracking-wider">Staff Externo</span>
            <div className="flex items-center space-x-1 text-[10px]">
              <span className="font-bold text-[#8C767E] bg-[#FAF6F2] px-2 py-0.5 rounded-full border border-[#EAE3DA]">
                Por pagar: {fmt(globalKpis.pendingExternal)}
              </span>
            </div>
          </div>
          <h3 className="font-serif text-lg font-bold text-[#4E3841]">Apoyo Operativo</h3>
          <div className="text-2xl font-bold font-serif text-[#4E3841]">
            {fmt(globalKpis.totalExternal)}
          </div>
          <p className="text-[11px] text-[#8C767E] leading-tight">
            Turnos de personal externo a ${settings.staff_rate} MXN por turno para apoyo en montajes y barras.
          </p>
        </div>
      </div>

      {/* SUB-VISTAS: LIQUIDACIONES DE EVENTOS · NÓMINA OPERATIVA · REPARTO DE UTILIDADES */}
      <div className="flex items-center justify-between border-b border-[#EAE3DA] pb-2 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setActiveSubView('events')}
            className={`px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center space-x-2 cursor-pointer ${
              activeSubView === 'events'
                ? 'bg-[#70443D] text-[#FCFAF7] shadow-xs'
                : 'bg-[#FCFAF7] text-[#8C767E] hover:text-[#4E3841] border border-[#EAE3DA]'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Liquidaciones & Eventos ({settlementsWithCalc.length})</span>
          </button>

          <button
            onClick={() => setActiveSubView('payroll')}
            className={`px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center space-x-2 cursor-pointer relative ${
              activeSubView === 'payroll'
                ? 'bg-[#E84E6D] text-white shadow-xs'
                : 'bg-[#FCFAF7] text-[#8C767E] hover:text-[#4E3841] border border-[#EAE3DA]'
            }`}
          >
            <Banknote className="w-3.5 h-3.5" />
            <span>Nómina Operativa & Dispersión</span>
            {(globalKpis.pendingScarletteCount + globalKpis.pendingVictoriaCount + globalKpis.pendingExternalCount) > 0 && (
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                activeSubView === 'payroll' ? 'bg-white text-[#E84E6D]' : 'bg-[#E84E6D] text-white'
              }`}>
                {globalKpis.pendingScarletteCount + globalKpis.pendingVictoriaCount + globalKpis.pendingExternalCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveSubView('profits')}
            className={`px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center space-x-2 cursor-pointer ${
              activeSubView === 'profits'
                ? 'bg-[#9C665C] text-white shadow-xs'
                : 'bg-[#FCFAF7] text-[#8C767E] hover:text-[#4E3841] border border-[#EAE3DA]'
            }`}
          >
            <PieChart className="w-3.5 h-3.5" />
            <span>Reparto de Utilidades (40%)</span>
          </button>
        </div>
      </div>

      {/* ---------------------------------------------------- */}
      {/* VISTA 1: LIQUIDACIONES & EVENTOS */}
      {/* ---------------------------------------------------- */}
      {activeSubView === 'events' && (
        <div className="space-y-4">
          {/* FILTROS Y BÚSQUEDA */}
      <div className="bg-[#FFFFFF] p-4 rounded-2xl border border-[#EAE3DA] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center flex-wrap gap-2">
          {/* Filtro Mes */}
          <div className="flex items-center space-x-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#8C767E]" />
            <select
              value={selectedMonth}
              onChange={e => setSelectedMonth(e.target.value)}
              className="px-3 py-1.5 text-xs bg-[#FCFAF7] border border-[#EAE3DA] rounded-xl text-[#4E3841] focus:outline-none focus:ring-1 focus:ring-[#9C665C] cursor-pointer"
            >
              <option value="ALL">📅 Todos los Meses</option>
              {availableMonths.map(m => (
                <option key={m} value={m}>{formatMonthName(m)}</option>
              ))}
            </select>
          </div>

          {/* Filtro Estado */}
          <select
            value={selectedStatus}
            onChange={e => setSelectedStatus(e.target.value as any)}
            className="px-3 py-1.5 text-xs bg-[#FCFAF7] border border-[#EAE3DA] rounded-xl text-[#4E3841] focus:outline-none focus:ring-1 focus:ring-[#9C665C] cursor-pointer"
          >
            <option value="ALL">⚡ Todos los Estados</option>
            <option value="PENDIENTE">⏳ Pendientes de Liquidar</option>
            <option value="LIQUIDADO">✅ Liquidados</option>
          </select>
        </div>

        {/* Buscador */}
        <div className="relative w-full sm:w-64">
          <input
            type="text"
            placeholder="Buscar por cliente o venue..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full pl-3 pr-8 py-1.5 text-xs bg-[#FCFAF7] border border-[#EAE3DA] rounded-xl text-[#4E3841] focus:outline-none focus:ring-1 focus:ring-[#9C665C]"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-2 text-[#8C767E] hover:text-[#4E3841]"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* TABLA PRINCIPAL DE EVENTOS */}
      <div className="bg-[#FFFFFF] rounded-3xl border border-[#EAE3DA] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#FCFAF7] border-b border-[#EAE3DA] text-[10px] font-bold uppercase tracking-wider text-[#8C767E]">
                <th className="py-3 px-3.5">Fecha & Evento</th>
                <th className="py-3 px-3 text-right">Ingreso Venta</th>
                <th className="py-3 px-3 text-right">Insumos</th>
                <th className="py-3 px-3 text-center">Flete / Carro</th>
                <th className="py-3 px-3 text-center">Papelería</th>
                <th className="py-3 px-3 text-center">Staff Asistencia</th>
                <th className="py-3 px-3 text-right">Ganancia Neta</th>
                <th className="py-3 px-3 text-right font-bold text-[#9C665C]">60% VLB</th>
                <th className="py-3 px-3 text-right font-bold text-[#70443D]">Pago Op. Victoria</th>
                <th className="py-3 px-3 text-right font-bold text-[#70443D]">Pago Op. Scarlette</th>
                <th className="py-3 px-3 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F7F3EE]">
              {settlementsWithCalc.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-[#8C767E]">
                    <div className="max-w-xs mx-auto space-y-2">
                      <HelpCircle className="w-8 h-8 mx-auto text-[#B88A82]" />
                      <p className="font-bold text-sm text-[#4E3841]">No hay eventos registrados en este periodo</p>
                      <p className="text-xs">
                        Haz clic en <strong>"Nuevo Evento"</strong> o en <strong>"Sincronizar Pedidos"</strong> para vincular automáticamente los pedidos de Viva la Bride.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                settlementsWithCalc.map(({ item, calc }) => (
                  <tr key={item.id} className="hover:bg-[#FCFAF7] transition">
                    {/* Fecha & Evento */}
                    <td className="py-3.5 px-3.5 space-y-0.5">
                      <div className="flex items-center space-x-1.5">
                        <span className="font-serif font-bold text-sm text-[#4E3841]">
                          {item.event_name}
                        </span>
                        {item.status === 'LIQUIDADO' ? (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-[#E8F8EE] text-[#1EBE5D] border border-[#BCE8CB]">
                            Liquidado
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-[#FFF6F8] text-[#E84E6D] border border-[#F5C2CD]">
                            Pendiente
                          </span>
                        )}
                      </div>
                      <div className="flex items-center space-x-2 text-[11px] text-[#8C767E]">
                        <span className="flex items-center space-x-1">
                          <Calendar className="w-3 h-3 text-[#B88A82]" />
                          <span>{item.event_date}</span>
                        </span>
                        {item.venue && (
                          <span className="flex items-center space-x-1 truncate max-w-[120px]">
                            <MapPin className="w-3 h-3 text-[#B88A82]" />
                            <span className="truncate">{item.venue}</span>
                          </span>
                        )}
                      </div>
                      {item.notes && (
                        <div className="text-[10px] text-[#8C767E] italic truncate max-w-[190px]" title={item.notes}>
                          📝 {item.notes}
                        </div>
                      )}
                    </td>

                    {/* Ingreso Venta */}
                    <td className="py-3.5 px-3 text-right">
                      <div className="font-bold text-sm text-[#4E3841]">{fmt(calc.totalRevenue)}</div>
                      <div className="text-[10px] text-[#8C767E] flex flex-col items-end gap-0.5 mt-0.5">
                        {calc.standsAmount > 0 && <span>Stands: {fmt(calc.standsAmount)}</span>}
                        {calc.stationeryAmount > 0 && <span className="text-[#E84E6D]">Papel: {fmt(calc.stationeryAmount)}</span>}
                        {item.freight_charged > 0 && <span className="text-[#9C665C]">+Flt: {fmt(item.freight_charged)}</span>}
                      </div>
                    </td>

                    {/* Insumos */}
                    <td className="py-3.5 px-3 text-right">
                      <div className={calc.suppliesExpense > 0 ? 'text-[#4E3841] font-semibold text-xs' : 'text-[#A69995] text-xs'}>
                        {fmt(calc.suppliesExpense)}
                      </div>
                      {(calc.suppliesServicesExpense > 0 || calc.suppliesStationeryExpense > 0) && (
                        <div className="text-[9px] text-[#8C767E] flex flex-col items-end gap-0.5 mt-0.5">
                          {calc.suppliesServicesExpense > 0 && <span>Stands: {fmt(calc.suppliesServicesExpense)}</span>}
                          {calc.suppliesStationeryExpense > 0 && <span className="text-[#E84E6D]">Papel: {fmt(calc.suppliesStationeryExpense)}</span>}
                        </div>
                      )}
                    </td>

                    {/* Flete / Carro */}
                    <td className="py-3.5 px-3 text-center">
                      {calc.freightPayout > 0 ? (
                        <div className="space-y-0.5">
                          <span className={`inline-block px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                            item.car_provider === 'SCARLETTE'
                              ? 'bg-[#FFF6F8] text-[#E84E6D] border border-[#F5C2CD]'
                              : item.car_provider === 'VICTORIA'
                              ? 'bg-[#FAF6F2] text-[#70443D] border border-[#EAE3DA]'
                              : (item.car_provider === 'AMBAS_COMPLETO' || item.car_provider === 'AMBAS_DIVIDIDO')
                              ? 'bg-[#F2EDFF] text-[#6E42C1] border border-[#D5C2F5]'
                              : 'bg-gray-100 text-gray-700'
                          }`}>
                            {item.car_provider === 'SCARLETTE'
                              ? 'Scarlette'
                              : item.car_provider === 'VICTORIA'
                              ? 'Victoria'
                              : item.car_provider === 'AMBAS_COMPLETO'
                              ? 'Ambas ($500 c/u)'
                              : item.car_provider === 'AMBAS_DIVIDIDO'
                              ? 'Ambas (50/50)'
                              : 'Externo'}
                          </span>
                          <div className="text-[10px] text-[#8C767E] font-mono">{fmt(calc.freightPayout)}</div>
                        </div>
                      ) : (
                        <span className="text-[#A69995] text-[11px]">-</span>
                      )}
                    </td>

                    {/* Papelería */}
                    <td className="py-3.5 px-3 text-center">
                      {calc.stationeryPayout > 0 && calc.stationeryAmount > 0 ? (
                        <div className="space-y-0.5">
                          <span className={`inline-block px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                            item.stationery_provider === 'SCARLETTE'
                              ? 'bg-[#FFF6F8] text-[#E84E6D] border border-[#F5C2CD]'
                              : item.stationery_provider === 'VICTORIA'
                              ? 'bg-[#FAF6F2] text-[#70443D] border border-[#EAE3DA]'
                              : item.stationery_provider === 'AMBAS'
                              ? 'bg-[#F2EDFF] text-[#6E42C1] border border-[#D5C2F5]'
                              : 'bg-gray-100 text-gray-700'
                          }`}>
                            {item.stationery_provider === 'SCARLETTE'
                              ? 'Scarlette'
                              : item.stationery_provider === 'VICTORIA'
                              ? 'Victoria'
                              : item.stationery_provider === 'AMBAS'
                              ? 'Ambas 50/50'
                              : 'Externo'}
                          </span>
                          <div className="text-[10px] text-[#8C767E] font-mono font-semibold">
                            {fmt(calc.stationeryPayout)}
                            {item.stationery_provider === 'AMBAS' && (
                              <span className="block text-[9px] text-[#805AD5]">({fmt(calc.scarletteStationeryPayout)} c/u)</span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[#A69995] text-[11px]">-</span>
                      )}
                    </td>

                    {/* Staff Asistencia (muestra únicamente a quien SÍ asistió) */}
                    <td className="py-3.5 px-3 text-center space-y-1">
                      {!item.staff_scarlette && !item.staff_victoria && item.external_staff_count === 0 ? (
                        <span className="text-[#A69995] text-[11px]">—</span>
                      ) : (
                        <>
                          <div className="flex flex-wrap items-center justify-center gap-1 text-[10px]">
                            {item.staff_scarlette && (
                              <span className="px-2 py-0.5 rounded-md font-bold bg-[#FFF0F3] text-[#E84E6D] border border-[#F5C2CD]">
                                Scarlette
                              </span>
                            )}
                            {item.staff_victoria && (
                              <span className="px-2 py-0.5 rounded-md font-bold bg-[#FAF6F2] text-[#70443D] border border-[#DFD1C4]">
                                Victoria
                              </span>
                            )}
                            {item.external_staff_count > 0 && (
                              <span className="px-1.5 py-0.5 rounded-md bg-[#FAF6F2] text-[#8C767E] font-semibold border border-[#EAE3DA]">
                                +{item.external_staff_count} ext
                              </span>
                            )}
                          </div>
                          {item.external_staff_names && (
                            <div className="text-[9px] text-[#8C767E] truncate max-w-[130px] mx-auto font-medium" title={item.external_staff_names}>
                              {item.external_staff_names}
                            </div>
                          )}
                          {item.external_staff_count > 0 && (() => {
                            const extMembers = getExternalStaffMembers(item, calc.externalTotalPayout);
                            const paidCount = extMembers.filter(m => m.isPaid).length;
                            const totalCount = extMembers.length;
                            const allPaid = totalCount > 0 && paidCount === totalCount;
                            const partialPaid = paidCount > 0 && paidCount < totalCount;
                            return (
                              <div>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleTogglePayout(item.id, 'external', !allPaid);
                                  }}
                                  className={`mt-1 inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[9px] font-bold transition cursor-pointer ${
                                    allPaid
                                      ? 'bg-[#E8F8EE] text-[#1EBE5D] border border-[#BCE8CB]'
                                      : partialPaid
                                      ? 'bg-[#FFF8EB] text-[#B45309] border border-[#FDE68A] hover:bg-[#FEF3C7]'
                                      : 'bg-gray-100 text-gray-600 border border-gray-200 hover:bg-gray-200'
                                  }`}
                                  title={
                                    allPaid
                                      ? 'Todo el staff pagado. Clic para desmarcar'
                                      : partialPaid
                                      ? `${paidCount} de ${totalCount} pagados. Clic para marcar a todos pagados`
                                      : 'Staff por pagar. Clic para marcar a todos pagados'
                                  }
                                >
                                  {allPaid ? <CheckCircle2 className="w-2.5 h-2.5" /> : <Clock className="w-2.5 h-2.5" />}
                                  <span>{allPaid ? 'Staff Pagado' : partialPaid ? `Staff ${paidCount}/${totalCount}` : 'Staff Pend.'}</span>
                                </button>
                              </div>
                            );
                          })()}
                        </>
                      )}
                    </td>

                    {/* Ganancia Neta */}
                    <td className="py-3.5 px-3 text-right">
                      <span className="font-bold text-sm text-[#C83460]">
                        {fmt(calc.netProfit)}
                      </span>
                    </td>

                    {/* 60% VLB */}
                    <td className="py-3.5 px-3 text-right font-bold text-[#9C665C] font-mono">
                      {fmt(calc.companyFundAmount)}
                    </td>

                    {/* Pago Operativo Victoria (solo Turno + Carro + Papelería; utilidades en su pestaña) */}
                    {(() => {
                      const victoriaOp = calc.victoriaShiftPayout + calc.victoriaFreightPayout + calc.victoriaStationeryPayout;
                      const parts: string[] = [];
                      if (calc.victoriaShiftPayout > 0) parts.push(`Turno ${fmt(calc.victoriaShiftPayout)}`);
                      if (calc.victoriaFreightPayout > 0) parts.push(`Carro ${fmt(calc.victoriaFreightPayout)}`);
                      if (calc.victoriaStationeryPayout > 0) parts.push(`Papel ${fmt(calc.victoriaStationeryPayout)}`);
                      return (
                        <td className="py-3.5 px-3 text-right">
                          {victoriaOp > 0 ? (
                            <>
                              <div className="font-bold text-sm text-[#70443D] font-mono">
                                {fmt(victoriaOp)}
                              </div>
                              <div className="text-[9px] text-[#8C767E] font-sans leading-tight mt-0.5">
                                {parts.join(' · ')}
                              </div>
                              <div>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleTogglePayout(item.id, 'victoria');
                                  }}
                                  className={`mt-1 inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[9px] font-bold transition cursor-pointer ${
                                    item.paid_victoria
                                      ? 'bg-[#E8F8EE] text-[#1EBE5D] border border-[#BCE8CB]'
                                      : 'bg-[#FFF6F8] text-[#70443D] border border-[#EAE3DA] hover:bg-[#FAF6F2]'
                                  }`}
                                  title={item.paid_victoria ? 'Pagado. Clic para desmarcar' : 'Pendiente de dispersar. Clic para marcar pagado'}
                                >
                                  {item.paid_victoria ? <CheckCircle2 className="w-2.5 h-2.5" /> : <Clock className="w-2.5 h-2.5" />}
                                  <span>{item.paid_victoria ? 'Pagado' : 'Por pagar'}</span>
                                </button>
                              </div>
                            </>
                          ) : (
                            <span className="text-[#A69995] text-xs">—</span>
                          )}
                        </td>
                      );
                    })()}

                    {/* Pago Operativo Scarlette (solo Turno + Carro + Papelería; utilidades en su pestaña) */}
                    {(() => {
                      const scarletteOp = calc.scarletteShiftPayout + calc.scarletteFreightPayout + calc.scarletteStationeryPayout;
                      const parts: string[] = [];
                      if (calc.scarletteShiftPayout > 0) parts.push(`Turno ${fmt(calc.scarletteShiftPayout)}`);
                      if (calc.scarletteFreightPayout > 0) parts.push(`Carro ${fmt(calc.scarletteFreightPayout)}`);
                      if (calc.scarletteStationeryPayout > 0) parts.push(`Papel ${fmt(calc.scarletteStationeryPayout)}`);
                      return (
                        <td className="py-3.5 px-3 text-right">
                          {scarletteOp > 0 ? (
                            <>
                              <div className="font-bold text-sm text-[#E84E6D] font-mono">
                                {fmt(scarletteOp)}
                              </div>
                              <div className="text-[9px] text-[#8C767E] font-sans leading-tight mt-0.5">
                                {parts.join(' · ')}
                              </div>
                              <div>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleTogglePayout(item.id, 'scarlette');
                                  }}
                                  className={`mt-1 inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[9px] font-bold transition cursor-pointer ${
                                    item.paid_scarlette
                                      ? 'bg-[#E8F8EE] text-[#1EBE5D] border border-[#BCE8CB]'
                                      : 'bg-[#FFF6F8] text-[#E84E6D] border border-[#F5C2CD] hover:bg-[#FFE8ED]'
                                  }`}
                                  title={item.paid_scarlette ? 'Pagado. Clic para desmarcar' : 'Pendiente de dispersar. Clic para marcar pagado'}
                                >
                                  {item.paid_scarlette ? <CheckCircle2 className="w-2.5 h-2.5" /> : <Clock className="w-2.5 h-2.5" />}
                                  <span>{item.paid_scarlette ? 'Pagado' : 'Por pagar'}</span>
                                </button>
                              </div>
                            </>
                          ) : (
                            <span className="text-[#A69995] text-xs">—</span>
                          )}
                        </td>
                      );
                    })()}

                    {/* Acciones */}
                    <td className="py-3.5 px-3 text-center">
                      <div className="flex items-center justify-center space-x-1">
                        <button
                          onClick={() => setDetailModalSettlement(item)}
                          className="p-1.5 rounded-lg bg-[#FAF6F2] hover:bg-[#F6ECE8] text-[#9C665C] transition cursor-pointer"
                          title="Ver desglose detallado de liquidación"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleOpenEdit(item)}
                          className="p-1.5 rounded-lg bg-[#FAF6F2] hover:bg-[#F6ECE8] text-[#70443D] transition cursor-pointer"
                          title="Editar insumos y datos operativos"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteSettlement(item.id, item.event_name)}
                          className="p-1.5 rounded-lg bg-[#FFF6F8] hover:bg-[#FEEBF0] text-[#E84E6D] transition cursor-pointer"
                          title="Eliminar liquidación"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* VISTA 2: CONTROL DE NÓMINA & DISPERSIÓN DE PAGOS */}
      {/* ---------------------------------------------------- */}
      {activeSubView === 'payroll' && (
        <div className="space-y-4">
          {/* BARRA DE FILTROS DE NÓMINA */}
          <div className="bg-[#FFFFFF] p-4 rounded-2xl border border-[#EAE3DA] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Filtros Beneficiario */}
            <div className="flex items-center flex-wrap gap-1.5 text-xs">
              <span className="font-bold text-[#8C767E] mr-1">Beneficiario:</span>
              <button
                onClick={() => setPayrollRecipientFilter('ALL')}
                className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer ${
                  payrollRecipientFilter === 'ALL'
                    ? 'bg-[#8F606A] text-white'
                    : 'bg-[#FCFAF7] text-[#8C767E] hover:text-[#4E3841] border border-[#EAE3DA]'
                }`}
              >
                Todos ({payrollDisbursements.length})
              </button>
              <button
                onClick={() => setPayrollRecipientFilter('SCARLETTE')}
                className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer ${
                  payrollRecipientFilter === 'SCARLETTE'
                    ? 'bg-[#E84E6D] text-white'
                    : 'bg-[#FCFAF7] text-[#8C767E] hover:text-[#4E3841] border border-[#EAE3DA]'
                }`}
              >
                Scarlette Olivo
              </button>
              <button
                onClick={() => setPayrollRecipientFilter('VICTORIA')}
                className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer ${
                  payrollRecipientFilter === 'VICTORIA'
                    ? 'bg-[#70443D] text-white'
                    : 'bg-[#FCFAF7] text-[#8C767E] hover:text-[#4E3841] border border-[#EAE3DA]'
                }`}
              >
                Victoria
              </button>
              <button
                onClick={() => setPayrollRecipientFilter('EXTERNAL')}
                className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer ${
                  payrollRecipientFilter === 'EXTERNAL'
                    ? 'bg-gray-800 text-white'
                    : 'bg-[#FCFAF7] text-[#8C767E] hover:text-[#4E3841] border border-[#EAE3DA]'
                }`}
              >
                Staff Externo
              </button>
            </div>

            {/* Filtros Estado & Búsqueda */}
            <div className="flex items-center flex-wrap gap-2 text-xs">
              <div className="flex items-center space-x-1">
                <button
                  onClick={() => setPayrollStatusFilter('PENDING')}
                  className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer flex items-center space-x-1 ${
                    payrollStatusFilter === 'PENDING'
                      ? 'bg-[#FFF6F8] text-[#E84E6D] border-2 border-[#F5C2CD]'
                      : 'bg-[#FCFAF7] text-[#8C767E] hover:text-[#4E3841] border border-[#EAE3DA]'
                  }`}
                >
                  <Clock className="w-3 h-3" />
                  <span>Por Dispersar</span>
                </button>
                <button
                  onClick={() => setPayrollStatusFilter('PAID')}
                  className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer flex items-center space-x-1 ${
                    payrollStatusFilter === 'PAID'
                      ? 'bg-[#E8F8EE] text-[#1EBE5D] border-2 border-[#BCE8CB]'
                      : 'bg-[#FCFAF7] text-[#8C767E] hover:text-[#4E3841] border border-[#EAE3DA]'
                  }`}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Pagados</span>
                </button>
                <button
                  onClick={() => setPayrollStatusFilter('ALL')}
                  className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer ${
                    payrollStatusFilter === 'ALL'
                      ? 'bg-[#8F606A] text-white'
                      : 'bg-[#FCFAF7] text-[#8C767E] hover:text-[#4E3841] border border-[#EAE3DA]'
                  }`}
                >
                  Ver Todos
                </button>
              </div>

              <div className="relative w-44">
                <input
                  type="text"
                  placeholder="Buscar evento..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full pl-3 pr-7 py-1.5 text-xs bg-[#FCFAF7] border border-[#EAE3DA] rounded-xl text-[#4E3841] focus:outline-none focus:ring-1 focus:ring-[#9C665C]"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-2 text-[#8C767E] hover:text-[#4E3841]"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* TABLA PRINCIPAL DE NÓMINA */}
          <div className="bg-[#FFFFFF] rounded-3xl border border-[#EAE3DA] shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#FCFAF7] border-b border-[#EAE3DA] text-[10px] font-bold uppercase tracking-wider text-[#8C767E]">
                    <th className="py-3 px-4">Fecha & Evento</th>
                    <th className="py-3 px-4">Beneficiario</th>
                    <th className="py-3 px-4">Conceptos Desglosados</th>
                    <th className="py-3 px-4 text-right">Monto a Dispersar</th>
                    <th className="py-3 px-4 text-center">Estado</th>
                    <th className="py-3 px-4 text-center">Acción de Pago</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F7F3EE]">
                  {filteredDisbursements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-[#8C767E]">
                        <CheckCircle2 className="w-8 h-8 mx-auto text-[#1EBE5D] mb-2" />
                        <p className="font-bold text-sm text-[#4E3841]">
                          {payrollStatusFilter === 'PENDING'
                            ? '¡Todo liquidado! No hay pagos pendientes para este filtro.'
                            : 'No se encontraron pagos con los filtros aplicados.'}
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredDisbursements.map(d => (
                      <tr key={d.id} className="hover:bg-[#FCFAF7] transition">
                        {/* Evento */}
                        <td className="py-3.5 px-4 space-y-0.5">
                          <span className="font-serif font-bold text-sm text-[#4E3841] block">
                            {d.eventName}
                          </span>
                          <span className="text-[11px] text-[#8C767E] flex items-center space-x-1">
                            <Calendar className="w-3 h-3 text-[#B88A82]" />
                            <span>{d.eventDate}</span>
                            {d.venue && <span>· {d.venue}</span>}
                          </span>
                        </td>

                        {/* Beneficiario */}
                        <td className="py-3.5 px-4">
                          <span className={`inline-block px-2.5 py-1 rounded-xl text-xs font-bold ${
                            d.target === 'scarlette'
                              ? 'bg-[#FFF6F8] text-[#E84E6D] border border-[#F5C2CD]'
                              : d.target === 'victoria'
                              ? 'bg-[#FAF6F2] text-[#70443D] border border-[#EAE3DA]'
                              : 'bg-gray-100 text-gray-700 border border-gray-200'
                          }`}>
                            {d.beneficiaryName}
                          </span>
                        </td>

                        {/* Conceptos */}
                        <td className="py-3.5 px-4 space-y-1">
                          <div className="flex flex-wrap gap-1 text-[11px]">
                            {d.concepts.map((c, i) => (
                              <span key={i} className="px-2 py-0.5 rounded-md bg-[#FCFAF7] border border-[#EAE3DA] text-[#8C767E]">
                                {c}
                              </span>
                            ))}
                          </div>
                          {d.target === 'victoria' && d.operationalAmount === 0 && (
                            <span className="text-[10px] text-[#70443D]/80 block italic">
                              * 100% Reparto de utilidades (50% de la bolsa de socias / 20% neto)
                            </span>
                          )}
                        </td>

                        {/* Monto */}
                        <td className="py-3.5 px-4 text-right">
                          <span className="font-bold font-mono text-base text-[#4E3841]">
                            {fmt(d.amount)}
                          </span>
                        </td>

                        {/* Estado */}
                        <td className="py-3.5 px-4 text-center">
                          {d.isPaid ? (
                            <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#E8F8EE] text-[#1EBE5D] border border-[#BCE8CB]">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Pagado</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#FFF6F8] text-[#E84E6D] border border-[#F5C2CD]">
                              <Clock className="w-3 h-3" />
                              <span>Por Dispersar</span>
                            </span>
                          )}
                        </td>

                        {/* Acción */}
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center space-x-1.5">
                            <button
                              onClick={() => handleTogglePayout(d.settlementId, d.target, !d.isPaid, d.personName)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center space-x-1 ${
                                d.isPaid
                                  ? 'bg-[#FCFAF7] hover:bg-gray-100 text-[#8C767E] border border-[#EAE3DA]'
                                  : 'bg-[#1EBE5D] hover:bg-[#19A550] text-white shadow-xs'
                              }`}
                            >
                              {d.isPaid ? (
                                <span>Revertir</span>
                              ) : (
                                <>
                                  <Check className="w-3 h-3" />
                                  <span>Marcar Pagado</span>
                                </>
                              )}
                            </button>
                            <button
                              onClick={() => setDetailModalSettlement(d.settlementItem)}
                              className="p-1.5 rounded-lg bg-[#FAF6F2] hover:bg-[#F6ECE8] text-[#9C665C] transition cursor-pointer"
                              title="Ver desglose completo del evento"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* VISTA 3: REPARTO DE UTILIDADES (60% VLB · 20% VICTORIA · 20% SCARLETTE) */}
      {/* ---------------------------------------------------- */}
      {activeSubView === 'profits' && (
        <div className="space-y-4">
          {/* Resumen de Utilidades del Periodo */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-[#FFFFFF] p-4 rounded-2xl border border-[#EAE3DA] shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C767E] block">
                Ganancia Neta del Periodo
              </span>
              <span className="font-serif text-2xl font-bold text-[#C83460] block mt-1">
                {fmt(globalKpis.totalNetProfit)}
              </span>
              <span className="text-[10px] text-[#8C767E]">
                Después de insumos y operación ({settlementsWithCalc.length} eventos)
              </span>
            </div>

            <div className="bg-[#FAF6F2] p-4 rounded-2xl border border-[#EAE3DA] shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#9C665C] block">
                60% Fondo Empresa VLB
              </span>
              <span className="font-serif text-2xl font-bold text-[#9C665C] block mt-1">
                {fmt(globalKpis.totalCompanyFund)}
              </span>
              <span className="text-[10px] text-[#8C767E]">
                Reserva fija, reinversión y taller
              </span>
            </div>

            <div className="bg-[#FFFFFF] p-4 rounded-2xl border border-[#EAE3DA] shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#70443D] block">
                20% Utilidad Victoria
              </span>
              <span className="font-serif text-2xl font-bold text-[#70443D] block mt-1">
                {fmt(globalKpis.totalVictoriaProfit)}
              </span>
              <span className="text-[10px] text-[#8C767E]">
                50% de la bolsa de socias (independiente de asistencia)
              </span>
            </div>

            <div className="bg-[#FFFFFF] p-4 rounded-2xl border border-[#F5C2CD] shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#E84E6D] block">
                20% Utilidad Scarlette
              </span>
              <span className="font-serif text-2xl font-bold text-[#E84E6D] block mt-1">
                {fmt(globalKpis.totalScarletteProfit)}
              </span>
              <span className="text-[10px] text-[#8C767E]">
                50% de la bolsa de socias (independiente de asistencia)
              </span>
            </div>
          </div>

          {/* Filtro por mes para Utilidades */}
          <div className="bg-[#FFFFFF] p-3.5 rounded-2xl border border-[#EAE3DA] shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center space-x-2 text-xs text-[#8C767E]">
              <Calendar className="w-3.5 h-3.5 text-[#9C665C]" />
              <span className="font-bold text-[#4E3841]">Periodo:</span>
              <select
                value={selectedMonth}
                onChange={e => setSelectedMonth(e.target.value)}
                className="px-3 py-1.5 text-xs bg-[#FCFAF7] border border-[#EAE3DA] rounded-xl text-[#4E3841] focus:outline-none focus:ring-1 focus:ring-[#9C665C] cursor-pointer"
              >
                <option value="ALL">📅 Todos los Meses</option>
                {availableMonths.map(m => (
                  <option key={m} value={m}>{formatMonthName(m)}</option>
                ))}
              </select>
            </div>
            <p className="text-[11px] text-[#8C767E]">
              Las utilidades se calculan sobre la <strong>Ganancia Neta</strong> (ya descontados turnos, carro, papelería, staff e insumos).
            </p>
          </div>

          {/* Tabla de Desglose de Utilidades por Evento */}
          <div className="bg-[#FFFFFF] rounded-3xl border border-[#EAE3DA] shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#FCFAF7] border-b border-[#EAE3DA] text-[10px] font-bold uppercase tracking-wider text-[#8C767E]">
                    <th className="py-3 px-4">Fecha & Evento</th>
                    <th className="py-3 px-3 text-right">Ingreso</th>
                    <th className="py-3 px-3 text-right">Gastos & Op.</th>
                    <th className="py-3 px-3 text-right text-[#C83460]">Ganancia Neta</th>
                    <th className="py-3 px-3 text-right text-[#9C665C]">60% VLB</th>
                    <th className="py-3 px-3 text-right text-[#70443D]">20% Victoria</th>
                    <th className="py-3 px-3 text-right text-[#E84E6D]">20% Scarlette</th>
                    <th className="py-3 px-3 text-center">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F7F3EE]">
                  {settlementsWithCalc.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-[#8C767E]">
                        No hay eventos en este periodo.
                      </td>
                    </tr>
                  ) : (
                    settlementsWithCalc.map(({ item, calc }) => (
                      <tr key={item.id} className="hover:bg-[#FCFAF7] transition">
                        <td className="py-3 px-4">
                          <div className="font-serif font-bold text-sm text-[#4E3841]">{item.event_name}</div>
                          <div className="text-[11px] text-[#8C767E]">
                            {item.event_date}{item.venue ? ` · ${item.venue}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-[#4E3841]">{fmt(calc.totalRevenue)}</td>
                        <td className="py-3 px-3 text-right font-mono text-[#8C767E]">{fmt(calc.totalExpenses)}</td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-[#C83460]">{fmt(calc.netProfit)}</td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-[#9C665C]">{fmt(calc.companyFundAmount)}</td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-[#70443D]">{fmt(calc.victoriaProfitShare)}</td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-[#E84E6D]">{fmt(calc.scarletteProfitShare)}</td>
                        <td className="py-3 px-3 text-center">
                          <button
                            onClick={() => setDetailModalSettlement(item)}
                            className="p-1.5 rounded-lg bg-[#FAF6F2] hover:bg-[#F6ECE8] text-[#9C665C] transition cursor-pointer"
                            title="Ver desglose completo del evento"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {settlementsWithCalc.length > 0 && (
                  <tfoot>
                    <tr className="bg-[#FAF6F2] border-t-2 border-[#EAE3DA] font-bold">
                      <td className="py-3.5 px-4 font-serif text-sm text-[#4E3841]">Total del Periodo</td>
                      <td className="py-3.5 px-3 text-right font-mono text-[#4E3841]">{fmt(globalKpis.totalRevenue)}</td>
                      <td className="py-3.5 px-3 text-right font-mono text-[#8C767E]">{fmt(globalKpis.totalExpenses)}</td>
                      <td className="py-3.5 px-3 text-right font-mono text-[#C83460]">{fmt(globalKpis.totalNetProfit)}</td>
                      <td className="py-3.5 px-3 text-right font-mono text-[#9C665C]">{fmt(globalKpis.totalCompanyFund)}</td>
                      <td className="py-3.5 px-3 text-right font-mono text-[#70443D]">{fmt(globalKpis.totalVictoriaProfit)}</td>
                      <td className="py-3.5 px-3 text-right font-mono text-[#E84E6D]">{fmt(globalKpis.totalScarletteProfit)}</td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* MODAL 1: DESGLOSE DETALLADO DE LIQUIDACIÓN POR EVENTO */}
      {/* ---------------------------------------------------- */}
      {detailModalSettlement && (() => {
        const item = detailModalSettlement;
        const calc = calculateEventSettlement(item, settings);

        return (
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setDetailModalSettlement(null);
              }
            }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          >
            <div className="bg-[#FFFFFF] w-full max-w-2xl rounded-3xl border border-[#EAE3DA] shadow-2xl p-6 sm:p-8 space-y-6 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-[#F7F3EE]">
                <div className="space-y-0.5">
                  <div className="flex items-center space-x-2">
                    <span className="text-[10px] font-bold text-[#70443D] bg-[#FAF6F2] px-2.5 py-0.5 rounded-full border border-[#EAE3DA] uppercase">
                      Desglose de Liquidación
                    </span>
                    <span className="text-xs text-[#8C767E] font-mono">
                      {item.event_date}
                    </span>
                  </div>
                  <h3 className="font-serif text-xl font-bold text-[#4E3841]">
                    {item.event_name}
                  </h3>
                  {item.venue && <p className="text-xs text-[#8C767E]">Sede: {item.venue}</p>}
                </div>
                <button
                  onClick={() => setDetailModalSettlement(null)}
                  className="p-2 rounded-xl text-[#8C767E] hover:text-[#4E3841] hover:bg-[#FAF6F2] transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* BLOQUE 1: INGRESOS & GASTOS */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-[#FCFAF7] p-3.5 rounded-2xl border border-[#EAE3DA]">
                  <span className="text-[10px] font-bold uppercase text-[#8C767E] block">Ingreso Total</span>
                  <span className="text-lg font-bold font-serif text-[#4E3841] block mt-0.5">
                    {fmt(calc.totalRevenue)}
                  </span>
                  <span className="text-[10px] text-[#8C767E]">
                    Servicio {fmt(item.service_amount)}
                    {item.freight_charged > 0 ? ` + Flt ${fmt(item.freight_charged)}` : ''}
                  </span>
                </div>

                <div className="bg-[#FCFAF7] p-3.5 rounded-2xl border border-[#EAE3DA]">
                  <span className="text-[10px] font-bold uppercase text-[#8C767E] block">Total Gastos Operativos</span>
                  <span className="text-lg font-bold font-serif text-[#70443D] block mt-0.5">
                    -{fmt(calc.totalExpenses)}
                  </span>
                  <span className="text-[10px] text-[#8C767E]">Insumos + Fletes + Staff</span>
                </div>

                <div className="bg-[#FAF6F2] p-3.5 rounded-2xl border border-[#EAE3DA]">
                  <span className="text-[10px] font-bold uppercase text-[#70443D] block">Ganancia Neta Real</span>
                  <span className="text-lg font-bold font-serif text-[#70443D] block mt-0.5">
                    {fmt(calc.netProfit)}
                  </span>
                  <span className="text-[10px] text-[#8C767E]">100% base de reparto</span>
                </div>
              </div>

              {/* BLOQUE 2: REPARTO DE LA GANANCIA NETA */}
              <div className="p-4 bg-[#FAF6F2] rounded-2xl border border-[#EAE3DA] space-y-3">
                <span className="text-xs font-bold text-[#70443D] uppercase tracking-wider block">
                  1. Regla de Reparto de Utilidad
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="bg-white p-3 rounded-xl border border-[#EAE3DA]">
                    <div className="flex justify-between items-center font-bold text-[#9C665C]">
                      <span>Fondo Empresa VLB ({settings.company_fund_pct}%):</span>
                      <span>{fmt(calc.companyFundAmount)}</span>
                    </div>
                    <p className="text-[11px] text-[#8C767E] mt-1">
                      Destinado a gastos fijos, reinversión, mobiliario y mantenimiento del taller.
                    </p>
                  </div>

                  <div className="bg-white p-3 rounded-xl border border-[#EAE3DA]">
                    <div className="flex justify-between items-center font-bold text-[#4E3841]">
                      <span>Bolsa Utilidad Socias ({settings.partners_profit_pct}%):</span>
                      <span>{fmt(calc.partnersProfitPool)}</span>
                    </div>
                    <p className="text-[11px] text-[#8C767E] mt-1">
                      Se divide en partes iguales: 50% Scarlette ({fmt(calc.scarletteProfitShare)}) y 50% Victoria ({fmt(calc.victoriaProfitShare)}).
                    </p>
                  </div>
                </div>
              </div>

              {/* BLOQUE 3: RECIBO DETALLADO POR BENEFICIARIO */}
              <div className="space-y-3">
                <span className="text-xs font-bold text-[#4E3841] uppercase tracking-wider block">
                  2. Liquidación Final a Pagar por Persona
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Scarlette */}
                  <div className="p-4 rounded-2xl bg-[#FCFAF7] border-2 border-[#EAE3DA] space-y-2 text-xs">
                    <div className="flex items-center justify-between pb-1.5 border-b border-[#EAE3DA]">
                      <span className="font-bold text-sm text-[#70443D]">Scarlette Olivo</span>
                      <button
                        type="button"
                        onClick={() => handleTogglePayout(item.id, 'scarlette')}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition flex items-center space-x-1 cursor-pointer ${
                          item.paid_scarlette
                            ? 'bg-[#E8F8EE] text-[#1EBE5D] border border-[#BCE8CB]'
                            : 'bg-[#FAF6F2] text-[#70443D] border border-[#EAE3DA] hover:bg-[#F3ECE4]'
                        }`}
                        title="Clic para cambiar estado de pago"
                      >
                        {item.paid_scarlette ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                        <span>{item.paid_scarlette ? '✅ Pagado' : '⏳ Por Pagar'}</span>
                      </button>
                    </div>
                    <div className="space-y-1 text-[#8C767E]">
                      <div className="flex justify-between">
                        <span>• Turno Staff ({item.staff_scarlette ? 'Asistió' : 'No asistió'}):</span>
                        <span className="font-semibold text-[#4E3841]">{fmt(calc.scarletteShiftPayout)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>• Flete / Carro ({
                          item.car_provider === 'SCARLETTE' 
                            ? 'Llevó carro (tarifa completa)' 
                            : item.car_provider === 'AMBAS_COMPLETO'
                            ? 'Ambas (tarifa completa c/u)'
                            : item.car_provider === 'AMBAS_DIVIDIDO'
                            ? 'Ambas (flete 50/50)'
                            : 'No'
                        }):</span>
                        <span className="font-semibold text-[#4E3841]">
                          {fmt(calc.scarletteFreightPayout)}
                        </span>
                      </div>
                      {calc.stationeryAmount > 0 && (
                        <div className="flex justify-between">
                          <span>• Elaboración Papelería ({item.stationery_provider === 'SCARLETTE' ? 'Elaboró 100%' : item.stationery_provider === 'AMBAS' ? 'Ambas (50%)' : 'No'}):</span>
                          <span className="font-semibold text-[#4E3841]">
                            {fmt(calc.scarletteStationeryPayout)}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between text-[#70443D]">
                        <span>• Reparto Utilidad (20% neto):</span>
                        <span className="font-bold">{fmt(calc.scarletteProfitShare)}</span>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-[#EAE3DA] flex justify-between items-center text-sm font-bold text-[#70443D]">
                      <span>TOTAL A PAGAR:</span>
                      <span className="text-base font-serif">{fmt(calc.scarletteTotalPayout)}</span>
                    </div>
                  </div>

                  {/* Victoria */}
                  <div className="p-4 rounded-2xl bg-[#FCFAF7] border-2 border-[#EAE3DA] space-y-2 text-xs">
                    <div className="flex items-center justify-between pb-1.5 border-b border-[#EAE3DA]">
                      <span className="font-bold text-sm text-[#70443D]">Victoria</span>
                      <button
                        type="button"
                        onClick={() => handleTogglePayout(item.id, 'victoria')}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition flex items-center space-x-1 cursor-pointer ${
                          item.paid_victoria
                            ? 'bg-[#E8F8EE] text-[#1EBE5D] border border-[#BCE8CB]'
                            : 'bg-[#FAF6F2] text-[#70443D] border border-[#EAE3DA] hover:bg-[#F3ECE4]'
                        }`}
                        title="Clic para cambiar estado de pago"
                      >
                        {item.paid_victoria ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                        <span>{item.paid_victoria ? '✅ Pagado' : '⏳ Por Pagar'}</span>
                      </button>
                    </div>
                    <div className="space-y-1 text-[#8C767E]">
                      <div className="flex justify-between">
                        <span>• Turno Staff ({item.staff_victoria ? 'Asistió' : 'No asistió'}):</span>
                        <span className="font-semibold text-[#4E3841]">{fmt(calc.victoriaShiftPayout)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>• Flete / Carro ({
                          item.car_provider === 'VICTORIA' 
                            ? 'Llevó carro (tarifa completa)' 
                            : item.car_provider === 'AMBAS_COMPLETO'
                            ? 'Ambas (tarifa completa c/u)'
                            : item.car_provider === 'AMBAS_DIVIDIDO'
                            ? 'Ambas (flete 50/50)'
                            : 'No'
                        }):</span>
                        <span className="font-semibold text-[#4E3841]">
                          {fmt(calc.victoriaFreightPayout)}
                        </span>
                      </div>
                      {calc.stationeryAmount > 0 && (
                        <div className="flex justify-between">
                          <span>• Elaboración Papelería ({item.stationery_provider === 'VICTORIA' ? 'Elaboró 100%' : item.stationery_provider === 'AMBAS' ? 'Ambas (50%)' : 'No'}):</span>
                          <span className="font-semibold text-[#4E3841]">
                            {fmt(calc.victoriaStationeryPayout)}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between text-[#70443D]">
                        <span>• Reparto Utilidad (20% neto):</span>
                        <span className="font-bold">{fmt(calc.victoriaProfitShare)}</span>
                      </div>
                      <div className="text-[10px] text-[#70443D]/70 italic pt-0.5">
                        * Corresponde a su 50% de la bolsa de utilidades (aplica asista o no al evento).
                      </div>
                    </div>
                    <div className="pt-2 border-t border-[#EAE3DA] flex justify-between items-center text-sm font-bold text-[#70443D]">
                      <span>TOTAL A PAGAR:</span>
                      <span className="text-base font-serif">{fmt(calc.victoriaTotalPayout)}</span>
                    </div>
                  </div>
                </div>

                {/* Staff Externo & Fondo Empresa */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-[#FCFAF7] rounded-xl border border-[#EAE3DA] flex justify-between items-center">
                    <div>
                      <div className="font-bold text-[#4E3841]">Staff Externo ({calc.externalStaffCount} turnos):</div>
                      <div className="text-[11px] text-[#8C767E]">${settings.staff_rate} MXN c/u</div>
                      {item.external_staff_names && (
                        <div className="text-[11px] text-[#70443D] font-medium mt-1">
                          👤 Personal: <strong>{item.external_staff_names}</strong>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center space-x-2">
                      <div className="font-bold font-serif text-sm text-[#4E3841]">
                        {fmt(calc.externalStaffPayout)}
                      </div>
                      {calc.externalStaffPayout > 0 && (
                        <button
                          type="button"
                          onClick={() => handleTogglePayout(item.id, 'external')}
                          className={`px-2 py-0.5 rounded-full text-[9px] font-bold transition flex items-center space-x-1 cursor-pointer ${
                            item.paid_external
                              ? 'bg-[#E8F8EE] text-[#1EBE5D] border border-[#BCE8CB]'
                              : 'bg-gray-100 text-gray-700 border border-gray-200 hover:bg-gray-200'
                          }`}
                          title="Clic para cambiar estado de pago"
                        >
                          {item.paid_external ? <CheckCircle2 className="w-2.5 h-2.5" /> : <Clock className="w-2.5 h-2.5" />}
                          <span>{item.paid_external ? 'Pagado' : 'Por Pagar'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-3 bg-[#FAF6F2] rounded-xl border border-[#EAE3DA] flex justify-between items-center">
                    <div>
                      <div className="font-bold text-[#9C665C]">Fondo Empresa VLB:</div>
                      <div className="text-[11px] text-[#8C767E]">{settings.company_fund_pct}% Ganancia Neta</div>
                    </div>
                    <div className="font-bold font-serif text-sm text-[#9C665C]">
                      {fmt(calc.companyFundAmount)}
                    </div>
                  </div>
                </div>

                {/* DESGLOSE DETALLADO DE INSUMOS DE BARRA SI EXISTE */}
                {item.supplies_breakdown_json && (() => {
                  try {
                    const items = JSON.parse(item.supplies_breakdown_json);
                    if (Array.isArray(items) && items.length > 0) {
                      return (
                        <div className="p-4 bg-[#FCFAF7] rounded-2xl border border-[#EAE3DA] space-y-2 text-xs">
                          <span className="text-[11px] font-bold text-[#70443D] uppercase tracking-wider block">
                            📋 Desglose de Insumos y Gastos de Barra & Stands
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                            {items.map((it: any, idx: number) => (
                              <div key={idx} className="flex justify-between items-center bg-white px-3 py-2 rounded-xl border border-[#EAE3DA]">
                                <span className="font-medium text-[#4E3841]">{it.name}</span>
                                <span className="font-mono font-bold text-[#70443D]">{fmt(it.amount)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    }
                  } catch {}
                  return null;
                })()}

                {/* NOTAS Y OBSERVACIONES DEL EVENTO */}
                {item.notes && (
                  <div className="p-4 bg-[#FFFBF7] rounded-2xl border border-[#F3E5D8] text-xs space-y-1">
                    <span className="font-bold text-[#70443D] flex items-center space-x-1.5">
                      <span>📝</span>
                      <span>Notas y Observaciones:</span>
                    </span>
                    <p className="text-[#4E3841] whitespace-pre-wrap leading-relaxed">{item.notes}</p>
                  </div>
                )}
              </div>

              {/* FOOTER MODAL */}
              <div className="pt-3 border-t border-[#F7F3EE] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => copyWhatsAppSummary(item, calc)}
                  className="px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#20BA5A] text-white text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer shadow-xs"
                >
                  {copiedBreakdownId === item.id ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedBreakdownId === item.id ? '¡Copiado al Portapapeles!' : 'Copiar Resumen para WhatsApp'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDetailModalSettlement(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-[#8C767E] hover:text-[#4E3841] cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ---------------------------------------------------- */}
      {/* MODAL 2: FORMULARIO DE EVENTO (NUEVO / EDITAR) */}
      {/* ---------------------------------------------------- */}
      {(isNewEventModal || editModalSettlement) && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsNewEventModal(false);
              setEditModalSettlement(null);
            }
          }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div className="bg-[#FFFFFF] w-full max-w-xl rounded-3xl border border-[#EAE3DA] shadow-2xl p-6 sm:p-8 space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#F7F3EE]">
              <div>
                <span className="text-[10px] font-bold text-[#E84E6D] uppercase tracking-wider">
                  {isNewEventModal ? 'Registro Nuevo' : 'Edición Operativa'}
                </span>
                <h3 className="font-serif text-xl font-bold text-[#4E3841]">
                  {isNewEventModal ? 'Registrar Evento para Liquidación' : 'Editar Datos del Evento'}
                </h3>
              </div>
              <button
                onClick={() => {
                  setIsNewEventModal(false);
                  setEditModalSettlement(null);
                }}
                className="p-2 rounded-xl text-[#8C767E] hover:text-[#4E3841] hover:bg-[#FAF6F2] transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEvent} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {isNewEventModal && availableWeddings.length > 0 && (
                  <div className="sm:col-span-2 p-3 bg-[#FCFAF7] rounded-2xl border border-[#EAE3DA] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#70443D] text-[11px] flex items-center space-x-1.5">
                        <span>💍</span>
                        <span>¿Es una boda registrada en el sistema de Lazo?</span>
                      </span>
                      <span className="text-[10px] text-[#8C767E]">Autocompletar</span>
                    </div>
                    <select
                      onChange={(e) => {
                        const wedId = e.target.value;
                        if (!wedId) return;
                        const w = availableWeddings.find(x => x.id === wedId);
                        if (w) {
                          const couple = w.couple_name || (w.bride_name && w.groom_name ? `${w.bride_name} & ${w.groom_name}` : w.bride_name || 'Boda');
                          setEventForm(prev => ({
                            ...prev,
                            event_name: couple,
                            event_date: w.wedding_date || prev.event_date,
                            venue: w.venue || prev.venue || ''
                          }));
                        }
                      }}
                      className="w-full px-3 py-2 bg-white border border-[#EAE3DA] rounded-xl text-xs text-[#4E3841] cursor-pointer"
                    >
                      <option value="">Selecciona una boda para autocompletar nombre, fecha y sede...</option>
                      {availableWeddings.map(w => {
                        const name = w.couple_name || (w.bride_name && w.groom_name ? `${w.bride_name} & ${w.groom_name}` : w.bride_name || 'Boda');
                        return (
                          <option key={w.id} value={w.id}>
                            {name} ({w.wedding_date || 'Sin fecha'}) {w.venue ? `· ${w.venue}` : ''}
                          </option>
                        );
                      })}
                    </select>
                    <p className="text-[10px] text-[#8C767E]">
                      * O escribe directamente abajo los datos de cualquier evento o contrato previo.
                    </p>
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#8C767E] mb-1">
                    Nombre del Evento / Clienta *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Boda Mariana & Carlos"
                    value={eventForm.event_name || ''}
                    onChange={e => setEventForm({ ...eventForm, event_name: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-[#FCFAF7] border border-[#EAE3DA] rounded-xl text-[#4E3841] focus:outline-none focus:border-[#9C665C]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#8C767E] mb-1">
                    Fecha del Evento *
                  </label>
                  <input
                    type="date"
                    required
                    value={eventForm.event_date || ''}
                    onChange={e => setEventForm({ ...eventForm, event_date: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-[#FCFAF7] border border-[#EAE3DA] rounded-xl text-[#4E3841] focus:outline-none focus:border-[#9C665C]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#8C767E] mb-1">
                    Sede / Venue
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Parque Fundidora"
                    value={eventForm.venue || ''}
                    onChange={e => setEventForm({ ...eventForm, venue: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-[#FCFAF7] border border-[#EAE3DA] rounded-xl text-[#4E3841] focus:outline-none focus:border-[#9C665C]"
                  />
                </div>
              </div>

              {/* SELECTOR DE TIPO DE PEDIDO / SERVICIO */}
              <div className="p-3 bg-gradient-to-r from-[#FAF6F2] to-[#F7EFE9] rounded-2xl border border-[#EAE3DA] space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8C767E]">
                    ¿Qué tipo de pedido o servicio es?
                  </label>
                  <span className="text-[10px] text-[#A69995]">
                    {modalServiceMode === 'PAPELERIA' ? '💌 Solo taller: sin flete ni staff presencial' : modalServiceMode === 'STANDS' ? '🍸 Solo evento: con flete y staff presencial' : '✨ Mixto: evento y papelería social'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setModalServiceMode('PAPELERIA');
                      setEventForm(prev => ({
                        ...prev,
                        stands_amount: 0,
                        freight_charged: 0,
                        supplies_services_expense: 0,
                        car_provider: 'NINGUNA_EXTERNO',
                        staff_scarlette: false,
                        staff_victoria: false,
                        external_staff_count: 0
                      }));
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer ${
                      modalServiceMode === 'PAPELERIA'
                        ? 'bg-[#E84E6D] text-white shadow-xs'
                        : 'bg-white text-[#8C767E] hover:text-[#4E3841] border border-[#EAE3DA]'
                    }`}
                  >
                    <span>💌</span>
                    <span>Solo Papelería Social</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setModalServiceMode('STANDS');
                      setEventForm(prev => ({
                        ...prev,
                        stationery_amount: 0,
                        supplies_stationery_expense: 0,
                        stationery_provider: 'NINGUNA',
                        stationery_labor_payout: 0
                      }));
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer ${
                      modalServiceMode === 'STANDS'
                        ? 'bg-[#70443D] text-white shadow-xs'
                        : 'bg-white text-[#8C767E] hover:text-[#4E3841] border border-[#EAE3DA]'
                    }`}
                  >
                    <span>🍸</span>
                    <span>Solo Stands & Barras</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setModalServiceMode('MIXTO')}
                    className={`px-3 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer ${
                      modalServiceMode === 'MIXTO'
                        ? 'bg-[#9C665C] text-white shadow-xs'
                        : 'bg-white text-[#8C767E] hover:text-[#4E3841] border border-[#EAE3DA]'
                    }`}
                  >
                    <span>✨</span>
                    <span>Mixto (Stands + Papelería)</span>
                  </button>
                </div>
              </div>

              {/* 1. INGRESOS DEL PEDIDO */}
              <div className="p-3.5 bg-[#FAF6F2] rounded-2xl border border-[#EAE3DA] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#70443D] uppercase tracking-wider block">
                    1. Ingresos del Pedido
                  </span>
                  <span className="text-[11px] font-bold text-[#4E3841] bg-white px-2 py-0.5 rounded-lg border border-[#EAE3DA]">
                    Total Ingresos: {fmt((Number(eventForm.stands_amount) || 0) + (Number(eventForm.stationery_amount) || 0) + (Number(eventForm.freight_charged) || 0) + (Number(eventForm.extra_services) || 0))}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {modalServiceMode !== 'PAPELERIA' && (
                    <div>
                      <label className="block font-semibold text-[#8C767E] mb-1">
                        Venta Stands & Experiencias ($)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        placeholder="0.00"
                        value={eventForm.stands_amount ?? ''}
                        onChange={e => {
                          const val = parseFloat(e.target.value) || 0;
                          setEventForm({
                            ...eventForm,
                            stands_amount: val,
                            service_amount: val + (Number(eventForm.stationery_amount) || 0)
                          });
                        }}
                        className="w-full px-3 py-2 bg-white border border-[#EAE3DA] rounded-xl text-[#4E3841] font-mono font-semibold"
                      />
                      <span className="text-[10px] text-[#8C767E]">Shot bar, stands, audio, experiencias</span>
                    </div>
                  )}

                  {modalServiceMode !== 'STANDS' && (
                    <div className={modalServiceMode === 'PAPELERIA' ? 'sm:col-span-2' : ''}>
                      <label className="block font-semibold text-[#8C767E] mb-1">
                        Venta Papelería Social ($)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        placeholder="0.00"
                        value={eventForm.stationery_amount ?? ''}
                        onChange={e => {
                          const val = parseFloat(e.target.value) || 0;
                          setEventForm({
                            ...eventForm,
                            stationery_amount: val,
                            service_amount: (Number(eventForm.stands_amount) || 0) + val
                          });
                        }}
                        className="w-full px-3 py-2 bg-white border border-[#EAE3DA] rounded-xl text-[#4E3841] font-mono font-semibold"
                      />
                      <span className="text-[10px] text-[#8C767E]">Invitaciones, menús, capitanes, fotos, cajitas snacks, misales</span>
                    </div>
                  )}

                  {modalServiceMode !== 'PAPELERIA' && (
                    <div>
                      <label className="block font-semibold text-[#8C767E] mb-1">
                        Flete Cobrado al Cliente ($)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        placeholder="0.00"
                        value={eventForm.freight_charged || ''}
                        onChange={e => setEventForm({ ...eventForm, freight_charged: parseFloat(e.target.value) || 0 })}
                        className="w-full px-3 py-2 bg-white border border-[#EAE3DA] rounded-xl text-[#4E3841] font-mono"
                      />
                      <span className="text-[10px] text-[#8C767E]">Traslado y montaje de mobiliario pesado</span>
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold text-[#8C767E] mb-1">
                      Servicios Extra ($)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      placeholder="0.00"
                      value={eventForm.extra_services || ''}
                      onChange={e => setEventForm({ ...eventForm, extra_services: parseFloat(e.target.value) || 0 })}
                      className="w-full px-3 py-2 bg-white border border-[#EAE3DA] rounded-xl text-[#4E3841] font-mono"
                    />
                    <span className="text-[10px] text-[#8C767E]">Horas extras, paquetería especial o adicionales</span>
                  </div>
                </div>
              </div>

              {/* 2. INSUMOS DIRECTOS */}
              <div className="p-3.5 bg-[#FCFAF7] rounded-2xl border border-[#EAE3DA] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#70443D] uppercase tracking-wider block">
                    2. Insumos Directos de Producción
                  </span>
                  <span className="text-[11px] font-bold text-[#8C767E]">
                    Total Insumos: {fmt((Number(eventForm.supplies_services_expense) || 0) + (Number(eventForm.supplies_stationery_expense) || 0))}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {modalServiceMode !== 'PAPELERIA' && (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block font-semibold text-[#8C767E]">
                          Insumos Stands & Evento ($)
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            if (eventForm.supplies_breakdown_json) {
                              try {
                                const parsed = JSON.parse(eventForm.supplies_breakdown_json);
                                if (Array.isArray(parsed) && parsed.length > 0) {
                                  setStandsExpenseItems(parsed);
                                }
                              } catch {}
                            }
                            setShowStandsExpenseCalc(true);
                          }}
                          className="inline-flex items-center space-x-1.5 text-[11px] font-bold text-[#70443D] hover:text-[#58352F] bg-[#FAF6F2] hover:bg-[#F4ECE4] px-2.5 py-1 rounded-lg border border-[#EAE3DA] transition cursor-pointer"
                        >
                          <span>🧮</span>
                          <span>Desglose de Gastos Barra</span>
                          {standsExpenseItems.length > 0 && (
                            <span className="ml-1 px-1.5 py-0.2 bg-[#70443D] text-white text-[9px] rounded-full">
                              {standsExpenseItems.length}
                            </span>
                          )}
                        </button>
                      </div>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        placeholder="Hielo, vasos, cerveza, desechables..."
                        value={eventForm.supplies_services_expense || ''}
                        onChange={e => {
                          const val = parseFloat(e.target.value) || 0;
                          setEventForm({
                            ...eventForm,
                            supplies_services_expense: val,
                            supplies_expense: val + (Number(eventForm.supplies_stationery_expense) || 0)
                          });
                        }}
                        className="w-full px-3 py-2 bg-white border border-[#EAE3DA] rounded-xl text-[#4E3841] font-mono"
                      />
                      <span className="text-[10px] text-[#8C767E]">
                        Consumibles del bar y stands {standsExpenseItems.length > 0 ? `(${standsExpenseItems.length} conceptos guardados)` : ''}
                      </span>
                    </div>
                  )}

                  {modalServiceMode !== 'STANDS' && (
                    <div className={modalServiceMode === 'PAPELERIA' ? 'sm:col-span-2' : ''}>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block font-semibold text-[#8C767E]">
                          Insumos Papelería Social ($)
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowWorkshopCostCalc(true)}
                          className="inline-flex items-center space-x-1.5 text-[11px] font-bold text-[#E84E6D] hover:text-[#D43B5C] bg-[#FFF2F5] hover:bg-[#FFE5EC] px-2.5 py-1 rounded-lg border border-[#F5C2CD] transition cursor-pointer"
                        >
                          <span>🧮</span>
                          <span>Calculadora de Insumos (Menús, Capitanes, Fotos...)</span>
                        </button>
                      </div>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        placeholder="Papel fino, tinta, fotos, listones..."
                        value={eventForm.supplies_stationery_expense || ''}
                        onChange={e => {
                          const val = parseFloat(e.target.value) || 0;
                          setEventForm({
                            ...eventForm,
                            supplies_stationery_expense: val,
                            supplies_expense: (Number(eventForm.supplies_services_expense) || 0) + val
                          });
                        }}
                        className="w-full px-3 py-2 bg-white border border-[#EAE3DA] rounded-xl text-[#4E3841] font-mono"
                      />
                      <span className="text-[10px] text-[#8C767E]">Costo total de materiales (hojas, cartulinas, tinta, revelado, listón)</span>
                    </div>
                  )}
                </div>

                {/* Margen Operativo de Papelería */}
                {modalServiceMode !== 'STANDS' && Number(eventForm.stationery_amount) > 0 && (
                  <div className="p-2.5 rounded-xl bg-[#FFF6F8] border border-[#F5C2CD] flex items-center justify-between text-xs">
                    <span className="text-[#E84E6D] font-bold">
                      Margen Operativo de Papelería (Neto Taller):
                    </span>
                    <span className="font-mono font-bold text-[#E84E6D]">
                      {fmt(Math.max(0, (Number(eventForm.stationery_amount) || 0) - (Number(eventForm.supplies_stationery_expense) || 0)))}
                    </span>
                  </div>
                )}
              </div>

              {/* 3. OPERACIÓN, FLETES & MANO DE OBRA */}
              <div className="p-3.5 bg-[#FAF6F2] rounded-2xl border border-[#EAE3DA] space-y-3">
                <span className="font-bold text-[#70443D] uppercase tracking-wider block">
                  3. Operación, Fletes & Mano de Obra
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {modalServiceMode !== 'PAPELERIA' && (
                    <div>
                      <label className="block font-semibold text-[#8C767E] mb-1">
                        ¿Quién llevó carro?
                      </label>
                      <select
                        value={eventForm.car_provider || 'NINGUNA_EXTERNO'}
                        onChange={e => setEventForm({ ...eventForm, car_provider: e.target.value as VlbCarProvider })}
                        className="w-full px-3 py-2 bg-white border border-[#EAE3DA] rounded-xl text-[#4E3841] cursor-pointer"
                      >
                        <option value="NINGUNA_EXTERNO">Ninguna / Flete Externo ($0)</option>
                        <option value="SCARLETTE">🚗 Solo Scarlette ({fmt(eventForm.freight_charged && eventForm.freight_charged > 0 ? eventForm.freight_charged : settings.freight_rate)})</option>
                        <option value="VICTORIA">🚗 Solo Victoria ({fmt(eventForm.freight_charged && eventForm.freight_charged > 0 ? eventForm.freight_charged : settings.freight_rate)})</option>
                        <option value="AMBAS_COMPLETO">🚗🚗 Ambas llevaron carro (Cada una cobra flete completo: {fmt(settings.freight_rate)} c/u = {fmt(settings.freight_rate * 2)} total)</option>
                        <option value="AMBAS_DIVIDIDO">🚗🚗 Ambas llevaron carro (Dividir flete 50/50: {fmt((eventForm.freight_charged && eventForm.freight_charged > 0 ? eventForm.freight_charged : settings.freight_rate) / 2)} c/u)</option>
                      </select>
                    </div>
                  )}

                  {modalServiceMode !== 'STANDS' && Number(eventForm.stationery_amount || 0) > 0 && (
                    <div className={modalServiceMode === 'PAPELERIA' ? 'sm:col-span-2' : ''}>
                      <label className="block font-semibold text-[#8C767E] mb-1">
                        ¿Quién preparó / cortó la papelería?
                      </label>
                      <select
                        value={eventForm.stationery_provider || 'NINGUNA'}
                        onChange={e => {
                          const prov = e.target.value as VlbStationeryProvider;
                          const statMargin = Math.max(0, (Number(eventForm.stationery_amount) || 0) - (Number(eventForm.supplies_stationery_expense) || 0));
                          const suggested = Math.round(statMargin * ((settings.stationery_labor_pct || 25) / 100));
                          setEventForm({
                            ...eventForm,
                            stationery_provider: prov,
                            stationery_labor_payout: prov === 'NINGUNA' ? 0 : (eventForm.stationery_labor_payout || suggested || settings.stationery_rate)
                          });
                        }}
                        className="w-full px-3 py-2 bg-white border border-[#EAE3DA] rounded-xl text-[#4E3841] cursor-pointer"
                      >
                        <option value="NINGUNA">Ninguna ($0)</option>
                        <option value="SCARLETTE">💌 Scarlette</option>
                        <option value="VICTORIA">💌 Victoria</option>
                        <option value="AMBAS">💌 Ambas (50% y 50%)</option>
                        <option value="EXTERNO">👥 Taller / Maquila Externa</option>
                      </select>
                    </div>
                  )}

                  {/* Campo de Pago Mano de Obra Papelería si alguien la elaboró */}
                  {modalServiceMode !== 'STANDS' && Number(eventForm.stationery_amount || 0) > 0 && eventForm.stationery_provider && eventForm.stationery_provider !== 'NINGUNA' && (() => {
                    const statMargin = Math.max(0, (Number(eventForm.stationery_amount) || 0) - (Number(eventForm.supplies_stationery_expense) || 0));
                    const suggested = Math.round(statMargin * ((settings.stationery_labor_pct || 25) / 100));
                    return (
                      <div className="sm:col-span-2 p-3 bg-white rounded-xl border border-[#EAE3DA] space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                          <label className="block font-semibold text-[#4E3841]">
                            Pago Mano de Obra Papelería (Corte, armado, acabados):
                          </label>
                          <div className="flex items-center space-x-2">
                            <span className="text-[11px] text-[#8C767E]">
                              Sugerido s/ Margen de Taller: <strong>{fmt(suggested)}</strong> ({settings.stationery_labor_pct}%)
                            </span>
                            <button
                              type="button"
                              onClick={() => setEventForm({ ...eventForm, stationery_labor_payout: suggested })}
                              className="px-2 py-0.5 bg-[#FAF6F2] hover:bg-[#F4ECE4] text-[#9C665C] border border-[#EAE3DA] rounded-lg text-[10px] font-bold cursor-pointer transition"
                            >
                              Aplicar Sugerido
                            </button>
                          </div>
                        </div>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={eventForm.stationery_labor_payout ?? ''}
                          onChange={e => setEventForm({ ...eventForm, stationery_labor_payout: parseFloat(e.target.value) || 0 })}
                          className="w-full px-3 py-2 bg-[#FCFAF7] border border-[#EAE3DA] rounded-xl text-[#4E3841] font-mono text-sm font-bold"
                          placeholder="Monto a pagar por mano de obra"
                        />
                        <span className="text-[10px] text-[#8C767E] block">
                          * Asignado a: {
                            eventForm.stationery_provider === 'SCARLETTE'
                              ? 'Scarlette (100%)'
                              : eventForm.stationery_provider === 'VICTORIA'
                              ? 'Victoria (100%)'
                              : eventForm.stationery_provider === 'AMBAS'
                              ? 'Ambas en partes iguales (50% Scarlette / 50% Victoria)'
                              : 'Proveedor Externo'
                          }
                        </span>
                      </div>
                    );
                  })()}

                  {modalServiceMode !== 'PAPELERIA' && (
                    <div className="sm:col-span-2 space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-semibold text-[#8C767E] mb-1">
                            Cantidad de Staff Externo
                          </label>
                          <input
                            type="number"
                            min={0}
                            step={1}
                            placeholder="0 personas"
                            value={eventForm.external_staff_count || ''}
                            onChange={e => setEventForm({ ...eventForm, external_staff_count: parseInt(e.target.value, 10) || 0 })}
                            className="w-full px-3 py-2 bg-white border border-[#EAE3DA] rounded-xl text-[#4E3841]"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-[#8C767E] mb-1">
                            Nombres del Staff (a quién se le paga)
                          </label>
                          <input
                            type="text"
                            placeholder="Ej. Mariana López, Carlos Pérez..."
                            value={eventForm.external_staff_names || ''}
                            onChange={e => setEventForm({ ...eventForm, external_staff_names: e.target.value })}
                            className="w-full px-3 py-2 bg-white border border-[#EAE3DA] rounded-xl text-[#4E3841]"
                          />
                        </div>
                      </div>
                      <span className="text-[10px] text-[#8C767E] block">
                        * Especifica los nombres para saber con claridad a quién dispersar en Control de Nómina.
                      </span>
                    </div>
                  )}
                </div>

                {/* ASISTENCIA DE SOCIAS (Solo si no es Solo Papelería) */}
                {modalServiceMode !== 'PAPELERIA' && (
                  <div className="pt-2 border-t border-[#EAE3DA] space-y-2">
                    <span className="block font-semibold text-[#8C767E]">
                      Asistencia de Socias al Turno (${settings.staff_rate} MXN c/u):
                    </span>
                    <div className="flex items-center space-x-6">
                      <label className="flex items-center space-x-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(eventForm.staff_scarlette)}
                          onChange={e => setEventForm({ ...eventForm, staff_scarlette: e.target.checked })}
                          className="w-4 h-4 accent-[#E84E6D] rounded"
                        />
                        <span className="font-semibold text-[#4E3841]">¿Asistió Scarlette?</span>
                      </label>

                      <label className="flex items-center space-x-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(eventForm.staff_victoria)}
                          onChange={e => setEventForm({ ...eventForm, staff_victoria: e.target.checked })}
                          className="w-4 h-4 accent-[#70443D] rounded"
                        />
                        <span className="font-semibold text-[#4E3841]">¿Asistió Victoria?</span>
                      </label>
                    </div>
                  </div>
                )}

                {/* NOTAS Y OBSERVACIONES */}
                <div className="pt-2 border-t border-[#EAE3DA]">
                  <label className="block font-semibold text-[#8C767E] mb-1">
                    Notas y Observaciones del Evento / Nómina
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Detalles sobre insumos, acuerdos especiales, adelantos en efectivo, etc."
                    value={eventForm.notes || ''}
                    onChange={e => setEventForm({ ...eventForm, notes: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-[#EAE3DA] rounded-xl text-[#4E3841] text-xs resize-none"
                  />
                </div>

                {/* ESTADO */}
                <div className="pt-2 border-t border-[#EAE3DA]">
                  <label className="block font-semibold text-[#8C767E] mb-1">
                    Estado de Liquidación
                  </label>
                  <select
                    value={eventForm.status || 'PENDIENTE'}
                    onChange={e => setEventForm({ ...eventForm, status: e.target.value as any })}
                    className="w-full px-3 py-2 bg-white border border-[#EAE3DA] rounded-xl text-[#4E3841] cursor-pointer"
                  >
                    <option value="PENDIENTE">⏳ Pendiente de Liquidación</option>
                    <option value="LIQUIDADO">✅ Liquidado Formalmente</option>
                  </select>
                </div>
              </div>

              {/* BOTONES ACCIÓN */}
              <div className="pt-3 border-t border-[#F7F3EE] flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsNewEventModal(false);
                    setEditModalSettlement(null);
                  }}
                  className="px-4 py-2.5 rounded-xl border border-[#EAE3DA] text-[#8C767E] hover:text-[#4E3841] font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#8F606A] hover:bg-[#58352F] text-[#FFFFFF] font-bold shadow-xs transition cursor-pointer"
                >
                  {isNewEventModal ? 'Crear Evento' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* MODAL 3: AJUSTES DE TARIFAS OPERATIVAS & SEGURIDAD */}
      {/* ---------------------------------------------------- */}
      {showSettingsModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowSettingsModal(false);
            }
          }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div className="bg-[#FFFFFF] w-full max-w-lg rounded-3xl border border-[#EAE3DA] shadow-2xl p-6 sm:p-8 space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#F7F3EE]">
              <div>
                <span className="text-[10px] font-bold text-[#70443D] bg-[#FAF6F2] px-2 py-0.5 rounded-full border border-[#EAE3DA] uppercase tracking-wider">
                  Parámetros Globales
                </span>
                <h3 className="font-serif text-xl font-bold text-[#4E3841]">
                  Configuración de Tarifas & Reparto
                </h3>
              </div>
              <button
                onClick={() => setShowSettingsModal(false)}
                className="p-2 rounded-xl text-[#8C767E] hover:text-[#4E3841] hover:bg-[#FAF6F2] transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-4 text-xs">
              <div className="p-3.5 bg-[#FAF6F2] rounded-2xl border border-[#EAE3DA] space-y-3">
                <span className="font-bold text-[#70443D] uppercase tracking-wider block">
                  Tarifas Operativas Fijas & Porcentajes
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#8C767E] mb-1">
                      Tarifa Turno Staff ($)
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={settingsForm.staff_rate}
                      onChange={e => setSettingsForm({ ...settingsForm, staff_rate: parseFloat(e.target.value) || 0 })}
                      className="w-full px-3 py-2 bg-white border border-[#EAE3DA] rounded-xl text-[#4E3841] font-mono"
                    />
                    <span className="text-[10px] text-[#8C767E]">Aplica para socias y externos</span>
                  </div>

                  <div>
                    <label className="block font-semibold text-[#8C767E] mb-1">
                      Tarifa Flete / Carro ($)
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={settingsForm.freight_rate}
                      onChange={e => setSettingsForm({ ...settingsForm, freight_rate: parseFloat(e.target.value) || 0 })}
                      className="w-full px-3 py-2 bg-white border border-[#EAE3DA] rounded-xl text-[#4E3841] font-mono"
                    />
                    <span className="text-[10px] text-[#8C767E]">Base si no hay cobro al cliente</span>
                  </div>

                  <div>
                    <label className="block font-semibold text-[#8C767E] mb-1">
                      % Mano de Obra Papelería (Sugerido)
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      max={100}
                      value={settingsForm.stationery_labor_pct}
                      onChange={e => setSettingsForm({ ...settingsForm, stationery_labor_pct: parseFloat(e.target.value) || 0 })}
                      className="w-full px-3 py-2 bg-white border border-[#EAE3DA] rounded-xl text-[#4E3841] font-mono"
                    />
                    <span className="text-[10px] text-[#8C767E]">Del margen libre tras descontar gastos</span>
                  </div>

                  <div>
                    <label className="block font-semibold text-[#8C767E] mb-1">
                      Tarifa Base Papelería ($)
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={settingsForm.stationery_rate}
                      onChange={e => setSettingsForm({ ...settingsForm, stationery_rate: parseFloat(e.target.value) || 0 })}
                      className="w-full px-3 py-2 bg-white border border-[#EAE3DA] rounded-xl text-[#4E3841] font-mono"
                    />
                    <span className="text-[10px] text-[#8C767E]">Mínimo para eventos históricos</span>
                  </div>
                </div>
              </div>

              <div className="p-3.5 bg-[#FCFAF7] rounded-2xl border border-[#EAE3DA] space-y-3">
                <span className="font-bold text-[#70443D] uppercase tracking-wider block">
                  Porcentajes de Reparto de Ganancia Neta
                </span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#8C767E] mb-1">
                      % Fondo Empresa VLB
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      max={100}
                      value={settingsForm.company_fund_pct}
                      onChange={e => setSettingsForm({ ...settingsForm, company_fund_pct: parseFloat(e.target.value) || 0 })}
                      className="w-full px-3 py-2 bg-white border border-[#EAE3DA] rounded-xl text-[#4E3841] font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[#8C767E] mb-1">
                      % Bolsa Utilidades Socias
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      max={100}
                      value={settingsForm.partners_profit_pct}
                      onChange={e => setSettingsForm({ ...settingsForm, partners_profit_pct: parseFloat(e.target.value) || 0 })}
                      className="w-full px-3 py-2 bg-white border border-[#EAE3DA] rounded-xl text-[#4E3841] font-mono"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-[#8C767E]">
                  * La bolsa de utilidades se distribuye equitativamente 50% y 50% entre Scarlette y Victoria.
                </p>
              </div>

              <div className="pt-3 border-t border-[#F7F3EE] flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-[#EAE3DA] text-[#8C767E] hover:text-[#4E3841] font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#8F606A] hover:bg-[#58352F] text-[#FFFFFF] font-bold shadow-xs transition cursor-pointer"
                >
                  Guardar Parámetros
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* MODAL 4: POPUP CALCULADORA DE INSUMOS DE TALLER     */}
      {/* ---------------------------------------------------- */}
      {showWorkshopCostCalc && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowWorkshopCostCalc(false);
            }
          }}
          className="fixed inset-0 z-[60] bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fadeIn"
        >
          <div className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl border border-[#EAE3DA] max-h-[92vh] flex flex-col">
            {/* Header */}
            <div className="flex items-start justify-between pb-3 border-b border-[#EAE3DA]">
              <div className="flex items-center space-x-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#FFF2F5] text-[#E84E6D] flex items-center justify-center text-lg border border-[#F5C2CD] shrink-0">
                  🧮
                </div>
                <div>
                  <h3 className="font-serif text-lg font-bold text-[#4E3841]">
                    Calculadora de Insumos de Papelería
                  </h3>
                  <p className="text-xs text-[#8C767E]">
                    Selecciona y ajusta cada producto de este pedido (menús, capitanes, fotos, tags...)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowWorkshopCostCalc(false)}
                className="w-8 h-8 rounded-full bg-[#FAF6F2] hover:bg-[#F2ECE7] text-[#8C767E] hover:text-[#4E3841] flex items-center justify-center text-sm transition cursor-pointer"
                title="Cerrar (Esc o clic afuera)"
              >
                ✕
              </button>
            </div>

            {/* Contenido Scrolleable */}
            <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
              {/* Presets rápidos */}
              <div>
                <span className="text-[11px] font-bold text-[#8C767E] uppercase tracking-wider block mb-2">
                  + Agregar Producto al Pedido:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setWorkshopCostItems(prev => [
                        ...prev,
                        { id: 'item_' + Date.now(), name: 'Menús de mesa', pieces: 50, unitCost: 4.50 }
                      ]);
                    }}
                    className="px-2.5 py-1 bg-[#FAF6F2] hover:bg-[#F2ECE7] text-[#70443D] border border-[#EAE3DA] rounded-xl text-xs font-semibold transition cursor-pointer"
                  >
                    + 📜 Menús ($4.50 c/u)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWorkshopCostItems(prev => [
                        ...prev,
                        { id: 'item_' + Date.now(), name: 'Capitanes / Números mesa', pieces: 12, unitCost: 8.00 }
                      ]);
                    }}
                    className="px-2.5 py-1 bg-[#FAF6F2] hover:bg-[#F2ECE7] text-[#70443D] border border-[#EAE3DA] rounded-xl text-xs font-semibold transition cursor-pointer"
                  >
                    + 🏷️ Capitanes ($8.00 c/u)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWorkshopCostItems(prev => [
                        ...prev,
                        { id: 'item_' + Date.now(), name: 'Fotos Polaroid (firmas)', pieces: 40, unitCost: 4.80 }
                      ]);
                    }}
                    className="px-2.5 py-1 bg-[#FAF6F2] hover:bg-[#F2ECE7] text-[#70443D] border border-[#EAE3DA] rounded-xl text-xs font-semibold transition cursor-pointer"
                  >
                    + 📸 Fotos Polaroid ($4.80 c/u)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWorkshopCostItems(prev => [
                        ...prev,
                        { id: 'item_' + Date.now(), name: 'Tags de Agradecimiento', pieces: 100, unitCost: 1.30 }
                      ]);
                    }}
                    className="px-2.5 py-1 bg-[#FAF6F2] hover:bg-[#F2ECE7] text-[#70443D] border border-[#EAE3DA] rounded-xl text-xs font-semibold transition cursor-pointer"
                  >
                    + 🔖 Tags ($1.30 c/u)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWorkshopCostItems(prev => [
                        ...prev,
                        { id: 'item_' + Date.now(), name: 'Sellos de Lacre Artesanal', pieces: 50, unitCost: 1.50 }
                      ]);
                    }}
                    className="px-2.5 py-1 bg-[#FAF6F2] hover:bg-[#F2ECE7] text-[#70443D] border border-[#EAE3DA] rounded-xl text-xs font-semibold transition cursor-pointer"
                  >
                    + 🕯️ Sellos Lacre ($1.50 c/u)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWorkshopCostItems(prev => [
                        ...prev,
                        { id: 'item_' + Date.now(), name: 'Letrero Bienvenida / Cartel', pieces: 1, unitCost: 95.00 }
                      ]);
                    }}
                    className="px-2.5 py-1 bg-[#FAF6F2] hover:bg-[#F2ECE7] text-[#70443D] border border-[#EAE3DA] rounded-xl text-xs font-semibold transition cursor-pointer"
                  >
                    + 🖼️ Letrero Bienvenida ($95.00)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWorkshopCostItems(prev => [
                        ...prev,
                        { id: 'item_' + Date.now(), name: 'Otro producto', pieces: 1, unitCost: 25.00 }
                      ]);
                    }}
                    className="px-2.5 py-1 bg-white hover:bg-stone-50 text-[#C48B81] border border-dashed border-[#C48B81] rounded-xl text-xs font-bold transition cursor-pointer"
                  >
                    + ✨ Personalizado
                  </button>
                </div>
              </div>

              {/* Tabla de Productos / Conceptos */}
              <div className="bg-[#FCFAF7] rounded-2xl border border-[#EAE3DA] overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#FAF6F2] border-b border-[#EAE3DA] text-[10px] font-bold uppercase text-[#8C767E]">
                      <th className="py-2.5 px-3">Producto / Concepto</th>
                      <th className="py-2.5 px-2 text-center w-24">Piezas</th>
                      <th className="py-2.5 px-2 text-center w-28">Costo Insumo c/u</th>
                      <th className="py-2.5 px-3 text-right w-28">Subtotal</th>
                      <th className="py-2.5 px-2 text-center w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F5EFEB]">
                    {workshopCostItems.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-xs text-[#A69995]">
                          No has agregado productos. Haz clic en los botones de arriba para añadir menús, capitanes, fotos...
                        </td>
                      </tr>
                    ) : (
                      workshopCostItems.map((item, idx) => (
                        <tr key={item.id || idx} className="hover:bg-white transition">
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={item.name}
                              onChange={e => {
                                const updated = [...workshopCostItems];
                                updated[idx].name = e.target.value;
                                setWorkshopCostItems(updated);
                              }}
                              className="w-full px-2.5 py-1 bg-white border border-[#EAE3DA] focus:border-[#C48B81] rounded-lg text-xs font-semibold text-[#4E3841]"
                              placeholder="Ej. Menús de mesa..."
                            />
                          </td>
                          <td className="py-2 px-2 text-center">
                            <input
                              type="number"
                              min={1}
                              value={item.pieces}
                              onChange={e => {
                                const updated = [...workshopCostItems];
                                updated[idx].pieces = parseInt(e.target.value, 10) || 0;
                                setWorkshopCostItems(updated);
                              }}
                              className="w-18 px-2 py-1 text-center bg-white border border-[#EAE3DA] focus:border-[#C48B81] rounded-lg text-xs font-mono font-bold"
                            />
                          </td>
                          <td className="py-2 px-2 text-center">
                            <div className="flex items-center justify-center space-x-1">
                              <span className="text-[11px] text-[#8C767E] font-mono">$</span>
                              <input
                                type="number"
                                min={0}
                                step="any"
                                value={item.unitCost}
                                onChange={e => {
                                  const updated = [...workshopCostItems];
                                  updated[idx].unitCost = parseFloat(e.target.value) || 0;
                                  setWorkshopCostItems(updated);
                                }}
                                className="w-20 px-2 py-1 text-center bg-white border border-[#EAE3DA] focus:border-[#C48B81] rounded-lg text-xs font-mono font-bold"
                              />
                            </div>
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-[#4E3841]">
                            {fmt(Math.round((item.pieces * item.unitCost) * 100) / 100)}
                          </td>
                          <td className="py-2 px-2 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setWorkshopCostItems(prev => prev.filter((_, i) => i !== idx));
                              }}
                              className="w-6 h-6 rounded-full hover:bg-rose-50 text-stone-400 hover:text-rose-600 flex items-center justify-center text-xs transition cursor-pointer"
                              title="Eliminar fila"
                            >
                              ✕
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Guía informativa de costos promedio */}
              <div className="p-3 bg-[#FFFBF7] rounded-xl border border-[#F3E5D8] text-[11px] text-[#8C767E] space-y-1">
                <span className="font-bold text-[#70443D] block">💡 Referencia rápida de costos promedio:</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[10px]">
                  <span>• <strong>Menú:</strong> $1.80 papel algodón + $0.70 tinta + $0.40 corte + $1.60 listón ≈ $4.50</span>
                  <span>• <strong>Capitanes:</strong> Cartulina gruesa 300g doble faz + soporte ≈ $8.00</span>
                  <span>• <strong>Fotos Polaroid:</strong> Papel fotográfico premium + tinta de alta densidad ≈ $4.80</span>
                  <span>• <strong>Tags:</strong> Cartulina mini lino + perforado ojal + tinta ≈ $1.30</span>
                </div>
              </div>
            </div>

            {/* Footer con Suma y Botones */}
            {(() => {
              const totalPieces = workshopCostItems.reduce((acc, curr) => acc + (Number(curr.pieces) || 0), 0);
              const totalSum = workshopCostItems.reduce((acc, curr) => acc + ((Number(curr.pieces) || 0) * (Number(curr.unitCost) || 0)), 0);
              const roundedTotal = Math.round(totalSum * 100) / 100;

              return (
                <div className="pt-3 border-t border-[#EAE3DA] flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="text-center sm:text-left">
                    <span className="text-xs text-[#8C767E]">
                      Total del Pedido: <strong>{totalPieces} piezas</strong> ({workshopCostItems.length} conceptos)
                    </span>
                    <div className="text-base font-bold text-[#E84E6D] font-mono">
                      Gasto de Insumos: {fmt(roundedTotal)}
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={() => setShowWorkshopCostCalc(false)}
                      className="px-4 py-2 text-xs font-semibold text-[#8C767E] hover:bg-[#FAF6F2] rounded-xl transition cursor-pointer"
                    >
                      Cancelar (Esc)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const curServ = Number(eventForm.supplies_services_expense) || 0;
                        setEventForm({
                          ...eventForm,
                          supplies_stationery_expense: roundedTotal,
                          supplies_expense: curServ + roundedTotal
                        });
                        setShowWorkshopCostCalc(false);
                        showToast(`Insumos de papelería actualizados: ${fmt(roundedTotal)} ✨`);
                      }}
                      className="px-5 py-2.5 bg-[#70443D] hover:bg-[#5C3731] text-white rounded-xl text-xs font-bold shadow-sm transition cursor-pointer flex items-center space-x-1.5"
                    >
                      <span>✨ Guardar y Aplicar</span>
                      <span className="font-mono">({fmt(roundedTotal)})</span>
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* MODAL 5: POPUP CALCULADORA DE GASTOS DE BARRA & STANDS */}
      {/* ---------------------------------------------------- */}
      {showStandsExpenseCalc && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowStandsExpenseCalc(false);
            }
          }}
          className="fixed inset-0 z-[60] bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fadeIn"
        >
          <div className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl border border-[#EAE3DA] max-h-[92vh] flex flex-col">
            {/* Header */}
            <div className="flex items-start justify-between pb-3 border-b border-[#EAE3DA]">
              <div className="flex items-center space-x-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#FCFAF7] text-[#70443D] flex items-center justify-center text-lg border border-[#EAE3DA] shrink-0">
                  🧊
                </div>
                <div>
                  <h3 className="font-serif text-lg font-bold text-[#4E3841]">
                    Calculadora & Desglose de Insumos de Barra
                  </h3>
                  <p className="text-xs text-[#8C767E]">
                    Selecciona y suma cada consumible para este evento (hielo, vasos, cerveza, desechables, fruta...)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowStandsExpenseCalc(false)}
                className="w-8 h-8 rounded-full bg-[#FAF6F2] hover:bg-[#F2ECE7] text-[#8C767E] hover:text-[#4E3841] flex items-center justify-center text-sm transition cursor-pointer"
                title="Cerrar (Esc o clic afuera)"
              >
                ✕
              </button>
            </div>

            {/* Contenido Scrolleable */}
            <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
              {/* Presets rápidos */}
              <div>
                <span className="text-[11px] font-bold text-[#8C767E] uppercase tracking-wider block mb-2">
                  + Agregar Consumible de Barra al Evento:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setStandsExpenseItems(prev => [
                        ...prev,
                        { id: 'item_' + Date.now(), name: 'Hielo (bolsas)', amount: 150.00 }
                      ]);
                    }}
                    className="px-2.5 py-1 bg-[#FAF6F2] hover:bg-[#F2ECE7] text-[#70443D] border border-[#EAE3DA] rounded-xl text-xs font-semibold transition cursor-pointer"
                  >
                    + 🧊 Hielo ($150)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStandsExpenseItems(prev => [
                        ...prev,
                        { id: 'item_' + Date.now(), name: 'Vasos (desechables o acrílico)', amount: 200.00 }
                      ]);
                    }}
                    className="px-2.5 py-1 bg-[#FAF6F2] hover:bg-[#F2ECE7] text-[#70443D] border border-[#EAE3DA] rounded-xl text-xs font-semibold transition cursor-pointer"
                  >
                    + 🥛 Vasos ($200)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStandsExpenseItems(prev => [
                        ...prev,
                        { id: 'item_' + Date.now(), name: 'Cerveza y Bebidas', amount: 600.00 }
                      ]);
                    }}
                    className="px-2.5 py-1 bg-[#FAF6F2] hover:bg-[#F2ECE7] text-[#70443D] border border-[#EAE3DA] rounded-xl text-xs font-semibold transition cursor-pointer"
                  >
                    + 🍺 Cerveza / Bebidas ($600)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStandsExpenseItems(prev => [
                        ...prev,
                        { id: 'item_' + Date.now(), name: 'Frutas, Cítricos y Garnituras', amount: 120.00 }
                      ]);
                    }}
                    className="px-2.5 py-1 bg-[#FAF6F2] hover:bg-[#F2ECE7] text-[#70443D] border border-[#EAE3DA] rounded-xl text-xs font-semibold transition cursor-pointer"
                  >
                    + 🍋 Frutas & Cítricos ($120)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStandsExpenseItems(prev => [
                        ...prev,
                        { id: 'item_' + Date.now(), name: 'Servilletas, Popotes y Desechables', amount: 90.00 }
                      ]);
                    }}
                    className="px-2.5 py-1 bg-[#FAF6F2] hover:bg-[#F2ECE7] text-[#70443D] border border-[#EAE3DA] rounded-xl text-xs font-semibold transition cursor-pointer"
                  >
                    + 📦 Desechables ($90)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStandsExpenseItems(prev => [
                        ...prev,
                        { id: 'item_' + Date.now(), name: 'Flores y Deco de Barra', amount: 250.00 }
                      ]);
                    }}
                    className="px-2.5 py-1 bg-[#FAF6F2] hover:bg-[#F2ECE7] text-[#70443D] border border-[#EAE3DA] rounded-xl text-xs font-semibold transition cursor-pointer"
                  >
                    + 🌸 Flores / Deco ($250)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStandsExpenseItems(prev => [
                        ...prev,
                        { id: 'item_' + Date.now(), name: 'Otro insumo de barra', amount: 100.00 }
                      ]);
                    }}
                    className="px-2.5 py-1 bg-white hover:bg-stone-50 text-[#70443D] border border-dashed border-[#70443D] rounded-xl text-xs font-bold transition cursor-pointer"
                  >
                    + ✨ Personalizado
                  </button>
                </div>
              </div>

              {/* Tabla de Insumos */}
              <div className="bg-[#FCFAF7] rounded-2xl border border-[#EAE3DA] overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#FAF6F2] border-b border-[#EAE3DA] text-[10px] font-bold uppercase text-[#8C767E]">
                      <th className="py-2.5 px-3">Insumo / Concepto</th>
                      <th className="py-2.5 px-3 text-right w-36">Costo ($ MXN)</th>
                      <th className="py-2.5 px-2 text-center w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F5EFEB]">
                    {standsExpenseItems.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-8 text-center text-xs text-[#A69995]">
                          No hay consumibles agregados. Haz clic en los botones de arriba (+ Hielo, + Vasos, + Cerveza...) para desglosar los gastos.
                        </td>
                      </tr>
                    ) : (
                      standsExpenseItems.map((item, idx) => (
                        <tr key={item.id || idx} className="hover:bg-white transition">
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={item.name}
                              onChange={e => {
                                const updated = [...standsExpenseItems];
                                updated[idx].name = e.target.value;
                                setStandsExpenseItems(updated);
                              }}
                              className="w-full px-2.5 py-1 bg-white border border-[#EAE3DA] focus:border-[#70443D] rounded-lg text-xs font-semibold text-[#4E3841]"
                              placeholder="Ej. Hielo 5 bolsas..."
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <div className="flex items-center justify-end space-x-1">
                              <span className="text-[11px] text-[#8C767E] font-mono">$</span>
                              <input
                                type="number"
                                min={0}
                                step="any"
                                value={item.amount}
                                onChange={e => {
                                  const updated = [...standsExpenseItems];
                                  updated[idx].amount = parseFloat(e.target.value) || 0;
                                  setStandsExpenseItems(updated);
                                }}
                                className="w-24 px-2 py-1 text-right bg-white border border-[#EAE3DA] focus:border-[#70443D] rounded-lg text-xs font-mono font-bold text-[#4E3841]"
                              />
                            </div>
                          </td>
                          <td className="py-2 px-2 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setStandsExpenseItems(prev => prev.filter((_, i) => i !== idx));
                              }}
                              className="w-6 h-6 rounded-full hover:bg-rose-50 text-stone-400 hover:text-rose-600 flex items-center justify-center text-xs transition cursor-pointer"
                              title="Eliminar fila"
                            >
                              ✕
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Guía informativa de consumibles de barra */}
              <div className="p-3 bg-[#FCFAF7] rounded-xl border border-[#EAE3DA] text-[11px] text-[#8C767E] space-y-1">
                <span className="font-bold text-[#70443D] block">💡 Referencia típica de compras para barra:</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[10px]">
                  <span>• <strong>Hielo:</strong> 3 a 5 bolsas por barra/stand ≈ $120 - $180</span>
                  <span>• <strong>Vasos:</strong> 150 a 200 piezas desechables premium o acrílico ≈ $180 - $250</span>
                  <span>• <strong>Frutas & Garnituras:</strong> Limón, menta, hierbabuena, naranjas ≈ $100 - $150</span>
                  <span>• <strong>Cervezas / Refrescos:</strong> Latas, mixers o botellas para coctelería ≈ $400 - $800</span>
                </div>
              </div>
            </div>

            {/* Footer con Suma y Botones */}
            {(() => {
              const totalSum = standsExpenseItems.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
              const roundedTotal = Math.round(totalSum * 100) / 100;

              return (
                <div className="pt-3 border-t border-[#EAE3DA] flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="text-center sm:text-left">
                    <span className="text-xs text-[#8C767E]">
                      Desglose: <strong>{standsExpenseItems.length} insumos de barra</strong>
                    </span>
                    <div className="text-base font-bold text-[#70443D] font-mono">
                      Gasto Total Barra: {fmt(roundedTotal)}
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={() => setShowStandsExpenseCalc(false)}
                      className="px-4 py-2 text-xs font-semibold text-[#8C767E] hover:bg-[#FAF6F2] rounded-xl transition cursor-pointer"
                    >
                      Cancelar (Esc)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const curStat = Number(eventForm.supplies_stationery_expense) || 0;
                        setEventForm({
                          ...eventForm,
                          supplies_services_expense: roundedTotal,
                          supplies_expense: roundedTotal + curStat,
                          supplies_breakdown_json: JSON.stringify(standsExpenseItems)
                        });
                        setShowStandsExpenseCalc(false);
                        showToast(`Insumos de barra actualizados: ${fmt(roundedTotal)} ✨`);
                      }}
                      className="px-5 py-2.5 bg-[#8F606A] hover:bg-[#58352F] text-white rounded-xl text-xs font-bold shadow-sm transition cursor-pointer flex items-center space-x-1.5"
                    >
                      <span>✨ Guardar e Insertar Total</span>
                      <span className="font-mono">({fmt(roundedTotal)})</span>
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
