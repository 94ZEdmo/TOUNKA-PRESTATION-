// Base de données TOUNKA - Turso direct via pont sync (compatible 0.15.x) - FIX FINAL
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
export const CHEMIN_DB = process.env.DB_PATH || join(racine, 'data', 'tounka.db');
mkdirSync(dirname(CHEMIN_DB), { recursive: true });

let db;

if (process.env.TURSO_DATABASE_URL) {
  const TURSO_URL = process.env.TURSO_DATABASE_URL.trim();
  const TURSO_TOKEN = (process.env.TURSO_AUTH_TOKEN || '').trim();

  const helper = join(dirname(fileURLToPath(import.meta.url)), 'turso-helper.mjs');
  writeFileSync(helper, `
import { createClient } from '@libsql/client';
const client = createClient({ url: process.env.TURSO_URL, authToken: process.env.TURSO_TOKEN });
const sql = process.env.TURSO_SQL;
const args = JSON.parse(process.env.TURSO_ARGS || '[]');
try {
  const r = await client.execute({ sql, args });
  console.log(JSON.stringify({ rows: r.rows, lastInsertRowid: r.lastInsertRowid?.toString() || '0', rowsAffected: r.rowsAffected || 0 }));
} catch(e) {
  console.log(JSON.stringify({ error: e.message || String(e) }));
}
`);

  function appelTurso(sql, args) {
    const out = execFileSync(process.execPath, [helper], {
      env: { ...process.env, TURSO_URL, TURSO_TOKEN, TURSO_SQL: sql, TURSO_ARGS: JSON.stringify(args || []) },
      encoding: 'utf8',
      timeout: 15000,
      maxBuffer: 10 * 1024 * 1024,
    });
    const data = JSON.parse(out.trim().split('\n').pop());
    if (data.error) throw new Error(data.error);
    return data;
  }

  // FIX : Turso = 1 requête à la fois, on découpe le bloc par ;
  function execDecoupe(sql) {
    for (const morceau of sql.split(';')) {
      const s = morceau.trim();
      if (!s) continue;
      // On ignore PRAGMA, Turso ne les aime pas en distant
      if (s.toUpperCase().startsWith('PRAGMA')) continue;
      appelTurso(s, []);
    }
  }

  console.log('TURSO MODE DIRECT OK - via pont sync');
  db = {
    prepare: (sql) => ({
      get: (...args) => appelTurso(sql, args).rows[0],
      all: (...args) => appelTurso(sql, args).rows,
      run: (...args) => {
        const r = appelTurso(sql, args);
        return { lastInsertRowid: Number(r.lastInsertRowid || 0), changes: r.rowsAffected };
      },
    }),
    exec: (sql) => { execDecoupe(sql); },
  };
} else {
  db = new DatabaseSync(CHEMIN_DB);
  db.exec(`PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;`);
}

db.exec(`
CREATE TABLE IF NOT EXISTS utilisateurs (
  id INTEGER PRIMARY KEY,
  tel TEXT NOT NULL UNIQUE,
  nom TEXT NOT NULL,
  mdp TEXT NOT NULL,
  admin INTEGER NOT NULL DEFAULT 0,
  cree_le TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  jeton TEXT PRIMARY KEY,
  utilisateur_id INTEGER NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  expire INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS profils (
  id INTEGER PRIMARY KEY,
  proprietaire_id INTEGER NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('artisan','vendeur')),
  nom TEXT NOT NULL,
  metier TEXT NOT NULL,
  pays TEXT NOT NULL,
  ville TEXT NOT NULL,
  quartier TEXT NOT NULL,
  tel TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  offres TEXT NOT NULL DEFAULT '[]',
  photo TEXT NOT NULL DEFAULT '',
  recherche TEXT NOT NULL,
  maj_le TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS demandes (
  id INTEGER PRIMARY KEY,
  profil_id INTEGER NOT NULL REFERENCES profils(id) ON DELETE CASCADE,
  client_id INTEGER NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  statut TEXT NOT NULL DEFAULT 'nouvelle' CHECK (statut IN ('nouvelle','acceptée','refusée','terminée')),
  cree_le TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS signalements (
  id INTEGER PRIMARY KEY,
  profil_id INTEGER NOT NULL REFERENCES profils(id) ON DELETE CASCADE,
  auteur_id INTEGER NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  motif TEXT NOT NULL,
  cree_le TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (profil_id, auteur_id)
);
CREATE INDEX IF NOT EXISTS idx_profils_metier ON profils(type, metier);
`);

export { db };
