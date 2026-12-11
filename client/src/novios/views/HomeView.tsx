import React, { useState } from 'react';
import {
  Camera, CheckCircle2, ArrowRight, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Move, Upload, Trash2, Plus, X, Pencil, Sparkles, Maximize2, Tag
} from 'lucide-react';
import { useWedding } from '../context/WeddingContext';
import { useAuth } from '../../context/AuthContext';
import { daysUntil, formatMXN, formatShortDate } from '../data/seedWedding';
import { LazoTab } from '../types/lazo';
import { Modal } from '../components/Modal';
import { VlbCoordinationModal } from '../components/VlbCoordinationModal';
import { sortTimelineItems } from '../utils/pdfExport';

interface HomeViewProps {
  onNavigate: (tab: LazoTab) => void;
}

const MOODBOARD_CATEGORIES = [
  'Flores',
  'Montaje & Mesas',
  'Ceremonia',
  'Vestido & Look',
  'Papelería',
  'Pastel',
  'Iluminación'
] as const;

/** Compress image client-side (max 1600px, JPEG 0.82) so couples can upload freely without heavy payloads */
const compressMoodImage = (file: File): Promise<{ blob: Blob; dataUrl: string }> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato no compatible con canvas'));
      img.onload = () => {
        const MAX_DIM = 1600;
        let { width, height } = img;
        if (width > MAX_DIM || height > MAX_DIM) {
          if (width >= height) {
            height = Math.round((height * MAX_DIM) / width);
            width = MAX_DIM;
          } else {
            width = Math.round((width * MAX_DIM) / height);
            height = MAX_DIM;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas no disponible'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        canvas.toBlob(
          blob => {
            if (blob) resolve({ blob, dataUrl });
            else reject(new Error('No se pudo comprimir'));
          },
          'image/jpeg',
          0.82
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });

/** Asymmetric editorial magazine Bento proportions (never uniform squares) */
const getBentoTileClass = (idx: number, total: number): string => {
  if (total === 1) return 'col-span-2 md:col-span-12 row-span-2';
  if (total === 2) {
    return idx === 0 ? 'col-span-2 md:col-span-7 row-span-2' : 'col-span-2 md:col-span-5 row-span-2';
  }
  if (total === 3) {
    if (idx === 0) return 'col-span-2 md:col-span-5 md:row-span-2 row-span-2';
    return 'col-span-1 md:col-span-7 row-span-1';
  }
  if (total === 4) {
    if (idx === 0) return 'col-span-2 md:col-span-5 md:row-span-2 row-span-2';
    if (idx === 1) return 'col-span-2 md:col-span-7 row-span-1';
    if (idx === 2) return 'col-span-1 md:col-span-4 row-span-1';
    return 'col-span-1 md:col-span-3 row-span-1';
  }
  // 5+ photos: repeating 5-photo Vogue editorial magazine rhythm
  const mod = idx % 5;
  if (mod === 0) return 'col-span-2 md:col-span-4 md:row-span-2 row-span-2';
  if (mod === 1) return 'col-span-2 md:col-span-5 row-span-1';
  if (mod === 2) return 'col-span-1 md:col-span-3 row-span-1';
  if (mod === 3) return 'col-span-1 md:col-span-3 row-span-1';
  return 'col-span-2 md:col-span-5 row-span-1';
};

export const HomeView: React.FC<HomeViewProps> = ({ onNavigate }) => {
  const { wedding, flags, updateWedding } = useWedding();
  const { currentWedding, token } = useAuth();
  const [subTab, setSubTab] = useState<'resumen' | 'estilo'>('resumen');
  const [isRepositioning, setIsRepositioning] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingMoodPhotos, setUploadingMoodPhotos] = useState(false);
  const [moodCategoryFilter, setMoodCategoryFilter] = useState<string>('Todas');
  const [lightboxPhotoId, setLightboxPhotoId] = useState<string | null>(null);
  const [coverIsPortrait, setCoverIsPortrait] = useState(false);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [showVlbModal, setShowVlbModal] = useState(false);
  const [profileForm, setProfileForm] = useState({
    partner1: '',
    partner2: '',
    weddingDate: '',
    city: '',
    estimatedGuests: '120',
    budgetGoal: '350000'
  });

  if (!wedding) return null;

  const { profile, guests, vendors, checklist: rawChecklist, style } = wedding;
  const checklist = rawChecklist.filter(t => (t.category || '').trim().toLowerCase() !== 'checklist general');
  const isNonWedding = Boolean(profile.eventType && !profile.eventType.toLowerCase().includes('boda'));
  const hasPartner2 = Boolean(profile.partner2 && profile.partner2.trim());

  const openEditProfile = () => {
    setProfileForm({
      partner1: profile.partner1,
      partner2: profile.partner2 || '',
      weddingDate: profile.weddingDate,
      city: profile.city || '',
      estimatedGuests: String(profile.estimatedGuests || 120),
      budgetGoal: String(profile.budgetGoal || 350000)
    });
    setShowEditProfile(true);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileForm.partner1.trim()) return;
    updateWedding(prev => ({
      ...prev,
      profile: {
        ...prev.profile,
        partner1: profileForm.partner1.trim(),
        partner2: profileForm.partner2.trim(),
        weddingDate: profileForm.weddingDate || prev.profile.weddingDate,
        city: profileForm.city.trim(),
        estimatedGuests: Math.max(1, Number(profileForm.estimatedGuests) || 120),
        budgetGoal: Math.max(0, Number(profileForm.budgetGoal) || 0)
      }
    }));
    setShowEditProfile(false);
  };
  const days = daysUntil(profile.weddingDate);
  const isPastEvent = Boolean(
    profile.weddingDate && new Date(profile.weddingDate + 'T23:59:59').getTime() < Date.now()
  );

  // Upcoming vendor payment within next 15 days
  const next15DaysIso = new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0];
  const todayIso = new Date().toISOString().split('T')[0];
  const nextDueVendor = vendors
    .filter(v => (v.totalCost || 0) > (v.paidAmount || 0) && v.nextDueDate && v.nextDueDate >= todayIso && v.nextDueDate <= next15DaysIso)
    .sort((a, b) => (a.nextDueDate || '').localeCompare(b.nextDueDate || ''))[0];

  const confirmedPasses = guests
    .filter(g => g.status === 'Confirmado')
    .reduce((sum, g) => sum + g.passes, 0);
  const pendingPasses = guests
    .filter(g => g.status === 'Pendiente')
    .reduce((sum, g) => sum + g.passes, 0);
  const declinedPasses = guests
    .filter(g => g.status === 'No asistirá')
    .reduce((sum, g) => sum + g.passes, 0);
  const totalPasses = guests.reduce((sum, g) => sum + g.passes, 0);
  const seatedPasses = guests
    .filter(g => g.status === 'Confirmado' && g.tableId)
    .reduce((sum, g) => sum + g.passes, 0);

  const totalContracted = vendors.reduce((sum, v) => sum + v.totalCost, 0);
  const totalPaid = vendors.reduce((sum, v) => sum + v.paidAmount, 0);

  const nextTasks = checklist.filter(t => !t.completed).slice(0, 4);
  const completedCount = checklist.filter(t => t.completed).length;

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Upload original full-resolution file directly to server (/uploads/covers/...)
    if (currentWedding?.id && token) {
      setUploadingCover(true);
      try {
        const formData = new FormData();
        formData.append('cover_photo', file);
        const res = await fetch(`/api/weddings/${currentWedding.id}/cover-photo`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: formData
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.cover_photo_url) {
          updateWedding(prev => ({
            ...prev,
            profile: { ...prev.profile, coverPhoto: data.cover_photo_url, coverPositionY: 50, coverFitMode: 'auto' }
          }));
          e.target.value = '';
          return;
        }
      } catch {
        // Fallback to local FileReader below
      } finally {
        setUploadingCover(false);
      }
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateWedding(prev => ({
          ...prev,
          profile: { ...prev.profile, coverPhoto: reader.result as string, coverPositionY: 50, coverFitMode: 'auto' }
        }));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleUploadMoodPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    e.target.value = '';

    setUploadingMoodPhotos(true);
    const defaultCategory = moodCategoryFilter !== 'Todas' ? moodCategoryFilter : undefined;
    const uploadedItems: { id: string; url: string; caption: string; category?: string }[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        let uploadBlob: Blob = file;
        let fallbackDataUrl: string | null = null;
        let uploadName = file.name;

        try {
          const compressed = await compressMoodImage(file);
          uploadBlob = compressed.blob;
          fallbackDataUrl = compressed.dataUrl;
          uploadName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
        } catch {
          // If canvas compression fails (e.g. HEIC), upload original file
        }

        let finalUrl: string | null = null;
        if (currentWedding?.id && token) {
          try {
            const formData = new FormData();
            formData.append('mood_photo', uploadBlob, uploadName);
            const res = await fetch(`/api/weddings/${currentWedding.id}/moodboard-photo`, {
              method: 'POST',
              headers: { Authorization: `Bearer ${token}` },
              body: formData
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.photo_url) {
              finalUrl = data.photo_url;
            }
          } catch {
            // Fallback below
          }
        }

        if (!finalUrl && fallbackDataUrl) {
          finalUrl = fallbackDataUrl;
        }
        if (!finalUrl) {
          finalUrl = await new Promise<string | null>(resolve => {
            const reader = new FileReader();
            reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
          });
        }

        if (finalUrl) {
          uploadedItems.push({
            id: `insp_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
            url: finalUrl,
            caption: '',
            ...(defaultCategory ? { category: defaultCategory } : {})
          });
        }
      }

      if (uploadedItems.length > 0) {
        updateWedding(prev => ({
          ...prev,
          style: {
            ...prev.style,
            photos: [...uploadedItems, ...prev.style.photos]
          }
        }));
      }
    } finally {
      setUploadingMoodPhotos(false);
    }
  };

  const filteredMoodPhotos =
    moodCategoryFilter === 'Todas'
      ? style.photos
      : style.photos.filter(p => (p.category || '') === moodCategoryFilter);

  const lightboxIndex = lightboxPhotoId
    ? filteredMoodPhotos.findIndex(p => p.id === lightboxPhotoId)
    : -1;
  const activeLightboxPhoto = lightboxIndex >= 0 ? filteredMoodPhotos[lightboxIndex] : null;

  const nudgeCover = (delta: number) => {
    updateWedding(prev => ({
      ...prev,
      profile: {
        ...prev.profile,
        coverPositionY: Math.min(100, Math.max(0, prev.profile.coverPositionY + delta))
      }
    }));
  };

  const toggleTask = (id: string) => {
    updateWedding(prev => ({
      ...prev,
      checklist: prev.checklist.map(t => (t.id === id ? { ...t, completed: !t.completed } : t))
    }));
  };

  return (
    <div className="space-y-6">
      {/* 1. Luminous Editorial Magazine Spread Hero (Marfil + Rosa Empolvado + Foto Limpia) */}
      {(() => {
        const savedFit = profile.coverFitMode || 'auto';
        const useCrispFrame = savedFit === 'contain' || (savedFit === 'auto' && coverIsPortrait);
        const setPersistedFitMode = (nextMode: 'cover' | 'contain') => {
          updateWedding(prev => ({
            ...prev,
            profile: { ...prev.profile, coverFitMode: nextMode }
          }));
        };
        const progressPct = checklist.length > 0 ? Math.round((completedCount / checklist.length) * 100) : 0;
        const tablesCount = (wedding.tables || []).length;

        return (
          <div className="bg-white rounded-[1.5rem] sm:rounded-[1.75rem] border border-[#ECE2E4] shadow-2xs overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left 5 cols (Desktop) / Bottom (Mobile): Pure Emotional Hero (Zero Redundant KPIs) */}
              <div className="order-2 lg:order-1 lg:col-span-5 p-6 sm:p-8 xl:p-11 flex flex-col justify-center bg-gradient-to-br from-white via-[#FCF9F6] to-[#F7EDEB]/40 min-w-0">
                {/* Quiet Event Type Eyebrow */}
                <div className="flex items-center gap-3">
                  <span className="h-px w-7 bg-[#C48B81]/75" />
                  <span className="text-[11px] sm:text-xs uppercase tracking-[0.22em] font-medium text-[#B3786E]">
                    {(profile.eventType || 'Boda').toUpperCase()}
                  </span>
                </div>

                {/* Protagonist Event / Couple Title */}
                <h1 className="font-editorial text-3xl sm:text-4xl xl:text-[3.55rem] leading-[1.06] tracking-[-0.015em] text-[#4E3841] mt-4 break-words">
                  {hasPartner2 ? (
                    <>
                      {profile.partner1}{' '}
                      <span className="text-[#C48B81] font-light">&amp;</span>{' '}
                      {profile.partner2}
                    </>
                  ) : (
                    profile.partner1
                  )}
                </h1>

                {/* Sculptural Editorial Countdown + Date & Venue (or Post-Wedding Memory Mode) */}
                <div className="mt-7 pt-6 border-t border-[#ECE2E4] flex items-center gap-5">
                  {isPastEvent ? (
                    <div className="min-w-0 space-y-1.5">
                      <div className="font-editorial text-2xl sm:text-3xl text-[#8F606A] leading-tight">
                        {isNonWedding ? '¡Evento celebrado!' : '¡Felicidades, ya son esposos!'}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm sm:text-[15px] text-[#6E605C] font-light">
                        {profile.weddingDate && <span>{formatShortDate(profile.weddingDate)}</span>}
                        {profile.weddingDate && profile.city && <span className="text-[#D4BEB7]">·</span>}
                        {profile.city && <span className="truncate">{profile.city}</span>}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="font-editorial text-[3.25rem] sm:text-[3.75rem] leading-none text-[#8F606A] tracking-[-0.02em] shrink-0">
                        {days === 0 ? '¡Hoy!' : days}
                      </div>
                      <div className="h-12 w-px bg-[#E5D7CE] shrink-0" />
                      <div className="min-w-0 space-y-1">
                        <div className="text-xs sm:text-[13px] uppercase tracking-[0.18em] font-semibold text-[#4E3841]">
                          {days === 0
                            ? isNonWedding
                              ? 'Es tu gran celebración'
                              : 'Es el gran día'
                            : days === 1
                              ? isNonWedding
                                ? 'Día para tu celebración'
                                : 'Día para el gran día'
                              : isNonWedding
                                ? 'Días para tu celebración'
                                : 'Días para el gran día'}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm sm:text-[15px] text-[#6E605C] font-light">
                          {profile.weddingDate && <span>{formatShortDate(profile.weddingDate)}</span>}
                          {profile.weddingDate && profile.city && (
                            <span className="text-[#D4BEB7]">·</span>
                          )}
                          {profile.city && <span className="truncate">{profile.city}</span>}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Right 7 cols (Desktop) / Top (Mobile): Wide Luminous Celebration Photograph */}
              <div className="order-1 lg:order-2 lg:col-span-7 relative bg-[#FAF7F6] h-[220px] sm:h-[280px] lg:h-[360px] xl:h-[380px] overflow-hidden">
                {useCrispFrame ? (
                  <>
                    <img
                      src={profile.coverPhoto}
                      alt=""
                      aria-hidden="true"
                      className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-65 brightness-90"
                      style={{ objectPosition: `50% ${profile.coverPositionY}%` }}
                    />
                    <img
                      src={profile.coverPhoto}
                      alt="Portada del evento"
                      onLoad={e => {
                        const img = e.currentTarget;
                        setCoverIsPortrait(img.naturalHeight > img.naturalWidth * 1.15);
                      }}
                      className="relative z-[1] w-full h-full object-contain contrast-[1.02] saturate-[1.03] transition-all duration-300"
                    />
                  </>
                ) : (
                  <img
                    src={profile.coverPhoto}
                    alt="Portada del evento"
                    onLoad={e => {
                      const img = e.currentTarget;
                      setCoverIsPortrait(img.naturalHeight > img.naturalWidth * 1.15);
                    }}
                    className="w-full h-full object-cover contrast-[1.02] saturate-[1.03] transition-all duration-300"
                    style={{ objectPosition: `50% ${profile.coverPositionY}%` }}
                  />
                )}

                {/* Discreet top-right controls */}
                <div className="absolute top-3.5 right-3.5 z-10 flex items-center gap-1.5">
                  {isRepositioning ? (
                    <div className="flex items-center gap-1 bg-[#8F606A]/85 px-2.5 py-1 rounded-full border border-white/20 text-white text-[11px]">
                      <button
                        type="button"
                        onClick={() => setPersistedFitMode(useCrispFrame ? 'cover' : 'contain')}
                        className="px-2 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-[10px] font-medium cursor-pointer"
                      >
                        {useCrispFrame ? 'Rellenar' : 'Ajuste nítido'}
                      </button>
                      {!useCrispFrame && (
                        <>
                          <button onClick={() => nudgeCover(-10)} className="p-1 hover:text-[#E5B7AE] cursor-pointer" title="Subir">
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => nudgeCover(10)} className="p-1 hover:text-[#E5B7AE] cursor-pointer" title="Bajar">
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => setIsRepositioning(false)}
                        className="ml-1 px-2.5 py-0.5 rounded-full bg-[#8F606A] text-white font-medium cursor-pointer"
                      >
                        Listo
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={openEditProfile}
                        title={isNonWedding ? 'Editar Evento' : 'Editar Boda'}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/90 hover:bg-white text-[#4E3841] text-[11px] font-medium shadow-xs transition cursor-pointer"
                      >
                        <Pencil className="w-3 h-3 text-[#C48B81]" />
                        <span className="hidden sm:inline">Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsRepositioning(true)}
                        title="Encuadrar foto"
                        className="p-2 rounded-full bg-white/90 hover:bg-white text-[#4E3841] shadow-xs transition cursor-pointer"
                      >
                        <Move className="w-3.5 h-3.5 text-[#C48B81]" />
                      </button>
                      <label
                        title="Cambiar foto"
                        className="p-2 rounded-full bg-white/90 hover:bg-white text-[#4E3841] shadow-xs transition cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5 text-[#C48B81]" />
                        <input type="file" accept="image/*" onChange={handleCoverUpload} disabled={uploadingCover} className="hidden" />
                      </label>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Sub-Tabs inside Mi Evento: Resumen vs Moodboard & Dirección Visual */}
      <div className="flex items-center gap-7 border-b border-[#ECE2E4]">
        <button
          onClick={() => setSubTab('resumen')}
          className={`pb-3 text-sm tracking-[0.01em] border-b-2 transition cursor-pointer ${
            subTab === 'resumen'
              ? 'border-[#C48B81] text-[#A86B60] font-medium'
              : 'border-transparent text-[#6E605C] hover:text-[#4E3841]'
          }`}
        >
          Resumen
        </button>
        <button
          onClick={() => setSubTab('estilo')}
          className={`pb-3 text-sm tracking-[0.01em] border-b-2 transition cursor-pointer ${
            subTab === 'estilo'
              ? 'border-[#C48B81] text-[#A86B60] font-medium'
              : 'border-transparent text-[#6E605C] hover:text-[#4E3841]'
          }`}
        >
          Moodboard &amp; Look
        </button>
      </div>

      {subTab === 'resumen' ? (
        <div className="space-y-6">
          {/* Modo Recuerdo (post-evento) OR Pulso de la Semana (en planeación) */}
          {isPastEvent ? (
            <div className="bg-[#F2E8EA]/70 rounded-3xl p-5 sm:p-6 border border-[#E3D1D5] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-[10px] uppercase tracking-[0.2em] font-semibold text-[#8F606A]">
                  Modo Recuerdo · Archivo de tu celebración
                </span>
                <p className="text-sm text-[#4E3841] mt-1 font-light">
                  Tu portal queda guardado como archivo: consulta tu lista final de invitados, mesas y documentos cuando quieras.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate('invitados')}
                  className="px-4 py-2 rounded-full bg-white hover:bg-[#FAF7F6] text-[#4E3841] border border-[#E3D1D5] text-xs font-medium cursor-pointer transition"
                >
                  Lista final ({confirmedPasses})
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('presupuesto')}
                  className="px-4 py-2 rounded-full bg-[#8F606A] hover:bg-[#7B505A] text-white text-xs font-medium cursor-pointer transition"
                >
                  Contratos y pagos
                </button>
              </div>
            </div>
          ) : nextDueVendor ? (
            <div className="bg-[#FAF0EE]/75 rounded-2xl px-4 py-3 border border-[#EBCBC5] flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                <span className="text-[10px] uppercase tracking-[0.18em] font-semibold text-[#A85549] shrink-0">
                  Pago próximo
                </span>
                <span className="text-[#4E3841]">
                  <strong className="font-medium">{nextDueVendor.name}</strong> ·{' '}
                  {formatMXN(Math.max(0, nextDueVendor.totalCost - nextDueVendor.paidAmount))} vence el{' '}
                  {formatShortDate(nextDueVendor.nextDueDate)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('presupuesto')}
                className="text-[11px] font-semibold text-[#8F606A] hover:underline cursor-pointer shrink-0"
              >
                Ver en Presupuesto →
              </button>
            </div>
          ) : null}

          {/* 2. Asymmetric Editorial Magazine Spread: Left 7 cols Checklist/Minuto a Minuto · Right 5 cols Unified Finance & Attendance */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* LEFT 7 COLS: Próximos Pasos (auto-switches to Minuto a Minuto when 100% done) */}
            {checklist.length > 0 && nextTasks.length === 0 ? (
              <div className="lg:col-span-7 bg-white rounded-[1.75rem] p-6 sm:p-8 border border-[#ECE2E4] shadow-2xs flex flex-col justify-between space-y-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <span className="text-[10px] uppercase tracking-[0.22em] font-semibold text-[#577355]">
                      Checklist 100% listo · El Gran Día
                    </span>
                    <h2 className="font-editorial text-2xl sm:text-[1.75rem] text-[#4E3841] mt-1">
                      Minuto a Minuto
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('midia')}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C48B81] hover:text-[#A86B60] cursor-pointer shrink-0 pt-1"
                  >
                    <span>Abrir cronograma</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {(wedding.timeline || []).length === 0 ? (
                  <div className="py-12 text-center text-xs sm:text-sm text-[#8C767E] bg-[#FAF7F6] rounded-2xl px-6">
                    Aún no hay momentos cargados en tu itinerario. Agrégalos para coordinar el gran día.
                  </div>
                ) : (
                  <div className="divide-y divide-[#F3EDE7] flex-1">
                    {sortTimelineItems(wedding.timeline || []).slice(0, 5).map(item => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onNavigate('midia')}
                        className="w-full text-left py-3.5 flex items-center justify-between gap-4 hover:bg-[#FAF7F6] px-3 -mx-3 rounded-xl transition cursor-pointer"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <span className="text-xs font-semibold text-[#A86B60] bg-[#F7EDEB] px-3 py-1 rounded-full shrink-0">
                            {item.time || '--:--'}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm sm:text-[15px] text-[#4E3841]">{item.title}</p>
                            {item.location && (
                              <p className="text-xs text-[#8C767E] font-light mt-0.5">
                                {item.location}
                              </p>
                            )}
                          </div>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-[#D0BEB6] shrink-0" />
                      </button>
                    ))}
                  </div>
                )}

                <div className="pt-4 border-t border-[#ECE2E4] flex items-center justify-between text-xs text-[#8C767E]">
                  <span>{(wedding.timeline || []).length} momentos programados</span>
                  <button
                    type="button"
                    onClick={() => onNavigate('midia')}
                    className="font-medium text-[#4E3841] hover:text-[#C48B81] transition cursor-pointer"
                  >
                    Ver itinerario completo →
                  </button>
                </div>
              </div>
            ) : (
              <div className="lg:col-span-7 bg-white rounded-[1.75rem] p-6 sm:p-8 border border-[#ECE2E4] shadow-2xs flex flex-col justify-between space-y-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <span className="text-[10px] uppercase tracking-[0.22em] font-semibold text-[#C48B81]">
                      Checklist
                    </span>
                    <h2 className="font-editorial text-2xl sm:text-[1.75rem] text-[#4E3841] mt-1">
                      Próximos Pasos
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('checklist')}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C48B81] hover:text-[#A86B60] cursor-pointer shrink-0 pt-1"
                  >
                    <span>Ver checklist</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {nextTasks.length === 0 ? (
                  <div className="py-12 text-center text-xs sm:text-sm text-[#8C767E] bg-[#FAF7F6] rounded-2xl px-6">
                    Agrega tus primeros pendientes en el checklist para comenzar.
                  </div>
                ) : (
                  <div className="divide-y divide-[#F3EDE7] flex-1">
                    {nextTasks.map(task => (
                      <div
                        key={task.id}
                        onClick={() => toggleTask(task.id)}
                        className="py-3.5 flex items-center justify-between gap-4 cursor-pointer hover:bg-[#FAF7F6] px-3 -mx-3 rounded-xl transition group"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="w-5 h-5 rounded-full border border-[#C48B81]/55 bg-white flex items-center justify-center shrink-0 group-hover:border-[#C48B81] transition">
                            {task.completed && <CheckCircle2 className="w-4 h-4 text-[#577355]" />}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm sm:text-[15px] text-[#4E3841] leading-snug">
                              {task.title}
                            </p>
                            <p className="text-xs text-[#8C767E] font-light mt-0.5">
                              {task.category}
                            </p>
                          </div>
                        </div>
                        <span className="text-[11px] text-[#9A8B84] font-light shrink-0 hidden sm:inline">
                          {formatShortDate(task.dueDate)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-4 border-t border-[#ECE2E4] space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-[#8C767E]">
                    <span>{completedCount} de {checklist.length} pasos completados</span>
                    <span className="font-medium text-[#577355]">
                      {checklist.length > 0 ? Math.round((completedCount / checklist.length) * 100) : 0}% listo
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-[#FAF7F6] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#577355] rounded-full transition-all duration-500"
                      style={{
                        width: `${
                          checklist.length > 0 ? Math.round((completedCount / checklist.length) * 100) : 0
                        }%`
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* RIGHT 5 COLS: Single Unified Editorial Panel (Control Financiero + Asistencia & Mesas separated by a fine hairline) */}
            <div className="lg:col-span-5 bg-white rounded-[1.75rem] border border-[#ECE2E4] shadow-2xs divide-y divide-[#ECE2E4] flex flex-col justify-between">
              {/* Top Section: Control Financiero */}
              <div className="p-6 sm:p-7 flex-1 flex flex-col justify-between space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] uppercase tracking-[0.22em] font-semibold text-[#C48B81]">
                      Control Financiero
                    </span>
                    <h2 className="font-editorial text-2xl text-[#4E3841] mt-0.5">
                      Presupuesto
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('presupuesto')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#C48B81] hover:text-[#A86B60] cursor-pointer shrink-0 pt-1"
                  >
                    <span>Abrir</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="font-editorial text-2xl xl:text-3xl text-[#4E3841] tabular-nums">
                      {formatMXN(totalPaid)}{' '}
                      <span className="text-xs sm:text-sm text-[#8C767E] font-light">
                        liquidado
                      </span>
                    </div>
                    <span className="text-xs font-medium text-[#A86B60]">
                      {totalContracted > 0
                        ? Math.min(100, Math.round((totalPaid / totalContracted) * 100))
                        : 0}%
                    </span>
                  </div>

                  <div className="h-1.5 w-full bg-[#FAF7F6] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#C48B81] rounded-full transition-all"
                      style={{
                        width: `${
                          totalContracted > 0
                            ? Math.min(100, Math.round((totalPaid / totalContracted) * 100))
                            : 0
                        }%`
                      }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-y-1 text-xs text-[#8C767E] pt-1">
                    <span>Meta {formatMXN(profile.budgetGoal)}</span>
                    <span>
                      Por liquidar{' '}
                      <strong className="font-medium text-[#4E3841]">
                        {formatMXN(Math.max(0, totalContracted - totalPaid))}
                      </strong>
                    </span>
                  </div>
                </div>
              </div>

              {/* Bottom Section: Asistencia & Acomodo */}
              <div className="p-6 sm:p-7 flex-1 flex flex-col justify-between space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] uppercase tracking-[0.22em] font-semibold text-[#C48B81]">
                      Asistencia &amp; Acomodo
                    </span>
                    <h2 className="font-editorial text-2xl text-[#4E3841] mt-0.5">
                      Invitados &amp; Mesas
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('invitados')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#C48B81] hover:text-[#A86B60] cursor-pointer shrink-0 pt-1"
                  >
                    <span>Plano 2D</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="font-editorial text-2xl xl:text-3xl text-[#4E3841] tabular-nums">
                      {confirmedPasses}{' '}
                      <span className="text-xs sm:text-sm text-[#8C767E] font-light">
                        de {totalPasses || profile.estimatedGuests} confirmados
                      </span>
                    </div>
                    <span className="text-xs font-medium text-[#577355]">
                      {totalPasses > 0 ? Math.round((confirmedPasses / totalPasses) * 100) : 0}%
                    </span>
                  </div>

                  <div className="h-1.5 w-full bg-[#F2E8EA] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#577355] rounded-full transition-all"
                      style={{
                        width: `${totalPasses > 0 ? Math.round((confirmedPasses / totalPasses) * 100) : 0}%`
                      }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-y-1 text-xs text-[#8C767E] pt-1">
                    <span>
                      {pendingPasses} pendientes · {declinedPasses} declinados
                    </span>
                    <span>
                      <strong className="font-medium text-[#4E3841]">
                        {(wedding.tables || []).length} mesas
                      </strong>{' '}
                      · {seatedPasses} sentados
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4. Subtle Editorial VLB Coordination Offer (ONLY for Virtual Novios) */}
          {flags.isVirtualNovios && (
            <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#EEDAD6] shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.18em] font-semibold text-[#C48B81]">
                  <Sparkles className="w-3 h-3" />
                  <span>Viva la Bride · Dirección Presencial</span>
                </span>
                <h3 className="font-editorial text-xl text-[#4E3841]">
                  ¿Prefieres disfrutar tu evento sin preocuparte por la logística?
                </h3>
                <p className="text-xs text-[#8C767E] font-light max-w-xl">
                  Nuestro equipo puede acompañarte con Coordinación del Día, Plan Integral o Exclusivo usando todo lo que ya organizaste aquí en Lazo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowVlbModal(true)}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-[#8F606A] hover:bg-[#181514] text-white text-xs font-medium shadow-2xs transition cursor-pointer shrink-0"
              >
                <span>Conocer Paquetes</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      ) : (
        /* MOODBOARD & LOOK (Luxury Atelier Pantone & Masonry Lookbook) */
        <div className="space-y-6">
          <div className="bg-white rounded-[1.75rem] p-6 sm:p-8 lg:p-10 border border-[#ECE2E4] shadow-2xs space-y-8">
            {/* Editorial Moodboard Header + Pantone Swatch Bar */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-7 border-b border-[#ECE2E4]">
              <div className="flex-1 min-w-0 space-y-1.5">
                <span className="text-[11px] uppercase tracking-[0.22em] font-semibold text-[#C48B81] flex items-center gap-1.5">
                  <span>Dirección Visual &amp; Paleta</span>
                  <Pencil className="w-3 h-3 opacity-60" />
                </span>
                <input
                  type="text"
                  value={style.vibe}
                  placeholder="Nombre del concepto (ej. Cherry Pink, Jardín Toscano)..."
                  onChange={e => updateWedding(prev => ({ ...prev, style: { ...prev.style, vibe: e.target.value } }))}
                  className="block w-full font-editorial text-3xl sm:text-4xl text-[#4E3841] bg-transparent focus:outline-none border-b border-transparent hover:border-[#ECE2E4] focus:border-[#C48B81] transition pb-1"
                />
              </div>

              {/* Pantone-style Luxury Color Swatch Cards */}
              <div className="flex flex-wrap items-end gap-2.5 sm:gap-3 shrink-0">
                {style.palette.map((c, idx) => (
                  <div
                    key={idx}
                    className="relative group w-[74px] sm:w-[82px] rounded-xl bg-white border border-[#EAE0D7] shadow-2xs overflow-hidden transition hover:-translate-y-0.5"
                  >
                    <label
                      className="block w-full h-11 sm:h-12 cursor-pointer"
                      style={{ backgroundColor: c.hex }}
                      title="Haz clic para cambiar este color"
                    >
                      <input
                        type="color"
                        value={c.hex}
                        onChange={e => {
                          const nextHex = e.target.value;
                          updateWedding(prev => ({
                            ...prev,
                            style: {
                              ...prev.style,
                              palette: prev.style.palette.map((item, i) =>
                                i === idx ? { ...item, hex: nextHex } : item
                              )
                            }
                          }));
                        }}
                        className="opacity-0 w-full h-full cursor-pointer"
                      />
                    </label>
                    {style.palette.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          updateWedding(prev => ({
                            ...prev,
                            style: {
                              ...prev.style,
                              palette: prev.style.palette.filter((_, i) => i !== idx)
                            }
                          }))
                        }
                        className="absolute top-1 right-1 w-4 h-4 rounded-full bg-white/90 text-[#4E3841] hover:text-rose-600 shadow-xs flex items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer"
                        title="Quitar color"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    )}
                    <div className="px-1.5 py-1.5 bg-white text-center">
                      <input
                        type="text"
                        value={c.name}
                        onChange={e => {
                          const nextName = e.target.value;
                          updateWedding(prev => ({
                            ...prev,
                            style: {
                              ...prev.style,
                              palette: prev.style.palette.map((item, i) =>
                                i === idx ? { ...item, name: nextName } : item
                              )
                            }
                          }));
                        }}
                        className="w-full text-center text-[10.5px] font-medium text-[#4E3841] bg-transparent border-b border-transparent hover:border-[#ECE2E4] focus:border-[#C48B81] leading-tight"
                        title="Editar nombre del color"
                      />
                      <div className="text-[9px] uppercase tracking-wider text-[#9A8B84] mt-0.5 font-mono">
                        {c.hex}
                      </div>
                    </div>
                  </div>
                ))}

                {style.palette.length < 6 && (
                  <button
                    type="button"
                    onClick={() =>
                      updateWedding(prev => ({
                        ...prev,
                        style: {
                          ...prev.style,
                          palette: [...prev.style.palette, { name: 'Nuevo', hex: '#D8C7B8' }]
                        }
                      }))
                    }
                    className="w-[74px] sm:w-[82px] h-[86px] sm:h-[90px] rounded-xl border border-dashed border-[#D8CFC8] bg-[#FAF7F6] hover:bg-[#F5EFEB] hover:border-[#C48B81] flex flex-col items-center justify-center gap-1.5 text-[#8C767E] hover:text-[#C48B81] transition cursor-pointer"
                    title="Agregar color a la paleta"
                  >
                    <Plus className="w-4 h-4" />
                    <span className="text-[10px] font-medium">Color</span>
                  </button>
                )}

                <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#8F606A] hover:bg-[#774E57] text-white text-xs font-medium shadow-2xs transition cursor-pointer ml-1 self-center">
                  <Upload className="w-3.5 h-3.5 text-[#E5B7AE]" />
                  <span>{uploadingMoodPhotos ? 'Subiendo...' : 'Subir foto'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploadingMoodPhotos}
                    onChange={handleUploadMoodPhoto}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-none">
              <button
                type="button"
                onClick={() => setMoodCategoryFilter('Todas')}
                className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                  moodCategoryFilter === 'Todas'
                    ? 'bg-[#8F606A] text-white shadow-2xs'
                    : 'bg-[#FAF7F6] border border-[#ECE2E4] text-[#4E3841] hover:border-[#C48B81]/60 hover:bg-[#F5EFEB]'
                }`}
              >
                Todas ({style.photos.length})
              </button>
              {MOODBOARD_CATEGORIES.map(cat => {
                const count = style.photos.filter(p => p.category === cat).length;
                const isActive = moodCategoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setMoodCategoryFilter(cat)}
                    className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                      isActive
                        ? 'bg-[#8F606A] text-white shadow-2xs'
                        : 'bg-[#FAF7F6] border border-[#ECE2E4] text-[#4E3841] hover:border-[#C48B81]/60 hover:bg-[#F5EFEB]'
                    }`}
                  >
                    {cat}
                    {count > 0 ? <span className={`ml-1 ${isActive ? 'text-white/80' : 'text-[#8C767E]'}`}>({count})</span> : null}
                  </button>
                );
              })}
            </div>

            {/* Asymmetric Editorial Bento Collage */}
            {filteredMoodPhotos.length === 0 ? (
              <label className="rounded-2xl border border-dashed border-[#D8CFC8] bg-[#FAF7F6] hover:bg-[#F5EFEB] py-16 px-6 flex flex-col items-center justify-center gap-3 text-center text-[#8C767E] cursor-pointer transition">
                <div className="w-12 h-12 rounded-full bg-white border border-[#ECE2E4] flex items-center justify-center">
                  <Upload className="w-5 h-5 text-[#C48B81]" />
                </div>
                <div>
                  <div className="font-editorial text-xl text-[#4E3841]">
                    {moodCategoryFilter === 'Todas'
                      ? 'Tu Moodboard Editorial'
                      : `Sin referencias en ${moodCategoryFilter} todavía`}
                  </div>
                  <p className="text-xs text-[#8C767E] font-light mt-1">
                    {moodCategoryFilter === 'Todas'
                      ? 'Sube una o varias fotos de flores, mesa, vestido, iluminación o papelería para dar vida a tu visión.'
                      : `Haz clic aquí para subir fotos directamente a la categoría ${moodCategoryFilter}.`}
                  </p>
                </div>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploadingMoodPhotos}
                  onChange={handleUploadMoodPhoto}
                  className="hidden"
                />
              </label>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-12 gap-4 auto-rows-[170px] sm:auto-rows-[200px] md:auto-rows-[220px] grid-flow-dense">
                {filteredMoodPhotos.map((p, idx) => {
                  const hasLabel = Boolean(p.category || (p.caption && p.caption.trim()));
                  return (
                    <div
                      key={p.id}
                      onClick={() => setLightboxPhotoId(p.id)}
                      className={`${getBentoTileClass(idx, filteredMoodPhotos.length)} relative group rounded-[18px] overflow-hidden border border-[#ECE2E4] bg-[#FAF7F6] shadow-2xs cursor-pointer`}
                    >
                      <img
                        src={p.url}
                        alt={p.caption || p.category || 'Inspiración del evento'}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                      />

                      {/* Warm plum-tinted subtle scrim only when tag/caption exists */}
                      {hasLabel && (
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#4E3841]/60 via-[#4E3841]/15 to-transparent" />
                      )}

                      {/* Frosted Category Tag + Whispered Italic Caption */}
                      {hasLabel && (
                        <div className="absolute inset-x-3 bottom-3 flex flex-col items-start gap-1 pointer-events-none">
                          {p.category && (
                            <span className="px-2.5 py-0.5 rounded-full bg-white/88 backdrop-blur-sm text-[11px] font-medium text-[#4E3841] shadow-2xs">
                              {p.category}
                            </span>
                          )}
                          {p.caption && p.caption.trim() && (
                            <p className="text-[11px] italic text-white/95 line-clamp-1 drop-shadow-xs pl-0.5">
                              {p.caption}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Top-right hover actions: Expand + Delete */}
                      <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition">
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            setLightboxPhotoId(p.id);
                          }}
                          className="p-2 rounded-full bg-white/90 backdrop-blur-sm text-[#4E3841] hover:text-[#8F606A] shadow-sm cursor-pointer"
                          title="Ampliar y etiquetar"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            updateWedding(prev => ({
                              ...prev,
                              style: { ...prev.style, photos: prev.style.photos.filter(x => x.id !== p.id) }
                            }));
                          }}
                          className="p-2 rounded-full bg-white/90 backdrop-blur-sm text-[#4E3841] hover:text-rose-600 shadow-sm cursor-pointer"
                          title="Eliminar foto"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Editorial Styling & Creative Direction Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="bg-white rounded-[1.5rem] p-6 border border-[#ECE2E4] shadow-2xs space-y-3">
              <div>
                <span className="text-[10px] uppercase tracking-[0.2em] font-semibold text-[#C48B81]">
                  Estilismo
                </span>
                <h3 className="font-editorial text-xl text-[#4E3841] mt-0.5">
                  Look de {profile.partner1}
                </h3>
              </div>
              <textarea
                rows={4}
                placeholder={
                  isNonWedding || !hasPartner2
                    ? 'Vestido o outfit, peinado, maquillaje, accesorios, zapatos...'
                    : 'Diseñador del vestido, fechas de pruebas, velo, zapatos, joyería...'
                }
                value={style.brideLook}
                onChange={e => updateWedding(prev => ({ ...prev, style: { ...prev.style, brideLook: e.target.value } }))}
                className="w-full p-4 rounded-2xl bg-[#FAF7F6] border border-[#ECE2E4] text-sm leading-relaxed focus:outline-none focus:border-[#C48B81]"
              />
            </div>
            <div className="bg-white rounded-[1.5rem] p-6 border border-[#ECE2E4] shadow-2xs space-y-3">
              <div>
                <span className="text-[10px] uppercase tracking-[0.2em] font-semibold text-[#C48B81]">
                  {isNonWedding || !hasPartner2 ? 'Dirección Creativa' : 'Estilismo'}
                </span>
                <h3 className="font-editorial text-xl text-[#4E3841] mt-0.5">
                  {isNonWedding || !hasPartner2 ? 'Notas de Inspiración & Decoración' : `Look de ${profile.partner2}`}
                </h3>
              </div>
              <textarea
                rows={4}
                placeholder={
                  isNonWedding || !hasPartner2
                    ? 'Flores, montaje, detalles especiales, dress code, música o ideas clave...'
                    : 'Traje / smoking, sastrería, corbata o moño, zapatos, mancuernillas...'
                }
                value={style.groomLook}
                onChange={e => updateWedding(prev => ({ ...prev, style: { ...prev.style, groomLook: e.target.value } }))}
                className="w-full p-4 rounded-2xl bg-[#FAF7F6] border border-[#ECE2E4] text-sm leading-relaxed focus:outline-none focus:border-[#C48B81]"
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal: Editar Información del Evento / Boda */}
      <Modal
        isOpen={showEditProfile}
        onClose={() => setShowEditProfile(false)}
        title={isNonWedding ? 'Información del Evento' : 'Información de tu Boda'}
        subtitle={isNonWedding ? 'Edita el nombre, fecha, sede o metas cuando necesites.' : 'Edita sus nombres, fecha, sede o metas cuando necesites.'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveProfile} className="space-y-3.5">
          {isNonWedding ? (
            <div>
              <label className="text-[11px] uppercase tracking-wider text-[#8C767E] block mb-1">
                Nombre del Festejado / Evento *
              </label>
              <input
                type="text"
                required
                value={profileForm.partner1}
                onChange={e => setProfileForm({ ...profileForm, partner1: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-sm focus:border-[#C48B81]"
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] uppercase tracking-wider text-[#8C767E] block mb-1">
                  Novia / Pareja 1 *
                </label>
                <input
                  type="text"
                  required
                  value={profileForm.partner1}
                  onChange={e => setProfileForm({ ...profileForm, partner1: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-sm focus:border-[#C48B81]"
                />
              </div>
              <div>
                <label className="text-[11px] uppercase tracking-wider text-[#8C767E] block mb-1">
                  Novio / Pareja 2 (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Agregar cuando gustes"
                  value={profileForm.partner2}
                  onChange={e => setProfileForm({ ...profileForm, partner2: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-sm focus:border-[#C48B81]"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] uppercase tracking-wider text-[#8C767E] block mb-1">
                {isNonWedding ? 'Fecha del Evento *' : 'Fecha de la Boda *'}
              </label>
              <input
                type="date"
                required
                value={profileForm.weddingDate}
                onChange={e => setProfileForm({ ...profileForm, weddingDate: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-sm focus:border-[#C48B81]"
              />
            </div>
            <div>
              <label className="text-[11px] uppercase tracking-wider text-[#8C767E] block mb-1">
                Sede / Ciudad
              </label>
              <input
                type="text"
                placeholder="Ej. Monterrey, Hacienda..."
                value={profileForm.city}
                onChange={e => setProfileForm({ ...profileForm, city: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-sm focus:border-[#C48B81]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] uppercase tracking-wider text-[#8C767E] block mb-1">
                Invitados Estimados
              </label>
              <input
                type="number"
                min={1}
                value={profileForm.estimatedGuests}
                onChange={e => setProfileForm({ ...profileForm, estimatedGuests: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-sm focus:border-[#C48B81]"
              />
            </div>
            <div>
              <label className="text-[11px] uppercase tracking-wider text-[#8C767E] block mb-1">
                Meta Presupuesto (MXN)
              </label>
              <input
                type="number"
                min={0}
                value={profileForm.budgetGoal}
                onChange={e => setProfileForm({ ...profileForm, budgetGoal: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-sm focus:border-[#C48B81]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowEditProfile(false)}
              className="px-4 py-2 text-xs text-[#8C767E] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-6 py-2 rounded-full bg-[#8F606A] hover:bg-[#7B505A] text-white text-xs font-medium cursor-pointer"
            >
              Guardar Cambios
            </button>
          </div>
        </form>
      </Modal>

      <VlbCoordinationModal
        isOpen={showVlbModal}
        onClose={() => setShowVlbModal(false)}
        profile={profile}
      />

      {/* Editorial Moodboard Lightbox (Zoom + Category + Note) */}
      {activeLightboxPhoto && (
        <div
          className="fixed inset-0 z-50 bg-[#4E3841]/75 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
          onClick={() => setLightboxPhotoId(null)}
        >
          <div
            className="bg-white rounded-[1.75rem] border border-[#ECE2E4] shadow-2xl max-w-4xl w-full overflow-hidden flex flex-col md:flex-row max-h-[90vh]"
            onClick={e => e.stopPropagation()}
          >
            {/* Left / Top: Photo viewer with Prev / Next */}
            <div className="relative flex-1 bg-[#FAF7F6] flex items-center justify-center min-h-[280px] sm:min-h-[380px] max-h-[55vh] md:max-h-[85vh] overflow-hidden">
              <img
                src={activeLightboxPhoto.url}
                alt={activeLightboxPhoto.caption || activeLightboxPhoto.category || 'Referencia Moodboard'}
                className="max-w-full max-h-full object-contain"
              />
              {filteredMoodPhotos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const prevIdx = (lightboxIndex - 1 + filteredMoodPhotos.length) % filteredMoodPhotos.length;
                      setLightboxPhotoId(filteredMoodPhotos[prevIdx].id);
                    }}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 backdrop-blur-sm text-[#4E3841] hover:text-[#8F606A] shadow-sm flex items-center justify-center cursor-pointer transition"
                    title="Anterior"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextIdx = (lightboxIndex + 1) % filteredMoodPhotos.length;
                      setLightboxPhotoId(filteredMoodPhotos[nextIdx].id);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 backdrop-blur-sm text-[#4E3841] hover:text-[#8F606A] shadow-sm flex items-center justify-center cursor-pointer transition"
                    title="Siguiente"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setLightboxPhotoId(null)}
                className="md:hidden absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 text-[#4E3841] flex items-center justify-center shadow-sm cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Right / Bottom: Category & Editorial Note */}
            <div className="w-full md:w-80 p-5 sm:p-6 flex flex-col justify-between gap-5 bg-white border-t md:border-t-0 md:border-l border-[#ECE2E4] overflow-y-auto">
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[10px] uppercase tracking-[0.2em] font-semibold text-[#C48B81]">
                      Referencia {lightboxIndex + 1} de {filteredMoodPhotos.length}
                    </span>
                    <h4 className="font-editorial text-xl text-[#4E3841] mt-0.5">Detalle del Moodboard</h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLightboxPhotoId(null)}
                    className="hidden md:flex w-8 h-8 rounded-full bg-[#FAF7F6] hover:bg-[#F2E8EA] text-[#4E3841] items-center justify-center cursor-pointer transition"
                    title="Cerrar"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Category Selector */}
                <div className="space-y-2">
                  <label className="text-[11px] uppercase tracking-wider font-semibold text-[#8C767E] flex items-center gap-1.5">
                    <Tag className="w-3 h-3 text-[#C48B81]" />
                    Categoría
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {MOODBOARD_CATEGORIES.map(cat => {
                      const selected = activeLightboxPhoto.category === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() =>
                            updateWedding(prev => ({
                              ...prev,
                              style: {
                                ...prev.style,
                                photos: prev.style.photos.map(item =>
                                  item.id === activeLightboxPhoto.id
                                    ? { ...item, category: selected ? undefined : cat }
                                    : item
                                )
                              }
                            }))
                          }
                          className={`px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                            selected
                              ? 'bg-[#8F606A] text-white'
                              : 'bg-[#FAF7F6] border border-[#ECE2E4] text-[#4E3841] hover:border-[#C48B81]'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Editorial Note / Caption */}
                <div className="space-y-2">
                  <label className="text-[11px] uppercase tracking-wider font-semibold text-[#8C767E] block">
                    Nota de inspiración
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Ej. Arco orgánico con follaje ligero, tonos marfil y salvia..."
                    value={activeLightboxPhoto.caption || ''}
                    onChange={e => {
                      const val = e.target.value;
                      updateWedding(prev => ({
                        ...prev,
                        style: {
                          ...prev.style,
                          photos: prev.style.photos.map(item =>
                            item.id === activeLightboxPhoto.id ? { ...item, caption: val } : item
                          )
                        }
                      }));
                    }}
                    className="w-full p-3 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-sm text-[#4E3841] focus:outline-none focus:border-[#C48B81] resize-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[#ECE2E4]">
                <button
                  type="button"
                  onClick={() => {
                    const idToDelete = activeLightboxPhoto.id;
                    setLightboxPhotoId(null);
                    updateWedding(prev => ({
                      ...prev,
                      style: { ...prev.style, photos: prev.style.photos.filter(x => x.id !== idToDelete) }
                    }));
                  }}
                  className="inline-flex items-center gap-1.5 text-xs text-rose-600 hover:text-rose-700 font-medium cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Eliminar foto
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxPhotoId(null)}
                  className="px-4 py-1.5 rounded-full bg-[#8F606A] hover:bg-[#774E57] text-white text-xs font-medium cursor-pointer transition"
                >
                  Listo
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
