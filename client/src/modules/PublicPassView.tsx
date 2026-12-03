import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CalendarPlus, Download, MapPin, Clock, Sparkles, CheckCircle2, Users, Utensils } from 'lucide-react';

interface PublicPassData {
  pass: {
    token: string;
    guestName: string;
    firstName: string;
    lastName: string;
    passes: number;
    maxPasses: number;
    status: string;
    tableName: string | null;
    observations: string;
    checkedIn: boolean;
    checkedInCount: number;
    checkedInAt: string | null;
  };
  wedding: {
    name: string;
    partner1: string;
    partner2: string;
    weddingDate: string;
    ceremonyTime: string;
    receptionTime: string;
    ceremonyVenue: string;
    receptionVenue: string;
    dressCode: string;
    noChildren: boolean;
    eventType: string;
    coverPhotoUrl: string | null;
  };
}

function formatWeddingDateEs(isoDate: string): string {
  if (!isoDate) return '';
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (isNaN(d.getTime())) return isoDate;
  const formatted = d.toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export const PublicPassView: React.FC<{ token: string }> = ({ token }) => {
  const [data, setData] = useState<PublicPassData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [downloading, setDownloading] = useState(false);

  const passUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/pase/${encodeURIComponent(token)}`
      : `https://lazostudio.mx/pase/${encodeURIComponent(token)}`;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/api/passes/public/${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then(async res => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'No se pudo cargar tu pase.');
        return json as PublicPassData;
      })
      .then(async json => {
        if (cancelled) return;
        setData(json);
        const url = await QRCode.toDataURL(passUrl, {
          width: 480,
          margin: 2,
          color: { dark: '#2B2826', light: '#FFFFFF' },
          errorCorrectionLevel: 'M'
        });
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(err => {
        if (!cancelled) setError(err.message || 'No encontramos este pase digital.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, passUrl]);

  const handleDownloadImage = async () => {
    if (!data || !qrDataUrl || downloading) return;
    setDownloading(true);
    try {
      const W = 1080;
      const H = 1600;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Background
      ctx.fillStyle = '#FAF8F5';
      ctx.fillRect(0, 0, W, H);

      // Card container
      const pad = 64;
      const cardX = pad;
      const cardY = pad;
      const cardW = W - pad * 2;
      const cardH = H - pad * 2;

      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#E8DED6';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, cardH, 40);
      ctx.fill();
      ctx.stroke();

      // Top terracotta accent bar
      ctx.fillStyle = '#C48B81';
      ctx.beginPath();
      ctx.roundRect(cardX + 120, cardY + 56, cardW - 240, 4, 2);
      ctx.fill();

      // Subtitle
      ctx.fillStyle = '#9C8A84';
      ctx.font = '600 24px "DM Sans", -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PASE DE ACCESO · RECEPCIÓN', W / 2, cardY + 112);

      // Couple Name
      const coupleTitle =
        data.wedding.partner1 && data.wedding.partner2
          ? `${data.wedding.partner1} & ${data.wedding.partner2}`
          : data.wedding.name;
      ctx.fillStyle = '#2B2826';
      ctx.font = '400 66px Georgia, "Marcellus", serif';
      ctx.fillText(coupleTitle, W / 2, cardY + 205, cardW - 100);

      // Date & Venue
      const dateStr = formatWeddingDateEs(data.wedding.weddingDate);
      ctx.fillStyle = '#7D6F6B';
      ctx.font = '400 28px "DM Sans", -apple-system, sans-serif';
      if (dateStr) {
        ctx.fillText(dateStr, W / 2, cardY + 265, cardW - 120);
      }
      const venueLine = [data.wedding.receptionVenue || data.wedding.ceremonyVenue, data.wedding.receptionTime || data.wedding.ceremonyTime]
        .filter(Boolean)
        .join('  ·  ');
      if (venueLine) {
        ctx.fillText(venueLine, W / 2, cardY + 312, cardW - 120);
      }

      // Dashed divider
      ctx.save();
      ctx.setLineDash([12, 10]);
      ctx.strokeStyle = '#E8DED6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cardX + 48, cardY + 372);
      ctx.lineTo(cardX + cardW - 48, cardY + 372);
      ctx.stroke();
      ctx.restore();

      // Guest Name
      ctx.fillStyle = '#9C8A84';
      ctx.font = '600 22px "DM Sans", -apple-system, sans-serif';
      ctx.fillText('INVITADO', W / 2, cardY + 432);

      ctx.fillStyle = '#2B2826';
      ctx.font = '400 54px Georgia, "Marcellus", serif';
      ctx.fillText(data.pass.guestName, W / 2, cardY + 500, cardW - 100);

      // Two info boxes: Pases & Mesa
      const boxY = cardY + 552;
      const boxW = 390;
      const boxH = 148;
      const gap = 36;
      const leftX = W / 2 - boxW - gap / 2;
      const rightX = W / 2 + gap / 2;

      // Box 1: Pases
      ctx.fillStyle = '#FAF8F5';
      ctx.strokeStyle = '#EFE8E1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(leftX, boxY, boxW, boxH, 24);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#8C7A74';
      ctx.font = '600 20px "DM Sans", -apple-system, sans-serif';
      ctx.fillText('PASES ASIGNADOS', leftX + boxW / 2, boxY + 48);
      ctx.fillStyle = '#2B2826';
      ctx.font = '600 40px "DM Sans", -apple-system, sans-serif';
      ctx.fillText(
        `${data.pass.passes} ${data.pass.passes === 1 ? 'lugar' : 'lugares'}`,
        leftX + boxW / 2,
        boxY + 108
      );

      // Box 2: Mesa
      ctx.fillStyle = '#FDF6F4';
      ctx.strokeStyle = '#E8CFC9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(rightX, boxY, boxW, boxH, 24);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#A66B61';
      ctx.font = '600 20px "DM Sans", -apple-system, sans-serif';
      ctx.fillText('TU MESA', rightX + boxW / 2, boxY + 48);
      ctx.fillStyle = '#2B2826';
      ctx.font = '600 40px "DM Sans", -apple-system, sans-serif';
      ctx.fillText(
        data.pass.tableName || 'Por asignar',
        rightX + boxW / 2,
        boxY + 108,
        boxW - 40
      );

      // QR Code image
      const qrImg = new Image();
      await new Promise<void>((resolve, reject) => {
        qrImg.onload = () => resolve();
        qrImg.onerror = () => reject(new Error('QR load failed'));
        qrImg.src = qrDataUrl;
      });
      const qrSize = 440;
      const qrX = (W - qrSize) / 2;
      const qrY = boxY + boxH + 64;

      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#EFE8E1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(qrX - 24, qrY - 24, qrSize + 48, qrSize + 48, 28);
      ctx.fill();
      ctx.stroke();
      ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

      // Footer instruction
      ctx.fillStyle = '#7D6F6B';
      ctx.font = '400 24px "DM Sans", -apple-system, sans-serif';
      ctx.fillText('Presenta este código QR al llegar a la recepción', W / 2, qrY + qrSize + 80);

      ctx.fillStyle = '#B5A6A0';
      ctx.font = '600 20px "DM Sans", -apple-system, sans-serif';
      ctx.fillText('LAZO · VLB STUDIO', W / 2, cardY + cardH - 42);

      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      const safeName = data.pass.guestName.replace(/[^a-zA-Z0-9_-]/g, '_');
      a.href = pngUrl;
      a.download = `Pase_${safeName}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      console.error('Error downloading pass image:', err);
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadIcs = () => {
    if (!data?.wedding.weddingDate) return;
    const cleanDate = data.wedding.weddingDate.replace(/[^0-9]/g, '').slice(0, 8);
    if (cleanDate.length !== 8) return;
    const eventLabel = (data.wedding.eventType || '').trim();
    const isBoda = !eventLabel || eventLabel.toLowerCase().includes('boda');
    const coupleTitle =
      data.wedding.partner1 && data.wedding.partner2
        ? `${isBoda ? 'Boda' : eventLabel} de ${data.wedding.partner1} & ${data.wedding.partner2}`
        : isBoda
        ? data.wedding.name
        : `${eventLabel} · ${data.wedding.partner1 || data.wedding.name}`;
    const location = data.wedding.receptionVenue || data.wedding.ceremonyVenue || '';
    const desc = `Pase digital de ${data.pass.guestName} (${data.pass.passes} ${data.pass.passes === 1 ? 'lugar' : 'lugares'})${data.pass.tableName ? ` - ${data.pass.tableName}` : ''}. Tu pase QR: ${passUrl}`;
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//LAZO//VLB Studio//ES',
      'BEGIN:VEVENT',
      `UID:lazo-pass-${data.pass.token}@lazostudio.mx`,
      `DTSTART;VALUE=DATE:${cleanDate}`,
      `SUMMARY:${coupleTitle}`,
      location ? `LOCATION:${location}` : '',
      `DESCRIPTION:${desc}`,
      'END:VEVENT',
      'END:VCALENDAR'
    ]
      .filter(Boolean)
      .join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Boda_${data.wedding.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center p-6 text-[#2B2826]">
        <div className="w-10 h-10 rounded-full border-2 border-[#EFE8E1] border-t-[#C48B81] animate-spin mb-4" />
        <p className="text-xs uppercase tracking-[0.22em] text-[#7D6F6B]">Cargando tu pase digital...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#EFE8E1] rounded-3xl p-8 text-center shadow-sm">
          <Sparkles className="w-8 h-8 text-[#C48B81] mx-auto mb-3" />
          <h1 className="font-editorial text-2xl text-[#2B2826]">Pase no encontrado</h1>
          <p className="text-sm text-[#7D6F6B] mt-2">{error || 'Verifica que el enlace esté completo.'}</p>
        </div>
      </div>
    );
  }

  const coupleTitle =
    data.wedding.partner1 && data.wedding.partner2
      ? `${data.wedding.partner1} & ${data.wedding.partner2}`
      : data.wedding.name;

  const formattedDate = formatWeddingDateEs(data.wedding.weddingDate);
  const venue = data.wedding.receptionVenue || data.wedding.ceremonyVenue;
  const time = data.wedding.receptionTime || data.wedding.ceremonyTime;

  return (
    <div className="min-h-screen bg-[#FAF8F5] py-6 px-4 sm:py-10 flex flex-col items-center justify-center text-[#2B2826]">
      <div className="w-full max-w-md bg-white border border-[#EFE8E1] rounded-[28px] shadow-[0_14px_42px_rgba(43,40,38,0.06)] overflow-hidden">
        {/* Top subtle accent */}
        <div className="h-1.5 bg-gradient-to-r from-[#D6A69D] via-[#C48B81] to-[#A66B61]" />

        {/* Event Header */}
        <div className="px-6 pt-7 pb-6 text-center">
          <span className="inline-block text-[10px] uppercase tracking-[0.26em] font-semibold text-[#A66B61]">
            Pase Digital de Acceso
          </span>
          <h1 className="font-editorial text-3xl sm:text-4xl text-[#2B2826] mt-2 leading-tight">
            {coupleTitle}
          </h1>

          {formattedDate && (
            <p className="text-sm text-[#6B5D59] mt-2.5 font-medium">{formattedDate}</p>
          )}

          {(venue || time) && (
            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-[#7D6F6B]">
              {venue && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#C48B81]" />
                  {venue}
                </span>
              )}
              {time && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#C48B81]" />
                  {time}
                </span>
              )}
            </div>
          )}

          {(data.wedding.dressCode || data.wedding.noChildren) && (
            <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
              {data.wedding.dressCode && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#FAF8F5] border border-[#EFE8E1] text-[11px] text-[#6B5D59]">
                  Dress code: {data.wedding.dressCode}
                </span>
              )}
              {data.wedding.noChildren && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#FAF8F5] border border-[#EFE8E1] text-[11px] text-[#6B5D59]">
                  Solo adultos
                </span>
              )}
            </div>
          )}
        </div>

        {/* Ticket Perforation Divider */}
        <div className="relative flex items-center px-4">
          <div className="w-5 h-5 rounded-full bg-[#FAF8F5] border border-[#EFE8E1] -ml-6 shrink-0" />
          <div className="flex-1 border-t border-dashed border-[#E2D6CE] mx-2" />
          <div className="w-5 h-5 rounded-full bg-[#FAF8F5] border border-[#EFE8E1] -mr-6 shrink-0" />
        </div>

        {/* Guest Details & QR */}
        <div className="px-6 pt-6 pb-7 text-center">
          <span className="text-[10px] uppercase tracking-[0.22em] font-semibold text-[#8C7A74]">
            Invitado
          </span>
          <h2 className="font-editorial text-2xl sm:text-[28px] text-[#2B2826] mt-1 leading-snug">
            {data.pass.guestName}
          </h2>

          {data.pass.checkedIn && (
            <div className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Asistencia registrada en recepción</span>
            </div>
          )}

          {/* Passes & Table Cards */}
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-[#FAF8F5] border border-[#EFE8E1] py-3.5 px-3">
              <div className="flex items-center justify-center gap-1 text-[10px] uppercase tracking-[0.16em] font-semibold text-[#8C7A74]">
                <Users className="w-3 h-3 text-[#C48B81]" />
                <span>Pases</span>
              </div>
              <p className="text-lg font-semibold text-[#2B2826] mt-1">
                {data.pass.passes} {data.pass.passes === 1 ? 'lugar' : 'lugares'}
              </p>
            </div>

            <div className="rounded-2xl bg-[#FDF6F4] border border-[#EBD6D0] py-3.5 px-3">
              <div className="flex items-center justify-center gap-1 text-[10px] uppercase tracking-[0.16em] font-semibold text-[#A66B61]">
                <Utensils className="w-3 h-3" />
                <span>Tu Mesa</span>
              </div>
              <p className="text-lg font-semibold text-[#2B2826] mt-1 truncate">
                {data.pass.tableName || 'Por asignar'}
              </p>
            </div>
          </div>

          {/* QR Code */}
          <div className="mt-6 flex flex-col items-center">
            <div className="p-3.5 bg-white rounded-3xl border border-[#EFE8E1] shadow-2xs inline-block">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`Código QR de ${data.pass.guestName}`}
                  className="w-52 h-52 sm:w-56 sm:h-56 object-contain"
                />
              ) : (
                <div className="w-52 h-52 flex items-center justify-center text-xs text-[#7D6F6B]">
                  Generando QR...
                </div>
              )}
            </div>
            <p className="text-xs text-[#7D6F6B] mt-3 max-w-[260px]">
              Presenta este código QR en la entrada para agilizar tu recepción.
            </p>
          </div>

          {/* Actions */}
          <div className="mt-6 space-y-2.5">
            <button
              type="button"
              onClick={handleDownloadImage}
              disabled={downloading || !qrDataUrl}
              className="w-full py-3 px-4 rounded-2xl bg-[#2B2826] hover:bg-[#3E3936] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60 shadow-sm"
            >
              <Download className="w-4 h-4" />
              <span>{downloading ? 'Generando imagen...' : 'Guardar Pase como Imagen'}</span>
            </button>

            {data.wedding.weddingDate && (
              <button
                type="button"
                onClick={handleDownloadIcs}
                className="w-full py-2.5 px-4 rounded-2xl bg-[#FAF8F5] hover:bg-[#EFE8E1] text-[#2B2826] border border-[#E8DED6] text-xs font-medium inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <CalendarPlus className="w-4 h-4 text-[#C48B81]" />
                <span>Agregar fecha a mi Calendario</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <p className="mt-5 text-[10px] uppercase tracking-[0.26em] text-[#A2938E]">
        LAZO · VLB Studio
      </p>
    </div>
  );
};
