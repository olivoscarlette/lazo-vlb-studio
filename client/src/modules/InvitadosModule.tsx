import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Guest, Table } from '../types';
import {
  Users, UserPlus, FileSpreadsheet, Download, Upload,
  Search, Filter, ChevronLeft, ChevronRight, Phone, MessageSquare,
  AlertTriangle, CheckCircle, Clock, XCircle, Edit2, AlertCircle,
  Send, Loader2, Check, Copy, FileText, Sparkles, Link as LinkIcon, ExternalLink, Trash2,
  ShieldAlert, ShieldCheck, Lock, Unlock, SlidersHorizontal, Settings2, X, QrCode
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { BroadcastScheduleModal } from '../components/BroadcastScheduleModal';
import { DoorQrScannerModal } from '../components/DoorQrScannerModal';

export const InvitadosModule: React.FC<{ weddingDayMode?: boolean }> = ({ weddingDayMode = false }) => {
  const { currentWedding, setCurrentWedding, token, user } = useAuth();
  const [guests, setGuests] = useState<Guest[]>([]);
  const [tables, setTables] = useState<Table[]>([]);
  const [loading, setLoading] = useState(true);

  // Invitation Modal states
  const [showInvitationModal, setShowInvitationModal] = useState(false);
  const [showBroadcastModal, setShowBroadcastModal] = useState(false);
  const [showLazoInvitationUpgradeModal, setShowLazoInvitationUpgradeModal] = useState(false);
  const [invitationForm, setInvitationForm] = useState({
    invitation_type: 'LINK' as 'LINK' | 'PDF',
    invitation_url: '',
    invitation_pdf_url: '',
    invitation_pdf_filename: '',
    dress_code: '',
    no_children: false
  });
  const [uploadingPdfModal, setUploadingPdfModal] = useState(false);
  const [savingInvitationModal, setSavingInvitationModal] = useState(false);
  const [invitationModalFeedback, setInvitationModalFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Search, Filters & Sort
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(weddingDayMode ? 'Confirmado' : '');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [tableFilter, setTableFilter] = useState('');
  const [sortBy, setSortBy] = useState<'alpha_asc' | 'alpha_desc' | 'lastname_asc' | 'lastname_desc' | 'priority_desc' | 'priority_asc'>('alpha_asc');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setStatusFilter(weddingDayMode ? 'Confirmado' : '');
    setPage(1);
  }, [weddingDayMode]);

  // Check-in en puerta para Modo Día de la Boda (sincronizado en servidor entre dispositivos)
  const [checkedInIds, setCheckedInIds] = useState<Record<string, boolean>>({});
  const [checkinFilter, setCheckinFilter] = useState<'all' | 'pending' | 'arrived'>('all');
  const [copiedPhoneId, setCopiedPhoneId] = useState<string | null>(null);
  const [copiedPassId, setCopiedPassId] = useState<string | null>(null);
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [showQrPassesModal, setShowQrPassesModal] = useState(false);

  const getGuestPassUrl = (passToken: string) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://lazostudio.mx';
    return `${origin}/pase/${encodeURIComponent(passToken)}`;
  };

  const handleCopyPassLink = async (guest: Guest) => {
    if (!guest.pass_token) return;
    const url = getGuestPassUrl(guest.pass_token);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = url;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedPassId(guest.id);
      setTimeout(() => {
        setCopiedPassId(prev => (prev === guest.id ? null : prev));
      }, 1800);
    } catch (err) {
      console.error('Error al copiar enlace del pase:', err);
    }
  };

  const getEventPhraseClient = () => {
    const rawType = (currentWedding?.event_type || '').trim().toLowerCase();
    const coupleName =
      currentWedding?.partner_1_name && currentWedding?.partner_2_name
        ? `${currentWedding.partner_1_name} & ${currentWedding.partner_2_name}`
        : (currentWedding?.partner_1_name || currentWedding?.name || 'nuestro evento');
    if (!rawType || rawType === 'boda' || rawType.includes('boda completa') || rawType.includes('boda religiosa')) {
      return `la boda de ${coupleName}`;
    }
    if (rawType.includes('boda civil') || rawType === 'civil') return `la boda civil de ${coupleName}`;
    if (rawType.includes('despedida')) {
      if (rawType.includes('soltero')) return `la despedida de soltero de ${coupleName}`;
      if (rawType.includes('soltera')) return `la despedida de soltera de ${coupleName}`;
      return `la despedida de ${coupleName}`;
    }
    if (rawType.includes('baby shower')) return `el baby shower de ${coupleName}`;
    if (rawType.includes('xv') || rawType.includes('quince')) return `los XV años de ${coupleName}`;
    if (rawType.includes('bautizo')) return `el bautizo de ${coupleName}`;
    if (rawType.includes('cumplea')) return `el cumpleaños de ${coupleName}`;
    if (rawType.includes('aniversario')) return `el aniversario de ${coupleName}`;
    if (rawType.includes('graduaci')) return `la graduación de ${coupleName}`;
    if (rawType.includes('pedida') || rawType.includes('compromiso')) return `el compromiso de ${coupleName}`;
    if (rawType.includes('boda')) return `la boda de ${coupleName}`;
    return `el evento de ${coupleName}`;
  };

  const buildWhatsAppPassHref = (guest: Guest) => {
    let cleaned = (guest.phone || '').replace(/\D/g, '');
    if (cleaned.length === 10) cleaned = '52' + cleaned;
    if (cleaned.length === 13 && cleaned.startsWith('521')) cleaned = '52' + cleaned.slice(3);
    const url = guest.pass_token ? getGuestPassUrl(guest.pass_token) : '';
    const text = `Hola ${guest.first_name}! Aquí tienes tu Pase Digital con código QR para ${getEventPhraseClient()}. Solo muéstralo al llegar a la recepción:\n${url}`;
    return cleaned ? `https://wa.me/${cleaned}?text=${encodeURIComponent(text)}` : `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  const handleCopyPhone = async (guestId: string, phone: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(phone);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = phone;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedPhoneId(guestId);
      setTimeout(() => {
        setCopiedPhoneId(prev => (prev === guestId ? null : prev));
      }, 1800);
    } catch (err) {
      console.error('Error al copiar número:', err);
    }
  };
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1, limit: 25 });
  const [summary, setSummary] = useState({
    total: 0,
    confirmed: 0,
    pending: 0,
    declined: 0,
    total_places_all: 0,
    confirmed_places: 0,
    pending_places: 0,
    declined_places: 0,
    unassigned: 0
  });

  // Boda Civil vs Boda Principal multi-event separation
  const [isCivilDifferentDay, setIsCivilDifferentDay] = useState(false);
  const [civilDate, setCivilDate] = useState<string | null>(null);
  const [principalDate, setPrincipalDate] = useState<string | null>(null);
  const [eventTarget, setEventTarget] = useState<'principal' | 'civil'>('principal');

  const checkinStorageKey = currentWedding?.id ? `lazo_checkin_${currentWedding.id}_${eventTarget}` : '';

  useEffect(() => {
    if (!checkinStorageKey) return;
    try {
      const raw = localStorage.getItem(checkinStorageKey);
      setCheckedInIds(raw ? JSON.parse(raw) : {});
    } catch {
      setCheckedInIds({});
    }
  }, [checkinStorageKey]);

  const toggleCheckIn = async (guestId: string) => {
    const nextArrived = !checkedInIds[guestId];
    setCheckedInIds(prev => {
      const next = { ...prev, [guestId]: nextArrived };
      if (!next[guestId]) delete next[guestId];
      if (checkinStorageKey) {
        try {
          localStorage.setItem(checkinStorageKey, JSON.stringify(next));
        } catch {}
      }
      return next;
    });

    if (currentWedding?.id && token) {
      try {
        await fetch(`/api/passes/weddings/${currentWedding.id}/guests/${guestId}/checkin`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ checked_in: nextArrived })
        });
      } catch (err) {
        console.error('Error syncing check-in:', err);
      }
    }
  };
  const [principalSummary, setPrincipalSummary] = useState<any>(null);
  const [civilSummary, setCivilSummary] = useState<any>(null);

  // Modal / Drawer states
  const [editingGuest, setEditingGuest] = useState<Guest | null>(null);
  const [isNewGuest, setIsNewGuest] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showDownloadsMenu, setShowDownloadsMenu] = useState(false);
  const [importRows, setImportRows] = useState<any[]>([]);
  const [importErrors, setImportErrors] = useState<any[]>([]);
  const [importing, setImporting] = useState(false);

  // WhatsApp Sending states
  const [sendingWhatsappIds, setSendingWhatsappIds] = useState<Record<string, boolean>>({});
  const [bulkSendingWhatsapp, setBulkSendingWhatsapp] = useState(false);
  const [whatsappBanner, setWhatsappBanner] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // WhatsApp Conversation Modal states
  const [chatGuest, setChatGuest] = useState<Guest | null>(null);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [sendingInvitation, setSendingInvitation] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [loadingChat, setLoadingChat] = useState(false);

  // Roles y Permisos de Envío RSVP
  const isCoordinator = user?.role === 'ADMINISTRADOR' || user?.role === 'COORDINADOR';
  const isNovios = user?.role === 'NOVIOS';
  const isVirtual = !currentWedding?.package_type || currentWedding.package_type.toLowerCase().includes('virtual') || currentWedding.package_type.toLowerCase().includes('autónomo');
  const allowNoviosSend = currentWedding?.allow_novios_rsvp !== undefined && currentWedding?.allow_novios_rsvp !== null
    ? Boolean(currentWedding.allow_novios_rsvp)
    : isVirtual;

  // Envíos oficiales vía API Cloud de Viva la Bride (Exclusivo Coordinadoras con add-on activo)
  const canSendOfficialWhatsApp = isCoordinator && Boolean(currentWedding?.has_whatsapp_rsvp);

  // Envíos de novios desde su WhatsApp personal (uno por uno en Planner Virtual o si está expresamente permitido)
  const canNoviosSendPersonal = isNovios && allowNoviosSend;

  // Si la boda es con coordinación contratada y los novios no tienen permiso de enviar (coordinadora a cargo)
  const isCoordinationManagedForNovios = isNovios && !allowNoviosSend;

  // Mostrar columna de RSVP en la tabla
  const canShowWhatsappColumn = canSendOfficialWhatsApp || canNoviosSendPersonal || isCoordinationManagedForNovios;
  const canSendWhatsApp = canSendOfficialWhatsApp;

  const isSendingBlocked = Boolean(currentWedding?.whatsapp_sending_blocked);
  const [togglingLock, setTogglingLock] = useState(false);

  // Enviar invitación desde el WhatsApp Personal de los Novios (Planner Virtual)
  const handleSendPersonalWhatsapp = async (guest: Guest) => {
    if (!guest.phone || guest.phone.replace(/[\s\-\(\)\+]/g, '').length < 10) {
      alert('Este invitado no tiene un teléfono válido registrado.');
      return;
    }

    let cleanPhone = guest.phone.replace(/[\s\-\(\)\+]/g, '');
    if (cleanPhone.length === 10) {
      cleanPhone = `52${cleanPhone}`;
    }

    const coupleNames = currentWedding
      ? (currentWedding.partner_1_name && currentWedding.partner_2_name
          ? `${currentWedding.partner_1_name} & ${currentWedding.partner_2_name}`
          : currentWedding.name)
      : 'Nosotros';

    const totalSeats = 1 + (guest.companion_count || 0);
    const seatsText = totalSeats === 1 ? '1 pase personal' : `${totalSeats} pases`;

    let invitationLinkText = '';
    if (currentWedding?.invitation_type === 'PDF' && currentWedding?.invitation_pdf_url) {
      invitationLinkText = `\n📄 Puedes ver tu invitación digital aquí: ${window.location.origin}${currentWedding.invitation_pdf_url}`;
    } else if (currentWedding?.invitation_url) {
      invitationLinkText = `\n💌 Puedes ver nuestra invitación aquí: ${currentWedding.invitation_url}`;
    }

    const messageText = `¡Hola ${guest.first_name}! ✨ Te compartimos con mucha ilusión nuestra invitación formal para nuestra boda (${coupleNames}). 💍\n\nHemos reservado con mucho cariño ${seatsText} para ti.${invitationLinkText}\n\nPor favor ayúdanos confirmando tu asistencia respondiéndonos por este medio. ¡Esperamos celebrar contigo este gran día! 🤍`;

    const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(messageText)}`;
    window.open(waUrl, '_blank');

    try {
      await fetch(`/api/weddings/${currentWedding!.id}/guests/${guest.id}/mark-sent-personal`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      setGuests(prev => prev.map(g => g.id === guest.id ? { ...g, whatsapp_status: 'ENVIADO', last_whatsapp_sent_at: new Date().toISOString() } : g));
    } catch (e) {
      console.warn('Could not mark personal send in background:', e);
    }
  };

  // Vaciar lista de invitados (Exclusivo Administrador)
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [deleteConfirmWord, setDeleteConfirmWord] = useState('');
  const [deletingAll, setDeletingAll] = useState(false);
  const [deleteAllError, setDeleteAllError] = useState('');

  // Form for Add/Edit
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    phone: '+52 ',
    companion_count: 0,
    priority: 'Media' as 'Alta' | 'Media' | 'Baja',
    status: 'Pendiente de confirmar' as Guest['status'],
    table_id: '',
    observations: '',
    dietary_requirements: '',
    confirmed_places: 0,
    is_invited_principal: true,
    is_invited_civil: false,
    status_civil: 'Pendiente de confirmar' as Guest['status'],
    confirmed_places_civil: 0
  });
  const [formError, setFormError] = useState('');

  const fetchGuests = async () => {
    if (!currentWedding || !token) return;
    try {
      const query = new URLSearchParams({
        page: page.toString(),
        limit: '25',
        search: search.trim(),
        status: statusFilter,
        priority: priorityFilter,
        tableId: tableFilter,
        sortBy,
        eventTarget
      });
      const res = await fetch(`/api/weddings/${currentWedding.id}/guests?${query.toString()}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        const loadedGuests: Guest[] = data.guests || [];
        setGuests(loadedGuests);
        // Hydrate server-synced check-in states so multiple hostesses stay in sync
        setCheckedInIds(prev => {
          const next = { ...prev };
          for (const g of loadedGuests) {
            if (g.checked_in) {
              next[g.id] = true;
            } else if (g.checked_in === 0 || g.checked_in === false) {
              delete next[g.id];
            }
          }
          return next;
        });
        setPagination(data.pagination);
        setSummary(data.summary);
        setIsCivilDifferentDay(Boolean(data.isCivilDifferentDay));
        setCivilDate(data.civilDate || null);
        setPrincipalDate(data.principalDate || null);
        if (data.principalSummary) setPrincipalSummary(data.principalSummary);
        if (data.civilSummary) setCivilSummary(data.civilSummary);
      }
    } catch (err) {
      console.error('Error fetching guests:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchTables = async () => {
    if (!currentWedding || !token) return;
    try {
      const res = await fetch(`/api/weddings/${currentWedding.id}/tables`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setTables(data.tables || []);
      }
    } catch {}
  };

  useEffect(() => {
    fetchGuests();
  }, [currentWedding, token, page, statusFilter, priorityFilter, tableFilter, sortBy, eventTarget]);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      fetchGuests();
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    fetchTables();
  }, [currentWedding, token]);

  // Auto-refresh door check-ins every 15s while in Wedding Day Mode so multiple hostesses stay synced
  useEffect(() => {
    if (!weddingDayMode || !currentWedding?.id || !token) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchGuests();
      }
    }, 15000);
    return () => window.clearInterval(id);
  }, [weddingDayMode, currentWedding?.id, token, page, statusFilter, priorityFilter, tableFilter, sortBy, eventTarget, search]);

  // Inline Status Change (Direct update in backend)
  const handleInlineStatusChange = async (guest: Guest, newStatus: Guest['status']) => {
    try {
      const payload = (isCivilDifferentDay && eventTarget === 'civil')
        ? { status_civil: newStatus }
        : { status: newStatus };

      const res = await fetch(`/api/weddings/${currentWedding!.id}/guests/${guest.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        await fetchGuests();
        await fetchTables();
      }
    } catch (err) {
      console.error('Error updating status:', err);
    }
  };

  // Inline Priority Change (Direct update in backend)
  const handleInlinePriorityChange = async (guest: Guest, newPriority: 'Alta' | 'Media' | 'Baja') => {
    try {
      const res = await fetch(`/api/weddings/${currentWedding!.id}/guests/${guest.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ priority: newPriority })
      });
      if (res.ok) {
        await fetchGuests();
      }
    } catch (err) {
      console.error('Error updating priority:', err);
    }
  };

  // Inline Table Change (Direct update in backend from main guest list)
  const handleInlineTableChange = async (guest: Guest, selectedValue: string) => {
    if (!currentWedding || !token) return;

    let targetTableId: string | null = selectedValue || null;

    if (selectedValue === '__new__') {
      const nextNum = tables.length + 1;
      const newTableName = window.prompt('Nombre de la nueva mesa:', `Mesa ${nextNum}`);
      if (!newTableName || !newTableName.trim()) return;
      try {
        const createRes = await fetch(`/api/weddings/${currentWedding.id}/tables`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            name: newTableName.trim(),
            type: 'circular',
            capacity: 10,
            x: 150 + (tables.length % 4) * 170,
            y: 200 + Math.floor(tables.length / 4) * 160
          })
        });
        const createData = await createRes.json();
        if (!createRes.ok) {
          alert(createData.error || 'No se pudo crear la mesa.');
          return;
        }
        targetTableId = createData.table?.id || null;
      } catch {
        return;
      }
    }

    try {
      const res = await fetch(`/api/weddings/${currentWedding.id}/guests/${guest.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ table_id: targetTableId })
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Error al asignar mesa.');
        return;
      }
      await fetchGuests();
      await fetchTables();
    } catch (err) {
      console.error('Error updating table:', err);
    }
  };

  // Open fast edit drawer on guest name click
  const handleOpenEdit = (guest: Guest) => {
    setIsNewGuest(false);
    setEditingGuest(guest);
    const invPrincipal = guest.is_invited_principal !== undefined ? Boolean(guest.is_invited_principal) : true;
    const invCivil = guest.is_invited_civil !== undefined ? Boolean(guest.is_invited_civil) : false;
    setFormData({
      first_name: guest.first_name,
      last_name: guest.last_name,
      phone: guest.phone,
      companion_count: guest.companion_count,
      priority: guest.priority || 'Media',
      status: guest.status,
      table_id: guest.table_id || '',
      observations: guest.observations || (guest.dietary_requirements && guest.dietary_requirements !== 'Ninguna' ? `Alergias: ${guest.dietary_requirements}` : ''),
      dietary_requirements: guest.dietary_requirements || '',
      confirmed_places: guest.confirmed_places || (guest.status === 'Confirmado' ? 1 + guest.companion_count : 0),
      is_invited_principal: invPrincipal,
      is_invited_civil: invCivil,
      status_civil: guest.status_civil || 'Pendiente de confirmar',
      confirmed_places_civil: guest.confirmed_places_civil || (guest.status_civil === 'Confirmado' ? 1 + guest.companion_count : 0)
    });
    setFormError('');
  };

  // Open Add Guest drawer
  const handleOpenAdd = () => {
    setIsNewGuest(true);
    setEditingGuest({} as Guest);
    const defaultCivil = isCivilDifferentDay && eventTarget === 'civil';
    const defaultPrincipal = isCivilDifferentDay && eventTarget === 'civil' ? false : true;
    setFormData({
      first_name: '',
      last_name: '',
      phone: '+52 ',
      companion_count: 0,
      priority: 'Media',
      status: 'Pendiente de confirmar',
      table_id: '',
      observations: '',
      dietary_requirements: '',
      confirmed_places: 0,
      is_invited_principal: defaultPrincipal,
      is_invited_civil: defaultCivil,
      status_civil: 'Pendiente de confirmar',
      confirmed_places_civil: 0
    });
    setFormError('');
  };

  const handleSaveGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!formData.first_name || !formData.last_name || !formData.phone) {
      setFormError('Nombre, apellido y WhatsApp son campos obligatorios.');
      return;
    }

    if (isCivilDifferentDay && !formData.is_invited_principal && !formData.is_invited_civil) {
      setFormError('Debes seleccionar al menos un evento para el invitado (Boda Principal o Boda Civil).');
      return;
    }

    try {
      const url = isNewGuest
        ? `/api/weddings/${currentWedding!.id}/guests`
        : `/api/weddings/${currentWedding!.id}/guests/${editingGuest!.id}`;
      const method = isNewGuest ? 'POST' : 'PUT';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          ...formData,
          table_id: formData.status === 'No asistirá' ? null : (formData.table_id || null)
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error al guardar invitado.');
      }

      setEditingGuest(null);
      await fetchGuests();
      await fetchTables();
    } catch (err: any) {
      setFormError(err.message);
    }
  };

  const handleDeleteGuest = async (guestId: string) => {
    if (!confirm('¿Deseas eliminar a este invitado de la lista?')) return;
    try {
      const res = await fetch(`/api/weddings/${currentWedding!.id}/guests/${guestId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        setEditingGuest(null);
        await fetchGuests();
        await fetchTables();
      }
    } catch {}
  };

  // Toggle WhatsApp sending lock (Modo Seguro)
  const handleToggleWhatsappLock = async () => {
    if (!currentWedding || !token) return;
    const nextState = !isSendingBlocked;
    const confirmMessage = nextState
      ? '¿Deseas activar el MODO SEGURO y bloquear todos los envíos de WhatsApp y recordatorios automáticos de esta boda? Ningún mensaje saldrá hasta que lo desbloquees.'
      : '¿Deseas desbloquear los envíos de WhatsApp y recordatorios automáticos de esta boda?';

    if (!confirm(confirmMessage)) return;

    setTogglingLock(true);
    try {
      const res = await fetch(`/api/weddings/${currentWedding.id}/whatsapp-lock`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ blocked: nextState })
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Error al cambiar estado de bloqueo.');
      } else {
        if (setCurrentWedding) {
          setCurrentWedding({
            ...currentWedding,
            whatsapp_sending_blocked: nextState
          });
        }
        setWhatsappBanner({
          type: nextState ? 'error' : 'success',
          text: nextState
            ? '🔒 Modo Seguro activado: Se han bloqueado los envíos de RSVP y recordatorios automáticos de esta boda.'
            : '✓ Envíos desbloqueados: Las funciones de WhatsApp y recordatorios están activas.'
        });
      }
    } catch (err: any) {
      alert(err.message || 'Error de conexión.');
    } finally {
      setTogglingLock(false);
    }
  };

  // Vaciar lista de invitados (Admin only)
  const handleDeleteAllGuests = async () => {
    if (!currentWedding || !token) return;
    if (deleteConfirmWord.trim().toUpperCase() !== 'BORRAR') {
      setDeleteAllError('Debes escribir exactamente la palabra BORRAR para confirmar.');
      return;
    }

    setDeletingAll(true);
    setDeleteAllError('');
    try {
      const res = await fetch(`/api/weddings/${currentWedding.id}/guests-all`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      const data = await res.json();
      if (!res.ok) {
        setDeleteAllError(data.error || 'Error al vaciar la lista de invitados.');
      } else {
        setShowDeleteAllModal(false);
        setDeleteConfirmWord('');
        setWhatsappBanner({
          type: 'success',
          text: `Se han eliminado los ${data.deletedCount ?? 'todos los'} invitados correctamente. Lista vaciada.`
        });
        await fetchGuests();
        await fetchTables();
      }
    } catch (err: any) {
      setDeleteAllError(err.message || 'Error de conexión.');
    } finally {
      setDeletingAll(false);
    }
  };

  // Excel Template Download
  const handleDownloadTemplate = () => {
    window.open(`/api/weddings/${currentWedding!.id}/guests/template?token=${token}`, '_blank');
  };

  // Descargar Excel en orden alfabético de los invitados que asistirán y sus números de mesa
  const handleDownloadAttendanceTablesExcel = async () => {
    if (!currentWedding || !token) return;
    try {
      const isCivilExport = Boolean(isCivilDifferentDay && eventTarget === 'civil');
      const res = await fetch(
        `/api/weddings/${currentWedding.id}/guests?page=1&limit=5000&sortBy=alpha_asc&eventTarget=${eventTarget}`,
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );
      if (!res.ok) {
        alert('Error al obtener la lista de invitados para descargar.');
        return;
      }
      const data = await res.json();
      const allGuests: Guest[] = data.guests || [];

      // Filtrar solo los confirmados / que asistirán del evento activo
      const attendingGuests = allGuests
        .filter(g => (isCivilExport ? g.status_civil === 'Confirmado' : g.status === 'Confirmado'))
        .sort((a, b) => {
          const nameA = `${a.first_name || ''} ${a.last_name || ''}`.trim().toLowerCase();
          const nameB = `${b.first_name || ''} ${b.last_name || ''}`.trim().toLowerCase();
          return nameA.localeCompare(nameB, 'es', { sensitivity: 'base' });
        });

      if (attendingGuests.length === 0) {
        alert(
          isCivilExport
            ? 'Aún no hay invitados confirmados para la Boda Civil.'
            : 'Aún no hay invitados confirmados para descargar.'
        );
        return;
      }

      const rows = attendingGuests.map((g, index) => {
        const assignedTable = isCivilExport
          ? 'Ceremonia Civil'
          : (g.table_name || tables.find(t => t.id === g.table_id)?.name || 'Sin mesa asignada');
        const confirmedPlaces = isCivilExport
          ? (g.confirmed_places_civil || (1 + (g.companion_count || 0)))
          : (g.confirmed_places || (1 + (g.companion_count || 0)));
        return {
          'NO.': index + 1,
          'INVITADO (A-Z)': `${g.first_name || ''} ${g.last_name || ''}`.trim(),
          'MESA': assignedTable,
          'LUGARES CONFIRMADOS': confirmedPlaces,
          'ACOMPAÑANTES': g.companion_count || 0,
          'TELÉFONO / WHATSAPP': g.phone || '—',
          'RESTRICCIONES ALIMENTARIAS': (g.dietary_requirements && g.dietary_requirements !== 'Ninguna') ? g.dietary_requirements : 'Ninguna',
          'OBSERVACIONES': g.observations || ''
        };
      });

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(rows);

      // Anchos de columna
      ws['!cols'] = [
        { wch: 6 },  // NO.
        { wch: 32 }, // INVITADO (A-Z)
        { wch: 22 }, // MESA
        { wch: 22 }, // LUGARES CONFIRMADOS
        { wch: 16 }, // ACOMPAÑANTES
        { wch: 20 }, // TELÉFONO / WHATSAPP
        { wch: 30 }, // RESTRICCIONES ALIMENTARIAS
        { wch: 32 }  // OBSERVACIONES
      ];

      XLSX.utils.book_append_sheet(wb, ws, isCivilExport ? 'Asistencia Boda Civil' : 'Asistencia y Mesas');

      const safeWeddingName = currentWedding.name.replace(/[^a-zA-Z0-9_-]/g, '_');
      XLSX.writeFile(wb, `${isCivilExport ? 'Asistencia_Civil_' : 'Asistencia_y_Mesas_'}${safeWeddingName}.xlsx`);
    } catch (err) {
      console.error('Error al generar Excel de asistencia y mesas:', err);
      alert('Ocurrió un error al descargar el archivo Excel.');
    }
  };

  // Export Guest Lists to Excel (.xlsx)
  const handleExportGuestList = async () => {
    if (!currentWedding || !token) return;
    try {
      const isCivilExport = Boolean(isCivilDifferentDay && eventTarget === 'civil');
      const res = await fetch(
        `/api/weddings/${currentWedding.id}/guests?page=1&limit=5000&sortBy=${sortBy}&eventTarget=${eventTarget}`,
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );
      if (!res.ok) {
        alert('Error al obtener la lista de invitados para descargar.');
        return;
      }
      const data = await res.json();
      const allGuests: Guest[] = data.guests || [];

      if (allGuests.length === 0) {
        alert('Aún no hay invitados registrados para descargar.');
        return;
      }

      const formatGuestRows = (list: Guest[]) =>
        list.map(g => {
          if (isCivilExport) {
            const civilStatus = g.status_civil || 'Pendiente de confirmar';
            return {
              'NOMBRE': g.first_name,
              'APELLIDO': g.last_name,
              'WHATSAPP': g.phone,
              'ACOMPAÑANTES': g.companion_count,
              'TOTAL LUGARES': 1 + (g.companion_count || 0),
              'LUGARES CONFIRMADOS CIVIL': g.confirmed_places_civil || (civilStatus === 'Confirmado' ? (1 + (g.companion_count || 0)) : 0),
              'ESTATUS CIVIL': civilStatus,
              'OBSERVACIONES': g.observations || (g.dietary_requirements && g.dietary_requirements !== 'Ninguna' ? `Alergias: ${g.dietary_requirements}` : ''),
              'ALERGIAS / RESTRICCIONES': (g.dietary_requirements && g.dietary_requirements !== 'Ninguna') ? g.dietary_requirements : 'Sin restricciones'
            };
          }
          const row: any = {
            'NOMBRE': g.first_name,
            'APELLIDO': g.last_name,
            'WHATSAPP': g.phone,
            'ACOMPAÑANTES': g.companion_count,
            'TOTAL LUGARES': 1 + (g.companion_count || 0),
            'LUGARES CONFIRMADOS': g.confirmed_places || (g.status === 'Confirmado' ? (1 + (g.companion_count || 0)) : 0),
            'ESTATUS': g.status,
            'MESA': g.status === 'No asistirá' ? 'Liberada' : (g.table_name || 'Sin mesa'),
            'OBSERVACIONES': g.observations || (g.dietary_requirements && g.dietary_requirements !== 'Ninguna' ? `Alergias: ${g.dietary_requirements}` : ''),
            'ALERGIAS / RESTRICCIONES': (g.dietary_requirements && g.dietary_requirements !== 'Ninguna') ? g.dietary_requirements : 'Sin restricciones'
          };
          if (isCivilDifferentDay) {
            row['ASISTE BODA PRINCIPAL'] = g.is_invited_principal ? 'SÍ' : 'NO';
            row['ASISTE BODA CIVIL'] = g.is_invited_civil ? 'SÍ' : 'NO';
            row['ESTATUS CIVIL'] = g.is_invited_civil ? (g.status_civil || 'Pendiente de confirmar') : 'No invitado';
            row['LUGARES CONFIRMADOS CIVIL'] = g.is_invited_civil ? (g.confirmed_places_civil || (g.status_civil === 'Confirmado' ? 1 + (g.companion_count || 0) : 0)) : 0;
          }
          return row;
        });

      const wb = XLSX.utils.book_new();

      // If user has an active filter, put filtered view as first sheet
      if (statusFilter || priorityFilter || tableFilter || search.trim()) {
        const filteredQuery = new URLSearchParams({
          page: '1',
          limit: '5000',
          search: search.trim(),
          status: statusFilter,
          priority: priorityFilter,
          tableId: tableFilter,
          sortBy,
          eventTarget
        });
        const fRes = await fetch(`/api/weddings/${currentWedding.id}/guests?${filteredQuery.toString()}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (fRes.ok) {
          const fData = await fRes.json();
          const fGuests: Guest[] = fData.guests || [];
          const wsFiltered = XLSX.utils.json_to_sheet(formatGuestRows(fGuests));
          XLSX.utils.book_append_sheet(wb, wsFiltered, 'Vista Filtrada');
        }
      }

      // Sheet 1: Todos los invitados del evento activo
      const wsAll = XLSX.utils.json_to_sheet(formatGuestRows(allGuests));
      XLSX.utils.book_append_sheet(wb, wsAll, isCivilExport ? 'Todos Boda Civil' : 'Todos los Invitados');

      // Sheet 2: Confirmados
      const confirmedList = allGuests.filter(g =>
        isCivilExport ? g.status_civil === 'Confirmado' : g.status === 'Confirmado'
      );
      const wsConfirmed = XLSX.utils.json_to_sheet(formatGuestRows(confirmedList));
      XLSX.utils.book_append_sheet(wb, wsConfirmed, 'Confirmados');

      // Sheet 3: Pendientes
      const pendingList = allGuests.filter(g =>
        isCivilExport
          ? (g.status_civil || 'Pendiente de confirmar') === 'Pendiente de confirmar'
          : (g.status || 'Pendiente de confirmar') === 'Pendiente de confirmar'
      );
      const wsPending = XLSX.utils.json_to_sheet(formatGuestRows(pendingList));
      XLSX.utils.book_append_sheet(wb, wsPending, 'Pendientes');

      // Sheet 4: No asistirán
      const declinedList = allGuests.filter(g =>
        isCivilExport ? g.status_civil === 'No asistirá' : g.status === 'No asistirá'
      );
      const wsDeclined = XLSX.utils.json_to_sheet(formatGuestRows(declinedList));
      XLSX.utils.book_append_sheet(wb, wsDeclined, 'No Asistiran');

      // Sheet 5: Hoja adicional de Boda Civil cuando se exporta desde Boda Principal
      if (isCivilDifferentDay && !isCivilExport) {
        const civilRes = await fetch(
          `/api/weddings/${currentWedding.id}/guests?page=1&limit=5000&sortBy=${sortBy}&eventTarget=civil`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (civilRes.ok) {
          const civilData = await civilRes.json();
          const civilGuests: Guest[] = civilData.guests || [];
          if (civilGuests.length > 0) {
            const wsCivilOnly = XLSX.utils.json_to_sheet(civilGuests.map(g => ({
              'NOMBRE': g.first_name,
              'APELLIDO': g.last_name,
              'WHATSAPP': g.phone,
              'ACOMPAÑANTES': g.companion_count,
              'TOTAL LUGARES': 1 + (g.companion_count || 0),
              'LUGARES CONFIRMADOS CIVIL': g.confirmed_places_civil || (g.status_civil === 'Confirmado' ? (1 + (g.companion_count || 0)) : 0),
              'ESTATUS CIVIL': g.status_civil || 'Pendiente de confirmar',
              'OBSERVACIONES': g.observations || ''
            })));
            XLSX.utils.book_append_sheet(wb, wsCivilOnly, 'Boda Civil');
          }
        }
      }

      const safeWeddingName = currentWedding.name.replace(/[^a-zA-Z0-9_-]/g, '_');
      XLSX.writeFile(wb, `${isCivilExport ? 'Lista_Invitados_Civil_' : 'Lista_Invitados_'}${safeWeddingName}.xlsx`);
    } catch (err) {
      alert('Ocurrió un error al descargar la lista de invitados.');
    }
  };

  // Excel File Upload & Parse
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsName = wb.SheetNames[0];
        const ws = wb.Sheets[wsName];
        const data = XLSX.utils.sheet_to_json(ws);
        setImportRows(data);
        setImportErrors([]);
      } catch (err) {
        alert('Error al leer el archivo Excel. Verifica el formato.');
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleCommitImport = async () => {
    if (importRows.length === 0) return;
    setImporting(true);
    setImportErrors([]);

    try {
      const res = await fetch(`/api/weddings/${currentWedding!.id}/guests/import`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ guests: importRows, target_event: eventTarget })
      });
      const data = await res.json();
      if (!res.ok) {
        setImportErrors(data.errors || [{ error: data.error }]);
      } else {
        alert(`¡Importación exitosa! Se importaron ${data.insertedCount} invitados.`);
        setShowImportModal(false);
        setImportRows([]);
        await fetchGuests();
        await fetchTables();
      }
    } catch (err: any) {
      setImportErrors([{ error: err.message }]);
    } finally {
      setImporting(false);
    }
  };

  const handleSendSingleWhatsapp = async (guest: Guest) => {
    if (!currentWedding || !token) return;
    if (isSendingBlocked) {
      setWhatsappBanner({
        text: 'Los envíos de WhatsApp están bloqueados para esta boda (Modo Seguro activo). Desbloquea los envíos en la barra superior para continuar.',
        type: 'error'
      });
      return;
    }
    setSendingWhatsappIds(prev => ({ ...prev, [guest.id]: true }));
    setWhatsappBanner(null);

    try {
      const res = await fetch(`/api/weddings/${currentWedding.id}/guests/${guest.id}/send-whatsapp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        }
      });
      const data = await res.json();

      if (!res.ok) {
        setWhatsappBanner({
          text: `${data.error || 'Meta API no disponible'}. Puedes enviar el mensaje directamente haciendo clic en el ícono de WhatsApp junto al teléfono del invitado.`,
          type: 'error'
        });
      } else {
        setWhatsappBanner({ text: data.message, type: 'success' });
        // Update local guest whatsapp_status
        setGuests(prev => prev.map(g => g.id === guest.id ? { ...g, whatsapp_status: 'ENVIADO', last_whatsapp_sent_at: data.last_whatsapp_sent_at } : g));
      }
    } catch (err: any) {
      setWhatsappBanner({ text: err.message || 'Error de conexión', type: 'error' });
    } finally {
      setSendingWhatsappIds(prev => ({ ...prev, [guest.id]: false }));
    }
  };

  const handleOpenGuestChat = async (guest: Guest) => {
    setChatGuest(guest);
    setChatInput('');
    setChatError(null);
    setLoadingChat(true);
    if (!currentWedding || !token || !guest.phone) {
      setLoadingChat(false);
      return;
    }
    try {
      const res = await fetch(`/api/whatsapp/conversations/${currentWedding.id}/${encodeURIComponent(guest.phone)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setChatMessages(data.messages || []);
      }
    } catch {
    } finally {
      setLoadingChat(false);
    }
  };

  const handleSendChatReply = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!chatGuest || !chatInput.trim() || !currentWedding || !token || sendingChat) return;
    setSendingChat(true);
    setChatError(null);
    const textToSend = chatInput.trim();

    try {
      const res = await fetch('/api/whatsapp/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          weddingId: currentWedding.id,
          guestId: chatGuest.id,
          phone: chatGuest.phone,
          content: textToSend,
          messageType: 'text'
        })
      });
      const data = await res.json();
      if (res.ok) {
        setChatInput('');
        const convRes = await fetch(`/api/whatsapp/conversations/${currentWedding.id}/${encodeURIComponent(chatGuest.phone)}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (convRes.ok) {
          const convData = await convRes.json();
          setChatMessages(convData.messages || []);
        }
      } else {
        setChatError(data.error || 'No se pudo enviar el mensaje por Meta Cloud API.');
      }
    } catch (err: any) {
      setChatError(err.message || 'Error de conexión');
    } finally {
      setSendingChat(false);
    }
  };

  const handleSendInvitationDirect = async () => {
    if (!chatGuest || !currentWedding || !token || sendingInvitation) return;
    setSendingInvitation(true);
    setChatError(null);
    try {
      const res = await fetch('/api/whatsapp/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          weddingId: currentWedding.id,
          guestId: chatGuest.id,
          phone: chatGuest.phone,
          content: 'Invitación oficial',
          messageType: 'invitation'
        })
      });
      const data = await res.json();
      if (res.ok) {
        const convRes = await fetch(`/api/whatsapp/conversations/${currentWedding.id}/${encodeURIComponent(chatGuest.phone)}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (convRes.ok) {
          const convData = await convRes.json();
          setChatMessages(convData.messages || []);
        }
      } else {
        setChatError(data.error || 'No se pudo enviar la invitación por Meta Cloud API.');
      }
    } catch (err: any) {
      setChatError(err.message || 'Error de conexión');
    } finally {
      setSendingInvitation(false);
    }
  };

  // Sync invitation form when wedding changes
  useEffect(() => {
    if (currentWedding) {
      setInvitationForm({
        invitation_type: (currentWedding.invitation_type as any) || 'LINK',
        invitation_url: currentWedding.invitation_url || '',
        invitation_pdf_url: currentWedding.invitation_pdf_url || '',
        invitation_pdf_filename: currentWedding.invitation_pdf_filename || '',
        dress_code: currentWedding.dress_code || '',
        no_children: Boolean(currentWedding.no_children)
      });
    }
  }, [currentWedding]);

  const handleUploadPdfInModal = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentWedding || !token) return;

    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setInvitationModalFeedback({ text: 'El archivo debe estar en formato PDF.', type: 'error' });
      return;
    }

    setUploadingPdfModal(true);
    setInvitationModalFeedback(null);
    const formData = new FormData();
    formData.append('invitation_file', file);

    try {
      const res = await fetch(`/api/weddings/${currentWedding.id}/invitation-file`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData
      });
      const data = await res.json();
      if (res.ok) {
        setInvitationModalFeedback({ text: '¡Invitación en PDF guardada y lista para WhatsApp!', type: 'success' });
        setInvitationForm(prev => ({
          ...prev,
          invitation_type: 'PDF',
          invitation_pdf_url: data.invitation_pdf_url,
          invitation_pdf_filename: data.invitation_pdf_filename
        }));
        if (setCurrentWedding) {
          setCurrentWedding({
            ...currentWedding,
            invitation_type: 'PDF',
            invitation_pdf_url: data.invitation_pdf_url,
            invitation_pdf_filename: data.invitation_pdf_filename
          });
        }
      } else {
        setInvitationModalFeedback({ text: data.error || 'Error al subir PDF.', type: 'error' });
      }
    } catch (err: any) {
      setInvitationModalFeedback({ text: err.message || 'Error de conexión', type: 'error' });
    } finally {
      setUploadingPdfModal(false);
    }
  };

  const handleDeletePdfInModal = async () => {
    if (!currentWedding || !token) return;
    if (!confirm('¿Deseas eliminar la invitación en PDF y volver al modo de enlace web?')) return;
    try {
      const res = await fetch(`/api/weddings/${currentWedding.id}/invitation-file`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        setInvitationModalFeedback({ text: 'Invitación en PDF eliminada.', type: 'success' });
        setInvitationForm(prev => ({
          ...prev,
          invitation_type: 'LINK',
          invitation_pdf_url: '',
          invitation_pdf_filename: ''
        }));
        if (setCurrentWedding) {
          setCurrentWedding({
            ...currentWedding,
            invitation_type: 'LINK',
            invitation_pdf_url: null,
            invitation_pdf_filename: null
          });
        }
      }
    } catch {}
  };

  const handleSaveInvitationInModal = async () => {
    if (!currentWedding || !token) return;
    setSavingInvitationModal(true);
    setInvitationModalFeedback(null);
    try {
      const res = await fetch(`/api/weddings/${currentWedding.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          invitation_type: invitationForm.invitation_type,
          invitation_url: invitationForm.invitation_url,
          dress_code: invitationForm.dress_code,
          no_children: invitationForm.no_children
        })
      });
      if (res.ok) {
        setInvitationModalFeedback({ text: '¡Configuración de invitación guardada con éxito!', type: 'success' });
        if (setCurrentWedding) {
          setCurrentWedding({
            ...currentWedding,
            invitation_type: invitationForm.invitation_type,
            invitation_url: invitationForm.invitation_url,
            dress_code: invitationForm.dress_code,
            no_children: invitationForm.no_children
          });
        }
        setTimeout(() => {
          setShowInvitationModal(false);
          setInvitationModalFeedback(null);
        }, 1000);
      } else {
        setInvitationModalFeedback({ text: 'No se pudo guardar la configuración.', type: 'error' });
      }
    } catch (err: any) {
      setInvitationModalFeedback({ text: 'Error de conexión', type: 'error' });
    } finally {
      setSavingInvitationModal(false);
    }
  };

  const handleSendBulkWhatsapp = async () => {
    if (!currentWedding || !token) return;
    if (isSendingBlocked) {
      alert('Los envíos de WhatsApp están bloqueados para esta boda (Modo Seguro activo). Desbloquea los envíos en la barra superior antes de enviar.');
      return;
    }
    const pendingGuests = guests.filter(g => g.status === 'Pendiente de confirmar');
    const count = summary.pending || pendingGuests.length;

    if (count === 0) {
      alert('No hay invitados pendientes de confirmar en esta boda.');
      return;
    }

    if (!confirm(`¿Deseas enviar la confirmación de RSVP por WhatsApp a los ${count} invitados pendientes?`)) {
      return;
    }

    setBulkSendingWhatsapp(true);
    setWhatsappBanner(null);

    try {
      const res = await fetch(`/api/weddings/${currentWedding.id}/guests/send-whatsapp-bulk`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ onlyPending: true })
      });
      const data = await res.json();

      if (!res.ok) {
        setWhatsappBanner({ text: data.error || 'Error en envío masivo', type: 'error' });
      } else {
        setWhatsappBanner({ text: data.message, type: 'success' });
        await fetchGuests();
      }
    } catch (err: any) {
      setWhatsappBanner({ text: err.message || 'Error de conexión', type: 'error' });
    } finally {
      setBulkSendingWhatsapp(false);
    }
  };

  const overcapacityTables =
    eventTarget === 'principal'
      ? tables.filter((t: any) => typeof t.used_seats === 'number' && typeof t.capacity === 'number' && t.used_seats > t.capacity)
      : [];

  return (
    <div className="space-y-6">
      {overcapacityTables.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/90 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xs">
          <div className="flex items-start gap-2.5 text-xs text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                Sobrecupo detectado en {overcapacityTables.length} {overcapacityTables.length === 1 ? 'mesa' : 'mesas'}
              </p>
              <p className="text-[11px] text-amber-800 mt-0.5">
                Haz clic en una mesa para revisar sus invitados asignados o usa <strong>Restaurar Final</strong> si hubo un cambio accidental.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {overcapacityTables.map((t: any) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTableFilter(t.id)}
                className="px-2.5 py-1 rounded-full bg-white border border-amber-300 text-amber-950 text-[11px] font-semibold hover:bg-amber-100 transition cursor-pointer"
              >
                {t.name}: {t.used_seats}/{t.capacity}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Top Header & Metrics */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] uppercase tracking-[0.2em] font-semibold text-[#8A7E72]">
            {weddingDayMode ? 'Modo Día de la Boda · Recepción' : 'Lista de Invitados & Cortesía'}
          </span>
          <h2 className="font-novios text-3xl sm:text-4xl text-[#4E3841] mt-1 tracking-tight">
            {weddingDayMode ? 'Recepción de Invitados' : 'Invitados y Confirmaciones'}
          </h2>
          <p className="text-xs sm:text-sm text-[#8A7E72] mt-1.5 font-light">
            {weddingDayMode
              ? 'Vista rápida para puerta: quién es, su mesa, si viene acompañado y observaciones.'
              : 'Gestión unificada de asistencia, pases y asignación de mesas.'}
          </p>
        </div>

        {weddingDayMode && user?.role !== 'NOVIOS' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowQrScanner(true)}
              className="w-full md:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#8F606A] hover:bg-[#7B505A] text-white text-sm font-semibold rounded-2xl shadow-sm transition cursor-pointer"
            >
              <QrCode className="w-4 h-4 text-[#E3B7AF]" />
              <span>Escanear QR en Puerta</span>
            </button>
          </div>
        )}

        {!weddingDayMode && (
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {/* Menú Desplegable Unificado: Herramientas y Opciones */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowDownloadsMenu(!showDownloadsMenu)}
              className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-white hover:bg-[#FAF7F6] text-[#4E3841] text-xs font-medium rounded-full transition border border-[#ECE2E4] shadow-2xs cursor-pointer focus:outline-none"
              title="Descargas, importación de Excel, configuración de invitaciones y opciones"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#786C68]" />
              <span>Herramientas</span>
              <span className="text-[10px] text-[#786C68]">▾</span>
            </button>

            {showDownloadsMenu && (
              <div
                className="absolute right-0 mt-2 w-72 sm:w-80 bg-white rounded-2xl shadow-xl border border-[#ECE2E4] py-2 z-40 animate-in fade-in zoom-in-95"
                onMouseLeave={() => setShowDownloadsMenu(false)}
              >
                {/* Sección 1: Archivos y Listas */}
                <div className="px-4 py-1.5 text-[10px] uppercase font-bold tracking-widest text-[#8A7E72]">
                  Archivos y Listas
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowDownloadsMenu(false);
                    handleDownloadAttendanceTablesExcel();
                  }}
                  className="w-full text-left px-4 py-2 text-xs text-[#4E3841] hover:bg-[#FAF7F6] flex items-center space-x-2.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-[#C48B81] shrink-0" />
                  <div>
                    <div className="font-semibold text-[#4E3841]">Asistencia y Mesas (Excel)</div>
                    <div className="text-[10px] text-[#786C68]">Confirmados en orden A-Z con mesa</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowDownloadsMenu(false);
                    handleExportGuestList();
                  }}
                  className="w-full text-left px-4 py-2 text-xs text-[#4E3841] hover:bg-[#FAF7F6] flex items-center space-x-2.5 cursor-pointer border-t border-[#F5EFEB]"
                >
                  <Download className="w-4 h-4 text-[#786C68] shrink-0" />
                  <div>
                    <div className="font-semibold text-[#4E3841]">Lista Completa (.xlsx)</div>
                    <div className="text-[10px] text-[#786C68]">Todos los invitados y estatus</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowDownloadsMenu(false);
                    handleDownloadTemplate();
                  }}
                  className="w-full text-left px-4 py-2 text-xs text-[#4E3841] hover:bg-[#FAF7F6] flex items-center space-x-2.5 cursor-pointer border-t border-[#F5EFEB]"
                >
                  <Download className="w-4 h-4 text-[#C48B81] shrink-0" />
                  <div>
                    <div className="font-semibold text-[#4E3841]">Descargar plantilla vacía</div>
                    <div className="text-[10px] text-[#786C68]">Formato oficial para importar</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowDownloadsMenu(false);
                    setShowQrPassesModal(true);
                  }}
                  className="w-full text-left px-4 py-2 text-xs text-[#4E3841] hover:bg-[#FAF7F6] flex items-center space-x-2.5 cursor-pointer border-t border-[#F5EFEB]"
                >
                  <QrCode className="w-4 h-4 text-[#C48B81] shrink-0" />
                  <div>
                    <div className="font-semibold text-[#4E3841]">Pases Digitales QR</div>
                    <div className="text-[10px] text-[#786C68]">Ver, copiar y enviar pases por WhatsApp</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowDownloadsMenu(false);
                    setShowImportModal(true);
                    setImportRows([]);
                    setImportErrors([]);
                  }}
                  className="w-full text-left px-4 py-2 text-xs text-[#4E3841] hover:bg-[#FAF7F6] flex items-center space-x-2.5 cursor-pointer border-t border-[#F5EFEB]"
                >
                  <Upload className="w-4 h-4 text-[#C48B81] shrink-0" />
                  <div>
                    <div className="font-semibold text-[#4E3841]">Importar archivo Excel</div>
                    <div className="text-[10px] text-[#786C68]">Cargar lista desde archivo</div>
                  </div>
                </button>

                {/* Sección 2: Configuración de Difusiones e Invitación */}
                {canSendWhatsApp && (
                  <>
                    <div className="px-4 pt-2.5 pb-1 text-[10px] uppercase font-bold tracking-widest text-[#8A7E72] border-t border-[#F5EFEB] mt-1">
                      Invitación & Difusiones
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowDownloadsMenu(false);
                        setShowInvitationModal(true);
                      }}
                      className="w-full text-left px-4 py-2 text-xs text-[#4E3841] hover:bg-[#FAF7F6] flex items-center space-x-2.5 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4 text-[#C48B81] shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-[#4E3841] flex items-center justify-between">
                          <span>Invitación Formal (PDF/Link)</span>
                          <span className="text-[9px] uppercase font-bold text-[#A86B60] bg-[#F7EDEB] px-1.5 py-0.5 rounded">
                            {currentWedding?.invitation_type === 'PDF' && currentWedding?.invitation_pdf_url
                              ? 'PDF'
                              : currentWedding?.invitation_url
                              ? 'Canva'
                              : 'Subir'}
                          </span>
                        </div>
                        <div className="text-[10px] text-[#786C68]">Enlace o archivo que se adjunta al RSVP</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowDownloadsMenu(false);
                        setShowBroadcastModal(true);
                      }}
                      className="w-full text-left px-4 py-2 text-xs text-[#4E3841] hover:bg-[#FAF7F6] flex items-center space-x-2.5 cursor-pointer border-t border-[#F5EFEB]"
                    >
                      <Clock className="w-4 h-4 text-[#C48B81] shrink-0" />
                      <div>
                        <div className="font-semibold text-[#4E3841]">Programar Recordatorios & Mesas</div>
                        <div className="text-[10px] text-[#786C68]">Difusión 7 días antes y asignación de mesa</div>
                      </div>
                    </button>
                  </>
                )}

                {/* Sección 3: Zona de Administración */}
                {user?.role === 'ADMINISTRADOR' && (
                  <>
                    <div className="px-4 pt-2.5 pb-1 text-[10px] uppercase font-bold tracking-widest text-rose-700/80 border-t border-rose-100 mt-1">
                      Zona de Administración
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowDownloadsMenu(false);
                        setDeleteConfirmWord('');
                        setDeleteAllError('');
                        setShowDeleteAllModal(true);
                      }}
                      className="w-full text-left px-4 py-2 text-xs text-rose-700 hover:bg-rose-50 flex items-center space-x-2.5 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4 text-rose-600 shrink-0" />
                      <div>
                        <div className="font-semibold text-rose-700">Vaciar lista de invitados</div>
                        <div className="text-[10px] text-rose-500">Eliminar todos los invitados permanentemente</div>
                      </div>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Botón de Modo Seguro (Bloqueo de Envíos WhatsApp) — Admin & Coordinadores */}
          {(user?.role === 'ADMINISTRADOR' || user?.role === 'COORDINADOR') && (
            <button
              type="button"
              onClick={handleToggleWhatsappLock}
              disabled={togglingLock}
              className={`inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition border shadow-2xs cursor-pointer focus:outline-none ${
                isSendingBlocked
                  ? 'bg-[#FAF3F0] hover:bg-[#F5EAE6] text-[#A86B60] border-[#ECD9D5]'
                  : 'bg-white hover:bg-[#FAF7F6] text-[#8C767E] hover:text-[#4E3841] border-[#ECE2E4]'
              }`}
              title={
                isSendingBlocked
                  ? 'Envíos y recordatorios pausados por seguridad. Haz clic para activar.'
                  : 'Activar Modo Seguro: Pausar envíos de WhatsApp y recordatorios automáticos.'
              }
            >
              {togglingLock ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : isSendingBlocked ? (
                <ShieldAlert className="w-3.5 h-3.5 text-[#C48B81]" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5 text-[#6B8E6E]" />
              )}
              <span>{isSendingBlocked ? 'Modo Seguro Activo' : 'Pausar Envíos'}</span>
            </button>
          )}

          {/* Botón de Envío Masivo WhatsApp Oficial (Exclusivo Coordinadoras) */}
          {canSendOfficialWhatsApp && (
            <button
              onClick={handleSendBulkWhatsapp}
              disabled={bulkSendingWhatsapp || isSendingBlocked}
              className={`inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition shadow-2xs focus:outline-none ${
                isSendingBlocked
                  ? 'bg-[#FAF7F5] text-[#A39690] cursor-not-allowed border border-[#ECE2E4]'
                  : 'bg-[#8F606A] hover:bg-[#7B505A] text-white cursor-pointer shadow-xs'
              }`}
              title={
                isSendingBlocked
                  ? 'Los envíos de RSVP están pausados en Modo Seguro'
                  : 'Enviar plantilla oficial de WhatsApp RSVP a los invitados pendientes'
              }
            >
              {bulkSendingWhatsapp ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : isSendingBlocked ? (
                <Lock className="w-3.5 h-3.5 text-[#A39690]" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>{bulkSendingWhatsapp ? 'Enviando...' : isSendingBlocked ? 'RSVP Pausado' : 'Enviar RSVP WhatsApp'}</span>
            </button>
          )}

          {/* Estado Informativo para Novios con Coordinación Contratada */}
          {isCoordinationManagedForNovios && (
            <div
              className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-[#FAF7F6] text-[#8C767E] text-xs font-medium rounded-full border border-[#ECE2E4]"
              title="Tu coordinadora de Viva la Bride gestiona el envío oficial de confirmaciones de tu evento"
            >
              <Lock className="w-3.5 h-3.5 text-[#C48B81]" />
              <span>RSVP gestionado por tu Coordinadora</span>
            </div>
          )}

          {/* Estado Informativo para Novios en Planner Virtual (Envíos personales) */}
          {canNoviosSendPersonal && (
            <div
              className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-[#F0FDF4] text-[#166534] text-xs font-medium rounded-full border border-[#BBF7D0]"
              title="Envía tus invitaciones uno por uno desde tu WhatsApp personal con el botón verde de cada invitado"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[#16A34A]" />
              <span>Envíos desde tu WhatsApp Personal</span>
            </div>
          )}

          {/* Botón de información/upgrade para cuentas sin servicio RSVP */}
          {!canSendOfficialWhatsApp && !canNoviosSendPersonal && !isCoordinationManagedForNovios && (
            <button
              type="button"
              onClick={() => setShowLazoInvitationUpgradeModal(true)}
              className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-white hover:bg-[#FAF7F6] text-[#8C767E] hover:text-[#4E3841] text-xs font-medium rounded-full transition border border-[#ECE2E4] shadow-2xs cursor-pointer group"
              title="Servicio de envío de invitaciones y confirmación RSVP con Lazo Studio"
            >
              <Send className="w-3.5 h-3.5 text-[#A39690] group-hover:text-[#C48B81] transition" />
              <span>Enviar invitación</span>
              <Sparkles className="w-3 h-3 text-[#C48B81]" />
            </button>
          )}

          {/* Botón Principal: + Nuevo Invitado */}
          <button
            onClick={handleOpenAdd}
            className="inline-flex items-center space-x-1.5 px-4 py-2 bg-[#8F606A] hover:bg-[#7B505A] text-white text-xs font-medium rounded-full transition shadow-2xs cursor-pointer shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Nuevo Invitado</span>
          </button>
        </div>
        )}
      </div>

      {/* Event Switcher — ONLY rendered when Boda Civil is on a different date than Boda Principal */}
      {isCivilDifferentDay && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-[#FAF7F6] rounded-2xl border border-[#ECE2E4] shadow-2xs">
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => { setEventTarget('principal'); setStatusFilter(weddingDayMode ? 'Confirmado' : ''); setTableFilter(''); setPage(1); }}
              className={`px-4 py-2 rounded-xl text-xs font-serif font-bold transition flex items-center space-x-2 cursor-pointer ${
                eventTarget === 'principal'
                  ? 'bg-[#332C2A] text-white shadow-xs'
                  : 'bg-white text-[#6D5A43] border border-[#ECE2E4] hover:bg-[#F3EDE6]'
              }`}
            >
              <span>Boda Principal</span>
              {principalDate && <span className="text-[10px] opacity-80 font-sans font-normal hidden sm:inline">({principalDate})</span>}
              <span className={`text-[10px] font-sans px-2 py-0.5 rounded-full ${eventTarget === 'principal' ? 'bg-white/20 text-white' : 'bg-[#EFE8DE] text-[#6D5A43]'}`}>
                {principalSummary?.confirmed_places ?? summary.confirmed_places ?? 0} confirmados
              </span>
            </button>

            <button
              type="button"
              onClick={() => { setEventTarget('civil'); setStatusFilter(weddingDayMode ? 'Confirmado' : ''); setTableFilter(''); setPage(1); }}
              className={`px-4 py-2 rounded-xl text-xs font-serif font-bold transition flex items-center space-x-2 cursor-pointer ${
                eventTarget === 'civil'
                  ? 'bg-[#8F606A] text-white shadow-xs'
                  : 'bg-white text-[#6D5A43] border border-[#ECE2E4] hover:bg-[#F3EDE6]'
              }`}
            >
              <span>Boda Civil</span>
              {civilDate && <span className="text-[10px] opacity-80 font-sans font-normal hidden sm:inline">({civilDate})</span>}
              <span className={`text-[10px] font-sans px-2 py-0.5 rounded-full ${eventTarget === 'civil' ? 'bg-white/20 text-white' : 'bg-[#EFE8DE] text-[#6D5A43]'}`}>
                {civilSummary?.confirmed_places ?? 0} confirmados
              </span>
            </button>
          </div>

          <div className="hidden sm:flex text-[11px] text-[#8C7A75] font-serif italic items-center space-x-1.5">
            <span className="w-2 h-2 rounded-full bg-[#C48B81] inline-block" />
            <span>
              {eventTarget === 'civil'
                ? `Lista de invitados y confirmaciones para la Boda Civil (${civilDate || 'Fecha independiente'})`
                : `Lista de invitados y confirmaciones para la Boda Principal (${principalDate || 'Evento principal'})`}
            </span>
          </div>
        </div>
      )}

      {/* WhatsApp Feedback Banner */}
      {whatsappBanner && (
        <div
          className={`p-3.5 rounded-2xl border flex items-center justify-between text-xs font-medium animate-fadeIn ${
            whatsappBanner.type === 'success'
              ? 'bg-[#E5EDE6] text-[#384C3A] border-[#D5E2D7]'
              : 'bg-[#F7EDEB] text-[#A86B60] border-[#ECD9D5]'
          }`}
        >
          <div className="flex items-center space-x-2">
            {whatsappBanner.type === 'success' ? (
              <Check className="w-4 h-4 text-[#384C3A] shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-[#A86B60] shrink-0" />
            )}
            <span>{whatsappBanner.text}</span>
          </div>
          <button
            onClick={() => setWhatsappBanner(null)}
            className="text-stone-400 hover:text-stone-600 font-bold ml-4"
          >
            ✕
          </button>
        </div>
      )}

      {/* Summary KPI Strip — Tarjetas clicables que funcionan como filtro único (ocultas en Modo Día de la Boda) */}
      {!weddingDayMode && (
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
        <div
          onClick={() => { setStatusFilter(''); setTableFilter(''); setPage(1); }}
          className={`rounded-2xl p-4 sm:p-5 border cursor-pointer transition-all select-none ${
            statusFilter === '' && tableFilter === ''
              ? 'bg-white border-[#E5D5CE] shadow-sm'
              : 'bg-[#FAF7F6] border-[#ECE2E4] hover:bg-white/70'
          }`}
          title="Ver todos los invitados"
        >
          <div className="flex items-center justify-between">
            <div className="text-[10px] uppercase tracking-[0.16em] font-semibold text-[#8A7E72]">
              {isCivilDifferentDay && eventTarget === 'civil' ? 'Total Civil' : 'Total Invitados'}
            </div>
            {statusFilter === '' && tableFilter === '' && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#C48B81]" />
            )}
          </div>
          <div className="font-novios text-3xl text-[#4E3841] mt-1 tracking-tight">{summary.total_places_all}</div>
          <div className="text-[11px] text-[#8A7E72] mt-1 font-light">
            Personas en lista
          </div>
        </div>

        <div
          onClick={() => { setStatusFilter('Confirmado'); setTableFilter(''); setPage(1); }}
          className={`rounded-2xl p-4 sm:p-5 border cursor-pointer transition-all select-none ${
            statusFilter === 'Confirmado'
              ? 'bg-white border-[#CCDACC] shadow-sm'
              : 'bg-[#FAF7F6] border-[#ECE2E4] hover:bg-white/70'
          }`}
          title="Filtrar solo Confirmados"
        >
          <div className="flex items-center justify-between">
            <div className="text-[10px] uppercase tracking-[0.16em] font-semibold text-[#577355]">
              {isCivilDifferentDay && eventTarget === 'civil' ? 'Confirmados Civil' : 'Confirmados'}
            </div>
            {statusFilter === 'Confirmado' && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#577355]" />
            )}
          </div>
          <div className="font-novios text-3xl text-[#455C44] mt-1 tracking-tight">{summary.confirmed_places}</div>
          <div className="text-[11px] text-[#577355] mt-1 font-light">
            Asistencia confirmada
          </div>
        </div>

        <div
          onClick={() => { setStatusFilter('Pendiente de confirmar'); setTableFilter(''); setPage(1); }}
          className={`rounded-2xl p-4 sm:p-5 border cursor-pointer transition-all select-none ${
            statusFilter === 'Pendiente de confirmar'
              ? 'bg-white border-[#E5D5CE] shadow-sm'
              : 'bg-[#FAF7F6] border-[#ECE2E4] hover:bg-white/70'
          }`}
          title="Filtrar solo Pendientes de confirmar"
        >
          <div className="flex items-center justify-between">
            <div className="text-[10px] uppercase tracking-[0.16em] font-semibold text-[#8A7E72]">
              {isCivilDifferentDay && eventTarget === 'civil' ? 'Pendientes Civil' : 'Pendientes'}
            </div>
            {statusFilter === 'Pendiente de confirmar' && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#C48B81]" />
            )}
          </div>
          <div className="font-novios text-3xl text-[#4E3841] mt-1 tracking-tight">{summary.pending_places ?? summary.pending}</div>
          <div className="text-[11px] text-[#8A7E72] mt-1 font-light">Por confirmar</div>
        </div>

        <div
          onClick={() => { setStatusFilter('No asistirá'); setTableFilter(''); setPage(1); }}
          className={`rounded-2xl p-4 sm:p-5 border cursor-pointer transition-all select-none ${
            statusFilter === 'No asistirá'
              ? 'bg-white border-[#E5D5CE] shadow-sm'
              : 'bg-[#FAF7F6] border-[#ECE2E4] hover:bg-white/70'
          }`}
          title="Filtrar quienes No asistirán"
        >
          <div className="flex items-center justify-between">
            <div className="text-[10px] uppercase tracking-[0.16em] font-semibold text-[#A86B60]">
              {isCivilDifferentDay && eventTarget === 'civil' ? 'No asistirán Civil' : 'No asistirán'}
            </div>
            {statusFilter === 'No asistirá' && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#A86B60]" />
            )}
          </div>
          <div className="font-novios text-3xl text-[#A86B60] mt-1 tracking-tight">{summary.declined_places ?? summary.declined}</div>
          <div className="text-[11px] text-[#A86B60] mt-1 font-light">Declinados</div>
        </div>

        <div className="rounded-2xl p-4 sm:p-5 border border-[#ECE2E4] bg-[#FAF7F6] col-span-2 sm:col-span-1">
          <div className="text-[10px] uppercase tracking-[0.16em] font-semibold text-[#8A7E72]">
            {isCivilDifferentDay && eventTarget === 'civil' ? 'Avance Civil' : 'Avance RSVP'}
          </div>
          <div className="font-novios text-3xl text-[#4E3841] mt-1 tracking-tight">
            {summary.total_places_all > 0 ? Math.round((summary.confirmed_places / summary.total_places_all) * 100) : 0}%
          </div>
          <div className="text-[11px] text-[#8A7E72] mt-1 font-light">Tasa de respuesta</div>
        </div>
      </div>
      )}

      {/* Filters, Search & Sort Bar */}
      <div className="flex flex-col lg:flex-row items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-[#ECE2E4] shadow-2xs">
        <div className="relative flex-1 w-full lg:max-w-md">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8A7E72]" />
          <input
            type="text"
            placeholder={weddingDayMode ? 'Buscar invitado por nombre o apellido...' : 'Buscar por nombre, apellido o teléfono...'}
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-9 py-2 text-sm sm:text-xs border border-[#ECE2E4] rounded-full bg-[#FAF7F6]/60 focus:bg-white text-[#4E3841] placeholder:text-[#8A7E72]/70 focus:outline-none focus:border-[#C48B81] transition"
          />
          {search && (
            <button
              type="button"
              onClick={() => { setSearch(''); setPage(1); }}
              aria-label="Limpiar búsqueda"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#8A7E72] hover:text-[#4E3841] hover:bg-[#F2E8EA]/70 transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          {weddingDayMode && (
            <>
              <div className="inline-flex items-center p-0.5 bg-[#FAF7F6] rounded-full border border-[#ECE2E4]">
                <button
                  type="button"
                  onClick={() => { setStatusFilter('Confirmado'); setPage(1); }}
                  className={`px-3 py-1 rounded-full text-[11px] font-medium transition cursor-pointer ${
                    statusFilter === 'Confirmado' ? 'bg-[#384C3A] text-white' : 'text-[#6E605C] hover:text-[#4E3841]'
                  }`}
                >
                  Confirmados ({summary.confirmed_places})
                </button>
                <button
                  type="button"
                  onClick={() => { setStatusFilter(''); setPage(1); }}
                  className={`px-3 py-1 rounded-full text-[11px] font-medium transition cursor-pointer ${
                    statusFilter === '' ? 'bg-[#8F606A] text-white' : 'text-[#6E605C] hover:text-[#4E3841]'
                  }`}
                >
                  Todos
                </button>
              </div>
              <div className="inline-flex items-center p-0.5 bg-[#FAF7F6] rounded-full border border-[#ECE2E4]">
                <button
                  type="button"
                  onClick={() => setCheckinFilter('all')}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition cursor-pointer ${
                    checkinFilter === 'all' ? 'bg-[#8F606A] text-white' : 'text-[#6E605C] hover:text-[#4E3841]'
                  }`}
                >
                  Todos
                </button>
                <button
                  type="button"
                  onClick={() => setCheckinFilter('pending')}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition cursor-pointer ${
                    checkinFilter === 'pending' ? 'bg-[#8F606A] text-white' : 'text-[#6E605C] hover:text-[#4E3841]'
                  }`}
                >
                  Por llegar
                </button>
                <button
                  type="button"
                  onClick={() => setCheckinFilter('arrived')}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition cursor-pointer ${
                    checkinFilter === 'arrived' ? 'bg-[#384C3A] text-white' : 'text-[#6E605C] hover:text-[#4E3841]'
                  }`}
                >
                  ✓ En salón ({Object.keys(checkedInIds).length})
                </button>
              </div>
            </>
          )}
          {/* Sort By Selector: Alphabetical */}
          <div className="inline-flex items-center space-x-1.5 bg-[#FAF7F6] px-3.5 py-1 rounded-full border border-[#ECE2E4]">
            <span className="text-[11px] font-medium text-[#8A7E72] whitespace-nowrap">Ordenar:</span>
            <select
              value={sortBy}
              onChange={e => { setSortBy(e.target.value as any); setPage(1); }}
              className="py-1 text-xs font-medium bg-transparent text-[#4E3841] focus:outline-none cursor-pointer"
            >
              <option value="alpha_asc">Nombre (A → Z)</option>
              <option value="alpha_desc">Nombre (Z → A)</option>
              <option value="lastname_asc">Apellido (A → Z)</option>
              <option value="lastname_desc">Apellido (Z → A)</option>
            </select>
          </div>

          <div className="inline-flex items-center space-x-1.5 bg-[#FAF7F6] px-3.5 py-1 rounded-full border border-[#ECE2E4]">
            <span className="text-[11px] font-medium text-[#8A7E72] whitespace-nowrap">Mesa:</span>
            <select
              value={tableFilter}
              onChange={e => { setTableFilter(e.target.value); setPage(1); }}
              className="py-1 text-xs font-medium bg-transparent text-[#4E3841] focus:outline-none cursor-pointer"
            >
              <option value="">Todas</option>
              <option value="assigned">Con Mesa Asignada</option>
              <option value="unassigned">Sin Mesa Asignada</option>
              {tables.map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Main List/Table Container */}
      <div className="bg-white rounded-2xl overflow-hidden border border-[#ECE2E4] shadow-2xs">
        {/* Vista optimizada para celular en Modo Día de la Boda (tarjetas sin scroll horizontal) */}
        {weddingDayMode && (
          <div className="md:hidden divide-y divide-[#FAF8F5]">
            {loading ? (
              <div className="py-10 text-center text-[#8A7E72] text-xs font-light">
                Cargando invitados...
              </div>
            ) : (() => {
              const mobileGuests = guests.filter(g => {
                if (checkinFilter === 'arrived') return Boolean(checkedInIds[g.id]);
                if (checkinFilter === 'pending') return !checkedInIds[g.id];
                return true;
              });
              if (mobileGuests.length === 0) {
                return (
                  <div className="py-10 text-center text-[#8A7E72] text-xs font-light">
                    No se encontraron invitados con los filtros actuales.
                  </div>
                );
              }
              return mobileGuests.map(guest => {
                const isArrived = Boolean(checkedInIds[guest.id]);
                const isCivil = isCivilDifferentDay && eventTarget === 'civil';
                const currentStatus = isCivil ? (guest.status_civil || 'Pendiente de confirmar') : guest.status;
                const confirmedPlaces = isCivil ? guest.confirmed_places_civil : guest.confirmed_places;
                const totalPlaces = confirmedPlaces && confirmedPlaces > 0 ? confirmedPlaces : 1 + (guest.companion_count || 0);
                const extraPeople = Math.max(0, totalPlaces - 1);
                const tableLabel = isCivil
                  ? 'Ceremonia Civil'
                  : currentStatus === 'No asistirá'
                  ? 'Liberada'
                  : guest.table_id
                  ? (guest.table_name || tables.find(t => t.id === guest.table_id)?.name || 'Mesa asignada')
                  : '';
                const hasDietary = Boolean(guest.dietary_requirements && guest.dietary_requirements !== 'Ninguna');

                return (
                  <div
                    key={guest.id}
                    className={`p-4 space-y-2.5 transition ${isArrived ? 'bg-[#F3F8F4]/90' : 'bg-white'}`}
                  >
                    {/* Fila 1: Nombre + Botón Llegó */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className={`font-semibold text-[15px] leading-snug ${isArrived ? 'text-[#384C3A]' : 'text-[#4E3841]'}`}>
                          {guest.first_name} {guest.last_name}
                        </p>
                        {statusFilter === '' && currentStatus !== 'Confirmado' && (
                          <span className={`inline-block mt-1 text-[10px] font-medium px-2 py-0.5 rounded-full border ${
                            currentStatus === 'No asistirá'
                              ? 'bg-[#FAF4F3] text-[#9B6158] border-[#EEDAD6]'
                              : 'bg-[#FAF7F6] text-[#8C767E] border-[#ECE2E4]'
                          }`}>
                            {currentStatus === 'Pendiente de confirmar' ? 'Pendiente' : currentStatus}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleCheckIn(guest.id)}
                        className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-full text-xs font-semibold transition cursor-pointer shrink-0 ${
                          isArrived
                            ? 'bg-[#384C3A] text-white shadow-2xs'
                            : 'bg-[#FAF7F6] active:bg-[#F2E8EA] text-[#4E3841] border border-[#E5DCD5]'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{isArrived ? 'En salón' : 'Llegó'}</span>
                      </button>
                    </div>

                    {/* Fila 2: Mesa + Acompañantes */}
                    <div className="flex flex-wrap items-center gap-2">
                      {isCivil ? (
                        <span className="text-xs text-[#8A7E72] italic">Ceremonia Civil</span>
                      ) : currentStatus === 'No asistirá' ? (
                        <span className="text-xs text-[#9B6158] italic">Liberada</span>
                      ) : tableLabel ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold bg-[#FAF4F0] text-[#70443D] border border-[#E6D2CB]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#C48B81]" />
                          <span>{tableLabel}</span>
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-xl text-xs bg-[#FAF7F6] text-[#8A7E72] italic border border-[#ECE2E4]">
                          Sin mesa
                        </span>
                      )}

                      {extraPeople > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-[#E5EDE6] text-[#354B38] border border-[#D0DDD1]">
                          <span>Con +{extraPeople} {extraPeople === 1 ? 'acomp.' : 'acomps.'}</span>
                          <span className="text-[11px] opacity-75">({totalPlaces}p)</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-[#FAF7F6] text-[#8C767E] border border-[#ECE2E4]">
                          Solo (1 pase)
                        </span>
                      )}
                    </div>

                    {/* Fila 3: Observaciones / Restricciones */}
                    {(guest.observations || hasDietary) && (
                      <div className="text-xs text-[#5E524E] bg-[#FAF7F6]/80 rounded-xl px-3 py-2 border border-[#ECE2E4] space-y-1">
                        {guest.observations && <p className="leading-snug">{guest.observations}</p>}
                        {hasDietary && (
                          <span className="inline-block text-[11px] font-semibold text-[#8A6D5E]">
                            Restricción: {guest.dietary_requirements}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              });
            })()}
          </div>
        )}

        <div className={`overflow-x-auto ${weddingDayMode ? 'hidden md:block' : ''}`}>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FAF7F6] border-b border-[#ECE2E4] text-[11px] font-semibold uppercase tracking-wider text-[#8A7E72]">
                <th
                  onClick={() => {
                    setSortBy(sortBy === 'alpha_asc' ? 'alpha_desc' : 'alpha_asc');
                    setPage(1);
                  }}
                  className="py-3.5 px-4 whitespace-nowrap cursor-pointer hover:text-[#4E3841] select-none transition"
                  title="Haz clic para ordenar alfabéticamente"
                >
                  {weddingDayMode ? 'INVITADO' : 'NOMBRE Y APELLIDO'} {sortBy === 'alpha_asc' ? '↑' : sortBy === 'alpha_desc' ? '↓' : '↕'}
                </th>
                {weddingDayMode ? (
                  <>
                    <th className="py-3.5 px-4 whitespace-nowrap">MESA</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">ACOMPAÑANTES</th>
                    <th className="py-3.5 px-4">OBSERVACIONES</th>
                    <th className="py-3.5 px-4 text-center whitespace-nowrap">LLEGADA</th>
                  </>
                ) : (
                  <>
                    <th className="py-3.5 px-4 whitespace-nowrap min-w-[175px]">WHATSAPP</th>
                    <th className="py-3.5 px-4 text-center whitespace-nowrap">PASES</th>
                    <th className="py-3.5 px-4 whitespace-nowrap w-[150px]">
                      {isCivilDifferentDay && eventTarget === 'civil' ? 'ESTATUS CIVIL' : 'ESTATUS'}
                    </th>
                    {canShowWhatsappColumn && (
                      <th className="py-3.5 px-4 text-center whitespace-nowrap">
                        {isCoordinationManagedForNovios ? 'RSVP COORDINACIÓN' : 'RSVP WHATSAPP'}
                      </th>
                    )}
                    <th className="py-3.5 px-4 whitespace-nowrap">MESA</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">OBSERVACIONES</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FAF8F5]">
              {loading ? (
                <tr>
                  <td colSpan={weddingDayMode ? 5 : canShowWhatsappColumn ? 7 : 6} className="py-12 text-center text-[#8A7E72] text-xs font-light">
                    Cargando invitados...
                  </td>
                </tr>
              ) : guests.length === 0 ? (
                <tr>
                  <td colSpan={weddingDayMode ? 5 : canShowWhatsappColumn ? 7 : 6} className="py-12 text-center text-[#8A7E72] text-xs font-light">
                    No se encontraron invitados con los filtros actuales.
                  </td>
                </tr>
              ) : weddingDayMode ? (
                guests
                  .filter(g => {
                    if (checkinFilter === 'arrived') return Boolean(checkedInIds[g.id]);
                    if (checkinFilter === 'pending') return !checkedInIds[g.id];
                    return true;
                  })
                  .map(guest => {
                  const isArrived = Boolean(checkedInIds[guest.id]);
                  const isCivil = isCivilDifferentDay && eventTarget === 'civil';
                  const currentStatus = isCivil ? (guest.status_civil || 'Pendiente de confirmar') : guest.status;
                  const confirmedPlaces = isCivil ? guest.confirmed_places_civil : guest.confirmed_places;
                  const totalPlaces = confirmedPlaces && confirmedPlaces > 0 ? confirmedPlaces : 1 + (guest.companion_count || 0);
                  const extraPeople = Math.max(0, totalPlaces - 1);
                  const tableLabel = isCivil
                    ? 'Ceremonia Civil'
                    : currentStatus === 'No asistirá'
                    ? 'Liberada'
                    : guest.table_id
                    ? (guest.table_name || tables.find(t => t.id === guest.table_id)?.name || 'Mesa asignada')
                    : '';
                  const hasDietary = Boolean(guest.dietary_requirements && guest.dietary_requirements !== 'Ninguna');

                  return (
                    <tr key={guest.id} className={`transition ${isArrived ? 'bg-[#F3F8F4]/80' : 'hover:bg-[#FAF7F6]/70'}`}>
                      {/* 1. Quién es */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className={`font-medium text-[15px] ${isArrived ? 'text-[#384C3A]' : 'text-[#4E3841]'}`}>
                            {guest.first_name} {guest.last_name}
                          </span>
                          {statusFilter === '' && currentStatus !== 'Confirmado' && (
                            <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${
                              currentStatus === 'No asistirá'
                                ? 'bg-[#FAF4F3] text-[#9B6158] border-[#EEDAD6]'
                                : 'bg-[#FAF7F6] text-[#8C767E] border-[#ECE2E4]'
                            }`}>
                              {currentStatus === 'Pendiente de confirmar' ? 'Pendiente' : currentStatus}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 2. Qué mesa tiene */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        {isCivil ? (
                          <span className="text-xs text-[#8A7E72] italic">Ceremonia Civil</span>
                        ) : currentStatus === 'No asistirá' ? (
                          <span className="text-xs text-[#9B6158] italic">Liberada</span>
                        ) : tableLabel ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#FAF4F0] text-[#70443D] border border-[#E6D2CB]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#C48B81]" />
                            <span>{tableLabel}</span>
                          </span>
                        ) : (
                          <span className="text-xs text-[#8A7E72] italic">Sin mesa</span>
                        )}
                      </td>

                      {/* 3. Si va con gente */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        {extraPeople > 0 ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[#E5EDE6] text-[#354B38] border border-[#D0DDD1]">
                            <span>Con +{extraPeople} {extraPeople === 1 ? 'acompañante' : 'acompañantes'}</span>
                            <span className="text-[11px] opacity-75">({totalPlaces} pases)</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-[#FAF7F6] text-[#8C767E] border border-[#ECE2E4]">
                            Solo (1 pase)
                          </span>
                        )}
                      </td>

                      {/* 4. Observaciones (texto completo legible) */}
                      <td className="py-4 px-4 text-xs text-[#5E524E] leading-relaxed min-w-[220px]">
                        {guest.observations || hasDietary ? (
                          <div className="space-y-1">
                            {guest.observations && <p className="whitespace-normal">{guest.observations}</p>}
                            {hasDietary && (
                              <span className="inline-block text-[11px] font-semibold text-[#8A6D5E] bg-[#FAF4F0] px-2 py-0.5 rounded-md border border-[#ECE2E4]">
                                Restricción: {guest.dietary_requirements}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#D2C4B4] italic">—</span>
                        )}
                      </td>

                      {/* 5. Check-in en puerta */}
                      <td className="py-4 px-4 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleCheckIn(guest.id)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                            isArrived
                              ? 'bg-[#384C3A] text-white shadow-2xs'
                              : 'bg-white hover:bg-[#FAF7F6] text-[#6E605C] border border-[#E5DCD5]'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{isArrived ? 'En salón' : 'Llegó'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                guests.map(guest => (
                  <tr
                    key={guest.id}
                    className="hover:bg-[#FAF7F6]/60 transition group"
                  >
                    {/* Clickable name opens fast edit — Single line */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div
                        onClick={() => handleOpenEdit(guest)}
                        className="cursor-pointer font-medium text-sm text-[#4E3841] group-hover:text-[#C48B81] inline-flex items-center space-x-2 whitespace-nowrap transition"
                        title="Clic para editar invitado"
                      >
                        <span className="whitespace-nowrap">
                          {guest.first_name} {guest.last_name}
                        </span>
                        <Edit2 className="w-3 h-3 text-[#C7B6A6] opacity-0 group-hover:opacity-100 group-hover:text-[#C48B81] transition shrink-0" />
                      </div>
                    </td>

                    {/* WhatsApp — Single line with 1-click personalized link & copy number */}
                    <td className="py-3.5 px-4 whitespace-nowrap min-w-[220px]">
                      {guest.phone ? (
                        <div className="inline-flex items-center space-x-2">
                          <a
                            href={(() => {
                              let cleaned = guest.phone.replace(/\D/g, '');
                              if (cleaned.length === 10) cleaned = '52' + cleaned;
                              if (cleaned.length === 13 && cleaned.startsWith('521')) cleaned = '52' + cleaned.slice(3);
                              const text = `Hola ${guest.first_name}! Nos emociona mucho celebrar ${getEventPhraseClient()} contigo. ¿Nos confirmas tu asistencia? (Tienes ${1 + guest.companion_count} ${1 + guest.companion_count === 1 ? 'pase reservado' : 'pases reservados'}).`;
                              return `https://wa.me/${cleaned}?text=${encodeURIComponent(text)}`;
                            })()}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 rounded-full bg-[#E4ECE5] hover:bg-[#CCDACC] text-[#354B38] transition shadow-2xs shrink-0"
                            title="Enviar mensaje personalizado por WhatsApp (1 clic)"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </a>
                          <span className="font-mono text-xs text-[#5A524C]">{guest.phone}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyPhone(guest.id, guest.phone)}
                            className={`p-1.5 rounded-full transition shrink-0 cursor-pointer ${
                              copiedPhoneId === guest.id
                                ? 'bg-[#E4ECE5] text-[#354B38]'
                                : 'bg-[#FAF7F6] hover:bg-[#F2E8EA] text-[#8A7E72] hover:text-[#4E3841] border border-[#ECE2E4]'
                            }`}
                            title={copiedPhoneId === guest.id ? 'Número copiado' : 'Copiar número'}
                          >
                            {copiedPhoneId === guest.id ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {guest.pass_token && (
                            <button
                              type="button"
                              onClick={() => handleCopyPassLink(guest)}
                              className={`p-1.5 rounded-full transition shrink-0 cursor-pointer ${
                                copiedPassId === guest.id
                                  ? 'bg-[#E4ECE5] text-[#354B38]'
                                  : 'bg-[#FDF6F4] hover:bg-[#F5E4DF] text-[#A66B61] border border-[#EBD6D0]'
                              }`}
                              title={copiedPassId === guest.id ? 'Enlace del Pase QR copiado' : 'Copiar enlace del Pase QR'}
                            >
                              {copiedPassId === guest.id ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <QrCode className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-[#8A7E72] italic font-light">Sin teléfono</span>
                      )}
                    </td>

                    {/* Companion count — Clear passes display */}
                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <div className="inline-flex flex-col items-center">
                        <div className="inline-flex items-center space-x-1.5 whitespace-nowrap">
                          <span className="font-medium text-xs text-[#4E3841] bg-[#FAF7F6] px-2.5 py-0.5 rounded-full border border-[#ECE2E4]">
                            {1 + guest.companion_count} {1 + guest.companion_count === 1 ? 'pase' : 'pases'}
                          </span>
                          {guest.companion_count > 0 && (
                            <span className="text-[11px] text-[#8A7E72] font-light whitespace-nowrap">
                              (+{guest.companion_count})
                            </span>
                          )}
                        </div>
                        {isCivilDifferentDay && eventTarget === 'civil' ? (
                          guest.confirmed_places_civil ? (
                            <span className="text-[10px] font-medium text-[#82524D] bg-[#EFE2DF] px-2 py-0.5 rounded-full mt-1">
                              ✓ {guest.confirmed_places_civil} civil
                            </span>
                          ) : null
                        ) : (
                          guest.confirmed_places ? (
                            <span className="text-[10px] font-medium text-[#354B38] bg-[#E4ECE5] px-2 py-0.5 rounded-full mt-1">
                              ✓ {guest.confirmed_places} confirmados
                            </span>
                          ) : null
                        )}
                      </div>
                    </td>

                    {/* Inline Estatus Dropdown & Dietary / Bot State badge */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex flex-col space-y-1">
                        <select
                          value={isCivilDifferentDay && eventTarget === 'civil' ? (guest.status_civil || 'Pendiente de confirmar') : guest.status}
                          onChange={e => handleInlineStatusChange(guest, e.target.value as any)}
                          className={`w-36 text-xs font-medium rounded-full px-3 py-1.5 border transition focus:outline-none cursor-pointer ${
                            (isCivilDifferentDay && eventTarget === 'civil' ? guest.status_civil : guest.status) === 'Confirmado'
                              ? 'bg-[#E5EDE6] text-[#384C3A] border-[#D0DDD1]'
                              : (isCivilDifferentDay && eventTarget === 'civil' ? guest.status_civil : guest.status) === 'No asistirá'
                              ? 'bg-[#FAF4F3] text-[#9B6158] border-[#EEDAD6]'
                              : 'bg-[#FAF7F6] text-[#8C767E] border-[#ECE2E4]'
                          }`}
                        >
                          <option value="Pendiente de confirmar">Pendiente</option>
                          <option value="Confirmado">Confirmado</option>
                          <option value="No asistirá">No asistirá</option>
                        </select>

                        {guest.dietary_requirements && guest.dietary_requirements !== 'Ninguna' && (
                          <span className="text-[10px] font-semibold text-[#8A6D5E] bg-[#FAF4F0] px-2 py-0.5 rounded-md border border-[#ECE2E4] truncate max-w-[144px]" title={guest.dietary_requirements}>
                            Restricción: {guest.dietary_requirements}
                          </span>
                        )}
                        {guest.rsvp_step === 'COMPLETED' && (
                          <span className="text-[10px] font-semibold text-[#A86B60] bg-[#F7EDEB] px-2 py-0.5 rounded-md border border-[#ECD9D5] truncate max-w-[144px]">
                            Bot: Completado
                          </span>
                        )}
                      </div>
                    </td>

                    {/* RSVP WhatsApp Action & Status */}
                    {canShowWhatsappColumn && (
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        {isCoordinationManagedForNovios ? (
                          // MODO NOVIOS CON COORDINACIÓN: Solo lectura informativa, sin disparadores
                          guest.whatsapp_status === 'ENVIADO' ? (
                            <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 rounded-lg border border-emerald-200" title={`Enviado por tu coordinadora ${guest.last_whatsapp_sent_at ? `el ${new Date(guest.last_whatsapp_sent_at).toLocaleDateString()}` : ''}`}>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Enviado por Coordinación</span>
                            </span>
                          ) : guest.whatsapp_status === 'ERROR' ? (
                            <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 text-[11px] font-semibold text-amber-800 bg-amber-50 rounded-lg border border-amber-200" title="Pendiente de revisión por tu coordinadora">
                              <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                              <span>Revisión por Coordinadora</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 text-[11px] font-medium text-stone-500 bg-stone-100 rounded-lg border border-stone-200" title="Tu coordinadora se encarga de este envío oficial">
                              <Lock className="w-3 h-3 text-stone-400" />
                              <span>A cargo de Coordinadora</span>
                            </span>
                          )
                        ) : canNoviosSendPersonal ? (
                          // MODO NOVIOS EN PLANNER VIRTUAL: Envío directo desde su WhatsApp Personal
                          guest.whatsapp_status === 'ENVIADO' ? (
                            <div className="inline-flex items-center space-x-1.5">
                              <span className="inline-flex items-center space-x-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 rounded-lg border border-emerald-200">
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span>Enviado</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => handleSendPersonalWhatsapp(guest)}
                                className="p-1 text-[#786C68] hover:text-[#25D366] transition cursor-pointer"
                                title={`Reenviar desde tu WhatsApp personal (Último envío: ${guest.last_whatsapp_sent_at ? new Date(guest.last_whatsapp_sent_at).toLocaleDateString() : 'hoy'})`}
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleSendPersonalWhatsapp(guest)}
                              className="inline-flex items-center space-x-1.5 px-2.5 py-1 text-[11px] font-semibold text-white bg-[#25D366] hover:bg-[#1EBE5D] rounded-lg transition shadow-2xs cursor-pointer"
                              title="Abrir tu WhatsApp personal para enviar la invitación"
                            >
                              <MessageSquare className="w-3.5 h-3.5 text-white" />
                              <span>Enviar WhatsApp</span>
                            </button>
                          )
                        ) : (
                          // MODO COORDINADORAS (ADMIN / COORDINADOR): Envíos oficiales vía Cloud API
                          sendingWhatsappIds[guest.id] ? (
                            <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 text-[11px] font-semibold text-[#A86B60] bg-[#F7EDEB] rounded-lg border border-[#ECD9D5]">
                              <Loader2 className="w-3 h-3 animate-spin text-[#C48B81]" />
                              <span>Enviando...</span>
                            </span>
                          ) : guest.whatsapp_status === 'ENVIADO' ? (
                            <div className="inline-flex items-center space-x-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenGuestChat(guest)}
                                className="inline-flex items-center space-x-1 px-2.5 py-1 text-[11px] font-semibold text-[#A86B60] bg-[#F7EDEB] rounded-lg border border-[#ECD9D5] hover:bg-[#EEDAD6] transition shadow-2xs cursor-pointer"
                                title="Abrir conversación para chatear y responderle al invitado"
                              >
                                <MessageSquare className="w-3 h-3 text-[#C48B81]" />
                                <span>Conversación</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSendSingleWhatsapp(guest)}
                                className="p-1 text-stone-400 hover:text-emerald-700 transition cursor-pointer"
                                title={`Reenviar plantilla RSVP inicial (Último envío: ${guest.last_whatsapp_sent_at ? new Date(guest.last_whatsapp_sent_at).toLocaleDateString() : 'hoy'})`}
                              >
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              </button>
                            </div>
                          ) : guest.whatsapp_status === 'ERROR' ? (
                            <button
                              onClick={() => handleSendSingleWhatsapp(guest)}
                              className="inline-flex items-center space-x-1.5 px-2.5 py-1 text-[11px] font-semibold text-rose-800 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 transition"
                              title="Reintentar envío"
                            >
                              <AlertCircle className="w-3 h-3 text-rose-600" />
                              <span>Reintentar</span>
                            </button>
                          ) : isSendingBlocked ? (
                            <span
                              className="inline-flex items-center space-x-1.5 px-2.5 py-1 text-[11px] font-semibold text-stone-500 bg-stone-100 rounded-lg border border-stone-200 cursor-not-allowed"
                              title="Envíos bloqueados (Modo Seguro activo)"
                            >
                              <Lock className="w-3 h-3 text-stone-400" />
                              <span>Bloqueado</span>
                            </span>
                          ) : (
                            <button
                              onClick={() => handleSendSingleWhatsapp(guest)}
                              className="inline-flex items-center space-x-1.5 px-2.5 py-1 text-[11px] font-semibold text-white bg-[#8F606A] hover:bg-[#7B505A] rounded-lg transition shadow-2xs"
                              title="Enviar plantilla oficial de WhatsApp RSVP"
                            >
                              <Send className="w-3 h-3 text-white" />
                              <span>Enviar RSVP</span>
                            </button>
                          )
                        )}
                      </td>
                    )}

                    {/* Mesa — Asignación directa inline */}
                    <td className="py-3 px-4 whitespace-nowrap min-w-[165px]">
                      {isCivilDifferentDay && eventTarget === 'civil' ? (
                        <span className="text-xs text-[#8A7E72] italic">Ceremonia Civil</span>
                      ) : guest.status === 'No asistirá' ? (
                        <span className="text-[#786C68] italic text-xs whitespace-nowrap">Liberada</span>
                      ) : (
                        <select
                          value={guest.table_id || ''}
                          onChange={e => handleInlineTableChange(guest, e.target.value)}
                          className={`text-xs rounded-full px-3 py-1.5 border transition cursor-pointer focus:outline-none focus:border-[#C48B81] max-w-[180px] truncate ${
                            guest.table_id
                              ? 'bg-[#FAF4F0] text-[#7D4F48] border-[#E6CFC9] font-semibold'
                              : 'bg-[#FAF7F6] text-[#8A7E72] border-[#ECE2E4] hover:border-[#D9CFC7]'
                          }`}
                          title="Asignar, cambiar o crear mesa directamente"
                        >
                          <option value="">Sin mesa</option>
                          {tables.map((t: any) => (
                            <option key={t.id} value={t.id}>
                              {t.name}{typeof t.used_seats === 'number' ? ` (${t.used_seats}/${t.capacity})` : ''}
                            </option>
                          ))}
                          <option value="__new__">+ Crear nueva mesa...</option>
                        </select>
                      )}
                    </td>

                    {/* Single Observaciones field — Single line */}
                    <td className="py-3 px-4 max-w-xs truncate text-[#5E524E] whitespace-nowrap">
                      {guest.observations ? (
                        <span title={guest.observations}>{guest.observations}</span>
                      ) : (guest.dietary_requirements && guest.dietary_requirements !== 'Ninguna') ? (
                        <span title={`Alergias: ${guest.dietary_requirements}`} className="text-[#8A6D5E] font-medium">
                          Restricción: {guest.dietary_requirements}
                        </span>
                      ) : (
                        <span className="text-[#D2C4B4] italic">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="p-3 bg-stone-50 border-t border-stone-200 flex items-center justify-between text-xs text-stone-600">
          <div>
            Mostrando <strong>{guests.length}</strong> de <strong>{pagination.total}</strong> invitados
          </div>
          <div className="flex items-center space-x-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              className="p-1 rounded-lg border border-stone-300 disabled:opacity-30 hover:bg-white"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-semibold px-2">
              Página {page} de {Math.max(1, pagination.totalPages)}
            </span>
            <button
              disabled={page >= pagination.totalPages}
              onClick={() => setPage(page + 1)}
              className="p-1 rounded-lg border border-stone-300 disabled:opacity-30 hover:bg-white"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Drawer / Fast Edit Modal (No 3-dot menu, triggered directly by clicking guest name) */}
      {editingGuest && (
        <div className="fixed inset-0 bg-stone-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-widest text-stone-400">
                  {isNewGuest ? 'Registro de Invitado' : 'Edición Rápida'}
                </span>
                <h3 className="font-serif text-2xl font-bold text-stone-900">
                  {isNewGuest ? 'Nuevo Invitado' : `${formData.first_name} ${formData.last_name}`}
                </h3>
              </div>
              <button
                onClick={() => setEditingGuest(null)}
                className="text-stone-400 hover:text-stone-700 p-1"
              >
                ✕
              </button>
            </div>

            {formError && (
              <div className="mt-3 p-2.5 rounded-xl bg-rose-50 text-rose-800 text-xs border border-rose-200 flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveGuest} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-stone-700 mb-1">Nombre *</label>
                  <input
                    type="text"
                    required
                    value={formData.first_name}
                    onChange={e => setFormData({ ...formData, first_name: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-stone-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-stone-700 mb-1">Apellido *</label>
                  <input
                    type="text"
                    required
                    value={formData.last_name}
                    onChange={e => setFormData({ ...formData, last_name: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-stone-900 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-700 mb-1">
                  WhatsApp / Teléfono (con código de país) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="+52 55 1234 5678"
                  value={formData.phone}
                  onChange={e => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs font-mono focus:ring-2 focus:ring-stone-900 focus:outline-none"
                />
              </div>

              {isCivilDifferentDay ? (
                /* Multi-Event Configuration (Civil on distinct day) */
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 mb-1"># Acompañantes</label>
                      <input
                        type="number"
                        min="0"
                        value={formData.companion_count}
                        onChange={e => setFormData({ ...formData, companion_count: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                        className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-stone-900 focus:outline-none"
                      />
                      <span className="text-[10px] text-stone-400 mt-0.5 block">
                        Total: {1 + formData.companion_count} lugares potenciales
                      </span>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 mb-1">
                        Alergias / Restricciones
                      </label>
                      <input
                        type="text"
                        placeholder="Ej. Vegetariano, celíaco"
                        value={formData.dietary_requirements || ''}
                        onChange={e => setFormData({ ...formData, dietary_requirements: e.target.value })}
                        className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-stone-900 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="p-3 bg-[#FAF7F6] rounded-2xl border border-[#ECE2E4] space-y-2.5">
                    <div className="text-[10px] uppercase font-bold text-[#786C68] tracking-wider">
                      Asistencia por Evento
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {/* Boda Principal */}
                      <div className={`p-3 rounded-xl border transition ${formData.is_invited_principal ? 'bg-white border-[#C48B81]' : 'bg-[#F5F2EE] border-[#E8E1DA] opacity-60'}`}>
                        <label className="flex items-center space-x-2 cursor-pointer mb-2">
                          <input
                            type="checkbox"
                            checked={formData.is_invited_principal}
                            onChange={e => setFormData({ ...formData, is_invited_principal: e.target.checked })}
                            className="rounded text-[#C48B81] focus:ring-[#C48B81] w-4 h-4 cursor-pointer"
                          />
                          <span className="font-serif font-bold text-xs text-[#4E3841]">Boda Principal</span>
                        </label>
                        {formData.is_invited_principal && (
                          <div className="space-y-1.5 mt-2 pt-2 border-t border-[#ECE2E4]">
                            <label className="block text-[10px] font-bold text-stone-600">Estatus Boda</label>
                            <select
                              value={formData.status}
                              onChange={e => setFormData({ ...formData, status: e.target.value as any })}
                              className="w-full px-2 py-1.5 border border-stone-300 rounded-lg text-xs bg-white focus:outline-none"
                            >
                              <option value="Pendiente de confirmar">Pendiente</option>
                              <option value="Confirmado">Confirmado</option>
                              <option value="No asistirá">No asistirá</option>
                            </select>
                            {formData.status === 'Confirmado' && (
                              <div className="mt-1">
                                <span className="text-[10px] text-stone-500 block">Lugares confirmados:</span>
                                <input
                                  type="number"
                                  min="1"
                                  max={1 + formData.companion_count}
                                  value={formData.confirmed_places || (1 + formData.companion_count)}
                                  onChange={e => {
                                    const val = parseInt(e.target.value, 10) || 1;
                                    const maxVal = 1 + formData.companion_count;
                                    setFormData({ ...formData, confirmed_places: Math.min(maxVal, Math.max(1, val)) });
                                  }}
                                  className="w-full px-2 py-1 border border-stone-300 rounded-lg text-xs bg-white"
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Boda Civil */}
                      <div className={`p-3 rounded-xl border transition ${formData.is_invited_civil ? 'bg-white border-[#C48B81]' : 'bg-[#F5F2EE] border-[#E8E1DA] opacity-60'}`}>
                        <label className="flex items-center space-x-2 cursor-pointer mb-2">
                          <input
                            type="checkbox"
                            checked={formData.is_invited_civil}
                            onChange={e => setFormData({ ...formData, is_invited_civil: e.target.checked })}
                            className="rounded text-[#C48B81] focus:ring-[#C48B81] w-4 h-4 cursor-pointer"
                          />
                          <span className="font-serif font-bold text-xs text-[#4E3841]">Boda Civil</span>
                        </label>
                        {formData.is_invited_civil && (
                          <div className="space-y-1.5 mt-2 pt-2 border-t border-[#ECE2E4]">
                            <label className="block text-[10px] font-bold text-stone-600">Estatus Civil</label>
                            <select
                              value={formData.status_civil}
                              onChange={e => setFormData({ ...formData, status_civil: e.target.value as any })}
                              className="w-full px-2 py-1.5 border border-stone-300 rounded-lg text-xs bg-white focus:outline-none"
                            >
                              <option value="Pendiente de confirmar">Pendiente</option>
                              <option value="Confirmado">Confirmado</option>
                              <option value="No asistirá">No asistirá</option>
                            </select>
                            {formData.status_civil === 'Confirmado' && (
                              <div className="mt-1">
                                <span className="text-[10px] text-stone-500 block">Lugares civil confirmados:</span>
                                <input
                                  type="number"
                                  min="1"
                                  max={1 + formData.companion_count}
                                  value={formData.confirmed_places_civil || (1 + formData.companion_count)}
                                  onChange={e => {
                                    const val = parseInt(e.target.value, 10) || 1;
                                    const maxVal = 1 + formData.companion_count;
                                    setFormData({ ...formData, confirmed_places_civil: Math.min(maxVal, Math.max(1, val)) });
                                  }}
                                  className="w-full px-2 py-1 border border-stone-300 rounded-lg text-xs bg-white"
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                /* Standard Single Event Configuration */
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 mb-1"># Acompañantes</label>
                      <input
                        type="number"
                        min="0"
                        value={formData.companion_count}
                        onChange={e => setFormData({ ...formData, companion_count: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                        className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-stone-900 focus:outline-none"
                      />
                      <span className="text-[10px] text-stone-400 mt-0.5 block">
                        Total: {1 + formData.companion_count} lugares
                      </span>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 mb-1">Estatus</label>
                      <select
                        value={formData.status}
                        onChange={e => setFormData({ ...formData, status: e.target.value as any })}
                        className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-stone-900 focus:outline-none"
                      >
                        <option value="Pendiente de confirmar">Pendiente</option>
                        <option value="Confirmado">Confirmado</option>
                        <option value="No asistirá">No asistirá</option>
                      </select>
                    </div>
                  </div>

                  {formData.status === 'Confirmado' && (
                    <div className="grid grid-cols-2 gap-3 p-3 bg-stone-50 rounded-xl border border-stone-200">
                      <div>
                        <div className="flex justify-between items-center mb-1">
                          <label className="text-[11px] font-bold text-stone-700">
                            Lugares Confirmados
                          </label>
                          <span className="text-[10px] text-stone-400">
                            Máx: {1 + formData.companion_count}
                          </span>
                        </div>
                        <input
                          type="number"
                          min="1"
                          max={1 + formData.companion_count}
                          value={formData.confirmed_places || (1 + formData.companion_count)}
                          onChange={e => {
                            const val = parseInt(e.target.value, 10) || 1;
                            const maxVal = 1 + formData.companion_count;
                            setFormData({ ...formData, confirmed_places: Math.min(maxVal, Math.max(1, val)) });
                          }}
                          className="w-full px-3 py-1.5 border border-stone-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-stone-900"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-stone-700 mb-1">
                          Alergias / Restricciones
                        </label>
                        <input
                          type="text"
                          placeholder="Ej. Vegetariano, celíaco"
                          value={formData.dietary_requirements || ''}
                          onChange={e => setFormData({ ...formData, dietary_requirements: e.target.value })}
                          className="w-full px-3 py-1.5 border border-stone-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-stone-900"
                        />
                      </div>
                    </div>
                  )}
                </>
              )}

              {formData.status !== 'No asistirá' && (
                <div>
                  <label className="block text-[11px] font-bold text-stone-700 mb-1">Mesa Asignada</label>
                  <div className="w-full px-3 py-2 border border-[#ECE2E4] rounded-xl text-xs bg-[#FAF7F5] text-[#4E3841] flex items-center justify-between">
                    <span className="font-semibold text-[#8C5E58]">
                      {formData.table_id
                        ? (tables.find(t => t.id === formData.table_id)?.name || editingGuest?.table_name || 'Mesa asignada')
                        : 'Sin mesa asignada'}
                    </span>
                    <span className="text-[10px] text-[#8A7E72] italic">
                      (Asignar en pestaña Mesas y Layout)
                    </span>
                  </div>
                </div>
              )}

              {/* Dietary requirements callout if captured via WhatsApp */}
              {!isNewGuest && editingGuest?.dietary_requirements && editingGuest.dietary_requirements !== 'Ninguna' && (
                <div className="p-3 bg-[#FAF4F0] border border-[#ECE2E4] rounded-xl text-xs flex items-center space-x-2.5">
                  <div className="min-w-0">
                    <span className="font-semibold text-[#4E3841] block text-[11px]">Restricciones registradas vía WhatsApp:</span>
                    <span className="text-[#8A6D5E] font-medium text-xs break-words">{editingGuest.dietary_requirements}</span>
                  </div>
                </div>
              )}

              {/* Single Observaciones field */}
              <div>
                <label className="block text-[11px] font-bold text-stone-700 mb-1">Observaciones Operativas</label>
                <textarea
                  rows={2}
                  placeholder="Restricciones alimentarias, detalles de transporte, etc."
                  value={formData.observations}
                  onChange={e => setFormData({ ...formData, observations: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-stone-900 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-stone-100">
                {!isNewGuest ? (
                  <button
                    type="button"
                    onClick={() => handleDeleteGuest(editingGuest.id)}
                    className="text-xs text-rose-600 hover:text-rose-800 font-semibold"
                  >
                    Eliminar
                  </button>
                ) : <div />}

                <div className="flex space-x-2">
                  <button
                    type="button"
                    onClick={() => setEditingGuest(null)}
                    className="px-4 py-2 text-xs text-stone-600 hover:bg-stone-100 rounded-xl"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 text-xs font-bold uppercase tracking-wider bg-stone-900 text-white rounded-xl hover:bg-stone-800 shadow"
                  >
                    Guardar
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel Import Modal with line validation and preview */}
      {showImportModal && (
        <div className="fixed inset-0 bg-stone-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-stone-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-widest text-stone-400">Importación Masiva</span>
                <h3 className="font-serif text-2xl font-bold text-stone-900">Cargar Invitados desde Excel</h3>
              </div>
              <button
                onClick={() => setShowImportModal(false)}
                className="text-stone-400 hover:text-stone-700 p-1"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-stone-600 mt-2">
              Sube un archivo Excel (.xlsx, .xls) o CSV con las columnas: <strong>NOMBRE, APELLIDO, WHATSAPP, ACOMPAÑANTES, ESTATUS, OBSERVACIONES</strong>.
            </p>

            <div className="mt-4 border-2 border-dashed border-stone-300 rounded-2xl p-6 text-center hover:bg-stone-50 transition cursor-pointer relative">
              <input
                type="file"
                accept=".xlsx, .xls, .csv"
                onChange={handleFileUpload}
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
              <FileSpreadsheet className="w-8 h-8 text-stone-400 mx-auto mb-2" />
              <div className="text-xs font-semibold text-stone-800">
                Selecciona o arrastra tu archivo Excel aquí
              </div>
              <div className="text-[10px] text-stone-400 mt-1">Formatos soportados: .xlsx, .xls, .csv</div>
            </div>

            {/* Error alerts */}
            {importErrors.length > 0 && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1 max-h-36 overflow-y-auto">
                <div className="font-bold flex items-center space-x-1">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Errores detectados en la validación:</span>
                </div>
                {importErrors.map((err, i) => (
                  <div key={i} className="text-[11px] pl-5">
                    Fila {err.row || '?'}: {err.error}
                  </div>
                ))}
              </div>
            )}

            {/* Preview table */}
            {importRows.length > 0 && (
              <div className="mt-4">
                <div className="text-xs font-bold text-stone-800 mb-2">
                  Previsualización ({importRows.length} filas detectadas):
                </div>
                <div className="border border-stone-200 rounded-xl overflow-x-auto max-h-56">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-stone-50 border-b border-stone-200 font-semibold text-stone-600">
                      <tr>
                        <th className="p-2">NOMBRE</th>
                        <th className="p-2">APELLIDO</th>
                        <th className="p-2">WHATSAPP</th>
                        <th className="p-2">ACOMPAÑANTES</th>
                        <th className="p-2">ESTATUS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {importRows.slice(0, 5).map((row, i) => (
                        <tr key={i}>
                          <td className="p-2">{row['NOMBRE'] || row['Nombre'] || '—'}</td>
                          <td className="p-2">{row['APELLIDO'] || row['Apellido'] || '—'}</td>
                          <td className="p-2">{row['WHATSAPP'] || row['Whatsapp'] || '—'}</td>
                          <td className="p-2">{row['ACOMPAÑANTES'] ?? row['Acompañantes'] ?? 0}</td>
                          <td className="p-2">{row['ESTATUS'] || row['Estatus'] || 'Pendiente'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {importRows.length > 5 && (
                  <div className="text-[10px] text-stone-400 mt-1 italic">
                    ... y {importRows.length - 5} filas más.
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end space-x-2 pt-6 border-t border-stone-100 mt-6">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="px-4 py-2 text-xs text-stone-600 hover:bg-stone-100 rounded-xl"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={importRows.length === 0 || importing}
                onClick={handleCommitImport}
                className="px-6 py-2 text-xs font-bold uppercase tracking-wider bg-stone-900 text-white rounded-xl hover:bg-stone-800 shadow disabled:opacity-40"
              >
                {importing ? 'Importando...' : `Confirmar Importación (${importRows.length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Conversación con el Invitado (Para chatear y responderle lo que quieras) */}
      {chatGuest && (
        <div className="fixed inset-0 z-50 bg-[#8F606A]/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] border border-[#ECE2E4] rounded-[24px] max-w-xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-[#ECE2E4] bg-[#FAF7F5] flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#4E3841] flex items-center space-x-2">
                  <MessageSquare className="w-4 h-4 text-[#C48B81]" />
                  <span>{chatGuest.first_name} {chatGuest.last_name}</span>
                </h3>
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  <span className="text-xs text-[#8C767E]">
                    {chatGuest.phone} · {1 + (chatGuest.companion_count || 0)} pase(s)
                  </span>
                  {chatGuest.confirmed_places ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#E4ECE5] text-[#354B38]">
                      ✓ {chatGuest.confirmed_places} confirmados
                    </span>
                  ) : null}
                  {chatGuest.dietary_requirements && chatGuest.dietary_requirements !== 'Ninguna' && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                      Restricción: {chatGuest.dietary_requirements}
                    </span>
                  )}
                  {chatGuest.rsvp_step === 'COMPLETED' && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#F7EDEB] text-[#A86B60]">
                      Bot: Completado
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setChatGuest(null)}
                className="w-8 h-8 rounded-full bg-white border border-[#ECE2E4] text-[#8C767E] hover:text-[#4E3841] flex items-center justify-center text-sm font-bold transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Chat Bubbles */}
            <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-[#FCFAF7] min-h-[260px] max-h-[380px]">
              {loadingChat ? (
                <div className="py-12 text-center text-xs text-[#8C767E] flex items-center justify-center space-x-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#C48B81]" />
                  <span>Cargando conversación...</span>
                </div>
              ) : chatMessages.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#8C767E]">
                  <p>Aún no hay mensajes registrados con este invitado.</p>
                </div>
              ) : (
                chatMessages.map(m => {
                  const isOutbound = m.direction === 'OUTBOUND';
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isOutbound ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-2xs ${
                          isOutbound
                            ? 'bg-[#F7EDEB] text-[#4E3841] border border-[#ECD9D5] rounded-tr-xs'
                            : 'bg-white text-[#4E3841] border border-[#ECE2E4] rounded-tl-xs'
                        }`}
                      >
                        <p className="whitespace-pre-wrap">{m.content}</p>
                      </div>
                      <span className="text-[10px] text-[#8C767E]/60 mt-1 px-1">
                        {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            {/* Error banner if Meta fails */}
            {chatError && (
              <div className="px-4 py-2 bg-rose-50 border-t border-rose-200 text-xs text-rose-800 flex items-center justify-between">
                <span>{chatError}</span>
                <button
                  type="button"
                  onClick={() => setChatError(null)}
                  className="font-bold text-rose-900 ml-2 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Composer */}
            <form onSubmit={handleSendChatReply} className="p-4 bg-white border-t border-[#ECE2E4] space-y-3">
              <textarea
                rows={2}
                placeholder={`Escribe tu mensaje para responder a ${chatGuest.first_name}... (Presiona Enter para enviar)`}
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendChatReply();
                  }
                }}
                className="w-full px-3.5 py-2 text-xs bg-[#FAF7F5] border border-[#ECE2E4] rounded-xl text-[#4E3841] placeholder:text-[#8C767E]/60 focus:outline-none focus:border-[#C48B81] resize-none"
              />

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleSendInvitationDirect}
                  disabled={sendingInvitation || sendingChat}
                  className="px-3.5 py-2 bg-[#F7EDEB] hover:bg-[#EFE2DF] text-[#A86B60] border border-[#ECD9D5] text-xs font-semibold rounded-xl transition cursor-pointer flex items-center space-x-1.5 disabled:opacity-40"
                  title="Enviar la invitación formal de la boda (PDF o Enlace) por WhatsApp"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{sendingInvitation ? 'Enviando...' : 'Enviar Invitación (PDF/Web)'}</span>
                </button>

                <button
                  type="submit"
                  disabled={sendingChat || !chatInput.trim()}
                  className="px-5 py-2 bg-[#25D366] hover:bg-[#20bd5a] text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer disabled:opacity-40 flex items-center space-x-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sendingChat ? 'Enviando...' : 'Enviar'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Configuración de Invitación Formal (PDF / Enlace) */}
      {showInvitationModal && (
        <div className="fixed inset-0 z-50 bg-[#8F606A]/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] border border-[#ECE2E4] rounded-[24px] max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-[#ECE2E4] bg-[#FAF7F5] flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#4E3841] flex items-center space-x-2">
                  <Sparkles className="w-4 h-4 text-[#C48B81]" />
                  <span>Invitación Formal de la Boda</span>
                </h3>
                <p className="text-xs text-[#8C767E] mt-0.5">
                  Sube el archivo PDF o pega tu enlace de Canva / web para enviar a los invitados.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowInvitationModal(false)}
                className="w-8 h-8 rounded-full bg-white border border-[#ECE2E4] text-[#8C767E] hover:text-[#4E3841] flex items-center justify-center text-sm font-bold transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Body */}
            <div className="p-5 overflow-y-auto space-y-4">
              {invitationModalFeedback && (
                <div className={`p-3 rounded-xl text-xs flex items-center justify-between ${
                  invitationModalFeedback.type === 'success'
                    ? 'bg-[#E4ECE5] text-[#354B38] border border-[#CCDACC]'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}>
                  <span>{invitationModalFeedback.text}</span>
                  <button
                    type="button"
                    onClick={() => setInvitationModalFeedback(null)}
                    className="font-bold ml-2 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Selector de tipo */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#8C767E] mb-2">
                  ¿Cómo quieres enviar la invitación?
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setInvitationForm({ ...invitationForm, invitation_type: 'LINK' })}
                    className={`p-3 rounded-xl border text-left transition flex items-center space-x-2.5 cursor-pointer ${
                      invitationForm.invitation_type === 'LINK'
                        ? 'bg-[#F7EDEB] border-[#C48B81] text-[#4E3841] shadow-2xs'
                        : 'bg-[#FAF7F5] border-[#ECE2E4] text-[#8C767E] hover:bg-white'
                    }`}
                  >
                    <div className="w-7 h-7 rounded-lg bg-white flex items-center justify-center text-[#C48B81] shrink-0">
                      <LinkIcon className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold">Enlace Digital</div>
                      <div className="text-[10px] text-[#8C767E]">Canva / Sitio web</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setInvitationForm({ ...invitationForm, invitation_type: 'PDF' })}
                    className={`p-3 rounded-xl border text-left transition flex items-center space-x-2.5 cursor-pointer ${
                      invitationForm.invitation_type === 'PDF'
                        ? 'bg-[#F7EDEB] border-[#C48B81] text-[#4E3841] shadow-2xs'
                        : 'bg-[#FAF7F5] border-[#ECE2E4] text-[#8C767E] hover:bg-white'
                    }`}
                  >
                    <div className="w-7 h-7 rounded-lg bg-white flex items-center justify-center text-[#C48B81] shrink-0">
                      <FileText className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold">Archivo PDF</div>
                      <div className="text-[10px] text-[#8C767E]">Documento adjunto</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Inputs según tipo */}
              {invitationForm.invitation_type === 'LINK' ? (
                <div className="p-4 rounded-xl bg-[#FAF7F5] border border-[#ECE2E4] space-y-2">
                  <label className="block text-xs font-bold text-[#4E3841]">
                    URL de Canva o Sitio Web
                  </label>
                  <div className="flex items-center space-x-2">
                    <input
                      type="url"
                      placeholder="https://www.canva.com/design/... o https://laboda.com"
                      value={invitationForm.invitation_url}
                      onChange={e => setInvitationForm({ ...invitationForm, invitation_url: e.target.value })}
                      className="flex-1 px-3.5 py-2 text-xs bg-white border border-[#ECE2E4] rounded-xl text-[#4E3841] focus:outline-none focus:border-[#C48B81]"
                    />
                    {invitationForm.invitation_url && (
                      <a
                        href={invitationForm.invitation_url}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 rounded-xl bg-white border border-[#ECE2E4] text-[#8C767E] hover:text-[#C48B81] transition shrink-0"
                        title="Probar enlace"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-[#FAF7F5] border border-[#ECE2E4] space-y-3">
                  <label className="block text-xs font-bold text-[#4E3841]">
                    Archivo PDF de la Invitación
                  </label>
                  {invitationForm.invitation_pdf_url ? (
                    <div className="p-3 rounded-xl bg-white border border-[#CCDACC] flex items-center justify-between">
                      <div className="flex items-center space-x-2 min-w-0">
                        <FileText className="w-4 h-4 text-[#25D366] shrink-0" />
                        <span className="text-xs font-semibold text-[#4E3841] truncate">
                          {invitationForm.invitation_pdf_filename || 'Invitacion_Boda.pdf'}
                        </span>
                      </div>
                      <div className="flex items-center space-x-1.5 shrink-0 ml-2">
                        <a
                          href={invitationForm.invitation_pdf_url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2 py-1 text-[11px] font-semibold bg-[#FAF7F5] hover:bg-[#F3ECE2] text-[#4E3841] border border-[#ECE2E4] rounded-lg transition"
                        >
                          Ver PDF
                        </a>
                        <button
                          type="button"
                          onClick={handleDeletePdfInModal}
                          className="p-1 text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                          title="Eliminar PDF"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-4 px-3 border-2 border-dashed border-[#ECE2E4] rounded-xl bg-white">
                      <FileText className="w-7 h-7 mx-auto text-[#C7B6A6] mb-1.5" />
                      <p className="text-xs text-[#4E3841] font-semibold">
                        Sube el archivo PDF de la invitación
                      </p>
                      <p className="text-[10px] text-[#8C767E] mt-0.5 mb-2.5">
                        El bot de WhatsApp lo enviará como archivo nativo descargable.
                      </p>
                      <label className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 bg-[#8F606A] hover:bg-[#7B505A] text-white text-xs font-bold rounded-xl cursor-pointer transition shadow-2xs">
                        {uploadingPdfModal ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>Subiendo...</span>
                          </>
                        ) : (
                          <>
                            <Upload className="w-3 h-3" />
                            <span>Seleccionar PDF</span>
                          </>
                        )}
                        <input
                          type="file"
                          accept="application/pdf,.pdf"
                          onChange={handleUploadPdfInModal}
                          disabled={uploadingPdfModal}
                          className="hidden"
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* Código de vestimenta & Sólo Adultos */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#4E3841] mb-1">
                    Código de Vestimenta
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Formal Riguroso, Playa"
                    value={invitationForm.dress_code}
                    onChange={e => setInvitationForm({ ...invitationForm, dress_code: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-[#FAF7F5] border border-[#ECE2E4] rounded-xl text-[#4E3841] focus:outline-none focus:border-[#C48B81]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#4E3841] mb-1">
                    Restricción de Niños
                  </label>
                  <div
                    onClick={() => setInvitationForm({ ...invitationForm, no_children: !invitationForm.no_children })}
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer transition ${
                      invitationForm.no_children
                        ? 'bg-[#F7EDEB] border-[#C48B81] text-[#A86B60]'
                        : 'bg-[#FAF7F5] border-[#ECE2E4] text-[#8C767E]'
                    }`}
                  >
                    <span>Solo Adultos (No Niños)</span>
                    <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                      invitationForm.no_children ? 'bg-[#C48B81] border-[#C48B81] text-white' : 'border-[#C7B6A6]'
                    }`}>
                      {invitationForm.no_children && <Check className="w-2.5 h-2.5" />}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 bg-[#FAF7F5] border-t border-[#ECE2E4] flex items-center justify-end space-x-2">
              <button
                type="button"
                onClick={() => setShowInvitationModal(false)}
                className="px-4 py-2 text-xs text-[#8C767E] hover:bg-[#F2E8EA] rounded-xl transition cursor-pointer"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={handleSaveInvitationInModal}
                disabled={savingInvitationModal}
                className="px-5 py-2 bg-[#8F606A] hover:bg-[#1E1B19] text-white text-xs font-bold rounded-xl transition shadow-2xs cursor-pointer disabled:opacity-40"
              >
                {savingInvitationModal ? 'Guardando...' : 'Guardar y Aplicar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Programación de Envíos WhatsApp (Recordatorio 7 días & Asignación de mesa) */}
      {showBroadcastModal && currentWedding && (
        <BroadcastScheduleModal
          isOpen={showBroadcastModal}
          onClose={() => setShowBroadcastModal(false)}
          weddingId={currentWedding.id}
          token={token}
          weddingName={currentWedding.name}
          weddingDate={currentWedding.wedding_date || currentWedding.date}
        />
      )}

      {/* Modal Exclusivo: Contratar Servicio de Envío de Invitaciones y RSVP con Lazo Studio */}
      {showLazoInvitationUpgradeModal && (
        <div className="fixed inset-0 z-50 bg-[#8F606A]/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] border border-[#ECE2E4] rounded-[28px] max-w-md w-full shadow-2xl overflow-hidden p-6 sm:p-7 relative animate-in fade-in zoom-in-95 duration-150 text-center">
            <button
              onClick={() => setShowLazoInvitationUpgradeModal(false)}
              className="absolute top-4 right-4 p-2 text-[#8C767E] hover:text-[#4E3841] rounded-full hover:bg-[#FAF7F5] transition cursor-pointer"
            >
              <XCircle className="w-5 h-5 text-[#A39690] hover:text-[#4E3841]" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-[#F7EDEB] text-[#C48B81] flex items-center justify-center mx-auto mb-3 border border-[#ECD9D5]">
              <Sparkles className="w-6 h-6 text-[#C48B81]" />
            </div>

            <span className="text-[10px] uppercase font-bold tracking-widest text-[#C48B81] bg-[#F7EDEB] px-2.5 py-1 rounded-full">
              Servicio Adicional · Lazo Studio
            </span>

            <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#4E3841] mt-3">
              Envío de Invitaciones y RSVP Inteligente
            </h3>

            <p className="text-xs text-[#8C767E] mt-2.5 leading-relaxed">
              ¿Quieres que nuestro equipo se encargue de enviar las invitaciones oficiales y dar seguimiento a las confirmaciones por WhatsApp?
            </p>

            <div className="my-4 p-3.5 rounded-2xl bg-[#FAF7F5] border border-[#ECE2E4] text-left space-y-2 text-xs text-[#4E3841]">
              <div className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-[#6E8C70] shrink-0" />
                <span>Envío directo de invitaciones en PDF o enlace por WhatsApp</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-[#6E8C70] shrink-0" />
                <span>Confirmación automatizada de asistencia, alergias y pases</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-[#6E8C70] shrink-0" />
                <span>Actualización en tiempo real de tu lista de invitados</span>
              </div>
            </div>

            <p className="text-[11px] text-[#8C767E] mb-4">
              Puedes contratar este servicio adicional con <strong>Lazo Studio</strong> para que tú solo disfrutes de tu evento.
            </p>

            <div className="space-y-2">
              <a
                href={`https://wa.me/528128663440?text=${encodeURIComponent(`¡Hola Clara! Soy cliente de Lazo Studio (${currentWedding?.name || 'mi boda'}) y me gustaría cotizar y activar el Add-on de invitaciones y confirmación RSVP por WhatsApp.`)}`}
                target="_blank"
                rel="noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 bg-[#8F606A] hover:bg-[#7B505A] text-white text-xs font-semibold rounded-full shadow-md shadow-[#C48B81]/20 transition cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Cotizar con Clara vía WhatsApp</span>
              </a>
              <button
                onClick={() => setShowLazoInvitationUpgradeModal(false)}
                className="w-full py-2 text-xs font-semibold text-[#8C767E] hover:text-[#4E3841] transition cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Seguro para Vaciar Lista de Invitados (Exclusivo Administrador) */}
      {showDeleteAllModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-rose-200 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start space-x-3.5">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center space-x-2">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
                    Solo Administrador
                  </span>
                </div>
                <h3 className="font-serif text-xl font-bold text-[#4E3841] mt-1">
                  Vaciar lista de invitados
                </h3>
                <p className="text-xs text-[#8C767E] mt-0.5">
                  Acción irreversible para la boda: <strong>{currentWedding?.name}</strong>
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-rose-50/70 rounded-2xl border border-rose-200 text-xs text-rose-900 space-y-1.5 leading-relaxed">
              <p className="font-semibold flex items-center gap-1.5 text-rose-950">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                ¿Estás seguro de que deseas eliminar a todos los invitados?
              </p>
              <ul className="list-disc list-inside text-rose-800 space-y-1 pl-1">
                <li>Se eliminarán permanentemente los <strong>{summary.total || guests.length} invitados</strong> registrados.</li>
                <li>Se liberarán automáticamente todas las mesas asignadas en el Layout.</li>
                <li>Esta acción <strong>no se puede deshacer</strong>.</li>
              </ul>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#4E3841]">
                Para confirmar, escribe la palabra <strong className="text-rose-600 tracking-wider">BORRAR</strong> a continuación:
              </label>
              <input
                type="text"
                value={deleteConfirmWord}
                onChange={e => {
                  setDeleteConfirmWord(e.target.value);
                  setDeleteAllError('');
                }}
                placeholder="Escribe BORRAR"
                className="w-full px-3.5 py-2.5 border border-[#ECE2E4] rounded-xl text-xs bg-white text-[#4E3841] focus:border-rose-500 focus:ring-1 focus:ring-rose-500 focus:outline-none"
                autoFocus
              />
              {deleteAllError && (
                <p className="text-xs text-rose-600 font-semibold">{deleteAllError}</p>
              )}
            </div>

            <div className="flex items-center justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowDeleteAllModal(false);
                  setDeleteConfirmWord('');
                  setDeleteAllError('');
                }}
                disabled={deletingAll}
                className="px-4 py-2.5 text-xs font-semibold text-[#8C767E] hover:text-[#4E3841] hover:bg-[#FAF7F6] rounded-xl transition border border-transparent cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeleteAllGuests}
                disabled={deletingAll || deleteConfirmWord.trim().toUpperCase() !== 'BORRAR'}
                className="inline-flex items-center space-x-2 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold uppercase tracking-wider rounded-xl shadow-xs transition cursor-pointer"
              >
                {deletingAll ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Eliminando...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Eliminar a todos los invitados</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Escáner QR de Puerta en Vivo */}
      {showQrScanner && currentWedding?.id && token && (
        <DoorQrScannerModal
          weddingId={currentWedding.id}
          token={token}
          onClose={() => setShowQrScanner(false)}
          onCheckInUpdated={(guestId, checkedIn, count, checkedInAt) => {
            setCheckedInIds(prev => {
              const next = { ...prev };
              if (checkedIn) next[guestId] = true;
              else delete next[guestId];
              return next;
            });
            setGuests(prev =>
              prev.map(g =>
                g.id === guestId
                  ? { ...g, checked_in: checkedIn ? 1 : 0, checked_in_count: count, checked_in_at: checkedInAt }
                  : g
              )
            );
          }}
        />
      )}

      {/* Modal: Pases Digitales QR (Vista rápida para copiar o enviar por WhatsApp) */}
      {showQrPassesModal && (
        <div className="fixed inset-0 z-50 bg-[#8F606A]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl border border-[#ECE2E4] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
            <div className="px-6 py-4 bg-[#FAF7F6] border-b border-[#ECE2E4] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-[#FDF6F4] border border-[#EBD6D0] flex items-center justify-center">
                  <QrCode className="w-4 h-4 text-[#C48B81]" />
                </div>
                <div>
                  <h3 className="font-novios text-xl text-[#4E3841]">Pases Digitales QR</h3>
                  <p className="text-xs text-[#8C767E]">
                    Cada invitado tiene un enlace único que actualiza su mesa automáticamente.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowQrPassesModal(false)}
                className="w-8 h-8 rounded-full hover:bg-[#F2E8EA] flex items-center justify-center text-[#6B5D59] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto divide-y divide-[#F3ECE6]">
              {guests.filter(g => g.pass_token && g.status !== 'No asistirá').length === 0 ? (
                <p className="text-center text-sm text-[#8C767E] py-10">
                  No hay invitados visibles en esta página con pase generado.
                </p>
              ) : (
                guests
                  .filter(g => g.pass_token && g.status !== 'No asistirá')
                  .map(guest => {
                    const passUrl = getGuestPassUrl(guest.pass_token!);
                    const tableLabel =
                      guest.table_name || tables.find(t => t.id === guest.table_id)?.name || 'Sin mesa';
                    return (
                      <div key={guest.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#4E3841] truncate">
                            {guest.first_name} {guest.last_name}
                          </p>
                          <p className="text-[11px] text-[#8C767E]">
                            {1 + (guest.companion_count || 0)} {1 + (guest.companion_count || 0) === 1 ? 'pase' : 'pases'} · {tableLabel} · {guest.status}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <a
                            href={passUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#FAF7F6] hover:bg-[#F2E8EA] text-[#4E3841] border border-[#E3D1D5] text-[11px] font-medium transition"
                            title="Abrir vista previa del pase"
                          >
                            <ExternalLink className="w-3 h-3 text-[#C48B81]" />
                            <span>Ver pase</span>
                          </a>

                          <button
                            type="button"
                            onClick={() => handleCopyPassLink(guest)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                              copiedPassId === guest.id
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-white hover:bg-[#FAF7F6] text-[#4E3841] border-[#E3D1D5]'
                            }`}
                          >
                            {copiedPassId === guest.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedPassId === guest.id ? 'Copiado' : 'Copiar'}</span>
                          </button>

                          <a
                            href={buildWhatsAppPassHref(guest)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#E4ECE5] hover:bg-[#D2E2D4] text-[#354B38] text-[11px] font-semibold transition"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>WhatsApp</span>
                          </a>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
