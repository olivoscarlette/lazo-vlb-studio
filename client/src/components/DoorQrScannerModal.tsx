import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  X,
  Users,
  Utensils,
  Minus,
  Plus,
  RotateCcw,
  ScanLine,
  Keyboard,
  MapPin
} from 'lucide-react';

export interface ScannedGuestResult {
  id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  phone: string;
  status: string;
  total_passes: number;
  table_id: string | null;
  table_name: string | null;
  observations: string;
  pass_token: string;
  checked_in: boolean;
  checked_in_count: number;
  checked_in_at: string | null;
  checked_in_by: string | null;
}

interface DoorQrScannerModalProps {
  weddingId: string;
  token: string;
  onClose: () => void;
  onCheckInUpdated: (guestId: string, checkedIn: boolean, count: number, checkedInAt: string | null) => void;
}

function playFeedbackTone(kind: 'ok' | 'warn' | 'err') {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    if (kind === 'ok') {
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1174, ctx.currentTime + 0.11);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
      osc.start();
      osc.stop(ctx.currentTime + 0.19);
    } else if (kind === 'warn') {
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.start();
      osc.stop(ctx.currentTime + 0.26);
    } else {
      osc.frequency.setValueAtTime(280, ctx.currentTime);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
      osc.start();
      osc.stop(ctx.currentTime + 0.29);
    }
  } catch {}
}

export const DoorQrScannerModal: React.FC<DoorQrScannerModalProps> = ({
  weddingId,
  token,
  onClose,
  onCheckInUpdated
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanningPausedRef = useRef(false);
  const lastScannedCodeRef = useRef<{ code: string; at: number } | null>(null);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [adjusting, setAdjusting] = useState(false);
  const [layoutTables, setLayoutTables] = useState<any[]>([]);
  const [layoutElements, setLayoutElements] = useState<any[]>([]);

  // Pre-load 2D floor plan tables & elements once so table location highlights instantaneously on scan
  useEffect(() => {
    if (!weddingId || !token) return;
    fetch(`/api/weddings/${weddingId}/tables`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store'
    })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (!data) return;
        setLayoutTables(Array.isArray(data.tables) ? data.tables : []);
        setLayoutElements(Array.isArray(data.elements) ? data.elements : []);
      })
      .catch(() => {});
  }, [weddingId, token]);

  const [scanResult, setScanResult] = useState<{
    kind: 'checked_in' | 'already_checked_in' | 'error';
    message?: string;
    guest?: ScannedGuestResult;
  } | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
  };

  const handleCodeDetected = async (rawCode: string) => {
    const code = rawCode.trim();
    if (!code || scanningPausedRef.current) return;

    // Deduplicate rapid consecutive reads of same QR
    const now = Date.now();
    if (
      lastScannedCodeRef.current &&
      lastScannedCodeRef.current.code === code &&
      now - lastScannedCodeRef.current.at < 2500
    ) {
      return;
    }
    lastScannedCodeRef.current = { code, at: now };
    scanningPausedRef.current = true;
    setProcessing(true);

    try {
      const res = await fetch(`/api/passes/weddings/${weddingId}/scan`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ code, autoCheckIn: true })
      });
      const data = await res.json();

      if (!res.ok) {
        playFeedbackTone('err');
        try { navigator.vibrate?.([120, 60, 120]); } catch {}
        setScanResult({
          kind: 'error',
          message: data.error || 'No se reconoció este código QR.'
        });
        return;
      }

      const guest: ScannedGuestResult = data.guest;
      if (data.action === 'already_checked_in') {
        playFeedbackTone('warn');
        try { navigator.vibrate?.([80, 50, 80]); } catch {}
        setScanResult({ kind: 'already_checked_in', guest });
      } else {
        playFeedbackTone('ok');
        try { navigator.vibrate?.(70); } catch {}
        setScanResult({ kind: 'checked_in', guest });
        onCheckInUpdated(guest.id, true, guest.checked_in_count, guest.checked_in_at);
      }
    } catch {
      playFeedbackTone('err');
      setScanResult({
        kind: 'error',
        message: 'Error de conexión al verificar el QR.'
      });
    } finally {
      setProcessing(false);
    }
  };

  useEffect(() => {
    let active = true;
    let rafId = 0;
    let lastTick = 0;

    const startCamera = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Tu navegador no permite acceso a la cámara. Usa el ingreso manual abajo.');
        setManualOpen(true);
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 }
          },
          audio: false
        });
        if (!active) {
          stream.getTracks().forEach(t => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraReady(true);
        }

        const scanLoop = (ts: number) => {
          if (!active) return;
          if (!scanningPausedRef.current && ts - lastTick >= 180) {
            lastTick = ts;
            const video = videoRef.current;
            const canvas = canvasRef.current;
            if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
              const w = Math.min(640, video.videoWidth);
              const h = Math.round((video.videoHeight / video.videoWidth) * w);
              if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
              }
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(video, 0, 0, w, h);
                const imgData = ctx.getImageData(0, 0, w, h);
                const decoded = jsQR(imgData.data, w, h, { inversionAttempts: 'dontInvert' });
                if (decoded && decoded.data) {
                  handleCodeDetected(decoded.data);
                }
              }
            }
          }
          rafId = requestAnimationFrame(scanLoop);
        };
        rafId = requestAnimationFrame(scanLoop);
      } catch (err: any) {
        if (!active) return;
        setCameraError(
          err?.name === 'NotAllowedError'
            ? 'Permiso de cámara denegado. Actívalo en los ajustes del navegador o usa el ingreso manual.'
            : 'No pudimos abrir la cámara trasera en este dispositivo. Usa el ingreso manual.'
        );
        setManualOpen(true);
      }
    };

    startCamera();

    return () => {
      active = false;
      if (rafId) cancelAnimationFrame(rafId);
      stopCamera();
    };
  }, [weddingId, token]);

  const handleResumeScan = () => {
    setScanResult(null);
    lastScannedCodeRef.current = null;
    scanningPausedRef.current = false;
  };

  const handleUpdateCount = async (nextCheckedIn: boolean, nextCount: number) => {
    const guest = scanResult?.guest;
    if (!guest || adjusting) return;
    setAdjusting(true);
    try {
      const res = await fetch(`/api/passes/weddings/${weddingId}/guests/${guest.id}/checkin`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ checked_in: nextCheckedIn, checked_in_count: nextCount })
      });
      const data = await res.json();
      if (res.ok) {
        const updatedGuest: ScannedGuestResult = {
          ...guest,
          checked_in: Boolean(data.checked_in),
          checked_in_count: Number(data.checked_in_count) || 0,
          checked_in_at: data.checked_in_at || null,
          checked_in_by: data.checked_in_by || null
        };
        setScanResult(prev => (prev ? { ...prev, guest: updatedGuest } : prev));
        onCheckInUpdated(guest.id, updatedGuest.checked_in, updatedGuest.checked_in_count, updatedGuest.checked_in_at);
      }
    } finally {
      setAdjusting(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    scanningPausedRef.current = false;
    lastScannedCodeRef.current = null;
    handleCodeDetected(manualCode.trim());
    setManualCode('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1B1716]/90 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-md bg-[#FAF8F5] rounded-[28px] border border-[#E8DED6] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-[#EFE8E1] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[#FDF6F4] border border-[#EBD6D0] flex items-center justify-center">
              <Camera className="w-4 h-4 text-[#C48B81]" />
            </div>
            <div>
              <h3 className="font-editorial text-lg text-[#2B2826] leading-tight">Escáner de Recepción</h3>
              <p className="text-[11px] text-[#7D6F6B]">Apunta al código QR del invitado</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-[#FAF8F5] hover:bg-[#EFE8E1] flex items-center justify-center text-[#6B5D59] transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Camera / Result Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {!scanResult ? (
            <>
              <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden bg-[#1D1918] border border-[#E8DED6]">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <canvas ref={canvasRef} className="hidden" />

                {/* Viewfinder overlay */}
                {cameraReady && !cameraError && (
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                    <div className="w-48 h-48 sm:w-52 sm:h-52 rounded-3xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(27,23,22,0.42)] relative">
                      <span className="absolute -top-0.5 -left-0.5 w-6 h-6 border-t-4 border-l-4 border-[#C48B81] rounded-tl-2xl" />
                      <span className="absolute -top-0.5 -right-0.5 w-6 h-6 border-t-4 border-r-4 border-[#C48B81] rounded-tr-2xl" />
                      <span className="absolute -bottom-0.5 -left-0.5 w-6 h-6 border-b-4 border-l-4 border-[#C48B81] rounded-bl-2xl" />
                      <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 border-b-4 border-r-4 border-[#C48B81] rounded-br-2xl" />
                    </div>
                  </div>
                )}

                {!cameraReady && !cameraError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-white/80 text-xs gap-2">
                    <div className="w-7 h-7 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                    <span>Abriendo cámara...</span>
                  </div>
                )}

                {processing && (
                  <div className="absolute inset-0 bg-black/55 flex flex-col items-center justify-center text-white text-xs gap-2">
                    <div className="w-7 h-7 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                    <span>Verificando pase...</span>
                  </div>
                )}
              </div>

              {cameraError && (
                <div className="rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
                  {cameraError}
                </div>
              )}

              {/* Manual code toggle */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setManualOpen(v => !v)}
                  className="text-xs text-[#7D6F6B] hover:text-[#2B2826] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Keyboard className="w-3.5 h-3.5" />
                  <span>{manualOpen ? 'Ocultar ingreso manual' : 'Ingresar enlace o código manualmente'}</span>
                </button>

                {manualOpen && (
                  <form onSubmit={handleManualSubmit} className="mt-2.5 flex gap-2">
                    <input
                      type="text"
                      value={manualCode}
                      onChange={e => setManualCode(e.target.value)}
                      placeholder="Pega enlace /pase/... o código"
                      className="flex-1 px-3.5 py-2 rounded-xl bg-white border border-[#E8DED6] text-xs text-[#2B2826] focus:outline-none focus:border-[#C48B81]"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-2 rounded-xl bg-[#2B2826] text-white text-xs font-medium cursor-pointer"
                    >
                      Validar
                    </button>
                  </form>
                )}
              </div>
            </>
          ) : scanResult.kind === 'error' ? (
            <div className="rounded-3xl bg-white border border-red-200 p-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mx-auto">
                <XCircle className="w-7 h-7 text-red-600" />
              </div>
              <h4 className="font-editorial text-xl text-[#2B2826]">QR no válido</h4>
              <p className="text-sm text-[#6B5D59]">{scanResult.message}</p>
              <button
                type="button"
                onClick={handleResumeScan}
                className="mt-2 w-full py-3 rounded-2xl bg-[#2B2826] text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <ScanLine className="w-4 h-4" />
                <span>Escanear de nuevo</span>
              </button>
            </div>
          ) : (
            (() => {
              const g = scanResult.guest!;
              const isDup = scanResult.kind === 'already_checked_in';
              const timeStr = g.checked_in_at
                ? new Date(g.checked_in_at).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
                : '';

              return (
                <div
                  className={`rounded-3xl bg-white border p-5 space-y-4 ${
                    isDup ? 'border-amber-300' : 'border-emerald-300'
                  }`}
                >
                  {/* Status Pill */}
                  <div
                    className={`rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-semibold ${
                      isDup
                        ? 'bg-amber-50 text-amber-900 border border-amber-200'
                        : 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                    }`}
                  >
                    {isDup ? (
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    )}
                    <span>
                      {isDup
                        ? `Este pase ya entró${timeStr ? ` a las ${timeStr}` : ''}${g.checked_in_by ? ` (${g.checked_in_by})` : ''}`
                        : g.checked_in
                        ? '¡Entrada registrada correctamente!'
                        : 'Registro deshecho'}
                    </span>
                  </div>

                  {/* Guest Name */}
                  <div className="text-center">
                    <h4 className="font-editorial text-2xl sm:text-3xl text-[#2B2826] leading-tight">
                      {g.full_name}
                    </h4>
                    {g.status !== 'Confirmado' && (
                      <span className="mt-1 inline-block px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-medium">
                        Estatus en lista: {g.status}
                      </span>
                    )}
                  </div>

                  {/* Table + Passes */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-2xl bg-[#FDF6F4] border border-[#EBD6D0] p-3 text-center">
                      <div className="flex items-center justify-center gap-1 text-[10px] uppercase tracking-wider font-semibold text-[#A66B61]">
                        <Utensils className="w-3 h-3" />
                        <span>Mesa</span>
                      </div>
                      <p className="text-lg font-bold text-[#2B2826] mt-0.5 truncate">
                        {g.table_name || 'Sin mesa'}
                      </p>
                    </div>

                    <div className="rounded-2xl bg-[#FAF8F5] border border-[#EFE8E1] p-3 text-center">
                      <div className="flex items-center justify-center gap-1 text-[10px] uppercase tracking-wider font-semibold text-[#8C7A74]">
                        <Users className="w-3 h-3 text-[#C48B81]" />
                        <span>Entraron</span>
                      </div>
                      <p className="text-lg font-bold text-[#2B2826] mt-0.5">
                        {g.checked_in_count} / {g.total_passes}
                      </p>
                    </div>
                  </div>

                  {/* Observations */}
                  {g.observations && (
                    <div className="rounded-2xl bg-[#FAF8F5] border border-[#EFE8E1] px-3.5 py-2.5 text-xs text-[#5C4440]">
                      <span className="font-semibold text-[#2B2826]">Notas: </span>
                      {g.observations}
                    </div>
                  )}

                  {/* Adjust partial arrivals (e.g. 2 of 4 arrived) */}
                  {g.total_passes > 1 && (
                    <div className="flex items-center justify-between rounded-2xl bg-[#FAF8F5] border border-[#EFE8E1] px-3.5 py-2">
                      <span className="text-xs text-[#6B5D59] font-medium">Ajustar pases recibidos</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={adjusting || g.checked_in_count <= 1}
                          onClick={() => handleUpdateCount(true, Math.max(1, g.checked_in_count - 1))}
                          className="w-7 h-7 rounded-full bg-white border border-[#E8DED6] flex items-center justify-center text-[#2B2826] disabled:opacity-40 cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-sm font-semibold text-[#2B2826] min-w-[2.2rem] text-center">
                          {g.checked_in_count}/{g.total_passes}
                        </span>
                        <button
                          type="button"
                          disabled={adjusting || g.checked_in_count >= g.total_passes}
                          onClick={() => handleUpdateCount(true, Math.min(g.total_passes, g.checked_in_count + 1))}
                          className="w-7 h-7 rounded-full bg-white border border-[#E8DED6] flex items-center justify-center text-[#2B2826] disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex items-center gap-2 pt-1">
                    {g.checked_in && (
                      <button
                        type="button"
                        disabled={adjusting}
                        onClick={() => handleUpdateCount(false, 0)}
                        className="px-3.5 py-3 rounded-2xl bg-[#FAF8F5] hover:bg-[#EFE8E1] text-[#6B5D59] border border-[#E8DED6] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                        title="Deshacer registro de entrada"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Deshacer</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleResumeScan}
                      className="flex-1 py-3 px-4 rounded-2xl bg-[#2B2826] hover:bg-[#3E3936] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition cursor-pointer shadow-sm"
                    >
                      <ScanLine className="w-4 h-4" />
                      <span>Escanear siguiente</span>
                    </button>
                  </div>

                  {/* Compact Mini-Layout Locator highlighting guest's table */}
                  {g.table_id && layoutTables.length > 0 && (() => {
                    const items: Array<{ x: number; y: number; w: number; h: number }> = [];
                    layoutTables.forEach(t => {
                      const w = Number(t.width) || (String(t.type || '').toLowerCase().includes('imp') ? 160 : String(t.type || '').toLowerCase().includes('rect') ? 140 : 96);
                      const h = Number(t.height) || (String(t.type || '').toLowerCase().includes('imp') || String(t.type || '').toLowerCase().includes('rect') ? 76 : 96);
                      items.push({ x: Number(t.x) || 0, y: Number(t.y) || 0, w, h });
                    });
                    layoutElements.forEach(el => {
                      items.push({
                        x: Number(el.x) || 0,
                        y: Number(el.y) || 0,
                        w: Number(el.width) || 120,
                        h: Number(el.height) || 60
                      });
                    });

                    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                    items.forEach(it => {
                      minX = Math.min(minX, it.x - it.w / 2);
                      minY = Math.min(minY, it.y - it.h / 2);
                      maxX = Math.max(maxX, it.x + it.w / 2);
                      maxY = Math.max(maxY, it.y + it.h / 2);
                    });
                    if (!isFinite(minX)) {
                      minX = 0; minY = 0; maxX = 800; maxY = 500;
                    }
                    const pad = 65;
                    const vbX = minX - pad;
                    const vbY = minY - pad;
                    const vbW = Math.max(240, maxX - minX + pad * 2);
                    const vbH = Math.max(180, maxY - minY + pad * 2);

                    const shortTableLabel = (name: string) => {
                      const m = String(name || '').match(/mesa\s*(\d+)/i);
                      if (m) return `M${m[1]}`;
                      const clean = String(name || '').split('·')[0].trim();
                      return clean.length > 9 ? clean.slice(0, 8) + '…' : clean;
                    };

                    return (
                      <div className="rounded-2xl border border-[#EFE8E1] bg-[#FAF8F5] overflow-hidden">
                        <div className="px-3 py-1.5 bg-white/80 border-b border-[#EFE8E1] flex items-center justify-between text-[11px]">
                          <span className="inline-flex items-center gap-1 font-semibold text-[#6B5D59]">
                            <MapPin className="w-3 h-3 text-[#C48B81]" />
                            <span>Ubicación en el salón</span>
                          </span>
                          <span className="font-semibold text-[#A66B61] truncate max-w-[160px]">
                            {g.table_name}
                          </span>
                        </div>

                        <div className="p-2">
                          <svg
                            viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
                            className="w-full h-40 sm:h-44 block"
                            preserveAspectRatio="xMidYMid meet"
                          >
                            {/* Subtle architectural elements (Pista, DJ, Barra, Entrada, etc.) */}
                            {layoutElements.map(el => {
                              const x = Number(el.x) || 0;
                              const y = Number(el.y) || 0;
                              const w = Number(el.width) || 120;
                              const h = Number(el.height) || 60;
                              const rot = Number(el.rotation) || 0;
                              return (
                                <g key={el.id} transform={`translate(${x}, ${y}) rotate(${rot})`}>
                                  <rect
                                    x={-w / 2}
                                    y={-h / 2}
                                    width={w}
                                    height={h}
                                    rx={12}
                                    fill="#EFE8E1"
                                    stroke="#DDD2C8"
                                    strokeWidth={2}
                                  />
                                  <text
                                    x={0}
                                    y={0}
                                    textAnchor="middle"
                                    dominantBaseline="central"
                                    fill="#8A7C76"
                                    fontSize={Math.max(14, Math.min(22, Math.min(w, h) * 0.24))}
                                    fontWeight={600}
                                  >
                                    {String(el.label || el.type || '').slice(0, 14)}
                                  </text>
                                </g>
                              );
                            })}

                            {/* Tables */}
                            {layoutTables.map(t => {
                              const isTarget = String(t.id) === String(g.table_id);
                              const x = Number(t.x) || 0;
                              const y = Number(t.y) || 0;
                              const tType = String(t.type || '').toLowerCase();
                              const isRound = tType.includes('redond') || tType.includes('circ') || (!tType.includes('rect') && !tType.includes('imp') && !tType.includes('cuadr'));
                              const w = Number(t.width) || (tType.includes('imp') ? 160 : tType.includes('rect') ? 140 : 96);
                              const h = Number(t.height) || (tType.includes('imp') || tType.includes('rect') ? 76 : 96);
                              const rot = Number(t.rotation) || 0;
                              const r = Math.max(w, h) / 2;

                              return (
                                <g key={t.id} transform={`translate(${x}, ${y}) rotate(${rot})`}>
                                  {isTarget && (
                                    isRound ? (
                                      <circle
                                        cx={0}
                                        cy={0}
                                        r={r + 22}
                                        fill="#C48B81"
                                        fillOpacity={0.28}
                                        className="animate-pulse"
                                      />
                                    ) : (
                                      <rect
                                        x={-w / 2 - 18}
                                        y={-h / 2 - 18}
                                        width={w + 36}
                                        height={h + 36}
                                        rx={22}
                                        fill="#C48B81"
                                        fillOpacity={0.28}
                                        className="animate-pulse"
                                      />
                                    )
                                  )}

                                  {isRound ? (
                                    <circle
                                      cx={0}
                                      cy={0}
                                      r={r}
                                      fill={isTarget ? '#C48B81' : '#FFFFFF'}
                                      stroke={isTarget ? '#85534A' : '#D5C7BE'}
                                      strokeWidth={isTarget ? 5 : 2.5}
                                    />
                                  ) : (
                                    <rect
                                      x={-w / 2}
                                      y={-h / 2}
                                      width={w}
                                      height={h}
                                      rx={14}
                                      fill={isTarget ? '#C48B81' : '#FFFFFF'}
                                      stroke={isTarget ? '#85534A' : '#D5C7BE'}
                                      strokeWidth={isTarget ? 5 : 2.5}
                                    />
                                  )}

                                  <text
                                    x={0}
                                    y={0}
                                    textAnchor="middle"
                                    dominantBaseline="central"
                                    fill={isTarget ? '#FFFFFF' : '#5C504C'}
                                    fontSize={isTarget ? 26 : 20}
                                    fontWeight={isTarget ? 700 : 600}
                                  >
                                    {shortTableLabel(t.name)}
                                  </text>
                                </g>
                              );
                            })}
                          </svg>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })()
          )}
        </div>
      </div>
    </div>
  );
};
