// Base de données TOUNKA - Locale OU Turso cloud (ne s'efface plus sur Render)
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
export const CHEMIN_DB = process.env.DB_PATH || join(racine, 'data', 'tounka.db');

let db;

if (process.env.TURSO_DATABASE_URL) {
  const { createClient } = await import('@libsql/client');
  const client = createClient({
    url: `file:${CHEMIN_DB}`,
    syncUrl: process.env.TURSO_DATABASE_URL,
    authToken: process.env.TURSO_AUTH_TOKEN,
    syncInterval: 60,
  });
  await client.sync();
  db = {
    prepare: (sql) => ({
      get: (...args) => client.executeSync({ sql, args }).rows[0],
      all: (...args) => client.executeSync({ sql, args }).rows,
      run: (...args) => {
        const r = client.executeSync({ sql, args });
        client.sync().catch(()=>{});
        return { lastInsertRowid: Number(r.lastInsertRowid || 0), changes: r.rowsAffected };
      },
    }),
    exec: (sql) => { client.executeSync(sql); client.sync().catch(()=>{}); },
  };
} else {
  mkdirSync(dirname(CHEMIN_DB), { recursive: true });
  db = new DatabaseSync(CHEMIN_DB);
  db.exec(`PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;`);
}

db.exec(`
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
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
