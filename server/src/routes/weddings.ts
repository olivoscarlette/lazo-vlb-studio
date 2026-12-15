import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { db, generatePartnerInviteCode } from '../db/index.js';
import { authenticateToken, requireRole, requireWeddingAccess, logAudit } from '../middleware/auth.js';

const router = Router();

const INVITATIONS_DIR = path.resolve(process.cwd(), 'data', 'uploads', 'invitations');
if (!fs.existsSync(INVITATIONS_DIR)) {
  fs.mkdirSync(INVITATIONS_DIR, { recursive: true });
}

const invitationStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, INVITATIONS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.pdf';
    const uniqueSuffix = 'invitation_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);
    cb(null, uniqueSuffix + ext);
  }
});

const uploadInvitation = multer({
  storage: invitationStorage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB limit
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten archivos en formato PDF para la invitación formal.'));
    }
  }
});

const FLOORPLANS_DIR = path.resolve(process.cwd(), 'data', 'uploads', 'floorplans');
if (!fs.existsSync(FLOORPLANS_DIR)) {
  fs.mkdirSync(FLOORPLANS_DIR, { recursive: true });
}

const floorPlanStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, FLOORPLANS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.png';
    const uniqueSuffix = 'floorplan_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);
    cb(null, uniqueSuffix + ext);
  }
});

const uploadFloorPlan = multer({
  storage: floorPlanStorage,
  limits: { fileSize: 30 * 1024 * 1024 }, // 30MB limit for high-res architectural blueprints
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'application/pdf'];
    const isAllowedExt = /\.(png|jpe?g|webp|pdf)$/i.test(file.originalname);
    if (allowed.includes(file.mimetype) || isAllowedExt) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten archivos en formato PDF, PNG, JPG o WebP para el plano base.'));
    }
  }
});

const COVERS_DIR = path.resolve(process.cwd(), 'data', 'uploads', 'covers');
if (!fs.existsSync(COVERS_DIR)) {
  fs.mkdirSync(COVERS_DIR, { recursive: true });
}

const coverStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, COVERS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    const uniqueSuffix = 'cover_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);
    cb(null, uniqueSuffix + ext);
  }
});

const uploadCover = multer({
  storage: coverStorage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB limit
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/heic', 'image/heif'];
    const isAllowedExt = /\.(png|jpe?g|webp|heic|heif)$/i.test(file.originalname);
    if (allowed.includes(file.mimetype) || isAllowedExt) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten imágenes (JPG, PNG, WebP o HEIC) para la portada.'));
    }
  }
});

const MOODBOARD_DIR = path.resolve(process.cwd(), 'data', 'uploads', 'moodboard');
if (!fs.existsSync(MOODBOARD_DIR)) {
  fs.mkdirSync(MOODBOARD_DIR, { recursive: true });
}

const moodboardStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, MOODBOARD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    const uniqueSuffix = 'mood_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);
    cb(null, uniqueSuffix + ext);
  }
});

const uploadMoodboard = multer({
  storage: moodboardStorage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/heic', 'image/heif'];
    const isAllowedExt = /\.(png|jpe?g|webp|heic|heif)$/i.test(file.originalname);
    if (allowed.includes(file.mimetype) || isAllowedExt) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten imágenes (JPG, PNG, WebP o HEIC) para el moodboard.'));
    }
  }
});

// GET /api/weddings - General Dashboard list (scoped by role)
router.get('/', authenticateToken, (req, res) => {
  const user = req.user!;

  let weddings: any[] = [];
  if (user.role === 'ADMINISTRADOR') {
    weddings = db.prepare(`
      SELECT w.*,
        (SELECT COALESCE(SUM(1 + g.companion_count), 0) FROM guests g WHERE g.wedding_id = w.id) as total_guests,
        (SELECT COALESCE(SUM(1 + g.companion_count), 0) FROM guests g WHERE g.wedding_id = w.id AND g.status = 'Confirmado') as confirmed_guests,
        (SELECT COALESCE(SUM(1 + g.companion_count), 0) FROM guests g WHERE g.wedding_id = w.id AND g.status = 'Pendiente de confirmar') as pending_guests,
        (SELECT COALESCE(SUM(1 + g.companion_count), 0) FROM guests g WHERE g.wedding_id = w.id AND g.status = 'No asistirá') as declined_guests,
        (SELECT COALESCE(SUM(1 + g.companion_count), 0) FROM guests g WHERE g.wedding_id = w.id AND g.status = 'Confirmado') as total_confirmed_seats,
        (SELECT COUNT(*) FROM tasks t WHERE t.wedding_id = w.id AND t.status != 'Completada') as pending_tasks,
        (SELECT COUNT(*) FROM tasks t WHERE t.wedding_id = w.id) as total_tasks
      FROM weddings w
      ORDER BY w.wedding_date ASC
    `).all();
  } else if (user.role === 'COORDINADOR' || user.role === 'STAFF') {
    weddings = db.prepare(`
      SELECT w.*,
        (SELECT COALESCE(SUM(1 + g.companion_count), 0) FROM guests g WHERE g.wedding_id = w.id) as total_guests,
        (SELECT COALESCE(SUM(1 + g.companion_count), 0) FROM guests g WHERE g.wedding_id = w.id AND g.status = 'Confirmado') as confirmed_guests,
        (SELECT COALESCE(SUM(1 + g.companion_count), 0) FROM guests g WHERE g.wedding_id = w.id AND g.status = 'Pendiente de confirmar') as pending_guests,
        (SELECT COALESCE(SUM(1 + g.companion_count), 0) FROM guests g WHERE g.wedding_id = w.id AND g.status = 'No asistirá') as declined_guests,
        (SELECT COALESCE(SUM(1 + g.companion_count), 0) FROM guests g WHERE g.wedding_id = w.id AND g.status = 'Confirmado') as total_confirmed_seats,
        (SELECT COUNT(*) FROM tasks t WHERE t.wedding_id = w.id AND t.status != 'Completada') as pending_tasks,
        (SELECT COUNT(*) FROM tasks t WHERE t.wedding_id = w.id) as total_tasks
      FROM weddings w
      JOIN wedding_assignments a ON a.wedding_id = w.id
      WHERE a.user_id = ?
      ORDER BY w.wedding_date ASC
    `).all(user.id);
  } else if (user.role === 'NOVIOS') {
    if (!user.wedding_id) {
      return res.status(404).json({ error: 'No tienes una boda asignada.' });
    }
    weddings = db.prepare(`
      SELECT w.*,
        (SELECT COALESCE(SUM(1 + g.companion_count), 0) FROM guests g WHERE g.wedding_id = w.id) as total_guests,
        (SELECT COALESCE(SUM(1 + g.companion_count), 0) FROM guests g WHERE g.wedding_id = w.id AND g.status = 'Confirmado') as confirmed_guests,
        (SELECT COALESCE(SUM(1 + g.companion_count), 0) FROM guests g WHERE g.wedding_id = w.id AND g.status = 'Pendiente de confirmar') as pending_guests,
        (SELECT COALESCE(SUM(1 + g.companion_count), 0) FROM guests g WHERE g.wedding_id = w.id AND g.status = 'No asistirá') as declined_guests,
        (SELECT COALESCE(SUM(1 + g.companion_count), 0) FROM guests g WHERE g.wedding_id = w.id AND g.status = 'Confirmado') as total_confirmed_seats,
        (SELECT COUNT(*) FROM tasks t WHERE t.wedding_id = w.id AND t.status != 'Completada') as pending_tasks,
        (SELECT COUNT(*) FROM tasks t WHERE t.wedding_id = w.id) as total_tasks
      FROM weddings w
      WHERE w.id = ?
    `).all(user.wedding_id);
  }

  // Attach assigned team to each wedding
  for (const w of weddings) {
    w.team = db.prepare(`
      SELECT u.id, u.name, u.role, u.email, u.phone, u.avatar_url, a.assigned_role
      FROM users u
      JOIN wedding_assignments a ON a.user_id = u.id
      WHERE a.wedding_id = ?
    `).all(w.id);
  }

  return res.json({ weddings });
});

// POST /api/weddings/novios-create - Disabled: 1 event per Novios account (extra events activated by Admin)
router.post('/novios-create', authenticateToken, requireRole(['NOVIOS']), (_req, res) => {
  return res.status(403).json({
    error: 'Tu cuenta incluye tu evento principal. Si deseas activar un evento adicional (como Despedida de Soltera), escríbenos y lo activamos por ti.'
  });
});

// POST /api/weddings/:weddingId/partner-code/regenerate - Generate a new unique couple invite code
router.post('/:weddingId/partner-code/regenerate', authenticateToken, requireWeddingAccess, (req, res) => {
  const { weddingId } = req.params;
  let newCode = generatePartnerInviteCode();
  for (let i = 0; i < 6; i++) {
    const clash = db.prepare('SELECT id FROM weddings WHERE UPPER(partner_invite_code) = ?').get(newCode);
    if (!clash) break;
    newCode = generatePartnerInviteCode();
  }
  db.prepare('UPDATE weddings SET partner_invite_code = ?, updated_at = ? WHERE id = ?').run(
    newCode,
    new Date().toISOString(),
    weddingId
  );
  return res.json({ partner_invite_code: newCode });
});

// Legacy handler reference removed below
router.post('/novios-create-legacy-disabled', authenticateToken, requireRole(['ADMINISTRADOR']), (req, res) => {
  const userId = req.user!.id;
  const {
    event_type = 'Boda Completa',
    partner_1_name,
    partner_2_name = '',
    wedding_date,
    reception_venue = ''
  } = req.body || {};

  const p1 = String(partner_1_name || '').trim();
  const cleanEventType = String(event_type || 'Boda Completa').trim();
  const isNonWedding = Boolean(cleanEventType && !cleanEventType.toLowerCase().includes('boda'));
  const p2 = isNonWedding ? '' : String(partner_2_name || '').trim();
  const cleanDate = String(wedding_date || '').trim();
  const cleanVenue = String(reception_venue || '').trim();

  if (!p1 || !cleanDate) {
    return res.status(400).json({ error: 'El nombre y la fecha del evento son obligatorios.' });
  }

  // Count distinct weddings assigned to this NOVIOS user
  const userRow = db.prepare('SELECT wedding_id FROM users WHERE id = ?').get(userId) as any;
  const assignedRows = db.prepare('SELECT wedding_id FROM wedding_assignments WHERE user_id = ?').all(userId) as { wedding_id: string }[];
  const existingIds = new Set<string>(assignedRows.map(r => r.wedding_id));
  if (userRow?.wedding_id) existingIds.add(userRow.wedding_id);

  // Only Planner Virtual accounts can self-create up to 3 events; Coordinación VLB is 1 contracted event
  const primaryId = userRow?.wedding_id || assignedRows[0]?.wedding_id;
  if (primaryId) {
    const primaryWed = db.prepare('SELECT package_type FROM weddings WHERE id = ?').get(primaryId) as any;
    const pkg = String(primaryWed?.package_type || '').toLowerCase();
    const isVirtualAccount = !pkg || pkg.includes('virtual') || pkg.includes('autónomo');
    if (!isVirtualAccount) {
      return res.status(403).json({
        error: 'La creación de hasta 3 eventos está incluida únicamente en el plan Planner Virtual.'
      });
    }
  }

  if (existingIds.size >= 3) {
    return res.status(403).json({
      error: 'Tu cuenta incluye hasta 3 eventos sin costo adicional.'
    });
  }

  // Inherit plan flags from their primary/first existing wedding
  let inheritedLayout2d = 0;
  let inheritedWhatsappRsvp = 0;
  let inheritedPackageType = 'Planner Virtual';
  const firstWeddingId = userRow?.wedding_id || assignedRows[0]?.wedding_id;
  if (firstWeddingId) {
    const baseWedding = db.prepare(
      'SELECT has_layout_2d, has_whatsapp_rsvp, package_type FROM weddings WHERE id = ?'
    ).get(firstWeddingId) as any;
    if (baseWedding) {
      inheritedLayout2d = baseWedding.has_layout_2d ? 1 : 0;
      inheritedWhatsappRsvp = baseWedding.has_whatsapp_rsvp ? 1 : 0;
      inheritedPackageType = baseWedding.package_type || 'Planner Virtual';
    }
  }

  const now = new Date().toISOString();
  const weddingId = `wed_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const displayName = p2 ? `${p1} & ${p2}` : p1;
  const slugBase = displayName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'evento';
  const slug = `${slugBase}-${Math.random().toString(36).slice(2, 6)}`;

  try {
    db.exec('BEGIN');
    db.prepare(`
      INSERT INTO weddings (
        id, name, slug, partner_1_name, partner_2_name, wedding_date,
        reception_venue, estimated_guests, status, package_type, event_type,
        has_whatsapp_rsvp, has_layout_2d, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PLANNING', ?, ?, ?, ?, ?, ?)
    `).run(
      weddingId,
      displayName,
      slug,
      p1,
      p2,
      cleanDate,
      cleanVenue,
      100,
      inheritedPackageType,
      cleanEventType,
      inheritedWhatsappRsvp,
      inheritedLayout2d,
      now,
      now
    );

    db.prepare(`
      INSERT OR IGNORE INTO wedding_assignments (id, wedding_id, user_id, assigned_role, created_at)
      VALUES (?, ?, ?, 'NOVIOS', ?)
    `).run(`wa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, weddingId, userId, now);

    db.exec('COMMIT');

    const created = db.prepare('SELECT * FROM weddings WHERE id = ?').get(weddingId);
    return res.status(201).json({ wedding: created });
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    console.error('Error creating novios event:', err);
    return res.status(500).json({ error: 'No se pudo crear el evento. Intenta nuevamente.' });
  }
});

// POST /api/weddings - Admin only: Create Wedding
router.post('/', authenticateToken, requireRole(['ADMINISTRADOR']), (req, res) => {
  const {
    name,
    partner_1_name,
    partner_2_name,
    wedding_date,
    ceremony_time,
    reception_time,
    ceremony_venue,
    reception_venue,
    estimated_guests,
    notes,
    package_type,
    event_type = 'Boda Completa',
    has_whatsapp_rsvp = 0,
    has_layout_2d = 0,
    allow_novios_rsvp = null,
    populate_checklist = true
  } = req.body;

  if (!name || !wedding_date) {
    return res.status(400).json({ error: 'El nombre del evento y la fecha son obligatorios.' });
  }

  const p1 = (partner_1_name || '').trim();
  const p2 = (partner_2_name || '').trim();

  const id = 'wed_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') + '-' + Date.now().toString().slice(-4);
  const now = new Date().toISOString();

  // Generate a unique LAZO-XXXX partner invite code immediately on wedding creation
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let partnerInviteCode = '';
  for (let attempt = 0; attempt < 15; attempt++) {
    let suffix = '';
    for (let i = 0; i < 4; i++) suffix += chars[Math.floor(Math.random() * chars.length)];
    const candidate = `LAZO-${suffix}`;
    const exists = db.prepare('SELECT id FROM weddings WHERE partner_invite_code = ?').get(candidate);
    if (!exists) {
      partnerInviteCode = candidate;
      break;
    }
  }
  if (!partnerInviteCode) {
    partnerInviteCode = `LAZO-${id.slice(-4).toUpperCase()}`;
  }

  db.prepare(`
    INSERT INTO weddings (
      id, name, slug, partner_1_name, partner_2_name, wedding_date,
      ceremony_time, reception_time, ceremony_venue, reception_venue,
      estimated_guests, status, notes, package_type, event_type,
      has_whatsapp_rsvp, has_layout_2d, allow_novios_rsvp, partner_invite_code, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PLANNING', ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, name, slug, p1, p2, wedding_date,
    ceremony_time || null, reception_time || null, ceremony_venue || null, reception_venue || null,
    estimated_guests ? parseInt(estimated_guests, 10) : 0, notes || null, package_type || 'Integral', event_type || 'Boda Completa',
    has_whatsapp_rsvp ? 1 : 0, has_layout_2d ? 1 : 0,
    allow_novios_rsvp !== null && allow_novios_rsvp !== undefined ? (allow_novios_rsvp ? 1 : 0) : null,
    partnerInviteCode,
    now, now
  );

  // Automatically assign the admin who created it
  db.prepare(`
    INSERT INTO wedding_assignments (id, wedding_id, user_id, assigned_role, created_at)
    VALUES (?, ?, ?, 'ADMINISTRADOR', ?)
  `).run('asg_' + Date.now(), id, req.user!.id, now);

  // Read VLB Master Templates from catalogs to pre-populate new wedding
  let initialCivilReqs: any[] = [];
  let initialReligiousReqs: any[] = [];
  try {
    const civilCatalog = db.prepare('SELECT values_json FROM catalogs WHERE key = ?').get('master_civil_requirements') as any;
    if (civilCatalog) {
      const titles: string[] = JSON.parse(civilCatalog.values_json);
      initialCivilReqs = titles.map((t, idx) => ({ id: `req_civ_${id}_${idx}`, title: t, completed: false }));
    }
    const relCatalog = db.prepare('SELECT values_json FROM catalogs WHERE key = ?').get('master_religious_requirements') as any;
    if (relCatalog) {
      const titles: string[] = JSON.parse(relCatalog.values_json);
      initialReligiousReqs = titles.map((t, idx) => ({ id: `req_rel_${id}_${idx}`, title: t, completed: false }));
    }
  } catch {}

  // Initialize civil and religious records with VLB templates
  db.prepare(`
    INSERT INTO civil_ceremony (id, wedding_id, date, time, location, juez_oficial, witnesses, requirements_status, notes, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('civ_' + id, id, wedding_date, null, null, null, JSON.stringify([]), JSON.stringify(initialCivilReqs), null, now);

  db.prepare(`
    INSERT INTO religious_ceremony (id, wedding_id, date, time, temple_name, officiant, music_notes, readings_notes, requirements_status, notes, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('rel_' + id, id, wedding_date, null, null, null, JSON.stringify([]), JSON.stringify([]), JSON.stringify(initialReligiousReqs), null, now);

  // Auto-populate wedding checklist from master_checklist catalog only if populate_checklist is not false
  if (populate_checklist !== false && populate_checklist !== 'false') {
    try {
      const checklistCatalog = db.prepare('SELECT values_json FROM catalogs WHERE key = ?').get('master_checklist') as any;
      if (checklistCatalog) {
        const masterTasks: any[] = JSON.parse(checklistCatalog.values_json);
        const eventTypeTarget = (event_type || 'Boda Completa').toLowerCase();
        const relevantTasks = masterTasks.filter((mt: any) => {
          const et = (mt.event_type || 'Boda Completa').toLowerCase();
          if (eventTypeTarget.includes('despedida')) return et.includes('despedida');
          if (eventTypeTarget.includes('baby')) return et.includes('baby');
          if (eventTypeTarget.includes('civil')) return et.includes('civil');
          if (eventTypeTarget.includes('xv') || eventTypeTarget.includes('quince')) return et.includes('xv') || et.includes('quince');
          if (eventTypeTarget.includes('otro')) return et.includes('otro');
          return !et.includes('despedida') && !et.includes('baby') && !et.includes('civil') && !et.includes('xv') && !et.includes('quince') && !et.includes('otro');
        });
        const tasksToInsert = relevantTasks.length > 0 ? relevantTasks : masterTasks.filter((mt: any) => !mt.event_type || mt.event_type === 'Boda Completa');

        const insertTask = db.prepare(`
          INSERT INTO tasks (id, wedding_id, title, category, responsible, due_date, priority, status, notes, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'Pendiente', ?, ?, ?)
        `);
        tasksToInsert.forEach((mt: any, idx: number) => {
          insertTask.run(
            `tsk_${id}_${idx}_${Date.now()}`,
            id,
            mt.title,
            mt.category || 'Checklist General',
            mt.responsible || 'Lazo Studio',
            null,
            mt.priority || 'Media',
            mt.notes || '',
            now,
            now
          );
        });
      }
    } catch {}
  }

  logAudit(id, req.user!.id, req.user!.name, 'CREAR_BODA', 'WEDDING', id, `Creación de la boda ${name}`);

  return res.status(201).json({
    message: 'Boda creada exitosamente.',
    wedding: { id, name, slug, wedding_date }
  });
});

// GET /api/weddings/:weddingId - Single wedding workspace details (isolated!)
router.get('/:weddingId', authenticateToken, requireWeddingAccess, (req, res) => {
  const { weddingId } = req.params;

  const wedding = db.prepare('SELECT * FROM weddings WHERE id = ?').get(weddingId) as any;
  if (!wedding) {
    return res.status(404).json({ error: 'Boda no encontrada.' });
  }

  // Assigned team
  const team = db.prepare(`
    SELECT u.id, u.name, u.role, u.email, u.phone, u.avatar_url, a.assigned_role
    FROM users u
    JOIN wedding_assignments a ON a.user_id = u.id
    WHERE a.wedding_id = ?
  `).all(weddingId);

  // Core stats
  const guestStats = db.prepare(`
    SELECT
      COUNT(*) as total_guests,
      SUM(CASE WHEN status = 'Confirmado' THEN 1 ELSE 0 END) as confirmed_count,
      SUM(CASE WHEN status = 'Pendiente de confirmar' THEN 1 ELSE 0 END) as pending_count,
      SUM(CASE WHEN status = 'No asistirá' THEN 1 ELSE 0 END) as declined_count,
      COALESCE(SUM(CASE WHEN status = 'Confirmado' THEN 1 + companion_count ELSE 0 END), 0) as confirmed_total_seats,
      COALESCE(SUM(1 + companion_count), 0) as total_seats_potential
    FROM guests WHERE wedding_id = ?
  `).get(weddingId) as any;

  // Financial stats (Costo real, pagado, restante - NO estimated budget!)
  const financeStats = db.prepare(`
    SELECT
      COALESCE(SUM(costo_real), 0) as total_costo_real
    FROM vendors WHERE wedding_id = ?
  `).get(weddingId) as any;

  const paidStats = db.prepare(`
    SELECT
      COALESCE(SUM(amount), 0) as total_pagado
    FROM payments WHERE wedding_id = ?
  `).get(weddingId) as any;

  const totalCostoReal = financeStats?.total_costo_real || 0;
  const totalPagado = paidStats?.total_pagado || 0;
  const totalRestante = Math.max(0, totalCostoReal - totalPagado);

  const vendorCategories = db.prepare(`
    SELECT 
      COALESCE(NULLIF(TRIM(v.type), ''), 'Otros') as category,
      COALESCE(SUM(v.costo_real), 0) as total_costo,
      COALESCE((
        SELECT SUM(p.amount) 
        FROM payments p 
        WHERE p.wedding_id = ? AND p.vendor_id IN (
          SELECT v2.id FROM vendors v2 WHERE v2.wedding_id = ? AND COALESCE(NULLIF(TRIM(v2.type), ''), 'Otros') = COALESCE(NULLIF(TRIM(v.type), ''), 'Otros')
        )
      ), 0) as total_pagado,
      COUNT(v.id) as vendor_count
    FROM vendors v
    WHERE v.wedding_id = ?
    GROUP BY COALESCE(NULLIF(TRIM(v.type), ''), 'Otros')
    ORDER BY total_costo DESC
  `).all(weddingId, weddingId, weddingId) as any[];

  const civilCeremony = db.prepare(`
    SELECT date, time, location, juez_oficial
    FROM civil_ceremony WHERE wedding_id = ?
  `).get(weddingId) as any;

  const religiousCeremony = db.prepare(`
    SELECT date, time, temple_name, officiant
    FROM religious_ceremony WHERE wedding_id = ?
  `).get(weddingId) as any;

  return res.json({
    wedding: {
      ...wedding,
      team,
      civil_ceremony: civilCeremony || null,
      religious_ceremony: religiousCeremony || null,
      stats: {
        guests: guestStats,
        finance: {
          costo_real: totalCostoReal,
          monto_pagado: totalPagado,
          restante: totalRestante,
          categories: vendorCategories
        }
      }
    }
  });
});

// PUT /api/weddings/:weddingId - Update wedding info
router.put('/:weddingId', authenticateToken, requireWeddingAccess, (req, res) => {
  const { weddingId } = req.params;
  const user = req.user!;

  if (user.role === 'STAFF') {
    return res.status(403).json({ error: 'El staff no tiene permisos para modificar la configuración de la boda.' });
  }

  const {
    name, partner_1_name, partner_2_name, wedding_date,
    ceremony_time, reception_time, ceremony_venue, reception_venue,
    estimated_guests, status, notes, package_type, floor_plan_url,
    invitation_type, invitation_url, invitation_pdf_url, invitation_pdf_filename,
    dress_code, no_children, event_type,
    has_whatsapp_rsvp, has_layout_2d, whatsapp_sending_blocked,
    allow_novios_rsvp, whatsapp_group_url,
    expected_updated_at
  } = req.body;

  const wedding = db.prepare('SELECT * FROM weddings WHERE id = ?').get(weddingId) as any;
  if (!wedding) {
    return res.status(404).json({ error: 'Boda no encontrada.' });
  }

  if (expected_updated_at && wedding.updated_at !== expected_updated_at) {
    return res.status(409).json({
      error: 'Conflicto de concurrencia: La información de la boda fue modificada por otro usuario. Recarga la página para ver los últimos cambios.',
      current_updated_at: wedding.updated_at
    });
  }

  const now = new Date().toISOString();
  const isStaffAdmin = user.role === 'ADMINISTRADOR' || user.role === 'COORDINADOR';

  db.prepare(`
    UPDATE weddings SET
      name = ?, partner_1_name = ?, partner_2_name = ?, wedding_date = ?,
      ceremony_time = ?, reception_time = ?, ceremony_venue = ?, reception_venue = ?,
      estimated_guests = ?, status = ?, notes = ?, package_type = ?, floor_plan_url = ?,
      invitation_type = ?, invitation_url = ?, invitation_pdf_url = ?, invitation_pdf_filename = ?,
      dress_code = ?, no_children = ?, event_type = ?,
      has_whatsapp_rsvp = ?, has_layout_2d = ?, whatsapp_sending_blocked = ?, allow_novios_rsvp = ?, whatsapp_group_url = ?, updated_at = ?
    WHERE id = ?
  `).run(
    name || wedding.name,
    partner_1_name !== undefined ? partner_1_name : wedding.partner_1_name,
    partner_2_name !== undefined ? partner_2_name : wedding.partner_2_name,
    wedding_date || wedding.wedding_date,
    ceremony_time ?? wedding.ceremony_time,
    reception_time ?? wedding.reception_time,
    ceremony_venue ?? wedding.ceremony_venue,
    reception_venue ?? wedding.reception_venue,
    estimated_guests !== undefined ? parseInt(estimated_guests, 10) : wedding.estimated_guests,
    isStaffAdmin && status ? status : wedding.status,
    notes ?? wedding.notes,
    isStaffAdmin && package_type ? package_type : wedding.package_type,
    floor_plan_url !== undefined ? floor_plan_url : wedding.floor_plan_url,
    invitation_type !== undefined ? invitation_type : (wedding.invitation_type || 'LINK'),
    invitation_url !== undefined ? invitation_url : wedding.invitation_url,
    invitation_pdf_url !== undefined ? invitation_pdf_url : wedding.invitation_pdf_url,
    invitation_pdf_filename !== undefined ? invitation_pdf_filename : wedding.invitation_pdf_filename,
    dress_code !== undefined ? dress_code : wedding.dress_code,
    no_children !== undefined ? (no_children ? 1 : 0) : (wedding.no_children || 0),
    isStaffAdmin && event_type !== undefined ? event_type : (wedding.event_type || 'Boda Completa'),
    isStaffAdmin && has_whatsapp_rsvp !== undefined ? (has_whatsapp_rsvp ? 1 : 0) : (wedding.has_whatsapp_rsvp || 0),
    isStaffAdmin && has_layout_2d !== undefined ? (has_layout_2d ? 1 : 0) : (wedding.has_layout_2d || 0),
    isStaffAdmin && whatsapp_sending_blocked !== undefined ? (whatsapp_sending_blocked ? 1 : 0) : (wedding.whatsapp_sending_blocked || 0),
    isStaffAdmin && allow_novios_rsvp !== undefined
      ? (allow_novios_rsvp === null ? null : (allow_novios_rsvp ? 1 : 0))
      : (wedding.allow_novios_rsvp ?? null),
    isStaffAdmin && whatsapp_group_url !== undefined ? (String(whatsapp_group_url || '').trim() || null) : (wedding.whatsapp_group_url || null),
    now,
    weddingId
  );

  logAudit(weddingId, user.id, user.name, 'ACTUALIZAR_BODA', 'WEDDING', weddingId, `Actualización de datos operativos de la boda`);

  const updatedWedding = db.prepare('SELECT * FROM weddings WHERE id = ?').get(weddingId) as any;
  return res.json({ message: 'Boda actualizada correctamente.', updated_at: now, wedding: updatedWedding });
});

// PUT /api/weddings/:weddingId/whatsapp-lock - Bloquear o desbloquear envíos de WhatsApp y recordatorios (Modo Seguro)
router.put('/:weddingId/whatsapp-lock', authenticateToken, requireWeddingAccess, (req, res) => {
  const { weddingId } = req.params;
  const { blocked } = req.body;
  const user = req.user!;
  
  if (user.role !== 'ADMINISTRADOR' && user.role !== 'COORDINADOR') {
    return res.status(403).json({ error: 'Solo administradores o coordinadores pueden cambiar el bloqueo de envíos.' });
  }

  const wedding = db.prepare('SELECT id, name FROM weddings WHERE id = ?').get(weddingId) as any;
  if (!wedding) {
    return res.status(404).json({ error: 'Boda no encontrada.' });
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE weddings SET whatsapp_sending_blocked = ?, updated_at = ? WHERE id = ?').run(
    blocked ? 1 : 0,
    now,
    weddingId
  );

  const actionMsg = blocked
    ? 'Envíos de WhatsApp y recordatorios automáticos bloqueados (Modo Seguro activado)'
    : 'Envíos de WhatsApp y recordatorios automáticos desbloqueados';

  logAudit(weddingId, user.id, user.name, blocked ? 'BLOQUEAR_WHATSAPP' : 'DESBLOQUEAR_WHATSAPP', 'WEDDING', weddingId, actionMsg);

  const updatedWedding = db.prepare('SELECT * FROM weddings WHERE id = ?').get(weddingId) as any;
  return res.json({
    success: true,
    whatsapp_sending_blocked: Boolean(blocked),
    message: actionMsg,
    wedding: updatedWedding
  });
});

// POST /api/weddings/:weddingId/invitation-file - Subir archivo PDF de la invitación
router.post('/:weddingId/invitation-file', authenticateToken, requireWeddingAccess, (req, res, next) => {
  uploadInvitation.single('invitation_file')(req, res, err => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Error al subir archivo de invitación.' });
    }
    next();
  });
}, (req, res) => {
  const { weddingId } = req.params;
  const user = req.user!;
  const file = req.file;

  if (!file) {
    return res.status(400).json({ error: 'Debes seleccionar un archivo PDF para la invitación.' });
  }

  const now = new Date().toISOString();
  const pdfUrl = `/uploads/invitations/${file.filename}`;
  const originalFilename = file.originalname;

  db.prepare(`
    UPDATE weddings
    SET invitation_type = 'PDF',
        invitation_pdf_url = ?,
        invitation_pdf_filename = ?,
        updated_at = ?
    WHERE id = ?
  `).run(pdfUrl, originalFilename, now, weddingId);

  logAudit(weddingId, user.id, user.name, 'SUBIR_INVITACION_PDF', 'WEDDING', weddingId, `Invitación formal en PDF subida: ${originalFilename}`);

  const updated = db.prepare('SELECT * FROM weddings WHERE id = ?').get(weddingId) as any;
  return res.json({
    success: true,
    message: 'Invitación en PDF guardada exitosamente.',
    invitation_type: 'PDF',
    invitation_pdf_url: pdfUrl,
    invitation_pdf_filename: originalFilename,
    wedding: updated
  });
});

// DELETE /api/weddings/:weddingId/invitation-file - Eliminar archivo PDF de la invitación
router.delete('/:weddingId/invitation-file', authenticateToken, requireWeddingAccess, (req, res) => {
  const { weddingId } = req.params;
  const user = req.user!;

  const wedding = db.prepare('SELECT invitation_pdf_url FROM weddings WHERE id = ?').get(weddingId) as any;
  if (wedding?.invitation_pdf_url) {
    try {
      const filePath = path.resolve(process.cwd(), 'data', wedding.invitation_pdf_url.replace(/^\//, ''));
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch (e) {
      console.warn('Error deleting old invitation file:', e);
    }
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE weddings
    SET invitation_type = 'LINK',
        invitation_pdf_url = NULL,
        invitation_pdf_filename = NULL,
        updated_at = ?
    WHERE id = ?
  `).run(now, weddingId);

  logAudit(weddingId, user.id, user.name, 'ELIMINAR_INVITACION_PDF', 'WEDDING', weddingId, `Invitación en PDF eliminada`);

  return res.json({ success: true, message: 'Invitación en PDF eliminada.' });
});

// POST /api/weddings/:weddingId/floor-plan-file - Subir plano base del lugar (PDF o Imagen)
router.post('/:weddingId/floor-plan-file', authenticateToken, requireWeddingAccess, (req, res, next) => {
  uploadFloorPlan.single('floor_plan_file')(req, res, err => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Error al subir archivo del plano base.' });
    }
    next();
  });
}, (req, res) => {
  const { weddingId } = req.params;
  const user = req.user!;
  const file = req.file;

  if (!file) {
    return res.status(400).json({ error: 'Debes seleccionar un archivo PDF o imagen para el plano base.' });
  }

  const now = new Date().toISOString();
  const floorPlanUrl = `/uploads/floorplans/${file.filename}`;
  const originalFilename = file.originalname;
  const isCivil = String(req.body?.event_type || req.query?.event_type || '').toLowerCase() === 'civil';
  const isSlot2 = String(req.body?.slot || req.query?.slot || '') === '2';

  if (isCivil || isSlot2) {
    const label = isCivil
      ? `Plano base Boda Civil${isSlot2 ? ' (Espacio 2)' : ''} subido: ${originalFilename}`
      : `Plano base (Espacio 2) subido: ${originalFilename}`;
    logAudit(weddingId, user.id, user.name, 'SUBIR_PLANO_BASE', 'WEDDING', weddingId, label);
    return res.json({
      success: true,
      message: 'Plano base guardado exitosamente.',
      floor_plan_url: floorPlanUrl,
      floor_plan_filename: originalFilename
    });
  }

  // Remove old file if it was a local uploaded floor plan
  const existing = db.prepare('SELECT floor_plan_url FROM weddings WHERE id = ?').get(weddingId) as any;
  if (existing?.floor_plan_url && existing.floor_plan_url.startsWith('/uploads/floorplans/')) {
    try {
      const oldPath = path.resolve(process.cwd(), 'data', existing.floor_plan_url.replace(/^\//, ''));
      if (fs.existsSync(oldPath)) {
        fs.unlinkSync(oldPath);
      }
    } catch (e) {
      console.warn('Error deleting old floor plan file:', e);
    }
  }

  db.prepare(`
    UPDATE weddings
    SET floor_plan_url = ?,
        updated_at = ?
    WHERE id = ?
  `).run(floorPlanUrl, now, weddingId);

  logAudit(weddingId, user.id, user.name, 'SUBIR_PLANO_BASE', 'WEDDING', weddingId, `Plano base del lugar subido: ${originalFilename}`);

  const updated = db.prepare('SELECT * FROM weddings WHERE id = ?').get(weddingId) as any;
  return res.json({
    success: true,
    message: 'Plano base guardado exitosamente.',
    floor_plan_url: floorPlanUrl,
    floor_plan_filename: originalFilename,
    wedding: updated
  });
});

// DELETE /api/weddings/:weddingId/floor-plan-file - Remover plano base
router.delete('/:weddingId/floor-plan-file', authenticateToken, requireWeddingAccess, (req, res) => {
  const { weddingId } = req.params;
  const user = req.user!;
  const isCivil = String(req.query?.event_type || req.body?.event_type || '').toLowerCase() === 'civil';
  const isSlot2 = String(req.query?.slot || req.body?.slot || '') === '2';

  if (isCivil || isSlot2) {
    logAudit(weddingId, user.id, user.name, 'ELIMINAR_PLANO_BASE', 'WEDDING', weddingId, `Plano base${isCivil ? ' Boda Civil' : ''}${isSlot2 ? ' (Espacio 2)' : ''} removido`);
    return res.json({ success: true, message: 'Plano base removido.' });
  }

  const existing = db.prepare('SELECT floor_plan_url FROM weddings WHERE id = ?').get(weddingId) as any;
  if (existing?.floor_plan_url && existing.floor_plan_url.startsWith('/uploads/floorplans/')) {
    try {
      const oldPath = path.resolve(process.cwd(), 'data', existing.floor_plan_url.replace(/^\//, ''));
      if (fs.existsSync(oldPath)) {
        fs.unlinkSync(oldPath);
      }
    } catch (e) {
      console.warn('Error deleting floor plan file:', e);
    }
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE weddings
    SET floor_plan_url = NULL,
        updated_at = ?
    WHERE id = ?
  `).run(now, weddingId);

  logAudit(weddingId, user.id, user.name, 'ELIMINAR_PLANO_BASE', 'WEDDING', weddingId, `Plano base removido`);

  const updated = db.prepare('SELECT * FROM weddings WHERE id = ?').get(weddingId) as any;
  return res.json({
    success: true,
    message: 'Plano base removido exitosamente.',
    wedding: updated
  });
});

// POST /api/weddings/:weddingId/team - Assign team member
router.post('/:weddingId/team', authenticateToken, requireRole(['ADMINISTRADOR']), (req, res) => {
  const { weddingId } = req.params;
  const { user_id, assigned_role } = req.body;

  if (!user_id || !assigned_role) {
    return res.status(400).json({ error: 'Usuario y rol son requeridos.' });
  }

  const existing = db.prepare('SELECT id FROM wedding_assignments WHERE wedding_id = ? AND user_id = ?').get(weddingId, user_id);
  if (existing) {
    return res.status(409).json({ error: 'El usuario ya está asignado a esta boda.' });
  }

  const id = 'asg_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO wedding_assignments (id, wedding_id, user_id, assigned_role, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, weddingId, user_id, assigned_role, now);

  logAudit(weddingId, req.user!.id, req.user!.name, 'ASIGNAR_EQUIPO', 'ASSIGNMENT', id, `Asignación de usuario ${user_id} como ${assigned_role}`);

  return res.status(201).json({ message: 'Miembro asignado exitosamente al equipo de la boda.' });
});

// PUT /api/weddings/:weddingId/team/:userId - Update assigned team member role & details
router.put('/:weddingId/team/:userId', authenticateToken, requireRole(['ADMINISTRADOR']), (req, res) => {
  const { weddingId, userId } = req.params;
  const { assigned_role, name, email, phone } = req.body;
  const now = new Date().toISOString();

  if (assigned_role) {
    db.prepare(`UPDATE wedding_assignments SET assigned_role = ? WHERE wedding_id = ? AND user_id = ?`).run(assigned_role, weddingId, userId);
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
  if (user && (name || email || phone !== undefined)) {
    db.prepare(`UPDATE users SET name = ?, email = ?, phone = ?, updated_at = ? WHERE id = ?`).run(
      name ? name.trim() : user.name,
      email ? email.toLowerCase().trim() : user.email,
      phone !== undefined ? phone : user.phone,
      now,
      userId
    );
  }

  logAudit(weddingId, req.user!.id, req.user!.name, 'EDITAR_EQUIPO', 'ASSIGNMENT', userId, `Actualización de miembro de equipo ${name || userId}`);
  return res.json({ message: 'Miembro del equipo actualizado correctamente.' });
});

// DELETE /api/weddings/:weddingId/team/:userId - Unassign team member
router.delete('/:weddingId/team/:userId', authenticateToken, requireRole(['ADMINISTRADOR']), (req, res) => {
  const { weddingId, userId } = req.params;

  db.prepare(`DELETE FROM wedding_assignments WHERE wedding_id = ? AND user_id = ?`).run(weddingId, userId);

  logAudit(weddingId, req.user!.id, req.user!.name, 'DESASIGNAR_EQUIPO', 'ASSIGNMENT', userId, `Remoción de usuario ${userId} del equipo`);

  return res.json({ message: 'Usuario removido del equipo de la boda.' });
});

// DELETE /api/weddings/:weddingId - Delete wedding (Admin only)
router.delete('/:weddingId', authenticateToken, requireRole(['ADMINISTRADOR']), (req, res) => {
  const { weddingId } = req.params;
  const wedding = db.prepare('SELECT * FROM weddings WHERE id = ?').get(weddingId) as any;
  if (!wedding) {
    return res.status(404).json({ error: 'Boda no encontrada.' });
  }
  db.prepare('DELETE FROM weddings WHERE id = ?').run(weddingId);
  logAudit(null, req.user!.id, req.user!.name, 'ELIMINAR_BODA', 'WEDDING', weddingId, `Eliminación de la boda ${wedding.name}`);
  return res.json({ message: 'Boda eliminada correctamente.' });
});

// POST /api/weddings/:weddingId/cover-photo - Subir foto de portada personalizada
router.post('/:weddingId/cover-photo', authenticateToken, requireWeddingAccess, uploadCover.single('cover_photo'), (req, res) => {
  const { weddingId } = req.params;
  const file = req.file;

  if (!file) {
    return res.status(400).json({ error: 'No se subió ningún archivo de imagen.' });
  }

  const coverUrl = `/uploads/covers/${file.filename}`;

  db.prepare(`
    UPDATE weddings
    SET cover_photo_url = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(coverUrl, weddingId);

  // Keep novios_studio_json.profile.coverPhoto in sync with cover_photo_url
  try {
    const row = db.prepare('SELECT novios_studio_json FROM weddings WHERE id = ?').get(weddingId) as any;
    if (row?.novios_studio_json) {
      const parsed = JSON.parse(row.novios_studio_json);
      if (parsed && typeof parsed === 'object') {
        parsed.profile = { ...(parsed.profile || {}), coverPhoto: coverUrl };
        db.prepare('UPDATE weddings SET novios_studio_json = ? WHERE id = ?').run(JSON.stringify(parsed), weddingId);
      }
    }
  } catch {}

  logAudit(weddingId, req.user!.id, req.user!.name, 'ACTUALIZAR_PORTADA', 'WEDDING', weddingId, 'Actualización de foto de portada de la boda');

  return res.json({ success: true, cover_photo_url: coverUrl });
});

// DELETE /api/weddings/:weddingId/cover-photo - Restablecer foto de portada predeterminada
router.delete('/:weddingId/cover-photo', authenticateToken, requireWeddingAccess, (req, res) => {
  const { weddingId } = req.params;

  db.prepare(`
    UPDATE weddings
    SET cover_photo_url = NULL, cover_photo_position = 'center 50%', updated_at = datetime('now')
    WHERE id = ?
  `).run(weddingId);

  try {
    const row = db.prepare('SELECT novios_studio_json FROM weddings WHERE id = ?').get(weddingId) as any;
    if (row?.novios_studio_json) {
      const parsed = JSON.parse(row.novios_studio_json);
      if (parsed && typeof parsed === 'object' && parsed.profile) {
        delete parsed.profile.coverPhoto;
        db.prepare('UPDATE weddings SET novios_studio_json = ? WHERE id = ?').run(JSON.stringify(parsed), weddingId);
      }
    }
  } catch {}

  logAudit(weddingId, req.user!.id, req.user!.name, 'ELIMINAR_PORTADA', 'WEDDING', weddingId, 'Restablecimiento de foto de portada predeterminada');

  return res.json({ success: true });
});

// PUT /api/weddings/:weddingId/cover-position - Guardar encuadre / posición de la foto de portada
router.put('/:weddingId/cover-position', authenticateToken, requireWeddingAccess, (req, res) => {
  const { weddingId } = req.params;
  const { cover_photo_position } = req.body;

  if (!cover_photo_position) {
    return res.status(400).json({ error: 'Posición de encuadre requerida.' });
  }

  db.prepare(`
    UPDATE weddings
    SET cover_photo_position = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(cover_photo_position, weddingId);

  logAudit(weddingId, req.user!.id, req.user!.name, 'ACTUALIZAR_ENCUADRE_PORTADA', 'WEDDING', weddingId, `Ajuste de encuadre a ${cover_photo_position}`);

  return res.json({ success: true, cover_photo_position });
});

// POST /api/weddings/:weddingId/moodboard-photo - Subir foto de inspiración al moodboard (sin límite de cantidad)
router.post('/:weddingId/moodboard-photo', authenticateToken, requireWeddingAccess, uploadMoodboard.single('mood_photo'), (req, res) => {
  const { weddingId } = req.params;
  const file = req.file;
  if (!file) {
    return res.status(400).json({ error: 'No se recibió ninguna imagen.' });
  }
  const photoUrl = `/uploads/moodboard/${file.filename}`;
  if (req.user) {
    logAudit(weddingId, req.user.id, req.user.name, 'CREAR_FOTO_MOODBOARD', 'MOODBOARD', weddingId, 'Subió una nueva foto de inspiración al Moodboard');
  }
  return res.json({ success: true, photo_url: photoUrl });
});

// GET /api/weddings/:weddingId/novios-studio - Cargar estado completo de Nuevo Lazo + hidratación real desde DB
router.get('/:weddingId/novios-studio', authenticateToken, requireWeddingAccess, (req, res) => {
  const { weddingId } = req.params;
  const wedding = db.prepare('SELECT * FROM weddings WHERE id = ?').get(weddingId) as any;
  if (!wedding) {
    return res.status(404).json({ error: 'Boda no encontrada.' });
  }

  let studio: any = null;
  try {
    const parsed = wedding.novios_studio_json ? JSON.parse(wedding.novios_studio_json) : null;
    if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
      // Always keep authoritative CRM date, event type & couple/event names in sync with weddings table
      const isNonWedding = Boolean(wedding.event_type && !String(wedding.event_type).toLowerCase().includes('boda'));
      const parsedProfile = parsed.profile && typeof parsed.profile === 'object' ? parsed.profile : {};
      studio = {
        ...parsed,
        profile: {
          ...parsedProfile,
          partner1: wedding.partner_1_name || parsedProfile.partner1 || '',
          partner2: isNonWedding ? (wedding.partner_2_name || '') : (wedding.partner_2_name || parsedProfile.partner2 || ''),
          eventType: wedding.event_type || parsedProfile.eventType || 'Boda Completa',
          eventName: wedding.name || parsedProfile.eventName || '',
          weddingDate: wedding.wedding_date || parsedProfile.weddingDate || '',
          city: parsedProfile.city || wedding.reception_venue || wedding.ceremony_venue || '',
          estimatedGuests: Number(wedding.estimated_guests) || parsedProfile.estimatedGuests || 120
        }
      };
    }
  } catch {
    studio = null;
  }

  // Hydrate ALL real DB records using the exact SQLite schema table names
  let guests: any[] = [];
  let tables: any[] = [];
  let layoutElements: any[] = [];
  let vendors: any[] = [];
  let payments: any[] = [];
  let tasks: any[] = [];
  let timeline: any[] = [];
  let civil: any = null;
  let religious: any = null;
  let documents: any[] = [];

  try { guests = db.prepare('SELECT * FROM guests WHERE wedding_id = ? ORDER BY created_at DESC').all(weddingId) as any[]; } catch (e) { console.error('hydrate guests err:', e); }
  try { tables = db.prepare('SELECT * FROM tables WHERE wedding_id = ? ORDER BY created_at ASC').all(weddingId) as any[]; } catch (e) { console.error('hydrate tables err:', e); }
  try { layoutElements = db.prepare('SELECT * FROM layout_elements WHERE wedding_id = ? ORDER BY created_at ASC').all(weddingId) as any[]; } catch (e) { console.error('hydrate layout_elements err:', e); }
  try { vendors = db.prepare('SELECT * FROM vendors WHERE wedding_id = ? ORDER BY created_at DESC').all(weddingId) as any[]; } catch (e) { console.error('hydrate vendors err:', e); }
  try { payments = db.prepare('SELECT * FROM payments WHERE wedding_id = ? ORDER BY payment_date DESC').all(weddingId) as any[]; } catch (e) { console.error('hydrate payments err:', e); }
  try {
    const isNoviosReader = req.user?.role === 'NOVIOS';
    tasks = isNoviosReader
      ? (db.prepare('SELECT * FROM tasks WHERE wedding_id = ? AND COALESCE(is_internal, 0) = 0 ORDER BY due_date ASC').all(weddingId) as any[])
      : (db.prepare('SELECT * FROM tasks WHERE wedding_id = ? ORDER BY due_date ASC').all(weddingId) as any[]);
  } catch (e) { console.error('hydrate tasks err:', e); }
  try { timeline = db.prepare('SELECT * FROM timeline_events WHERE wedding_id = ? ORDER BY order_index ASC, time ASC').all(weddingId) as any[]; } catch (e) { console.error('hydrate timeline err:', e); }
  try { civil = db.prepare('SELECT * FROM civil_ceremony WHERE wedding_id = ?').get(weddingId) as any; } catch (e) { console.error('hydrate civil err:', e); }
  try { religious = db.prepare('SELECT * FROM religious_ceremony WHERE wedding_id = ?').get(weddingId) as any; } catch (e) { console.error('hydrate religious err:', e); }
  try { documents = db.prepare('SELECT * FROM documents WHERE wedding_id = ? ORDER BY created_at DESC').all(weddingId) as any[]; } catch (e) { console.error('hydrate documents err:', e); }

  // Auto-recover any payments saved in novios_studio_json that were previously rolled back by a cross-wedding PK collision
  try {
    if (studio && Array.isArray(studio.vendors) && studio.vendors.length > 0) {
      const existingPayIds = new Set(payments.map(p => String(p.id)));
      const existingVendorIds = new Set(vendors.map(v => String(v.id)));
      const nowIso = new Date().toISOString();
      let recoveredAny = false;

      for (const sv of studio.vendors) {
        const vid = String(sv.id || '');
        if (!vid || !Array.isArray(sv.payments)) continue;
        const linkedVendorId = vid === 'v_general_payments' ? null : (existingVendorIds.has(vid) ? vid : null);
        if (vid !== 'v_general_payments' && !linkedVendorId) continue;

        for (const sp of sv.payments) {
          const rawPid = String(sp.id || '');
          if (!rawPid || existingPayIds.has(rawPid)) continue;
          const amount = Number(sp.amount) || 0;
          if (amount <= 0) continue;

          // Ensure globally unique payment ID across weddings
          const collision = db.prepare('SELECT wedding_id FROM payments WHERE id = ?').get(rawPid) as any;
          const finalPid = collision && collision.wedding_id !== weddingId ? `${weddingId}_${rawPid}` : rawPid;
          if (existingPayIds.has(finalPid)) continue;

          db.prepare(`
            INSERT OR IGNORE INTO payments (id, wedding_id, vendor_id, concept, amount, payment_date, payment_method, notes, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            finalPid,
            weddingId,
            linkedVendorId,
            sp.concept || 'Abono',
            amount,
            sp.date || nowIso.split('T')[0],
            sp.method || 'Transferencia',
            sp.notes || '',
            nowIso,
            nowIso
          );
          existingPayIds.add(finalPid);
          recoveredAny = true;
        }
      }

      if (recoveredAny) {
        payments = db.prepare('SELECT * FROM payments WHERE wedding_id = ? ORDER BY payment_date DESC').all(weddingId) as any[];
      }
    }
  } catch (recoverErr) {
    console.error('auto-recover payments err:', recoverErr);
  }

  const isNoviosViewer = req.user?.role === 'NOVIOS';
  const safeVendors = isNoviosViewer
    ? vendors.map((v: any) => {
        const { team_responsible: _omit, ...rest } = v;
        return rest;
      })
    : vendors;
  const safeStudio =
    isNoviosViewer && studio && Array.isArray(studio.vendors)
      ? {
          ...studio,
          vendors: studio.vendors.map((v: any) => {
            const { teamResponsible: _omit, ...rest } = v;
            return rest;
          })
        }
      : studio;

  return res.json({
    studio: safeStudio,
    wedding: {
      id: wedding.id,
      name: wedding.name,
      partner_1_name: wedding.partner_1_name,
      partner_2_name: wedding.partner_2_name,
      wedding_date: wedding.wedding_date,
      reception_venue: wedding.reception_venue,
      ceremony_venue: wedding.ceremony_venue,
      budget_estimated: wedding.budget_estimated,
      estimated_guests: wedding.estimated_guests,
      cover_photo_url: wedding.cover_photo_url,
      cover_photo_position: wedding.cover_photo_position,
      floor_plan_url: wedding.floor_plan_url || null,
      package_type: wedding.package_type,
      event_type: wedding.event_type,
      has_whatsapp_rsvp: Boolean(wedding.has_whatsapp_rsvp),
      has_layout_2d: Boolean(wedding.has_layout_2d),
      is_locked_for_novios: Boolean(wedding.is_locked_for_novios),
      final_snapshot_at: wedding.final_snapshot_at || null,
      whatsapp_group_url: wedding.whatsapp_group_url || null,
      partner_invite_code: wedding.partner_invite_code || null
    },
    seedFromDb: {
      guests,
      tables,
      layoutElements,
      vendors: safeVendors,
      payments,
      tasks,
      timeline,
      civil,
      religious,
      documents
    }
  });
});

// PUT /api/weddings/:weddingId/novios-studio - Sincronización bidireccional real con las tablas SQLite + extras de Nuevo Lazo
router.put('/:weddingId/novios-studio', authenticateToken, requireWeddingAccess, (req, res) => {
  const { weddingId } = req.params;
  const { studio, changedKeys } = req.body;

  if (!studio || typeof studio !== 'object') {
    return res.status(400).json({ error: 'Estado de estudio requerido.' });
  }

  // Hard server-side lock: if Admin froze the wedding for event day, reject writes from NOVIOS
  if (req.user?.role === 'NOVIOS') {
    const lockRow = db.prepare('SELECT is_locked_for_novios, package_type FROM weddings WHERE id = ?').get(weddingId) as any;
    const pkgLower = String(lockRow?.package_type || '').toLowerCase();
    const isVirtualPkg = !pkgLower || pkgLower.includes('virtual') || pkgLower.includes('autónomo');
    if (lockRow && !isVirtualPkg && Boolean(lockRow.is_locked_for_novios)) {
      return res.status(403).json({
        error: 'Tu boda está en modo producción final. Para cambios de último minuto contacta a tu coordinadora.',
        locked: true
      });
    }
  }

  const now = new Date().toISOString();
  const hasChangedKeys = Array.isArray(changedKeys) && changedKeys.length > 0;
  const changedSet = hasChangedKeys ? new Set<string>(changedKeys.map((k: any) => String(k))) : null;
  const shouldSync = (key: string) => !changedSet || changedSet.has(key);

  try {
    // 1. Merge-safe persistence of novios_studio_json so concurrent edits by Admin & Novios NEVER overwrite unrelated sections (e.g. handoverItems)
    let mergedStudio = studio;
    if (changedSet) {
      const currentRow = db.prepare('SELECT novios_studio_json FROM weddings WHERE id = ?').get(weddingId) as any;
      if (currentRow?.novios_studio_json) {
        try {
          const existingJson = JSON.parse(currentRow.novios_studio_json);
          if (existingJson && typeof existingJson === 'object' && Object.keys(existingJson).length > 0) {
            // Preserve concurrent edits from other sections while ensuring base keys (like profile) always exist
            mergedStudio = { ...studio, ...existingJson };
            for (const key of changedSet) {
              if (key in studio) {
                mergedStudio[key] = studio[key];
              }
            }
            if (studio.studioVersion !== undefined) {
              mergedStudio.studioVersion = studio.studioVersion;
            }
          }
        } catch {
          mergedStudio = studio;
        }
      }
    }

    const serialized = JSON.stringify(mergedStudio);
    db.prepare(`
      UPDATE weddings
      SET novios_studio_json = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(serialized, weddingId);

    // Helper: prevent cross-wedding PRIMARY KEY collisions (e.g. default IDs like 'el_pista', 'tl_1', 't_1')
    const resolveUniqueId = (tableName: string, rawId: string): string => {
      const existing = db.prepare(`SELECT wedding_id FROM ${tableName} WHERE id = ?`).get(rawId) as any;
      if (existing && String(existing.wedding_id) !== String(weddingId)) {
        return `${weddingId}_${rawId}`;
      }
      return rawId;
    };

    // 2. Sync ALL operational data bidirectionally into the real SQLite tables inside a single transaction
    let seatingChangedCount = 0;
    db.exec('BEGIN');
    try {
      // 2a. Wedding core profile columns
      if (shouldSync('profile') && studio.profile) {
        const p = studio.profile;
        const updates: string[] = [];
        const params: any[] = [];
        if (typeof p.partner1 === 'string' && p.partner1.trim()) {
          updates.push('partner_1_name = ?');
          params.push(p.partner1.trim());
        }
        if (typeof p.partner2 === 'string') {
          updates.push('partner_2_name = ?');
          params.push(p.partner2.trim());
        }
        if (typeof p.partner1 === 'string' && p.partner1.trim()) {
          const p2Clean = typeof p.partner2 === 'string' ? p.partner2.trim() : '';
          updates.push('name = ?');
          params.push(p2Clean ? `${p.partner1.trim()} & ${p2Clean}` : p.partner1.trim());
        }
        if (typeof p.weddingDate === 'string' && p.weddingDate.trim()) {
          updates.push('wedding_date = ?');
          params.push(p.weddingDate.trim());
        }
        if (typeof p.city === 'string') {
          updates.push('reception_venue = ?');
          params.push(p.city.trim());
        }
        if (typeof p.estimatedGuests === 'number' && p.estimatedGuests > 0) {
          updates.push('estimated_guests = ?');
          params.push(Math.round(p.estimatedGuests));
        }
        if (typeof p.coverPositionY === 'number') {
          updates.push('cover_photo_position = ?');
          params.push(`center ${p.coverPositionY}%`);
        }
        if (updates.length > 0) {
          params.push(weddingId);
          try {
            db.prepare(`UPDATE weddings SET ${updates.join(', ')} WHERE id = ?`).run(...params);
          } catch {}
        }
      }

      // 2b. Tables (upsert + delete removed)
      if (shouldSync('tables') && Array.isArray(studio.tables)) {
        const existingIds = new Set(
          (db.prepare('SELECT id FROM tables WHERE wedding_id = ?').all(weddingId) as any[]).map(r => String(r.id))
        );
        const keepIds = new Set<string>();
        for (const t of studio.tables) {
          const id = resolveUniqueId('tables', String(t.id));
          keepIds.add(id);
          const typeVal = t.shape || 'Redonda';
          if (existingIds.has(id)) {
            db.prepare(`
              UPDATE tables SET name = ?, type = ?, capacity = ?, x = ?, y = ?, rotation = ?, updated_at = ?
              WHERE id = ? AND wedding_id = ?
            `).run(t.name || 'Mesa', typeVal, Number(t.capacity) || 10, Number(t.x) || 150, Number(t.y) || 150, Number(t.rotation) || 0, now, id, weddingId);
          } else {
            db.prepare(`
              INSERT OR IGNORE INTO tables (id, wedding_id, name, type, capacity, x, y, rotation, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(id, weddingId, t.name || 'Mesa', typeVal, Number(t.capacity) || 10, Number(t.x) || 150, Number(t.y) || 150, Number(t.rotation) || 0, now, now);
          }
        }
        for (const oldId of existingIds) {
          if (!keepIds.has(oldId)) {
            db.prepare('DELETE FROM tables WHERE id = ? AND wedding_id = ?').run(oldId, weddingId);
          }
        }
      }

      // 2c. Layout Elements (upsert + delete removed)
      if (shouldSync('floorElements') && Array.isArray(studio.floorElements)) {
        const existingIds = new Set(
          (db.prepare('SELECT id FROM layout_elements WHERE wedding_id = ?').all(weddingId) as any[]).map(r => String(r.id))
        );
        const keepIds = new Set<string>();
        for (const el of studio.floorElements) {
          const id = resolveUniqueId('layout_elements', String(el.id));
          keepIds.add(id);
          if (existingIds.has(id)) {
            db.prepare(`
              UPDATE layout_elements SET name = ?, type = ?, x = ?, y = ?, width = ?, height = ?, rotation = ?, updated_at = ?
              WHERE id = ? AND wedding_id = ?
            `).run(el.label || 'Elemento', el.type || 'otro', Number(el.x) || 300, Number(el.y) || 250, Number(el.width) || 120, Number(el.height) || 50, Number(el.rotation) || 0, now, id, weddingId);
          } else {
            db.prepare(`
              INSERT OR IGNORE INTO layout_elements (id, wedding_id, name, type, x, y, width, height, rotation, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(id, weddingId, el.label || 'Elemento', el.type || 'otro', Number(el.x) || 300, Number(el.y) || 250, Number(el.width) || 120, Number(el.height) || 50, Number(el.rotation) || 0, now, now);
          }
        }
        for (const oldId of existingIds) {
          if (!keepIds.has(oldId)) {
            db.prepare('DELETE FROM layout_elements WHERE id = ? AND wedding_id = ?').run(oldId, weddingId);
          }
        }
      }

      // 2d. Guests (lossless UPDATE for existing to preserve WhatsApp RSVP columns, INSERT for new, DELETE removed)
      if (shouldSync('guests') && Array.isArray(studio.guests)) {
        const validTableIds = new Set(
          (db.prepare('SELECT id FROM tables WHERE wedding_id = ?').all(weddingId) as any[]).map(r => String(r.id))
        );
        const existingGuestRows = db.prepare('SELECT id, table_id FROM guests WHERE wedding_id = ?').all(weddingId) as any[];
        const existingTableByGuest = new Map<string, string | null>(
          existingGuestRows.map(r => [String(r.id), r.table_id ? String(r.table_id) : null])
        );
        const existingIds = new Set(existingGuestRows.map(r => String(r.id)));
        const keepIds = new Set<string>();
        for (const g of studio.guests) {
          const id = resolveUniqueId('guests', String(g.id));
          keepIds.add(id);
          const parts = String(g.name || 'Invitado').trim().split(/\s+/);
          const fn = (g.firstName || parts[0] || 'Invitado').trim();
          const ln = (g.lastName ?? parts.slice(1).join(' ')).trim();
          const phone = String(g.phone || '').trim();
          const totalPasses = Math.max(1, Number(g.passes) || 1);
          const comp = Math.max(0, totalPasses - 1);
          const dbStatus =
            g.status === 'Confirmado'
              ? 'Confirmado'
              : g.status === 'No asistirá'
              ? 'No asistirá'
              : 'Pendiente de confirmar';
          const confirmedPlaces = dbStatus === 'Confirmado' ? totalPasses : 0;
          const isInvitedPrincipal = g.isInvitedPrincipal === false ? 0 : 1;
          const isInvitedCivil = g.isInvitedCivil ? 1 : 0;
          const dbStatusCivil =
            g.statusCivil === 'Confirmado'
              ? 'Confirmado'
              : g.statusCivil === 'No asistirá'
              ? 'No asistirá'
              : 'Pendiente de confirmar';
          const confirmedPlacesCivil =
            dbStatusCivil === 'Confirmado'
              ? Math.max(1, Number(g.confirmedPlacesCivil ?? totalPasses) || totalPasses)
              : 0;
          const resolvedTableId = g.tableId ? resolveUniqueId('tables', String(g.tableId)) : null;
          const tableId = resolvedTableId && validTableIds.has(resolvedTableId) ? resolvedTableId : null;
          const obs = String(g.dietary || '').trim();

          if (existingIds.has(id)) {
            if (existingTableByGuest.get(id) !== tableId) {
              seatingChangedCount += 1;
            }
            db.prepare(`
              UPDATE guests
              SET first_name = ?, last_name = ?, phone = ?, companion_count = ?, status = ?, confirmed_places = ?,
                  is_invited_principal = ?, is_invited_civil = ?, status_civil = ?, confirmed_places_civil = ?,
                  table_id = ?, dietary_requirements = '', observations = ?, updated_at = ?
              WHERE id = ? AND wedding_id = ?
            `).run(
              fn, ln, phone, comp, dbStatus, confirmedPlaces,
              isInvitedPrincipal, isInvitedCivil, dbStatusCivil, confirmedPlacesCivil,
              tableId, obs, now, id, weddingId
            );
          } else {
            if (tableId) seatingChangedCount += 1;
            db.prepare(`
              INSERT OR IGNORE INTO guests (
                id, wedding_id, first_name, last_name, phone, companion_count, status, confirmed_places,
                is_invited_principal, is_invited_civil, status_civil, confirmed_places_civil,
                table_id, dietary_requirements, observations, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?)
            `).run(
              id, weddingId, fn, ln, phone, comp, dbStatus, confirmedPlaces,
              isInvitedPrincipal, isInvitedCivil, dbStatusCivil, confirmedPlacesCivil,
              tableId, obs, now, now
            );
          }
        }
        for (const oldId of existingIds) {
          if (!keepIds.has(oldId)) {
            db.prepare('DELETE FROM guests WHERE id = ? AND wedding_id = ?').run(oldId, weddingId);
          }
        }
      }

      // 2e. Vendors & Payments (lossless upsert + delete removed)
      if (shouldSync('vendors') && Array.isArray(studio.vendors)) {
        const existingVendorIds = new Set(
          (db.prepare('SELECT id FROM vendors WHERE wedding_id = ?').all(weddingId) as any[]).map(r => String(r.id))
        );
        const existingPaymentIds = new Set(
          (db.prepare('SELECT id FROM payments WHERE wedding_id = ?').all(weddingId) as any[]).map(r => String(r.id))
        );
        const keepVendorIds = new Set<string>();
        const keepPaymentIds = new Set<string>();

        const isNoviosEditor = req.user?.role === 'NOVIOS';
        for (const v of studio.vendors) {
          const isVirtualOrphanBucket = String(v.id) === 'v_general_payments';
          const vid = isVirtualOrphanBucket ? 'v_general_payments' : resolveUniqueId('vendors', String(v.id));
          if (!isVirtualOrphanBucket) {
            keepVendorIds.add(vid);
            const locJson = JSON.stringify(
              Array.isArray(v.locations) && v.locations.length > 0 ? v.locations : ['RECEPCIÓN']
            );
            if (existingVendorIds.has(vid)) {
              if (isNoviosEditor) {
                db.prepare(`
                  UPDATE vendors
                  SET name = ?, contact_person = ?, phone = ?, type = ?, locations = ?, costo_real = ?, payment_due_date = ?, notes = ?, updated_at = ?
                  WHERE id = ? AND wedding_id = ?
                `).run(v.name || 'Proveedor', v.contactName || '', v.phone || '', v.category || 'Otro', locJson, Number(v.totalCost) || 0, v.nextDueDate || null, v.notes || '', now, vid, weddingId);
              } else {
                db.prepare(`
                  UPDATE vendors
                  SET name = ?, contact_person = ?, phone = ?, type = ?, locations = ?, costo_real = ?, payment_due_date = ?, team_responsible = ?, notes = ?, updated_at = ?
                  WHERE id = ? AND wedding_id = ?
                `).run(v.name || 'Proveedor', v.contactName || '', v.phone || '', v.category || 'Otro', locJson, Number(v.totalCost) || 0, v.nextDueDate || null, v.teamResponsible ? String(v.teamResponsible).trim() : null, v.notes || '', now, vid, weddingId);
              }
            } else {
              db.prepare(`
                INSERT OR IGNORE INTO vendors (id, wedding_id, name, contact_person, phone, type, locations, costo_real, payment_due_date, team_responsible, notes, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              `).run(vid, weddingId, v.name || 'Proveedor', v.contactName || '', v.phone || '', v.category || 'Otro', locJson, Number(v.totalCost) || 0, v.nextDueDate || null, !isNoviosEditor && v.teamResponsible ? String(v.teamResponsible).trim() : null, v.notes || '', now, now);
            }
          }

          if (Array.isArray(v.payments)) {
            for (const pay of v.payments) {
              const pid = resolveUniqueId('payments', String(pay.id));
              keepPaymentIds.add(pid);
              const linkedVendorId = isVirtualOrphanBucket ? null : vid;
              if (existingPaymentIds.has(pid)) {
                db.prepare(`
                  UPDATE payments
                  SET vendor_id = ?, concept = ?, amount = ?, payment_date = ?, payment_method = ?, notes = ?, updated_at = ?
                  WHERE id = ? AND wedding_id = ?
                `).run(linkedVendorId, pay.concept || 'Abono', Number(pay.amount) || 0, pay.date || now.split('T')[0], pay.method || 'Transferencia', pay.notes || '', now, pid, weddingId);
              } else {
                db.prepare(`
                  INSERT OR IGNORE INTO payments (id, wedding_id, vendor_id, concept, amount, payment_date, payment_method, notes, created_at, updated_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `).run(pid, weddingId, linkedVendorId, pay.concept || 'Abono', Number(pay.amount) || 0, pay.date || now.split('T')[0], pay.method || 'Transferencia', pay.notes || '', now, now);
              }
            }
          }
        }

        for (const oldPid of existingPaymentIds) {
          if (!keepPaymentIds.has(oldPid)) {
            db.prepare('DELETE FROM payments WHERE id = ? AND wedding_id = ?').run(oldPid, weddingId);
          }
        }
        for (const oldVid of existingVendorIds) {
          if (!keepVendorIds.has(oldVid)) {
            db.prepare('DELETE FROM vendors WHERE id = ? AND wedding_id = ?').run(oldVid, weddingId);
          }
        }
      }

      // 2f. Tasks / Checklist (never let NOVIOS view or delete internal planner tasks)
      if (shouldSync('checklist') && Array.isArray(studio.checklist)) {
        const isNoviosTaskEditor = req.user?.role === 'NOVIOS';
        const existingTaskIds = new Set(
          (
            isNoviosTaskEditor
              ? (db.prepare('SELECT id FROM tasks WHERE wedding_id = ? AND COALESCE(is_internal, 0) = 0').all(weddingId) as any[])
              : (db.prepare('SELECT id FROM tasks WHERE wedding_id = ?').all(weddingId) as any[])
          ).map(r => String(r.id))
        );
        const keepTaskIds = new Set<string>();
        for (const t of studio.checklist) {
          if (isNoviosTaskEditor && t.isInternal) continue;
          const tid = resolveUniqueId('tasks', String(t.id));
          keepTaskIds.add(tid);
          const dbStatus = t.completed ? 'Completada' : 'Pendiente';
          const isInternalFlag = !isNoviosTaskEditor && t.isInternal ? 1 : 0;
          if (existingTaskIds.has(tid)) {
            if (isNoviosTaskEditor) {
              db.prepare(`
                UPDATE tasks SET title = ?, category = ?, responsible = ?, due_date = ?, status = ?, notes = ?, updated_at = ?
                WHERE id = ? AND wedding_id = ? AND COALESCE(is_internal, 0) = 0
              `).run(t.title || 'Tarea', t.category || 'General', t.owner || 'Ambos', t.dueDate || null, dbStatus, t.notes || '', now, tid, weddingId);
            } else {
              db.prepare(`
                UPDATE tasks SET title = ?, category = ?, responsible = ?, due_date = ?, status = ?, notes = ?, is_internal = ?, updated_at = ?
                WHERE id = ? AND wedding_id = ?
              `).run(t.title || 'Tarea', t.category || 'General', t.owner || 'Ambos', t.dueDate || null, dbStatus, t.notes || '', isInternalFlag, now, tid, weddingId);
            }
          } else {
            db.prepare(`
              INSERT OR IGNORE INTO tasks (id, wedding_id, title, category, responsible, due_date, priority, status, notes, is_internal, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, 'Media', ?, ?, ?, ?, ?)
            `).run(tid, weddingId, t.title || 'Tarea', t.category || 'General', t.owner || 'Ambos', t.dueDate || null, dbStatus, t.notes || '', isInternalFlag, now, now);
          }
        }
        for (const oldTid of existingTaskIds) {
          if (!keepTaskIds.has(oldTid)) {
            if (isNoviosTaskEditor) {
              db.prepare('DELETE FROM tasks WHERE id = ? AND wedding_id = ? AND COALESCE(is_internal, 0) = 0').run(oldTid, weddingId);
            } else {
              db.prepare('DELETE FROM tasks WHERE id = ? AND wedding_id = ?').run(oldTid, weddingId);
            }
          }
        }
      }

      // 2g. Timeline Events
      if (shouldSync('timeline') && Array.isArray(studio.timeline)) {
        const existingTlIds = new Set(
          (db.prepare('SELECT id FROM timeline_events WHERE wedding_id = ?').all(weddingId) as any[]).map(r => String(r.id))
        );
        const keepTlIds = new Set<string>();
        studio.timeline.forEach((ev: any, idx: number) => {
          const eid = resolveUniqueId('timeline_events', String(ev.id));
          keepTlIds.add(eid);
          if (existingTlIds.has(eid)) {
            db.prepare(`
              UPDATE timeline_events SET time = ?, activity = ?, location = ?, responsible = '', notes = ?, order_index = ?, updated_at = ?
              WHERE id = ? AND wedding_id = ?
            `).run(ev.time || '18:00', ev.title || 'Momento', ev.location || '', ev.notes || '', idx, now, eid, weddingId);
          } else {
            db.prepare(`
              INSERT OR IGNORE INTO timeline_events (id, wedding_id, time, activity, location, responsible, notes, order_index, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, ?)
            `).run(eid, weddingId, ev.time || '18:00', ev.title || 'Momento', ev.location || '', ev.notes || '', idx, now, now);
          }
        });
        for (const oldEid of existingTlIds) {
          if (!keepTlIds.has(oldEid)) {
            db.prepare('DELETE FROM timeline_events WHERE id = ? AND wedding_id = ?').run(oldEid, weddingId);
          }
        }
      }

      // 2h. Civil & Religious Ceremonies
      if (shouldSync('ceremonies') && studio.ceremonies) {
        const c = studio.ceremonies;
        const existingCivil = db.prepare('SELECT id FROM civil_ceremony WHERE wedding_id = ?').get(weddingId) as any;
        const cleanWitnesses = Array.isArray(c.civilWitnessList)
          ? c.civilWitnessList
              .map((w: any) => String(w || '').trim())
              .filter((w: string) => Boolean(w) && w !== '[]')
          : [];
        const witnessesJson = JSON.stringify(cleanWitnesses);
        const civilReqsJson = JSON.stringify(c.civilRequirements || []);
        const civilSongsJson = JSON.stringify(c.civilMusicSongs || []);
        if (existingCivil) {
          db.prepare(`
            UPDATE civil_ceremony
            SET date = ?, time = ?, location = ?, juez_oficial = ?, witnesses = ?, requirements_status = ?, has_music = ?, music_songs = ?, notes = ?, updated_at = ?
            WHERE wedding_id = ?
          `).run(c.civilDate || '', c.civilTime || '', c.civilVenue || '', c.civilJudge || '', witnessesJson, civilReqsJson, c.civilHasMusic ? 1 : 0, civilSongsJson, c.civilNotes || '', now, weddingId);
        } else if (c.civilEnabled) {
          db.prepare(`
            INSERT INTO civil_ceremony (id, wedding_id, date, time, location, juez_oficial, witnesses, requirements_status, has_music, music_songs, notes, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(`civ_${Date.now()}`, weddingId, c.civilDate || '', c.civilTime || '', c.civilVenue || '', c.civilJudge || '', witnessesJson, civilReqsJson, c.civilHasMusic ? 1 : 0, civilSongsJson, c.civilNotes || '', now);
        }

        const existingRel = db.prepare('SELECT id FROM religious_ceremony WHERE wedding_id = ?').get(weddingId) as any;
        const relSongsJson = JSON.stringify((c.religiousMusicList || []).map((m: any) => ({ id: m.id, moment: m.moment, song: m.title, artist: m.artist })));
        const relReadingsJson = JSON.stringify(c.religiousReadingsList || []);
        const relReqsJson = JSON.stringify(c.religiousRequirements || []);
        if (existingRel) {
          db.prepare(`
            UPDATE religious_ceremony
            SET date = ?, time = ?, temple_name = ?, officiant = ?, music_notes = ?, readings_notes = ?, requirements_status = ?, notes = ?, updated_at = ?
            WHERE wedding_id = ?
          `).run(c.religiousDate || '', c.religiousTime || '', c.religiousVenue || '', c.religiousOfficiant || '', relSongsJson, relReadingsJson, relReqsJson, c.religiousNotes || '', now, weddingId);
        } else if (c.religiousEnabled) {
          db.prepare(`
            INSERT INTO religious_ceremony (id, wedding_id, date, time, temple_name, officiant, music_notes, readings_notes, requirements_status, notes, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(`rel_${Date.now()}`, weddingId, c.religiousDate || '', c.religiousTime || '', c.religiousVenue || '', c.religiousOfficiant || '', relSongsJson, relReadingsJson, relReqsJson, c.religiousNotes || '', now);
        }
      }
      db.exec('COMMIT');
    } catch (txErr) {
      try { db.exec('ROLLBACK'); } catch {}
      throw txErr;
    }

    if (req.user) {
      if (seatingChangedCount > 0) {
        logAudit(
          weddingId,
          req.user.id,
          req.user.name,
          'ACTUALIZAR_MESAS',
          'SEATING',
          weddingId,
          `Asignación de mesa modificada para ${seatingChangedCount} invitado(s) desde Estudio/Layout`
        );
      }

      // Record granular audit trail for all Nuevo Lazo sections so Bitácora reflects every client/admin edit
      const keysToAudit = changedSet ? Array.from(changedSet) : [];
      const auditMap: Record<string, { action: string; entity: string; detail: string }> = {
        profile: { action: 'ACTUALIZAR_PERFIL', entity: 'WEDDING', detail: 'Actualizó datos generales o meta de presupuesto de la boda' },
        vendors: { action: 'ACTUALIZAR_PAGO_PROVEEDOR', entity: 'VENDOR', detail: `Actualizó proveedores y/o pagos (${Array.isArray(studio.vendors) ? studio.vendors.length : 0} registrados)` },
        quotes: { action: 'ACTUALIZAR_COTIZACIONES', entity: 'QUOTE', detail: `Actualizó comparador de cotizaciones (${Array.isArray(studio.quotes) ? studio.quotes.length : 0} opciones)` },
        guests: { action: 'ACTUALIZAR_INVITADOS', entity: 'GUEST', detail: `Actualizó lista de invitados o confirmaciones (${Array.isArray(studio.guests) ? studio.guests.length : 0} invitados)` },
        tables: { action: 'ACTUALIZAR_MESAS', entity: 'SEATING', detail: `Modificó el plano de mesas (${Array.isArray(studio.tables) ? studio.tables.length : 0} mesas)` },
        floorElements: { action: 'ACTUALIZAR_MESAS', entity: 'SEATING', detail: 'Modificó elementos del plano 2D (pista, DJ, barra o áreas)' },
        civilTables: { action: 'ACTUALIZAR_MESAS', entity: 'SEATING', detail: `Modificó plano de mesas de Boda Civil (${Array.isArray(studio.civilTables) ? studio.civilTables.length : 0} mesas)` },
        civilFloorElements: { action: 'ACTUALIZAR_MESAS', entity: 'SEATING', detail: 'Modificó elementos del plano 2D de Boda Civil' },
        layoutSnapshots: { action: 'CREAR_VERSION_PLANO', entity: 'SEATING', detail: 'Guardó o actualizó una versión del plano de mesas' },
        checklist: { action: 'ACTUALIZAR_CHECKLIST', entity: 'TASK', detail: `Actualizó tareas del checklist (${Array.isArray(studio.checklist) ? studio.checklist.filter((t: any) => t.completed).length : 0}/${Array.isArray(studio.checklist) ? studio.checklist.length : 0} completadas)` },
        timeline: { action: 'ACTUALIZAR_ITINERARIO', entity: 'TIMELINE', detail: `Actualizó el Minuto a Minuto (${Array.isArray(studio.timeline) ? studio.timeline.length : 0} momentos)` },
        civilTimeline: { action: 'ACTUALIZAR_ITINERARIO', entity: 'TIMELINE', detail: `Actualizó el Minuto a Minuto de Boda Civil (${Array.isArray(studio.civilTimeline) ? studio.civilTimeline.length : 0} momentos)` },
        ceremonies: { action: 'ACTUALIZAR_CEREMONIAS', entity: 'CEREMONY', detail: 'Actualizó detalles, testigos o requisitos de Ceremonia Civil / Religiosa' },
        style: { action: 'ACTUALIZAR_MOODBOARD', entity: 'MOODBOARD', detail: `Actualizó Moodboard, paleta de colores o notas de look (${Array.isArray(studio.style?.photos) ? studio.style.photos.length : 0} fotos)` },
        files: { action: 'ACTUALIZAR_DOCUMENTOS', entity: 'DOCUMENT', detail: `Actualizó contratos o comprobantes (${Array.isArray(studio.files) ? studio.files.length : 0} archivos)` },
        handoverItems: { action: 'ACTUALIZAR_ENTREGAS', entity: 'HANDOVER', detail: `Actualizó lista de artículos y entregas (${Array.isArray(studio.handoverItems) ? studio.handoverItems.length : 0} artículos)` }
      };

      const loggedActions = new Set<string>(seatingChangedCount > 0 ? ['ACTUALIZAR_MESAS'] : []);
      for (const key of keysToAudit) {
        const entry = auditMap[key];
        if (!entry || loggedActions.has(entry.action)) continue;
        loggedActions.add(entry.action);
        logAudit(weddingId, req.user.id, req.user.name, entry.action, entry.entity, weddingId, entry.detail);
      }
      if (loggedActions.size === 0) {
        logAudit(weddingId, req.user.id, req.user.name, 'ACTUALIZAR_BODA', 'WEDDING', weddingId, 'Actualizó información de la boda en Estudio');
      }
    }

    return res.json({ success: true });
  } catch (err: any) {
    console.error('Error saving novios-studio:', err);
    return res.status(500).json({ error: 'No se pudo guardar el estado de la boda.' });
  }
});

// PATCH /api/weddings/:weddingId/lock-novios - Congelar o descongelar edición para Novios (solo Admin/Coordinador)
router.patch('/:weddingId/lock-novios', authenticateToken, requireWeddingAccess, (req, res) => {
  const { weddingId } = req.params;
  const { locked } = req.body;
  const user = req.user!;

  if (user.role !== 'ADMINISTRADOR' && user.role !== 'COORDINADOR') {
    return res.status(403).json({ error: 'Solo administradores o coordinadores pueden congelar la edición de novios.' });
  }

  const wedding = db.prepare('SELECT id, name FROM weddings WHERE id = ?').get(weddingId) as any;
  if (!wedding) {
    return res.status(404).json({ error: 'Boda no encontrada.' });
  }

  const isLocked = locked ? 1 : 0;
  const now = new Date().toISOString();
  db.prepare('UPDATE weddings SET is_locked_for_novios = ?, updated_at = ? WHERE id = ?').run(isLocked, now, weddingId);

  const actionMsg = isLocked
    ? 'Boda congelada: edición bloqueada para Novios (Modo Producción Final)'
    : 'Boda descongelada: edición rehabilitada para Novios';

  logAudit(
    weddingId,
    user.id,
    user.name,
    isLocked ? 'BLOQUEAR_EDICION_NOVIOS' : 'DESBLOQUEAR_EDICION_NOVIOS',
    'WEDDING',
    weddingId,
    actionMsg
  );

  return res.json({
    success: true,
    is_locked_for_novios: Boolean(isLocked),
    message: actionMsg
  });
});

// POST /api/weddings/:weddingId/final-snapshot - Guardar Versión Final inmutable de mesas, invitados y layout
router.post('/:weddingId/final-snapshot', authenticateToken, requireWeddingAccess, (req, res) => {
  const { weddingId } = req.params;
  const user = req.user!;

  if (user.role !== 'ADMINISTRADOR' && user.role !== 'COORDINADOR') {
    return res.status(403).json({ error: 'Solo administradores o coordinadores pueden guardar la versión final.' });
  }

  const wedding = db.prepare('SELECT id, name, novios_studio_json FROM weddings WHERE id = ?').get(weddingId) as any;
  if (!wedding) {
    return res.status(404).json({ error: 'Boda no encontrada.' });
  }

  const tables = db.prepare('SELECT * FROM tables WHERE wedding_id = ?').all(weddingId) as any[];
  const guests = db.prepare(`
    SELECT id, first_name, last_name, table_id, status, confirmed_places, status_civil, confirmed_places_civil, observations
    FROM guests
    WHERE wedding_id = ?
  `).all(weddingId) as any[];
  const layoutElements = db.prepare('SELECT * FROM layout_elements WHERE wedding_id = ?').all(weddingId) as any[];

  const now = new Date().toISOString();
  const snapshot = {
    saved_at: now,
    saved_by: user.name,
    tables,
    guests,
    layout_elements: layoutElements,
    novios_studio_json: wedding.novios_studio_json || null
  };

  db.prepare(`
    UPDATE weddings
    SET final_snapshot_json = ?, final_snapshot_at = ?, updated_at = ?
    WHERE id = ?
  `).run(JSON.stringify(snapshot), now, now, weddingId);

  logAudit(
    weddingId,
    user.id,
    user.name,
    'GUARDAR_VERSION_FINAL',
    'WEDDING',
    weddingId,
    `Versión Final guardada (${tables.length} mesas, ${guests.length} invitados, ${layoutElements.length} elementos de plano)`
  );

  return res.json({
    success: true,
    final_snapshot_at: now,
    tableCount: tables.length,
    guestCount: guests.length,
    message: `Versión Final guardada (${tables.length} mesas y ${guests.length} invitados).`
  });
});

// POST /api/weddings/:weddingId/restore-final-snapshot - Restaurar mesas, asignaciones e invitados desde la Versión Final
router.post('/:weddingId/restore-final-snapshot', authenticateToken, requireWeddingAccess, (req, res) => {
  const { weddingId } = req.params;
  const user = req.user!;

  if (user.role !== 'ADMINISTRADOR' && user.role !== 'COORDINADOR') {
    return res.status(403).json({ error: 'Solo administradores o coordinadores pueden restaurar la versión final.' });
  }

  const wedding = db.prepare('SELECT id, final_snapshot_json, final_snapshot_at FROM weddings WHERE id = ?').get(weddingId) as any;
  if (!wedding || !wedding.final_snapshot_json) {
    return res.status(404).json({ error: 'No existe una Versión Final guardada para esta boda.' });
  }

  let snapshot: any;
  try {
    snapshot = JSON.parse(wedding.final_snapshot_json);
  } catch {
    return res.status(500).json({ error: 'El respaldo de Versión Final está dañado.' });
  }

  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    // 1. Restore tables
    if (Array.isArray(snapshot.tables)) {
      db.prepare('DELETE FROM tables WHERE wedding_id = ?').run(weddingId);
      const insertTable = db.prepare(`
        INSERT INTO tables (id, wedding_id, name, type, capacity, x, y, rotation, width, height, seats_distribution, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const t of snapshot.tables) {
        insertTable.run(
          t.id,
          weddingId,
          t.name,
          t.type || 'redonda',
          t.capacity || 10,
          t.x ?? 100,
          t.y ?? 100,
          t.rotation ?? 0,
          t.width ?? 120,
          t.height ?? 120,
          t.seats_distribution ?? null,
          t.created_at || now,
          now
        );
      }
    }

    // 2. Restore layout elements
    if (Array.isArray(snapshot.layout_elements)) {
      db.prepare('DELETE FROM layout_elements WHERE wedding_id = ?').run(weddingId);
      const insertEl = db.prepare(`
        INSERT INTO layout_elements (id, wedding_id, type, name, x, y, width, height, rotation, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const el of snapshot.layout_elements) {
        insertEl.run(
          el.id,
          weddingId,
          el.type || 'decor',
          el.name || el.label || '',
          el.x ?? 100,
          el.y ?? 100,
          el.width ?? 100,
          el.height ?? 100,
          el.rotation ?? 0,
          el.created_at || now,
          now
        );
      }
    }

    // 3. Restore guest table assignments and RSVP states
    if (Array.isArray(snapshot.guests)) {
      const updateGuest = db.prepare(`
        UPDATE guests
        SET table_id = ?, status = ?, confirmed_places = ?, status_civil = ?, confirmed_places_civil = ?, observations = ?, updated_at = ?
        WHERE id = ? AND wedding_id = ?
      `);
      for (const g of snapshot.guests) {
        updateGuest.run(
          g.table_id ?? null,
          g.status || 'Pendiente de confirmar',
          g.confirmed_places ?? 0,
          g.status_civil || 'Pendiente de confirmar',
          g.confirmed_places_civil ?? 0,
          g.observations ?? '',
          now,
          g.id,
          weddingId
        );
      }
    }

    // 4. Restore novios_studio_json if present
    if (snapshot.novios_studio_json) {
      db.prepare('UPDATE weddings SET novios_studio_json = ?, updated_at = ? WHERE id = ?').run(
        snapshot.novios_studio_json,
        now,
        weddingId
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    console.error('Error restoring final snapshot:', err);
    return res.status(500).json({ error: 'No se pudo restaurar la Versión Final.' });
  }

  logAudit(
    weddingId,
    user.id,
    user.name,
    'RESTAURAR_VERSION_FINAL',
    'WEDDING',
    weddingId,
    `Se restauró la Versión Final guardada el ${wedding.final_snapshot_at}`
  );

  return res.json({
    success: true,
    restoredFrom: wedding.final_snapshot_at,
    message: 'Versión Final restaurada correctamente.'
  });
});

export default router;
