import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  CeremonyDetails,
  CeremonyReadingItem,
  CeremonyRequirement,
  CeremonySongItem,
  ChecklistItem,
  FileItem,
  FloorElement,
  GuestItem,
  GuestStatus,
  PaymentRecord,
  TableItem,
  TimelineItem,
  VendorItem,
  WeddingProfile,
  WeddingState
} from '../types/lazo';
import {
  createInitialWeddingState,
  DEFAULT_COVER_PHOTOS,
  generateChecklistForDate,
  computeSmartTaskDueDate
} from '../data/seedWedding';

const CURRENT_STUDIO_VERSION = 2;

type PersistedWeddingState = WeddingState & { studioVersion?: number };

export interface WeddingFlags {
  isAdmin: boolean;
  isVirtualNovios: boolean;
  hasWhatsappRsvp: boolean;
  hasLayout2d: boolean;
  isLockedForNovios: boolean;
  finalSnapshotAt: string | null;
  whatsappGroupUrl: string | null;
  packageType: string;
}

interface WeddingContextValue {
  wedding: WeddingState | null;
  flags: WeddingFlags;
  loading: boolean;
  saving: boolean;
  updateWedding: (updater: (prev: WeddingState) => WeddingState) => void;
  startNewWedding: (profile: WeddingProfile) => void;
  loadDemoWedding: () => void;
  exitToLanding: () => void;
}

const WeddingContext = createContext<WeddingContextValue | null>(null);

function parsePositionY(pos?: string): number {
  if (!pos) return 45;
  const match = pos.match(/(\d+)%/);
  return match ? Math.max(0, Math.min(100, Number(match[1]))) : 45;
}

function safeJsonArray<T = any>(raw: any): T[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    } catch {}
  }
  return [];
}

function hydrateWeddingFromLegacyDb(apiData: any, existingStudio?: any): PersistedWeddingState {
  const w = apiData.wedding || {};
  const seed = apiData.seedFromDb || {};

  const eventType = (w.event_type || existingStudio?.profile?.eventType || 'Boda Completa').trim();
  const isNonWedding = Boolean(eventType && !eventType.toLowerCase().includes('boda'));
  const rawName = (w.name || '').trim();
  const nameParts = rawName.split(/&| y /i).map((s: string) => s.trim()).filter(Boolean);
  const partner1 = w.partner_1_name || existingStudio?.profile?.partner1 || nameParts[0] || (isNonWedding ? rawName || 'Evento' : 'Novia');
  const partner2 = isNonWedding
    ? (w.partner_2_name || '').trim()
    : (w.partner_2_name || existingStudio?.profile?.partner2 || nameParts[1] || '');
  const weddingDate = w.wedding_date || existingStudio?.profile?.weddingDate || new Date(Date.now() + 300 * 86400000).toISOString().split('T')[0];

  const profile: WeddingProfile = {
    partner1,
    partner2,
    eventType,
    eventName: rawName || undefined,
    weddingDate,
    city: w.reception_venue || w.ceremony_venue || existingStudio?.profile?.city || '',
    budgetGoal: Number(w.budget_estimated) || existingStudio?.profile?.budgetGoal || 0,
    estimatedGuests: Number(w.estimated_guests) || existingStudio?.profile?.estimatedGuests || 120,
    coverPhoto: existingStudio?.profile?.coverPhoto || w.cover_photo_url || DEFAULT_COVER_PHOTOS[0].url,
    coverPositionY: existingStudio?.profile?.coverPositionY ?? parsePositionY(w.cover_photo_position),
    coverFitMode: existingStudio?.profile?.coverFitMode || 'auto',
    floorPlanUrl: w.floor_plan_url || existingStudio?.profile?.floorPlanUrl || '',
    floorPlanUrl2: existingStudio?.profile?.floorPlanUrl2 || '',
    civilFloorPlanUrl: existingStudio?.profile?.civilFloorPlanUrl || '',
    civilFloorPlanUrl2: existingStudio?.profile?.civilFloorPlanUrl2 || '',
    floorPlanDualLayout: existingStudio?.profile?.floorPlanDualLayout || 'side-by-side',
    partnerInviteCode: w.partner_invite_code || existingStudio?.profile?.partnerInviteCode || `LAZO-${String(w.id || '0000').slice(-4).toUpperCase()}`,
    welcomeSeen: Boolean(existingStudio?.profile?.welcomeSeen)
  };

  const base = createInitialWeddingState(profile);

  // 1. Guests (exact columns: first_name, last_name, phone, companion_count, status, table_id, observations, dietary_requirements)
  const existingGuestsMap = new Map<string, GuestItem>(
    (existingStudio?.guests || []).map(sg => [String(sg.id), sg])
  );
  const guests: GuestItem[] = (seed.guests || []).map((g: any) => {
    const fn = (g.first_name || '').trim();
    const ln = (g.last_name || '').trim();
    const fullName = `${fn} ${ln}`.trim() || 'Invitado';
    const rawStatus = String(g.status || '').toLowerCase();
    const status: GuestStatus = rawStatus.includes('confirmado') && !rawStatus.includes('pendiente')
      ? 'Confirmado'
      : rawStatus.includes('no asist') || rawStatus.includes('declin') || rawStatus.includes('cancel')
      ? 'No asistirá'
      : 'Pendiente';
    const rawStatusCivil = String(g.status_civil || '').toLowerCase();
    const statusCivil: GuestStatus = rawStatusCivil.includes('confirmado') && !rawStatusCivil.includes('pendiente')
      ? 'Confirmado'
      : rawStatusCivil.includes('no asist') || rawStatusCivil.includes('declin') || rawStatusCivil.includes('cancel')
      ? 'No asistirá'
      : 'Pendiente';
    const notesParts = [g.dietary_requirements, g.observations].filter(Boolean).join(' · ');
    const prevGuest = existingGuestsMap.get(String(g.id));
    const defaultPasses = Math.max(1, 1 + Number(g.companion_count || 0));
    const passesCivil = Number(g.confirmed_places_civil) > 0 ? Number(g.confirmed_places_civil) : defaultPasses;
    return {
      id: String(g.id),
      name: fullName,
      firstName: fn || undefined,
      lastName: ln || undefined,
      phone: g.phone || '',
      passes: defaultPasses,
      status,
      dietary: notesParts,
      tableId: g.table_id ? String(g.table_id) : undefined,
      civilTableId: prevGuest?.civilTableId || undefined,
      isInvitedPrincipal: g.is_invited_principal === undefined ? true : Boolean(g.is_invited_principal),
      isInvitedCivil: Boolean(g.is_invited_civil),
      statusCivil,
      passesCivil,
      side: prevGuest?.side || 'Ambos',
      whatsappStatus: g.whatsapp_status || undefined
    };
  });

  // 2. Tables (exact columns: id, name, type, capacity, x, y, rotation)
  // Always honor empty array from DB so deleting all tables stays deleted instead of respawning demo seed tables
  const tables: TableItem[] = Array.isArray(seed.tables)
    ? seed.tables.map((t: any, idx: number) => {
        const rawType = String(t.type || '').toLowerCase();
        let shape: TableItem['shape'] = 'Redonda';
        if (rawType.includes('serpent') || rawType.includes('espiral')) shape = 'Serpentina (S)';
        else if (rawType.includes('cuadr')) shape = 'Cuadrada';
        else if (rawType.includes('imperial') || rawType.includes('novio')) shape = 'Imperial';
        else if (rawType.includes('rect')) shape = 'Rectangular';
        const prevTableMeta = (existingStudio?.tables || []).find(st => String(st.id) === String(t.id));
        return {
          id: String(t.id),
          name: t.name || `Mesa ${idx + 1}`,
          shape,
          capacity: Math.max(2, Number(t.capacity) || 10),
          x: typeof t.x === 'number' ? t.x : 150 + (idx % 3) * 200,
          y: typeof t.y === 'number' ? t.y : 120 + Math.floor(idx / 3) * 155,
          rotation: Number(t.rotation) || 0,
          scale: typeof prevTableMeta?.scale === 'number' ? prevTableMeta.scale : 1,
          headSeats: prevTableMeta?.headSeats,
          headSeatsLeft: prevTableMeta?.headSeatsLeft,
          headSeatsRight: prevTableMeta?.headSeatsRight,
          seatSides: prevTableMeta?.seatSides,
          locked: Boolean(prevTableMeta?.locked),
          seatAssignments: Array.isArray(prevTableMeta?.seatAssignments) ? prevTableMeta.seatAssignments : undefined
        };
      })
    : [];

  // 3. Layout Elements (exact columns: id, name, type, x, y, width, height, rotation — preserving shape/tone from existingStudio)
  const existingElMeta = new Map<string, any>(
    ((existingStudio?.floorElements as any[]) || []).map((e: any) => [String(e.id), e])
  );
  const floorElements: FloorElement[] = Array.isArray(seed.layoutElements)
    ? seed.layoutElements.map((el: any) => {
        const prevMeta = existingElMeta.get(String(el.id));
        const rawType = String(el.type || '').toLowerCase();
        let type: FloorElement['type'] = 'otro';
        if (rawType.includes('pista') || rawType.includes('dance')) type = 'pista';
        else if (rawType.includes('dj') || rawType.includes('escenario') || rawType.includes('stage')) type = 'dj';
        else if (rawType.includes('barra') || rawType.includes('bar')) type = 'barra';
        else if (rawType.includes('entrada') || rawType.includes('entry')) type = 'entrada';
        return {
          id: String(el.id),
          type,
          label: el.name || el.type || 'Elemento',
          x: typeof el.x === 'number' ? el.x : 340,
          y: typeof el.y === 'number' ? el.y : 260,
          width: Number(el.width) || 130,
          height: Number(el.height) || 52,
          rotation: Number(el.rotation) || 0,
          shape: prevMeta?.shape,
          tone: prevMeta?.tone
        };
      })
    : (existingStudio?.floorElements ?? []);

  // 4. Vendors + Payments (exact tables: vendors.costo_real, vendors.type, vendors.payment_due_date + payments.vendor_id, payments.amount, payments.concept, payments.payment_date, payments.payment_method)
  const existingVendorsMap = new Map<string, VendorItem>(
    (existingStudio?.vendors || []).map(sv => [String(sv.id), sv])
  );
  const allPayments: any[] = seed.payments || [];
  const vendors: VendorItem[] = (seed.vendors || []).map((v: any) => {
    const prevVendor = existingVendorsMap.get(String(v.id));
    const vPayments: PaymentRecord[] = allPayments
      .filter(p => String(p.vendor_id) === String(v.id))
      .map(p => {
        const rawMethod = String(p.payment_method || '');
        const method: PaymentRecord['method'] =
          rawMethod === 'Tarjeta' || rawMethod === 'Efectivo' || rawMethod === 'Transferencia' || rawMethod === 'Otro'
            ? rawMethod
            : 'Transferencia';
        return {
          id: String(p.id),
          date: p.payment_date || new Date().toISOString().split('T')[0],
          amount: Number(p.amount) || 0,
          concept: p.concept || 'Abono',
          method,
          notes: p.notes || ''
        };
      });
    const paidAmount = vPayments.reduce((sum, p) => sum + p.amount, 0);
    let parsedLocations: string[] = ['RECEPCIÓN'];
    try {
      const raw = typeof v.locations === 'string' ? JSON.parse(v.locations) : v.locations;
      if (Array.isArray(raw) && raw.length > 0) {
        parsedLocations = raw.map((loc: any) => {
          const upper = String(loc || '').trim().toUpperCase();
          if (upper === 'RECEPCION') return 'RECEPCIÓN';
          return upper || 'RECEPCIÓN';
        });
      }
    } catch {
      parsedLocations = ['RECEPCIÓN'];
    }
    return {
      id: String(v.id),
      name: v.name || 'Proveedor',
      contactName: v.contact_person || prevVendor?.contactName || '',
      category: v.type || 'Otro',
      phone: v.phone || '',
      totalCost: Number(v.costo_real) || 0,
      paidAmount,
      nextDueDate: v.payment_due_date || '',
      contractName: prevVendor?.contractName || undefined,
      locations: parsedLocations,
      teamResponsible: v.team_responsible || '',
      notes: v.notes || '',
      payments: vPayments
    };
  });

  // Also include orphan payments (payments without a matching vendor_id) under a "Pagos Generales" vendor if any exist
  const vendorIds = new Set(vendors.map(v => v.id));
  const orphanPayments = allPayments.filter(p => !p.vendor_id || !vendorIds.has(String(p.vendor_id)));
  if (orphanPayments.length > 0) {
    const mappedOrphans: PaymentRecord[] = orphanPayments.map(p => ({
      id: String(p.id),
      date: p.payment_date || new Date().toISOString().split('T')[0],
      amount: Number(p.amount) || 0,
      concept: p.concept || 'Pago general',
      method: p.payment_method === 'Tarjeta' || p.payment_method === 'Efectivo' ? p.payment_method : 'Transferencia',
      notes: p.notes || ''
    }));
    const orphanTotal = mappedOrphans.reduce((s, p) => s + p.amount, 0);
    vendors.push({
      id: 'v_general_payments',
      name: 'Otros Pagos Registrados',
      category: 'General',
      phone: '',
      totalCost: orphanTotal,
      paidAmount: orphanTotal,
      nextDueDate: '',
      notes: 'Pagos generales importados',
      payments: mappedOrphans
    });
  }

  // 5. Tasks / Checklist (exact table: tasks)
  const dbTasks: any[] = seed.tasks || [];
  const checklist: ChecklistItem[] =
    dbTasks.length > 0
      ? dbTasks.map((c: any) => {
          const cat = c.category || '12 - 16 meses';
          const rawDue = typeof c.due_date === 'string' ? c.due_date.trim() : '';
          const computedDue =
            !rawDue || rawDue === weddingDate
              ? computeSmartTaskDueDate(cat, weddingDate)
              : rawDue;
          return {
            id: String(c.id),
            title: c.title || 'Tarea',
            category: cat,
            monthsBefore: 0,
            dueDate: computedDue,
            completed: String(c.status || '').toLowerCase().includes('complet'),
            owner:
              c.responsible === 'Novia' || c.responsible === 'Novio'
                ? c.responsible
                : 'Ambos',
            isInternal: Boolean(c.is_internal),
            notes: c.notes || ''
          };
        })
      : generateChecklistForDate(weddingDate);

  // 6. Timeline (exact table: timeline_events with column `activity`)
  // Always honor empty array from DB so new weddings or cleared timelines don't show hardcoded demo items
  const timeline: TimelineItem[] = Array.isArray(seed.timeline)
    ? seed.timeline.map((t: any) => ({
        id: String(t.id),
        time: t.time || '18:00',
        title: t.activity || t.title || 'Momento',
        location: t.location || '',
        notes: [t.responsible, t.notes].filter(Boolean).join(' · ')
      }))
    : [];

  // 7. Ceremonies (exact tables: civil_ceremony & religious_ceremony)
  const civilRow = seed.civil;
  const relRow = seed.religious;

  let civilWitnessList: string[] = [];
  if (civilRow?.witnesses) {
    const rawW = String(civilRow.witnesses).trim();
    if (rawW.startsWith('[')) {
      civilWitnessList = safeJsonArray<string>(rawW)
        .map(s => String(s || '').trim())
        .filter(s => Boolean(s) && s !== '[]');
    } else if (rawW) {
      civilWitnessList = rawW
        .split(',')
        .map((s: string) => s.trim())
        .filter(s => Boolean(s) && s !== '[]');
    }
  }
  const civilReqs = safeJsonArray<CeremonyRequirement>(civilRow?.requirements_status);
  const civilSongs = safeJsonArray<CeremonySongItem>(civilRow?.music_songs);

  const relReqs = safeJsonArray<CeremonyRequirement>(relRow?.requirements_status);
  const relSongsRaw = safeJsonArray<any>(relRow?.music_notes);
  const relSongs: CeremonySongItem[] = relSongsRaw.map((m, idx) => ({
    id: m.id || `rsong_${idx}`,
    moment: m.moment || 'Repertorio',
    title: m.title || m.song || '',
    artist: m.artist
  })).filter(m => m.title);
  const relReadings = safeJsonArray<CeremonyReadingItem>(relRow?.readings_notes);

  const ceremonies: CeremonyDetails = {
    ...base.ceremonies,
    civilEnabled:
      typeof existingStudio?.ceremonies?.civilEnabled === 'boolean'
        ? existingStudio.ceremonies.civilEnabled
        : Boolean(civilRow && (civilRow.location || civilRow.juez_oficial || civilRow.time || civilWitnessList.length > 0)),
    civilDate: civilRow?.date || weddingDate,
    civilTime: civilRow?.time || '',
    civilVenue: civilRow?.location || '',
    civilJudge: civilRow?.juez_oficial || '',
    civilNotes: civilRow?.notes || '',
    civilWitnesses: civilWitnessList.join(', '),
    civilWitnessList,
    civilRequirements: civilReqs.length > 0 ? civilReqs : undefined,
    civilHasMusic: Boolean(civilRow?.has_music || civilSongs.length > 0),
    civilMusicSongs: civilSongs,
    religiousEnabled:
      typeof existingStudio?.ceremonies?.religiousEnabled === 'boolean'
        ? existingStudio.ceremonies.religiousEnabled
        : Boolean(relRow && (relRow.temple_name || relRow.officiant || relRow.time || relSongs.length > 0 || relReadings.length > 0)),
    religiousDate: relRow?.date || weddingDate,
    religiousTime: relRow?.time || '',
    religiousVenue: relRow?.temple_name || '',
    religiousOfficiant: relRow?.officiant || '',
    religiousNotes: relRow?.notes || '',
    religiousMusicList: relSongs,
    religiousReadingsList: relReadings,
    religiousRequirements: relReqs.length > 0 ? relReqs : undefined
  };

  // 8. Documents: merge SQLite documents + files uploaded inside Nuevo Lazo (existingStudio.files)
  const dbFiles: FileItem[] = (seed.documents || []).map((d: any) => ({
    id: String(d.id),
    name: d.original_name || d.title || 'Documento',
    category:
      d.category === 'Contrato' || d.category === 'Comprobante' || d.category === 'Cotización' || d.category === 'Personal'
        ? d.category
        : 'Contrato',
    date: (d.created_at || new Date().toISOString()).split('T')[0],
    notes: d.notes || '',
    mimeType: d.mime_type || undefined,
    dataUrl: d.stored_filename ? `/uploads/${d.stored_filename}` : undefined
  }));
  const studioFiles: FileItem[] = Array.isArray(existingStudio?.files) ? existingStudio.files : [];
  const seenFileIds = new Set<string>();
  const files: FileItem[] = [];
  for (const f of [...studioFiles, ...dbFiles]) {
    if (!f || !f.id || seenFileIds.has(String(f.id))) continue;
    seenFileIds.add(String(f.id));
    files.push(f);
  }

  return {
    ...base,
    studioVersion: CURRENT_STUDIO_VERSION,
    style: existingStudio?.style || base.style,
    quotes: existingStudio?.quotes || base.quotes,
    contributions: existingStudio?.contributions || base.contributions,
    handoverItems: Array.isArray(existingStudio?.handoverItems) ? existingStudio.handoverItems : [],
    guests,
    tables,
    floorElements,
    civilTables: Array.isArray(existingStudio?.civilTables) ? existingStudio.civilTables : [],
    civilFloorElements: Array.isArray(existingStudio?.civilFloorElements) ? existingStudio.civilFloorElements : [],
    layoutSnapshots: Array.isArray(existingStudio?.layoutSnapshots) ? existingStudio.layoutSnapshots : [],
    vendors,
    checklist,
    timeline,
    civilTimeline: Array.isArray(existingStudio?.civilTimeline) ? existingStudio.civilTimeline : [],
    ceremonies,
    files
  };
}

export const WeddingProvider: React.FC<{ children: React.ReactNode; weddingDayMode?: boolean; previewAsNovios?: boolean }> = ({
  children,
  weddingDayMode = false,
  previewAsNovios = false
}) => {
  const { user, currentWedding, token, logout } = useAuth();
  const [wedding, setWedding] = useState<PersistedWeddingState | null>(null);
  const [flags, setFlags] = useState<WeddingFlags>(() => {
    const pkg = currentWedding?.package_type || '';
    const isAdmin = !previewAsNovios && user?.role !== 'NOVIOS';
    const isVirtualNovios =
      !isAdmin &&
      Boolean(!pkg || pkg.toLowerCase().includes('virtual') || pkg.toLowerCase().includes('autónomo'));
    return {
      isAdmin,
      isVirtualNovios,
      hasWhatsappRsvp: Boolean((currentWedding as any)?.has_whatsapp_rsvp),
      hasLayout2d: Boolean((currentWedding as any)?.has_layout_2d),
      isLockedForNovios: !isVirtualNovios && Boolean((currentWedding as any)?.is_locked_for_novios),
      finalSnapshotAt: (currentWedding as any)?.final_snapshot_at || null,
      whatsappGroupUrl: (currentWedding as any)?.whatsapp_group_url || null,
      packageType: pkg
    };
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const saveTimerRef = useRef<number | null>(null);
  const weddingIdRef = useRef<string | null>(null);
  const dirtyKeysRef = useRef<Set<string>>(new Set());
  const savingInFlightRef = useRef(false);

  const fetchLatestStudio = (weddingId: string, silent: boolean) => {
    if (!weddingId || !token) return;
    if (silent && (savingInFlightRef.current || saveTimerRef.current !== null || dirtyKeysRef.current.size > 0)) {
      return;
    }
    if (!silent) setLoading(true);
    fetch(`/api/weddings/${weddingId}/novios-studio`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store'
    })
      .then(res => (res.ok ? res.json() : Promise.reject(new Error('No se pudo cargar la boda'))))
      .then(data => {
        if (weddingIdRef.current !== weddingId) return;
        // If user started editing locally while silent fetch was in flight, don't clobber local edits
        if (silent && (savingInFlightRef.current || saveTimerRef.current !== null || dirtyKeysRef.current.size > 0)) {
          return;
        }
        const pkg = data.wedding?.package_type || currentWedding?.package_type || '';
        const isAdmin = !previewAsNovios && user?.role !== 'NOVIOS';
        const isVirtualNovios =
          !isAdmin &&
          Boolean(!pkg || pkg.toLowerCase().includes('virtual') || pkg.toLowerCase().includes('autónomo'));
        setFlags({
          isAdmin,
          isVirtualNovios,
          hasWhatsappRsvp: Boolean(data.wedding?.has_whatsapp_rsvp),
          hasLayout2d: Boolean(data.wedding?.has_layout_2d),
          isLockedForNovios: !isVirtualNovios && Boolean(data.wedding?.is_locked_for_novios),
          finalSnapshotAt: data.wedding?.final_snapshot_at || null,
          whatsappGroupUrl: data.wedding?.whatsapp_group_url || null,
          packageType: pkg
        });
        // ALWAYS hydrate operational tables live from SQLite so Admin <-> Novios stay 100% in sync!
        const hydrated = hydrateWeddingFromLegacyDb(data, data.studio);
        setWedding(hydrated);
      })
      .catch(err => {
        console.error('Error loading novios studio:', err);
        if (!silent && weddingIdRef.current === weddingId && currentWedding) {
          const fallback = hydrateWeddingFromLegacyDb({ wedding: currentWedding, seedFromDb: {} });
          setWedding(fallback);
        }
      })
      .finally(() => {
        if (!silent && weddingIdRef.current === weddingId) setLoading(false);
      });
  };

  useEffect(() => {
    const weddingId = currentWedding?.id;
    weddingIdRef.current = weddingId || null;
    dirtyKeysRef.current.clear();
    setSaving(false);

    if (!weddingId || !token) {
      setWedding(null);
      setLoading(false);
      return;
    }

    setWedding(null);
    fetchLatestStudio(weddingId, false);

    // Live sync: silently refresh when returning to tab or every 20s while visible & idle
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible' && weddingIdRef.current) {
        fetchLatestStudio(weddingIdRef.current, true);
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    const pollInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible' && weddingIdRef.current) {
        fetchLatestStudio(weddingIdRef.current, true);
      }
    }, 20000);

    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.clearInterval(pollInterval);
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [currentWedding?.id, token]);

  const schedulePersist = (nextState: PersistedWeddingState) => {
    const weddingId = weddingIdRef.current;
    if (!weddingId || !token) return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    setSaving(true);
    const payload = { ...nextState, studioVersion: CURRENT_STUDIO_VERSION };
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      const changedKeys = Array.from(dirtyKeysRef.current);
      dirtyKeysRef.current.clear();
      savingInFlightRef.current = true;
      fetch(`/api/weddings/${weddingId}/novios-studio`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          studio: payload,
          ...(changedKeys.length > 0 ? { changedKeys } : {})
        })
      })
        .then(res => {
          if (!res.ok) {
            changedKeys.forEach(k => dirtyKeysRef.current.add(k));
            console.error(`Error persisting novios studio: HTTP ${res.status}`);
          }
        })
        .catch(err => {
          changedKeys.forEach(k => dirtyKeysRef.current.add(k));
          console.error('Error persisting novios studio:', err);
        })
        .finally(() => {
          savingInFlightRef.current = false;
          setSaving(false);
        });
    }, 500);
  };

  const updateWedding = (updater: (prev: WeddingState) => WeddingState) => {
    // Hard frontend guard: if wedding is frozen for Novios, block all edits cleanly
    if (!flags.isAdmin && flags.isLockedForNovios) {
      return;
    }
    setWedding(prev => {
      if (!prev) return prev;
      const updated = updater(prev);
      const protectedWeddingDayKeys = new Set(['tables', 'guests', 'floorElements', 'civilTables', 'civilFloorElements']);
      const safeUpdated: WeddingState = weddingDayMode
        ? {
            ...updated,
            tables: prev.tables,
            guests: prev.guests,
            floorElements: prev.floorElements,
            civilTables: prev.civilTables,
            civilFloorElements: prev.civilFloorElements
          }
        : updated;
      let hasAllowedChange = false;
      const keys = Object.keys(safeUpdated) as Array<keyof WeddingState>;
      for (const k of keys) {
        if (safeUpdated[k] !== prev[k]) {
          if (weddingDayMode && protectedWeddingDayKeys.has(String(k))) continue;
          dirtyKeysRef.current.add(String(k));
          hasAllowedChange = true;
        }
      }
      if (!hasAllowedChange) return prev;
      const next: PersistedWeddingState = {
        ...safeUpdated,
        studioVersion: CURRENT_STUDIO_VERSION
      };
      schedulePersist(next);
      return next;
    });
  };

  const startNewWedding = (profile: WeddingProfile) => {
    const next: PersistedWeddingState = {
      ...createInitialWeddingState(profile),
      studioVersion: CURRENT_STUDIO_VERSION
    };
    setWedding(next);
    schedulePersist(next);
  };

  const loadDemoWedding = () => {};

  const exitToLanding = () => {
    logout();
  };

  return (
    <WeddingContext.Provider
      value={{ wedding, flags, loading, saving, updateWedding, startNewWedding, loadDemoWedding, exitToLanding }}
    >
      {children}
    </WeddingContext.Provider>
  );
};

export const useWedding = (): WeddingContextValue => {
  const ctx = useContext(WeddingContext);
  if (!ctx) throw new Error('useWedding must be used inside WeddingProvider');
  return ctx;
};
