import { Router } from 'express';
import { db, generatePassToken } from '../db/index.js';
import { authenticateToken, requireWeddingAccess, requireRole, check5DayTableLock, logAudit } from '../middleware/auth.js';
import { WhatsAppService } from '../services/whatsapp.js';
import * as XLSX from 'xlsx';

const router = Router();

// Helper to remove accents for search
function normalizeAccents(str: string): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

// GET /api/weddings/:weddingId/guests
// Backend search, filter, sort, and pagination
router.get('/:weddingId/guests', authenticateToken, requireWeddingAccess, (req, res) => {
  const { weddingId } = req.params;
  const search = ((req.query.search as string) || '').trim();
  const status = (req.query.status as string) || '';
  const priority = (req.query.priority as string) || '';
  const tableId = (req.query.tableId as string) || '';
  const sortBy = (req.query.sortBy as string) || 'alpha_asc';
  const eventTarget = (req.query.eventTarget as string) || 'principal'; // 'principal' | 'civil'
  const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
  const limit = Math.min(5000, Math.max(10, parseInt(req.query.limit as string, 10) || 30));
  const offset = (page - 1) * limit;

  // Check if civil ceremony date is different from main wedding date
  const civilCeremony = db.prepare('SELECT date FROM civil_ceremony WHERE wedding_id = ?').get(weddingId) as any;
  const wedding = db.prepare('SELECT wedding_date FROM weddings WHERE id = ?').get(weddingId) as any;
  const civilDate = civilCeremony?.date ? civilCeremony.date.trim() : null;
  const weddingDate = wedding?.wedding_date ? wedding.wedding_date.trim() : null;
  const isCivilDifferentDay = Boolean(
    civilDate &&
    weddingDate &&
    civilDate.substring(0, 10) !== weddingDate.substring(0, 10)
  );

  // Global counts for Principal
  const principalCounts = db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status = 'Confirmado' THEN 1 ELSE 0 END) as confirmed,
      SUM(CASE WHEN status = 'Pendiente de confirmar' THEN 1 ELSE 0 END) as pending,
      SUM(CASE WHEN status = 'No asistirá' THEN 1 ELSE 0 END) as declined,
      COALESCE(SUM(1 + companion_count), 0) as total_places_all,
      COALESCE(SUM(CASE WHEN status = 'Confirmado' THEN confirmed_places ELSE 0 END), 0) as confirmed_places,
      COALESCE(SUM(CASE WHEN status = 'Pendiente de confirmar' THEN 1 + companion_count ELSE 0 END), 0) as pending_places,
      COALESCE(SUM(CASE WHEN status = 'No asistirá' THEN 1 + companion_count ELSE 0 END), 0) as declined_places,
      SUM(CASE WHEN table_id IS NULL AND status != 'No asistirá' THEN 1 ELSE 0 END) as unassigned
    FROM guests
    WHERE wedding_id = ? AND COALESCE(is_invited_principal, 1) = 1
  `).get(weddingId) as any;

  // Global counts for Civil
  const civilCounts = db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status_civil = 'Confirmado' THEN 1 ELSE 0 END) as confirmed,
      SUM(CASE WHEN status_civil = 'Pendiente de confirmar' THEN 1 ELSE 0 END) as pending,
      SUM(CASE WHEN status_civil = 'No asistirá' THEN 1 ELSE 0 END) as declined,
      COALESCE(SUM(1 + companion_count), 0) as total_places_all,
      COALESCE(SUM(CASE WHEN status_civil = 'Confirmado' THEN confirmed_places_civil ELSE 0 END), 0) as confirmed_places,
      COALESCE(SUM(CASE WHEN status_civil = 'Pendiente de confirmar' THEN 1 + companion_count ELSE 0 END), 0) as pending_places,
      COALESCE(SUM(CASE WHEN status_civil = 'No asistirá' THEN 1 + companion_count ELSE 0 END), 0) as declined_places,
      0 as unassigned
    FROM guests
    WHERE wedding_id = ? AND is_invited_civil = 1
  `).get(weddingId) as any;

  // Overall wedding legacy counts
  const legacyCounts = db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status = 'Confirmado' THEN 1 ELSE 0 END) as confirmed,
      SUM(CASE WHEN status = 'Pendiente de confirmar' THEN 1 ELSE 0 END) as pending,
      SUM(CASE WHEN status = 'No asistirá' THEN 1 ELSE 0 END) as declined,
      COALESCE(SUM(1 + companion_count), 0) as total_places_all,
      COALESCE(SUM(CASE WHEN status = 'Confirmado' THEN confirmed_places ELSE 0 END), 0) as confirmed_places,
      COALESCE(SUM(CASE WHEN status = 'Pendiente de confirmar' THEN 1 + companion_count ELSE 0 END), 0) as pending_places,
      COALESCE(SUM(CASE WHEN status = 'No asistirá' THEN 1 + companion_count ELSE 0 END), 0) as declined_places,
      SUM(CASE WHEN table_id IS NULL AND status != 'No asistirá' THEN 1 ELSE 0 END) as unassigned
    FROM guests
    WHERE wedding_id = ?
  `).get(weddingId) as any;

  // Select active summary depending on isCivilDifferentDay and eventTarget
  let activeCounts = legacyCounts;
  if (isCivilDifferentDay) {
    activeCounts = eventTarget === 'civil' ? civilCounts : principalCounts;
  }

  // Query guests with optional table name
  let query = `
    SELECT
      g.id, g.wedding_id, g.first_name, g.last_name, g.phone,
      g.companion_count, COALESCE(g.priority, 'Media') as priority,
      g.status, g.table_id, g.observations,
      COALESCE(g.whatsapp_status, 'NO_ENVIADO') as whatsapp_status,
      g.last_whatsapp_sent_at, g.whatsapp_message_id,
      g.dietary_requirements, g.confirmed_places, g.rsvp_step,
      COALESCE(g.is_invited_principal, 1) as is_invited_principal,
      COALESCE(g.is_invited_civil, 0) as is_invited_civil,
      COALESCE(g.status_civil, 'Pendiente de confirmar') as status_civil,
      COALESCE(g.confirmed_places_civil, 0) as confirmed_places_civil,
      g.pass_token,
      COALESCE(g.checked_in, 0) as checked_in,
      COALESCE(g.checked_in_count, 0) as checked_in_count,
      g.checked_in_at,
      g.checked_in_by,
      g.created_at, g.updated_at,
      t.name as table_name
    FROM guests g
    LEFT JOIN tables t ON t.id = g.table_id
    WHERE g.wedding_id = ?
  `;
  const params: any[] = [weddingId];

  // Apply event filtering if civil ceremony is on a different day
  if (isCivilDifferentDay) {
    if (eventTarget === 'civil') {
      query += ` AND g.is_invited_civil = 1`;
      if (status) {
        query += ` AND g.status_civil = ?`;
        params.push(status);
      }
    } else {
      query += ` AND COALESCE(g.is_invited_principal, 1) = 1`;
      if (status) {
        query += ` AND g.status = ?`;
        params.push(status);
      }
    }
  } else {
    if (status) {
      query += ` AND g.status = ?`;
      params.push(status);
    }
  }

  if (priority) {
    query += ` AND COALESCE(g.priority, 'Media') = ?`;
    params.push(priority);
  }

  if (tableId === 'assigned') {
    query += ` AND g.table_id IS NOT NULL`;
  } else if (tableId === 'unassigned') {
    query += ` AND g.table_id IS NULL`;
  } else if (tableId) {
    query += ` AND g.table_id = ?`;
    params.push(tableId);
  }

  const allFiltered = db.prepare(query).all(...params) as any[];

  // Ensure every guest has a unique pass_token for Digital Pass QR (never overwrite an existing one)
  for (const g of allFiltered) {
    if (!g.pass_token) {
      const tok = generatePassToken();
      try {
        db.prepare("UPDATE guests SET pass_token = ? WHERE id = ? AND (pass_token IS NULL OR pass_token = '')").run(tok, g.id);
        g.pass_token = tok;
      } catch {}
    }
  }

  // Apply accent-insensitive search if search string is provided
  let filtered = allFiltered;
  if (search) {
    const cleanSearch = normalizeAccents(search);
    filtered = allFiltered.filter(g => {
      const full = normalizeAccents(`${g.first_name} ${g.last_name} ${g.phone}`);
      return full.includes(cleanSearch);
    });
  }

  // Sort guests by Priority or Alphabetical order
  const priorityRank: Record<string, number> = {
    'Alta': 3,
    'Media': 2,
    'Baja': 1
  };

  const compareAlphaFirst = (a: any, b: any) => {
    const nameA = `${a.first_name || ''} ${a.last_name || ''}`.trim();
    const nameB = `${b.first_name || ''} ${b.last_name || ''}`.trim();
    return nameA.localeCompare(nameB, 'es', { sensitivity: 'base' });
  };

  const compareAlphaLast = (a: any, b: any) => {
    const nameA = `${a.last_name || ''} ${a.first_name || ''}`.trim();
    const nameB = `${b.last_name || ''} ${b.first_name || ''}`.trim();
    return nameA.localeCompare(nameB, 'es', { sensitivity: 'base' });
  };

  filtered.sort((a, b) => {
    if (sortBy === 'priority_desc') {
      const diff = (priorityRank[b.priority || 'Media'] || 2) - (priorityRank[a.priority || 'Media'] || 2);
      if (diff !== 0) return diff;
      return compareAlphaFirst(a, b);
    }
    if (sortBy === 'priority_asc') {
      const diff = (priorityRank[a.priority || 'Media'] || 2) - (priorityRank[b.priority || 'Media'] || 2);
      if (diff !== 0) return diff;
      return compareAlphaFirst(a, b);
    }
    if (sortBy === 'alpha_asc') {
      return compareAlphaFirst(a, b);
    }
    if (sortBy === 'alpha_desc') {
      return compareAlphaFirst(b, a);
    }
    if (sortBy === 'lastname_asc') {
      return compareAlphaLast(a, b);
    }
    if (sortBy === 'lastname_desc') {
      return compareAlphaLast(b, a);
    }
    return 0;
  });

  const totalFiltered = filtered.length;
  const paginatedGuests = filtered.slice(offset, offset + limit);

  return res.json({
    guests: paginatedGuests,
    pagination: {
      total: totalFiltered,
      page,
      limit,
      totalPages: Math.ceil(totalFiltered / limit)
    },
    isCivilDifferentDay,
    civilDate,
    principalDate: weddingDate,
    eventTarget: isCivilDifferentDay ? eventTarget : 'principal',
    principalSummary: {
      total: principalCounts.total || 0,
      confirmed: principalCounts.confirmed || 0,
      pending: principalCounts.pending || 0,
      declined: principalCounts.declined || 0,
      total_places_all: principalCounts.total_places_all || 0,
      confirmed_places: principalCounts.confirmed_places || 0,
      pending_places: principalCounts.pending_places || 0,
      declined_places: principalCounts.declined_places || 0,
      unassigned: principalCounts.unassigned || 0
    },
    civilSummary: {
      total: civilCounts.total || 0,
      confirmed: civilCounts.confirmed || 0,
      pending: civilCounts.pending || 0,
      declined: civilCounts.declined || 0,
      total_places_all: civilCounts.total_places_all || 0,
      confirmed_places: civilCounts.confirmed_places || 0,
      pending_places: civilCounts.pending_places || 0,
      declined_places: civilCounts.declined_places || 0,
      unassigned: 0
    },
    summary: {
      total: activeCounts.total || 0,
      confirmed: activeCounts.confirmed || 0,
      pending: activeCounts.pending || 0,
      declined: activeCounts.declined || 0,
      total_places_all: activeCounts.total_places_all || 0,
      confirmed_places: activeCounts.confirmed_places || 0,
      pending_places: activeCounts.pending_places || 0,
      declined_places: activeCounts.declined_places || 0,
      unassigned: activeCounts.unassigned || 0
    }
  });
});

// POST /api/weddings/:weddingId/guests - Add single guest
router.post('/:weddingId/guests', authenticateToken, requireWeddingAccess, (req, res) => {
  const { weddingId } = req.params;
  const {
    first_name, last_name, phone, companion_count, priority, status,
    table_id, observations, dietary_requirements, confirmed_places,
    is_invited_principal, is_invited_civil, status_civil, confirmed_places_civil
  } = req.body;

  if (!first_name || !last_name || !phone) {
    return res.status(400).json({ error: 'Nombre, Apellido y WhatsApp / Teléfono son obligatorios.' });
  }

  const id = 'gst_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
  const now = new Date().toISOString();
  const validStatus = status || 'Pendiente de confirmar';
  const validPriority = ['Alta', 'Media', 'Baja'].includes(priority) ? priority : 'Media';
  const compCount = Math.max(0, parseInt(companion_count, 10) || 0);
  const confPlaces = confirmed_places !== undefined ? parseInt(confirmed_places, 10) : (validStatus === 'Confirmado' ? 1 + compCount : 0);

  const invPrincipal = is_invited_principal === false || is_invited_principal === 0 ? 0 : 1;
  const invCivil = is_invited_civil === true || is_invited_civil === 1 ? 1 : 0;
  const validStatusCivil = status_civil || 'Pendiente de confirmar';
  const confPlacesCivil = confirmed_places_civil !== undefined
    ? parseInt(confirmed_places_civil, 10)
    : (validStatusCivil === 'Confirmado' ? 1 + compCount : 0);

  // If status is 'No asistirá', table_id cannot be assigned
  const finalTableId = validStatus === 'No asistirá' ? null : (table_id || null);

  db.prepare(`
    INSERT INTO guests (
      id, wedding_id, first_name, last_name, phone, companion_count, priority,
      status, table_id, observations, dietary_requirements, confirmed_places,
      is_invited_principal, is_invited_civil, status_civil, confirmed_places_civil,
      created_at, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, weddingId, first_name.trim(), last_name.trim(), phone.trim(),
    compCount, validPriority, validStatus, finalTableId, observations ? observations.trim() : null,
    dietary_requirements ? dietary_requirements.trim() : null, confPlaces,
    invPrincipal, invCivil, validStatusCivil, confPlacesCivil,
    now, now
  );

  logAudit(weddingId, req.user!.id, req.user!.name, 'AGREGAR_INVITADO', 'GUEST', id, `Alta de invitado ${first_name} ${last_name}`);

  return res.status(201).json({
    message: 'Invitado registrado correctamente.',
    guest: {
      id,
      first_name,
      last_name,
      phone,
      companion_count: compCount,
      priority: validPriority,
      status: validStatus,
      table_id: finalTableId,
      observations,
      dietary_requirements,
      confirmed_places: confPlaces,
      is_invited_principal: invPrincipal,
      is_invited_civil: invCivil,
      status_civil: validStatusCivil,
      confirmed_places_civil: confPlacesCivil
    }
  });
});

// PUT /api/weddings/:weddingId/guests/:guestId - Fast edit / inline status change
router.put('/:weddingId/guests/:guestId', authenticateToken, requireWeddingAccess, (req, res) => {
  const { weddingId, guestId } = req.params;
  const user = req.user!;

  const guest = db.prepare('SELECT * FROM guests WHERE id = ? AND wedding_id = ?').get(guestId, weddingId) as any;
  if (!guest) {
    return res.status(404).json({ error: 'Invitado no encontrado en esta boda.' });
  }

  const {
    first_name, last_name, phone, companion_count, priority,
    status, table_id, observations, dietary_requirements, confirmed_places,
    is_invited_principal, is_invited_civil, status_civil, confirmed_places_civil,
    expected_updated_at
  } = req.body;

  if (expected_updated_at && guest.updated_at !== expected_updated_at) {
    return res.status(409).json({
      error: 'Conflicto de concurrencia: El invitado fue modificado simultáneamente por otro usuario. Recarga la lista para ver el estado actual.',
      current_updated_at: guest.updated_at
    });
  }

  const newStatus = status !== undefined ? status : guest.status;
  const newPriority = priority !== undefined && ['Alta', 'Media', 'Baja'].includes(priority) ? priority : (guest.priority || 'Media');
  let newTableId = table_id !== undefined ? table_id : guest.table_id;

  // RULE: If status changed to 'No asistirá', seats MUST be released (table_id = null)
  if (newStatus === 'No asistirá') {
    newTableId = null;
  }

  const newFirstName = first_name !== undefined ? first_name.trim() : guest.first_name;
  const newLastName = last_name !== undefined ? last_name.trim() : guest.last_name;
  const newPhone = phone !== undefined ? phone.trim() : guest.phone;
  const newCompCount = companion_count !== undefined ? Math.max(0, parseInt(companion_count, 10) || 0) : guest.companion_count;
  const newObs = observations !== undefined ? (observations ? observations.trim() : null) : guest.observations;
  const newDiet = dietary_requirements !== undefined ? (dietary_requirements ? dietary_requirements.trim() : null) : guest.dietary_requirements;
  const compChanged = companion_count !== undefined && newCompCount !== guest.companion_count;
  const newConfirmedPlaces = confirmed_places !== undefined
    ? parseInt(confirmed_places, 10)
    : (newStatus === 'Confirmado' && (compChanged || !guest.confirmed_places || guest.confirmed_places === 0)
        ? (1 + newCompCount)
        : guest.confirmed_places);

  const newInvPrincipal = is_invited_principal !== undefined
    ? (is_invited_principal === false || is_invited_principal === 0 ? 0 : 1)
    : (guest.is_invited_principal !== undefined ? guest.is_invited_principal : 1);
  const newInvCivil = is_invited_civil !== undefined
    ? (is_invited_civil === true || is_invited_civil === 1 ? 1 : 0)
    : (guest.is_invited_civil !== undefined ? guest.is_invited_civil : 0);
  const newStatusCivil = status_civil !== undefined ? status_civil : (guest.status_civil || 'Pendiente de confirmar');
  const newConfPlacesCivil = confirmed_places_civil !== undefined
    ? parseInt(confirmed_places_civil, 10)
    : (newStatusCivil === 'Confirmado' && (compChanged || !guest.confirmed_places_civil || guest.confirmed_places_civil === 0)
        ? (1 + newCompCount)
        : (guest.confirmed_places_civil || 0));

  const now = new Date().toISOString();

  db.prepare(`
    UPDATE guests SET
      first_name = ?, last_name = ?, phone = ?, companion_count = ?,
      priority = ?, status = ?, table_id = ?, observations = ?,
      dietary_requirements = ?, confirmed_places = ?,
      is_invited_principal = ?, is_invited_civil = ?, status_civil = ?, confirmed_places_civil = ?,
      updated_at = ?
    WHERE id = ? AND wedding_id = ?
  `).run(
    newFirstName, newLastName, newPhone, newCompCount,
    newPriority, newStatus, newTableId, newObs,
    newDiet, newConfirmedPlaces,
    newInvPrincipal, newInvCivil, newStatusCivil, newConfPlacesCivil,
    now, guestId, weddingId
  );

  logAudit(weddingId, user.id, user.name, 'ACTUALIZAR_INVITADO', 'GUEST', guestId, `Actualización de ${newFirstName} ${newLastName} (Prioridad: ${newPriority}, Estatus: ${newStatus}, Mesa: ${newTableId || 'Ninguna'})`);

  if (newStatus !== guest.status) {
    const notifId = 'notif_' + Date.now();
    const wedding = db.prepare('SELECT name FROM weddings WHERE id = ?').get(weddingId) as any;
    const weddingName = wedding?.name ? ` en "${wedding.name}"` : '';
    try {
      db.prepare(`
        INSERT INTO notifications (id, wedding_id, user_id, title, message, read, link, created_at, creator_id)
        VALUES (?, ?, NULL, ?, ?, 0, ?, ?, ?)
      `).run(
        notifId, weddingId,
        'Actualización de RSVP',
        `${user.name} actualizó la asistencia de ${newFirstName} ${newLastName} a: "${newStatus}" (${newConfirmedPlaces} pase(s))${weddingName}.`,
        `/weddings/${weddingId}/invitados`,
        now,
        user.id
      );
    } catch {}
  }

  return res.json({
    message: 'Invitado actualizado correctamente.',
    guest: {
      id: guestId,
      first_name: newFirstName,
      last_name: newLastName,
      phone: newPhone,
      companion_count: newCompCount,
      priority: newPriority,
      status: newStatus,
      table_id: newTableId,
      observations: newObs,
      dietary_requirements: newDiet,
      confirmed_places: newConfirmedPlaces,
      is_invited_principal: newInvPrincipal,
      is_invited_civil: newInvCivil,
      status_civil: newStatusCivil,
      confirmed_places_civil: newConfPlacesCivil,
      updated_at: now
    }
  });
});

// DELETE /api/weddings/:weddingId/guests/:guestId - Remove guest
router.delete('/:weddingId/guests/:guestId', authenticateToken, requireWeddingAccess, (req, res) => {
  const { weddingId, guestId } = req.params;
  const guest = db.prepare('SELECT first_name, last_name FROM guests WHERE id = ? AND wedding_id = ?').get(guestId, weddingId) as any;
  if (!guest) {
    return res.status(404).json({ error: 'Invitado no encontrado.' });
  }

  db.prepare('DELETE FROM guests WHERE id = ? AND wedding_id = ?').run(guestId, weddingId);

  logAudit(weddingId, req.user!.id, req.user!.name, 'ELIMINAR_INVITADO', 'GUEST', guestId, `Eliminación de invitado ${guest.first_name} ${guest.last_name}`);

  return res.json({ message: 'Invitado eliminado correctamente.' });
});

// DELETE /api/weddings/:weddingId/guests-all - Vaciar lista completa de invitados (Exclusivo Administrador)
router.delete('/:weddingId/guests-all', authenticateToken, requireWeddingAccess, (req, res) => {
  const { weddingId } = req.params;
  const user = req.user!;

  if (user.role !== 'ADMINISTRADOR') {
    return res.status(403).json({ error: 'Solo los administradores del sistema pueden vaciar la lista de invitados.' });
  }

  const countRow = db.prepare('SELECT COUNT(*) as count FROM guests WHERE wedding_id = ?').get(weddingId) as any;
  const count = countRow?.count || 0;

  db.prepare('DELETE FROM guests WHERE wedding_id = ?').run(weddingId);

  logAudit(weddingId, user.id, user.name, 'VACIAR_LISTA_INVITADOS', 'GUEST', weddingId, `Eliminación total: Se eliminaron ${count} invitados de la lista oficial.`);

  return res.json({
    success: true,
    deletedCount: count,
    message: `Se han eliminado los ${count} invitados de la boda.`
  });
});

// GET /api/weddings/:weddingId/guests/template - Download updated Excel/CSV template
router.get('/:weddingId/guests/template', authenticateToken, requireWeddingAccess, (req, res) => {
  const { weddingId } = req.params;
  const civilCeremony = db.prepare('SELECT date FROM civil_ceremony WHERE wedding_id = ?').get(weddingId) as any;
  const wedding = db.prepare('SELECT wedding_date FROM weddings WHERE id = ?').get(weddingId) as any;
  const isCivilDifferentDay = Boolean(
    civilCeremony?.date &&
    wedding?.wedding_date &&
    civilCeremony.date.trim() !== '' &&
    civilCeremony.date.trim().substring(0, 10) !== wedding.wedding_date.trim().substring(0, 10)
  );

  const templateData = isCivilDifferentDay ? [
    {
      'NOMBRE': 'María José',
      'APELLIDO': 'Fernández Silva',
      'WHATSAPP': '+52 55 1234 5678',
      'ACOMPAÑANTES': 1,
      'EVENTO': 'Ambos',
      'ESTATUS BODA': 'Pendiente de confirmar',
      'ESTATUS CIVIL': 'Pendiente de confirmar',
      'OBSERVACIONES': 'Familia cercana de la novia. Menú vegetariano.'
    },
    {
      'NOMBRE': 'Carlos',
      'APELLIDO': 'Mendoza Lozano',
      'WHATSAPP': '+52 33 9876 5432',
      'ACOMPAÑANTES': 0,
      'EVENTO': 'Principal',
      'ESTATUS BODA': 'Confirmado',
      'ESTATUS CIVIL': 'No asistirá',
      'OBSERVACIONES': 'Viaja desde Guadalajara.'
    }
  ] : [
    {
      'NOMBRE': 'María José',
      'APELLIDO': 'Fernández Silva',
      'WHATSAPP': '+52 55 1234 5678',
      'ACOMPAÑANTES': 1,
      'ESTATUS': 'Pendiente de confirmar',
      'OBSERVACIONES': 'Familia cercana de la novia. Menú vegetariano.'
    },
    {
      'NOMBRE': 'Carlos',
      'APELLIDO': 'Mendoza Lozano',
      'WHATSAPP': '+52 33 9876 5432',
      'ACOMPAÑANTES': 0,
      'ESTATUS': 'Confirmado',
      'OBSERVACIONES': 'Viaja desde Guadalajara.'
    }
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(templateData);
  XLSX.utils.book_append_sheet(wb, ws, 'Plantilla Invitados');

  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  res.setHeader('Content-Disposition', 'attachment; filename="Plantilla_Invitados_LAZO_VLB.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  return res.send(buf);
});

// POST /api/weddings/:weddingId/guests/import - Import guests from Excel/CSV safely
router.post('/:weddingId/guests/import', authenticateToken, requireWeddingAccess, (req, res) => {
  const { weddingId } = req.params;
  const { guests, target_event } = req.body;
  const targetEventNorm = String(target_event || '').toLowerCase().trim();

  if (!Array.isArray(guests) || guests.length === 0) {
    return res.status(400).json({ error: 'No se recibieron filas para importar o el formato es incorrecto.' });
  }

  const validRows: any[] = [];
  const errors: { row: number; error: string; data: any }[] = [];

  guests.forEach((row, index) => {
    const rowNum = index + 2; // considering header as row 1
    // Handle both uppercase headers and lowercase equivalents
    const firstName = (row['NOMBRE'] || row['Nombre'] || row['nombre'] || row['first_name'] || '').toString().trim();
    const lastName = (row['APELLIDO'] || row['Apellido'] || row['apellido'] || row['last_name'] || '').toString().trim();
    const phone = (row['WHATSAPP'] || row['Whatsapp'] || row['whatsapp'] || row['TELEFONO'] || row['Teléfono'] || row['CONTACTO'] || row['Contacto'] || row['phone'] || '').toString().trim();
    const companionsRaw = row['ACOMPAÑANTES'] ?? row['Acompañantes'] ?? row['acompañantes'] ?? row['companion_count'] ?? 0;
    const priorityRaw = (row['PRIORIDAD'] || row['Prioridad'] || row['prioridad'] || row['priority'] || 'Media').toString().trim();
    const statusRaw = (row['ESTATUS'] || row['Estatus'] || row['estatus'] || row['ESTADO'] || row['Estado'] || row['status'] || row['ESTATUS BODA'] || row['Estatus Boda'] || 'Pendiente de confirmar').toString().trim();
    const statusCivilExplicit = (row['ESTATUS CIVIL'] || row['Estatus Civil'] || row['estatus civil'] || row['status_civil'] || '').toString().trim();
    const statusCivilRaw = statusCivilExplicit || (targetEventNorm === 'civil' ? statusRaw : 'Pendiente de confirmar');
    const eventRaw = (row['EVENTO'] || row['Evento'] || row['evento'] || row['EVENTOS'] || row['event'] || '').toString().trim().toLowerCase();
    const tableRaw = (row['MESA'] || row['Mesa'] || row['mesa'] || row['table'] || '').toString().trim();
    const observations = (row['OBSERVACIONES'] || row['Observaciones'] || row['observaciones'] || row['observations'] || '').toString().trim();

    let resolvedFirstName = firstName;
    let resolvedLastName = lastName;

    if (!resolvedFirstName) {
      errors.push({ row: rowNum, error: 'El campo NOMBRE es obligatorio.', data: row });
      return;
    }
    if (!resolvedLastName && resolvedFirstName.includes(' ')) {
      const parts = resolvedFirstName.split(/\s+/);
      resolvedFirstName = parts[0];
      resolvedLastName = parts.slice(1).join(' ');
    }
    const resolvedPhone = phone || '';

    let companions = parseInt(companionsRaw, 10);
    if (isNaN(companions) || companions < 0) {
      companions = 0;
    }

    let priority = 'Media';
    const prioNorm = priorityRaw.toLowerCase();
    if (prioNorm.includes('alt') || prioNorm === '1' || prioNorm === 'a' || prioNorm.includes('vip')) {
      priority = 'Alta';
    } else if (prioNorm.includes('baj') || prioNorm === '3' || prioNorm === 'c') {
      priority = 'Baja';
    }

    let status = 'Pendiente de confirmar';
    const statusNorm = statusRaw.toLowerCase();
    if (statusNorm.includes('confirmad')) {
      status = 'Confirmado';
    } else if (statusNorm.includes('no') || statusNorm.includes('cancel')) {
      status = 'No asistirá';
    }

    let statusCivil = 'Pendiente de confirmar';
    const statusCivilNorm = statusCivilRaw.toLowerCase();
    if (statusCivilNorm.includes('confirmad')) {
      statusCivil = 'Confirmado';
    } else if (statusCivilNorm.includes('no') || statusCivilNorm.includes('cancel')) {
      statusCivil = 'No asistirá';
    }

    let isInvitedPrincipal = targetEventNorm === 'civil' ? 0 : 1;
    let isInvitedCivil = targetEventNorm === 'civil' ? 1 : 0;
    if (eventRaw) {
      if (eventRaw.includes('ambos') || eventRaw.includes('dos') || eventRaw.includes('tod')) {
        isInvitedPrincipal = 1;
        isInvitedCivil = 1;
      } else if (eventRaw.includes('civil') && !eventRaw.includes('principal') && !eventRaw.includes('boda')) {
        isInvitedPrincipal = 0;
        isInvitedCivil = 1;
      } else {
        isInvitedPrincipal = 1;
        isInvitedCivil = 0;
      }
    }

    validRows.push({
      first_name: resolvedFirstName,
      last_name: resolvedLastName,
      phone: resolvedPhone,
      companion_count: companions,
      priority,
      status,
      status_civil: statusCivil,
      is_invited_principal: isInvitedPrincipal,
      is_invited_civil: isInvitedCivil,
      confirmed_places: status === 'Confirmado' ? 1 + companions : 0,
      confirmed_places_civil: statusCivil === 'Confirmado' ? 1 + companions : 0,
      table_name: status === 'No asistirá' ? '' : tableRaw,
      observations: observations || null
    });
  });

  if (validRows.length === 0) {
    return res.status(400).json({
      error: 'Ninguna fila pudo ser validada correctamente.',
      errors
    });
  }

  // Insert valid rows safely inside a transaction
  const now = new Date().toISOString();
  let insertedCount = 0;

  try {
    const existingTables = db.prepare('SELECT id, name FROM tables WHERE wedding_id = ?').all(weddingId) as { id: string; name: string }[];
    const tableMap = new Map<string, string>();
    existingTables.forEach(t => {
      tableMap.set(t.name.trim().toLowerCase(), t.id);
    });

    const insertTableStmt = db.prepare(`
      INSERT INTO tables (id, wedding_id, name, type, capacity, x, y, rotation, created_at, updated_at)
      VALUES (?, ?, ?, 'circular', 10, ?, ?, 0, ?, ?)
    `);

    const insertStmt = db.prepare(`
      INSERT INTO guests (
        id, wedding_id, first_name, last_name, phone, companion_count, priority,
        status, table_id, observations, confirmed_places,
        is_invited_principal, is_invited_civil, status_civil, confirmed_places_civil,
        created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    db.exec('BEGIN TRANSACTION;');
    for (const g of validRows) {
      let resolvedTableId: string | null = null;
      if (g.table_name) {
        const rawName = /^\d+$/.test(g.table_name) ? `Mesa ${g.table_name}` : g.table_name;
        const key = rawName.trim().toLowerCase();
        if (tableMap.has(key)) {
          resolvedTableId = tableMap.get(key)!;
        } else {
          // Only match labeled tables with a clear separator (e.g. "Mesa 1" matches "Mesa 1 - Familia", NEVER "Mesa 10")
          const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const boundaryRegex = new RegExp(`^${escapedKey}(?:\\s*[-–—:|(]|$)`, 'i');
          const partial = existingTables.find(t => boundaryRegex.test(t.name.trim()));
          if (partial) {
            resolvedTableId = partial.id;
            tableMap.set(key, partial.id);
          } else {
            const newTblId = 'tbl_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
            const idx = tableMap.size;
            insertTableStmt.run(newTblId, weddingId, rawName, 160 + (idx % 4) * 170, 220 + Math.floor(idx / 4) * 160, now, now);
            tableMap.set(key, newTblId);
            resolvedTableId = newTblId;
          }
        }
      }

      const id = 'gst_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
      insertStmt.run(
        id, weddingId, g.first_name, g.last_name, g.phone, g.companion_count,
        g.priority || 'Media', g.status, resolvedTableId, g.observations, g.confirmed_places,
        g.is_invited_principal, g.is_invited_civil, g.status_civil, g.confirmed_places_civil,
        now, now
      );
      insertedCount++;
    }
    db.exec('COMMIT;');
  } catch (err: any) {
    db.exec('ROLLBACK;');
    return res.status(500).json({ error: 'Error al persistir la importación: ' + err.message });
  }

  logAudit(weddingId, req.user!.id, req.user!.name, 'IMPORTAR_INVITADOS', 'GUEST', null, `Importación exitosa de ${insertedCount} invitados vía archivo`);

  return res.json({
    message: `Se importaron ${insertedCount} invitados exitosamente.`,
    insertedCount,
    errorsCount: errors.length,
    errors
  });
});

// POST /api/weddings/:weddingId/guests/:guestId/send-whatsapp
// Enviar invitación / confirmación de RSVP por WhatsApp a un invitado individual
// ADMINISTRADOR, COORDINADOR o NOVIOS con Add-on activo
router.post('/:weddingId/guests/:guestId/send-whatsapp', authenticateToken, requireWeddingAccess, requireRole(['ADMINISTRADOR', 'COORDINADOR', 'NOVIOS']), async (req, res) => {
  const { weddingId, guestId } = req.params;

  try {
    const wedding = db.prepare('SELECT * FROM weddings WHERE id = ?').get(weddingId) as any;
    if (wedding?.whatsapp_sending_blocked) {
      return res.status(403).json({ error: 'Los envíos de WhatsApp están bloqueados para esta boda (Modo Seguro activo). Desbloquea los envíos antes de enviar mensajes.' });
    }
    if (req.user?.role === 'NOVIOS') {
      const isVirtual = !wedding?.package_type || wedding.package_type.toLowerCase().includes('virtual') || wedding.package_type.toLowerCase().includes('autónomo');
      const canNovios = wedding?.allow_novios_rsvp !== undefined && wedding?.allow_novios_rsvp !== null ? Boolean(wedding.allow_novios_rsvp) : isVirtual;
      if (!canNovios) {
        return res.status(403).json({ error: 'El envío de confirmaciones RSVP está a cargo de tu coordinadora de Viva la Bride.' });
      }
      if (!wedding?.has_whatsapp_rsvp) {
        return res.status(403).json({ error: 'El servicio de WhatsApp RSVP oficial no está activo para esta boda.' });
      }
    }

    const guest = db.prepare('SELECT * FROM guests WHERE id = ? AND wedding_id = ?').get(guestId, weddingId) as any;
    if (!guest) {
      return res.status(404).json({ error: 'Invitado no encontrado.' });
    }

    const coupleNames = wedding
      ? (wedding.partner_1_name && wedding.partner_2_name
          ? `${wedding.partner_1_name} & ${wedding.partner_2_name}`
          : (wedding.name || 'los novios'))
      : 'los novios';

    const result = await WhatsAppService.sendRsvpInvitation({
      guestName: `${guest.first_name} ${guest.last_name}`.trim(),
      guestPhone: guest.phone,
      companionCount: guest.companion_count || 0,
      coupleNames,
      weddingDate: wedding?.wedding_date || wedding?.date,
      weddingId: weddingId as string,
      guestId: guestId as string
    });

    const now = new Date().toISOString();

    if (result.success) {
      db.prepare(`
        UPDATE guests
        SET whatsapp_status = 'ENVIADO',
            rsvp_step = 'INVITATION_SENT',
            last_whatsapp_sent_at = ?,
            whatsapp_message_id = ?,
            updated_at = ?
        WHERE id = ?
      `).run(now, result.messageId || null, now, guestId);

      logAudit(weddingId, req.user!.id, req.user!.name, 'ENVIAR_WHATSAPP_RSVP', 'GUEST', guestId, `Mensaje de RSVP enviado por WhatsApp a ${guest.first_name} ${guest.last_name}`);

      return res.json({
        success: true,
        message: result.simulated
          ? `Mensaje registrado en Modo Sandbox (Prueba simulada exitosa a ${guest.phone})`
          : `Mensaje oficial enviado exitosamente a ${guest.phone}`,
        simulated: result.simulated,
        whatsapp_status: 'ENVIADO',
        last_whatsapp_sent_at: now
      });
    } else {
      db.prepare(`
        UPDATE guests
        SET whatsapp_status = 'ERROR',
            updated_at = ?
        WHERE id = ?
      `).run(now, guestId);

      return res.status(400).json({
        success: false,
        error: result.error || 'No se pudo enviar el mensaje por WhatsApp'
      });
    }
  } catch (err: any) {
    return res.status(500).json({ error: 'Error del servidor al procesar el envío de WhatsApp: ' + err.message });
  }
});

// POST /api/weddings/:weddingId/guests/send-whatsapp-bulk
// Enviar invitación / confirmación en lote a todos los invitados pendientes o seleccionados
// ADMINISTRADOR, COORDINADOR o NOVIOS con Add-on activo
router.post('/:weddingId/guests/send-whatsapp-bulk', authenticateToken, requireWeddingAccess, requireRole(['ADMINISTRADOR', 'COORDINADOR', 'NOVIOS']), async (req, res) => {
  const { weddingId } = req.params;
  const { guestIds, onlyPending = true } = req.body || {};

  try {
    const wedding = db.prepare('SELECT * FROM weddings WHERE id = ?').get(weddingId) as any;
    if (wedding?.whatsapp_sending_blocked) {
      return res.status(403).json({ error: 'Los envíos de WhatsApp están bloqueados para esta boda (Modo Seguro activo). Desbloquea los envíos antes de enviar mensajes.' });
    }
    if (req.user?.role === 'NOVIOS') {
      const isVirtual = !wedding?.package_type || wedding.package_type.toLowerCase().includes('virtual') || wedding.package_type.toLowerCase().includes('autónomo');
      const canNovios = wedding?.allow_novios_rsvp !== undefined && wedding?.allow_novios_rsvp !== null ? Boolean(wedding.allow_novios_rsvp) : isVirtual;
      if (!canNovios) {
        return res.status(403).json({ error: 'El envío de confirmaciones RSVP está a cargo de tu coordinadora de Viva la Bride.' });
      }
      if (!wedding?.has_whatsapp_rsvp) {
        return res.status(403).json({ error: 'El servicio de WhatsApp RSVP oficial no está activo para esta boda.' });
      }
    }
    let guestsToProcess: any[] = [];
    if (Array.isArray(guestIds) && guestIds.length > 0) {
      const placeholders = guestIds.map(() => '?').join(',');
      guestsToProcess = db.prepare(`SELECT * FROM guests WHERE wedding_id = ? AND id IN (${placeholders})`).all(weddingId, ...guestIds) as any[];
    } else {
      let q = 'SELECT * FROM guests WHERE wedding_id = ?';
      if (onlyPending) {
        q += " AND status = 'Pendiente de confirmar'";
      }
      guestsToProcess = db.prepare(q).all(weddingId) as any[];
    }

    if (guestsToProcess.length === 0) {
      return res.status(400).json({ error: 'No hay invitados para procesar con los filtros seleccionados.' });
    }

    const coupleNames = wedding
      ? (wedding.partner_1_name && wedding.partner_2_name
          ? `${wedding.partner_1_name} & ${wedding.partner_2_name}`
          : (wedding.name || 'los novios'))
      : 'los novios';

    const updateStmt = db.prepare(`
      UPDATE guests
      SET whatsapp_status = ?,
          rsvp_step = ?,
          last_whatsapp_sent_at = ?,
          whatsapp_message_id = ?,
          updated_at = ?
      WHERE id = ?
    `);

    let sentCount = 0;
    let errorCount = 0;
    let isSimulated = false;

    for (const g of guestsToProcess) {
      const result = await WhatsAppService.sendRsvpInvitation({
        guestName: `${g.first_name} ${g.last_name}`.trim(),
        guestPhone: g.phone,
        companionCount: g.companion_count || 0,
        coupleNames,
        weddingDate: wedding?.wedding_date || wedding?.date,
        weddingId: weddingId as string,
        guestId: g.id
      });

      const now = new Date().toISOString();

      if (result.success) {
        sentCount++;
        if (result.simulated) isSimulated = true;
        updateStmt.run('ENVIADO', 'INVITATION_SENT', now, result.messageId || null, now, g.id);
      } else {
        errorCount++;
        updateStmt.run('ERROR', g.rsvp_step || 'NONE', now, null, now, g.id);
      }
    }

    logAudit(weddingId, req.user!.id, req.user!.name, 'ENVIAR_WHATSAPP_RSVP_BULK', 'GUEST', null, `Envío masivo WhatsApp RSVP: ${sentCount} enviados, ${errorCount} errores`);

    return res.json({
      success: true,
      total: guestsToProcess.length,
      sentCount,
      errorCount,
      simulated: isSimulated,
      message: `Proceso completado: ${sentCount} invitaciones enviadas${errorCount > 0 ? `, ${errorCount} con error.` : '.'}`
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Error del servidor en envío masivo: ' + err.message });
  }
});

// POST /api/weddings/:weddingId/guests/:guestId/mark-sent-personal
// Registra que la novia/novios abrieron y enviaron el WhatsApp personal a este invitado
router.post('/:weddingId/guests/:guestId/mark-sent-personal', authenticateToken, requireWeddingAccess, async (req, res) => {
  const { weddingId, guestId } = req.params;
  try {
    const guest = db.prepare('SELECT id, whatsapp_status FROM guests WHERE id = ? AND wedding_id = ?').get(guestId, weddingId) as any;
    if (!guest) {
      return res.status(404).json({ error: 'Invitado no encontrado.' });
    }
    const now = new Date().toISOString();
    db.prepare(`
      UPDATE guests
      SET whatsapp_status = 'ENVIADO',
          last_whatsapp_sent_at = ?,
          rsvp_step = CASE WHEN rsvp_step = 'NONE' OR rsvp_step IS NULL THEN 'INVITATION_SENT' ELSE rsvp_step END,
          updated_at = ?
      WHERE id = ? AND wedding_id = ?
    `).run(now, now, guestId, weddingId);

    return res.json({ success: true, whatsapp_status: 'ENVIADO', last_whatsapp_sent_at: now });
  } catch (err: any) {
    return res.status(500).json({ error: 'Error al actualizar estatus de envío personal: ' + err.message });
  }
});

export default router;
