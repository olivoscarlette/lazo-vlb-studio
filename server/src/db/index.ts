import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import path from 'path';
import fs from 'fs';
import bcrypt from 'bcryptjs';
import { initVlbDatabase } from './vlb.js';

export function generatePassToken(): string {
  return crypto.randomBytes(6).toString('hex');
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'lazo.db');
const rawDb = new DatabaseSync(DB_PATH);
rawDb.exec('PRAGMA journal_mode = WAL;');
rawDb.exec('PRAGMA busy_timeout = 5000;');
rawDb.exec('PRAGMA synchronous = NORMAL;');
rawDb.exec('PRAGMA foreign_keys = ON;');

export const db = {
  prepare: (sql: string) => {
    const stmt = rawDb.prepare(sql) as any;
    return {
      all: (...params: any[]): any[] => stmt.all(...params),
      get: (...params: any[]): any => stmt.get(...params),
      run: (...params: any[]): any => stmt.run(...params)
    };
  },
  exec: (sql: string) => rawDb.exec(sql)
};

export const defaultMeetingPackages = [
  {
    name: 'Planner Virtual',
    maxMeetings: 0,
    description: 'Acceso autónomo a la suite digital de planeación para novios externos',
    includes: [
      'Suite digital completa (Checklist, Finanzas, Invitados, Mesas y Layout, Proveedores e Itinerario)',
      'Sin reuniones de coordinación 1 a 1 incluidas',
      'Opción de sumar Coordinación con Viva la Bride'
    ]
  },
  {
    name: 'Esencial',
    maxMeetings: 2,
    description: '2 reuniones de coordinación técnica y avance',
    includes: [
      '2 sesiones de planeación y revisión',
      'Revisión de layout y minuto a minuto',
      'Coordinación operativa Día de la Boda'
    ]
  },
  {
    name: 'Integral',
    maxMeetings: 4,
    description: '4 reuniones detalladas con equipo Viva la Bride',
    includes: [
      '4 sesiones de planeación con equipo Viva la Bride',
      'Seguimiento de contratos, proveedores y pagos',
      'Revisión técnica de cronograma y logística',
      'Coordinación integral Día de la Boda'
    ]
  },
  {
    name: 'Exclusivo',
    maxMeetings: 999,
    description: 'Reuniones ilimitadas de planeación y coordinación',
    includes: [
      'Reuniones ilimitadas de planeación y diseño',
      'Búsqueda, negociación y gestión total de proveedores',
      'Confirmación de invitados (RSVP), layout y logística',
      'Coordinación y dirección total Día de la Boda'
    ]
  }
];

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      phone TEXT,
      wedding_id TEXT,
      avatar_url TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS weddings (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      partner_1_name TEXT NOT NULL,
      partner_2_name TEXT NOT NULL,
      wedding_date TEXT NOT NULL,
      ceremony_time TEXT,
      reception_time TEXT,
      ceremony_venue TEXT,
      reception_venue TEXT,
      estimated_guests INTEGER DEFAULT 0,
      status TEXT DEFAULT 'PLANNING',
      notes TEXT,
      package_type TEXT DEFAULT 'Integral',
      event_type TEXT DEFAULT 'Boda Completa',
      floor_plan_url TEXT,
      invitation_type TEXT DEFAULT 'LINK',
      invitation_url TEXT,
      invitation_pdf_url TEXT,
      invitation_pdf_filename TEXT,
      dress_code TEXT,
      no_children INTEGER DEFAULT 0,
      has_whatsapp_rsvp INTEGER DEFAULT 0,
      has_layout_2d INTEGER DEFAULT 0,
      whatsapp_sending_blocked INTEGER DEFAULT 0,
      allow_novios_rsvp INTEGER DEFAULT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wedding_assignments (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      assigned_role TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(wedding_id, user_id),
      FOREIGN KEY (wedding_id) REFERENCES weddings(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tables (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 10,
      x REAL DEFAULT 150,
      y REAL DEFAULT 150,
      rotation REAL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (wedding_id) REFERENCES weddings(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS layout_elements (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      x REAL DEFAULT 300,
      y REAL DEFAULT 300,
      width REAL DEFAULT 140,
      height REAL DEFAULT 140,
      rotation REAL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (wedding_id) REFERENCES weddings(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS layout_versions (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL,
      name TEXT NOT NULL,
      snapshot_json TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (wedding_id) REFERENCES weddings(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token TEXT UNIQUE NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS guests (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      companion_count INTEGER DEFAULT 0,
      priority TEXT DEFAULT 'Media',
      status TEXT DEFAULT 'Pendiente de confirmar',
      table_id TEXT,
      observations TEXT,
      whatsapp_status TEXT DEFAULT 'NO_ENVIADO',
      last_whatsapp_sent_at TEXT,
      whatsapp_message_id TEXT,
      dietary_requirements TEXT,
      confirmed_places INTEGER DEFAULT 0,
      rsvp_step TEXT DEFAULT 'NONE',
      is_invited_principal INTEGER DEFAULT 1,
      is_invited_civil INTEGER DEFAULT 0,
      status_civil TEXT DEFAULT 'Pendiente de confirmar',
      confirmed_places_civil INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (wedding_id) REFERENCES weddings(id) ON DELETE CASCADE,
      FOREIGN KEY (table_id) REFERENCES tables(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS vendors (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      type TEXT NOT NULL,
      locations TEXT NOT NULL,
      costo_real REAL DEFAULT 0,
      payment_due_date TEXT,
      contact_person TEXT,
      team_responsible TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (wedding_id) REFERENCES weddings(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL,
      vendor_id TEXT,
      concept TEXT NOT NULL,
      amount REAL NOT NULL,
      payment_date TEXT NOT NULL,
      payment_method TEXT,
      notes TEXT,
      receipt_document_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (wedding_id) REFERENCES weddings(id) ON DELETE CASCADE,
      FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS civil_ceremony (
      id TEXT PRIMARY KEY,
      wedding_id TEXT UNIQUE NOT NULL,
      date TEXT,
      time TEXT,
      location TEXT,
      juez_oficial TEXT,
      witnesses TEXT,
      requirements_status TEXT,
      has_music INTEGER DEFAULT 0,
      music_songs TEXT DEFAULT '[]',
      notes TEXT,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (wedding_id) REFERENCES weddings(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS religious_ceremony (
      id TEXT PRIMARY KEY,
      wedding_id TEXT UNIQUE NOT NULL,
      date TEXT,
      time TEXT,
      temple_name TEXT,
      officiant TEXT,
      music_notes TEXT,
      readings_notes TEXT,
      requirements_status TEXT,
      notes TEXT,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (wedding_id) REFERENCES weddings(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS meetings (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL,
      title TEXT NOT NULL,
      date TEXT NOT NULL,
      time TEXT NOT NULL,
      participants TEXT,
      status TEXT DEFAULT 'PROGRAMADA',
      notes TEXT,
      agreements TEXT,
      pending_tasks TEXT,
      proposed_slots TEXT,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (wedding_id) REFERENCES weddings(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS timeline_events (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL,
      time TEXT NOT NULL,
      activity TEXT NOT NULL,
      location TEXT,
      responsible TEXT,
      notes TEXT,
      status TEXT DEFAULT 'PENDIENTE',
      order_index INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (wedding_id) REFERENCES weddings(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT DEFAULT 'Logística',
      responsible TEXT,
      due_date TEXT,
      priority TEXT DEFAULT 'Media',
      status TEXT DEFAULT 'Pendiente',
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (wedding_id) REFERENCES weddings(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL,
      category TEXT NOT NULL,
      original_name TEXT NOT NULL,
      stored_filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      notes TEXT,
      uploaded_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (wedding_id) REFERENCES weddings(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      wedding_id TEXT,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      wedding_id TEXT,
      user_id TEXT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      read INTEGER DEFAULT 0,
      link TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS catalogs (
      key TEXT PRIMARY KEY,
      values_json TEXT NOT NULL
    );
  `);

  try {
    db.exec('ALTER TABLE weddings ADD COLUMN floor_plan_url TEXT;');
  } catch {
    // Column already exists
  }

  try {
    db.exec('ALTER TABLE weddings ADD COLUMN cover_photo_url TEXT;');
  } catch {
    // Column already exists
  }

  try {
    db.exec("ALTER TABLE weddings ADD COLUMN cover_photo_position TEXT DEFAULT 'center 50%';");
  } catch {
    // Column already exists
  }

  try {
    db.exec('ALTER TABLE notifications ADD COLUMN creator_id TEXT;');
  } catch {
    // Column already exists
  }

  try {
    db.exec("ALTER TABLE religious_ceremony ADD COLUMN requirements_status TEXT DEFAULT '[]';");
  } catch {
    // Column already exists
  }

  try {
    db.exec('ALTER TABLE vendors ADD COLUMN arrived INTEGER DEFAULT 0;');
  } catch {
    // Column already exists
  }

  try {
    db.exec('ALTER TABLE vendors ADD COLUMN arrived_at TEXT;');
  } catch {
    // Column already exists
  }

  try {
    db.exec("ALTER TABLE timeline_events ADD COLUMN day_type TEXT DEFAULT 'BODA';");
  } catch {
    // Column already exists
  }

  try {
    db.exec("ALTER TABLE guests ADD COLUMN priority TEXT DEFAULT 'Media';");
  } catch {
    // Column already exists
  }

  try {
    db.exec('ALTER TABLE vendors ADD COLUMN payment_due_date TEXT;');
  } catch {
    // Column already exists
  }

  try {
    db.exec('ALTER TABLE vendors ADD COLUMN team_responsible TEXT;');
  } catch {
    // Column already exists
  }

  try {
    db.exec("ALTER TABLE guests ADD COLUMN whatsapp_status TEXT DEFAULT 'NO_ENVIADO';");
  } catch {
    // Column already exists
  }

  try {
    db.exec('ALTER TABLE guests ADD COLUMN last_whatsapp_sent_at TEXT;');
  } catch {
    // Column already exists
  }

  try {
    db.exec('ALTER TABLE guests ADD COLUMN whatsapp_message_id TEXT;');
  } catch {
    // Column already exists
  }

  try {
    db.exec('ALTER TABLE civil_ceremony ADD COLUMN has_music INTEGER DEFAULT 0;');
  } catch {
    // Column already exists
  }

  try {
    db.exec("ALTER TABLE civil_ceremony ADD COLUMN music_songs TEXT DEFAULT '[]';");
  } catch {
    // Column already exists
  }

  try {
    db.exec("ALTER TABLE meetings ADD COLUMN accepted_by TEXT DEFAULT '[]';");
  } catch {
    // Column already exists
  }

  try {
    db.exec('ALTER TABLE meetings ADD COLUMN meet_url TEXT;');
  } catch {
    // Column already exists
  }

  try {
    db.exec('ALTER TABLE meetings ADD COLUMN summary TEXT;');
  } catch {
    // Column already exists
  }

  try {
    db.exec('ALTER TABLE timeline_events ADD COLUMN completed_by TEXT;');
  } catch {
    // Column already exists
  }

  try {
    db.exec('ALTER TABLE timeline_events ADD COLUMN completed_at TEXT;');
  } catch {
    // Column already exists
  }

  try {
    db.exec("ALTER TABLE calendar_events ADD COLUMN checklist TEXT DEFAULT '[]';");
  } catch {
    // Column already exists
  }

  try {
    db.exec('ALTER TABLE users ADD COLUMN avatar_url TEXT;');
  } catch {
    // Column already exists
  }

  try {
    db.exec('ALTER TABLE users ADD COLUMN salutation TEXT;');
  } catch {
    // Column already exists
  }

  try {
    db.exec('ALTER TABLE users ADD COLUMN vlb_access INTEGER DEFAULT 0;');
  } catch {
    // Column already exists
  }

  // Weddings - Invitation & Event Details Migrations
  try {
    db.exec("ALTER TABLE weddings ADD COLUMN invitation_type TEXT DEFAULT 'LINK';");
  } catch {}
  try {
    db.exec('ALTER TABLE weddings ADD COLUMN invitation_url TEXT;');
  } catch {}
  try {
    db.exec('ALTER TABLE weddings ADD COLUMN invitation_pdf_url TEXT;');
  } catch {}
  try {
    db.exec('ALTER TABLE weddings ADD COLUMN invitation_pdf_filename TEXT;');
  } catch {}
  try {
    db.exec('ALTER TABLE weddings ADD COLUMN dress_code TEXT;');
  } catch {}
  try {
    db.exec('ALTER TABLE weddings ADD COLUMN no_children INTEGER DEFAULT 0;');
  } catch {}

  // Weddings - Scheduled WhatsApp Broadcasts (7-day reminder & Day-of Seating)
  try {
    db.exec("ALTER TABLE weddings ADD COLUMN reminder_7days_enabled INTEGER DEFAULT 1;");
  } catch {}
  try {
    db.exec("ALTER TABLE weddings ADD COLUMN reminder_7days_time TEXT DEFAULT '11:00';");
  } catch {}
  try {
    db.exec("ALTER TABLE weddings ADD COLUMN reminder_7days_status TEXT DEFAULT 'PENDING';");
  } catch {}
  try {
    db.exec("ALTER TABLE weddings ADD COLUMN reminder_7days_sent_at TEXT;");
  } catch {}
  try {
    db.exec("ALTER TABLE weddings ADD COLUMN reminder_template_text TEXT;");
  } catch {}
  try {
    db.exec("ALTER TABLE weddings ADD COLUMN dayof_seating_enabled INTEGER DEFAULT 1;");
  } catch {}
  try {
    db.exec("ALTER TABLE weddings ADD COLUMN dayof_seating_time TEXT DEFAULT '12:00';");
  } catch {}
  try {
    db.exec("ALTER TABLE weddings ADD COLUMN dayof_seating_status TEXT DEFAULT 'PENDING';");
  } catch {}
  try {
    db.exec("ALTER TABLE weddings ADD COLUMN dayof_seating_sent_at TEXT;");
  } catch {}
  try {
    db.exec("ALTER TABLE weddings ADD COLUMN seating_template_text TEXT;");
  } catch {}
  try {
    db.exec("ALTER TABLE weddings ADD COLUMN event_type TEXT DEFAULT 'Boda Completa';");
  } catch {}
  try {
    db.exec("ALTER TABLE weddings ADD COLUMN has_whatsapp_rsvp INTEGER DEFAULT 0;");
  } catch {}
  try {
    db.exec("ALTER TABLE weddings ADD COLUMN has_layout_2d INTEGER DEFAULT 0;");
  } catch {}
  try {
    db.exec("ALTER TABLE weddings ADD COLUMN whatsapp_sending_blocked INTEGER DEFAULT 0;");
  } catch {}
  try {
    db.exec("ALTER TABLE weddings ADD COLUMN allow_novios_rsvp INTEGER DEFAULT NULL;");
  } catch {}
  try {
    db.exec("ALTER TABLE weddings ADD COLUMN novios_studio_json TEXT DEFAULT '{}';");
  } catch {}
  try {
    db.exec("ALTER TABLE weddings ADD COLUMN is_locked_for_novios INTEGER DEFAULT 0;");
  } catch {}
  try {
    db.exec("ALTER TABLE weddings ADD COLUMN final_snapshot_json TEXT;");
  } catch {}
  try {
    db.exec("ALTER TABLE weddings ADD COLUMN final_snapshot_at TEXT;");
  } catch {}
  try {
    db.exec("ALTER TABLE weddings ADD COLUMN whatsapp_group_url TEXT;");
  } catch {}
  try {
    db.exec("ALTER TABLE guests ADD COLUMN pass_token TEXT;");
  } catch {}
  try {
    db.exec("ALTER TABLE guests ADD COLUMN checked_in INTEGER DEFAULT 0;");
  } catch {}
  try {
    db.exec("ALTER TABLE guests ADD COLUMN checked_in_count INTEGER DEFAULT 0;");
  } catch {}
  try {
    db.exec("ALTER TABLE guests ADD COLUMN checked_in_at TEXT;");
  } catch {}
  try {
    db.exec("ALTER TABLE guests ADD COLUMN checked_in_by TEXT;");
  } catch {}
  try {
    db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_guests_pass_token ON guests(pass_token);");
  } catch {}
  // Backfill unique pass_token for existing guests
  try {
    const missingPassGuests = db.prepare("SELECT id FROM guests WHERE pass_token IS NULL OR pass_token = ''").all() as any[];
    if (missingPassGuests.length > 0) {
      const updateToken = db.prepare('UPDATE guests SET pass_token = ? WHERE id = ?');
      for (const g of missingPassGuests) {
        updateToken.run(generatePassToken(), g.id);
      }
    }
  } catch {}
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS checkout_orders (
        id TEXT PRIMARY KEY,
        plan_id TEXT NOT NULL,
        amount REAL NOT NULL,
        partner_1_name TEXT NOT NULL,
        partner_2_name TEXT NOT NULL,
        wedding_date TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT,
        password_hash TEXT NOT NULL,
        status TEXT DEFAULT 'PENDING',
        mp_preference_id TEXT,
        mp_payment_id TEXT,
        created_user_id TEXT,
        created_wedding_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
  } catch {}
  try {
    db.exec("ALTER TABLE checkout_orders ADD COLUMN coupon_code TEXT;");
  } catch {}
  try {
    db.exec("ALTER TABLE checkout_orders ADD COLUMN discount_amount REAL DEFAULT 0;");
  } catch {}
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS discount_coupons (
        id TEXT PRIMARY KEY,
        code TEXT UNIQUE NOT NULL,
        description TEXT,
        discount_type TEXT NOT NULL DEFAULT 'PERCENT',
        discount_value REAL NOT NULL,
        applicable_plan TEXT DEFAULT 'ALL',
        max_uses INTEGER DEFAULT NULL,
        used_count INTEGER DEFAULT 0,
        expires_at TEXT DEFAULT NULL,
        is_active INTEGER DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
  } catch {}

  // Update legacy templates to strictly use "Viva la Bride"
  try {
    db.exec(`
      UPDATE weddings
      SET seating_template_text = REPLACE(seating_template_text, 'Viva la Bride Studio', 'Viva la Bride')
      WHERE seating_template_text LIKE '%Viva la Bride Studio%';
    `);
  } catch {}
  try {
    db.exec(`
      UPDATE weddings
      SET reminder_template_text = REPLACE(reminder_template_text, 'Viva la Bride Studio', 'Viva la Bride')
      WHERE reminder_template_text LIKE '%Viva la Bride Studio%';
    `);
  } catch {}

  // Guests - Automated RSVP Bot Migrations
  try {
    db.exec('ALTER TABLE guests ADD COLUMN dietary_requirements TEXT;');
  } catch {}
  try {
    db.exec('ALTER TABLE guests ADD COLUMN confirmed_places INTEGER DEFAULT 0;');
  } catch {}
  try {
    db.exec("ALTER TABLE guests ADD COLUMN rsvp_step TEXT DEFAULT 'NONE';");
  } catch {}
  try {
    db.exec("ALTER TABLE guests ADD COLUMN reminder_sent_at TEXT;");
  } catch {}
  try {
    db.exec("ALTER TABLE guests ADD COLUMN seating_sent_at TEXT;");
  } catch {}
  try {
    db.exec('ALTER TABLE guests ADD COLUMN is_invited_principal INTEGER DEFAULT 1;');
  } catch {}
  try {
    db.exec('ALTER TABLE guests ADD COLUMN is_invited_civil INTEGER DEFAULT 0;');
  } catch {}
  try {
    db.exec("ALTER TABLE guests ADD COLUMN status_civil TEXT DEFAULT 'Pendiente de confirmar';");
  } catch {}
  try {
    db.exec('ALTER TABLE guests ADD COLUMN confirmed_places_civil INTEGER DEFAULT 0;');
  } catch {}
  try {
    db.exec('ALTER TABLE tables ADD COLUMN width REAL DEFAULT 120;');
  } catch {}
  try {
    db.exec('ALTER TABLE tables ADD COLUMN height REAL DEFAULT 120;');
  } catch {}
  try {
    db.exec('ALTER TABLE tables ADD COLUMN seats_distribution TEXT;');
  } catch {}

  db.exec(`
    CREATE TABLE IF NOT EXISTS calendar_events (
      id TEXT PRIMARY KEY,
      wedding_id TEXT,
      title TEXT NOT NULL,
      event_type TEXT NOT NULL, -- 'PLANNING' | 'CITA_EXTERNA' | 'EVENTO' | 'SERVICIO' | 'OPEN_HOUSE' | 'OTRO'
      date TEXT NOT NULL,
      time TEXT NOT NULL,
      end_time TEXT,
      location TEXT,
      responsible TEXT,
      notes TEXT,
      checklist TEXT DEFAULT '[]',
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (wedding_id) REFERENCES weddings(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_calendar_date ON calendar_events(date);
    CREATE INDEX IF NOT EXISTS idx_calendar_wedding ON calendar_events(wedding_id);

    CREATE TABLE IF NOT EXISTS calendar_tasks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      notes TEXT,
      due_date TEXT,
      location TEXT,
      completed INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS whatsapp_contacts (
      id TEXT PRIMARY KEY,
      phone_number TEXT UNIQUE NOT NULL,
      name TEXT,
      wedding_id TEXT,
      assigned_agent TEXT,
      unread_count INTEGER DEFAULT 0,
      is_archived INTEGER DEFAULT 0,
      last_message_at TEXT,
      last_message_preview TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (wedding_id) REFERENCES weddings(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_whatsapp_contacts_phone ON whatsapp_contacts(phone_number);
    CREATE INDEX IF NOT EXISTS idx_whatsapp_contacts_wedding ON whatsapp_contacts(wedding_id);

    CREATE TABLE IF NOT EXISTS whatsapp_messages (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL,
      guest_id TEXT,
      phone TEXT NOT NULL,
      direction TEXT NOT NULL, -- 'OUTBOUND' | 'INBOUND'
      message_type TEXT NOT NULL, -- 'template' | 'text' | 'interactive' | 'button' | 'image'
      content TEXT NOT NULL,
      template_name TEXT,
      status TEXT DEFAULT 'DELIVERED', -- 'SENT' | 'DELIVERED' | 'READ' | 'FAILED'
      whatsapp_message_id TEXT,
      sender TEXT DEFAULT 'BUSINESS', -- 'CUSTOMER' | 'BUSINESS' | 'AGENT' | 'SYSTEM'
      error_message TEXT,
      raw_payload TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (wedding_id) REFERENCES weddings(id) ON DELETE CASCADE,
      FOREIGN KEY (guest_id) REFERENCES guests(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_wamid ON whatsapp_messages(whatsapp_message_id);
    CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_phone ON whatsapp_messages(phone);
    CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_wedding ON whatsapp_messages(wedding_id);
  `);

  try {
    db.exec("ALTER TABLE whatsapp_messages ADD COLUMN sender TEXT DEFAULT 'BUSINESS';");
  } catch {
    // Column already exists
  }

  try {
    db.exec('ALTER TABLE whatsapp_messages ADD COLUMN error_message TEXT;');
  } catch {
    // Column already exists
  }

  try {
    db.exec('ALTER TABLE whatsapp_messages ADD COLUMN raw_payload TEXT;');
  } catch {
    // Column already exists
  }

  try {
    db.exec('ALTER TABLE whatsapp_contacts ADD COLUMN is_archived INTEGER DEFAULT 0;');
  } catch {
    // Column already exists
  }

  const defaultPhases = [
    { id: 'phase1_internal_team', name: 'Fase 1: Operación Equipo VLB (Bodas, Invitados, Mesas, Proveedores, Pagos)', enabled: true },
    { id: 'phase2_novios_portal', name: 'Fase 2: Portal de Novios, Reuniones, Timeline y Checklist', enabled: true },
    { id: 'phase3_sensitive_docs', name: 'Fase 3: Documentos Privados, Reportes Avanzados e Integraciones', enabled: true }
  ];
  db.prepare('INSERT OR IGNORE INTO catalogs (key, values_json) VALUES (?, ?)').run('system_phases', JSON.stringify(defaultPhases));

  const defaultCalendarRolePermissions = {
    COORDINADOR: ['PLANNING', 'CITA_EXTERNA', 'BODA', 'OPEN_HOUSE', 'SERVICIO', 'PAPELERIA', 'OTRO'],
    STAFF: ['SERVICIO'],
    NOVIOS: ['PLANNING', 'BODA']
  };
  db.prepare('INSERT OR IGNORE INTO catalogs (key, values_json) VALUES (?, ?)').run('calendar_role_permissions', JSON.stringify(defaultCalendarRolePermissions));

  const defaultCivilRequirements = [
    'Solicitud de matrimonio civil requisitada',
    'Actas de nacimiento certificadas y actualizadas de ambos novios',
    'Identificación oficial vigente (INE / Pasaporte) de ambos novios',
    'Identificación oficial vigente (INE) de los 4 testigos',
    'Análisis clínicos prenupciales y certificado médico',
    'Constancia de no deudor alimentario (REDAM)',
    'Pago de derechos de Registro Civil y Juez'
  ];
  db.prepare('INSERT OR IGNORE INTO catalogs (key, values_json) VALUES (?, ?)').run('master_civil_requirements', JSON.stringify(defaultCivilRequirements));

  const defaultReligiousRequirements = [
    'Fe de bautismo actualizada (vigencia menor a 6 meses) de ambos novios',
    'Certificado de confirmación de ambos novios',
    'Actas de nacimiento y fotografías para expediente parroquial',
    'Constancia de pláticas prematrimoniales',
    'Presentación matrimonial canónica con testigos',
    'Traslado de amonestaciones / exhorto parroquial (si aplica)',
    'Liquidación de arancel parroquial y apartado de templo'
  ];
  db.prepare('INSERT OR IGNORE INTO catalogs (key, values_json) VALUES (?, ?)').run('master_religious_requirements', JSON.stringify(defaultReligiousRequirements));

  const defaultMasterChecklist = [
    // === ETAPA: 12 - 16 meses ===
    { title: 'Fijar fecha de la boda', category: '12 - 16 meses', priority: 'Alta', responsible: 'Novios & VLB' },
    { title: 'Separar iglesia', category: '12 - 16 meses', priority: 'Alta', responsible: 'Novios & VLB' },
    { title: 'Hacer lista de invitados (Registro de invitados)', category: '12 - 16 meses', priority: 'Alta', responsible: 'Novios' },
    { title: 'Separar lugar para la recepción', category: '12 - 16 meses', priority: 'Alta', responsible: 'Novios & VLB' },
    { title: 'Definir el estilo y detalles deseados para la boda (moodboard con VLB)', category: '12 - 16 meses', priority: 'Alta', responsible: 'VLB Studio & Novios' },
    { title: 'Buscar proveedores de música para recepción', category: '12 - 16 meses', priority: 'Media', responsible: 'VLB Studio' },
    { title: 'Contratar el registro civil', category: '12 - 16 meses', priority: 'Alta', responsible: 'Novios & VLB' },
    { title: 'Contratar foto y video', category: '12 - 16 meses', priority: 'Alta', responsible: 'Novios & VLB' },
    { title: 'Buscar padres para la ceremonia', category: '12 - 16 meses', priority: 'Media', responsible: 'Novios' },
    { title: 'Elaborar un presupuesto inicial (Formato de Presupuesto)', category: '12 - 16 meses', priority: 'Alta', responsible: 'VLB Studio & Novios' },
    { title: 'Hacer un horario tentativo del día de la boda', category: '12 - 16 meses', priority: 'Media', responsible: 'VLB Studio' },
    { title: 'Definir estilo de despedida de soltera y fecha estimada', category: '12 - 16 meses', priority: 'Media', responsible: 'Novia' },
    { title: 'Definir lugar para despedidas y estimado de invitados', category: '12 - 16 meses', priority: 'Media', responsible: 'Novios' },
    { title: 'Empezar a buscar vestido de novia y accesorios', category: '12 - 16 meses', priority: 'Alta', responsible: 'Novia' },
    { title: 'Sesión de arranque VLB - 1 / (Integral 1)', category: '12 - 16 meses', priority: 'Alta', responsible: 'VLB Studio' },

    // === ETAPA: 10 - 11 meses ===
    { title: 'Revisar con iglesia la papelería que se necesita', category: '10 - 11 meses', priority: 'Alta', responsible: 'Novios' },
    { title: 'Ir viendo el modelo del vestido de novia', category: '10 - 11 meses', priority: 'Media', responsible: 'Novia' },
    { title: 'Buscar y contratar florista y/o decorador', category: '10 - 11 meses', priority: 'Alta', responsible: 'VLB Studio & Novios' },
    { title: 'Cotizar y separar lugar para despedida de soltera', category: '10 - 11 meses', priority: 'Media', responsible: 'Novia' },
    { title: 'Cotizar y separar los servicios que no tenga el recinto como por ejemplo: tarima para el grupo, pista de baile, mobiliario, etc', category: '10 - 11 meses', priority: 'Alta', responsible: 'VLB Studio' },
    { title: 'Separar maquillaje y peinado', category: '10 - 11 meses', priority: 'Alta', responsible: 'Novia' },
    { title: 'Confirmar música para recepción y dar anticipo', category: '10 - 11 meses', priority: 'Alta', responsible: 'Novios & VLB' },
    { title: 'Confirmar música para iglesia y dar anticipo', category: '10 - 11 meses', priority: 'Alta', responsible: 'Novios & VLB' },
    { title: 'Sesión seguimiento VLB - 2', category: '10 - 11 meses', priority: 'Alta', responsible: 'VLB Studio' },

    // === ETAPA: 8 - 9 meses ===
    { title: 'Definir arreglos florales de la iglesia, casa de la novia, ramos y carro', category: '8 - 9 meses', priority: 'Alta', responsible: 'VLB Studio & Novios' },
    { title: 'Definir decoración de mesa de novios', category: '8 - 9 meses', priority: 'Media', responsible: 'VLB Studio & Novios' },
    { title: 'Junta con florista de iglesia y recepción', category: '8 - 9 meses', priority: 'Alta', responsible: 'VLB Studio & Novios' },
    { title: 'Agendar sesión Save the Date', category: '8 - 9 meses', priority: 'Media', responsible: 'Novios' },
    { title: 'Separar vestido de novia', category: '8 - 9 meses', priority: 'Alta', responsible: 'Novia' },
    { title: 'Comprar accesorios de la novia: tocado, velo y zapatos', category: '8 - 9 meses', priority: 'Media', responsible: 'Novia' },
    { title: 'Buscar parroquia para las pláticas matrimoniales', category: '8 - 9 meses', priority: 'Alta', responsible: 'Novios' },
    { title: 'Hacer la selección de los padrinos para matrimonio civil y religioso', category: '8 - 9 meses', priority: 'Media', responsible: 'Novios' },
    { title: 'Ir preparando los papeles para la presentación para luego actualizarlos', category: '8 - 9 meses', priority: 'Alta', responsible: 'Novios' },
    { title: 'Acta de Bautismo', category: '8 - 9 meses', priority: 'Alta', responsible: 'Novios' },
    { title: 'Confirmación', category: '8 - 9 meses', priority: 'Alta', responsible: 'Novios' },
    { title: 'Acta de Nacimiento', category: '8 - 9 meses', priority: 'Alta', responsible: 'Novios' },
    { title: 'Definir estilo de invitación para boda', category: '8 - 9 meses', priority: 'Media', responsible: 'Novios & VLB' },
    { title: 'Revisar la lista inicial de invitados y ajustar si es necesario', category: '8 - 9 meses', priority: 'Alta', responsible: 'Novios' },
    { title: 'Contratar o planear luna de miel', category: '8 - 9 meses', priority: 'Media', responsible: 'Novios' },
    { title: 'Sacar visas y actualizar pasaportes para la luna de miel (si aplica)', category: '8 - 9 meses', priority: 'Media', responsible: 'Novios' },
    { title: 'Contratar mesa de postres, queso o botana para la boda y para la despedida de soltera', category: '8 - 9 meses', priority: 'Media', responsible: 'Novios & VLB' },
    { title: 'Comprar los anillos, arras y lazo', category: '8 - 9 meses', priority: 'Alta', responsible: 'Novios' },
    { title: 'Hacer mesa de regalos', category: '8 - 9 meses', priority: 'Media', responsible: 'Novios' },
    { title: 'Contratar carro para los novios el día de la boda', category: '8 - 9 meses', priority: 'Media', responsible: 'Novios & VLB' },
    { title: 'Cotizar y separar regalos para la despedida de soltera, música, pastel, show.', category: '8 - 9 meses', priority: 'Media', responsible: 'Novia' },
    { title: 'Mandar hacer la tarjeta de invitación para los testigos civil e iglesia y los padrinos', category: '8 - 9 meses', priority: 'Media', responsible: 'Novios' },
    { title: 'Sesión seguimiento VLB - 3', category: '8 - 9 meses', priority: 'Alta', responsible: 'VLB Studio' },

    // === ETAPA: 6 - 7 meses ===
    { title: 'Invitar al padre que los va a casar', category: '6 - 7 meses', priority: 'Alta', responsible: 'Novios' },
    { title: 'Mandar a hacer las invitaciones', category: '6 - 7 meses', priority: 'Alta', responsible: 'Novios & VLB' },
    { title: 'Cotizar y contratar vinos y licores adicionales para la boda', category: '6 - 7 meses', priority: 'Media', responsible: 'Novios & VLB' },
    { title: 'Contratar el pastel', category: '6 - 7 meses', priority: 'Media', responsible: 'Novios & VLB' },
    { title: 'Ponerse de acuerdo con las otras novias para compartir decoración (si aplica)', category: '6 - 7 meses', priority: 'Media', responsible: 'Novia' },
    { title: 'Contratar proveedor de iluminación para la boda (si aplica)', category: '6 - 7 meses', priority: 'Media', responsible: 'VLB Studio' },
    { title: 'Contratar proveedor de detalles especiales para ceremonia - happenings', category: '6 - 7 meses', priority: 'Media', responsible: 'VLB Studio' },
    { title: 'Planear y comprar los juegos y premios para despedida de soltera', category: '6 - 7 meses', priority: 'Media', responsible: 'Novia' },
    { title: 'Mandar a hacer invitaciones para la despedida de soltera', category: '6 - 7 meses', priority: 'Media', responsible: 'Novia' },
    { title: 'Agendar cita con maquillista para prueba - mismo día del save the date', category: '6 - 7 meses', priority: 'Media', responsible: 'Novia' },
    { title: 'Sesión Save the Date', category: '6 - 7 meses', priority: 'Media', responsible: 'Novios' },
    { title: 'Definir ropa y accesorios para sesión Save the Date', category: '6 - 7 meses', priority: 'Media', responsible: 'Novios' },
    { title: 'Ir viendo vestido para las mamás - para despedida de soltera', category: '6 - 7 meses', priority: 'Media', responsible: 'Novios' },
    { title: 'Comprar arras con su cofre', category: '6 - 7 meses', priority: 'Alta', responsible: 'Novios' },
    { title: 'Comprar el lazo', category: '6 - 7 meses', priority: 'Alta', responsible: 'Novios' },
    { title: 'Comprar anillos de boda', category: '6 - 7 meses', priority: 'Alta', responsible: 'Novios' },
    { title: 'Acudir a pláticas prematrimoniales', category: '6 - 7 meses', priority: 'Alta', responsible: 'Novios' },
    { title: 'Sesión seguimiento VLB - 4 / (Integral 2)', category: '6 - 7 meses', priority: 'Alta', responsible: 'VLB Studio' },
    { title: 'Sesión seguimiento VLB - 5', category: '6 - 7 meses', priority: 'Alta', responsible: 'VLB Studio' },

    // === ETAPA: 4 - 5 meses ===
    { title: 'Pedirle solicitud de matrimonio al juez', category: '4 - 5 meses', priority: 'Alta', responsible: 'Novios' },
    { title: 'Hacer la despedida de soltera (cuadrar con maquillista para ir haciendo pruebas)', category: '4 - 5 meses', priority: 'Media', responsible: 'Novia' },
    { title: 'Cotizar y buscar vestidos para los pajecitos y las damas', category: '4 - 5 meses', priority: 'Media', responsible: 'Novia' },
    { title: 'Enviar las invitaciones foráneas', category: '4 - 5 meses', priority: 'Alta', responsible: 'Novios' },
    { title: 'Planear los regalos para testigos y padrinos (si aplica)', category: '4 - 5 meses', priority: 'Media', responsible: 'Novios' },
    { title: 'Reservar el cuarto de hotel para la noche de bodas', category: '4 - 5 meses', priority: 'Alta', responsible: 'Novios' },
    { title: 'Reservar el cuarto de hotel para getting ready (si aplica)', category: '4 - 5 meses', priority: 'Media', responsible: 'Novios' },
    { title: 'Hacer pedido de las pantuflas y termos', category: '4 - 5 meses', priority: 'Media', responsible: 'Novios & VLB' },
    { title: 'Organizar despedida formal novio', category: '4 - 5 meses', priority: 'Media', responsible: 'Novio' },
    { title: 'Degustación para despedida formal novia', category: '4 - 5 meses', priority: 'Media', responsible: 'Novia' },
    { title: 'Definir lugar y logística para First Look (si aplica)', category: '4 - 5 meses', priority: 'Media', responsible: 'Novios & VLB' },
    { title: 'Confirmar servicio de valet parking (si aplica)', category: '4 - 5 meses', priority: 'Media', responsible: 'VLB Studio & Novios' },
    { title: 'Definir audio, música y votos o ritual para ceremonia civil (si aplica)', category: '4 - 5 meses', priority: 'Media', responsible: 'Novios & VLB' },
    { title: 'Sesión seguimiento VLB - 8', category: '4 - 5 meses', priority: 'Alta', responsible: 'VLB Studio' },
    { title: 'Sesión seguimiento VLB - 9', category: '4 - 5 meses', priority: 'Alta', responsible: 'VLB Studio' },

    // === ETAPA: 2 - 3 meses ===
    { title: 'Buscar traje para novio', category: '2 - 3 meses', priority: 'Alta', responsible: 'Novio' },
    { title: 'Comprar maletas para la luna de miel', category: '2 - 3 meses', priority: 'Media', responsible: 'Novios' },
    { title: 'Cita de degustación', category: '2 - 3 meses', priority: 'Alta', responsible: 'VLB Studio & Novios' },
    { title: 'Mandar a hacer los menús y números de mesa', category: '2 - 3 meses', priority: 'Media', responsible: 'VLB Studio & Novios' },
    { title: 'Escoger las lecturas y repertorio para la misa', category: '2 - 3 meses', priority: 'Media', responsible: 'Novios' },
    { title: 'Definir los temas principales: vals de los novios, papá de la novia, mamá del novio', category: '2 - 3 meses', priority: 'Alta', responsible: 'Novios' },
    { title: 'Definir canción de entrada de novios y canción de cierre de fiesta', category: '2 - 3 meses', priority: 'Alta', responsible: 'Novios' },
    { title: 'Definir accesorios de salida de ceremonia, álbum de firmas y caja de sobres', category: '2 - 3 meses', priority: 'Media', responsible: 'Novios & VLB' },
    { title: 'Definir botella y copas de brindis para novios y getting ready', category: '2 - 3 meses', priority: 'Media', responsible: 'Novios' },
    { title: 'Definir artículos de animación y capitanes de mesa (si aplica)', category: '2 - 3 meses', priority: 'Media', responsible: 'Novios & VLB' },
    { title: 'Definir pista de baile — color y/o diseño (si aplica)', category: '2 - 3 meses', priority: 'Media', responsible: 'Novios & VLB' },
    { title: 'Definir ramo para la Virgen y boutonniere del novio (si aplica)', category: '2 - 3 meses', priority: 'Media', responsible: 'Novios & VLB' },
    { title: 'Prueba de maquillaje y peinado', category: '2 - 3 meses', priority: 'Alta', responsible: 'Novia' },
    { title: 'Pedir agenda para la prueba del vestido de novia', category: '2 - 3 meses', priority: 'Alta', responsible: 'Novia' },
    { title: 'Comprar la liga (si aplica)', category: '2 - 3 meses', priority: 'Media', responsible: 'Novia' },
    { title: 'Acordar con el fotógrafo el itinerario para la boda y pedirle sugerencias de locaciones para la sesión de novios', category: '2 - 3 meses', priority: 'Alta', responsible: 'VLB Studio & Novios' },
    { title: 'Enviar invitaciones locales', category: '2 - 3 meses', priority: 'Alta', responsible: 'Novios' },
    { title: 'Seleccionar música para la cena', category: '2 - 3 meses', priority: 'Media', responsible: 'Novios' },
    { title: 'Mamás y hermanas hacer citas de maquillaje y peinado para la boda', category: '2 - 3 meses', priority: 'Media', responsible: 'Novios' },
    { title: 'Hacer asignación de lectores e involucrados en la misa', category: '2 - 3 meses', priority: 'Alta', responsible: 'Novios' },
    { title: 'Despedida informal novia', category: '2 - 3 meses', priority: 'Media', responsible: 'Novia' },
    { title: 'Terminar el archivo de invitados para las confirmaciones', category: '2 - 3 meses', priority: 'Alta', responsible: 'Novios & VLB' },
    { title: 'Acudir a presentación religiosa con testigos (2 personas por cada novio)', category: '2 - 3 meses', priority: 'Alta', responsible: 'Novios' },
    { title: 'Sesión seguimiento VLB - 10 / (Integral 3)', category: '2 - 3 meses', priority: 'Alta', responsible: 'VLB Studio' },
    { title: 'Sesión seguimiento VLB - 11', category: '2 - 3 meses', priority: 'Alta', responsible: 'VLB Studio' },

    // === ETAPA: 1 mes ===
    { title: 'Preparar pago del salón antes de la boda', category: '1 mes', priority: 'Alta', responsible: 'Novios' },
    { title: 'Confirmaciones de invitados', category: '1 mes', priority: 'Alta', responsible: 'VLB Studio & Novios' },
    { title: 'Hacer la canasta del baño para damas y caballeros', category: '1 mes', priority: 'Media', responsible: 'Novios' },
    { title: 'Mamás, hermanas, damas y pajecitos recoger los vestidos y últimos ajustes', category: '1 mes', priority: 'Media', responsible: 'Novios' },
    { title: 'Últimos pagos de proveedores', category: '1 mes', priority: 'Alta', responsible: 'Novios' },
    { title: 'Entrega de los regalos a testigos civil, iglesia y padrinos', category: '1 mes', priority: 'Media', responsible: 'Novios' },
    { title: 'Última prueba de vestido de novia', category: '1 mes', priority: 'Alta', responsible: 'Novia' },
    { title: 'Agendar facial', category: '1 mes', priority: 'Media', responsible: 'Novia' },
    { title: 'Rentar traje de novio', category: '1 mes', priority: 'Alta', responsible: 'Novio' },
    { title: 'Comprar accesorios del novio (zapatos, mancuernillas, calcetas y perfume)', category: '1 mes', priority: 'Media', responsible: 'Novio' },
    { title: 'Comprar zapatos cómodos extras, perfume y batas de getting ready para novia', category: '1 mes', priority: 'Media', responsible: 'Novia' },
    { title: 'Entregar documentos en iglesia', category: '1 mes', priority: 'Alta', responsible: 'Novios' },
    { title: 'Sesión seguimiento VLB - 12 / (Integral 4)', category: '1 mes', priority: 'Alta', responsible: 'VLB Studio' },

    // === ETAPA: 15 días ===
    { title: '2da prueba del vestido de novia', category: '15 días', priority: 'Alta', responsible: 'Novia' },
    { title: 'Recoger anillos', category: '15 días', priority: 'Alta', responsible: 'Novios' },
    { title: 'Poner arras, anillos y lazo en cofrecitos', category: '15 días', priority: 'Alta', responsible: 'Novios' },
    { title: 'Hacerse los análisis de sangre y entregar la papelería al juez', category: '15 días', priority: 'Alta', responsible: 'Novios' },
    { title: 'Ir a recoger la carta de traslado', category: '15 días', priority: 'Alta', responsible: 'Novios' },
    { title: 'Avisarle a los involucrados de la misa y mandarle las lecturas', category: '15 días', priority: 'Media', responsible: 'Novios' },
    { title: 'Terminar asignación de mesas', category: '15 días', priority: 'Alta', responsible: 'Novios & VLB' },
    { title: 'Confirmar al salón número final de invitados', category: '15 días', priority: 'Alta', responsible: 'VLB Studio & Novios' },
    { title: 'Hacer cita para la manicura, pedicura y depilación', category: '15 días', priority: 'Media', responsible: 'Novia' },
    { title: 'Mandar a limpiar el anillo de compromiso', category: '15 días', priority: 'Media', responsible: 'Novia' },
    { title: 'Cita con el padre que los va a casar', category: '15 días', priority: 'Alta', responsible: 'Novios' },
    { title: 'Rentar traje de papás y hermanos ** EL NOVIO DEBE PROBARSE EL TRAJE **', category: '15 días', priority: 'Alta', responsible: 'Novio' },
    { title: 'Recordar y aclarar últimos pagos a todos los que se contrataron (video, foto, estantes, música, coro, meseros)', category: '15 días', priority: 'Alta', responsible: 'VLB Studio & Novios' },
    { title: 'Pisar los zapatos de la novia y amoldarlos', category: '15 días', priority: 'Media', responsible: 'Novia' },
    { title: 'Preparar canastas y kit de tocadores para damas y caballeros', category: '15 días', priority: 'Media', responsible: 'Novios' },
    { title: 'Confirmar con la florista la hora de envío o pick up de los ramos', category: '15 días', priority: 'Alta', responsible: 'VLB Studio' },
    { title: 'Confirmar con fotógrafo hora de llegada, sesión familiar y hora de inicio con maquillista', category: '15 días', priority: 'Alta', responsible: 'VLB Studio & Novios' },
    { title: 'Acudir a la iglesia a entregar carta de traslado y acta de matrimonio o información de testigos', category: '15 días', priority: 'Alta', responsible: 'Novios' },
    { title: 'Sesión seguimiento VLB - 13', category: '15 días', priority: 'Alta', responsible: 'VLB Studio' },

    // === ETAPA: 1 semana ===
    { title: 'Corte de cabello del novio (si aplica)', category: '1 semana', priority: 'Media', responsible: 'Novio' },
    { title: 'Checar con el lugar de la recepción los últimos pendientes', category: '1 semana', priority: 'Alta', responsible: 'VLB Studio & Novios' },
    { title: 'Recoger vestido de novia y de la mamá', category: '1 semana', priority: 'Alta', responsible: 'Novia' },
    { title: 'Confesarse los novios y toda la familia (para ceremonia religiosa)', category: '1 semana', priority: 'Media', responsible: 'Novios' },
    { title: 'Confirmar hora un día antes de: Manicure', category: '1 semana', priority: 'Media', responsible: 'Novia' },
    { title: 'Confirmar hora un día antes de: Pedicure', category: '1 semana', priority: 'Media', responsible: 'Novia' },
    { title: 'Confirmar hora un día antes de: Facial', category: '1 semana', priority: 'Media', responsible: 'Novia' },
    { title: 'Confirmar hora un día antes de: Masaje', category: '1 semana', priority: 'Media', responsible: 'Novia' },
    { title: 'Confirmar hora un día antes de: Maquillaje', category: '1 semana', priority: 'Alta', responsible: 'Novia' },
    { title: 'Confirmar hora un día antes de: Peinado', category: '1 semana', priority: 'Alta', responsible: 'Novia' },
    { title: 'Tener listo kit de emergencia de novia', category: '1 semana', priority: 'Alta', responsible: 'Novia' },
    { title: 'Preparar maleta de los novios, kit SOS y kit de retoque para la boda', category: '1 semana', priority: 'Alta', responsible: 'Novios' },
    { title: 'Preparar sobres con el resto de las contrataciones a liquidar ese día', category: '1 semana', priority: 'Alta', responsible: 'Novios' },
    { title: 'Preparar sobre de gratificación para el sacerdote (si aplica)', category: '1 semana', priority: 'Alta', responsible: 'Novios' },
    { title: 'Hacer sobres para las propinas de meseros, alimento staff y valet parking (si aplica)', category: '1 semana', priority: 'Alta', responsible: 'Novios' },
    { title: 'Sesión final de planeación y revisión de minuto a minuto', category: '1 semana', priority: 'Alta', responsible: 'Lazo Studio' },
    { title: 'Entrega de artículos y detalles para el evento a Lazo Studio', category: '1 semana', priority: 'Alta', responsible: 'Lazo Studio' }
  ].map(t => ({ ...t, event_type: 'Boda Completa' }));

  const defaultCivilChecklist = [
    { title: 'Lugar para ceremonia civil', category: 'Trámites y Documentación Civil', priority: 'Alta', event_type: 'Boda Civil' },
    { title: 'Apartado de Juez del Registro Civil', category: 'Trámites y Documentación Civil', priority: 'Alta', event_type: 'Boda Civil' },
    { title: 'Recolección de actas de nacimiento actualizadas', category: 'Trámites y Documentación Civil', priority: 'Alta', event_type: 'Boda Civil' },
    { title: 'Comprobante de domicilio de ambos', category: 'Trámites y Documentación Civil', priority: 'Alta', event_type: 'Boda Civil' },
    { title: 'Exámenes prenupciales y certificados médicos', category: 'Trámites y Documentación Civil', priority: 'Alta', event_type: 'Boda Civil' },
    { title: 'Definición de testigos con identificaciones', category: 'Trámites y Documentación Civil', priority: 'Alta', event_type: 'Boda Civil' },
    { title: 'Pago de derechos de Registro Civil', category: 'Trámites y Documentación Civil', priority: 'Alta', event_type: 'Boda Civil' },
    { title: 'Elección de régimen patrimonial', category: 'Trámites y Documentación Civil', priority: 'Alta', event_type: 'Boda Civil' },
    { title: 'Vestimenta nupcial civil y estilismo', category: '3 - 4 meses', priority: 'Alta', event_type: 'Boda Civil' },
    { title: 'Selección de restaurante / salón para brindis o comida', category: '3 - 4 meses', priority: 'Alta', event_type: 'Boda Civil' },
    { title: 'Fotógrafo para ceremonia civil y sesión íntima', category: '3 - 4 meses', priority: 'Media', event_type: 'Boda Civil' },
    { title: 'Diseño y envío de invitaciones', category: '1 - 2 meses', priority: 'Alta', event_type: 'Boda Civil' },
    { title: 'Flores, ramo de novia civil y botonier', category: '1 - 2 meses', priority: 'Media', event_type: 'Boda Civil' },
    { title: 'Pastel o postres y brindis', category: '1 - 2 meses', priority: 'Media', event_type: 'Boda Civil' },
    { title: 'Confirmar asistencia de testigos e invitados', category: 'Semana del evento', priority: 'Alta', event_type: 'Boda Civil' },
    { title: 'Preparar carpeta con documentos originales y pluma', category: 'Semana del evento', priority: 'Alta', event_type: 'Boda Civil' },
    { title: 'Entrega de pagos pendientes a juez y proveedores', category: 'Semana del evento', priority: 'Alta', event_type: 'Boda Civil' }
  ];

  const defaultDespedidaChecklist = [
    { title: 'Definir lista de invitadas y fecha tentativa', category: 'Concepto y Temática', priority: 'Alta', event_type: 'Despedida de Soltera' },
    { title: 'Selección de sede (Restaurante, Terraza, Quinta o Destino)', category: 'Concepto y Temática', priority: 'Alta', event_type: 'Despedida de Soltera' },
    { title: 'Definir temática, dress code y paleta de color', category: 'Concepto y Temática', priority: 'Alta', event_type: 'Despedida de Soltera' },
    { title: 'Diseño y envío de invitación digital con confirmación', category: '2 - 3 meses', priority: 'Alta', event_type: 'Despedida de Soltera' },
    { title: 'Definición de presupuesto y cooperación', category: '2 - 3 meses', priority: 'Alta', event_type: 'Despedida de Soltera' },
    { title: 'Menú, bocadillos y barra de coctelería', category: '2 - 3 meses', priority: 'Media', event_type: 'Despedida de Soltera' },
    { title: 'Contratación de fotógrafo para sesión con amigas', category: '2 - 3 meses', priority: 'Media', event_type: 'Despedida de Soltera' },
    { title: 'Decoración, arco de globos / flores y photo opportunity', category: '1 mes', priority: 'Alta', event_type: 'Despedida de Soltera' },
    { title: 'Pastel o mesa de postres temática', category: '1 mes', priority: 'Media', event_type: 'Despedida de Soltera' },
    { title: 'Juegos y dinámicas de integración', category: '1 mes', priority: 'Media', event_type: 'Despedida de Soltera' },
    { title: 'Detalles de agradecimiento para invitadas', category: '1 mes', priority: 'Media', event_type: 'Despedida de Soltera' },
    { title: 'Confirmación final de invitadas y compras de insumos', category: 'Semana del evento', priority: 'Alta', event_type: 'Despedida de Soltera' },
    { title: 'Preparación de playlist y ambientación musical', category: 'Semana del evento', priority: 'Media', event_type: 'Despedida de Soltera' },
    { title: 'Montaje de decoración y prueba de audio', category: 'Semana del evento', priority: 'Alta', event_type: 'Despedida de Soltera' }
  ];

  const defaultBabyShowerChecklist = [
    { title: 'Definir lista de invitadas y fecha estimada', category: 'Organización y Temática', priority: 'Alta', event_type: 'Baby Shower' },
    { title: 'Selección de locación (Salón, Casa o Restaurante)', category: 'Organización y Temática', priority: 'Alta', event_type: 'Baby Shower' },
    { title: 'Definir temática y paleta de colores', category: 'Organización y Temática', priority: 'Alta', event_type: 'Baby Shower' },
    { title: 'Apertura de mesa de regalos o número de cuenta', category: 'Organización y Temática', priority: 'Media', event_type: 'Baby Shower' },
    { title: 'Diseño y envío de invitaciones digitales', category: '1 - 2 meses', priority: 'Alta', event_type: 'Baby Shower' },
    { title: 'Selección de banquete, brunch o coffee station', category: '1 - 2 meses', priority: 'Alta', event_type: 'Baby Shower' },
    { title: 'Mesa de ambientación, pastel y postres', category: '1 - 2 meses', priority: 'Media', event_type: 'Baby Shower' },
    { title: 'Decoración y arreglos centrales', category: '1 - 2 meses', priority: 'Media', event_type: 'Baby Shower' },
    { title: 'Dinámicas, juegos y premios para ganadores', category: '1 - 2 meses', priority: 'Media', event_type: 'Baby Shower' },
    { title: 'Libro de firmas o mensajes para el bebé', category: 'Semana del evento', priority: 'Media', event_type: 'Baby Shower' },
    { title: 'Confirmación final de asistentes y montaje', category: 'Semana del evento', priority: 'Alta', event_type: 'Baby Shower' },
    { title: 'Detalles o souvenirs de agradecimiento', category: 'Semana del evento', priority: 'Media', event_type: 'Baby Shower' }
  ];

  const defaultOtrosChecklist = [
    { title: 'Definición de concepto, fecha y número de invitados', category: 'Planeación General', priority: 'Alta', event_type: 'Otros' },
    { title: 'Apartado de sede o salón de eventos', category: 'Planeación General', priority: 'Alta', event_type: 'Otros' },
    { title: 'Cotización y contratación de catering y bebidas', category: 'Planeación General', priority: 'Alta', event_type: 'Otros' },
    { title: 'Música, DJ o audio e iluminación', category: 'Planeación General', priority: 'Media', event_type: 'Otros' },
    { title: 'Diseño y envío de invitaciones con confirmación', category: 'Planeación General', priority: 'Alta', event_type: 'Otros' },
    { title: 'Decoración y mobiliario', category: 'Planeación General', priority: 'Media', event_type: 'Otros' },
    { title: 'Confirmación final de asistentes con el proveedor de alimentos', category: 'Semana del evento', priority: 'Alta', event_type: 'Otros' },
    { title: 'Coordinación de montaje, minuto a minuto y accesos', category: 'Semana del evento', priority: 'Alta', event_type: 'Otros' }
  ];

  const defaultXVChecklist = [
    { title: 'Apartado de iglesia y salón de recepción', category: '10 - 12 meses', priority: 'Alta', event_type: 'XV Años' },
    { title: 'Definición de temática, paleta de color y concepto de fiesta', category: '10 - 12 meses', priority: 'Alta', event_type: 'XV Años' },
    { title: 'Selección y diseño del vestido de XV años', category: '10 - 12 meses', priority: 'Alta', event_type: 'XV Años' },
    { title: 'Contratación de foto, video y producción audiovisual', category: '10 - 12 meses', priority: 'Alta', event_type: 'XV Años' },
    { title: 'Selección de chambelanes y damas de honor', category: '6 - 8 meses', priority: 'Alta', event_type: 'XV Años' },
    { title: 'Contratación de coreógrafo para vals y baile sorpresa', category: '6 - 8 meses', priority: 'Alta', event_type: 'XV Años' },
    { title: 'Pruebas de menú para jóvenes y adultos', category: '6 - 8 meses', priority: 'Media', event_type: 'XV Años' },
    { title: 'Diseño y entrega de invitaciones formales', category: '3 - 4 meses', priority: 'Alta', event_type: 'XV Años' },
    { title: 'Prueba de peinado, maquillaje y coronas/tocados', category: '3 - 4 meses', priority: 'Alta', event_type: 'XV Años' },
    { title: 'Definición de show, cabina de fotos o efectos especiales', category: '3 - 4 meses', priority: 'Media', event_type: 'XV Años' },
    { title: 'Ensayos intensivos de coreografía en salón', category: '1 - 2 meses', priority: 'Media', event_type: 'XV Años' },
    { title: 'Cierre de confirmaciones y asignación de mesas', category: '1 - 2 meses', priority: 'Alta', event_type: 'XV Años' },
    { title: 'Diseño de recuerdos y detalles para invitados', category: '1 - 2 meses', priority: 'Media', event_type: 'XV Años' },
    { title: 'Llamada de confirmación técnica a todos los proveedores', category: 'Semana del evento', priority: 'Alta', event_type: 'XV Años' },
    { title: 'Minuto a minuto de entrada, brindis, vals y sorpresas', category: 'Semana del evento', priority: 'Alta', event_type: 'XV Años' },
    { title: 'Revisión final de vestidos, zapatillas y accesorios', category: 'Semana del evento', priority: 'Alta', event_type: 'XV Años' }
  ];

  const allDefaultMasterChecklist = [
    ...defaultMasterChecklist,
    ...defaultCivilChecklist,
    ...defaultDespedidaChecklist,
    ...defaultBabyShowerChecklist,
    ...defaultXVChecklist,
    ...defaultOtrosChecklist
  ];

  db.prepare('INSERT OR IGNORE INTO catalogs (key, values_json) VALUES (?, ?)').run('master_checklist', JSON.stringify(allDefaultMasterChecklist));

  seedInitialData();

  // Keep only 1 example wedding (Sofía & Alejandro) in normal/production environments and sync official VLB Google Sheet checklist
  if (process.env.NODE_ENV !== 'test') {
    try {
      db.prepare('DELETE FROM wedding_assignments WHERE wedding_id = ?').run('wed_valeria_mateo');
      db.prepare('DELETE FROM users WHERE id IN (?, ?)').run('usr_novios_valeria', 'usr_coord_b');
      db.prepare('DELETE FROM weddings WHERE id = ?').run('wed_valeria_mateo');

      // Ensure master_checklist catalog exists, remove deprecated "Checklist General" duplicates, and ensure all 14 reassigned/detail monthly tasks exist in catalog + existing weddings
      const reassignedTasks = [
        { title: 'Definir decoración de mesa de novios', category: '8 - 9 meses', priority: 'Media', responsible: 'VLB Studio & Novios', event_type: 'Boda Completa' },
        { title: 'Definir ropa y accesorios para sesión Save the Date', category: '6 - 7 meses', priority: 'Media', responsible: 'Novios', event_type: 'Boda Completa' },
        { title: 'Definir lugar y logística para First Look (si aplica)', category: '4 - 5 meses', priority: 'Media', responsible: 'Novios & VLB', event_type: 'Boda Completa' },
        { title: 'Confirmar servicio de valet parking (si aplica)', category: '4 - 5 meses', priority: 'Media', responsible: 'VLB Studio & Novios', event_type: 'Boda Completa' },
        { title: 'Definir audio, música y votos o ritual para ceremonia civil (si aplica)', category: '4 - 5 meses', priority: 'Media', responsible: 'Novios & VLB', event_type: 'Boda Completa' },
        { title: 'Definir canción de entrada de novios y canción de cierre de fiesta', category: '2 - 3 meses', priority: 'Alta', responsible: 'Novios', event_type: 'Boda Completa' },
        { title: 'Definir accesorios de salida de ceremonia, álbum de firmas y caja de sobres', category: '2 - 3 meses', priority: 'Media', responsible: 'Novios & VLB', event_type: 'Boda Completa' },
        { title: 'Definir botella y copas de brindis para novios y getting ready', category: '2 - 3 meses', priority: 'Media', responsible: 'Novios', event_type: 'Boda Completa' },
        { title: 'Definir artículos de animación y capitanes de mesa (si aplica)', category: '2 - 3 meses', priority: 'Media', responsible: 'Novios & VLB', event_type: 'Boda Completa' },
        { title: 'Definir pista de baile — color y/o diseño (si aplica)', category: '2 - 3 meses', priority: 'Media', responsible: 'Novios & VLB', event_type: 'Boda Completa' },
        { title: 'Definir ramo para la Virgen y boutonniere del novio (si aplica)', category: '2 - 3 meses', priority: 'Media', responsible: 'Novios & VLB', event_type: 'Boda Completa' },
        { title: 'Comprar accesorios del novio (zapatos, mancuernillas, calcetas y perfume)', category: '1 mes', priority: 'Media', responsible: 'Novio', event_type: 'Boda Completa' },
        { title: 'Comprar zapatos cómodos extras, perfume y batas de getting ready para novia', category: '1 mes', priority: 'Media', responsible: 'Novia', event_type: 'Boda Completa', legacyTitle: 'Comprar zapatos cómodos extras y batas de getting ready para novia' },
        { title: 'Confirmar con fotógrafo hora de llegada, sesión familiar y hora de inicio con maquillista', category: '15 días', priority: 'Alta', responsible: 'VLB Studio & Novios', event_type: 'Boda Completa' },
        { title: 'Preparar maleta de los novios, kit SOS y kit de retoque para la boda', category: '1 semana', priority: 'Alta', responsible: 'Novios', event_type: 'Boda Completa', legacyTitle: 'Preparar maleta de los novios para la boda y noche de bodas' },
        { title: 'Preparar sobre de gratificación para el sacerdote (si aplica)', category: '1 semana', priority: 'Alta', responsible: 'Novios', event_type: 'Boda Completa' }
      ];

      const mc = db.prepare('SELECT values_json FROM catalogs WHERE key = ?').get('master_checklist') as any;
      if (!mc) {
        db.prepare('INSERT OR REPLACE INTO catalogs (key, values_json) VALUES (?, ?)').run('master_checklist', JSON.stringify(allDefaultMasterChecklist));
      } else if (typeof mc.values_json === 'string') {
        try {
          const parsedMc = JSON.parse(mc.values_json);
          if (Array.isArray(parsedMc)) {
            let changed = false;
            const cleanedMc = parsedMc.filter((t: any) => {
              const isGeneral = String(t?.category || '').trim().toLowerCase() === 'checklist general';
              if (isGeneral) changed = true;
              return !isGeneral;
            });
            // Upgrade legacy titles in catalog if present
            for (const item of cleanedMc) {
              const matchLegacy = reassignedTasks.find(rt => rt.legacyTitle && String(item?.title || '').trim().toLowerCase() === rt.legacyTitle.toLowerCase());
              if (matchLegacy) {
                item.title = matchLegacy.title;
                changed = true;
              }
            }
            const existingTitles = new Set(cleanedMc.map((t: any) => String(t?.title || '').trim().toLowerCase()));
            for (const rt of reassignedTasks) {
              if (!existingTitles.has(rt.title.toLowerCase())) {
                cleanedMc.push({ title: rt.title, category: rt.category, priority: rt.priority, responsible: rt.responsible, event_type: rt.event_type });
                existingTitles.add(rt.title.toLowerCase());
                changed = true;
              }
            }
            if (changed) {
              db.prepare("UPDATE catalogs SET values_json = ? WHERE key = 'master_checklist'").run(JSON.stringify(cleanedMc));
            }
          }
        } catch {}
      }

      // Backfill these 14 monthly tasks into existing 'Boda Completa' weddings (tasks table + novios_state_json) without duplicating
      try {
        const nowIso = new Date().toISOString();
        const existingWeddings = db.prepare("SELECT id, event_type, novios_state_json FROM weddings").all() as any[];
        const insertTaskStmt = db.prepare(`
          INSERT INTO tasks (id, wedding_id, title, category, responsible, priority, status, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, 'Pendiente', ?, ?)
        `);
        const updateLegacyTaskStmt = db.prepare(`
          UPDATE tasks SET title = ?, updated_at = ? WHERE wedding_id = ? AND LOWER(TRIM(title)) = LOWER(?)
        `);
        for (const w of existingWeddings) {
          const evType = String(w.event_type || 'Boda Completa').trim();
          if (evType !== 'Boda Completa' && evType !== '') continue;

          // 1. tasks table
          const wTasks = db.prepare('SELECT title FROM tasks WHERE wedding_id = ?').all(w.id) as any[];
          const wTitleSet = new Set(wTasks.map(t => String(t.title || '').trim().toLowerCase()));
          reassignedTasks.forEach((rt, idx) => {
            if (rt.legacyTitle && wTitleSet.has(rt.legacyTitle.toLowerCase())) {
              updateLegacyTaskStmt.run(rt.title, nowIso, w.id, rt.legacyTitle);
              wTitleSet.add(rt.title.toLowerCase());
              return;
            }
            if (!wTitleSet.has(rt.title.toLowerCase())) {
              const tid = `tsk_re_${w.id}_${idx}_${Date.now()}`;
              insertTaskStmt.run(tid, w.id, rt.title, rt.category, rt.responsible, rt.priority, nowIso, nowIso);
              wTitleSet.add(rt.title.toLowerCase());
            }
          });

          // 2. novios_state_json (if checklist array exists)
          if (w.novios_state_json) {
            try {
              const state = JSON.parse(w.novios_state_json);
              if (Array.isArray(state.checklist)) {
                let stateChanged = false;
                const sTitleSet = new Set(state.checklist.map((c: any) => String(c?.title || '').trim().toLowerCase()));
                reassignedTasks.forEach((rt, idx) => {
                  if (rt.legacyTitle && sTitleSet.has(rt.legacyTitle.toLowerCase())) {
                    for (const item of state.checklist) {
                      if (String(item?.title || '').trim().toLowerCase() === rt.legacyTitle.toLowerCase()) {
                        item.title = rt.title;
                        stateChanged = true;
                      }
                    }
                    sTitleSet.add(rt.title.toLowerCase());
                    return;
                  }
                  if (!sTitleSet.has(rt.title.toLowerCase())) {
                    state.checklist.push({
                      id: `chk_re_${idx}_${Date.now()}`,
                      title: rt.title,
                      category: rt.category,
                      dueDate: '',
                      completed: false,
                      owner: rt.responsible === 'Novia' ? 'Novia' : rt.responsible === 'Novio' ? 'Novio' : 'Ambos'
                    });
                    sTitleSet.add(rt.title.toLowerCase());
                    stateChanged = true;
                  }
                });
                if (stateChanged) {
                  db.prepare('UPDATE weddings SET novios_state_json = ? WHERE id = ?').run(JSON.stringify(state), w.id);
                }
              }
            } catch {}
          }
        }
      } catch (e) {
        console.error('Error backfilling reassigned checklist tasks:', e);
      }

      // Merge separate 'Fotografía' and 'Video' into 'Fotografía y Video' in vendor_types catalog
      const vtRow = db.prepare('SELECT values_json FROM catalogs WHERE key = ?').get('vendor_types') as any;
      if (vtRow?.values_json) {
        try {
          const types = JSON.parse(vtRow.values_json);
          if (Array.isArray(types)) {
            const hasFoto = types.includes('Fotografía');
            const hasVideo = types.includes('Video');
            const hasOther = types.some((t: any) => typeof t === 'string' && (t.toLowerCase() === 'otro' || t.toLowerCase() === 'otros'));
            if (hasFoto || hasVideo || !hasOther) {
              let insertedCombined = types.includes('Fotografía y Video');
              const merged: string[] = [];
              for (const t of types) {
                if (t === 'Fotografía' || t === 'Video') {
                  if (!insertedCombined) {
                    merged.push('Fotografía y Video');
                    insertedCombined = true;
                  }
                } else {
                  merged.push(t);
                }
              }
              if (!hasOther) {
                merged.push('Otros');
              }
              db.prepare("UPDATE catalogs SET values_json = ? WHERE key = 'vendor_types'").run(JSON.stringify(merged));
            }
          }
        } catch {}
      }

      // Also migrate existing vendors & novios_state_json categories from separate 'Fotografía' / 'Video' to 'Fotografía y Video'
      try {
        db.prepare("UPDATE vendors SET type = 'Fotografía y Video' WHERE type IN ('Fotografía', 'Video')").run();
        const weddingStates = db.prepare('SELECT id, novios_state_json FROM weddings WHERE novios_state_json IS NOT NULL').all() as any[];
        for (const row of weddingStates) {
          if (!row.novios_state_json) continue;
          try {
            const state = JSON.parse(row.novios_state_json);
            let changed = false;
            if (Array.isArray(state.vendors)) {
              for (const v of state.vendors) {
                if (v && (v.category === 'Fotografía' || v.category === 'Video')) {
                  v.category = 'Fotografía y Video';
                  changed = true;
                }
              }
            }
            if (Array.isArray(state.quotes)) {
              for (const q of state.quotes) {
                if (q && (q.category === 'Fotografía' || q.category === 'Video')) {
                  q.category = 'Fotografía y Video';
                  changed = true;
                }
              }
            }
            if (changed) {
              db.prepare('UPDATE weddings SET novios_state_json = ? WHERE id = ?').run(JSON.stringify(state), row.id);
            }
          } catch {}
        }
      } catch {}

      // Upgrade meeting_packages if Planner Virtual is missing or items don't have the includes array yet
      const mp = db.prepare('SELECT values_json FROM catalogs WHERE key = ?').get('meeting_packages') as any;
      if (!mp || !mp.values_json.includes('Planner Virtual')) {
        db.prepare('INSERT OR REPLACE INTO catalogs (key, values_json) VALUES (?, ?)').run('meeting_packages', JSON.stringify(defaultMeetingPackages));
      } else {
        try {
          const list = JSON.parse(mp.values_json);
          let changed = false;
          for (const p of list) {
            if ((p.name.toLowerCase().includes('virtual') || p.name.toLowerCase().includes('autónomo')) && p.maxMeetings !== 0) {
              p.maxMeetings = 0;
              changed = true;
            }
          }
          if (changed) {
            db.prepare("UPDATE catalogs SET values_json = ? WHERE key = 'meeting_packages'").run(JSON.stringify(list));
          }
        } catch {}
      }

      // Ensure Official Administrator Account ALWAYS exists and has active password
      const adminEmail = 'olivoscarlette@gmail.com';
      const adminPass = 'yukiAS2711';
      const salt = bcrypt.genSaltSync(10);
      const adminHash = bcrypt.hashSync(adminPass, salt);
      const now = new Date().toISOString();
      const existingAdmin = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(adminEmail) as any;
      if (existingAdmin) {
        db.prepare(`
          UPDATE users 
          SET password_hash = ?, role = 'ADMINISTRADOR', name = 'Scarlette Olivo'
          WHERE id = ?
        `).run(adminHash, existingAdmin.id);
      } else {
        db.prepare(`
          INSERT INTO users (id, name, email, password_hash, role, phone, wedding_id, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run('usr_admin_scarlette', 'Scarlette Olivo', adminEmail, adminHash, 'ADMINISTRADOR', '+52 81 2866 3440', null, now, now);
      }

      // Ensure demo account Sofía is purged so it never respawns
      db.prepare('DELETE FROM wedding_assignments WHERE user_id = ?').run('usr_novios_sofia');
      db.prepare('DELETE FROM users WHERE LOWER(email) = ? OR id = ?').run('novios.sofia@vlb.studio', 'usr_novios_sofia');
    } catch (e) {
      console.error('Error ensuring accounts on startup:', e);
    }
  }

  // Initialize Viva la Bride Studio module database
  try {
    initVlbDatabase();
  } catch (err) {
    console.error('Error initializing Viva la Bride DB:', err);
  }
}

export function seedInitialData() {
  const userCheck = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  if (userCheck && userCheck.count > 0) {
    return; // Already seeded
  }

  const now = new Date().toISOString();
  const salt = bcrypt.genSaltSync(10);

  // Default Catalogs
  const vendorTypes = [
    'Venue / Salón', 'Banquete', 'Fotografía y Video', 'Música en vivo', 'DJ', 'Flores y Ambientación',
    'Decoración', 'Mobiliario', 'Maquillaje y Peinado',
    'Iluminación y Audio', 'Transporte', 'Vestido y Trajes', 'Joyería',
    'Papelería / Invitaciones', 'Repostería', 'Bar y Coctelería', 'Coordinación Externa', 'Otros'
  ];

  const meetingPackages = defaultMeetingPackages;

  db.prepare('INSERT INTO catalogs (key, values_json) VALUES (?, ?)').run('vendor_types', JSON.stringify(vendorTypes));
  db.prepare('INSERT INTO catalogs (key, values_json) VALUES (?, ?)').run('meeting_packages', JSON.stringify(meetingPackages));

  // Users
  // 1. ADMINISTRADOR
  const adminId = 'usr_admin_01';
  db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, phone, wedding_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    adminId,
    'Scarlette Olivo',
    'olivoscarlette@gmail.com',
    bcrypt.hashSync('yukiAS2711', salt),
    'ADMINISTRADOR',
    '+52 81 2866 3440',
    null,
    now,
    now
  );

  // 2. COORDINADOR A
  const coordAId = 'usr_coord_a';
  db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, phone, wedding_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    coordAId,
    'Mariana Morales (Coordinadora Senior)',
    'coordinador@vlb.studio',
    bcrypt.hashSync('coord123', salt),
    'COORDINADOR',
    '+52 55 8765 4321',
    null,
    now,
    now
  );

  // 3. COORDINADOR B (Assigned to Boda B only, used to test isolation!)
  const coordBId = 'usr_coord_b';
  db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, phone, wedding_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    coordBId,
    'Carla Méndez (Coordinadora B)',
    'carla@vlb.studio',
    bcrypt.hashSync('coord123', salt),
    'COORDINADOR',
    '+52 55 4321 8765',
    null,
    now,
    now
  );

  // 4. STAFF A (Assigned to Boda A)
  const staffAId = 'usr_staff_a';
  db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, phone, wedding_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    staffAId,
    'Diego Salazar (Staff Día Boda)',
    'staff@vlb.studio',
    bcrypt.hashSync('staff123', salt),
    'STAFF',
    '+52 55 5555 4444',
    null,
    now,
    now
  );

  // Weddings
  // QA Wedding A: Sofía & Alejandro (In 6 months: Novios can edit layout)
  const weddingAId = 'wed_sofia_alejandro';
  const futureDateA = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  db.prepare(`
    INSERT INTO weddings (
      id, name, slug, partner_1_name, partner_2_name, wedding_date,
      ceremony_time, reception_time, ceremony_venue, reception_venue,
      estimated_guests, status, notes, package_type, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    weddingAId,
    'Sofía & Alejandro',
    'sofia-alejandro',
    'Sofía Villaseñor',
    'Alejandro De la Mora',
    futureDateA,
    '15:00',
    '18:00',
    'Parroquia Santa Teresita del Niño Jesús',
    'Hacienda San José del Refugio',
    180,
    'PLANNING',
    'Boda estilo jardín contemporáneo con toques botánicos y velas.',
    'Integral',
    now,
    now
  );

  // QA Wedding B: Valeria & Mateo (In 3 days: triggers 5-day lock for Novios!)
  const weddingBId = 'wed_valeria_mateo';
  const futureDateB = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  db.prepare(`
    INSERT INTO weddings (
      id, name, slug, partner_1_name, partner_2_name, wedding_date,
      ceremony_time, reception_time, ceremony_venue, reception_venue,
      estimated_guests, status, notes, package_type, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    weddingBId,
    'Valeria & Mateo (QA 5-Días Bloqueo)',
    'valeria-mateo',
    'Valeria Domínguez',
    'Mateo Echeverría',
    futureDateB,
    '16:30',
    '19:00',
    'Templo San Agustín',
    'Jardín Versalles',
    150,
    'UPCOMING',
    'Boda programada a menos de 5 días para validar candado de mesas en backend.',
    'Esencial',
    now,
    now
  );

  // 5. NOVIOS A (Sofía)
  const noviosAId = 'usr_novios_sofia';
  db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, phone, wedding_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    noviosAId,
    'Sofía Villaseñor (Novia)',
    'novios.sofia@vlb.studio',
    bcrypt.hashSync('novios123', salt),
    'NOVIOS',
    '+52 55 9999 1111',
    weddingAId,
    now,
    now
  );

  // 6. NOVIOS B (Valeria)
  const noviosBId = 'usr_novios_valeria';
  db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, phone, wedding_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    noviosBId,
    'Valeria Domínguez (Novia Boda B)',
    'novios.valeria@vlb.studio',
    bcrypt.hashSync('novios123', salt),
    'NOVIOS',
    '+52 55 8888 2222',
    weddingBId,
    now,
    now
  );

  // Wedding Assignments
  // Wedding A: Admin, Coord A, Staff A
  db.prepare(`INSERT INTO wedding_assignments (id, wedding_id, user_id, assigned_role, created_at) VALUES (?, ?, ?, ?, ?)`).run('asg_a_1', weddingAId, adminId, 'ADMINISTRADOR', now);
  db.prepare(`INSERT INTO wedding_assignments (id, wedding_id, user_id, assigned_role, created_at) VALUES (?, ?, ?, ?, ?)`).run('asg_a_2', weddingAId, coordAId, 'COORDINADOR', now);
  db.prepare(`INSERT INTO wedding_assignments (id, wedding_id, user_id, assigned_role, created_at) VALUES (?, ?, ?, ?, ?)`).run('asg_a_3', weddingAId, staffAId, 'STAFF', now);

  // Wedding B: Admin, Coord B
  db.prepare(`INSERT INTO wedding_assignments (id, wedding_id, user_id, assigned_role, created_at) VALUES (?, ?, ?, ?, ?)`).run('asg_b_1', weddingBId, adminId, 'ADMINISTRADOR', now);
  db.prepare(`INSERT INTO wedding_assignments (id, wedding_id, user_id, assigned_role, created_at) VALUES (?, ?, ?, ?, ?)`).run('asg_b_2', weddingBId, coordBId, 'COORDINADOR', now);

  // Seed Tables for Wedding A
  const table1Id = 'tbl_mesa_1';
  const table2Id = 'tbl_mesa_2';
  const tablePresId = 'tbl_presidencial';

  db.prepare(`INSERT INTO tables (id, wedding_id, name, type, capacity, x, y, rotation, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    tablePresId, weddingAId, 'Mesa Presidencial', 'imperial', 12, 350, 80, 0, now, now
  );
  db.prepare(`INSERT INTO tables (id, wedding_id, name, type, capacity, x, y, rotation, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    table1Id, weddingAId, 'Mesa 1 - Familia Novia', 'circular', 10, 160, 220, 0, now, now
  );
  db.prepare(`INSERT INTO tables (id, wedding_id, name, type, capacity, x, y, rotation, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    table2Id, weddingAId, 'Mesa 2 - Familia Novio', 'circular', 10, 540, 220, 0, now, now
  );
  db.prepare(`INSERT INTO tables (id, wedding_id, name, type, capacity, x, y, rotation, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    'tbl_mesa_3', weddingAId, 'Mesa 3 - Amigos Universidad', 'rectangular', 10, 160, 420, 0, now, now
  );
  db.prepare(`INSERT INTO tables (id, wedding_id, name, type, capacity, x, y, rotation, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    'tbl_mesa_4', weddingAId, 'Mesa 4 - Amigos Prepa', 'imperial', 14, 540, 420, 90, now, now
  );

  // Seed Layout Elements
  db.prepare(`INSERT INTO layout_elements (id, wedding_id, name, type, x, y, width, height, rotation, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    'elt_pista', weddingAId, 'Pista de Baile', 'pista_baile', 350, 300, 180, 180, 0, now, now
  );
  db.prepare(`INSERT INTO layout_elements (id, wedding_id, name, type, x, y, width, height, rotation, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    'elt_escenario', weddingAId, 'Escenario / DJ', 'escenario', 350, 520, 220, 80, 0, now, now
  );

  // Seed Initial Layout Version
  const layoutSnapshot = {
    tables: [
      { id: tablePresId, name: 'Mesa Presidencial', type: 'imperial', capacity: 12, x: 350, y: 80, rotation: 0 },
      { id: table1Id, name: 'Mesa 1 - Familia Novia', type: 'circular', capacity: 10, x: 160, y: 220, rotation: 0 },
      { id: table2Id, name: 'Mesa 2 - Familia Novio', type: 'circular', capacity: 10, x: 540, y: 220, rotation: 0 }
    ],
    elements: [
      { id: 'elt_pista', name: 'Pista de Baile', type: 'pista_baile', x: 350, y: 300, width: 180, height: 180, rotation: 0 }
    ]
  };
  db.prepare(`INSERT INTO layout_versions (id, wedding_id, name, snapshot_json, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
    'ver_initial', weddingAId, 'Distribución Inicial Aprobada', JSON.stringify(layoutSnapshot), 'Valeria Lozano', now
  );

  // Seed Guests for Wedding A
  // Columns: NOMBRE, APELLIDO, WHATSAPP, # ACOMPAÑANTES, ESTATUS, MESA, OBSERVACIONES
  const guestsA = [
    { id: 'gst_1', fn: 'José María', ln: 'Villaseñor Romero', phone: '+52 55 1111 2222', comp: 1, status: 'Confirmado', tbl: table1Id, obs: 'Papás de la novia. Requiere vino tinto en mesa.' },
    { id: 'gst_2', fn: 'María Elena', ln: 'Romero de Villaseñor', phone: '+52 55 1111 2223', comp: 0, status: 'Confirmado', tbl: table1Id, obs: 'Menú vegetariano estricto.' },
    { id: 'gst_3', fn: 'Fernando', ln: 'De la Mora Lozada', phone: '+52 55 3333 4444', comp: 1, status: 'Confirmado', tbl: table2Id, obs: 'Papás del novio.' },
    { id: 'gst_4', fn: 'Carmen', ln: 'Saldaña De la Mora', phone: '+52 55 3333 4445', comp: 0, status: 'Confirmado', tbl: table2Id, obs: 'Alérgica a nueces.' },
    { id: 'gst_5', fn: 'Sofía', ln: 'López de Heredia', phone: '+52 33 2233 4455', comp: 2, status: 'Confirmado', tbl: table1Id, obs: 'Dama de honor con 2 hijos pequeños.' },
    { id: 'gst_6', fn: 'Rodrigo', ln: 'Cárdenas Baeza', phone: '+52 81 9988 7766', comp: 1, status: 'Pendiente de confirmar', tbl: null, obs: 'Pendiente confirmar si viaja desde Monterrey.' },
    { id: 'gst_7', fn: 'Camila', ln: 'Peña Zepeda', phone: '+52 55 7766 5544', comp: 0, status: 'Pendiente de confirmar', tbl: null, obs: 'Enviada invitación digital 1ra ronda.' },
    { id: 'gst_8', fn: 'Ignacio', ln: 'Gómez Tagle', phone: '+52 55 4433 2211', comp: 1, status: 'No asistirá', tbl: null, obs: 'Viaje laboral fuera del país en esas fechas.' },
    { id: 'gst_9', fn: 'Ana Paula', ln: 'Ruiz Castañeda', phone: '+52 55 6677 8899', comp: 1, status: 'Confirmado', tbl: tablePresId, obs: 'Testigo civil y padrinos.' },
    { id: 'gst_10', fn: 'Guillermo', ln: 'Del Valle Cantú', phone: '+52 55 1020 3040', comp: 0, status: 'Confirmado', tbl: tablePresId, obs: 'Padrino de lazo.' }
  ];

  for (const g of guestsA) {
    db.prepare(`
      INSERT INTO guests (id, wedding_id, first_name, last_name, phone, companion_count, status, table_id, observations, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(g.id, weddingAId, g.fn, g.ln, g.phone, g.comp, g.status, g.tbl, g.obs, now, now);
  }

  // Seed Guests for Wedding B (to ensure separation)
  db.prepare(`
    INSERT INTO guests (id, wedding_id, first_name, last_name, phone, companion_count, status, table_id, observations, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('gst_b1', weddingBId, 'Ernesto', 'Domínguez Treviño', '+52 55 9900 1122', 1, 'Confirmado', null, 'Papá novia Boda B - Confidencial', now, now);

  // Seed Vendors for Wedding A
  // Multi-select locations: IGLESIA, CIVIL, RECEPCIÓN, OTRO
  const v1Id = 'vnd_magnolia';
  const v2Id = 'vnd_juez';
  const v3Id = 'vnd_banquete';
  const v4Id = 'vnd_cinematografia';

  db.prepare(`
    INSERT INTO vendors (id, wedding_id, name, phone, type, locations, costo_real, contact_person, notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    v1Id,
    weddingAId,
    'Magnolia Floral Studio',
    '+52 55 7788 9900',
    'Flores y Ambientación',
    JSON.stringify(['IGLESIA', 'RECEPCIÓN']), // Participates in Church & Reception!
    75000,
    'Andrea Morales',
    'Incluye arreglos de bancas en parroquia y centros de mesa altos en hacienda.',
    now,
    now
  );

  db.prepare(`
    INSERT INTO vendors (id, wedding_id, name, phone, type, locations, costo_real, contact_person, notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    v2Id,
    weddingAId,
    'Juez Lic. Fernando Morales (Juzgado 14)',
    '+52 55 2233 4455',
    'Coordinación Externa',
    JSON.stringify(['CIVIL']), // Participates in Civil ceremony!
    8500,
    'Lic. Morales',
    'Ceremonia civil a realizarse en la terraza de la hacienda.',
    now,
    now
  );

  db.prepare(`
    INSERT INTO vendors (id, wedding_id, name, phone, type, locations, costo_real, contact_person, notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    v3Id,
    weddingAId,
    'Gourmet Catering & Banquetería',
    '+52 55 6655 4433',
    'Banquete',
    JSON.stringify(['RECEPCIÓN']),
    140000,
    'Chef Roberto San Román',
    'Menú a 4 tiempos para 180 personas + barra libre nacional.',
    now,
    now
  );

  db.prepare(`
    INSERT INTO vendors (id, wedding_id, name, phone, type, locations, costo_real, contact_person, notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    v4Id,
    weddingAId,
    'Lumière Foto & Cinema Studio',
    '+52 55 8899 0011',
    'Fotografía',
    JSON.stringify(['IGLESIA', 'CIVIL', 'RECEPCIÓN']), // Participates everywhere!
    52000,
    'Javier Estrada',
    'Cobertura completa de 12 horas: getting ready, civil, iglesia y fiesta.',
    now,
    now
  );

  // Seed Payments for Wedding A
  // COSTO REAL = 75000 + 8500 + 140000 + 52000 = 275500
  // Payments:
  db.prepare(`
    INSERT INTO payments (id, wedding_id, vendor_id, concept, amount, payment_date, payment_method, notes, receipt_document_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'pay_1', weddingAId, v1Id, 'Anticipo 50% Flores Parroquia y Hacienda', 37500, '2026-08-15', 'Transferencia SPEI', 'Comprobante bancario verificado', null, now, now
  );
  db.prepare(`
    INSERT INTO payments (id, wedding_id, vendor_id, concept, amount, payment_date, payment_method, notes, receipt_document_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'pay_2', weddingAId, v2Id, 'Honorarios Oficialía Civil y Traslado', 8500, '2026-09-01', 'Transferencia SPEI', 'Liquidado al 100%', null, now, now
  );
  db.prepare(`
    INSERT INTO payments (id, wedding_id, vendor_id, concept, amount, payment_date, payment_method, notes, receipt_document_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'pay_3', weddingAId, v3Id, 'Apartado 30% Banquete y Menú', 42000, '2026-07-20', 'Transferencia SPEI', 'Degustación programada', null, now, now
  );
  db.prepare(`
    INSERT INTO payments (id, wedding_id, vendor_id, concept, amount, payment_date, payment_method, notes, receipt_document_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'pay_4', weddingAId, v4Id, 'Anticipo Cobertura Fotográfica y Video', 26000, '2026-08-01', 'Tarjeta de crédito', 'Pago en 2 exhibiciones', null, now, now
  );

  // Seed Civil Ceremony
  db.prepare(`
    INSERT INTO civil_ceremony (id, wedding_id, date, time, location, juez_oficial, witnesses, requirements_status, notes, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'civ_' + weddingAId,
    weddingAId,
    futureDateA,
    '17:00',
    'Terraza de los Arcos, Hacienda San José',
    'Lic. Fernando Morales (Oficialía 14)',
    JSON.stringify(['Ana Paula Ruiz', 'Guillermo Del Valle', 'Mariana Garza', 'Luis Fernando Ortiz']),
    JSON.stringify([
      { id: 'req_1', title: 'Actas de nacimiento actualizadas', completed: true },
      { id: 'req_2', title: 'Identificaciones oficiales con copia', completed: true },
      { id: 'req_3', title: 'Certificados médicos prenupciales', completed: false },
      { id: 'req_4', title: 'Convenio de régimen patrimonial', completed: true }
    ]),
    'Se requiere mesa con mantel blanco y pluma fina para las firmas.',
    now
  );

  // Seed Religious Ceremony
  db.prepare(`
    INSERT INTO religious_ceremony (id, wedding_id, date, time, temple_name, officiant, music_notes, readings_notes, notes, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'rel_' + weddingAId,
    weddingAId,
    futureDateA,
    '15:00',
    'Parroquia Santa Teresita del Niño Jesús',
    'Pbro. Francisco Javier Gómez',
    'Ensamble de cuerdas para entrada nupcial (Canon in D) y Ave María en ofertorio.',
    'Primera lectura: Carta de San Pablo a los Corintios (a cargo de prima Sofía).',
    'Confirmar llegada de cortejo 15 minutos antes de la hora acordada.',
    now
  );

  // Seed Meetings
  db.prepare(`
    INSERT INTO meetings (id, wedding_id, title, date, time, participants, status, notes, agreements, pending_tasks, proposed_slots, created_by, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'mtg_1',
    weddingAId,
    'Reunión 1: Kickoff y Alineación de Visión',
    '2026-07-10',
    '11:00',
    JSON.stringify(['Valeria Lozano (VLB)', 'Sofía Villaseñor', 'Alejandro De la Mora']),
    'REALIZADA',
    'Revisión inicial del estilo de boda, paleta de colores y selección de proveedores principales.',
    'Se aprobó paleta de colores champán y olivo. Se agendó cata de menú.',
    'Enviar opciones de floristería para iglesia y recepción.',
    null,
    adminId,
    now,
    now
  );

  db.prepare(`
    INSERT INTO meetings (id, wedding_id, title, date, time, participants, status, notes, agreements, pending_tasks, proposed_slots, created_by, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'mtg_2',
    weddingAId,
    'Reunión 2: Distribución de Mesas y Layout',
    '2026-09-18',
    '17:00',
    JSON.stringify(['Mariana Morales (VLB)', 'Sofía Villaseñor']),
    'PROGRAMADA',
    'Revisar asignación inicial de mesas según confirmaciones recibidas.',
    'Definir ubicación final de mesa presidencial respecto a pista de baile.',
    'Revisar invitados con requerimientos alimenticios.',
    null,
    coordAId,
    now,
    now
  );

  // Seed Timeline Events
  const timelineEvents = [
    { id: 'tme_1', time: '12:00', activity: 'Getting Ready de Novios y Maquillaje', location: 'Suite Nupcial Hacienda', resp: 'Staff / Mariana', notes: 'Fotógrafo llega 12:30 para fotos de detalles.', status: 'PENDIENTE', order: 1 },
    { id: 'tme_2', time: '14:30', activity: 'Traslado hacia la Parroquia', location: 'Transporte Nupcial', resp: 'Chofer / Staff', notes: 'Revisar ramos y boutonnières listos.', status: 'PENDIENTE', order: 2 },
    { id: 'tme_3', time: '15:00', activity: 'Ceremonia Religiosa', location: 'Parroquia Sta. Teresita', resp: 'Pbro. Gómez / Mariana', notes: 'Inicio puntual.', status: 'PENDIENTE', order: 3 },
    { id: 'tme_4', time: '16:15', activity: 'Fotos Familiares en Atrio', location: 'Atrio Parroquia', resp: 'Lumière Foto / Diego', notes: 'Organizar grupos según lista previa.', status: 'PENDIENTE', order: 4 },
    { id: 'tme_5', time: '17:00', activity: 'Ceremonia Civil', location: 'Terraza de los Arcos Hacienda', resp: 'Juez Morales / Mariana', notes: 'Testigos con identificaciones preparadas.', status: 'PENDIENTE', order: 5 },
    { id: 'tme_6', time: '17:45', activity: 'Cóctel de Bienvenida y Música Acústica', location: 'Jardín de los Naranjos', resp: 'Banquete / Staff', notes: 'Canapés y bebidas de bienvenida.', status: 'PENDIENTE', order: 6 },
    { id: 'tme_7', time: '19:00', activity: 'Entrada de Novios y Cena Formal', location: 'Salón Principal', resp: 'DJ / Valeria', notes: 'Canción especial de entrada.', status: 'PENDIENTE', order: 7 },
    { id: 'tme_8', time: '21:00', activity: 'Vals de Novios y Apertura de Pista', location: 'Pista de Baile', resp: 'DJ / Mariana', notes: 'Vals esposos, papás, apertura de fiesta.', status: 'PENDIENTE', order: 8 }
  ];

  for (const t of timelineEvents) {
    db.prepare(`
      INSERT INTO timeline_events (id, wedding_id, time, activity, location, responsible, notes, status, order_index, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(t.id, weddingAId, t.time, t.activity, t.location, t.resp, t.notes, t.status, t.order, now, now);
  }

  // Seed Tasks
  const tasks = [
    { id: 'tsk_1', title: 'Confirmar lecturas y padrinos con parroquia', cat: 'Ceremonia', resp: 'Mariana Morales', due: '2026-11-01', prio: 'Alta', status: 'En proceso', notes: 'Falta confirmar segundo lector.' },
    { id: 'tsk_2', title: 'Cata final de menú y selección de vinos', cat: 'Banquete', resp: 'Sofía & Alejandro', due: '2026-10-25', prio: 'Media', status: 'Completada', notes: 'Aprobado filete mignon y salmón.' },
    { id: 'tsk_3', title: 'Prueba de maquillaje y peinado con velo', cat: 'Novia', resp: 'Sofía Villaseñor', due: '2026-11-15', prio: 'Media', status: 'Pendiente', notes: 'Agendado en el estudio.' },
    { id: 'tsk_4', title: 'Cierre de confirmaciones RSVP (primer corte)', cat: 'Invitados', resp: 'Diego Salazar', due: '2026-11-20', prio: 'Alta', status: 'En proceso', notes: 'Enviar recordatorio por WhatsApp.' }
  ];

  for (const t of tasks) {
    db.prepare(`
      INSERT INTO tasks (id, wedding_id, title, category, responsible, due_date, priority, status, notes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(t.id, weddingAId, t.title, t.cat, t.resp, t.due, t.prio, t.status, t.notes, now, now);
  }

  // Seed Audit Log
  db.prepare(`
    INSERT INTO audit_logs (id, wedding_id, user_id, user_name, action, entity_type, entity_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'aud_1',
    weddingAId,
    adminId,
    'Valeria Lozano (VLB Director)',
    'CREAR_BODA',
    'WEDDING',
    weddingAId,
    'Alta inicial de la boda de Sofía & Alejandro en VLB Studio.',
    now
  );
}
