import { Router } from 'express';
import { db } from '../db/index.js';
import { authenticateToken, requireWeddingAccess, logAudit } from '../middleware/auth.js';

const router = Router();

function extractPassToken(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  // Match URL like https://lazostudio.mx/pase/abc123def456 or /pase/abc123
  const urlMatch = trimmed.match(/\/pase\/([a-zA-Z0-9_-]+)/i);
  if (urlMatch && urlMatch[1]) return urlMatch[1].trim();
  // Match query ?pase=abc123
  const queryMatch = trimmed.match(/[?&]pase=([a-zA-Z0-9_-]+)/i);
  if (queryMatch && queryMatch[1]) return queryMatch[1].trim();
  // Match prefix LAZO:abc123
  if (trimmed.toUpperCase().startsWith('LAZO:')) {
    return trimmed.slice(5).trim();
  }
  return trimmed;
}

// GET /api/passes/public/:token - Public Digital Pass for Guest (no auth required)
router.get('/public/:token', (req, res) => {
  const token = extractPassToken(req.params.token);
  if (!token) {
    return res.status(400).json({ error: 'Código de pase inválido.' });
  }

  const row = db.prepare(`
    SELECT
      g.id,
      g.wedding_id,
      g.first_name,
      g.last_name,
      g.companion_count,
      g.confirmed_places,
      g.status,
      g.observations,
      g.pass_token,
      g.checked_in,
      g.checked_in_count,
      g.checked_in_at,
      t.name as table_name,
      w.name as wedding_name,
      w.partner_1_name,
      w.partner_2_name,
      w.wedding_date,
      w.ceremony_time,
      w.reception_time,
      w.ceremony_venue,
      w.reception_venue,
      w.dress_code,
      w.no_children,
      w.event_type,
      w.cover_photo_url
    FROM guests g
    JOIN weddings w ON g.wedding_id = w.id
    LEFT JOIN tables t ON g.table_id = t.id
    WHERE g.pass_token = ?
  `).get(token) as any;

  if (!row) {
    return res.status(404).json({ error: 'No encontramos un pase válido con este enlace.' });
  }

  const maxPasses = 1 + (Number(row.companion_count) || 0);
  const effectivePasses =
    row.status === 'Confirmado' && Number(row.confirmed_places) > 0
      ? Number(row.confirmed_places)
      : maxPasses;

  return res.json({
    pass: {
      token: row.pass_token,
      guestName: `${row.first_name || ''} ${row.last_name || ''}`.trim() || 'Invitado',
      firstName: row.first_name || '',
      lastName: row.last_name || '',
      passes: effectivePasses,
      maxPasses,
      status: row.status || 'Pendiente de confirmar',
      tableName: row.table_name || null,
      observations: row.observations || '',
      checkedIn: Boolean(row.checked_in),
      checkedInCount: Number(row.checked_in_count) || 0,
      checkedInAt: row.checked_in_at || null
    },
    wedding: {
      name: row.wedding_name || 'Nuestra Boda',
      partner1: row.partner_1_name || '',
      partner2: row.partner_2_name || '',
      weddingDate: row.wedding_date || '',
      ceremonyTime: row.ceremony_time || '',
      receptionTime: row.reception_time || '',
      ceremonyVenue: row.ceremony_venue || '',
      receptionVenue: row.reception_venue || '',
      dressCode: row.dress_code || '',
      noChildren: Boolean(row.no_children),
      eventType: row.event_type || 'Boda Completa',
      coverPhotoUrl: row.cover_photo_url || null
    }
  });
});

// POST /api/passes/weddings/:weddingId/scan - Scan guest QR at reception door
router.post('/weddings/:weddingId/scan', authenticateToken, requireWeddingAccess, (req, res) => {
  const { weddingId } = req.params;
  const user = req.user!;

  if (user.role === 'NOVIOS') {
    return res.status(403).json({ error: 'Solo el equipo de coordinación o staff puede registrar entradas en puerta.' });
  }

  const { code, autoCheckIn = true } = req.body || {};
  const token = extractPassToken(code);
  if (!token) {
    return res.status(400).json({ error: 'No se pudo leer un código de pase válido.' });
  }

  const guest = db.prepare(`
    SELECT g.*, t.name as table_name
    FROM guests g
    LEFT JOIN tables t ON g.table_id = t.id
    WHERE g.pass_token = ?
  `).get(token) as any;

  if (!guest) {
    return res.status(404).json({
      error: 'Código QR no reconocido en LAZO.',
      reason: 'NOT_FOUND'
    });
  }

  if (String(guest.wedding_id) !== String(weddingId)) {
    return res.status(409).json({
      error: 'Este pase QR pertenece a otro evento distinto al que tienes abierto.',
      reason: 'WRONG_WEDDING'
    });
  }

  const maxPasses = 1 + (Number(guest.companion_count) || 0);
  const totalPasses =
    guest.status === 'Confirmado' && Number(guest.confirmed_places) > 0
      ? Number(guest.confirmed_places)
      : maxPasses;

  const alreadyCheckedIn = Boolean(guest.checked_in);
  const now = new Date().toISOString();

  let checkedIn = alreadyCheckedIn;
  let checkedInCount = Number(guest.checked_in_count) || 0;
  let checkedInAt = guest.checked_in_at || null;
  let checkedInBy = guest.checked_in_by || null;
  let action: 'checked_in' | 'already_checked_in' | 'preview' = 'preview';

  if (alreadyCheckedIn) {
    action = 'already_checked_in';
  } else if (autoCheckIn) {
    checkedIn = true;
    checkedInCount = totalPasses;
    checkedInAt = now;
    checkedInBy = user.name;
    action = 'checked_in';

    db.prepare(`
      UPDATE guests
      SET checked_in = 1, checked_in_count = ?, checked_in_at = ?, checked_in_by = ?, updated_at = ?
      WHERE id = ? AND wedding_id = ?
    `).run(checkedInCount, checkedInAt, checkedInBy, now, guest.id, weddingId);

    logAudit(
      weddingId,
      user.id,
      user.name,
      'CHECKIN_QR',
      'GUEST',
      guest.id,
      `Check-in por QR: ${guest.first_name} ${guest.last_name} (${checkedInCount}/${totalPasses} pases)${guest.table_name ? ` · ${guest.table_name}` : ''}`
    );
  }

  return res.json({
    action,
    alreadyCheckedIn,
    guest: {
      id: guest.id,
      first_name: guest.first_name,
      last_name: guest.last_name,
      full_name: `${guest.first_name || ''} ${guest.last_name || ''}`.trim(),
      phone: guest.phone || '',
      status: guest.status,
      total_passes: totalPasses,
      table_id: guest.table_id || null,
      table_name: guest.table_name || null,
      observations: guest.observations || '',
      pass_token: guest.pass_token,
      checked_in: checkedIn,
      checked_in_count: checkedInCount,
      checked_in_at: checkedInAt,
      checked_in_by: checkedInBy
    }
  });
});

// POST /api/passes/weddings/:weddingId/guests/:guestId/checkin - Manual door check-in / undo / adjust count
router.post('/weddings/:weddingId/guests/:guestId/checkin', authenticateToken, requireWeddingAccess, (req, res) => {
  const { weddingId, guestId } = req.params;
  const user = req.user!;

  if (user.role === 'NOVIOS') {
    return res.status(403).json({ error: 'Solo el equipo de coordinación o staff puede registrar entradas.' });
  }

  const guest = db.prepare('SELECT * FROM guests WHERE id = ? AND wedding_id = ?').get(guestId, weddingId) as any;
  if (!guest) {
    return res.status(404).json({ error: 'Invitado no encontrado.' });
  }

  const maxPasses = 1 + (Number(guest.companion_count) || 0);
  const totalPasses =
    guest.status === 'Confirmado' && Number(guest.confirmed_places) > 0
      ? Number(guest.confirmed_places)
      : maxPasses;

  const { checked_in, checked_in_count } = req.body || {};
  const nextCheckedIn = Boolean(checked_in);
  const now = new Date().toISOString();

  const nextCount = nextCheckedIn
    ? Math.max(1, Math.min(totalPasses, Number(checked_in_count) || totalPasses))
    : 0;
  const nextAt = nextCheckedIn ? (guest.checked_in_at || now) : null;
  const nextBy = nextCheckedIn ? user.name : null;

  db.prepare(`
    UPDATE guests
    SET checked_in = ?, checked_in_count = ?, checked_in_at = ?, checked_in_by = ?, updated_at = ?
    WHERE id = ? AND wedding_id = ?
  `).run(nextCheckedIn ? 1 : 0, nextCount, nextAt, nextBy, now, guestId, weddingId);

  return res.json({
    success: true,
    guest_id: guestId,
    checked_in: nextCheckedIn,
    checked_in_count: nextCount,
    checked_in_at: nextAt,
    checked_in_by: nextBy
  });
});

export default router;
