import React, { useEffect, useState } from 'react';
import {
  Plus, Trash2, Check, MessageSquare, Scale, Wallet, Sparkles, Upload, FileCheck, Edit3, Calendar, Receipt, Eye, Download, ArrowRight, UserCheck, LayoutGrid, List, Phone, Search, X
} from 'lucide-react';
import { useWedding } from '../context/WeddingContext';
import { useAuth } from '../../context/AuthContext';
import { formatMXN, formatShortDate } from '../data/seedWedding';
import { FileItem, PaymentRecord, QuoteOption, VendorItem } from '../types/lazo';
import { Modal } from '../components/Modal';

const sortVendorCategories = (list: string[]) => {
  const unique = Array.from(new Set(list.map(t => t.trim()).filter(Boolean)));
  const hasOther = unique.some(t => t.toLowerCase() === 'otro' || t.toLowerCase() === 'otros');
  if (!hasOther) {
    unique.push('Otros');
  }
  return unique.sort((a, b) => {
    const aIsOther = a.toLowerCase() === 'otro' || a.toLowerCase() === 'otros';
    const bIsOther = b.toLowerCase() === 'otro' || b.toLowerCase() === 'otros';
    if (aIsOther && !bIsOther) return 1;
    if (!aIsOther && bIsOther) return -1;
    return a.localeCompare(b, 'es', { sensitivity: 'base' });
  });
};

const DEFAULT_VENDOR_CATEGORIES = sortVendorCategories([
  'Venue / Salón',
  'Banquete',
  'Fotografía y Video',
  'Música en vivo',
  'DJ',
  'Flores y Ambientación',
  'Decoración',
  'Mobiliario',
  'Maquillaje y Peinado',
  'Iluminación y Audio',
  'Transporte',
  'Vestido y Trajes',
  'Joyería',
  'Papelería / Invitaciones',
  'Repostería',
  'Bar y Coctelería',
  'Coordinación Externa',
  'Otros'
]);

const VENDOR_LOCATIONS = ['IGLESIA', 'CIVIL', 'RECEPCIÓN', 'OTRO'] as const;

const BUDGET_GUIDE_BUCKETS = [
  { id: 'recepcion', label: 'Recepción', hint: 'Venue, banquete, bar, mobiliario', min: 45, max: 50 },
  { id: 'flores', label: 'Flores y Decoración', hint: 'Diseño floral y ambientación', min: 8, max: 10 },
  { id: 'foto_video', label: 'Fotografía y Video', hint: 'Cobertura del evento', min: 8, max: 10 },
  { id: 'entretenimiento', label: 'Entretenimiento', hint: 'DJ, banda, audio e iluminación', min: 8, max: 10 },
  { id: 'planning', label: 'Planning / Coordinación', hint: 'Wedding planner y equipo', min: 8, max: 10 },
  { id: 'vestimenta', label: 'Vestimenta y Alianzas', hint: 'Vestido, traje y joyería', min: 5, max: 8 },
  { id: 'ceremonia', label: 'Ceremonia', hint: 'Iglesia, ensamble o juez civil', min: 2, max: 3 },
  { id: 'maquillaje', label: 'Maquillaje y Peinado', hint: 'Prueba y arreglo del día', min: 2, max: 3 },
  { id: 'papeleria', label: 'Papelería y Extras', hint: 'Invitaciones, repostería, snacks', min: 2, max: 3 },
  { id: 'imprevistos', label: 'Imprevistos / Colchón', hint: 'Reserva sugerida', min: 4, max: 5 }
] as const;

const matchVendorToGuideBucket = (category?: string): string => {
  const c = (category || '').toLowerCase();
  if (/imprevist|emergenc/.test(c)) return 'imprevistos';
  if (/venue|sal[oó]n|jard[ií]n|banquete|catering|bar|coctel|mobiliario|locaci[oó]n/.test(c)) return 'recepcion';
  if (/flor|decor|ambient/.test(c)) return 'flores';
  if (/foto|video/.test(c)) return 'foto_video';
  if (/dj|m[uú]sica|banda|grupo|audio|ilumin|ensamble|pista|happen/.test(c)) return 'entretenimiento';
  if (/planner|coordinac|planning/.test(c)) return 'planning';
  if (/vestido|traje|joyer|alianz|anillo|vestimenta/.test(c)) return 'vestimenta';
  if (/iglesia|juez|civil|ceremonia|templo|coro/.test(c)) return 'ceremonia';
  if (/maquill|peinad|belleza/.test(c)) return 'maquillaje';
  return 'papeleria';
};

const getLocationBadgeClass = (loc: string) => {
  const upper = loc.toUpperCase();
  if (upper === 'CIVIL') return 'bg-[#F7EDEB] text-[#A86B60] border border-[#ECD9D5]';
  if (upper === 'IGLESIA') return 'bg-[#FAF3E8] text-[#7C5824] border border-[#E8D7B8]';
  if (upper === 'OTRO') return 'bg-[#F3EFEA] text-[#6B615A] border border-[#E6DFD6]';
  return 'bg-[#FAF7F6] text-[#5A524C] border border-[#ECE2E4]';
};

export const BudgetView: React.FC<{ weddingDayMode?: boolean }> = ({ weddingDayMode = false }) => {
  const { wedding, flags, updateWedding } = useWedding();
  const { token } = useAuth();
  const isInternalTeam = flags.isAdmin;
  const [vendorCategories, setVendorCategories] = useState<string[]>(DEFAULT_VENDOR_CATEGORIES);
  const [subTab, setSubTab] = useState<'resumen' | 'comparador' | 'proveedores' | 'archivos'>('resumen');
  const [breakdownMode, setBreakdownMode] = useState<'actual' | 'guia'>('actual');
  const [dayVendorSearch, setDayVendorSearch] = useState('');
  const [vendorsViewMode, setVendorsViewMode] = useState<'cards' | 'list'>(() => {
    try {
      return localStorage.getItem('lazo_budget_vendors_view') === 'list' ? 'list' : 'cards';
    } catch {
      return 'cards';
    }
  });
  const [vendorLocationFilter, setVendorLocationFilter] = useState<'TODAS' | 'IGLESIA' | 'CIVIL' | 'RECEPCIÓN' | 'OTRO'>('TODAS');
  const handleSetVendorsView = (mode: 'cards' | 'list') => {
    setVendorsViewMode(mode);
    try {
      localStorage.setItem('lazo_budget_vendors_view', mode);
    } catch {
      // ignore storage errors
    }
  };

  // New Quote Modal
  const [showQuoteModal, setShowQuoteModal] = useState(false);
  const [quoteForm, setQuoteForm] = useState({
    category: DEFAULT_VENDOR_CATEGORIES[0],
    vendorName: '',
    price: '',
    includes: '',
    pros: '',
    cons: '',
    phone: ''
  });

  // New Vendor Modal
  const [showVendorModal, setShowVendorModal] = useState(false);
  const [vendorForm, setVendorForm] = useState({
    name: '',
    contactName: '',
    category: DEFAULT_VENDOR_CATEGORIES[0],
    phone: '',
    totalCost: '',
    paidAmount: '',
    nextDueDate: '',
    locations: ['RECEPCIÓN'] as string[],
    teamResponsible: '',
    notes: ''
  });

  // Vendor Detail & Edit Modal
  const [selectedVendorId, setSelectedVendorId] = useState<string | null>(null);
  const [isEditingVendor, setIsEditingVendor] = useState(false);
  const [editVendorDraft, setEditVendorDraft] = useState({
    name: '',
    contactName: '',
    category: DEFAULT_VENDOR_CATEGORIES[0],
    phone: '',
    totalCost: '',
    nextDueDate: '',
    locations: ['RECEPCIÓN'] as string[],
    teamResponsible: '',
    notes: ''
  });

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    fetch('/api/catalogs', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (cancelled || !data?.catalogs?.vendor_types) return;
        const types = Array.isArray(data.catalogs.vendor_types)
          ? sortVendorCategories(
              data.catalogs.vendor_types.filter((t: unknown): t is string => typeof t === 'string' && t.trim().length > 0)
            )
          : [];
        if (types.length > 0) {
          setVendorCategories(types);
          setVendorForm(prev => (types.includes(prev.category) ? prev : { ...prev, category: types[0] }));
          setQuoteForm(prev => (types.includes(prev.category) ? prev : { ...prev, category: types[0] }));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [token]);

  // Inline Add Payment inside Vendor Modal
  const [showAddPaymentForm, setShowAddPaymentForm] = useState(false);
  const [paymentDraft, setPaymentDraft] = useState({
    amount: '',
    concept: 'Anticipo',
    date: new Date().toISOString().split('T')[0],
    method: 'Transferencia' as PaymentRecord['method']
  });

  // File Preview Modal
  const [previewFile, setPreviewFile] = useState<FileItem | null>(null);
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState('');

  if (!wedding) return null;

  const { profile, contributions, quotes, vendors, files } = wedding;

  // MODO DÍA DE LA BODA: Directorio rápido de Proveedores (sin montos, sin pagos, sin contratos)
  if (weddingDayMode) {
    const normalizePhone = (raw?: string) => {
      const digits = (raw || '').replace(/\D/g, '');
      if (!digits) return '';
      if (digits.length === 10) return '52' + digits;
      if (digits.length === 13 && digits.startsWith('521')) return '52' + digits.slice(3);
      return digits;
    };

    const filteredDayVendors = vendors.filter(v => {
      const locs = (v.locations && v.locations.length > 0 ? v.locations : ['RECEPCIÓN']).map(l => l.toUpperCase());
      if (vendorLocationFilter !== 'TODAS' && !locs.includes(vendorLocationFilter)) return false;
      if (dayVendorSearch.trim()) {
        const q = dayVendorSearch.toLowerCase();
        return (
          v.name.toLowerCase().includes(q) ||
          (v.contactName || '').toLowerCase().includes(q) ||
          v.category.toLowerCase().includes(q) ||
          (v.notes || '').toLowerCase().includes(q) ||
          (v.teamResponsible || '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    return (
      <div className="space-y-6">
        <div>
          <span className="text-[11px] uppercase tracking-[0.2em] font-semibold text-[#8A7E72]">
            Modo Día de la Boda · Operación en Vivo
          </span>
          <h2 className="font-editorial text-3xl sm:text-4xl text-[#4E3841] mt-1">
            Proveedores del Día
          </h2>
          <p className="text-xs sm:text-sm text-[#8C767E] mt-1.5 font-light">
            Directorio rápido de contacto — llamar o escribir por WhatsApp en 1 toque, sin montos ni finanzas.
          </p>
        </div>

        {/* Buscador y filtro por etapa */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-[#ECE2E4] shadow-2xs">
          <div className="relative flex-1 w-full lg:max-w-md">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8A7E72]" />
            <input
              type="text"
              placeholder="Buscar proveedor, servicio o nota..."
              value={dayVendorSearch}
              onChange={e => setDayVendorSearch(e.target.value)}
              className="w-full pl-9 pr-9 py-2 text-sm sm:text-xs border border-[#ECE2E4] rounded-full bg-[#FAF7F6]/60 focus:bg-white text-[#4E3841] placeholder:text-[#8A7E72]/70 focus:outline-none focus:border-[#C48B81] transition"
            />
            {dayVendorSearch && (
              <button
                type="button"
                onClick={() => setDayVendorSearch('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#8A7E72] hover:text-[#4E3841] hover:bg-[#F2E8EA]/70 transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['TODAS', ...VENDOR_LOCATIONS] as const).map(loc => (
              <button
                key={loc}
                type="button"
                onClick={() => setVendorLocationFilter(loc)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-medium transition cursor-pointer ${
                  vendorLocationFilter === loc
                    ? 'bg-[#8F606A] text-white'
                    : 'bg-[#FAF7F6] text-[#6E605C] hover:text-[#4E3841] border border-[#ECE2E4]'
                }`}
              >
                {loc === 'TODAS' ? `Todos (${vendors.length})` : loc}
              </button>
            ))}
          </div>
        </div>

        {filteredDayVendors.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 border border-[#ECE2E4] text-center text-xs text-[#8C767E]">
            No hay proveedores registrados en este filtro.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredDayVendors.map(v => {
              const waPhone = normalizePhone(v.phone);
              const telPhone = (v.phone || '').replace(/[^\d+]/g, '');
              const locs = v.locations && v.locations.length > 0 ? v.locations : ['RECEPCIÓN'];
              return (
                <div
                  key={v.id}
                  className="bg-white rounded-3xl p-5 border border-[#ECE2E4] shadow-2xs flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[10px] uppercase tracking-[0.16em] font-semibold text-[#A86B60] bg-[#FAF4F3] px-2.5 py-0.5 rounded-full border border-[#ECD9D5]">
                        {v.category}
                      </span>
                      <div className="flex flex-wrap justify-end gap-1">
                        {locs.map(loc => (
                          <span
                            key={loc}
                            className={`text-[9px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full ${getLocationBadgeClass(loc)}`}
                          >
                            {loc}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h3 className="font-editorial text-xl text-[#4E3841] leading-snug">
                        {v.name}
                      </h3>
                      {v.contactName && (
                        <p className="text-xs text-[#6B5A60] mt-0.5">Contacto: <span className="font-medium text-[#4E3841]">{v.contactName}</span></p>
                      )}
                      {v.phone && (
                        <p className="text-xs font-mono text-[#8C767E] mt-0.5">{v.phone}</p>
                      )}
                    </div>

                    {isInternalTeam && v.teamResponsible && (
                      <div className="text-xs text-[#6B4E47] bg-[#FAF4F0] border border-[#EEDAD6] rounded-xl px-3 py-2 flex items-start gap-2">
                        <UserCheck className="w-3.5 h-3.5 text-[#C48B81] shrink-0 mt-0.5" />
                        <span>{v.teamResponsible}</span>
                      </div>
                    )}

                    {v.notes && (
                      <p className="text-xs text-[#5E524E] font-light leading-relaxed">
                        {v.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-3 border-t border-[#FAF8F5]">
                    {waPhone ? (
                      <>
                        <a
                          href={`tel:${telPhone}`}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#FAF7F6] hover:bg-[#F2E8EA] text-[#4E3841] border border-[#ECE2E4] text-xs font-medium transition"
                        >
                          <Phone className="w-3.5 h-3.5 text-[#C48B81]" />
                          <span>Llamar</span>
                        </a>
                        <a
                          href={`https://wa.me/${waPhone}`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#E4ECE5] hover:bg-[#CCDACC] text-[#354B38] text-xs font-medium transition"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </a>
                      </>
                    ) : (
                      <span className="text-[11px] text-[#A69995] italic">Sin teléfono registrado</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  const selectedVendor = selectedVendorId ? vendors.find(v => v.id === selectedVendorId) || null : null;

  const totalContracted = vendors.reduce((s, v) => s + v.totalCost, 0);
  const totalPaid = vendors.reduce((s, v) => s + v.paidAmount, 0);
  const totalRemaining = Math.max(0, totalContracted - totalPaid);
  const totalSaved = contributions.reduce((s, c) => s + c.saved, 0);
  const budgetUsedPct = profile.budgetGoal > 0 ? Math.min(100, Math.round((totalContracted / profile.budgetGoal) * 100)) : 0;

  // Global chronological payment history across all vendors
  const allPayments = vendors
    .flatMap(v => {
      const list = v.payments && v.payments.length > 0
        ? v.payments
        : v.paidAmount > 0
        ? [{ id: `legacy_${v.id}`, date: '', amount: v.paidAmount, concept: 'Anticipo inicial', method: 'Transferencia' as const }]
        : [];
      return list.map(p => ({ ...p, vendorId: v.id, vendorName: v.name, vendorCategory: v.category }));
    })
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const formatWaNumber = (raw?: string) => {
    const digits = (raw || '').replace(/\D/g, '');
    if (!digits) return '';
    return digits.length === 10 ? `52${digits}` : digits;
  };

  const MAX_CONTRACT_BYTES = 8 * 1024 * 1024; // 8 MB safe limit

  const handleUploadVendorContract = (vendor: VendorItem, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_CONTRACT_BYTES) {
      alert('El archivo pesa más de 8 MB. Comprímelo un poco antes de subirlo para no alentar tu boda.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : undefined;
      const newFile: FileItem = {
        id: `f_${Date.now()}`,
        name: file.name,
        category: file.type.startsWith('image/') ? 'Comprobante' : 'Contrato',
        date: new Date().toISOString().split('T')[0],
        notes: `Proveedor: ${vendor.name}`,
        dataUrl,
        mimeType: file.type
      };
      updateWedding(prev => ({
        ...prev,
        files: [newFile, ...prev.files],
        vendors: prev.vendors.map(v => (v.id === vendor.id ? { ...v, contractName: file.name } : v))
      }));
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleUploadFileRef = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_CONTRACT_BYTES) {
      alert('El archivo pesa más de 8 MB. Comprímelo un poco antes de subirlo para no alentar tu boda.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : undefined;
      const newFile: FileItem = {
        id: `f_${Date.now()}`,
        name: file.name,
        category: file.type.startsWith('image/') ? 'Comprobante' : 'Contrato',
        date: new Date().toISOString().split('T')[0],
        notes: '',
        dataUrl,
        mimeType: file.type
      };
      updateWedding(prev => ({
        ...prev,
        files: [newFile, ...prev.files]
      }));
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleUpdateContribution = (id: string, field: 'pledged' | 'saved', value: number) => {
    updateWedding(prev => ({
      ...prev,
      contributions: prev.contributions.map(c => (c.id === id ? { ...c, [field]: Math.max(0, value) } : c))
    }));
  };

  const handleUpdateContributionLabel = (id: string, label: string) => {
    updateWedding(prev => ({
      ...prev,
      contributions: prev.contributions.map(c => (c.id === id ? { ...c, label } : c))
    }));
  };

  const handleAddContribution = () => {
    updateWedding(prev => ({
      ...prev,
      contributions: [
        ...prev.contributions,
        { id: `c_${Date.now()}`, label: 'Nuevo aportante', pledged: 0, saved: 0 }
      ]
    }));
  };

  const handleDeleteContribution = (id: string) => {
    updateWedding(prev => ({
      ...prev,
      contributions: prev.contributions.filter(c => c.id !== id)
    }));
  };

  const handleSaveQuote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteForm.vendorName.trim()) return;
    const newQ: QuoteOption = {
      id: `q_${Date.now()}`,
      category: quoteForm.category,
      vendorName: quoteForm.vendorName.trim(),
      price: Number(quoteForm.price) || 0,
      includes: quoteForm.includes.trim(),
      pros: quoteForm.pros.trim(),
      cons: quoteForm.cons.trim(),
      phone: quoteForm.phone.trim()
    };
    updateWedding(prev => ({ ...prev, quotes: [newQ, ...prev.quotes] }));
    setQuoteForm({ category: vendorCategories[0] || DEFAULT_VENDOR_CATEGORIES[0], vendorName: '', price: '', includes: '', pros: '', cons: '', phone: '' });
    setShowQuoteModal(false);
  };

  const handleHireQuote = (q: QuoteOption) => {
    const newVendor: VendorItem = {
      id: `v_${Date.now()}`,
      name: q.vendorName,
      category: q.category,
      phone: q.phone,
      totalCost: q.price,
      paidAmount: 0,
      nextDueDate: '',
      notes: q.includes,
      payments: []
    };
    updateWedding(prev => ({
      ...prev,
      vendors: [newVendor, ...prev.vendors],
      quotes: prev.quotes.filter(item => item.id !== q.id)
    }));
    setSubTab('proveedores');
  };

  const handleSaveVendor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorForm.name.trim()) return;
    const initialPaid = Number(vendorForm.paidAmount) || 0;
    const initialPayments: PaymentRecord[] =
      initialPaid > 0
        ? [
            {
              id: `pay_${Date.now()}`,
              date: new Date().toISOString().split('T')[0],
              amount: initialPaid,
              concept: 'Anticipo inicial',
              method: 'Transferencia'
            }
          ]
        : [];
    const newV: VendorItem = {
      id: `v_${Date.now()}`,
      name: vendorForm.name.trim(),
      contactName: vendorForm.contactName.trim() || undefined,
      category: vendorForm.category,
      phone: vendorForm.phone.trim(),
      totalCost: Number(vendorForm.totalCost) || 0,
      paidAmount: initialPaid,
      nextDueDate: vendorForm.nextDueDate,
      locations: vendorForm.locations.length > 0 ? vendorForm.locations : ['RECEPCIÓN'],
      teamResponsible: vendorForm.teamResponsible.trim(),
      notes: vendorForm.notes.trim(),
      payments: initialPayments
    };
    updateWedding(prev => ({ ...prev, vendors: [newV, ...prev.vendors] }));
    setVendorForm({ name: '', contactName: '', category: vendorCategories[0] || DEFAULT_VENDOR_CATEGORIES[0], phone: '', totalCost: '', paidAmount: '', nextDueDate: '', locations: ['RECEPCIÓN'], teamResponsible: '', notes: '' });
    setShowVendorModal(false);
    setSubTab('proveedores');
  };

  const openVendorDetail = (v: VendorItem, openPaymentForm = false) => {
    setSelectedVendorId(v.id);
    setIsEditingVendor(false);
    setShowAddPaymentForm(openPaymentForm);
    setPaymentDraft({
      amount: '',
      concept: v.paidAmount > 0 ? 'Abono' : 'Anticipo',
      date: new Date().toISOString().split('T')[0],
      method: 'Transferencia'
    });
  };

  const startEditSelectedVendor = () => {
    if (!selectedVendor) return;
    const normalizedCategory =
      (selectedVendor.category === 'Fotografía' || selectedVendor.category === 'Video') &&
      vendorCategories.includes('Fotografía y Video')
        ? 'Fotografía y Video'
        : selectedVendor.category;
    setEditVendorDraft({
      name: selectedVendor.name,
      contactName: selectedVendor.contactName || '',
      category: normalizedCategory,
      phone: selectedVendor.phone || '',
      totalCost: String(selectedVendor.totalCost || ''),
      nextDueDate: selectedVendor.nextDueDate || '',
      locations: selectedVendor.locations && selectedVendor.locations.length > 0 ? selectedVendor.locations : ['RECEPCIÓN'],
      teamResponsible: selectedVendor.teamResponsible || '',
      notes: selectedVendor.notes || ''
    });
    setIsEditingVendor(true);
    setShowAddPaymentForm(false);
  };

  const handleSaveVendorEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVendor || !editVendorDraft.name.trim()) return;
    updateWedding(prev => ({
      ...prev,
      vendors: prev.vendors.map(v =>
        v.id === selectedVendor.id
          ? {
              ...v,
              name: editVendorDraft.name.trim(),
              contactName: editVendorDraft.contactName.trim() || undefined,
              category: editVendorDraft.category,
              phone: editVendorDraft.phone.trim(),
              totalCost: Number(editVendorDraft.totalCost) || 0,
              nextDueDate: editVendorDraft.nextDueDate,
              locations: editVendorDraft.locations.length > 0 ? editVendorDraft.locations : ['RECEPCIÓN'],
              teamResponsible: editVendorDraft.teamResponsible.trim(),
              notes: editVendorDraft.notes.trim()
            }
          : v
      )
    }));
    setIsEditingVendor(false);
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVendor) return;
    const amount = Number(paymentDraft.amount);
    if (!amount || amount <= 0) return;

    const newPayment: PaymentRecord = {
      id: `pay_${Date.now()}`,
      date: paymentDraft.date || new Date().toISOString().split('T')[0],
      amount,
      concept: paymentDraft.concept.trim() || 'Abono',
      method: paymentDraft.method
    };

    updateWedding(prev => ({
      ...prev,
      vendors: prev.vendors.map(v => {
        if (v.id !== selectedVendor.id) return v;
        const basePayments =
          v.payments && v.payments.length > 0
            ? v.payments
            : v.paidAmount > 0
            ? [{ id: `legacy_${v.id}`, date: '', amount: v.paidAmount, concept: 'Anticipo inicial', method: 'Transferencia' as const }]
            : [];
        const nextPayments = [newPayment, ...basePayments];
        const nextPaid = nextPayments.reduce((s, p) => s + p.amount, 0);
        return { ...v, payments: nextPayments, paidAmount: nextPaid };
      })
    }));

    setPaymentDraft({
      amount: '',
      concept: 'Abono',
      date: new Date().toISOString().split('T')[0],
      method: 'Transferencia'
    });
    setShowAddPaymentForm(false);
  };

  const handleDeletePayment = (vendorId: string, paymentId: string) => {
    updateWedding(prev => ({
      ...prev,
      vendors: prev.vendors.map(v => {
        if (v.id !== vendorId) return v;
        const nextPayments = (v.payments || []).filter(p => p.id !== paymentId);
        const nextPaid = nextPayments.reduce((s, p) => s + p.amount, 0);
        return { ...v, payments: nextPayments, paidAmount: nextPaid };
      })
    }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] uppercase tracking-[0.2em] font-semibold text-[#C48B81]">
            Control Financiero
          </span>
          <h2 className="font-editorial text-3xl sm:text-4xl text-[#4E3841] mt-1">
            Presupuesto
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowQuoteModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-[#FAF7F6] text-[#4E3841] border border-[#ECE2E4] text-xs font-medium shadow-2xs transition cursor-pointer"
          >
            <Scale className="w-3.5 h-3.5 text-[#C48B81]" />
            <span>Nueva Cotización</span>
          </button>
          <button
            onClick={() => setShowVendorModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#8F606A] hover:bg-[#7B505A] text-white text-xs font-medium shadow-2xs transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Proveedor</span>
          </button>
        </div>
      </div>

      {/* Minimalist Underlined Sub-Tabs */}
      <div className="flex items-center gap-6 border-b border-[#ECE2E4] overflow-x-auto max-w-full no-scrollbar">
        {[
          { id: 'resumen', label: 'Resumen' },
          { id: 'comparador', label: `Cotizaciones (${quotes.length})` },
          { id: 'proveedores', label: `Contratados (${vendors.length})` },
          { id: 'archivos', label: `Contratos (${files.length})` }
        ].map(t => (
          <button
            key={t.id}
            onClick={() => setSubTab(t.id as any)}
            className={`pb-2.5 text-xs tracking-wide whitespace-nowrap border-b-2 transition cursor-pointer ${
              subTab === t.id
                ? 'border-[#C48B81] text-[#A86B60] font-medium'
                : 'border-transparent text-[#8C767E] hover:text-[#4E3841]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* SUB-TAB 1: RESUMEN FINANCIERO */}
      {subTab === 'resumen' && (() => {
        const paidPct = totalContracted > 0 ? Math.min(100, Math.round((totalPaid / totalContracted) * 100)) : 0;
        const availableBudget = profile.budgetGoal - totalContracted;

        // Category breakdown
        const catMap = new Map<string, { total: number; paid: number; count: number }>();
        vendors.forEach(v => {
          const cat = v.category || 'Otro';
          const prev = catMap.get(cat) || { total: 0, paid: 0, count: 0 };
          catMap.set(cat, {
            total: prev.total + (v.totalCost || 0),
            paid: prev.paid + (v.paidAmount || 0),
            count: prev.count + 1
          });
        });
        const categoryBreakdown = Array.from(catMap.entries())
          .map(([category, info]) => ({ category, ...info }))
          .sort((a, b) => b.total - a.total);

        // Upcoming open balances
        const pendingVendors = vendors
          .filter(v => (v.totalCost || 0) > (v.paidAmount || 0))
          .sort((a, b) => (a.nextDueDate || '9999-12-31').localeCompare(b.nextDueDate || '9999-12-31'));

        return (
          <div className="space-y-5">
            {/* 3 Executive KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#ECE2E4] shadow-2xs flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase tracking-[0.18em] font-semibold text-[#8C767E]">
                    Presupuesto Meta
                  </span>
                  {!editingGoal && (
                    <button
                      type="button"
                      onClick={() => {
                        setGoalDraft(String(profile.budgetGoal || 0));
                        setEditingGoal(true);
                      }}
                      className="p-1 rounded-full text-[#8C767E] hover:text-[#C48B81] hover:bg-[#FAF7F6] transition cursor-pointer"
                      title="Editar presupuesto meta"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {editingGoal ? (
                  <form
                    onSubmit={e => {
                      e.preventDefault();
                      const val = Math.max(0, Number(goalDraft) || 0);
                      updateWedding(prev => ({ ...prev, profile: { ...prev.profile, budgetGoal: val } }));
                      setEditingGoal(false);
                    }}
                    className="flex items-center gap-2 mt-2"
                  >
                    <input
                      type="number"
                      min={0}
                      autoFocus
                      value={goalDraft}
                      onChange={e => setGoalDraft(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl bg-[#FAF7F6] border border-[#C48B81] text-sm font-medium text-[#4E3841]"
                    />
                    <button
                      type="submit"
                      className="p-2 rounded-xl bg-[#8F606A] text-white cursor-pointer shrink-0"
                      title="Guardar"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </form>
                ) : (
                  <div className="font-editorial text-2xl xl:text-3xl text-[#4E3841] mt-1.5 tabular-nums">
                    {formatMXN(profile.budgetGoal)}
                  </div>
                )}

                <div className="mt-3.5 h-1.5 w-full bg-[#FAF7F6] rounded-full overflow-hidden">
                  <div className="h-full bg-[#C48B81] rounded-full transition-all" style={{ width: `${budgetUsedPct}%` }} />
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px] text-[#8C767E] font-light">
                  <span>{budgetUsedPct}% contratado</span>
                  <span>
                    {availableBudget >= 0
                      ? `Disponible: ${formatMXN(availableBudget)}`
                      : `Excedido: ${formatMXN(Math.abs(availableBudget))}`}
                  </span>
                </div>
              </div>

              <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#ECE2E4] shadow-2xs flex flex-col justify-between">
                <span className="text-[10px] uppercase tracking-[0.18em] font-semibold text-[#577355]">
                  Total Liquidado
                </span>
                <div className="font-editorial text-2xl xl:text-3xl text-[#455C44] mt-1.5 tabular-nums">{formatMXN(totalPaid)}</div>
                <div className="mt-3.5 h-1.5 w-full bg-[#FAF7F6] rounded-full overflow-hidden">
                  <div className="h-full bg-[#577355] rounded-full transition-all" style={{ width: `${paidPct}%` }} />
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px] text-[#577355] font-light">
                  <span>{paidPct}% de lo contratado</span>
                  <span>Contratado: {formatMXN(totalContracted)}</span>
                </div>
              </div>

              <div className="bg-[#F2E8EA] text-[#4E3841] rounded-3xl p-5 sm:p-6 border border-[#E3D1D5] shadow-2xs flex flex-col justify-between relative overflow-hidden">
                <span className="text-[10px] uppercase tracking-[0.18em] font-semibold text-[#855C65]">
                  Saldo Por Liquidar
                </span>
                <div className="font-editorial text-2xl xl:text-3xl text-[#4E3841] mt-1.5 tabular-nums">{formatMXN(totalRemaining)}</div>
                <div className="mt-4 pt-3 border-t border-[#E3D1D5] flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px] text-[#7A5866]">
                  <span>
                    {pendingVendors.length} de {vendors.length} proveedores con saldo
                  </span>
                  <button
                    type="button"
                    onClick={() => setSubTab('proveedores')}
                    className="inline-flex items-center gap-1 text-[#C48B81] hover:text-[#8F606A] font-semibold cursor-pointer"
                  >
                    <span>Ver</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>

            {/* 2-Column Studio Financial Insights */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Category Breakdown + Subtle Recommended % Guide */}
              <div className="lg:col-span-6 bg-white rounded-3xl p-6 border border-[#ECE2E4] shadow-2xs space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[10px] uppercase tracking-[0.18em] font-semibold text-[#C48B81]">
                      {breakdownMode === 'actual' ? 'Inversión por Rubro' : 'Referencia Sugerida'}
                    </span>
                    <h3 className="font-editorial text-2xl text-[#4E3841] mt-0.5">
                      {breakdownMode === 'actual' ? 'Desglose por Categoría' : 'Guía de Distribución'}
                    </h3>
                  </div>
                  <div className="inline-flex items-center p-0.5 rounded-full bg-[#FAF7F6] border border-[#ECE2E4] shrink-0">
                    <button
                      type="button"
                      onClick={() => setBreakdownMode('actual')}
                      className={`px-3 py-1 rounded-full text-[11px] font-medium transition cursor-pointer ${
                        breakdownMode === 'actual'
                          ? 'bg-[#8F606A] text-white'
                          : 'text-[#8C767E] hover:text-[#4E3841]'
                      }`}
                    >
                      Actual
                    </button>
                    <button
                      type="button"
                      onClick={() => setBreakdownMode('guia')}
                      className={`px-3 py-1 rounded-full text-[11px] font-medium transition cursor-pointer ${
                        breakdownMode === 'guia'
                          ? 'bg-[#8F606A] text-white'
                          : 'text-[#8C767E] hover:text-[#4E3841]'
                      }`}
                    >
                      Guía %
                    </button>
                  </div>
                </div>

                {breakdownMode === 'guia' ? (
                  (() => {
                    const goal = profile.budgetGoal || 0;
                    const bucketTotals: Record<string, number> = {};
                    vendors.forEach(v => {
                      const bId = matchVendorToGuideBucket(v.category);
                      bucketTotals[bId] = (bucketTotals[bId] || 0) + (v.totalCost || 0);
                    });
                    return (
                      <div className="space-y-2.5">
                        {goal <= 0 && (
                          <p className="text-[11px] text-[#8C767E] bg-[#FAF7F6] px-3 py-2 rounded-xl border border-[#ECE2E4]">
                            Define tu <strong>Presupuesto Meta</strong> arriba para ver los montos sugeridos en MXN.
                          </p>
                        )}
                        <div className="divide-y divide-[#FAF7F6]">
                          {BUDGET_GUIDE_BUCKETS.map(b => {
                            const spent = bucketTotals[b.id] || 0;
                            const minAmt = goal * (b.min / 100);
                            const maxAmt = goal * (b.max / 100);
                            const isOver = goal > 0 && spent > maxAmt;
                            const isInRange = spent > 0 && !isOver;
                            const dotClass = isOver
                              ? 'bg-[#C48B81]'
                              : isInRange
                              ? 'bg-[#577355]'
                              : 'bg-[#DFD4D7]';

                            return (
                              <div
                                key={b.id}
                                className="py-2 flex items-center justify-between gap-3 text-xs"
                                title={b.hint}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} />
                                  <div className="min-w-0">
                                    <span className="font-medium text-[#4E3841] truncate block leading-tight">
                                      {b.label}{' '}
                                      <span className="text-[11px] text-[#C48B81] font-normal">
                                        {b.min}–{b.max}%
                                      </span>
                                    </span>
                                    <span className="text-[10px] text-[#8C767E] truncate block">
                                      {b.hint}
                                    </span>
                                  </div>
                                </div>
                                <div className="text-right shrink-0 tabular-nums">
                                  {goal > 0 ? (
                                    <>
                                      <div className={`text-[11px] font-medium ${isOver ? 'text-[#A86B60]' : spent > 0 ? 'text-[#455C44]' : 'text-[#8C767E]'}`}>
                                        {spent > 0 ? formatMXN(spent) : '—'}
                                      </div>
                                      <div className="text-[10px] text-[#8C767E] font-light">
                                        {formatMXN(minAmt)} – {formatMXN(maxAmt)}
                                      </div>
                                    </>
                                  ) : (
                                    <span className="text-[11px] text-[#8C767E]">
                                      {spent > 0 ? formatMXN(spent) : `${b.min}–${b.max}%`}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        <div className="pt-2 border-t border-[#FAF7F6] flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#8C767E]">
                          <span>Referencia orientativa (100% total)</span>
                          <div className="flex items-center gap-3">
                            <span className="inline-flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#577355]" /> En rango
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#C48B81]" /> Por encima
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#DFD4D7]" /> Pendiente
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })()
                ) : categoryBreakdown.length === 0 ? (
                  <div className="py-10 text-center space-y-2 bg-[#FAF7F6] rounded-2xl border border-dashed border-[#ECE2E4]">
                    <p className="text-xs text-[#8C767E]">Aún no tienes proveedores contratados.</p>
                    <button
                      type="button"
                      onClick={() => setShowVendorModal(true)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#C48B81] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Agregar primer proveedor</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3.5 pt-1">
                    {categoryBreakdown.map(item => {
                      const base = profile.budgetGoal > 0 ? profile.budgetGoal : totalContracted;
                      const share = base > 0 ? Math.round((item.total / base) * 100) : 0;
                      const barWidth = Math.min(100, Math.max(share, 3));
                      const catPaidPct = item.total > 0 ? Math.min(100, Math.round((item.paid / item.total) * 100)) : 0;
                      return (
                        <div key={item.category} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-[#4E3841] truncate">
                              {item.category}{' '}
                              <span className="text-[11px] text-[#8C767E] font-light">({item.count})</span>
                            </span>
                            <span className="text-[#4E3841] font-medium shrink-0">
                              {formatMXN(item.total)}{' '}
                              <span className="text-[11px] text-[#8C767E] font-light">
                                · {share}%{profile.budgetGoal > 0 ? ' del presupuesto' : ''}
                              </span>
                            </span>
                          </div>
                          <div className="h-2 w-full bg-[#FAF7F6] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#C48B81] rounded-full transition-all"
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-[#8C767E] font-light">
                            <span>Pagado: {formatMXN(item.paid)} ({catPaidPct}%)</span>
                            <span>Resta: {formatMXN(Math.max(0, item.total - item.paid))}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right: Pending Balances & Recent Payments */}
              <div className="lg:col-span-6 bg-white rounded-3xl p-6 border border-[#ECE2E4] shadow-2xs flex flex-col justify-between space-y-5">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[10px] uppercase tracking-[0.18em] font-semibold text-[#C48B81]">
                        Calendario de Saldos
                      </span>
                      <h3 className="font-editorial text-2xl text-[#4E3841] mt-0.5">
                        Próximos Pagos
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSubTab('proveedores')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#C48B81] hover:text-[#A86B60] cursor-pointer"
                    >
                      <span>Ver todos</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {pendingVendors.length === 0 ? (
                    <div className="py-8 text-center text-xs text-[#577355] bg-[#FAF7F6] rounded-2xl">
                      {vendors.length === 0
                        ? 'Registra tus proveedores contratados para llevar el control de tus pagos.'
                        : '¡Excelente! No tienes saldos pendientes por liquidar.'}
                    </div>
                  ) : (
                    <div className="divide-y divide-[#FAF8F5]">
                      {pendingVendors.slice(0, 5).map(v => {
                        const rem = Math.max(0, (v.totalCost || 0) - (v.paidAmount || 0));
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => openVendorDetail(v)}
                            className="w-full py-3 px-2 -mx-2 rounded-xl hover:bg-[#FAF7F6] flex items-center justify-between gap-3 text-left transition cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-[#4E3841] truncate">{v.name}</div>
                              <div className="text-[11px] text-[#8C767E] font-light flex items-center gap-1.5 mt-0.5">
                                <span>{v.category}</span>
                                {v.nextDueDate && (
                                  <>
                                    <span>·</span>
                                    <span className="inline-flex items-center gap-1">
                                      <Calendar className="w-3 h-3 text-[#C48B81]" />
                                      {formatShortDate(v.nextDueDate)}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="text-sm font-semibold text-[#A86B60]">{formatMXN(rem)}</div>
                              <div className="text-[10px] text-[#8C767E]">por liquidar</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Recent Payments Mini Strip */}
                {allPayments.length > 0 && (
                  <div className="pt-4 border-t border-[#ECE2E4] space-y-2.5">
                    <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] font-semibold text-[#577355]">
                      <Receipt className="w-3.5 h-3.5" />
                      <span>Últimos abonos registrados</span>
                    </div>
                    <div className="space-y-1.5">
                      {allPayments.slice(0, 3).map(p => (
                        <div key={p.id} className="flex items-center justify-between text-xs">
                          <span className="text-[#4E3841] truncate pr-2">
                            {p.vendorName}{' '}
                            <span className="text-[#8C767E] font-light">· {p.concept}</span>
                          </span>
                          <span className="font-medium text-[#455C44] shrink-0">+{formatMXN(p.amount)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* SUB-TAB 2: COMPARADOR DE COTIZACIONES */}
      {subTab === 'comparador' && (
        <div className="space-y-4">
          {quotes.length === 0 ? (
            <div className="bg-white rounded-3xl p-10 text-center border border-[#ECE2E4] space-y-3">
              <div className="w-12 h-12 rounded-full bg-[#FAF7F6] border border-[#ECE2E4] flex items-center justify-center mx-auto text-[#C48B81]">
                <Scale className="w-5 h-5" />
              </div>
              <h3 className="font-editorial text-2xl text-[#4E3841]">Compara antes de firmar</h3>
              <p className="text-xs text-[#8C767E] max-w-md mx-auto font-light leading-relaxed">
                Guarda hasta 3 cotizaciones por categoría (fotógrafo, banquete, flores) para ver pros, contras y precios lado a lado antes de elegir.
              </p>
              <button
                onClick={() => setShowQuoteModal(true)}
                className="mt-2 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#8F606A] text-white text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar primera cotización</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {quotes.map(q => {
                const p1Name = (profile.partner1 || 'Novia').trim().split(' ')[0];
                const p2Name = (profile.partner2 || '').trim().split(' ')[0];
                const v1 = Boolean(q.votes?.partner1);
                const v2 = Boolean(q.votes?.partner2);
                const bothMatch = Boolean(p2Name && v1 && v2);
                const toggleVote = (who: 'partner1' | 'partner2') => {
                  updateWedding(prev => ({
                    ...prev,
                    quotes: prev.quotes.map(item =>
                      item.id === q.id
                        ? { ...item, votes: { ...(item.votes || {}), [who]: !item.votes?.[who] } }
                        : item
                    )
                  }));
                };
                return (
                <div key={q.id} className={`bg-white rounded-2xl p-5 border shadow-2xs flex flex-col justify-between space-y-4 transition ${bothMatch ? 'border-[#BFD4C1] ring-1 ring-[#D4E2D5]' : 'border-[#ECE2E4]'}`}>
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#FAF7F6] text-[#8C767E] border border-[#ECE2E4]">
                          {q.category}
                        </span>
                        {bothMatch && (
                          <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[#EEF3EE] text-[#455C44] border border-[#D4E2D5]">
                            ¡Coinciden!
                          </span>
                        )}
                      </div>
                      <button
                        onClick={() => updateWedding(prev => ({ ...prev, quotes: prev.quotes.filter(x => x.id !== q.id) }))}
                        className="text-[#8C767E]/50 hover:text-rose-600 p-1 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div>
                      <h4 className="font-editorial text-xl text-[#4E3841]">{q.vendorName}</h4>
                      <div className="font-editorial text-2xl text-[#C48B81] mt-0.5">{formatMXN(q.price)}</div>
                    </div>
                    {q.includes && (
                      <p className="text-xs text-[#5A524C] font-light leading-relaxed">{q.includes}</p>
                    )}
                    {q.pros && (
                      <div className="text-[11px] bg-[#E5EDE6]/60 text-[#384C3A] p-2.5 rounded-xl">
                        <strong>✓ Me gusta:</strong> {q.pros}
                      </div>
                    )}
                    {q.cons && (
                      <div className="text-[11px] bg-[#F7EDEB]/70 text-[#A86B60] p-2.5 rounded-xl">
                        <strong>· A considerar:</strong> {q.cons}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-[#FAF7F6]">
                    {/* Voto rápido en pareja */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[10px] uppercase tracking-wider text-[#8C767E] font-medium">Favorita de:</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleVote('partner1')}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                            v1
                              ? 'bg-[#F2E8EA] text-[#8F606A] border-[#D9C0C6]'
                              : 'bg-[#FAF7F6] text-[#8C767E] border-[#ECE2E4] hover:border-[#C48B81]'
                          }`}
                        >
                          {v1 ? '♥' : '♡'} {p1Name}
                        </button>
                        {p2Name && (
                          <button
                            type="button"
                            onClick={() => toggleVote('partner2')}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                              v2
                                ? 'bg-[#F2E8EA] text-[#8F606A] border-[#D9C0C6]'
                                : 'bg-[#FAF7F6] text-[#8C767E] border-[#ECE2E4] hover:border-[#C48B81]'
                            }`}
                          >
                            {v2 ? '♥' : '♡'} {p2Name}
                          </button>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => handleHireQuote(q)}
                      className="w-full py-2.5 rounded-full bg-[#8F606A] hover:bg-[#7B505A] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5 text-[#C48B81]" />
                      <span>Elegir y pasar a Contratados</span>
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: PROVEEDORES CONTRATADOS + HISTORIAL DE PAGOS */}
      {subTab === 'proveedores' && (
        <div className="space-y-6">
          {vendors.length === 0 ? (
            <div className="bg-white rounded-3xl p-10 text-center border border-[#ECE2E4] space-y-3">
              <div className="w-12 h-12 rounded-full bg-[#FAF7F6] border border-[#ECE2E4] flex items-center justify-center mx-auto text-[#C48B81]">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="font-editorial text-2xl text-[#4E3841]">Tu equipo de ensueño comienza aquí</h3>
              <p className="text-xs text-[#8C767E] max-w-md mx-auto font-light">
                Agrega a tus proveedores confirmados para llevar tus anticipos, saldos y fechas límite en orden.
              </p>
              <button
                onClick={() => setShowVendorModal(true)}
                className="mt-2 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#8F606A] text-white text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar primer proveedor</span>
              </button>
            </div>
          ) : (
            <>
              {/* Selector de filtro por etapa + vista: Tarjetas vs Lista */}
              {(() => {
                const visibleVendors = vendorLocationFilter === 'TODAS'
                  ? vendors
                  : vendors.filter(v => (v.locations && v.locations.length > 0 ? v.locations : ['RECEPCIÓN']).includes(vendorLocationFilter));
                return (
                  <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['TODAS', ...VENDOR_LOCATIONS] as const).map(loc => {
                    const active = vendorLocationFilter === loc;
                    const count = loc === 'TODAS'
                      ? vendors.length
                      : vendors.filter(v => (v.locations && v.locations.length > 0 ? v.locations : ['RECEPCIÓN']).includes(loc)).length;
                    return (
                      <button
                        key={loc}
                        type="button"
                        onClick={() => setVendorLocationFilter(loc)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-medium transition cursor-pointer border ${
                          active
                            ? 'bg-[#8F606A] text-white border-[#8F606A]'
                            : 'bg-white text-[#8C767E] border-[#ECE2E4] hover:text-[#4E3841]'
                        }`}
                      >
                        <span>{loc === 'TODAS' ? 'Todas' : loc.charAt(0) + loc.slice(1).toLowerCase()}</span>
                        <span className={`text-[10px] ${active ? 'text-[#C48B81]' : 'text-[#8C767E]/70'}`}>{count}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="inline-flex items-center bg-white border border-[#ECE2E4] rounded-full p-1 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => handleSetVendorsView('cards')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                      vendorsViewMode === 'cards'
                        ? 'bg-[#8F606A] text-white shadow-2xs'
                        : 'text-[#8C767E] hover:text-[#4E3841]'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>Tarjetas</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetVendorsView('list')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                      vendorsViewMode === 'list'
                        ? 'bg-[#8F606A] text-white shadow-2xs'
                        : 'text-[#8C767E] hover:text-[#4E3841]'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    <span>Lista</span>
                  </button>
                </div>
              </div>

              {visibleVendors.length === 0 ? (
                <div className="bg-white rounded-3xl p-8 text-center border border-[#ECE2E4] text-xs text-[#8C767E]">
                  No hay proveedores asignados a esta etapa todavía.
                </div>
              ) : vendorsViewMode === 'cards' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {visibleVendors.map(v => {
                  const rem = Math.max(0, v.totalCost - v.paidAmount);
                  const pct = v.totalCost > 0 ? Math.min(100, Math.round((v.paidAmount / v.totalCost) * 100)) : 0;
                  return (
                    <div
                      key={v.id}
                      onClick={() => openVendorDetail(v, false)}
                      className="bg-white rounded-2xl p-5 border border-[#ECE2E4] hover:border-[#C48B81]/70 shadow-2xs space-y-3.5 transition cursor-pointer group"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <span className="text-[10px] uppercase tracking-wider text-[#8C767E] font-semibold">
                            {v.category}
                          </span>
                          <h4 className="font-editorial text-xl text-[#4E3841] group-hover:text-[#A86B60] transition-colors break-words">
                            {v.name}
                          </h4>
                          {v.contactName && (
                            <p className="text-xs text-[#8C767E] mt-0.5">
                              Contacto: <span className="text-[#4E3841] font-medium">{v.contactName}</span>
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                            {(v.locations && v.locations.length > 0 ? v.locations : ['RECEPCIÓN']).map(loc => (
                              <span
                                key={loc}
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-semibold uppercase tracking-wider ${getLocationBadgeClass(loc)}`}
                              >
                                {loc}
                              </span>
                            ))}
                            {isInternalTeam && v.teamResponsible && (
                              <div
                                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F7EDEB] text-[#8A4D43] border border-[#ECD9D5] text-[11px] font-medium max-w-full"
                                title="Nota interna del equipo (no visible para novios)"
                              >
                                <UserCheck className="w-3 h-3 shrink-0" />
                                <span className="truncate">Equipo: {v.teamResponsible}</span>
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                          {v.phone && (
                            <a
                              href={`https://wa.me/${formatWaNumber(v.phone)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="p-2 rounded-full bg-[#E5EDE6] text-[#384C3A] hover:opacity-80 transition"
                              title="Escribir por WhatsApp"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            onClick={() => openVendorDetail(v, false)}
                            className="p-2 rounded-full text-[#8C767E] hover:text-[#4E3841] hover:bg-[#FAF7F6] transition cursor-pointer"
                            title="Ver detalle y editar"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              if (confirm(`¿Eliminar a ${v.name}?`)) {
                                updateWedding(prev => ({ ...prev, vendors: prev.vendors.filter(x => x.id !== v.id) }));
                              }
                            }}
                            className="p-2 rounded-full text-[#8C767E]/50 hover:text-rose-600 cursor-pointer"
                            title="Eliminar proveedor"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="h-1.5 w-full bg-[#FAF7F6] rounded-full overflow-hidden">
                        <div className="h-full bg-[#577355] rounded-full transition-all" style={{ width: `${pct}%` }} />
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-xs bg-[#FAF7F6] p-3 rounded-xl">
                        <div>
                          <span className="text-[10px] text-[#8C767E] block">Total</span>
                          <strong className="text-[#4E3841]">{formatMXN(v.totalCost)}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] text-[#577355] block">Pagado</span>
                          <strong className="text-[#455C44]">{formatMXN(v.paidAmount)}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] text-[#A86B60] block">Restante</span>
                          <strong className="text-[#A86B60]">{formatMXN(rem)}</strong>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-[#8C767E] font-light">
                          {v.nextDueDate ? `Próximo pago: ${formatShortDate(v.nextDueDate)}` : 'Sin fecha límite'}
                        </span>
                        <button
                          onClick={e => {
                            e.stopPropagation();
                            openVendorDetail(v, true);
                          }}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#FAF7F6] hover:bg-[#F2E8EA] text-[#4E3841] border border-[#ECE2E4] text-xs font-medium cursor-pointer transition"
                        >
                          <Wallet className="w-3 h-3 text-[#577355]" />
                          <span>+ Abonar</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              ) : (
              /* Vista Lista (Tabla compacta sin recorte horizontal) */
              <div className="bg-white rounded-3xl border border-[#ECE2E4] shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#ECE2E4] bg-[#FAF7F6]/70 text-[10px] uppercase tracking-[0.14em] text-[#8C767E] font-semibold">
                        <th className="py-3 pl-5 pr-2.5">Proveedor</th>
                        <th className="py-3 px-2.5">Participa en</th>
                        <th className="py-3 px-2.5 text-right">Total</th>
                        <th className="py-3 px-2.5 text-right">Pagado</th>
                        <th className="py-3 px-2.5 text-right">Restante</th>
                        <th className="py-3 pl-2.5 pr-5 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#FAF8F5] text-xs">
                      {visibleVendors.map(v => {
                        const rem = Math.max(0, v.totalCost - v.paidAmount);
                        const pct = v.totalCost > 0 ? Math.min(100, Math.round((v.paidAmount / v.totalCost) * 100)) : 0;
                        return (
                          <tr
                            key={v.id}
                            onClick={() => openVendorDetail(v, false)}
                            className="hover:bg-[#FAF7F6]/75 transition cursor-pointer group"
                          >
                            <td className="py-3 pl-5 pr-2.5 min-w-[200px]">
                              <div className="font-editorial text-base text-[#4E3841] group-hover:text-[#A86B60] transition-colors leading-snug">
                                {v.name}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                <span className="text-[10px] uppercase tracking-wider text-[#8C767E] font-medium">
                                  {v.category}
                                </span>
                                {v.contactName && (
                                  <span className="text-[11px] text-[#6B5A60]">
                                    · {v.contactName}
                                  </span>
                                )}
                                {isInternalTeam && v.teamResponsible && (
                                  <div
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F7EDEB] text-[#8A4D43] border border-[#ECD9D5] text-[10px] font-medium max-w-[220px]"
                                    title="Nota interna del equipo (no visible para novios)"
                                  >
                                    <UserCheck className="w-3 h-3 shrink-0" />
                                    <span className="truncate">Equipo: {v.teamResponsible}</span>
                                  </div>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-2.5">
                              <div className="inline-flex flex-wrap items-center gap-1">
                                {(v.locations && v.locations.length > 0 ? v.locations : ['RECEPCIÓN']).map(loc => (
                                  <span
                                    key={loc}
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-semibold uppercase tracking-wider whitespace-nowrap ${getLocationBadgeClass(loc)}`}
                                  >
                                    {loc}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="py-3 px-2.5 text-right font-medium text-[#4E3841] whitespace-nowrap">
                              {formatMXN(v.totalCost)}
                            </td>
                            <td className="py-3 px-2.5 text-right whitespace-nowrap">
                              <div className="font-medium text-[#455C44]">{formatMXN(v.paidAmount)}</div>
                              <div className="mt-1 h-1 w-12 ml-auto bg-[#FAF7F6] rounded-full overflow-hidden">
                                <div className="h-full bg-[#577355] rounded-full" style={{ width: `${pct}%` }} />
                              </div>
                            </td>
                            <td className="py-3 px-2.5 text-right whitespace-nowrap">
                              <div>
                                {rem === 0 && v.totalCost > 0 ? (
                                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#E5EDE6] text-[#384C3A] text-[10px] font-medium">
                                    Liquidado
                                  </span>
                                ) : (
                                  <span className="font-medium text-[#A86B60]">{formatMXN(rem)}</span>
                                )}
                              </div>
                              {v.nextDueDate && (
                                <div className="text-[10px] text-[#8C767E] font-light mt-0.5">
                                  {formatShortDate(v.nextDueDate)}
                                </div>
                              )}
                            </td>
                            <td className="py-3 pl-2.5 pr-5 text-right whitespace-nowrap" onClick={e => e.stopPropagation()}>
                              <div className="inline-flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => openVendorDetail(v, true)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#FAF7F6] hover:bg-[#F2E8EA] text-[#4E3841] border border-[#ECE2E4] text-[11px] font-medium cursor-pointer transition"
                                >
                                  <Wallet className="w-3 h-3 text-[#577355]" />
                                  <span>Abonar</span>
                                </button>
                                {v.phone && (
                                  <a
                                    href={`https://wa.me/${formatWaNumber(v.phone)}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="p-1.5 rounded-full bg-[#E5EDE6] text-[#384C3A] hover:opacity-80 transition"
                                    title="Escribir por WhatsApp"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5" />
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openVendorDetail(v, false)}
                                  className="p-1.5 rounded-full text-[#8C767E] hover:text-[#4E3841] hover:bg-[#FAF7F6] transition cursor-pointer"
                                  title="Ver detalle y editar"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (confirm(`¿Eliminar a ${v.name}?`)) {
                                      updateWedding(prev => ({ ...prev, vendors: prev.vendors.filter(x => x.id !== v.id) }));
                                    }
                                  }}
                                  className="p-1.5 rounded-full text-[#8C767E]/50 hover:text-rose-600 cursor-pointer"
                                  title="Eliminar proveedor"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
              )}
                  </>
                );
              })()}

              {/* Historial Global de Pagos */}
              <div className="bg-white rounded-3xl p-6 border border-[#ECE2E4] shadow-2xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[10px] uppercase tracking-[0.18em] font-semibold text-[#8C767E]">
                      Bitácora de Liquidación
                    </span>
                    <h3 className="font-editorial text-2xl text-[#4E3841] mt-0.5">
                      Historial de Pagos
                    </h3>
                  </div>
                  <span className="text-xs text-[#8C767E] font-light">
                    {allPayments.length} {allPayments.length === 1 ? 'pago' : 'pagos'}
                  </span>
                </div>

                {allPayments.length === 0 ? (
                  <p className="text-xs text-[#8C767E] text-center py-6 font-light bg-[#FAF7F6] rounded-2xl">
                    Aún no has registrado pagos. Haz clic en <strong>+ Abonar</strong> en cualquier proveedor para llevar tu historial.
                  </p>
                ) : (
                  <div className="divide-y divide-[#FAF8F5]">
                    {allPayments.map(p => (
                      <div
                        key={p.id}
                        onClick={() => {
                          const target = vendors.find(v => v.id === p.vendorId);
                          if (target) openVendorDetail(target, false);
                        }}
                        className="py-3 flex items-center justify-between gap-3 hover:bg-[#FAF7F6]/60 px-2 rounded-xl transition cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-[#E5EDE6] text-[#384C3A] flex items-center justify-center shrink-0">
                            <Receipt className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#4E3841] truncate">
                              {p.vendorName} <span className="text-[#8C767E] font-light">· {p.concept}</span>
                            </p>
                            <p className="text-[11px] text-[#8C767E] font-light">
                              {p.date ? formatShortDate(p.date) : 'Sin fecha'} · {p.method}
                            </p>
                          </div>
                        </div>
                        <span className="font-editorial text-base text-[#455C44] shrink-0">
                          +{formatMXN(p.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* SUB-TAB 4: CONTRATOS Y COMPROBANTES */}
      {subTab === 'archivos' && (
        <div className="bg-white rounded-3xl p-6 border border-[#ECE2E4] shadow-2xs space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="font-editorial text-2xl text-[#4E3841]">Contratos & Comprobantes</h3>
              <p className="text-xs text-[#8C767E] font-light">Guarda tus contratos y recibos de pago en orden.</p>
            </div>
            <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#8F606A] hover:bg-[#7B505A] text-white text-xs font-medium cursor-pointer shrink-0 transition">
              <Upload className="w-3.5 h-3.5" />
              <span>Subir</span>
              <input type="file" onChange={handleUploadFileRef} className="hidden" />
            </label>
          </div>

          {files.length === 0 ? (
            <p className="text-xs text-[#8C767E] text-center py-8 font-light">
              Aún no has guardado contratos o comprobantes.
            </p>
          ) : (
            <div className="divide-y divide-[#FAF8F5]">
              {files.map(f => (
                <div
                  key={f.id}
                  onClick={() => setPreviewFile(f)}
                  className="py-3 px-2 flex items-center justify-between gap-3 hover:bg-[#FAF7F6]/70 rounded-xl transition cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileCheck className="w-4 h-4 text-[#C48B81] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#4E3841] group-hover:text-[#A86B60] transition truncate">
                        {f.name}
                      </p>
                      <p className="text-[11px] text-[#8C767E] font-light">{f.category} · {f.date}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => setPreviewFile(f)}
                      className="p-1.5 rounded-full text-[#8C767E] hover:text-[#4E3841] hover:bg-white transition cursor-pointer"
                      title="Ver vista previa"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateWedding(prev => ({ ...prev, files: prev.files.filter(x => x.id !== f.id) }))}
                      className="p-1.5 rounded-full text-[#8C767E]/50 hover:text-rose-600 cursor-pointer"
                      title="Eliminar archivo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL: VISTA PREVIA DE CONTRATO / COMPROBANTE */}
      <Modal
        isOpen={Boolean(previewFile)}
        onClose={() => setPreviewFile(null)}
        title={previewFile?.name || 'Vista Previa'}
        subtitle={previewFile ? `${previewFile.category} · ${previewFile.date}` : undefined}
        maxWidthClass="max-w-3xl"
      >
        {previewFile && (
          <div className="space-y-4">
            {previewFile.dataUrl ? (
              previewFile.mimeType?.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif)$/i.test(previewFile.name) ? (
                <div className="bg-[#FAF7F6] rounded-2xl border border-[#ECE2E4] p-3 flex items-center justify-center max-h-[65vh] overflow-auto">
                  <img
                    src={previewFile.dataUrl}
                    alt={previewFile.name}
                    className="max-h-[60vh] w-auto object-contain rounded-xl"
                  />
                </div>
              ) : previewFile.mimeType === 'application/pdf' || /\.pdf$/i.test(previewFile.name) ? (
                <div className="bg-[#FAF7F6] rounded-2xl border border-[#ECE2E4] overflow-hidden h-[65vh]">
                  <iframe
                    src={previewFile.dataUrl}
                    title={previewFile.name}
                    className="w-full h-full border-0"
                  />
                </div>
              ) : (
                <div className="bg-[#FAF7F6] rounded-2xl border border-[#ECE2E4] p-10 text-center space-y-2">
                  <FileCheck className="w-8 h-8 text-[#C48B81] mx-auto" />
                  <p className="text-sm text-[#4E3841] font-medium">Vista previa no disponible para este formato</p>
                  <p className="text-xs text-[#8C767E] font-light">Puedes descargarlo directamente para abrirlo en tu dispositivo.</p>
                </div>
              )
            ) : (
              <div className="bg-[#FAF7F6] rounded-2xl border border-[#ECE2E4] p-10 text-center space-y-2">
                <FileCheck className="w-8 h-8 text-[#C48B81] mx-auto" />
                <p className="text-sm text-[#4E3841] font-medium">Archivo de referencia sin vista previa cargada</p>
                <p className="text-xs text-[#8C767E] font-light max-w-sm mx-auto">
                  Sube un archivo nuevo (imagen o PDF) desde el botón <strong>Subir</strong> para verlo en vista previa completa aquí.
                </p>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#FAF8F5]">
              <button
                type="button"
                onClick={() => setPreviewFile(null)}
                className="px-4 py-2 text-xs text-[#8C767E] hover:text-[#4E3841] cursor-pointer"
              >
                Cerrar
              </button>
              {previewFile.dataUrl && (
                <a
                  href={previewFile.dataUrl}
                  download={previewFile.name}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#8F606A] hover:bg-[#774E57] text-white text-xs font-medium transition"
                >
                  <Download className="w-3.5 h-3.5 text-[#C48B81]" />
                  <span>Descargar</span>
                </a>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL: DETALLE, EDICIÓN E HISTORIAL DE PAGOS DEL PROVEEDOR */}
      <Modal
        isOpen={Boolean(selectedVendor)}
        onClose={() => {
          setSelectedVendorId(null);
          setIsEditingVendor(false);
          setShowAddPaymentForm(false);
        }}
        title={selectedVendor?.name || ''}
        subtitle={
          selectedVendor
            ? selectedVendor.contactName
              ? `${selectedVendor.category} · Contacto: ${selectedVendor.contactName}`
              : selectedVendor.category
            : undefined
        }
        maxWidthClass="max-w-lg"
      >
        {selectedVendor && (
          <div className="space-y-5">
            {isEditingVendor ? (
              /* Modo Edición del Proveedor */
              <form onSubmit={handleSaveVendorEdit} className="space-y-3">
                <div>
                  <label className="text-[11px] text-[#8C767E] block mb-1">Nombre del proveedor *</label>
                  <input
                    type="text"
                    required
                    value={editVendorDraft.name}
                    onChange={e => setEditVendorDraft({ ...editVendorDraft, name: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-sm"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[#8C767E] block mb-1">Nombre de contacto (opcional)</label>
                  <input
                    type="text"
                    placeholder="Ej. Ana Sofía"
                    value={editVendorDraft.contactName}
                    onChange={e => setEditVendorDraft({ ...editVendorDraft, contactName: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-[#8C767E] block mb-1">Categoría</label>
                    <select
                      value={editVendorDraft.category}
                      onChange={e => setEditVendorDraft({ ...editVendorDraft, category: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs"
                    >
                      {editVendorDraft.category && !vendorCategories.includes(editVendorDraft.category) && (
                        <option key={editVendorDraft.category} value={editVendorDraft.category}>{editVendorDraft.category}</option>
                      )}
                      {vendorCategories.map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] text-[#8C767E] block mb-1">WhatsApp</label>
                    <input
                      type="tel"
                      value={editVendorDraft.phone}
                      onChange={e => setEditVendorDraft({ ...editVendorDraft, phone: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-[#8C767E] block mb-1">Costo Total (MXN)</label>
                    <input
                      type="number"
                      required
                      value={editVendorDraft.totalCost}
                      onChange={e => setEditVendorDraft({ ...editVendorDraft, totalCost: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#8C767E] block mb-1">Próxima fecha límite</label>
                    <input
                      type="date"
                      value={editVendorDraft.nextDueDate}
                      onChange={e => setEditVendorDraft({ ...editVendorDraft, nextDueDate: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[11px] text-[#8C767E] block mb-1.5">¿Dónde participa?</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {VENDOR_LOCATIONS.map(loc => {
                      const checked = editVendorDraft.locations.includes(loc);
                      return (
                        <button
                          key={loc}
                          type="button"
                          onClick={() => {
                            const next = checked
                              ? editVendorDraft.locations.filter(x => x !== loc)
                              : [...editVendorDraft.locations, loc];
                            setEditVendorDraft({ ...editVendorDraft, locations: next.length > 0 ? next : [loc] });
                          }}
                          className={`px-2.5 py-2 rounded-xl text-[11px] font-medium border transition cursor-pointer flex items-center justify-center gap-1 ${
                            checked
                              ? 'bg-[#8F606A] text-white border-[#8F606A]'
                              : 'bg-[#FAF7F6] text-[#5A524C] border-[#ECE2E4] hover:border-[#C48B81]'
                          }`}
                        >
                          <span>{loc.charAt(0) + loc.slice(1).toLowerCase()}</span>
                          {checked && <Check className="w-3 h-3 text-[#C48B81]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {isInternalTeam && (
                  <div>
                    <label className="text-[11px] text-[#8C767E] flex items-center gap-1.5 mb-1">
                      <span>Responsable del equipo (quién habla con el proveedor)</span>
                      <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-[#F7EDEB] text-[#8A4D43]">Nota interna</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. Scarlette — confirmar horarios de montaje y accesos"
                      value={editVendorDraft.teamResponsible}
                      onChange={e => setEditVendorDraft({ ...editVendorDraft, teamResponsible: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs"
                    />
                  </div>
                )}
                <div>
                  <label className="text-[11px] text-[#8C767E] block mb-1">Notas y qué incluye</label>
                  <textarea
                    rows={3}
                    value={editVendorDraft.notes}
                    onChange={e => setEditVendorDraft({ ...editVendorDraft, notes: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingVendor(false)}
                    className="px-4 py-2 text-xs text-[#8C767E] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-full bg-[#8F606A] text-white text-xs font-medium cursor-pointer"
                  >
                    Guardar Cambios
                  </button>
                </div>
              </form>
            ) : (
              /* Modo Ficha Completa + Pagos */
              <>
                {/* Top Quick Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedVendor.phone && (
                      <a
                        href={`https://wa.me/${formatWaNumber(selectedVendor.phone)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#E5EDE6] text-[#384C3A] text-xs font-medium hover:opacity-85 transition"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>{selectedVendor.phone}</span>
                      </a>
                    )}
                    {selectedVendor.nextDueDate && (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FAF7F6] border border-[#ECE2E4] text-[11px] text-[#8C767E]">
                        <Calendar className="w-3 h-3 text-[#C48B81]" />
                        <span>Límite: {formatShortDate(selectedVendor.nextDueDate)}</span>
                      </span>
                    )}
                    {(selectedVendor.locations && selectedVendor.locations.length > 0 ? selectedVendor.locations : ['RECEPCIÓN']).map(loc => (
                      <span
                        key={loc}
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider ${getLocationBadgeClass(loc)}`}
                      >
                        {loc}
                      </span>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={startEditSelectedVendor}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#FAF7F6] hover:bg-[#F2E8EA] text-[#4E3841] border border-[#ECE2E4] text-xs font-medium transition cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3 text-[#C48B81]" />
                    <span>Editar</span>
                  </button>
                </div>

                {/* Financial Summary Box */}
                <div className="bg-[#FAF7F6] rounded-2xl p-4 border border-[#ECE2E4] space-y-3">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[#8C767E] block">Total</span>
                      <span className="font-editorial text-xl text-[#4E3841]">{formatMXN(selectedVendor.totalCost)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[#577355] block">Pagado</span>
                      <span className="font-editorial text-xl text-[#455C44]">{formatMXN(selectedVendor.paidAmount)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[#A86B60] block">Restante</span>
                      <span className="font-editorial text-xl text-[#A86B60]">
                        {formatMXN(Math.max(0, selectedVendor.totalCost - selectedVendor.paidAmount))}
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full bg-white rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#577355] rounded-full transition-all"
                      style={{
                        width: `${selectedVendor.totalCost > 0 ? Math.min(100, Math.round((selectedVendor.paidAmount / selectedVendor.totalCost) * 100)) : 0}%`
                      }}
                    />
                  </div>
                </div>

                {/* Linked Contracts & Receipts inside Vendor Modal */}
                {(() => {
                  const vendorTag = `Proveedor: ${selectedVendor.name}`.toLowerCase();
                  const linkedFiles = files.filter(
                    f =>
                      (f.notes || '').toLowerCase() === vendorTag ||
                      (selectedVendor.contractName && f.name === selectedVendor.contractName)
                  );
                  return (
                    <div className="rounded-2xl border border-[#ECE2E4] bg-white p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8C767E]">
                          Contrato y comprobantes ({linkedFiles.length})
                        </span>
                        <label className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FAF7F6] hover:bg-[#F2E8EA] text-[#4E3841] border border-[#ECE2E4] text-[11px] font-medium cursor-pointer transition">
                          <Upload className="w-3 h-3 text-[#C48B81]" />
                          <span>Adjuntar archivo</span>
                          <input
                            type="file"
                            onChange={e => handleUploadVendorContract(selectedVendor, e)}
                            className="hidden"
                          />
                        </label>
                      </div>
                      {linkedFiles.length > 0 && (
                        <div className="space-y-1.5">
                          {linkedFiles.map(f => (
                            <div
                              key={f.id}
                              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FAF7F6] text-xs"
                            >
                              <button
                                type="button"
                                onClick={() => setPreviewFile(f)}
                                className="flex items-center gap-2 min-w-0 text-left text-[#4E3841] hover:text-[#A86B60] cursor-pointer"
                              >
                                <FileCheck className="w-3.5 h-3.5 text-[#577355] shrink-0" />
                                <span className="truncate font-medium">{f.name}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateWedding(prev => ({ ...prev, files: prev.files.filter(x => x.id !== f.id) }))
                                }
                                className="text-[#8C767E]/60 hover:text-rose-600 p-1 cursor-pointer shrink-0"
                                title="Quitar archivo"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Team Responsible (Internal Note Only) */}
                {isInternalTeam && selectedVendor.teamResponsible && (
                  <div className="flex items-start gap-2.5 text-xs text-[#8A4D43] bg-[#F7EDEB]/70 p-3.5 rounded-2xl border border-[#ECD9D5] leading-relaxed">
                    <UserCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#C48B81]" />
                    <div>
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-[#8A4D43] block mb-0.5">
                        Responsable del equipo · Nota interna
                      </span>
                      <span className="text-[#4E3841] font-normal">{selectedVendor.teamResponsible}</span>
                    </div>
                  </div>
                )}

                {/* Notes / Package details */}
                {selectedVendor.notes && (
                  <div className="text-xs text-[#5A524C] bg-[#FAF7F6]/60 p-3.5 rounded-2xl border border-[#ECE2E4] font-light leading-relaxed">
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-[#8C767E] block mb-1">
                      Detalles y Notas
                    </span>
                    {selectedVendor.notes}
                  </div>
                )}

                {/* Per-Vendor Payment History */}
                <div className="space-y-3 pt-2 border-t border-[#FAF8F5]">
                  <div className="flex items-center justify-between">
                    <h4 className="font-editorial text-lg text-[#4E3841]">Pagos registrados</h4>
                    <button
                      type="button"
                      onClick={() => setShowAddPaymentForm(!showAddPaymentForm)}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#8F606A] hover:bg-[#7B505A] text-white text-xs font-medium transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Registrar Pago</span>
                    </button>
                  </div>

                  {showAddPaymentForm && (
                    <form onSubmit={handleRecordPayment} className="bg-[#FAF7F6] p-4 rounded-2xl border border-[#ECE2E4] space-y-3">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="text-[10px] text-[#8C767E] block mb-1">Monto (MXN) *</label>
                          <input
                            type="number"
                            required
                            autoFocus
                            placeholder="10000"
                            value={paymentDraft.amount}
                            onChange={e => setPaymentDraft({ ...paymentDraft, amount: e.target.value })}
                            className="w-full px-3 py-2 rounded-xl bg-white border border-[#ECE2E4] text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-[#8C767E] block mb-1">Fecha</label>
                          <input
                            type="date"
                            value={paymentDraft.date}
                            onChange={e => setPaymentDraft({ ...paymentDraft, date: e.target.value })}
                            className="w-full px-3 py-2 rounded-xl bg-white border border-[#ECE2E4] text-xs"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          placeholder="Concepto (ej. Anticipo 2)"
                          value={paymentDraft.concept}
                          onChange={e => setPaymentDraft({ ...paymentDraft, concept: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl bg-white border border-[#ECE2E4] text-xs"
                        />
                        <select
                          value={paymentDraft.method}
                          onChange={e => setPaymentDraft({ ...paymentDraft, method: e.target.value as any })}
                          className="w-full px-3 py-2 rounded-xl bg-white border border-[#ECE2E4] text-xs"
                        >
                          <option value="Transferencia">Transferencia</option>
                          <option value="Tarjeta">Tarjeta</option>
                          <option value="Efectivo">Efectivo</option>
                          <option value="Otro">Otro</option>
                        </select>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowAddPaymentForm(false)}
                          className="px-3 py-1.5 text-xs text-[#8C767E] cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-1.5 rounded-full bg-[#8F606A] text-white text-xs font-medium cursor-pointer"
                        >
                          Guardar Pago
                        </button>
                      </div>
                    </form>
                  )}

                  {(() => {
                    const vendorPayments =
                      selectedVendor.payments && selectedVendor.payments.length > 0
                        ? selectedVendor.payments
                        : selectedVendor.paidAmount > 0
                        ? [{ id: `legacy_${selectedVendor.id}`, date: '', amount: selectedVendor.paidAmount, concept: 'Anticipo inicial', method: 'Transferencia' as const }]
                        : [];

                    if (vendorPayments.length === 0) {
                      return (
                        <p className="text-xs text-[#8C767E] text-center py-4 font-light bg-[#FAF7F6]/60 rounded-xl">
                          Sin pagos registrados todavía para este proveedor.
                        </p>
                      );
                    }

                    return (
                      <div className="divide-y divide-[#FAF8F5]">
                        {vendorPayments.map(p => (
                          <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                            <div>
                              <p className="text-xs font-medium text-[#4E3841]">{p.concept}</p>
                              <p className="text-[11px] text-[#8C767E] font-light">
                                {p.date ? formatShortDate(p.date) : 'Sin fecha'} · {p.method}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-editorial text-sm text-[#455C44]">+{formatMXN(p.amount)}</span>
                              {!p.id.startsWith('legacy_') && (
                                <button
                                  type="button"
                                  onClick={() => handleDeletePayment(selectedVendor.id, p.id)}
                                  className="p-1 text-[#8C767E]/40 hover:text-rose-600 cursor-pointer"
                                  title="Eliminar pago"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </>
            )}
          </div>
        )}
      </Modal>

      {/* Modal: Nueva Cotización */}
      <Modal
        isOpen={showQuoteModal}
        onClose={() => setShowQuoteModal(false)}
        title="Agregar Cotización"
      >
        <form onSubmit={handleSaveQuote} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-[#8C767E] block mb-1">Categoría</label>
              <select
                value={quoteForm.category}
                onChange={e => setQuoteForm({ ...quoteForm, category: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs"
              >
                {vendorCategories.map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] text-[#8C767E] block mb-1">Precio (MXN)</label>
              <input
                type="number"
                required
                placeholder="45000"
                value={quoteForm.price}
                onChange={e => setQuoteForm({ ...quoteForm, price: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs"
              />
            </div>
          </div>
          <input
            type="text"
            required
            placeholder="Nombre del proveedor *"
            value={quoteForm.vendorName}
            onChange={e => setQuoteForm({ ...quoteForm, vendorName: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-sm"
          />
          <textarea
            rows={2}
            placeholder="¿Qué incluye el paquete?"
            value={quoteForm.includes}
            onChange={e => setQuoteForm({ ...quoteForm, includes: e.target.value })}
            className="w-full px-3.5 py-2 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs"
          />
          <input
            type="text"
            placeholder="✓ Lo que me encantó (Pros)"
            value={quoteForm.pros}
            onChange={e => setQuoteForm({ ...quoteForm, pros: e.target.value })}
            className="w-full px-3.5 py-2 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs"
          />
          <input
            type="text"
            placeholder="· A considerar (Contras)"
            value={quoteForm.cons}
            onChange={e => setQuoteForm({ ...quoteForm, cons: e.target.value })}
            className="w-full px-3.5 py-2 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs"
          />
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setShowQuoteModal(false)} className="px-4 py-2 text-xs text-[#8C767E] cursor-pointer">
              Cancelar
            </button>
            <button type="submit" className="px-5 py-2 rounded-full bg-[#8F606A] text-white text-xs font-medium cursor-pointer">
              Guardar
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Nuevo Proveedor */}
      <Modal
        isOpen={showVendorModal}
        onClose={() => setShowVendorModal(false)}
        title="Nuevo Proveedor"
      >
        <form onSubmit={handleSaveVendor} className="space-y-3">
          <input
            type="text"
            required
            placeholder="Nombre del proveedor *"
            value={vendorForm.name}
            onChange={e => setVendorForm({ ...vendorForm, name: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-sm"
          />
          <input
            type="text"
            placeholder="Nombre de contacto (ej. Ana Sofía — opcional)"
            value={vendorForm.contactName}
            onChange={e => setVendorForm({ ...vendorForm, contactName: e.target.value })}
            className="w-full px-3.5 py-2 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={vendorForm.category}
              onChange={e => setVendorForm({ ...vendorForm, category: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs"
            >
              {vendorCategories.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input
              type="tel"
              placeholder="WhatsApp (+52...)"
              value={vendorForm.phone}
              onChange={e => setVendorForm({ ...vendorForm, phone: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              required
              placeholder="Costo total (MXN)"
              value={vendorForm.totalCost}
              onChange={e => setVendorForm({ ...vendorForm, totalCost: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs"
            />
            <input
              type="number"
              placeholder="Anticipo pagado"
              value={vendorForm.paidAmount}
              onChange={e => setVendorForm({ ...vendorForm, paidAmount: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs"
            />
          </div>
          <div>
            <label className="text-[11px] text-[#8C767E] block mb-1">Próxima fecha límite de pago</label>
            <input
              type="date"
              value={vendorForm.nextDueDate}
              onChange={e => setVendorForm({ ...vendorForm, nextDueDate: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs"
            />
          </div>
          <div>
            <label className="text-[11px] text-[#8C767E] block mb-1.5">¿Dónde participa?</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {VENDOR_LOCATIONS.map(loc => {
                const checked = vendorForm.locations.includes(loc);
                return (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => {
                      const next = checked
                        ? vendorForm.locations.filter(x => x !== loc)
                        : [...vendorForm.locations, loc];
                      setVendorForm({ ...vendorForm, locations: next.length > 0 ? next : [loc] });
                    }}
                    className={`px-2.5 py-2 rounded-xl text-[11px] font-medium border transition cursor-pointer flex items-center justify-center gap-1 ${
                      checked
                        ? 'bg-[#8F606A] text-white border-[#8F606A]'
                        : 'bg-[#FAF7F6] text-[#5A524C] border-[#ECE2E4] hover:border-[#C48B81]'
                    }`}
                  >
                    <span>{loc.charAt(0) + loc.slice(1).toLowerCase()}</span>
                    {checked && <Check className="w-3 h-3 text-[#C48B81]" />}
                  </button>
                );
              })}
            </div>
          </div>
          {isInternalTeam && (
            <div>
              <label className="text-[11px] text-[#8C767E] flex items-center gap-1.5 mb-1">
                <span>Responsable del equipo (quién habla con el proveedor)</span>
                <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-[#F7EDEB] text-[#8A4D43]">Nota interna</span>
              </label>
              <input
                type="text"
                placeholder="Ej. Scarlette — confirmar horarios de montaje"
                value={vendorForm.teamResponsible}
                onChange={e => setVendorForm({ ...vendorForm, teamResponsible: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs"
              />
            </div>
          )}
          <textarea
            rows={2}
            placeholder="Notas o qué incluye el contrato (opcional)"
            value={vendorForm.notes}
            onChange={e => setVendorForm({ ...vendorForm, notes: e.target.value })}
            className="w-full px-3.5 py-2 rounded-xl bg-[#FAF7F6] border border-[#ECE2E4] text-xs"
          />
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setShowVendorModal(false)} className="px-4 py-2 text-xs text-[#8C767E] cursor-pointer">
              Cancelar
            </button>
            <button type="submit" className="px-5 py-2 rounded-full bg-[#8F606A] text-white text-xs font-medium cursor-pointer">
              Guardar Proveedor
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
