import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Vendor, Payment } from '../types';
import {
  CreditCard, Plus, DollarSign, CheckCircle2, Clock, Phone,
  Building2, Calendar, FileText, Trash2, Edit3, MessageSquare, AlertCircle, AlertTriangle, Sparkles, UserCheck
} from 'lucide-react';

export const ProveedoresPagosModule: React.FC = () => {
  const { currentWedding, token, user } = useAuth();
  const isNovios = user?.role === 'NOVIOS';
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [financialSummary, setFinancialSummary] = useState({
    costo_real: 0,
    monto_pagado: 0,
    restante: 0
  });
  const [catalogTypes, setCatalogTypes] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [locationFilter, setLocationFilter] = useState<'TODAS' | 'CIVIL' | 'RECEPCIÓN' | 'GENERAL'>('TODAS');

  // Vendor Modal (Add & Edit)
  const [showVendorModal, setShowVendorModal] = useState(false);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [vendorForm, setVendorForm] = useState({
    name: '',
    phone: '+52 ',
    type: 'Fotografía',
    locations: ['RECEPCIÓN'],
    costo_real: '' as any,
    payment_due_date: '',
    contact_person: '',
    team_responsible: '',
    notes: ''
  });
  const [vendorError, setVendorError] = useState('');

  // New Payment Modal
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    vendor_id: '',
    concept: '',
    amount: '',
    payment_date: new Date().toISOString().split('T')[0],
    payment_method: 'Transferencia SPEI',
    notes: ''
  });
  const [paymentError, setPaymentError] = useState('');

  const fetchVendorsData = async () => {
    if (!currentWedding || !token) return;
    try {
      const res = await fetch(`/api/weddings/${currentWedding.id}/vendors`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setVendors(data.vendors || []);
        setPayments(data.payments || []);
        setFinancialSummary(data.financialSummary || { costo_real: 0, monto_pagado: 0, restante: 0 });
      }
    } catch (err) {
      console.error('Error fetching vendors:', err);
    } finally {
      setLoading(false);
    }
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
        setCatalogTypes(sortedTypes);
      }
    } catch {}
  };

  useEffect(() => {
    fetchVendorsData();
    fetchCatalogs();
  }, [currentWedding, token]);

  const handleOpenAddVendor = () => {
    setEditingVendor(null);
    setVendorForm({
      name: '',
      phone: '+52 ',
      type: catalogTypes[0] || 'Fotografía',
      locations: ['RECEPCIÓN'],
      costo_real: '' as any,
      payment_due_date: '',
      contact_person: '',
      team_responsible: '',
      notes: ''
    });
    setVendorError('');
    setShowVendorModal(true);
  };

  const handleOpenEditVendor = (v: Vendor) => {
    setEditingVendor(v);
    setVendorForm({
      name: v.name || '',
      phone: v.phone || '+52 ',
      type: v.type || 'Otro',
      locations: Array.isArray(v.locations) && v.locations.length > 0 ? v.locations : ['RECEPCIÓN'],
      costo_real: v.costo_real && v.costo_real > 0 ? String(v.costo_real) as any : '',
      payment_due_date: v.payment_due_date || '',
      contact_person: v.contact_person || '',
      team_responsible: v.team_responsible || '',
      notes: v.notes || ''
    });
    setVendorError('');
    setShowVendorModal(true);
  };

  const handleOpenAddPayment = () => {
    setPaymentForm({
      vendor_id: '',
      concept: '',
      amount: '',
      payment_date: new Date().toISOString().split('T')[0],
      payment_method: 'Transferencia SPEI',
      notes: ''
    });
    setPaymentError('');
    setShowPaymentModal(true);
  };

  // Helper for Payment Due Date status & alerts
  const getPaymentDueStatus = (dueDate?: string | null, saldo?: number) => {
    if (!saldo || saldo <= 0) {
      return {
        status: 'LIQUIDADO',
        label: 'Liquidado ✓',
        badgeClass: 'bg-[#E5EDE6] text-[#384C3A] border-[#D5E2D7]'
      };
    }
    if (!dueDate) {
      return {
        status: 'SIN_FECHA',
        label: 'Sin fecha límite',
        badgeClass: 'text-[#8E807A] bg-[#F9F6F2] border-[#ECE2E4]'
      };
    }
    try {
      const [y, m, d] = dueDate.split('-').map(Number);
      const due = new Date(y, m - 1, d);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      due.setHours(0, 0, 0, 0);
      const diffDays = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

      if (diffDays < 0) {
        return {
          status: 'VENCIDO',
          label: `⚠️ Vencido hace ${Math.abs(diffDays)} ${Math.abs(diffDays) === 1 ? 'día' : 'días'}`,
          badgeClass: 'bg-[#F7EDEB] text-[#A86B60] border-[#ECD9D5] font-semibold',
          isAlert: true
        };
      }
      if (diffDays === 0) {
        return {
          status: 'HOY',
          label: '⚠️ ¡Vence hoy!',
          badgeClass: 'bg-[#F7EDEB] text-[#A86B60] border-[#ECD9D5] font-semibold',
          isAlert: true
        };
      }
      if (diffDays <= 7) {
        return {
          status: 'PROXIMO',
          label: `⏳ Vence en ${diffDays} ${diffDays === 1 ? 'día' : 'días'}`,
          badgeClass: 'bg-[#F5EFEB] text-[#8C767E] border-[#ECE2E4] font-semibold',
          isAlert: true
        };
      }
      return {
        status: 'EN_TIEMPO',
        label: dueDate,
        badgeClass: 'bg-[#EFE8DE] text-[#4A3F3C] border-[#ECE2E4]'
      };
    } catch {
      return {
        status: 'ERROR',
        label: dueDate,
        badgeClass: 'bg-stone-100 text-stone-600 border-stone-200'
      };
    }
  };

  // Toggle multi-select locations
  const handleToggleLocation = (loc: string) => {
    const cur = vendorForm.locations;
    if (cur.includes(loc)) {
      setVendorForm({ ...vendorForm, locations: cur.filter(l => l !== loc) });
    } else {
      setVendorForm({ ...vendorForm, locations: [...cur, loc] });
    }
  };

  const handleSaveVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    setVendorError('');
    if (!vendorForm.name || !vendorForm.phone) {
      setVendorError('El nombre y teléfono de contacto son obligatorios.');
      return;
    }

    try {
      const url = editingVendor
        ? `/api/weddings/${currentWedding!.id}/vendors/${editingVendor.id}`
        : `/api/weddings/${currentWedding!.id}/vendors`;
      const method = editingVendor ? 'PUT' : 'POST';

      const payload = {
        ...vendorForm,
        costo_real: parseFloat(String(vendorForm.costo_real)) || 0
      };

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setShowVendorModal(false);
      setEditingVendor(null);
      setVendorForm({
        name: '',
        phone: '+52 ',
        type: 'Fotografía',
        locations: ['RECEPCIÓN'],
        costo_real: '' as any,
        contact_person: '',
        team_responsible: '',
        notes: '',
        payment_due_date: ''
      });
      await fetchVendorsData();
    } catch (err: any) {
      setVendorError(err.message);
    }
  };

  const handleDeleteVendor = async (vendorId: string) => {
    if (!confirm('¿Deseas eliminar este proveedor de la boda?')) return;
    try {
      const res = await fetch(`/api/weddings/${currentWedding!.id}/vendors/${vendorId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) fetchVendorsData();
    } catch {}
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaymentError('');
    if (!paymentForm.concept || !paymentForm.amount || !paymentForm.payment_date) {
      setPaymentError('Concepto, monto y fecha son obligatorios.');
      return;
    }

    try {
      const res = await fetch(`/api/weddings/${currentWedding!.id}/payments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          ...paymentForm,
          amount: parseFloat(paymentForm.amount) || 0,
          vendor_id: paymentForm.vendor_id || null
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setShowPaymentModal(false);
      setPaymentForm({
        vendor_id: '',
        concept: '',
        amount: '',
        payment_date: new Date().toISOString().split('T')[0],
        payment_method: 'Transferencia SPEI',
        notes: ''
      });
      await fetchVendorsData();
    } catch (err: any) {
      setPaymentError(err.message);
    }
  };

  const handleDeletePayment = async (paymentId: string) => {
    if (!confirm('¿Deseas cancelar y eliminar este registro de pago?')) return;
    try {
      const res = await fetch(`/api/weddings/${currentWedding!.id}/payments/${paymentId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) fetchVendorsData();
    } catch {}
  };

  const filteredVendors = vendors.filter(v => {
    if (locationFilter === 'TODAS') return true;
    if (locationFilter === 'CIVIL') {
      return v.locations?.some(l => l.toUpperCase().includes('CIVIL'));
    }
    if (locationFilter === 'RECEPCIÓN') {
      return v.locations?.some(l => l.toUpperCase().includes('RECEPCI') || l.toUpperCase().includes('BODA'));
    }
    if (locationFilter === 'GENERAL') {
      return !v.locations?.length || v.locations?.some(l => l.toUpperCase().includes('GENERAL'));
    }
    return true;
  });

  return (
    <div className="space-y-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] uppercase tracking-[0.2em] font-semibold text-[#8A7E72]">
            Equipo Creativo & Finanzas
          </span>
          <h2 className="font-novios text-3xl sm:text-4xl text-[#4E3841] mt-1 tracking-tight">
            Proveedores & Presupuesto
          </h2>
          <p className="text-xs sm:text-sm text-[#8A7E72] mt-1.5 leading-relaxed font-light">
            Curaduría de profesionales, calendario de pagos y control de inversión de tu gran día.
          </p>
        </div>

        <div className="flex items-center space-x-2.5">
          <button
            onClick={handleOpenAddPayment}
            className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-white hover:bg-[#FAF7F6] text-[#4E3841] text-xs font-medium rounded-full border border-[#ECE2E4] transition shadow-2xs cursor-pointer"
          >
            <DollarSign className="w-3.5 h-3.5 text-[#6E8C70]" />
            <span>Registrar Pago</span>
          </button>
          <button
            onClick={handleOpenAddVendor}
            className="inline-flex items-center space-x-1.5 px-4 py-2 bg-[#8F606A] hover:bg-[#7B505A] text-white text-xs font-medium rounded-full shadow-2xs transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nuevo Proveedor</span>
          </button>
        </div>
      </div>

      {/* Financial Summary: 3 tarjetas de métricas editoriales */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        {/* Card 01: Inversión Total */}
        <div className="bg-[#FAF7F6] rounded-2xl p-6 border border-[#ECE2E4] shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[10px] uppercase tracking-[0.18em] font-semibold text-[#8A7E72]">
              01 / Inversión Estimada
            </span>
            <div className="w-7 h-7 rounded-full bg-white border border-[#ECE2E4] flex items-center justify-center text-[#8A7E72]">
              <DollarSign className="w-3.5 h-3.5 text-[#C48B81]" />
            </div>
          </div>
          <div className="font-novios text-3xl sm:text-4xl text-[#4E3841] tracking-tight">
            ${financialSummary.costo_real.toLocaleString()}
          </div>
          <div className="text-xs text-[#8A7E72] mt-3 font-light">
            {financialSummary.costo_real > 0 ? 'Costo total contratado' : 'Por definir con proveedores'}
          </div>
        </div>

        {/* Card 02: Total Liquidado */}
        <div className="bg-[#FAF7F6] rounded-2xl p-6 border border-[#ECE2E4] shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[10px] uppercase tracking-[0.18em] font-semibold text-[#577355]">
              02 / Total Liquidado
            </span>
            <div className="w-7 h-7 rounded-full bg-white border border-[#ECE2E4] flex items-center justify-center text-[#577355]">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#6E8C70]" />
            </div>
          </div>
          <div className="font-novios text-3xl sm:text-4xl text-[#455C44] tracking-tight">
            ${financialSummary.monto_pagado.toLocaleString()}
          </div>
          <div className="text-xs text-[#577355] mt-3 font-light">
            {financialSummary.monto_pagado > 0 ? 'Comprobado y transferido' : 'Sin anticipos registrados'}
          </div>
        </div>

        {/* Card 03: Saldo Pendiente */}
        <div className="bg-[#FAF7F6] rounded-2xl p-6 border border-[#ECE2E4] shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[10px] uppercase tracking-[0.18em] font-semibold text-[#A86B60]">
              03 / Compromisos Pendientes
            </span>
            <div className="w-7 h-7 rounded-full bg-white border border-[#ECE2E4] flex items-center justify-center text-[#A86B60]">
              <Clock className="w-3.5 h-3.5 text-[#C48B81]" />
            </div>
          </div>
          <div className="font-novios text-3xl sm:text-4xl text-[#A86B60] tracking-tight">
            ${financialSummary.restante.toLocaleString()}
          </div>
          <div className="text-xs text-[#A86B60] mt-3 font-light">
            {financialSummary.restante > 0 ? 'Saldo pendiente por liquidar' : 'Sin compromisos pendientes'}
          </div>
        </div>
      </div>

      {/* Alerta de Pagos Próximos (Vencimiento en 15-30 días o vencidos) */}
      {(() => {
        const urgentVendors = vendors.filter(v => {
          if (!v.payment_due_date || (v.saldo_restante !== undefined && v.saldo_restante <= 0)) return false;
          const status = getPaymentDueStatus(v.payment_due_date, v.saldo_restante);
          return status.isAlert;
        });

        if (urgentVendors.length === 0) return null;

        return (
          <div className="bg-[#FFF8F5] border border-[#EAD2D0] p-5 rounded-2xl shadow-xs flex items-start gap-3.5">
            <AlertTriangle className="w-5 h-5 text-[#C48B81] shrink-0 mt-0.5" />
            <div className="flex-1">
              <h4 className="text-sm font-bold text-[#70443D]">
                Alerta de Pagos Próximos y Liquidaciones ({urgentVendors.length})
              </h4>
              <p className="text-xs text-[#A86B60] mt-0.5">
                Los siguientes proveedores tienen saldo pendiente con fecha límite próxima (próximos 15-30 días) o vencida:
              </p>
              <div className="flex flex-wrap gap-2.5 mt-3">
                {urgentVendors.map(v => {
                  const status = getPaymentDueStatus(v.payment_due_date, v.saldo_restante);
                  return (
                    <div
                      key={v.id}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white border border-[#EAD2D0] shadow-2xs"
                    >
                      <span className="font-bold text-[#4E3841]">{v.name}:</span>
                      <span className="text-[#A86B60]">${(v.saldo_restante || 0).toLocaleString()}</span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full ${status.badgeClass}`}>
                        {status.label}
                      </span>
                      <button
                        onClick={() => {
                          setPaymentForm({
                            vendor_id: v.id,
                            concept: `Liquidación saldo ${v.name}`,
                            amount: v.saldo_restante && v.saldo_restante > 0 ? String(v.saldo_restante) : '',
                            payment_date: new Date().toISOString().split('T')[0],
                            payment_method: 'Transferencia SPEI',
                            notes: ''
                          });
                          setPaymentError('');
                          setShowPaymentModal(true);
                        }}
                        className="text-xs text-[#C48B81] hover:underline font-bold ml-1 cursor-pointer"
                      >
                        Pagar →
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Vendors List Section */}
      <div className="bg-[#FFFFFF] rounded-2xl p-6 border border-[#ECE2E4] shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[10px] uppercase tracking-[0.18em] font-semibold text-[#8A7E72]">Directorio de Artistas & Aliados</span>
            <h3 className="font-novios text-2xl text-[#4E3841] mt-0.5">Lista de Proveedores</h3>
          </div>

          {/* Filtro de Ubicación */}
          <div className="flex items-center space-x-1.5 overflow-x-auto pb-1">
            <button
              onClick={() => setLocationFilter('TODAS')}
              className={`px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                locationFilter === 'TODAS'
                  ? 'bg-[#8F606A] text-white shadow-2xs'
                  : 'bg-[#FAF7F6] text-[#8A7E72] hover:bg-[#F2E8EA] hover:text-[#4E3841] border border-[#ECE2E4]'
              }`}
            >
              Todas ({vendors.length})
            </button>
            <button
              onClick={() => setLocationFilter('CIVIL')}
              className={`px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                locationFilter === 'CIVIL'
                  ? 'bg-[#8F606A] text-white shadow-2xs'
                  : 'bg-[#FAF7F6] text-[#8A7E72] hover:bg-[#F2E8EA] hover:text-[#4E3841] border border-[#ECE2E4]'
              }`}
            >
              Civil ({vendors.filter(v => v.locations?.some(l => l.toUpperCase().includes('CIVIL'))).length})
            </button>
            <button
              onClick={() => setLocationFilter('RECEPCIÓN')}
              className={`px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                locationFilter === 'RECEPCIÓN'
                  ? 'bg-[#8F606A] text-white shadow-2xs'
                  : 'bg-[#FAF7F6] text-[#8A7E72] hover:bg-[#F2E8EA] hover:text-[#4E3841] border border-[#ECE2E4]'
              }`}
            >
              Recepción ({vendors.filter(v => v.locations?.some(l => l.toUpperCase().includes('RECEPCI') || l.toUpperCase().includes('BODA'))).length})
            </button>
            <button
              onClick={() => setLocationFilter('GENERAL')}
              className={`px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                locationFilter === 'GENERAL'
                  ? 'bg-[#8F606A] text-white shadow-2xs'
                  : 'bg-[#FAF7F6] text-[#8A7E72] hover:bg-[#F2E8EA] hover:text-[#4E3841] border border-[#ECE2E4]'
              }`}
            >
              General ({vendors.filter(v => !v.locations?.length || v.locations?.some(l => l.toUpperCase().includes('GENERAL'))).length})
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-[#8A7E72] text-xs font-light">
            Cargando proveedores...
          </div>
        ) : vendors.length === 0 ? (
          /* Empty State estilo Concierge de Lujo */
          <div className="py-12 sm:py-16 px-4 text-center flex flex-col items-center justify-center bg-[#FAF7F6] rounded-xl border border-[#ECE2E4]/80 my-2">
            <div className="w-14 h-14 rounded-full bg-white border border-[#ECE2E4] shadow-2xs flex items-center justify-center mb-4 text-[#C48B81]">
              <Sparkles className="w-6 h-6" />
            </div>
            <h4 className="font-novios text-2xl text-[#4E3841] font-normal">
              Tu equipo de ensueño comienza aquí
            </h4>
            <p className="text-xs sm:text-sm text-[#8A7E72] max-w-md mt-2 font-light leading-relaxed">
              Reúne a los fotógrafos, diseñadores florales, banquete y música que darán vida a tu boda.
            </p>
            <button
              onClick={handleOpenAddVendor}
              className="mt-6 inline-flex items-center space-x-2 px-5 py-2.5 bg-[#8F606A] hover:bg-[#7B505A] text-white text-xs font-medium rounded-full shadow-2xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Agregar Primer Proveedor</span>
            </button>

            {/* Sugerencias de Inicio Rápido */}
            <div className="mt-8 pt-6 border-t border-[#ECE2E4]/60 w-full max-w-lg">
              <span className="text-[10px] uppercase tracking-[0.16em] font-medium text-[#8A7E72] block mb-3">
                Sugerencias de inicio rápido
              </span>
              <div className="flex flex-wrap justify-center gap-2">
                {[
                  { label: '+ Fotografía', type: 'Fotografía' },
                  { label: '+ Flores & Decoración', type: 'Flores' },
                  { label: '+ Banquete & Barra', type: 'Banquete' },
                  { label: '+ Música & DJ', type: 'Música' },
                  { label: '+ Maquillaje & Peinado', type: 'Maquillaje' },
                ].map(chip => (
                  <button
                    key={chip.type}
                    onClick={() => {
                      setEditingVendor(null);
                      setVendorForm({
                        name: '',
                        phone: '+52 ',
                        type: chip.type,
                        locations: ['RECEPCIÓN'],
                        costo_real: '' as any,
                        payment_due_date: '',
                        contact_person: '',
                        team_responsible: '',
                        notes: ''
                      });
                      setVendorError('');
                      setShowVendorModal(true);
                    }}
                    className="px-3.5 py-1.5 rounded-full text-xs bg-white hover:bg-[#F4EFEA] text-[#5A524C] border border-[#ECE2E4] transition shadow-2xs cursor-pointer font-light"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : filteredVendors.length === 0 ? (
          <div className="py-12 text-center text-[#8A7E72] text-xs font-light">
            No hay proveedores en la categoría seleccionada ({locationFilter}).
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FAF7F6] border-b border-[#ECE2E4] text-[11px] font-semibold uppercase tracking-wider text-[#8A7E72]">
                  <th className="py-2.5 px-3 whitespace-nowrap">PROVEEDOR</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">CATEGORÍA</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">TELÉFONO</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">ETAPAS</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap">FECHA LÍMITE</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">COSTO</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">PAGADO</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">RESTANTE</th>
                  <th className="py-2.5 px-2 text-center whitespace-nowrap"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FAF8F5] text-xs">
                {filteredVendors.map(v => {
                  const dueStatus = getPaymentDueStatus(v.payment_due_date, v.saldo_restante);
                  return (
                    <tr key={v.id} className="hover:bg-[#FCFAF7] transition group">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div
                          onClick={() => handleOpenEditVendor(v)}
                          className="cursor-pointer font-bold text-[#4E3841] hover:text-[#C48B81] inline-flex items-center space-x-1 whitespace-nowrap transition"
                          title="Clic para editar información"
                        >
                          <span className="underline decoration-[#EFE8E1] decoration-1 underline-offset-4">{v.name}</span>
                          <Edit3 className="w-3.5 h-3.5 text-[#8A7E72] group-hover:text-[#C48B81] transition shrink-0" />
                        </div>
                        {v.contact_person && (
                          <div className="text-[11px] text-[#8A7E72] whitespace-nowrap mt-0.5">Contacto: {v.contact_person}</div>
                        )}
                        {!isNovios && v.team_responsible && (
                          <div
                            className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-[#F7EDEB] text-[#8A4D43] border border-[#ECD9D5] text-[10px] font-medium max-w-[260px]"
                            title={`Nota interna · Responsable del equipo: ${v.team_responsible}`}
                          >
                            <UserCheck className="w-3 h-3 shrink-0" />
                            <span className="truncate">{v.team_responsible}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center bg-[#FAF7F6] text-[#5A524C] px-2 py-0.5 rounded-md text-[11px] font-medium border border-[#ECE2E4] whitespace-nowrap shrink-0">
                          {v.type}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-[#5A524C] whitespace-nowrap">
                        <a
                          href={`https://wa.me/${v.phone.replace(/[^0-9]/g, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center space-x-1.5 text-[#5A524C] hover:text-[#C48B81] whitespace-nowrap shrink-0"
                          title="Contactar vía WhatsApp"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-[#2B5235] shrink-0" />
                          <span className="whitespace-nowrap">{v.phone}</span>
                        </a>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                          {v.locations.map(loc => (
                            <span
                              key={loc}
                              className={`inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wider whitespace-nowrap shrink-0 ${
                                loc === 'CIVIL'
                                  ? 'bg-[#F7EDEB] text-[#C48B81] border border-[#ECD9D5]'
                                  : loc === 'IGLESIA'
                                  ? 'bg-[#FAF3E8] text-[#7C5824] border border-[#E8D7B8]'
                                  : 'bg-[#FAF7F6] text-[#5A524C] border border-[#ECE2E4]'
                              }`}
                            >
                              {loc}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        {v.payment_due_date ? (
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap shrink-0 ${dueStatus.badgeClass}`}>
                            {dueStatus.label}
                          </span>
                        ) : (
                          <span className="text-xs text-[#8A7E72] italic">Sin definir</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-[#4E3841] whitespace-nowrap">
                        ${v.costo_real.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-[#2B5235] whitespace-nowrap">
                        ${(v.total_pagado || 0).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-[#A86B60] whitespace-nowrap">
                        ${(v.saldo_restante || 0).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-2 text-center whitespace-nowrap">
                        <button
                          onClick={() => handleDeleteVendor(v.id)}
                          className="text-[#8A7E72] hover:text-rose-700 p-1 rounded-lg hover:bg-rose-50 transition cursor-pointer"
                          title="Eliminar proveedor"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Payments Ledger Section */}
      <div className="bg-white rounded-2xl p-6 border border-[#ECE2E4] shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase tracking-[0.18em] font-semibold text-[#8A7E72]">Cronograma de Liquidación</span>
            <h3 className="font-novios text-2xl text-[#4E3841] mt-0.5">Historial de Liquidaciones & Anticipos</h3>
          </div>
          <span className="text-xs text-[#8A7E72] font-light">
            {payments.length === 0 ? 'Sin registros' : `${payments.length} ${payments.length === 1 ? 'pago registrado' : 'pagos registrados'}`}
          </span>
        </div>

        {payments.length === 0 ? (
          <div className="py-10 px-4 text-center flex flex-col items-center justify-center bg-[#FAF7F6] rounded-xl border border-[#ECE2E4]/80 my-2">
            <div className="w-10 h-10 rounded-full bg-white border border-[#ECE2E4] flex items-center justify-center mb-3 text-[#6E8C70]">
              <DollarSign className="w-5 h-5" />
            </div>
            <h4 className="font-novios text-lg text-[#4E3841] font-normal">
              Bitácora contable automática
            </h4>
            <p className="text-xs text-[#8A7E72] max-w-md mt-1.5 font-light leading-relaxed">
              Al registrar anticipos o liquidaciones de tus proveedores, aquí se generará tu bitácora de saldos y comprobantes de forma ordenada.
            </p>
            <button
              onClick={handleOpenAddPayment}
              className="mt-4 inline-flex items-center space-x-1.5 px-4 py-2 bg-white hover:bg-[#F4EFEA] text-[#4E3841] text-xs font-medium rounded-full border border-[#ECE2E4] transition shadow-2xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#6E8C70]" />
              <span>Registrar Primer Pago</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FAF7F6] border-b border-[#ECE2E4] text-[11px] font-semibold uppercase tracking-wider text-[#8A7E72]">
                  <th className="py-3 px-4 whitespace-nowrap">FECHA</th>
                  <th className="py-3 px-4 whitespace-nowrap">CONCEPTO</th>
                  <th className="py-3 px-4 whitespace-nowrap">PROVEEDOR ASOCIADO</th>
                  <th className="py-3 px-4 whitespace-nowrap">MÉTODO DE PAGO</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">MONTO</th>
                  <th className="py-3 px-4 whitespace-nowrap">NOTAS</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">ACCIONES</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FAF8F5] text-sm">
                {payments.map(p => (
                  <tr key={p.id} className="hover:bg-[#FCFAF7] transition">
                    <td className="py-3 px-4 font-medium text-[#4E3841] whitespace-nowrap">{p.payment_date}</td>
                    <td className="py-3 px-4 font-semibold text-[#4E3841] whitespace-nowrap">{p.concept}</td>
                    <td className="py-3 px-4 text-[#5A524C] whitespace-nowrap">{p.vendor_name || 'General / Boda'}</td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="inline-block bg-[#FAF7F6] text-[#5A524C] px-2.5 py-0.5 rounded-md text-xs border border-[#ECE2E4] whitespace-nowrap">
                        {p.payment_method}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-[#2B5235] whitespace-nowrap">
                      +${p.amount.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-[#8A7E72] max-w-xs truncate whitespace-nowrap">{p.notes || '—'}</td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <button
                        onClick={() => handleDeletePayment(p.id)}
                        className="text-[#8A7E72] hover:text-rose-700 p-1.5 rounded-lg hover:bg-rose-50 transition cursor-pointer"
                        title="Eliminar pago"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Registrar o Editar Proveedor */}
      {showVendorModal && (
        <div className="fixed inset-0 bg-[#8F606A]/40 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#ECE2E4] max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#FAF8F5]">
              <h3 className="font-serif text-2xl font-bold text-[#4E3841]">
                {editingVendor ? 'Editar Proveedor' : 'Registrar Proveedor'}
              </h3>
              <button onClick={() => setShowVendorModal(false)} className="text-[#8A7E72] hover:text-[#4E3841] p-1 rounded-lg">✕</button>
            </div>

            {vendorError && (
              <div className="mt-3 p-3 rounded-xl bg-rose-50 text-rose-800 text-sm border border-rose-200 flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{vendorError}</span>
              </div>
            )}

            <form onSubmit={handleSaveVendor} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#4E3841] uppercase tracking-wider mb-1">Nombre del Proveedor *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Magnolia Floral Studio"
                  value={vendorForm.name}
                  onChange={e => setVendorForm({ ...vendorForm, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-[#ECE2E4] rounded-xl text-sm text-[#4E3841] focus:outline-none focus:ring-2 focus:ring-[#C48B81]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#4E3841] uppercase tracking-wider mb-1">Teléfono de Contacto (con lada) *</label>
                <input
                  type="text"
                  required
                  placeholder="+52 55 1234 5678"
                  value={vendorForm.phone}
                  onChange={e => setVendorForm({ ...vendorForm, phone: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-[#ECE2E4] rounded-xl text-sm font-mono text-[#4E3841] focus:outline-none focus:ring-2 focus:ring-[#C48B81]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#4E3841] uppercase tracking-wider mb-1">Tipo de Servicio</label>
                  <select
                    value={vendorForm.type}
                    onChange={e => setVendorForm({ ...vendorForm, type: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-[#ECE2E4] rounded-xl text-sm bg-white text-[#4E3841] focus:outline-none focus:ring-2 focus:ring-[#C48B81]"
                  >
                    {catalogTypes.map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#4E3841] uppercase tracking-wider mb-1">Costo ($)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0.00"
                    value={vendorForm.costo_real === 0 || vendorForm.costo_real === '0' ? '' : vendorForm.costo_real}
                    onFocus={e => e.target.select()}
                    onChange={e => {
                      const val = e.target.value.replace(/[^0-9.]/g, '');
                      const sanitized = val.length > 1 && val.startsWith('0') && !val.startsWith('0.') ? val.replace(/^0+/, '') : val;
                      setVendorForm({ ...vendorForm, costo_real: sanitized });
                    }}
                    className="w-full px-3.5 py-2.5 border border-[#ECE2E4] rounded-xl text-sm text-[#4E3841] focus:outline-none focus:ring-2 focus:ring-[#C48B81]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#4E3841] uppercase tracking-wider mb-1">Fecha Límite de Pago / Liquidación</label>
                <input
                  type="date"
                  value={vendorForm.payment_due_date || ''}
                  onChange={e => setVendorForm({ ...vendorForm, payment_due_date: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-[#ECE2E4] rounded-xl text-sm text-[#4E3841] focus:outline-none focus:ring-2 focus:ring-[#C48B81]"
                />
                <p className="text-xs text-[#8A7E72] mt-1">
                  Se generarán alertas automáticas si faltan 15 días o menos y aún existe saldo pendiente.
                </p>
              </div>

              {/* Multi-select Location / Stage */}
              <div>
                <label className="block text-xs font-bold text-[#4E3841] uppercase tracking-wider mb-1">
                  Etapas de Participación
                </label>
                <div className="grid grid-cols-2 gap-2 mt-1.5">
                  {['IGLESIA', 'CIVIL', 'RECEPCIÓN', 'OTRO'].map(loc => {
                    const checked = vendorForm.locations.includes(loc);
                    return (
                      <button
                        type="button"
                        key={loc}
                        onClick={() => handleToggleLocation(loc)}
                        className={`py-2 px-3 rounded-xl text-xs font-semibold border flex items-center justify-between transition cursor-pointer ${
                          checked
                            ? 'bg-[#8F606A] text-white border-[#C48B81] shadow-xs'
                            : 'bg-white text-[#5A524C] border-[#ECE2E4] hover:bg-[#FAF7F6]'
                        }`}
                      >
                        <span>{loc}</span>
                        {checked && <span>✓</span>}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#4E3841] uppercase tracking-wider mb-1">Persona de Contacto</label>
                <input
                  type="text"
                  placeholder="Nombre del asesor o director"
                  value={vendorForm.contact_person}
                  onChange={e => setVendorForm({ ...vendorForm, contact_person: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-[#ECE2E4] rounded-xl text-sm text-[#4E3841] focus:outline-none focus:ring-2 focus:ring-[#C48B81]"
                />
              </div>

              {!isNovios && (
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold text-[#4E3841] uppercase tracking-wider mb-1">
                    <span>Responsable del Equipo (quién habla con este proveedor)</span>
                    <span className="text-[10px] font-medium normal-case tracking-normal px-2 py-0.5 rounded-full bg-[#F7EDEB] text-[#8A4D43]">
                      Nota interna
                    </span>
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Scarlette — confirmar horarios de montaje y accesos"
                    value={vendorForm.team_responsible}
                    onChange={e => setVendorForm({ ...vendorForm, team_responsible: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-[#ECE2E4] rounded-xl text-sm text-[#4E3841] focus:outline-none focus:ring-2 focus:ring-[#C48B81]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#4E3841] uppercase tracking-wider mb-1">Notas del Contrato / Servicios</label>
                <textarea
                  rows={2}
                  placeholder="Detalles de entregables, horarios y condiciones..."
                  value={vendorForm.notes}
                  onChange={e => setVendorForm({ ...vendorForm, notes: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-[#ECE2E4] rounded-xl text-sm text-[#4E3841] focus:outline-none focus:ring-2 focus:ring-[#C48B81]"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-4 border-t border-[#ECE2E4]">
                <button
                  type="button"
                  onClick={() => setShowVendorModal(false)}
                  className="px-4 py-2.5 text-sm font-semibold text-[#5A524C] hover:bg-[#FAF7F6] rounded-xl transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-bold uppercase tracking-wider bg-[#8F606A] text-white rounded-xl hover:bg-[#A86B60] shadow-xs transition"
                >
                  {editingVendor ? 'Actualizar Proveedor' : 'Guardar Proveedor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Registrar Pago */}
      {showPaymentModal && (
        <div className="fixed inset-0 bg-[#8F606A]/40 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#ECE2E4]">
            <div className="flex items-center justify-between pb-3 border-b border-[#FAF8F5]">
              <h3 className="font-serif text-2xl font-bold text-[#4E3841]">Registrar Pago Realizado</h3>
              <button onClick={() => setShowPaymentModal(false)} className="text-[#8A7E72] hover:text-[#4E3841] p-1 rounded-lg">✕</button>
            </div>

            {paymentError && (
              <div className="mt-3 p-3 rounded-xl bg-rose-50 text-rose-800 text-sm border border-rose-200 flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{paymentError}</span>
              </div>
            )}

            <form onSubmit={handleSavePayment} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#4E3841] uppercase tracking-wider mb-1">Proveedor Asociado (Opcional)</label>
                <select
                  value={paymentForm.vendor_id}
                  onChange={e => setPaymentForm({ ...paymentForm, vendor_id: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-[#ECE2E4] rounded-xl text-sm bg-white text-[#4E3841] focus:outline-none focus:ring-2 focus:ring-[#C48B81]"
                >
                  <option value="">Gasto general de la boda</option>
                  {vendors.map(v => (
                    <option key={v.id} value={v.id}>{v.name} (Saldo: ${v.saldo_restante})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#4E3841] uppercase tracking-wider mb-1">Concepto del Pago *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Anticipo 50% de banquete"
                  value={paymentForm.concept}
                  onChange={e => setPaymentForm({ ...paymentForm, concept: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-[#ECE2E4] rounded-xl text-sm text-[#4E3841] focus:outline-none focus:ring-2 focus:ring-[#C48B81]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#4E3841] uppercase tracking-wider mb-1">Monto Pagado ($) *</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    placeholder="0.00"
                    value={paymentForm.amount === '0' || paymentForm.amount === 0 ? '' : paymentForm.amount}
                    onFocus={e => e.target.select()}
                    onChange={e => {
                      const val = e.target.value.replace(/[^0-9.]/g, '');
                      const sanitized = val.length > 1 && val.startsWith('0') && !val.startsWith('0.') ? val.replace(/^0+/, '') : val;
                      setPaymentForm({ ...paymentForm, amount: sanitized });
                    }}
                    className="w-full px-3.5 py-2.5 border border-[#ECE2E4] rounded-xl text-sm text-[#4E3841] focus:outline-none focus:ring-2 focus:ring-[#C48B81]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#4E3841] uppercase tracking-wider mb-1">Fecha de Pago *</label>
                  <input
                    type="date"
                    required
                    value={paymentForm.payment_date}
                    onChange={e => setPaymentForm({ ...paymentForm, payment_date: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-[#ECE2E4] rounded-xl text-sm text-[#4E3841] focus:outline-none focus:ring-2 focus:ring-[#C48B81]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#4E3841] uppercase tracking-wider mb-1">Método de Pago</label>
                <select
                  value={paymentForm.payment_method}
                  onChange={e => setPaymentForm({ ...paymentForm, payment_method: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-[#ECE2E4] rounded-xl text-sm bg-white text-[#4E3841] focus:outline-none focus:ring-2 focus:ring-[#C48B81]"
                >
                  <option value="Transferencia SPEI">Transferencia SPEI</option>
                  <option value="Tarjeta de Crédito">Tarjeta de Crédito</option>
                  <option value="Efectivo">Efectivo</option>
                  <option value="Cheque">Cheque</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#4E3841] uppercase tracking-wider mb-1">Notas / Referencia de Pago</label>
                <textarea
                  rows={2}
                  placeholder="Número de folio, comprobante o condiciones del abono..."
                  value={paymentForm.notes}
                  onChange={e => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-[#ECE2E4] rounded-xl text-sm text-[#4E3841] focus:outline-none focus:ring-2 focus:ring-[#C48B81]"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-4 border-t border-[#ECE2E4]">
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  className="px-4 py-2.5 text-sm font-semibold text-[#5A524C] hover:bg-[#FAF7F6] rounded-xl transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-bold uppercase tracking-wider bg-[#8F606A] text-white rounded-xl hover:bg-[#A86B60] shadow-xs transition"
                >
                  Registrar Pago
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
