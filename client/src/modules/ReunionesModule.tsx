import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { sanitizeMinutaHtml, minutaToPlainText } from '../utils/richText';
import { Meeting, PackageInfo } from '../types';
import {
  CalendarCheck2, Plus, Clock, Users, CheckCircle2,
  AlertCircle, MessageSquare, ChevronRight, Check, Sparkles, X, ChevronDown,
  Video, ExternalLink, Bot, FileText, AlertTriangle
} from 'lucide-react';

export const ReunionesModule: React.FC = () => {
  const { currentWedding, token, user } = useAuth();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [packageInfo, setPackageInfo] = useState<PackageInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPackageExpanded, setIsPackageExpanded] = useState(false);

  // New Meeting / Request Meeting Modal
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    date: new Date().toISOString().split('T')[0],
    time: '11:00',
    notes: '',
    meet_url: ''
  });
  const [formError, setFormError] = useState('');

  // Propose 2 Slots Modal (For Team when requested date is not available)
  const [proposingMeeting, setProposingMeeting] = useState<Meeting | null>(null);
  const [slot1, setSlot1] = useState({ date: '', time: '16:00', note: 'Opción A (Tarde)' });
  const [slot2, setSlot2] = useState({ date: '', time: '11:00', note: 'Opción B (Mañana)' });

  // Details / Meeting Notes Modal
  const [viewingMeeting, setViewingMeeting] = useState<Meeting | null>(null);
  const [meetingNotes, setMeetingNotes] = useState({
    agreements: '',
    pending_tasks: '',
    notes: '',
    meet_url: '',
    summary: '',
    status: 'PROGRAMADA'
  });
  const [rawTranscript, setRawTranscript] = useState('');
  const [isAiProcessing, setIsAiProcessing] = useState(false);

  // Clean Minuta pending rows (synced on Guardar Minuta -> Novios Checklist or Internal Planners Checklist)
  const [dispatchRows, setDispatchRows] = useState<
    Array<{ id: string; title: string; target: 'NOVIOS' | 'NOVIA' | 'NOVIO' | 'PLANNERS'; due_date: string; sent?: boolean }>
  >([]);
  const [pasteBoxOpen, setPasteBoxOpen] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');
  const [savingMinuta, setSavingMinuta] = useState(false);
  const [editingClosedMinuta, setEditingClosedMinuta] = useState(false);
  const agreementsEditorRef = useRef<HTMLDivElement | null>(null);

  const isAdmin = user?.role === 'ADMINISTRADOR';
  const todayIsoDate = new Date().toISOString().split('T')[0];
  const isClosedMeeting = Boolean(
    viewingMeeting &&
      (viewingMeeting.status === 'REALIZADA' || (Boolean(viewingMeeting.date) && viewingMeeting.date < todayIsoDate))
  );
  const isMinutaReadOnly =
    user?.role === 'NOVIOS' ||
    user?.role === 'STAFF' ||
    (isClosedMeeting && (!isAdmin || !editingClosedMinuta));

  const applyFormat = (command: string, value?: string) => {
    if (!agreementsEditorRef.current) return;
    agreementsEditorRef.current.focus();
    try {
      document.execCommand(command, false, value);
      const html = agreementsEditorRef.current?.innerHTML || '';
      setMeetingNotes(prev => ({ ...prev, agreements: html }));
    } catch {}
  };

  const parsePendingLinesToRows = (rawText: string) => {
    const lines = String(rawText || '')
      .split(/\r?\n/)
      .map(l => l.replace(/^[\s•▫▪○●\-\*\d\.\)]+/, '').trim())
      .filter(l => l.length > 2);
    return lines.map((rawLine, idx) => {
      const lower = rawLine.toLowerCase();
      const target: 'NOVIOS' | 'NOVIA' | 'NOVIO' | 'PLANNERS' =
        /^\s*\[?vlb\]?/i.test(rawLine) ||
        lower.includes('[vlb]') ||
        lower.includes('planner') ||
        lower.includes('coordinador') ||
        lower.includes('scarlette')
          ? 'PLANNERS'
          : 'NOVIOS';
      const cleanTitle = rawLine.replace(/^(?:\s*\[?vlb\]?[\s:\-]*)+/i, '').trim();
      return { id: `dr_${Date.now()}_${idx}`, title: cleanTitle || rawLine, target, due_date: '', sent: false };
    });
  };

  useEffect(() => {
    if (viewingMeeting) {
      setPasteBoxOpen(false);
      setPasteDraft('');
      setEditingClosedMinuta(false);
      // If an older meeting stored text only in summary, merge it into agreements so user sees everything in 1 clean box
      const initialRich = sanitizeMinutaHtml(viewingMeeting.agreements || viewingMeeting.summary || '');
      if (!viewingMeeting.agreements && viewingMeeting.summary) {
        setMeetingNotes(prev => ({
          ...prev,
          agreements: initialRich,
          summary: ''
        }));
      }
      setTimeout(() => {
        if (agreementsEditorRef.current) {
          agreementsEditorRef.current.innerHTML = initialRich;
        }
      }, 0);
      setDispatchRows(parsePendingLinesToRows(viewingMeeting.pending_tasks || ''));
    } else {
      setDispatchRows([]);
      setPasteBoxOpen(false);
      setPasteDraft('');
      setEditingClosedMinuta(false);
    }
  }, [viewingMeeting?.id]);

  // Populate contentEditable when Admin clicks "Editar minuta" on a closed meeting
  useEffect(() => {
    if (viewingMeeting && editingClosedMinuta) {
      const html = sanitizeMinutaHtml(meetingNotes.agreements || viewingMeeting.agreements || viewingMeeting.summary || '');
      setTimeout(() => {
        if (agreementsEditorRef.current) {
          agreementsEditorRef.current.innerHTML = html;
        }
      }, 0);
    }
  }, [editingClosedMinuta]);

  const parseAcceptedList = (m: Meeting): Array<{ userId: string; userName: string; role: string; acceptedAt: string }> => {
    try {
      if (Array.isArray(m.accepted_by)) return m.accepted_by;
      if (typeof m.accepted_by === 'string' && m.accepted_by.trim()) {
        return JSON.parse(m.accepted_by);
      }
      return [];
    } catch {
      return [];
    }
  };

  const fetchMeetings = async () => {
    if (!currentWedding || !token) return;
    try {
      const res = await fetch(`/api/weddings/${currentWedding.id}/meetings`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setMeetings(data.meetings || []);
        setPackageInfo(data.packageInfo);
      }
    } catch (err) {
      console.error('Error fetching meetings:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMeetings();
  }, [currentWedding, token]);

  // Conflict detection within +/- 45 minutes
  const getConflictWarning = (targetDate: string, targetTime: string, excludeId?: string) => {
    if (!targetDate || !targetTime) return null;
    const [tH, tM] = targetTime.split(':').map(Number);
    const targetMinutes = tH * 60 + (tM || 0);

    for (const m of meetings) {
      if (excludeId && m.id === excludeId) continue;
      if (m.status === 'CANCELADA') continue;
      if (m.date === targetDate && m.time) {
        const [mH, mM] = m.time.split(':').map(Number);
        const mMinutes = mH * 60 + (mM || 0);
        if (Math.abs(targetMinutes - mMinutes) < 45) {
          return `Atención: Ya existe la reunión "${m.title}" agendada a las ${m.time} hrs (${m.status}).`;
        }
      }
    }
    return null;
  };

  const scheduleConflictAlert = useMemo(() => {
    return getConflictWarning(formData.date, formData.time);
  }, [formData.date, formData.time, meetings]);

  const handleCreateMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!formData.title || !formData.date || !formData.time) {
      setFormError('Título, fecha y hora son obligatorios.');
      return;
    }

    try {
      const res = await fetch(`/api/weddings/${currentWedding!.id}/meetings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(formData)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setShowScheduleModal(false);
      setFormData({
        title: '',
        date: new Date().toISOString().split('T')[0],
        time: '11:00',
        notes: '',
        meet_url: ''
      });
      await fetchMeetings();
    } catch (err: any) {
      setFormError(err.message);
    }
  };

  // Team accepts meeting - requires 2 coordinators/admins
  const handleAcceptMeeting = async (meetingId: string) => {
    try {
      const res = await fetch(`/api/weddings/${currentWedding!.id}/meetings/${meetingId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ action: 'ACCEPT_HORARIO' })
      });
      const data = await res.json();
      if (res.ok) {
        if (data.meeting?.status === 'PROGRAMADA') {
          alert('¡Horario confirmado con éxito! Con tu aceptación se completaron las 2 requeridas y la sesión ha quedado PROGRAMADA.');
        } else {
          alert('Aceptación de horario registrada. La sesión pasará a PROGRAMADA una vez que otro coordinador o administrador acepte.');
        }
        fetchMeetings();
      } else {
        alert(data.error || 'Error al procesar la aceptación.');
      }
    } catch (err: any) {
      alert(err.message || 'Error de conexión.');
    }
  };

  // Team submits 2 alternative slots
  const handleSendAlternativeSlots = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proposingMeeting) return;
    try {
      const res = await fetch(`/api/weddings/${currentWedding!.id}/meetings/${proposingMeeting.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          proposed_slots: [slot1, slot2]
        })
      });
      if (res.ok) {
        setProposingMeeting(null);
        fetchMeetings();
      }
    } catch {}
  };

  // AI-powered Minuta Generator
  const handleGenerateAiMinuta = () => {
    if (!rawTranscript.trim()) return;
    setIsAiProcessing(true);

    setTimeout(() => {
      const lines = rawTranscript.split('\n').map(l => l.trim()).filter(Boolean);
      const newAgreements: string[] = [];
      const newTasks: string[] = [];
      const generalSummary: string[] = [];

      lines.forEach(line => {
        const lower = line.toLowerCase();
        if (lower.includes('acuerdo') || lower.includes('definir') || lower.includes('queda') || lower.includes('aprob') || lower.includes('precio') || lower.includes('costo') || lower.includes('pact')) {
          newAgreements.push(line.replace(/^[-*•\d.]+\s*/, ''));
        } else if (lower.includes('tarea') || lower.includes('pendiente') || lower.includes('enviar') || lower.includes('revisar') || lower.includes('cotizar') || lower.includes('llamar') || lower.includes('dar seguimiento')) {
          newTasks.push(line.replace(/^[-*•\d.]+\s*/, ''));
        } else {
          generalSummary.push(line.replace(/^[-*•\d.]+\s*/, ''));
        }
      });

      const formattedSummary = `Resumen Ejecutivo de Sesión (${new Date().toLocaleDateString('es-MX')}):\n` +
        (generalSummary.length > 0 ? generalSummary.slice(0, 4).map(s => `• ${s}`).join('\n') : '• Sesión de coordinación y avance general.');

      const formattedAgreements = (meetingNotes.agreements ? meetingNotes.agreements + '\n\n' : '') +
        (newAgreements.length > 0 
          ? newAgreements.map(a => `✓ ${a}`).join('\n')
          : `✓ Se revisaron y validaron los puntos acordados en la videollamada.`);

      const formattedTasks = (meetingNotes.pending_tasks ? meetingNotes.pending_tasks + '\n\n' : '') +
        (newTasks.length > 0
          ? newTasks.map(t => `▫ ${t}`).join('\n')
          : `▫ Seguimiento general y confirmación con proveedores.`);

      setMeetingNotes(prev => ({
        ...prev,
        agreements: formattedAgreements,
        pending_tasks: formattedTasks,
        summary: formattedSummary
      }));
      setIsAiProcessing(false);
    }, 500);
  };

  // Novios selects an alternative slot
  const handleSelectSlot = async (meetingId: string, slot: { date: string; time: string }) => {
    try {
      const res = await fetch(`/api/weddings/${currentWedding!.id}/meetings/${meetingId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          selected_slot: slot
        })
      });
      if (res.ok) fetchMeetings();
    } catch {}
  };

  // Save minuta + automatically dispatch pending items to Novios / Planners checklists in 1 click
  const handleSaveNotes = async () => {
    if (!viewingMeeting || !currentWedding || !token) return;
    setSavingMinuta(true);
    try {
      const cleanRows = dispatchRows.filter(r => r.title.trim());
      const serializedPending = cleanRows
        .map(r => `• ${r.target === 'PLANNERS' ? '[VLB] ' : ''}${r.title.trim()}`)
        .join('\n');

      const rawEditorHtml = agreementsEditorRef.current ? agreementsEditorRef.current.innerHTML : meetingNotes.agreements;
      const cleanAgreementsHtml = sanitizeMinutaHtml(rawEditorHtml);

      const res = await fetch(`/api/weddings/${currentWedding.id}/meetings/${viewingMeeting.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          ...meetingNotes,
          agreements: cleanAgreementsHtml,
          pending_tasks: serializedPending,
          summary: ''
        })
      });

      if (cleanRows.length > 0) {
        await fetch(`/api/weddings/${currentWedding.id}/meetings/${viewingMeeting.id}/dispatch-tasks`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            items: cleanRows.map(r => ({
              title: r.title.trim(),
              target: r.target,
              due_date: r.due_date || undefined
            }))
          })
        }).catch(() => {});
      }

      if (res.ok) {
        setViewingMeeting(null);
        fetchMeetings();
      }
    } catch {
    } finally {
      setSavingMinuta(false);
    }
  };

  const isNovios = user?.role === 'NOVIOS';
  const isPlannerVirtual = Boolean(
    isNovios &&
    currentWedding?.package_type &&
    (currentWedding.package_type.toLowerCase().includes('virtual') ||
     currentWedding.package_type.toLowerCase().includes('autónomo') ||
     packageInfo?.packageName?.toLowerCase().includes('virtual'))
  );

  const vivaLaBrideWhatsAppUrl =
    'https://wa.me/528128663440?text=' +
    encodeURIComponent(`¡Hola Lazo Studio! Soy cliente de Lazo Studio (${currentWedding?.name || 'mi boda'}) y me gustaría cotizar el acompañamiento y coordinación presencial para mi evento.`);

  return (
    <div className="space-y-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] uppercase tracking-[0.2em] font-semibold text-[#8A7E72]">
            Coordinación y Sesiones Estratégicas
          </span>
          <h2 className="font-novios text-3xl sm:text-4xl text-[#4E3841] mt-1 tracking-tight">
            Información & Reuniones
          </h2>
          <p className="text-xs sm:text-sm text-[#8A7E72] mt-1.5 leading-relaxed font-light">
            Acompañamiento directivo, minutas de planeación y sesiones de dirección para tu gran día.
          </p>
        </div>

        <div className="flex items-center space-x-2.5">
          <a
            href={vivaLaBrideWhatsAppUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-white hover:bg-[#FAF7F6] text-[#4E3841] text-xs font-medium rounded-full border border-[#ECE2E4] transition shadow-2xs cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#2B5235]" />
            <span>Línea Concierge</span>
          </a>
          {(!isNovios || (packageInfo && packageInfo.maxMeetings > 0)) && (
            <button
              onClick={() => setShowScheduleModal(true)}
              className="inline-flex items-center space-x-1.5 px-4 py-2 bg-[#8F606A] hover:bg-[#7B505A] text-white text-xs font-medium rounded-full shadow-2xs transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isNovios ? 'Solicitar Reunión' : 'Agendar Reunión'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Servicios Privados y Acompañamiento Concierge para Modalidad Digital */}
      {isPlannerVirtual && (
        <div className="bg-[#FAF7F6] rounded-3xl p-6 sm:p-8 border border-[#ECE2E4] shadow-2xs relative overflow-hidden space-y-6">
          {/* Top Badge & Subtitle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium bg-white text-[#8C767E] border border-[#ECE2E4] shadow-2xs">
              <span className="w-1.5 h-1.5 rounded-full bg-[#6E8C70]" />
              <span className="font-medium text-[#4E3841]">Modalidad Digital Concierge</span>
              <span className="text-[#EFE8E1]">·</span>
              <span className="text-[#8A7E72]">Respaldo Viva la Bride</span>
            </div>
            <span className="text-[10px] font-semibold text-[#8A7E72] uppercase tracking-[0.2em] hidden sm:inline-block">
              Servicios Privados de Atelier
            </span>
          </div>

          {/* Headline & Context */}
          <div className="max-w-2xl space-y-2">
            <h3 className="font-novios text-2xl sm:text-3xl text-[#4E3841] font-normal tracking-tight">
              Acompañamiento y Dirección Técnica Presencial
            </h3>
            <p className="text-xs sm:text-sm text-[#8C767E] leading-relaxed font-light">
              Tu plataforma digital te brinda autonomía y orden total. Si en cualquier momento deseas que el equipo directivo de Viva la Bride supervise tiempos en sitio o requieres una sesión de dirección estratégica, cuentas con acceso preferencial a nuestros servicios especializados.
            </p>
          </div>

          {/* 3 Bento Luxury Tiles */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
            {/* Pilar 1 */}
            <div className="bg-white p-6 rounded-2xl border border-[#ECE2E4] shadow-2xs flex flex-col justify-between group hover:border-[#C48B81] transition-all">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="font-novios text-2xl text-[#C48B81]">01</span>
                  <span className="text-[10px] uppercase tracking-[0.14em] font-medium text-[#8A7E72] bg-[#FAF7F6] px-2.5 py-0.5 rounded-full border border-[#ECE2E4]">
                    Estrategia
                  </span>
                </div>
                <h4 className="font-novios text-lg text-[#4E3841] mb-1.5 group-hover:text-[#A86B60] transition-colors">
                  Asesoría Personalizada
                </h4>
                <p className="text-xs text-[#8C767E] leading-relaxed font-light">
                  Sesiones directas 1 a 1 con una Wedding Planner para afinar cada rubro de presupuesto, selección y negociación con proveedores clave.
                </p>
              </div>
              <div className="pt-4 mt-3 border-t border-[#FAF8F5] flex items-center text-[11px] font-medium text-[#C48B81]">
                <span>Sesión individual bajo demanda →</span>
              </div>
            </div>

            {/* Pilar 2 */}
            <div className="bg-white p-6 rounded-2xl border border-[#ECE2E4] shadow-2xs flex flex-col justify-between group hover:border-[#C48B81] transition-all">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="font-novios text-2xl text-[#C48B81]">02</span>
                  <span className="text-[10px] uppercase tracking-[0.14em] font-medium text-[#8A7E72] bg-[#FAF7F6] px-2.5 py-0.5 rounded-full border border-[#ECE2E4]">
                    Logística
                  </span>
                </div>
                <h4 className="font-novios text-lg text-[#4E3841] mb-1.5 group-hover:text-[#A86B60] transition-colors">
                  Minuto a Minuto & Locación
                </h4>
                <p className="text-xs text-[#8C767E] leading-relaxed font-light">
                  Revisión técnica de contratos, escaleta oficial de tiempos y alineación logística con la locación y el equipo operativo.
                </p>
              </div>
              <div className="pt-4 mt-3 border-t border-[#FAF8F5] flex items-center text-[11px] font-medium text-[#C48B81]">
                <span>Cronograma técnico oficial →</span>
              </div>
            </div>

            {/* Pilar 3 */}
            <div className="bg-white p-6 rounded-2xl border border-[#ECE2E4] shadow-2xs flex flex-col justify-between group hover:border-[#C48B81] transition-all">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="font-novios text-2xl text-[#C48B81]">03</span>
                  <span className="text-[10px] uppercase tracking-[0.14em] font-medium text-[#8A7E72] bg-[#FAF7F6] px-2.5 py-0.5 rounded-full border border-[#ECE2E4]">
                    Presencial
                  </span>
                </div>
                <h4 className="font-novios text-lg text-[#4E3841] mb-1.5 group-hover:text-[#A86B60] transition-colors">
                  Coordinación: El Gran Día
                </h4>
                <p className="text-xs text-[#8C767E] leading-relaxed font-light">
                  Presencia física del coordinador titular y equipo de staff en sitio para que tú y tu familia solo se dediquen a disfrutar.
                </p>
              </div>
              <div className="pt-4 mt-3 border-t border-[#FAF8F5] flex items-center text-[11px] font-medium text-[#C48B81]">
                <span>Staff y dirección en vivo →</span>
              </div>
            </div>
          </div>

          {/* Bottom Action Bar */}
          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[#ECE2E4]/80">
            <div className="flex items-center gap-2 text-xs text-[#8C767E] font-light">
              <span className="w-2 h-2 rounded-full bg-[#6E8C70]" />
              <span>Atención prioritaria con la dirección de Viva la Bride</span>
            </div>

            <a
              href={vivaLaBrideWhatsAppUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-[#8F606A] hover:bg-[#181514] text-white text-xs font-medium rounded-full shadow-2xs transition-all cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[#C48B81]" />
              <span>Consultar con Dirección de Viva la Bride</span>
            </a>
          </div>
        </div>
      )}

      {/* Expandable Package Allowance Banner */}
      {packageInfo && !isPlannerVirtual && (
        <div className="bg-white rounded-2xl border border-[#ECE2E4] shadow-xs overflow-hidden transition-all duration-200">
          <div
            onClick={() => setIsPackageExpanded(!isPackageExpanded)}
            className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 cursor-pointer hover:bg-[#FAF7F6]/50 transition select-none"
            title="Haz clic para desplegar u ocultar la información del paquete"
          >
            <div className="flex items-start space-x-3 min-w-0 flex-1">
              <div className="w-8 h-8 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] flex items-center justify-center text-[#C48B81] shrink-0 mt-0.5">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-bold text-[#C48B81] uppercase tracking-wider bg-[#F7EDEB] px-2 py-0.5 rounded border border-[#ECD9D5]">
                    {packageInfo.packageName}
                  </span>
                  <span className="text-xs font-semibold text-[#4E3841] leading-snug">
                    {packageInfo.description}
                  </span>
                </div>
                <p className="text-[11px] text-[#8A7E72] mt-1">
                  Tope acordado: <strong>
                    {packageInfo.maxMeetings >= 999
                      ? 'Reuniones ilimitadas'
                      : packageInfo.maxMeetings === 0
                      ? 'Sin reuniones incluidas (Autónomo)'
                      : `${packageInfo.maxMeetings} sesiones`}
                  </strong>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start md:self-center shrink-0 text-xs">
              <span className="px-3 py-1 rounded-xl bg-[#FAF7F6] text-[#4E3841] border border-[#ECE2E4] font-semibold">
                Agendadas: <strong>{packageInfo.usedMeetings}</strong>
              </span>
              {packageInfo.maxMeetings === 0 ? (
                <span className="px-3 py-1 rounded-xl bg-[#FAF7F5] text-[#8A7E72] border border-[#ECE2E4] font-semibold">
                  Reuniones no incluidas
                </span>
              ) : (
                <span className="px-3 py-1 rounded-xl bg-[#F7ECE8] text-[#A86B60] border border-[#E8D1CB] font-semibold">
                  Disponibles: <strong>{packageInfo.remainingMeetings}</strong>
                </span>
              )}
              <div className="p-1 rounded-lg text-[#8A7E72] hover:text-[#4E3841]">
                <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isPackageExpanded ? 'rotate-180' : ''}`} />
              </div>
            </div>
          </div>

          {/* Desplegable de información completa del paquete */}
          {isPackageExpanded && (
            <div className="px-4 pb-4 pt-2 border-t border-[#F5EFEB] bg-[#FCFAF7] space-y-3 animate-in fade-in duration-150">
              <div className="text-xs text-[#5A524C] leading-relaxed">
                <span className="font-semibold text-[#4E3841]">Alcance del paquete contratado:</span> {packageInfo.description}
              </div>

              {packageInfo.includes && packageInfo.includes.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#8A7E72]">
                    Servicios e Inclusiones Clave:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {packageInfo.includes.map((inc, i) => (
                      <div key={i} className="flex items-start space-x-2 text-xs text-[#4E3841] bg-white p-2 rounded-xl border border-[#ECE2E4]">
                        <Check className="w-3.5 h-3.5 text-[#6B8E6E] shrink-0 mt-0.5" />
                        <span>{inc}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Meetings List Section (Visible para todas las modalidades) */}
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[10px] uppercase tracking-[0.18em] font-semibold text-[#8A7E72]">
              Seguimiento Oficial
            </span>
            <h3 className="font-novios text-2xl text-[#4E3841] mt-0.5">
              Historial de Sesiones & Minutas
            </h3>
          </div>
          <span className="text-xs text-[#8A7E72] font-light">
            {meetings.length === 0 ? 'Sin sesiones registradas' : `${meetings.length} ${meetings.length === 1 ? 'sesión' : 'sesiones'}`}
          </span>
        </div>

        {loading ? (
          <div className="py-12 text-center text-[#8A7E72] text-xs font-light">
            Cargando sesiones...
          </div>
        ) : meetings.length === 0 ? (
          <div className="py-12 sm:py-16 px-4 text-center flex flex-col items-center justify-center bg-[#FAF7F6] rounded-2xl border border-[#ECE2E4]">
            <div className="w-12 h-12 rounded-full bg-white border border-[#ECE2E4] shadow-2xs flex items-center justify-center mb-3 text-[#C48B81]">
              <Sparkles className="w-5 h-5" />
            </div>
            <h4 className="font-novios text-xl text-[#4E3841] font-normal">
              Bitácora de Sesiones & Acuerdos Oficiales
            </h4>
            <p className="text-xs text-[#8C767E] max-w-md mt-2 font-light leading-relaxed">
              {isPlannerVirtual
                ? 'En tu modalidad digital, aquí quedará archivada cualquier minuta, acuerdo firmado o sesión estratégica 1 a 1 que lleves a cabo con tu Wedding Planner.'
                : 'No hay sesiones registradas aún. Solicita tu primera sesión de planeación con el equipo de coordinación.'}
            </p>
            <div className="mt-5 flex items-center gap-3">
              {(!isNovios || (packageInfo && packageInfo.maxMeetings > 0)) ? (
                <button
                  onClick={() => setShowScheduleModal(true)}
                  className="inline-flex items-center space-x-1.5 px-5 py-2.5 bg-[#8F606A] hover:bg-[#7B505A] text-white text-xs font-medium rounded-full shadow-2xs transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isNovios ? 'Solicitar Reunión' : 'Agendar Reunión'}</span>
                </button>
              ) : (
                <a
                  href={vivaLaBrideWhatsAppUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center space-x-1.5 px-5 py-2.5 bg-[#8F606A] hover:bg-[#181514] text-white text-xs font-medium rounded-full shadow-2xs transition cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-[#C48B81]" />
                  <span>Consultar con Dirección de Viva la Bride</span>
                </a>
              )}
            </div>
          </div>
        ) : (
          meetings.map(m => {
            const hasProposed = m.status === 'PROPUESTA' && m.proposed_slots && m.proposed_slots.length > 0;
            const acceptedList = parseAcceptedList(m);
            const hasCurrentUserAccepted = Boolean(user && acceptedList.some(a => a.userId === user.id));
            const canAcceptMeeting = !isNovios && (user?.role === 'ADMINISTRADOR' || user?.role === 'COORDINADOR');

            return (
              <div
                key={m.id}
                className="bg-white rounded-2xl p-6 border border-[#ECE2E4] shadow-xs hover:border-[#ECD9D5] transition space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-xs font-medium px-2.5 py-0.5 rounded-full ${
                        m.status === 'REALIZADA'
                          ? 'bg-[#E4ECE5] text-[#2B5235] border border-[#BDD4C1]'
                          : m.status === 'SOLICITADA'
                          ? 'bg-[#FAF3E8] text-[#7C5824] border border-[#E8D7B8] animate-pulse'
                          : m.status === 'PROPUESTA'
                          ? 'bg-[#F7EDEB] text-[#C48B81] border border-[#ECD9D5] font-semibold'
                          : 'bg-[#FAF7F6] text-[#4E3841] border border-[#ECE2E4]'
                      }`}>
                        {m.status}
                      </span>
                      <span className="text-xs text-[#8A7E72] font-light">Creada por: {m.created_by}</span>

                      {/* Google Meet Pill */}
                      {m.meet_url ? (
                        <a
                          href={m.meet_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 bg-[#4285F4]/10 hover:bg-[#4285F4]/20 text-[#1967D2] text-xs font-semibold rounded-full border border-[#4285F4]/30 transition"
                          title="Abrir reunión de Google Meet"
                        >
                          <Video className="w-3 h-3 text-[#1967D2]" />
                          <span>Google Meet</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      ) : (
                        <a
                          href="https://meet.google.com/new"
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center space-x-1 px-2.5 py-0.5 text-[11px] text-[#8A7E72] hover:text-[#1967D2] bg-[#FAF7F6] hover:bg-[#4285F4]/10 rounded-full border border-[#ECE2E4] transition"
                          title="Crear sala de Google Meet para esta sesión"
                        >
                          <Video className="w-3 h-3 text-[#8A7E72]" />
                          <span>+ Sala Meet</span>
                        </a>
                      )}
                    </div>

                    <h4 className="font-novios text-2xl text-[#4E3841] mt-2 font-normal">{m.title}</h4>

                    <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-xs text-[#5A524C] mt-2">
                      <div className="flex items-center space-x-2 font-medium">
                        <Clock className="w-3.5 h-3.5 text-[#8A7E72]" />
                        <span>{m.date} a las {m.time} hrs</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <Users className="w-3.5 h-3.5 text-[#8A7E72]" />
                        <span>{m.participants.join(', ')}</span>
                      </div>
                    </div>

                    {m.notes && (
                      <p className="text-xs text-[#5A524C] mt-3 italic bg-[#FAF7F6] p-3 rounded-xl border border-[#ECE2E4] leading-relaxed font-light">
                        {m.notes}
                      </p>
                    )}
                  </div>

                  {/* Actions according to role and status */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    {canAcceptMeeting && (m.status === 'SOLICITADA' || m.status === 'PROPUESTA') && (
                      <>
                        {hasCurrentUserAccepted ? (
                          <span className="inline-flex items-center space-x-1.5 px-3 py-2 bg-[#E4ECE5] text-[#2B5235] text-xs font-semibold rounded-xl border border-[#BDD4C1]">
                            <Check className="w-3.5 h-3.5" />
                            <span>Horario Aceptado ({acceptedList.length}/2)</span>
                          </span>
                        ) : (
                          <button
                            onClick={() => handleAcceptMeeting(m.id)}
                            className="px-4 py-2 bg-[#E4ECE5] hover:bg-[#D5E3D7] text-[#2B5235] text-xs font-bold uppercase tracking-wider rounded-xl border border-[#BDD4C1] transition shadow-xs cursor-pointer"
                            title="Aceptar este horario. Se requieren al menos 2 administradores/coordinadores para confirmar la cita."
                          >
                            Aceptar Horario ({acceptedList.length}/2)
                          </button>
                        )}

                        <button
                          onClick={() => {
                            setProposingMeeting(m);
                            setSlot1({ date: m.date, time: '16:00', note: 'Opción A (Tarde)' });
                            setSlot2({ date: m.date, time: '11:00', note: 'Opción B (Mañana)' });
                          }}
                          className="px-4 py-2 bg-[#FAF7F6] hover:bg-[#F3ECE2] text-[#4E3841] text-xs font-semibold rounded-xl border border-[#ECE2E4] transition cursor-pointer"
                        >
                          Proponer 2 Alternativas
                        </button>
                      </>
                    )}

                    <button
                      onClick={() => {
                        setViewingMeeting(m);
                        setMeetingNotes({
                          agreements: m.agreements || '',
                          pending_tasks: m.pending_tasks || '',
                          notes: m.notes || '',
                          meet_url: m.meet_url || '',
                          summary: m.summary || '',
                          status: m.status
                        });
                        setRawTranscript('');
                      }}
                      className="px-4 py-2 bg-[#FAF7F6] hover:bg-[#F3ECE2] text-[#4E3841] text-xs font-semibold rounded-xl border border-[#ECE2E4] transition cursor-pointer"
                    >
                      Ver Acuerdos y Minuta
                    </button>
                  </div>
                </div>

                {/* Condition: Planning team approvals strip (Foto 1) */}
                {(m.status === 'SOLICITADA' || m.status === 'PROPUESTA') && (
                  <div className="p-3.5 rounded-2xl bg-[#FAF7F6] border border-[#ECE2E4] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2">
                        <Users className="w-4 h-4 text-[#C48B81]" />
                        <span className="font-bold text-[#4E3841]">Aprobación del Equipo de Planeación:</span>
                        <span className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                          acceptedList.length >= 2
                            ? 'bg-[#E4ECE5] text-[#2B5235]'
                            : 'bg-[#FAF3E8] text-[#7C5824]'
                        }`}>
                          {acceptedList.length} de 2 coordinadores han aceptado
                        </span>
                      </div>
                      <p className="text-[11px] text-[#8A7E72]">
                        {acceptedList.length >= 2
                          ? '✓ Horario aprobado por 2 personas del equipo. La sesión está lista.'
                          : 'Condición activa: Tanto Administradores como Coordinadores involucrados deben aceptar la propuesta. La sesión se agenda automáticamente con 2 o más aceptaciones.'}
                      </p>
                      {acceptedList.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {acceptedList.map((acc, idx) => (
                            <span key={idx} className="bg-white px-2 py-0.5 rounded-md border border-[#ECE2E4] text-[11px] text-[#4E3841] font-medium">
                              ✓ {acc.userName} ({acc.role})
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* If PROPUESTA: show the 2 alternative options for Novios to pick! */}
                {hasProposed && (
                  <div className="mt-4 pt-4 border-t border-[#FAF8F5] bg-[#F7EDEB]/60 p-4 rounded-2xl border border-[#ECD9D5]">
                    <div className="text-xs font-bold text-[#C48B81] mb-2.5 flex items-center space-x-2">
                      <Sparkles className="w-4 h-4 text-[#C48B81]" />
                      <span>El equipo Viva la Bride ha propuesto 2 horarios alternativos para esta reunión:</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {m.proposed_slots!.map((slot, i) => (
                        <div
                          key={i}
                          className="bg-white p-3.5 rounded-xl border border-[#ECD9D5] flex items-center justify-between shadow-xs"
                        >
                          <div>
                            <div className="text-sm font-bold text-[#4E3841]">{slot.note || `Opción ${i + 1}`}</div>
                            <div className="text-xs text-[#8A7E72] font-mono mt-0.5">{slot.date} — {slot.time} hrs</div>
                          </div>

                          {isNovios && (
                            <button
                              onClick={() => handleSelectSlot(m.id, slot)}
                              className="px-3.5 py-1.5 bg-[#8F606A] hover:bg-[#7B505A] text-white text-xs font-bold rounded-lg transition"
                            >
                              Seleccionar
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Agreements preview if present */}
                {m.agreements && (
                  <div className="mt-4 pt-3 border-t border-[#FAF8F5] text-sm">
                    <span className="font-bold text-[#4E3841]">Acuerdos pactados:</span>{' '}
                    <span className="text-[#5A524C] line-clamp-2">{minutaToPlainText(m.agreements)}</span>
                  </div>
                )}
              </div>
            );
          })
        )}
        </div>

      {/* Modal: Solicitar / Agendar Reunión (Solo si está habilitado en su paquete o es Administrador/Coordinador) */}
      {showScheduleModal && (!isNovios || (packageInfo && packageInfo.maxMeetings > 0)) && (
        <div className="fixed inset-0 bg-[#8F606A]/40 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#ECE2E4]">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-serif text-2xl font-bold text-[#4E3841]">
                {isNovios ? 'Solicitar Reunión con Viva la Bride' : 'Agendar Nueva Reunión'}
              </h3>
              <button onClick={() => setShowScheduleModal(false)} className="text-[#8A7E72] hover:text-[#4E3841] p-1 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-[#8A7E72] mb-4 leading-relaxed">
              {isNovios
                ? 'El equipo de coordinación recibirá tu solicitud y confirmará la disponibilidad.'
                : 'Programa una sesión de planeación y asigna los participantes.'}
            </p>

            {formError && (
              <div className="mb-3 p-3 rounded-xl bg-rose-50 text-rose-800 text-sm border border-rose-200">
                {formError}
              </div>
            )}

            {/* Real-time Conflict Alert (Foto 3 / Extra req) */}
            {scheduleConflictAlert && (
              <div className="mb-3 p-3.5 rounded-xl bg-[#FAF4F0] text-[#8A6D5E] text-xs border border-[#ECE2E4] flex items-start space-x-2">
                <AlertTriangle className="w-4 h-4 text-[#C48B81] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-[#4E3841]">¡Alerta de empalme de horario!</div>
                  <div className="mt-0.5">{scheduleConflictAlert}</div>
                </div>
              </div>
            )}

            <form onSubmit={handleCreateMeeting} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#4E3841] mb-1.5 uppercase tracking-wider">Motivo o Título de la Sesión *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Revisión de Itinerario y Minuta Final"
                  value={formData.title}
                  onChange={e => setFormData({ ...formData, title: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-[#ECE2E4] rounded-xl text-sm text-[#4E3841] focus:outline-none focus:ring-2 focus:ring-[#C48B81]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#4E3841] mb-1.5 uppercase tracking-wider">Fecha Deseada *</label>
                  <input
                    type="date"
                    required
                    value={formData.date}
                    onChange={e => setFormData({ ...formData, date: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-[#ECE2E4] rounded-xl text-sm text-[#4E3841] focus:outline-none focus:ring-2 focus:ring-[#C48B81]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#4E3841] mb-1.5 uppercase tracking-wider">Hora Deseada *</label>
                  <input
                    type="time"
                    required
                    value={formData.time}
                    onChange={e => setFormData({ ...formData, time: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-[#ECE2E4] rounded-xl text-sm text-[#4E3841] focus:outline-none focus:ring-2 focus:ring-[#C48B81]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-[#4E3841] uppercase tracking-wider">Enlace de Google Meet (Opcional)</label>
                  <a
                    href="https://meet.google.com/new"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-[#1967D2] hover:underline inline-flex items-center space-x-1"
                  >
                    <Video className="w-3 h-3" />
                    <span>+ Crear sala Meet</span>
                  </a>
                </div>
                <input
                  type="url"
                  placeholder="https://meet.google.com/..."
                  value={formData.meet_url}
                  onChange={e => setFormData({ ...formData, meet_url: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-[#ECE2E4] rounded-xl text-sm text-[#4E3841] focus:outline-none focus:ring-2 focus:ring-[#C48B81]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#4E3841] mb-1.5 uppercase tracking-wider">Temas o Notas Previas</label>
                <textarea
                  rows={2}
                  placeholder="Puntos clave que te gustaría revisar en esta sesión..."
                  value={formData.notes}
                  onChange={e => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-[#ECE2E4] rounded-xl text-sm text-[#4E3841] focus:outline-none focus:ring-2 focus:ring-[#C48B81]"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-4 border-t border-[#ECE2E4]">
                <button
                  type="button"
                  onClick={() => setShowScheduleModal(false)}
                  className="px-4 py-2.5 text-sm font-semibold text-[#5A524C] hover:bg-[#FAF7F6] rounded-xl transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-bold uppercase tracking-wider bg-[#8F606A] hover:bg-[#7B505A] text-white rounded-xl shadow-xs transition"
                >
                  {isNovios ? 'Enviar Solicitud' : 'Agendar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Proponer 2 Alternativas (Team Only) */}
      {proposingMeeting && (
        <div className="fixed inset-0 bg-[#8F606A]/40 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#ECE2E4]">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-serif text-2xl font-bold text-[#4E3841]">
                Proponer 2 Alternativas
              </h3>
              <button onClick={() => setProposingMeeting(null)} className="text-[#8A7E72] hover:text-[#4E3841] p-1 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-[#8A7E72] mb-4 leading-relaxed">
              Si el horario solicitado por los novios no tiene disponibilidad, envía 2 alternativas para que seleccionen su preferida.
            </p>

            <form onSubmit={handleSendAlternativeSlots} className="space-y-4">
              {/* Slot 1 */}
              <div className="p-4 rounded-2xl bg-[#FAF7F6] border border-[#ECE2E4] space-y-2">
                <div className="text-xs font-bold text-[#4E3841] uppercase tracking-wider">Opción 1:</div>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="date"
                    required
                    value={slot1.date}
                    onChange={e => setSlot1({ ...slot1, date: e.target.value })}
                    className="px-3 py-2 border border-[#ECE2E4] rounded-xl text-sm bg-white text-[#4E3841]"
                  />
                  <input
                    type="time"
                    required
                    value={slot1.time}
                    onChange={e => setSlot1({ ...slot1, time: e.target.value })}
                    className="px-3 py-2 border border-[#ECE2E4] rounded-xl text-sm bg-white text-[#4E3841]"
                  />
                </div>
              </div>

              {/* Slot 2 */}
              <div className="p-4 rounded-2xl bg-[#FAF7F6] border border-[#ECE2E4] space-y-2">
                <div className="text-xs font-bold text-[#4E3841] uppercase tracking-wider">Opción 2:</div>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="date"
                    required
                    value={slot2.date}
                    onChange={e => setSlot2({ ...slot2, date: e.target.value })}
                    className="px-3 py-2 border border-[#ECE2E4] rounded-xl text-sm bg-white text-[#4E3841]"
                  />
                  <input
                    type="time"
                    required
                    value={slot2.time}
                    onChange={e => setSlot2({ ...slot2, time: e.target.value })}
                    className="px-3 py-2 border border-[#ECE2E4] rounded-xl text-sm bg-white text-[#4E3841]"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-4 border-t border-[#ECE2E4]">
                <button
                  type="button"
                  onClick={() => setProposingMeeting(null)}
                  className="px-4 py-2.5 text-sm font-semibold text-[#5A524C] hover:bg-[#FAF7F6] rounded-xl transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-bold uppercase tracking-wider bg-[#8F606A] hover:bg-[#7B505A] text-white rounded-xl shadow-xs transition"
                >
                  Enviar 2 Opciones a Novios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Ver / Editar Minuta y Pendientes */}
      {viewingMeeting && (
        <div className="fixed inset-0 bg-[#4E3841]/45 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-[#ECE2E4]">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-serif text-2xl font-bold text-[#4E3841]">
                    Minuta: {viewingMeeting.title}
                  </h3>
                  {isClosedMeeting && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-[#FAF7F6] border border-[#ECE2E4] text-[#8F606A]">
                      🔒 Minuta oficial
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#8A7E72] mt-0.5">
                  Fecha: {viewingMeeting.date} · {viewingMeeting.time} hrs
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingMeeting(null)}
                className="text-[#8A7E72] hover:text-[#4E3841] p-1.5 rounded-full hover:bg-[#FAF7F6] cursor-pointer transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-5 max-h-[75vh] overflow-y-auto pr-1">
              {/* Row 1: Status + Meet link side by side */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#8A7E72] mb-1 uppercase tracking-wider">
                    Estatus de la Sesión
                  </label>
                  <select
                    disabled={isMinutaReadOnly}
                    value={meetingNotes.status}
                    onChange={e => setMeetingNotes({ ...meetingNotes, status: e.target.value })}
                    className="w-full px-3.5 py-2 border border-[#ECE2E4] rounded-xl text-sm bg-white text-[#4E3841] focus:outline-none focus:border-[#C48B81] disabled:bg-[#FAF7F6]"
                  >
                    <option value="PROGRAMADA">PROGRAMADA</option>
                    <option value="SOLICITADA">SOLICITADA</option>
                    <option value="PROPUESTA">PROPUESTA</option>
                    <option value="REALIZADA">REALIZADA</option>
                    <option value="CANCELADA">CANCELADA</option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-bold text-[#8A7E72] uppercase tracking-wider">
                      Enlace de Google Meet
                    </label>
                    {meetingNotes.meet_url ? (
                      <a
                        href={meetingNotes.meet_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-[#8F606A] font-semibold hover:underline inline-flex items-center gap-1"
                      >
                        <Video className="w-3 h-3" />
                        <span>Abrir</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    ) : (
                      !isMinutaReadOnly && (
                        <a
                          href="https://meet.google.com/new"
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-[#8F606A] hover:underline inline-flex items-center gap-1"
                        >
                          <Video className="w-3 h-3" />
                          <span>Crear Meet</span>
                        </a>
                      )
                    )}
                  </div>
                  <input
                    type="url"
                    disabled={isMinutaReadOnly}
                    placeholder="https://meet.google.com/..."
                    value={meetingNotes.meet_url}
                    onChange={e => setMeetingNotes({ ...meetingNotes, meet_url: e.target.value })}
                    className="w-full px-3.5 py-2 border border-[#ECE2E4] rounded-xl text-sm bg-white text-[#4E3841] focus:outline-none focus:border-[#C48B81] disabled:bg-[#FAF7F6]"
                  />
                </div>
              </div>

              {/* Block 1: Minuta & Acuerdos (Editor enriquecido con negritas, títulos y viñetas; conserva formato de Gemini/Docs) */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-bold text-[#4E3841] uppercase tracking-wider">
                    Minuta, Resumen y Acuerdos
                  </label>
                  {!isMinutaReadOnly && (
                    <div className="inline-flex items-center gap-1 bg-[#FAF7F6] border border-[#ECE2E4] rounded-full px-1.5 py-1">
                      <button
                        type="button"
                        onMouseDown={e => {
                          e.preventDefault();
                          applyFormat('bold');
                        }}
                        className="px-2 py-0.5 rounded-full text-xs font-bold text-[#4E3841] hover:bg-white cursor-pointer transition"
                        title="Negritas (Cmd+B)"
                      >
                        B
                      </button>
                      <button
                        type="button"
                        onMouseDown={e => {
                          e.preventDefault();
                          applyFormat('italic');
                        }}
                        className="px-2 py-0.5 rounded-full text-xs italic font-serif text-[#4E3841] hover:bg-white cursor-pointer transition"
                        title="Cursiva (Cmd+I)"
                      >
                        I
                      </button>
                      <button
                        type="button"
                        onMouseDown={e => {
                          e.preventDefault();
                          applyFormat('underline');
                        }}
                        className="px-2 py-0.5 rounded-full text-xs underline text-[#4E3841] hover:bg-white cursor-pointer transition"
                        title="Subrayado"
                      >
                        U
                      </button>
                      <span className="w-px h-3.5 bg-[#ECE2E4] mx-0.5" />
                      <button
                        type="button"
                        onMouseDown={e => {
                          e.preventDefault();
                          applyFormat('formatBlock', 'H3');
                        }}
                        className="px-2 py-0.5 rounded-full text-[11px] font-semibold text-[#4E3841] hover:bg-white cursor-pointer transition"
                        title="Subtítulo"
                      >
                        Título
                      </button>
                      <button
                        type="button"
                        onMouseDown={e => {
                          e.preventDefault();
                          applyFormat('insertUnorderedList');
                        }}
                        className="px-2 py-0.5 rounded-full text-[11px] font-medium text-[#4E3841] hover:bg-white cursor-pointer transition"
                        title="Lista con viñetas"
                      >
                        • Lista
                      </button>
                      <button
                        type="button"
                        onMouseDown={e => {
                          e.preventDefault();
                          applyFormat('insertOrderedList');
                        }}
                        className="px-2 py-0.5 rounded-full text-[11px] font-medium text-[#4E3841] hover:bg-white cursor-pointer transition"
                        title="Lista numerada"
                      >
                        1. Lista
                      </button>
                    </div>
                  )}
                </div>
                {isMinutaReadOnly ? (
                  <div
                    className="w-full min-h-[150px] px-4 py-3 border border-[#ECE2E4] rounded-2xl text-sm leading-relaxed text-[#4E3841] bg-[#FAF7F6] [&_h3]:font-semibold [&_h3]:text-[15px] [&_h3]:mt-2.5 [&_h3]:mb-1 [&_h4]:font-semibold [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-1.5 [&_li]:my-0.5 [&_strong]:font-semibold [&_b]:font-semibold"
                    dangerouslySetInnerHTML={{
                      __html: sanitizeMinutaHtml(meetingNotes.agreements) || '<span class="text-[#8A7E72]">Sin acuerdos registrados.</span>'
                    }}
                  />
                ) : (
                  <div
                    ref={agreementsEditorRef}
                    contentEditable
                    suppressContentEditableWarning
                    onInput={e => {
                      const html = e.currentTarget?.innerHTML || '';
                      setMeetingNotes(prev => ({ ...prev, agreements: html }));
                    }}
                    onPaste={e => {
                      const html = e.clipboardData.getData('text/html');
                      if (html) {
                        e.preventDefault();
                        const clean = sanitizeMinutaHtml(html);
                        document.execCommand('insertHTML', false, clean);
                        const nextHtml = agreementsEditorRef.current?.innerHTML || '';
                        setMeetingNotes(prev => ({ ...prev, agreements: nextHtml }));
                      }
                    }}
                    data-placeholder="Pega aquí tal cual el resumen, notas y acuerdos de Gemini (conserva negritas y viñetas) o dale formato arriba..."
                    className="w-full min-h-[160px] max-h-[280px] overflow-y-auto px-4 py-3 border border-[#ECE2E4] rounded-2xl text-sm leading-relaxed text-[#4E3841] bg-[#FAF7F6]/60 focus:bg-white focus:outline-none focus:border-[#C48B81] empty:before:content-[attr(data-placeholder)] empty:before:text-[#8A7E72]/75 [&_h3]:font-semibold [&_h3]:text-[15px] [&_h3]:mt-2.5 [&_h3]:mb-1 [&_h4]:font-semibold [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-1.5 [&_li]:my-0.5 [&_strong]:font-semibold [&_b]:font-semibold"
                  />
                )}
              </div>

              {/* Block 2: Pendientes de la Reunión (1 sola lista limpia, ancho completo) */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-bold text-[#4E3841] uppercase tracking-wider">
                      Pendientes de esta Reunión
                    </label>
                    {!isMinutaReadOnly && (
                      <p className="text-[11px] text-[#8A7E72] mt-0.5">
                        Al guardar, cada pendiente se envía automáticamente al Checklist de <strong>Novios</strong> o de <strong>Equipo VLB (interno)</strong>.
                      </p>
                    )}
                  </div>
                  {!isMinutaReadOnly && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPasteBoxOpen(v => !v)}
                        className="px-3 py-1.5 rounded-full bg-[#FAF7F6] hover:bg-[#F2E8EA] border border-[#ECE2E4] text-[11px] font-semibold text-[#8F606A] cursor-pointer transition"
                      >
                        Pegar lista de Gemini
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDispatchRows(prev => [
                            ...prev,
                            { id: `dr_${Date.now()}`, title: '', target: 'NOVIOS', due_date: '', sent: false }
                          ])
                        }
                        className="px-3 py-1.5 rounded-full bg-white hover:bg-[#FAF7F6] border border-[#ECE2E4] text-[11px] font-semibold text-[#4E3841] cursor-pointer transition"
                      >
                        + Agregar
                      </button>
                    </div>
                  )}
                </div>

                {/* Quick paste helper for Gemini bullet lists */}
                {!isMinutaReadOnly && pasteBoxOpen && (
                  <div className="p-3.5 rounded-2xl bg-[#FAF7F6] border border-[#DFCED6] space-y-2.5">
                    <textarea
                      rows={3}
                      placeholder="Pega aquí las líneas de pendientes de Gemini (una por línea). Si dice [VLB] se asigna solo a Planners..."
                      value={pasteDraft}
                      onChange={e => setPasteDraft(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#ECE2E4] text-xs text-[#4E3841] focus:outline-none focus:border-[#C48B81]"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPasteBoxOpen(false);
                          setPasteDraft('');
                        }}
                        className="px-3 py-1 text-xs text-[#8A7E72] cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const parsed = parsePendingLinesToRows(pasteDraft);
                          if (parsed.length > 0) {
                            setDispatchRows(prev => [...prev, ...parsed]);
                          }
                          setPasteDraft('');
                          setPasteBoxOpen(false);
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-[#8F606A] hover:bg-[#774E57] text-white text-xs font-semibold cursor-pointer transition"
                      >
                        Convertir en pendientes
                      </button>
                    </div>
                  </div>
                )}

                {dispatchRows.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#ECE2E4] bg-[#FAF7F6]/60 px-4 py-5 text-center text-xs text-[#8A7E72]">
                    {isMinutaReadOnly
                      ? 'Sin pendientes registrados en esta sesión.'
                      : 'Sin pendientes aún. Usa "Pegar lista de Gemini" o "+ Agregar" para asignarlos a Novios o Equipo VLB.'}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {dispatchRows.map(row => (
                      <div
                        key={row.id}
                        className="p-3.5 rounded-2xl border border-[#ECE2E4] bg-[#FAF7F6]/60 space-y-2.5"
                      >
                        <input
                          type="text"
                          disabled={isMinutaReadOnly}
                          placeholder="Escribe el pendiente..."
                          value={row.title}
                          onChange={e =>
                            setDispatchRows(prev =>
                              prev.map(item => (item.id === row.id ? { ...item, title: e.target.value } : item))
                            )
                          }
                          className="w-full px-3 py-2 rounded-xl bg-white border border-[#ECE2E4] text-sm text-[#4E3841] focus:outline-none focus:border-[#C48B81] disabled:bg-transparent disabled:border-transparent disabled:px-0"
                        />
                        {!isMinutaReadOnly && (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="inline-flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() =>
                                  setDispatchRows(prev =>
                                    prev.map(item => (item.id === row.id ? { ...item, target: 'NOVIOS' } : item))
                                  )
                                }
                                className={`px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                                  row.target !== 'PLANNERS'
                                    ? 'bg-[#8F606A] text-white border-[#8F606A]'
                                    : 'bg-white text-[#4E3841] border-[#ECE2E4] hover:border-[#C48B81]'
                                }`}
                              >
                                Checklist Novios
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDispatchRows(prev =>
                                    prev.map(item => (item.id === row.id ? { ...item, target: 'PLANNERS' } : item))
                                  )
                                }
                                className={`px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                                  row.target === 'PLANNERS'
                                    ? 'bg-[#4E3841] text-white border-[#4E3841]'
                                    : 'bg-white text-[#4E3841] border-[#ECE2E4] hover:border-[#8F606A]'
                                }`}
                              >
                                Equipo VLB (Interno)
                              </button>
                            </div>

                            <div className="flex items-center gap-2">
                              <input
                                type="date"
                                value={row.due_date}
                                onChange={e =>
                                  setDispatchRows(prev =>
                                    prev.map(item => (item.id === row.id ? { ...item, due_date: e.target.value } : item))
                                  )
                                }
                                className="px-2.5 py-1 rounded-lg bg-white border border-[#ECE2E4] text-xs text-[#4E3841]"
                                title="Fecha límite (opcional)"
                              />
                              <button
                                type="button"
                                onClick={() => setDispatchRows(prev => prev.filter(item => item.id !== row.id))}
                                className="p-1.5 rounded-lg text-[#8A7E72] hover:text-rose-600 hover:bg-white cursor-pointer transition"
                                title="Quitar pendiente"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-[#ECE2E4]">
                <div className="text-[11px] text-[#8A7E72]">
                  {isClosedMeeting && !isAdmin && 'Minuta cerrada · Solo el administrador puede editarla.'}
                  {isClosedMeeting && isAdmin && !editingClosedMinuta && 'Modo lectura para evitar cambios accidentales.'}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setViewingMeeting(null)}
                    className="px-4 py-2.5 text-sm font-medium text-[#5A524C] hover:bg-[#FAF7F6] rounded-full transition cursor-pointer"
                  >
                    Cerrar
                  </button>
                  {isClosedMeeting && isAdmin && !editingClosedMinuta && (
                    <button
                      type="button"
                      onClick={() => setEditingClosedMinuta(true)}
                      className="px-5 py-2.5 text-sm font-semibold bg-[#FAF7F6] hover:bg-[#F2E8EA] text-[#8F606A] border border-[#DFCED6] rounded-full transition cursor-pointer"
                    >
                      Editar minuta
                    </button>
                  )}
                  {!isMinutaReadOnly && (
                    <button
                      type="button"
                      disabled={savingMinuta}
                      onClick={handleSaveNotes}
                      className="px-6 py-2.5 text-sm font-semibold bg-[#8F606A] hover:bg-[#774E57] disabled:opacity-50 text-white rounded-full shadow-xs transition cursor-pointer"
                    >
                      {savingMinuta ? 'Guardando...' : 'Guardar Minuta'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
