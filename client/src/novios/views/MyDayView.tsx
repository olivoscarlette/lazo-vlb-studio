import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Clock, MapPin, Pencil, Download, Sparkles, CheckCircle2, Circle, FileText, MessageSquare, Printer } from 'lucide-react';
import { useWedding } from '../context/WeddingContext';
import { useAuth } from '../../context/AuthContext';
import { CeremoniesSection } from '../components/CeremoniesSection';
import { HandoverSection } from '../components/HandoverSection';
import { Modal } from '../components/Modal';
import { VlbCoordinationModal } from '../components/VlbCoordinationModal';
import { TimelineItem } from '../types/lazo';
import { exportTimelinePdf, sortTimelineItems } from '../utils/pdfExport';
import { formatShortDate } from '../data/seedWedding';

export const MyDayView: React.FC<{ weddingDayMode?: boolean }> = ({ weddingDayMode = false }) => {
  const { wedding, flags, updateWedding } = useWedding();
  const { currentWedding } = useAuth();
  const [subTab, setSubTab] = useState<'itinerario' | 'entregas' | 'ceremonias'>('itinerario');
  const [timelineEvent, setTimelineEvent] = useState<'principal' | 'civil'>('principal');
  const [showVlbModal, setShowVlbModal] = useState(false);
  const [allowEditInDayMode, setAllowEditInDayMode] = useState(false);
  const [completedMoments, setCompletedMoments] = useState<Record<string, boolean>>({});
  const [showCallSheetModal, setShowCallSheetModal] = useState(false);
  const [callSheetVendorId, setCallSheetVendorId] = useState<string>('');
  const [callSheetSetupInfo, setCallSheetSetupInfo] = useState('');
  const [callSheetCoordContact, setCallSheetCoordContact] = useState(
    flags.isVirtualNovios ? '' : 'Coordinación Viva la Bride'
  );

  const liveStorageKey = `lazo_tl_done_${currentWedding?.id || 'default'}_${timelineEvent}`;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(liveStorageKey);
      setCompletedMoments(raw ? JSON.parse(raw) : {});
    } catch {
      setCompletedMoments({});
    }
  }, [liveStorageKey]);

  const toggleMomentDone = (id: string) => {
    setCompletedMoments(prev => {
      const next = { ...prev, [id]: !prev[id] };
      if (!next[id]) delete next[id];
      try {
        localStorage.setItem(liveStorageKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Add / Edit Timeline Modal
  const [showEventModal, setShowEventModal] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [eventForm, setEventForm] = useState({
    time: '18:00',
    title: '',
    location: '',
    notes: ''
  });

  if (!wedding) return null;

  const { profile, timeline, ceremonies } = wedding;
  const civilTimeline = wedding.civilTimeline ?? [];
  const handoverItems = wedding.handoverItems || [];
  const isNonWedding = Boolean(profile.eventType && !profile.eventType.toLowerCase().includes('boda'));
  const activeSubTab = isNonWedding && subTab === 'ceremonias' ? 'itinerario' : subTab;

  const weddingDayKey = (profile.weddingDate || '').slice(0, 10);
  const civilDayKey = (ceremonies.civilDate || '').slice(0, 10);
  const hasCivilTimeline = Boolean(
    !isNonWedding &&
      ((ceremonies.civilEnabled && (!civilDayKey || !weddingDayKey || civilDayKey !== weddingDayKey)) ||
        civilTimeline.length > 0)
  );
  const isCivilTimeline = hasCivilTimeline && timelineEvent === 'civil';
  const activeTimeline = sortTimelineItems(isCivilTimeline ? civilTimeline : timeline);

  const formatShortDate = (raw?: string) => {
    if (!raw) return '';
    const d = new Date(raw.length === 10 ? `${raw}T12:00:00` : raw);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
  };
  const principalDateShort = formatShortDate(profile.weddingDate);
  const civilDateShort = formatShortDate(ceremonies.civilDate);

  const openAddEvent = () => {
    setEditingEventId(null);
    setEventForm({
      time: isCivilTimeline ? ceremonies.civilTime || '18:00' : '18:00',
      title: '',
      location: isCivilTimeline ? ceremonies.civilVenue || '' : '',
      notes: ''
    });
    setShowEventModal(true);
  };

  const openEditEvent = (item: TimelineItem) => {
    setEditingEventId(item.id);
    setEventForm({
      time: item.time,
      title: item.title,
      location: item.location || '',
      notes: item.notes || ''
    });
    setShowEventModal(true);
  };

  const handleSaveEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventForm.title.trim()) return;

    if (editingEventId) {
      updateWedding(prev => {
        const list = isCivilTimeline ? prev.civilTimeline ?? [] : prev.timeline;
        const nextList = sortTimelineItems(
          list.map(item =>
            item.id === editingEventId
              ? {
                  ...item,
                  time: eventForm.time,
                  title: eventForm.title.trim(),
                  location: eventForm.location.trim(),
                  notes: eventForm.notes.trim()
                }
              : item
          )
        );
        return isCivilTimeline ? { ...prev, civilTimeline: nextList } : { ...prev, timeline: nextList };
      });
    } else {
      const nextItem: TimelineItem = {
        id: `tl_${Date.now()}`,
        time: eventForm.time,
        title: eventForm.title.trim(),
        location: eventForm.location.trim(),
        notes: eventForm.notes.trim()
      };
      updateWedding(prev => {
        const list = isCivilTimeline ? prev.civilTimeline ?? [] : prev.timeline;
        const nextList = sortTimelineItems([...list, nextItem]);
        return isCivilTimeline ? { ...prev, civilTimeline: nextList } : { ...prev, timeline: nextList };
      });
    }

    setShowEventModal(false);
    setEditingEventId(null);
  };

  const handleDeleteEvent = (id: string) => {
    updateWedding(prev =>
      isCivilTimeline
        ? { ...prev, civilTimeline: (prev.civilTimeline ?? []).filter(x => x.id !== id) }
        : { ...prev, timeline: prev.timeline.filter(x => x.id !== id) }
    );
    if (editingEventId === id) {
      setShowEventModal(false);
      setEditingEventId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] uppercase tracking-[0.2em] font-semibold text-[#8C767E]">
            {weddingDayMode ? 'Modo Día de la Boda · Operación en Vivo' : 'Logística del Evento'}
          </span>
          <h2 className="font-editorial text-3xl sm:text-4xl text-[#4E3841] mt-1">
            {weddingDayMode ? 'Modo Operación' : 'El Gran Día'}
          </h2>
        </div>

        {activeSubTab === 'itinerario' && (
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() =>
                isCivilTimeline
                  ? exportTimelinePdf(profile, civilTimeline, {
                      eventLabel: 'Boda Civil',
                      eventDate: ceremonies.civilDate || profile.weddingDate,
                      eventVenue: ceremonies.civilVenue || profile.city
                    })
                  : exportTimelinePdf(profile, timeline)
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-[#FAF7F6] text-[#4E3841] border border-[#ECE2E4] text-xs font-medium shadow-2xs transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#C48B81]" />
              <span>{isCivilTimeline ? 'PDF Civil' : 'PDF'}</span>
            </button>
            {(wedding.vendors || []).length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const firstId = wedding.vendors[0]?.id || '';
                  setCallSheetVendorId(prev => (wedding.vendors.some(v => v.id === prev) ? prev : firstId));
                  setShowCallSheetModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-[#FAF7F6] text-[#4E3841] border border-[#ECE2E4] text-xs font-medium shadow-2xs transition cursor-pointer"
                title="Generar Hoja de Llamado personalizada por proveedor (sin precios)"
              >
                <FileText className="w-3.5 h-3.5 text-[#C48B81]" />
                <span>Hoja de Llamado</span>
              </button>
            )}
            {weddingDayMode ? (
              <button
                type="button"
                onClick={() => setAllowEditInDayMode(prev => !prev)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium border transition cursor-pointer ${
                  allowEditInDayMode
                    ? 'bg-[#8F606A] text-white border-[#8F606A]'
                    : 'bg-white hover:bg-[#FAF7F6] text-[#6E605C] border-[#ECE2E4]'
                }`}
              >
                <Pencil className="w-3 h-3" />
                <span>{allowEditInDayMode ? 'Terminar edición' : 'Editar'}</span>
              </button>
            ) : null}
            {(!weddingDayMode || allowEditInDayMode) && (
              <button
                type="button"
                onClick={openAddEvent}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#8F606A] hover:bg-[#7B505A] text-white text-xs font-medium shadow-2xs transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar Momento</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Clean Sub-Tabs: Ceremonias (solo bodas) · Minuto a Minuto · Artículos & Entregas */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center p-1 bg-white rounded-full border border-[#ECE2E4] w-fit shadow-2xs gap-1">
          {!isNonWedding && (
            <button
              type="button"
              onClick={() => setSubTab('ceremonias')}
              className={`px-4 py-1.5 rounded-full text-[13px] font-medium transition cursor-pointer ${
                activeSubTab === 'ceremonias' ? 'bg-[#8F606A] text-white' : 'text-[#6E605C] hover:text-[#4E3841]'
              }`}
            >
              Ceremonias
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubTab('itinerario')}
            className={`px-4 py-1.5 rounded-full text-[13px] font-medium transition cursor-pointer ${
              activeSubTab === 'itinerario' ? 'bg-[#8F606A] text-white' : 'text-[#6E605C] hover:text-[#4E3841]'
            }`}
          >
            Minuto a Minuto ({hasCivilTimeline ? timeline.length + civilTimeline.length : timeline.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('entregas')}
            className={`px-4 py-1.5 rounded-full text-[13px] font-medium transition cursor-pointer ${
              activeSubTab === 'entregas' ? 'bg-[#8F606A] text-white' : 'text-[#6E605C] hover:text-[#4E3841]'
            }`}
          >
            Artículos &amp; Entregas ({handoverItems.length})
          </button>
        </div>

        {/* Dual-day Switcher: Boda Principal vs Boda Civil */}
        {activeSubTab === 'itinerario' && hasCivilTimeline && (
          <div className="flex flex-wrap sm:flex-nowrap items-center p-1 bg-[#FAF7F6] rounded-2xl sm:rounded-full border border-[#ECE2E4] shadow-2xs gap-1 max-w-full">
            <button
              type="button"
              onClick={() => setTimelineEvent('principal')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
                !isCivilTimeline
                  ? 'bg-[#8F606A] text-white shadow-2xs'
                  : 'text-[#6E605C] hover:text-[#4E3841]'
              }`}
            >
              <span>Boda Principal</span>
              {principalDateShort && (
                <span className={`text-[10px] ${!isCivilTimeline ? 'text-white/75' : 'text-[#8C7E79]'}`}>
                  · {principalDateShort}
                </span>
              )}
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                  !isCivilTimeline ? 'bg-white/20 text-white' : 'bg-white text-[#8C767E]'
                }`}
              >
                {timeline.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTimelineEvent('civil')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
                isCivilTimeline
                  ? 'bg-[#8F606A] text-white shadow-2xs'
                  : 'text-[#6E605C] hover:text-[#4E3841]'
              }`}
            >
              <span>Boda Civil</span>
              {civilDateShort && (
                <span className={`text-[10px] ${isCivilTimeline ? 'text-white/75' : 'text-[#8C7E79]'}`}>
                  · {civilDateShort}
                </span>
              )}
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                  isCivilTimeline ? 'bg-white/20 text-white' : 'bg-white text-[#8C767E]'
                }`}
              >
                {civilTimeline.length}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* SUB-TAB 2: CONTROL DE ARTÍCULOS & ENTREGAS (Recepción previa + Devolución al cierre) */}
      {activeSubTab === 'entregas' && (
        <HandoverSection
          profile={profile}
          items={handoverItems}
          onChange={nextItems =>
            updateWedding(prev => ({
              ...prev,
              handoverItems: nextItems
            }))
          }
        />
      )}

      {/* SUB-TAB 1: ITINERARIO EDITABLE / EN VIVO */}
      {activeSubTab === 'itinerario' && (() => {
        const doneCount = activeTimeline.filter(it => Boolean(completedMoments[it.id])).length;
        const nextPendingMoment = weddingDayMode
          ? activeTimeline.find(it => !completedMoments[it.id]) || null
          : null;
        return (
        <div className="space-y-4">
        {weddingDayMode && activeTimeline.length > 0 && (
          <div className="bg-[#FAF4F0] rounded-3xl p-5 border border-[#E6D2CB] shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            {nextPendingMoment ? (
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase tracking-[0.2em] font-semibold text-[#A86B60] bg-white px-2.5 py-0.5 rounded-full border border-[#EEDAD6]">
                    Siguiente Momento
                  </span>
                  <span className="text-[11px] text-[#8C767E]">
                    {doneCount} / {activeTimeline.length} completados
                  </span>
                </div>
                <div className="flex items-baseline gap-3 pt-0.5">
                  <span className="font-editorial text-2xl text-[#C48B81] shrink-0">
                    {nextPendingMoment.time}
                  </span>
                  <p className="font-editorial text-xl text-[#4E3841] truncate">
                    {nextPendingMoment.title}
                  </p>
                </div>
                {(nextPendingMoment.location || nextPendingMoment.notes) && (
                  <p className="text-xs text-[#6E605C]">
                    {nextPendingMoment.location ? `📍 ${nextPendingMoment.location}` : ''}
                    {nextPendingMoment.location && nextPendingMoment.notes ? ' · ' : ''}
                    {nextPendingMoment.notes || ''}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-0.5">
                <span className="text-[10px] uppercase tracking-[0.2em] font-semibold text-[#384C3A]">
                  ¡Itinerario completado!
                </span>
                <p className="font-editorial text-xl text-[#4E3841]">
                  Todos los momentos ({activeTimeline.length}/{activeTimeline.length}) han sido marcados como listos.
                </p>
              </div>
            )}
            {nextPendingMoment && (
              <button
                type="button"
                onClick={() => toggleMomentDone(nextPendingMoment.id)}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-[#384C3A] hover:bg-[#2B3B2D] text-white text-xs font-semibold shadow-xs transition cursor-pointer shrink-0"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Marcar listo</span>
              </button>
            )}
          </div>
        )}
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#ECE2E4] shadow-2xs">
          {isCivilTimeline && (ceremonies.civilDate || ceremonies.civilVenue) && (
            <div className="mb-4 pb-3 border-b border-[#FAF8F5] flex flex-wrap items-center justify-between gap-2 text-xs text-[#8C767E]">
              <span className="font-medium text-[#4E3841]">
                Itinerario de Boda Civil
                {civilDateShort ? ` · ${civilDateShort}` : ''}
                {ceremonies.civilVenue ? ` · ${ceremonies.civilVenue}` : ''}
              </span>
              {ceremonies.civilTime && (
                <span className="text-[11px] text-[#A86B60] bg-[#FAF7F6] px-2.5 py-0.5 rounded-full border border-[#ECE2E4]">
                  Ceremonia: {ceremonies.civilTime}
                </span>
              )}
            </div>
          )}
          {activeTimeline.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="font-editorial text-xl text-[#4E3841]">
                {isCivilTimeline ? 'Arma el minuto a minuto de tu Boda Civil' : 'Arma tu minuto a minuto'}
              </p>
              <p className="text-xs text-[#8C767E] font-light max-w-sm mx-auto">
                {isCivilTimeline
                  ? 'Registra los horarios de tu ceremonia civil, llegada del juez, brindis y comida para compartirlo en PDF.'
                  : 'Registra cada momento del día para compartirlo en PDF con tu fotógrafo, DJ, banquete y familia.'}
              </p>
              <button
                type="button"
                onClick={openAddEvent}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#8F606A] text-white text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar primer momento</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#FAF8F5]">
              {activeTimeline.map(item => {
                const isDone = weddingDayMode && Boolean(completedMoments[item.id]);
                const isNext = weddingDayMode && nextPendingMoment?.id === item.id;
                const canEditRow = !weddingDayMode || allowEditInDayMode;
                return (
                <div
                  key={item.id}
                  onClick={() => (weddingDayMode && !allowEditInDayMode ? toggleMomentDone(item.id) : openEditEvent(item))}
                  className={`py-4 px-2.5 rounded-2xl flex items-start justify-between gap-4 group transition cursor-pointer ${
                    isNext
                      ? 'bg-[#FAF4F0]/80 border border-[#EEDAD6] my-1'
                      : isDone
                      ? 'opacity-55 hover:opacity-80'
                      : 'hover:bg-[#FAF7F6]/70'
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    {weddingDayMode && (
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          toggleMomentDone(item.id);
                        }}
                        className="mt-0.5 shrink-0 text-[#C48B81] hover:text-[#384C3A] transition cursor-pointer"
                        title={isDone ? 'Desmarcar' : 'Marcar como completado'}
                      >
                        {isDone ? (
                          <CheckCircle2 className="w-5 h-5 text-[#384C3A]" />
                        ) : (
                          <Circle className="w-5 h-5 text-[#D2C2B6]" />
                        )}
                      </button>
                    )}
                    <span className={`font-editorial text-lg w-20 shrink-0 flex items-center gap-1.5 ${isDone ? 'text-[#8A7E72] line-through' : 'text-[#C48B81]'}`}>
                      <Clock className="w-3.5 h-3.5 opacity-60 shrink-0" />
                      {item.time}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-medium transition-colors ${isDone ? 'text-[#8C767E] line-through' : 'text-[#4E3841] group-hover:text-[#A86B60]'}`}>
                        {item.title}
                      </p>
                      {item.location && (
                        <p className="text-xs text-[#8C767E] font-light flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 text-[#C48B81]" />
                          {item.location}
                        </p>
                      )}
                      {item.notes && (
                        <p className="text-xs text-[#A86B60] italic font-light mt-1">
                          {item.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  {canEditRow && (
                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={e => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => openEditEvent(item)}
                      className="p-2 rounded-full text-[#8C767E] hover:text-[#4E3841] hover:bg-white transition cursor-pointer"
                      title="Editar momento"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteEvent(item.id)}
                      className="p-2 rounded-full text-[#8C767E]/40 sm:opacity-0 sm:group-hover:opacity-100 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      title="Eliminar momento"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  )}
                </div>
                );
              })}
            </div>
          )}
        </div>

        {flags.isVirtualNovios && !weddingDayMode && (
          <div className="bg-[#FAF7F6] rounded-2xl p-4 sm:p-5 border border-[#EEDAD6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-[#F7EDEB] border border-[#EEDAD6] flex items-center justify-center text-[#C48B81] shrink-0 mt-0.5">
                <Sparkles className="w-3.5 h-3.5" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#4E3841]">
                  ¿Quién va a operar este minuto a minuto el día de tu boda?
                </p>
                <p className="text-[11px] text-[#8C767E] font-light mt-0.5">
                  Deja la coordinación de proveedores, montaje y tiempos en manos de Viva la Bride.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowVlbModal(true)}
              className="px-4 py-2 rounded-full bg-white hover:bg-[#F7EDEB] text-[#A86B60] border border-[#EEDAD6] text-xs font-medium transition cursor-pointer shrink-0 self-start sm:self-auto"
            >
              Cotizar Coordinación
            </button>
          </div>
        )}
        </div>
        );
      })()}

      {/* SUB-TAB 2: CEREMONIAS OPCIONALES (MÓDULOS COMPLETOS CIVIL & RELIGIOSA) */}
      {activeSubTab === 'ceremonias' && !isNonWedding && (
        <CeremoniesSection
          ceremonies={ceremonies}
          weddingDate={wedding.profile.weddingDate}
          guests={wedding.guests}
          weddingDayMode={weddingDayMode}
          onChange={updater =>
            updateWedding(prev => ({ ...prev, ceremonies: updater(prev.ceremonies) }))
          }
        />
      )}

      {/* Modal: Agregar / Editar Momento */}
      <Modal
        isOpen={showEventModal}
        onClose={() => {
          setShowEventModal(false);
          setEditingEventId(null);
        }}
        title={`${editingEventId ? 'Editar Momento' : 'Agregar Momento'}${isCivilTimeline ? ' · Boda Civil' : ''}`}
        subtitle="Se ordenará automáticamente según el horario."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveEvent} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] uppercase tracking-wider text-[#8C767E] block mb-1">
                Hora *
              </label>
              <input
                type="time"
                required
                value={eventForm.time}
                onChange={e => setEventForm({ ...eventForm, time: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-sm focus:border-[#C48B81]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-[11px] uppercase tracking-wider text-[#8C767E] block mb-1">
                Actividad *
              </label>
              <input
                type="text"
                required
                autoFocus
                placeholder="Ej. Entrada de Novios y Primer Baile"
                value={eventForm.title}
                onChange={e => setEventForm({ ...eventForm, title: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-sm focus:border-[#C48B81]"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] uppercase tracking-wider text-[#8C767E] block mb-1">
              Lugar / Espacio
            </label>
            <input
              type="text"
              placeholder="Ej. Jardín Principal, Terraza, Capilla..."
              value={eventForm.location}
              onChange={e => setEventForm({ ...eventForm, location: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-sm focus:border-[#C48B81]"
            />
          </div>

          <div>
            <label className="text-[11px] uppercase tracking-wider text-[#8C767E] block mb-1">
              Notas / Responsable
            </label>
            <textarea
              rows={3}
              placeholder="Ej. Avisar a DJ 5 min antes, entra foto y video, entregar bengalas..."
              value={eventForm.notes}
              onChange={e => setEventForm({ ...eventForm, notes: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF7F6] border border-[#ECE2E4] text-sm focus:border-[#C48B81]"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            {editingEventId ? (
              <button
                type="button"
                onClick={() => handleDeleteEvent(editingEventId)}
                className="inline-flex items-center gap-1.5 text-xs text-rose-600 hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Eliminar</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowEventModal(false);
                  setEditingEventId(null);
                }}
                className="px-4 py-2 text-xs text-[#8C767E] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-full bg-[#8F606A] hover:bg-[#7B505A] text-white text-xs font-medium cursor-pointer"
              >
                Guardar
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal: Hoja de Llamado por Proveedor (1 clic, cero precios) */}
      <Modal
        isOpen={showCallSheetModal}
        onClose={() => setShowCallSheetModal(false)}
        title="Hoja de Llamado por Proveedor"
        subtitle="Resumen limpio para el gran día · sin montos ni otros proveedores"
        maxWidthClass="max-w-lg"
      >
        {(() => {
          const allVendors = wedding.vendors || [];
          const selectedVendor = allVendors.find(v => v.id === callSheetVendorId) || allVendors[0];
          const sortedMoments = sortTimelineItems(isCivilTimeline ? civilTimeline : timeline);
          const coupleTitle = profile.partner2?.trim()
            ? `${profile.partner1} & ${profile.partner2}`
            : profile.partner1;
          const dateLabel = formatShortDate(isCivilTimeline && ceremonies.civilDate ? ceremonies.civilDate : profile.weddingDate);
          const venueLabel = (isCivilTimeline ? ceremonies.civilVenue : profile.city) || 'Por confirmar';

          const normalizeWa = (raw?: string) => {
            const digits = (raw || '').replace(/\D/g, '');
            if (!digits) return '';
            if (digits.length === 10) return '52' + digits;
            if (digits.length === 13 && digits.startsWith('521')) return '52' + digits.slice(3);
            return digits;
          };

          const buildWhatsappText = () => {
            if (!selectedVendor) return '';
            const locs = (selectedVendor.locations && selectedVendor.locations.length > 0 ? selectedVendor.locations : ['RECEPCIÓN']).join(', ');
            const lines = [
              `✨ *HOJA DE LLAMADO — ${coupleTitle.toUpperCase()}*`,
              `📅 Fecha: ${dateLabel}`,
              `📍 Sede: ${venueLabel}`,
              ``,
              `👤 *Proveedor:* ${selectedVendor.name} (${selectedVendor.category})`,
              selectedVendor.contactName ? `🤝 Contacto: ${selectedVendor.contactName}` : '',
              `📌 Participa en: ${locs}`,
              callSheetSetupInfo.trim() ? `⏰ *Montaje / Acceso:* ${callSheetSetupInfo.trim()}` : '',
              callSheetCoordContact.trim() ? `📞 *Coordinación en sitio:* ${callSheetCoordContact.trim()}` : '',
              selectedVendor.notes?.trim() ? `📝 *Notas de servicio:* ${selectedVendor.notes.trim()}` : '',
              ``,
              `🕒 *MINUTO A MINUTO CLAVE:*`,
              ...sortedMoments.map(m => `• ${m.time || '--:--'} — ${m.title}${m.location ? ` (${m.location})` : ''}`)
            ].filter(Boolean);
            return lines.join('\n');
          };

          const escapeHtmlText = (str: string) =>
            String(str || '')
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
              .replace(/"/g, '&quot;');

          const handlePrintCallSheet = () => {
            if (!selectedVendor) return;
            const locs = (selectedVendor.locations && selectedVendor.locations.length > 0 ? selectedVendor.locations : ['RECEPCIÓN']).join(' · ');
            const win = window.open('', '_blank', 'width=820,height=900');
            if (!win) return;
            const rowsHtml = sortedMoments
              .map(
                m =>
                  `<tr><td style="padding:8px 10px;border-bottom:1px solid #ECE2E4;font-weight:600;color:#8F606A;width:82px;white-space:nowrap;">${escapeHtmlText(m.time || '--:--')}</td><td style="padding:8px 10px;border-bottom:1px solid #ECE2E4;color:#4E3841;"><strong>${escapeHtmlText(m.title)}</strong>${m.location ? `<div style="font-size:11px;color:#8C767E;margin-top:2px;">${escapeHtmlText(m.location)}</div>` : ''}</td></tr>`
              )
              .join('');
            win.document.write(`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"/><title>Hoja de Llamado — ${escapeHtmlText(selectedVendor.name)}</title><style>body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#4E3841;background:#fff;margin:0;padding:36px;}h1{font-family:Georgia,serif;font-weight:400;margin:4px 0 0;font-size:28px;}table{width:100%;border-collapse:collapse;margin-top:12px;}.meta{background:#FAF7F6;border:1px solid #ECE2E4;border-radius:14px;padding:16px;margin:18px 0;font-size:13px;line-height:1.6;}@media print{body{padding:18px;}}</style></head><body><div style="font-size:10px;letter-spacing:0.2em;text-transform:uppercase;color:#C48B81;font-weight:600;">Hoja de Llamado · Proveedor</div><h1>${escapeHtmlText(coupleTitle)}</h1><div style="font-size:13px;color:#8C767E;margin-top:4px;">${escapeHtmlText(dateLabel)} · ${escapeHtmlText(venueLabel)}</div><div class="meta"><div><strong>Proveedor:</strong> ${escapeHtmlText(selectedVendor.name)} (${escapeHtmlText(selectedVendor.category)})</div>${selectedVendor.contactName ? `<div><strong>Contacto:</strong> ${escapeHtmlText(selectedVendor.contactName)}</div>` : ''}<div><strong>Participa en:</strong> ${escapeHtmlText(locs)}</div>${callSheetSetupInfo.trim() ? `<div><strong>Montaje y acceso:</strong> ${escapeHtmlText(callSheetSetupInfo.trim())}</div>` : ''}${callSheetCoordContact.trim() ? `<div><strong>Coordinación en sitio:</strong> ${escapeHtmlText(callSheetCoordContact.trim())}</div>` : ''}${selectedVendor.notes?.trim() ? `<div style="margin-top:6px;"><strong>Notas:</strong> ${escapeHtmlText(selectedVendor.notes.trim())}</div>` : ''}</div><div style="font-size:10px;letter-spacing:0.18em;text-transform:uppercase;color:#C48B81;font-weight:600;margin-top:22px;">Minuto a Minuto</div><table>${rowsHtml || '<tr><td style="padding:10px;color:#8C767E;">Sin momentos registrados aún.</td></tr>'}</table></body></html>`);
            win.document.close();
            win.focus();
            setTimeout(() => win.print(), 250);
          };

          const waPhone = normalizeWa(selectedVendor?.phone);

          return (
            <div className="space-y-4">
              <div>
                <label className="text-[11px] text-[#8C767E] block mb-1">Seleccionar proveedor</label>
                <select
                  value={selectedVendor?.id || ''}
                  onChange={e => setCallSheetVendorId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs font-medium text-[#4E3841]"
                >
                  {allVendors.map(v => (
                    <option key={v.id} value={v.id}>
                      {v.name} — {v.category}{v.contactName ? ` (${v.contactName})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-[#8C767E] block mb-1">Montaje y acceso (opcional)</label>
                  <input
                    type="text"
                    placeholder="Ej. Montaje 14:00 · Puerta proveedores"
                    value={callSheetSetupInfo}
                    onChange={e => setCallSheetSetupInfo(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[#8C767E] block mb-1">Coordinación en sitio</label>
                  <input
                    type="text"
                    value={callSheetCoordContact}
                    onChange={e => setCallSheetCoordContact(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs"
                  />
                </div>
              </div>

              {selectedVendor && (
                <div className="rounded-2xl bg-[#FAF7F6] border border-[#ECE2E4] p-4 space-y-2 text-xs text-[#4E3841]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-editorial text-base">{selectedVendor.name}</span>
                    <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-white border border-[#ECE2E4] text-[#8C767E]">
                      {selectedVendor.category}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#8C767E]">
                    Incluye fecha ({dateLabel}), sede ({venueLabel}), {sortedMoments.length} momentos del minuto a minuto{selectedVendor.notes ? ' y sus notas de servicio' : ''} — <strong>sin precios ni otros proveedores</strong>.
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={handlePrintCallSheet}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-[#FAF7F6] text-[#4E3841] border border-[#ECE2E4] text-xs font-medium cursor-pointer transition"
                >
                  <Printer className="w-3.5 h-3.5 text-[#C48B81]" />
                  <span>Imprimir / PDF</span>
                </button>
                <a
                  href={
                    waPhone
                      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(buildWhatsappText())}`
                      : `https://wa.me/?text=${encodeURIComponent(buildWhatsappText())}`
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#8F606A] hover:bg-[#7B505A] text-white text-xs font-medium cursor-pointer transition"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Enviar por WhatsApp</span>
                </a>
              </div>
            </div>
          );
        })()}
      </Modal>

      <VlbCoordinationModal
        isOpen={showVlbModal}
        onClose={() => setShowVlbModal(false)}
        profile={profile}
      />
    </div>
  );
};
