// Serveur TOUNKA PRESTATION - COMPLET CORRIGÉ - SANS LIMITE 5 - SANS DÉFAUT PRIX - + TOUNKA IA LOCAL 100%
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { db } from "./db.js";
import { METIERS, LIEUX } from "./donnees.js";
import { hacher, verifier, nouveauJeton, empreinte, tropDeRequetes } from "./securite.js";

const PORT = Number(process.env.PORT ?? 3000);
const FRONT = join(dirname(fileURLToPath(import.meta.url)), "frontend");
const PI_API_KEY = process.env.PI_API_KEY || "";
const PI_API = 'https://api.minepi.com/v2';
const COMMISSION_PI = 0.05;
const SUPER_ADMIN_TEL = (process.env.SUPER_ADMIN_TEL || "").replace(/[^\d]/g, "");
const estSuperAdmin = (u) => !!SUPER_ADMIN_TEL && u && u.tel === SUPER_ADMIN_TEL;

try {
  db.prepare(`CREATE TABLE IF NOT EXISTS commandes_pi (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    payment_id TEXT, txid TEXT, article TEXT, montant REAL, commission REAL, pour_vendeur REAL,
    vendeur TEXT, vendeur_tel TEXT, client TEXT, client_id INTEGER, statut TEXT,
    cree_le TEXT DEFAULT (datetime('now'))
  )`).run();
} catch(e) { console.log('Table commandes_pi', e.message); }

const FICHIERS = {
  "/": ["index.html", "text/html"],
  "/app.js": ["app.js", "text/javascript"],
  "/pi.js": ["pi.js", "text/javascript"],
  "/style.css": ["style.css", "text/css"],
  "/logo.png": ["logo.png", "image/png"],
  "/icon-192.png": ["icon-192.png", "image/png"],
  "/icon-512.png": ["icon-512.png", "image/png"],
  "/logo.jpg": ["logo.jpg", "image/jpeg"],
  "/favicon.ico": ["logo.png", "image/png"],
  "/manifest.webmanifest": ["manifest.webmanifest", "application/manifest+json"],
  "/manifest.json": ["manifest.webmanifest", "application/manifest+json"],
  "/privacy.html": ["privacy.html", "text/html"],
};
const SECURITE = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
  "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline' https://sdk.minepi.com https://cdn.minepi.com https://cdn.jsdelivr.net; connect-src 'self' https://api.minepi.com https://*.minepi.com wss://*.minepi.com https://polygon-rpc.com https://*.polygon-rpc.com https://rpc.ankr.com https://*.ankr.com https://polygon-bor-rpc.publicnode.com https://*.publicnode.com https://1rpc.io https://*.1rpc.io https://polygon.llamarpc.com https://polygonscan.com https://*.polygonscan.com wss://*.polygon-rpc.com; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; frame-ancestors 'self' https://*.pinet.com https://*.minepi.com https://*.pi.app https://*.minepi.io",
};
const DUREE_SESSION = 30 * 24 * 3600 * 1000;
class Erreur extends Error { constructor(code, message) { super(message); this.code = code; } }
const exiger = (condition, message, code = 400) => { if (!condition) throw new Erreur(code, message); };
function texte(v, nom, max, min = 1) {
  if (typeof v === "number") v = String(v);
  exiger(v === undefined || typeof v === "string", `${nom} invalide.`);
  const t = (v ?? "").trim();
  exiger(t.length >= min, `${nom} : champ obligatoire${ min > 1 ? ` (${min} caractères minimum)` : "" }.`);
  exiger(t.length <= max, `${nom} : ${max} caractères maximum.`);
  return t;
}
function telephone(v) {
  const t = texte(v, "Téléphone", 25).replace(/[^\d]/g, "");
  exiger(t.length >= 8 && t.length <= 15, "Téléphone : entre 8 et 15 chiffres, avec l’indicatif du pays.");
  return t;
}
const normaliser = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function validerProfil(c) {
  const p = { type: c.type, nom: texte(c.nom, "Nom", 80), metier: c.metier, pays: c.pays, ville: texte(c.ville, "Ville", 60), quartier: texte(c.quartier, "Quartier", 60), tel: telephone(c.tel), description: texte(c.description, "Description", 1000, 0), photo: c.photo || "" };
  exiger(["artisan", "vendeur"].includes(p.type), "Type de profil invalide.");
  exiger(METIERS.includes(p.metier), "Métier inconnu.");
  exiger(Object.hasOwn(LIEUX, p.pays), "Pays inconnu.");
  exiger(typeof p.photo === "string" && p.photo.length <= 400000 && (p.photo === "" || /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.photo)), "Photo invalide ou trop lourde.");
  const offres = c.offres ?? [];
  exiger(Array.isArray(offres) && offres.length <= 200, "200 prestations ou articles maximum.");
  p.offres = offres.map((o) => ({
    n: texte(o?.n, "Prestation", 100),
    p: texte(o?.p == null ? "" : String(o.p), "Prix", 20, 0),
    photo: typeof o?.photo === "string" ? o.photo.slice(0, 300000) : ""
  }));
  p.recherche = normaliser([p.nom, p.metier, p.ville, p.quartier, p.description, ...p.offres.map((o) => o.n)].join(" "));
  p.offres = JSON.stringify(p.offres);
  return p;
}
const COLONNES = ["type","nom","metier","pays","ville","quartier","tel","description","offres","photo","recherche"];
function publier(r, utilisateur) { const { recherche, proprietaire_id, offres, ...reste } = r; return { ...reste, offres: JSON.parse(offres), aMoi: utilisateur?.id === proprietaire_id }; }
function ouvrirSession(u) {
  const jeton = nouveauJeton();
  db.prepare("DELETE FROM sessions WHERE expire < ?").run(Date.now());
  db.prepare("INSERT INTO sessions (jeton, utilisateur_id, expire) VALUES (?,?,?)").run(empreinte(jeton), u.id, Date.now() + DUREE_SESSION);
  return { jeton, utilisateur: { id: u.id, nom: u.nom, tel: u.tel, admin: !!u.admin } };
}
const routes = [];
const route = (methode, motif, options, action) => routes.push({ methode, motif: new RegExp(`^${motif.replace(":id", "(\\d+)")}$`), ...options, action });

route("GET", "/api/references", {}, () => ({ metiers: METIERS, lieux: LIEUX }));
route("POST", "/api/auth/inscription", { limite: 10 }, ({ corps }) => {
  const nom = texte(corps.nom, "Nom", 60); const tel = telephone(corps.tel); const mdp = texte(corps.motDePasse, "Mot de passe", 100, 8);
  exiger(!db.prepare("SELECT 1 FROM utilisateurs WHERE tel = ?").get(tel), "Ce numéro a déjà un compte.", 409);
  const r = db.prepare("INSERT INTO utilisateurs (tel, nom, mdp) VALUES (?,?,?)").run(tel, nom, hacher(mdp));
  return ouvrirSession({ id: Number(r.lastInsertRowid), nom, tel, admin: 0 });
});
route("POST", "/api/auth/connexion", { limite: 20 }, ({ corps }) => {
  const tel = telephone(corps.tel); const mdp = texte(corps.motDePasse, "Mot de passe", 100);
  const u = db.prepare("SELECT * FROM utilisateurs WHERE tel = ?").get(tel);
  exiger(u && verifier(mdp, u.mdp), "Numéro ou mot de passe incorrect.", 401);
  return ouvrirSession(u);
});
route("POST", "/api/auth/deconnexion", { auth: true }, ({ jeton }) => { db.prepare("DELETE FROM sessions WHERE jeton = ?").run(empreinte(jeton)); return { ok: true }; });
route("GET", "/api/moi", { auth: true }, ({ u }) => ({ id: u.id, nom: u.nom, tel: u.tel, admin: !!u.admin }));
route("GET", "/api/profils", {}, ({ params, u }) => {
  const conditions = [], valeurs = [];
  for (const champ of ["type", "metier"]) if (params.get(champ)) { conditions.push(`${champ} = ?`); valeurs.push(params.get(champ)); }
  if (params.get("miens")) { exiger(u, "Connectez-vous.", 401); conditions.push("proprietaire_id = ?"); valeurs.push(u.id); }
  const q = normaliser(params.get("q") || "").slice(0, 60);
  if (q) { conditions.push("instr(recherche, ?) > 0"); valeurs.push(q); }
  const page = Math.max(0, Math.min(1000, parseInt(params.get("page"), 10) || 0));
  const lignes = db.prepare(`SELECT id, proprietaire_id, type, nom, metier, pays, ville, quartier, tel, description, offres, photo, recherche FROM profils ${conditions.length ? "WHERE " + conditions.join(" AND ") : ""} ORDER BY (pays = ?) * 4 + (ville = ?) * 2 + (quartier = ?) DESC, maj_le DESC LIMIT 51 OFFSET ?`).all(...valeurs, params.get("pays") || "", params.get("ville") || "", params.get("quartier") || "", page * 50);
  return { profils: lignes.slice(0, 50).map((r) => publier(r, u)), suite: lignes.length > 50 };
});
const trouver = (id) => { const r = db.prepare("SELECT * FROM profils WHERE id = ?").get(id); exiger(r, "Profil introuvable.", 404); return r; };
route("GET", "/api/profils/:id", {}, ({ id, u }) => publier(trouver(id), u));
route("POST", "/api/profils", { auth: true, limite: 30 }, ({ corps, u }) => {
  const p = validerProfil(corps);
  const r = db.prepare(`INSERT INTO profils (proprietaire_id, ${COLONNES.join(",")}) VALUES (?${",?".repeat(COLONNES.length)})`).run(u.id, ...COLONNES.map((c) => p[c]));
  return publier(trouver(Number(r.lastInsertRowid)), u);
});
route("PUT", "/api/profils/:id", { auth: true }, ({ id, corps, u }) => {
  exiger(trouver(id).proprietaire_id === u.id, "Ce profil ne vous appartient pas.", 403);
  const p = validerProfil(corps);
  db.prepare(`UPDATE profils SET ${COLONNES.map((c) => c + " = ?").join(", ")}, maj_le = datetime('now') WHERE id = ?`).run(...COLONNES.map((c) => p[c]), id);
  return publier(trouver(id), u);
});
route("DELETE", "/api/profils/:id", { auth: true }, ({ id, u }) => {
  exiger(trouver(id).proprietaire_id === u.id || u.admin, "Action non autorisée.", 403);
  db.prepare("DELETE FROM profils WHERE id = ?").run(id); return { ok: true };
});
route("POST", "/api/demandes", { auth: true, limite: 30 }, ({ corps, u }) => {
  const p = trouver(Number(corps.profilId) || 0);
  exiger(p.proprietaire_id !== u.id, "Vous ne pouvez pas vous envoyer une demande.");
  db.prepare("INSERT INTO demandes (profil_id, client_id, message) VALUES (?,?,?)").run(p.id, u.id, texte(corps.message, "Message", 1000, 5));
  return { ok: true };
});
route("GET", "/api/demandes", { auth: true }, ({ u }) => {
  const base = `SELECT d.id, d.message, d.statut, d.cree_le, p.nom AS profil, p.tel AS telProfil, c.nom AS client, c.tel AS telClient FROM demandes d JOIN profils p ON p.id = d.profil_id JOIN utilisateurs c ON c.id = d.client_id`;
  return { recues: db.prepare(`${base} WHERE p.proprietaire_id = ? ORDER BY d.id DESC LIMIT 100`).all(u.id), envoyees: db.prepare(`${base} WHERE d.client_id = ? ORDER BY d.id DESC LIMIT 100`).all(u.id) };
});
route("PATCH", "/api/demandes/:id", { auth: true }, ({ id, corps, u }) => {
  exiger(["acceptée", "refusée", "terminée"].includes(corps.statut), "Statut invalide.");
  const r = db.prepare("UPDATE demandes SET statut = ? WHERE id = ? AND profil_id IN (SELECT id FROM profils WHERE proprietaire_id = ?)").run(corps.statut, id, u.id);
  exiger(r.changes, "Demande introuvable.", 404); return { ok: true };
});
route("POST", "/api/signalements", { auth: true, limite: 20 }, ({ corps, u }) => {
  const p = trouver(Number(corps.profilId) || 0);
  db.prepare("INSERT OR REPLACE INTO signalements (profil_id, auteur_id, motif) VALUES (?,?,?)").run(p.id, u.id, texte(corps.motif, "Motif", 300, 5));
  return { ok: true };
});
route("GET", "/api/signalements", { auth: true }, ({ u }) => {
  exiger(u.admin, "Réservé à l’administrateur.", 403);
  return db.prepare("SELECT s.id, s.motif, s.cree_le, p.id AS profilId, p.nom AS profil FROM signalements s JOIN profils p ON p.id = s.profil_id ORDER BY s.id DESC LIMIT 100").all();
});
route("GET", "/api/admin/stats", { auth: true }, ({ u }) => {
  exiger(u.admin, "Réservé à l’administrateur.", 403);
  const nbUtilisateurs = db.prepare("SELECT COUNT(*) AS n FROM utilisateurs").get().n;
  const nbProfils = db.prepare("SELECT COUNT(*) AS n FROM profils").get().n;
  const nbDemandes = db.prepare("SELECT COUNT(*) AS n FROM demandes").get().n;
  const nbSignalements = db.prepare("SELECT COUNT(*) AS n FROM signalements").get().n;
  let ca = 0, nbCommandes = 0;
  try { ca = db.prepare("SELECT COALESCE(SUM(montant),0) AS s FROM commandes_pi").get().s; nbCommandes = db.prepare("SELECT COUNT(*) AS n FROM commandes_pi").get().n; } catch {}
  return { nbUtilisateurs, nbProfils, nbDemandes, nbSignalements, ca, nbCommandes };
});
route("GET", "/api/admin/utilisateurs", { auth: true }, ({ u }) => {
  exiger(u.admin, "Réservé à l’administrateur.", 403);
  return db.prepare("SELECT id, nom, tel, admin FROM utilisateurs ORDER BY id DESC LIMIT 500").all();
});
route("POST", "/api/admin/promouvoir", { auth: true, limite: 10 }, ({ corps, u }) => {
  exiger(estSuperAdmin(u), "Seul le Super Admin TOUNKA peut promouvoir quelqu’un.", 403);
  const tel = telephone(corps.tel);
  const r = db.prepare("UPDATE utilisateurs SET admin = 1 WHERE tel = ?").run(tel);
  exiger(r.changes, "Ce numéro n'a pas encore de compte. Dis-lui de créer son compte d'abord.", 404);
  return { ok: true };
});
route("POST", "/api/admin/retirer", { auth: true, limite: 10 }, ({ corps, u }) => {
  exiger(estSuperAdmin(u), "Seul le Super Admin TOUNKA peut retirer un Admin.", 403);
  const tel = telephone(corps.tel);
  exiger(tel !== SUPER_ADMIN_TEL, "On ne peut pas retirer le Super Admin.", 403);
  db.prepare("UPDATE utilisateurs SET admin = 0 WHERE tel = ?").run(tel);
  return { ok: true };
});
route("POST", "/api/ia/recommander", { limite: 30 }, ({ corps }) => {
  const q = (corps.message || "").toLowerCase(); let metier = "";
  if (q.includes("telephone") || q.includes("portable") || q.includes("ordinateur") || q.includes("ecran") || q.includes("tv") || q.includes("téléphone")) metier = "Technicien Électronique";
  else if (q.includes("frigo") || q.includes("congelateur") || q.includes("congélateur")) metier = "Frigoriste";
  else if (q.includes("clim")) metier = "Climatisation";
  else if (q.includes("plafond") || q.includes("staff")) metier = "Staffeur";
  else if (q.includes("fer") || q.includes("portail") || q.includes("grille")) metier = "Ferrailleur";
  else if (q.includes("photo") || q.includes("video") || q.includes("vidéo")) metier = "Photographe / Vidéaste";
  else if (q.includes("coiff") || q.includes("cheveux")) metier = "Coiffeur";
  else if (q.includes("couture") || q.includes("habit") || q.includes("pagne")) metier = "Tailleur";
  else if (q.includes("maison") || q.includes("appartement") || q.includes("louer")) metier = "Agent immobilier";
  else if (q.includes("demenag") || q.includes("déménag")) metier = "Déménageur";
  else if (q.includes("livr")) metier = "Livreur / Moto-taxi";
  else if (q.includes("groupe") || q.includes("generateur") || q.includes("générateur")) metier = "Technicien Groupe électrogène";
  else if (q.includes("antenne") || q.includes("decodeur") || q.includes("décodeur") || q.includes("canal")) metier = "Technicien Antenne / Décodeur";
  else if (q.includes("jardin") || q.includes("herbe")) metier = "Jardinier";
  else if (q.includes("ongle") || q.includes("manucure") || q.includes("pedicure") || q.includes("pédicure")) metier = "Manucure / Pédicure";
  else if (q.includes("maquill") || q.includes("beauté") || q.includes("beaute") || q.includes("estheti")) metier = "Esthéticienne / Maquilleuse";
  const profils = metier ? db.prepare("SELECT id, nom, metier, ville, quartier, tel, description, offres, photo FROM profils WHERE metier = ? ORDER BY maj_le DESC LIMIT 10").all(metier) : [];
  return { reponse: metier ? `Je te recommande un ${metier}. Voici les meilleurs près de toi sur TOUNKA.` : "Dis-moi ce que tu cherches : réparation, couture, coiffure, déménagement... et je te trouve le bon artisan.", metierDetecte: metier, profils: profils.map(r => ({ ...r, offres: JSON.parse(r.offres || "[]") })) };
});
// ===== SEUL CHANGEMENT : TOUNKA IA 100% LOCAL - PAS DE GROK API, MARCHE TOUJOURS =====
route("POST", "/api/ia/grok", { limite: 30 }, ({ corps }) => {
  const messageClient = texte(corps.message, "Message", 1000, 1);
  const q = messageClient.toLowerCase();
  const mots = normaliser(messageClient).split(/[^a-z0-9]+/).filter(m => m.length >= 3).slice(0, 5);
  let profilsTrouves = [];
  try {
    if (mots.length) {
      const cond = mots.map(() => "instr(recherche, ?) > 0").join(" OR ");
      profilsTrouves = db.prepare(`SELECT id, nom, metier, ville, quartier, tel, description, offres, photo FROM profils WHERE ${cond} ORDER BY maj_le DESC LIMIT 10`).all(...mots);
    }
    if (!profilsTrouves.length) profilsTrouves = db.prepare(`SELECT id, nom, metier, ville, quartier, tel, description, offres, photo FROM profils ORDER BY maj_le DESC LIMIT 5`).all();
  } catch {}
  let reponse = "";
  if (q.includes("publi") || q.includes("profil") || q.includes("créer") || q.includes("creer") || q.includes("vendre") || q.includes("artisan")) reponse = "Salut bro, pour publier ton profil c'est simple : 1) Va sur Mon compte, connecte-toi. 2) Clique sur Créer un profil. 3) Mets ton nom, ton métier, ta ville, ton quartier, ton numéro WhatsApp. 4) Ajoute tes articles avec leurs photos et leurs prix. 5) Clique sur Enregistrer. C'est gratuit, pas de limite, jusqu'à 200 articles par profil. Tu veux que je te montre les artisans déjà publiés ?";
  else if (q.includes("pi") || q.includes("pai") || q.includes("commission") || q.includes("acheter") || q.includes("boutique")) reponse = "Salut bro, pour payer en Pi c'est simple : tu choisis l'article dans la Boutique, tu cliques sur Payer en Pi via TOUNKA. Ton Pi va d'abord chez TOUNKA, TOUNKA garde 5% commission. Quand le vendeur livre, tu cliques sur J'ai reçu, et TOUNKA libère le reste au vendeur. C'est sécurisé, personne ne peut te voler. Tu peux aussi commander sur WhatsApp directement avec le vendeur. Tu veux voir un article ?";
  else if (q.includes("trust") || q.includes("vérif") || q.includes("verif") || q.includes("document") || q.includes("dipl")) reponse = "TOUNKA-TRUST c'est pour éviter les faux documents à Natitingou. Tu vas dans Vérification, tu choisis ton fichier, tu mets nom de l'élève et nom de l'école, tu ancres sur Polygon avec MetaMask. Après tout le monde peut vérifier que ton document est vrai. Tu veux que je t'explique comment ancrer ?";
  else if (q.includes("bonjour") || q.includes("salut") || q.includes("hello") || q.includes("coucou")) reponse = "Salut bro, bienvenue sur TOUNKA PRESTATION ! Moi c'est TOUNKA IA, ton ami. Dis-moi, tu veux trouver un artisan, publier ton profil, acheter dans la Boutique ou payer en Pi ? Je connais tout sur TOUNKA, demande-moi tout.";
  else if (q.includes("merci")) reponse = "De rien bro, c'est normal, on est ensemble. Tu as une autre question sur TOUNKA ? Je suis là pour toi.";
  else reponse = "Salut bro, bienvenue sur TOUNKA PRESTATION ! Ici tu trouves les meilleurs artisans et vendeurs près de chez toi à Cotonou, Calavi, Porto-Novo, Natitingou. Tu peux trouver un artisan, publier ton profil, acheter dans la Boutique, payer en Pi ou sur WhatsApp. Dis-moi, tu veux trouver un artisan ou publier ton profil ? Je connais tout sur TOUNKA.";
  return { reponse, profils: profilsTrouves.map(p => ({ ...p, offres: JSON.parse(p.offres || "[]") })) };
});
async function verifierJetonPi(accessToken) {
  const r = await fetch(`${PI_API}/me`, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!r.ok) return null;
  const me = await r.json().catch(() => null);
  if (!me || !me.uid) return null;
  return { uid: String(me.uid), username: String(me.username || '') };
}
route("POST", "/api/pi/auth", { limite: 30 }, async ({ corps }) => {
  const accessToken = texte(corps.accessToken, "AccessToken", 4000);
  const pi = await verifierJetonPi(accessToken);
  if (!pi) throw new Erreur(401, "Jeton Pi invalide. Ouvre TOUNKA dans Pi Browser.");
  let u = db.prepare("SELECT * FROM utilisateurs WHERE nom = ?").get(pi.username);
  if (u) return ouvrirSession(u);
  const chiffresUid = pi.uid.replace(/-/g, '').replace(/[^\d]/g, '');
  let telPi = "229" + (chiffresUid.slice(-8).padStart(8, "0"));
  let essai = 0;
  while (db.prepare("SELECT 1 FROM utilisateurs WHERE tel = ?").get(telPi) && essai < 20) { essai++; telPi = "229" + String(90000000 + essai + Math.floor(Math.random()*1000)).slice(-8); }
  const res = db.prepare("INSERT INTO utilisateurs (tel, nom, mdp) VALUES (?,?,?)").run(telPi, pi.username, hacher("pi-" + pi.uid + "-tounka-2026"));
  u = db.prepare("SELECT * FROM utilisateurs WHERE id = ?").get(Number(res.lastInsertRowid));
  exiger(u, "Impossible de créer le compte Pi.", 500);
  return ouvrirSession(u);
});
route("POST", "/api/pi/approve", { limite: 50 }, async ({ corps }) => {
  const paymentId = texte(corps.paymentId, "PaymentId", 100);
  if (!PI_API_KEY) throw new Erreur(500, "PI_API_KEY manquant sur Render");
  const r = await fetch(`${PI_API}/payments/${paymentId}/approve`, { method: "POST", headers: { Authorization: `Key ${PI_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({}) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Erreur(400, d.error?.message || d.message || "Approve Pi échoué");
  console.log("PI APPROVE OK", paymentId);
  return { ok: true, payment: d };
});
route("POST", "/api/pi/complete", { limite: 50 }, async ({ corps, u }) => {
  const paymentId = texte(corps.paymentId, "PaymentId", 100);
  const txid = texte(corps.txid, "Txid", 200, 0);
  if (!PI_API_KEY) throw new Erreur(500, "PI_API_KEY manquant sur Render");
  const r = await fetch(`${PI_API}/payments/${paymentId}/complete`, { method: "POST", headers: { Authorization: `Key ${PI_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ txid }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Erreur(400, d.error?.message || d.message || "Complete Pi échoué");
  const montant = Number(d.amount || corps.montant || 0);
  const commission = montant * COMMISSION_PI;
  const pourVendeur = montant - commission;
  try {
    db.prepare(`INSERT INTO commandes_pi (payment_id, txid, article, montant, commission, pour_vendeur, vendeur, vendeur_tel, client, client_id, statut) VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(paymentId, txid, String(corps.article || "Article TOUNKA"), montant, commission, pourVendeur, String(corps.vendeur || ""), String(corps.vendeurTel || ""), u?.nom || "Client Pi", u?.id || null, "En attente - Pi bloqué chez TOUNKA");
    console.log("✅ TRANSFERT Pi OK", paymentId, montant, commission, pourVendeur);
  } catch(e) { console.log("Commande Pi non sauvée (mais paiement Pi OK)", e.message); }
  return { ok: true, montant, commission, pourVendeur, payment: d };
});
route("GET", "/api/pi/commandes", { auth: true }, ({ u }) => {
  try { return db.prepare(`SELECT * FROM commandes_pi WHERE client_id = ? OR vendeur_tel = ? OR ? = 1 ORDER BY id DESC LIMIT 100`).all(u.id, u.tel, u.admin ? 1 : 0); } catch { return []; }
});
route("POST", "/api/pi/livrer", { auth: true }, ({ corps }) => {
  const id = Number(corps.id) || 0; exiger(id, "Commande invalide.");
  try { db.prepare(`UPDATE commandes_pi SET statut = 'Livre - TOUNKA a envoye au vendeur' WHERE id = ?`).run(id); } catch {}
  return { ok: true };
});
async function lireCorps(req) {
  const morceaux = []; let taille = 0;
  for await (const m of req) { taille += m.length; if (taille <= 12000000) morceaux.push(m); }
  exiger(taille <= 12000000, "Envoi trop lourd.", 413);
  if (!taille) return {};
  exiger((req.headers["content-type"] || "").startsWith("application/json"), "Format JSON attendu.", 415);
  let c; try { c = JSON.parse(Buffer.concat(morceaux).toString()); } catch { throw new Erreur(400, "JSON invalide."); }
  exiger(c && typeof c === "object" && !Array.isArray(c), "JSON invalide.");
  return c;
}
function repondre(res, code, donnees) { res.writeHead(code, { ...SECURITE, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); res.end(JSON.stringify(donnees)); }
function adresse(req) { return (process.env.PROXY === "1" && req.headers["x-forwarded-for"]?.split(",").at(-1).trim()) || req.socket.remoteAddress; }
export const serveur = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://local");
    if (url.pathname === "/validation-key.txt") {
      res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache" });
      return res.end(process.env.PI_VALIDATION_KEY || "");
    }
    if (!url.pathname.startsWith("/api/")) {
      const f = Object.hasOwn(FICHIERS, url.pathname) && FICHIERS[url.pathname];
      if (!f || req.method !== "GET") return repondre(res, 404, { erreur: "Page introuvable." });
      const contenu = await readFile(join(FRONT, f[0]));
      const estImage = f[1].startsWith("image/"); const estManifest = f[1].includes("manifest");
      const contentType = estImage ? f[1] : estManifest ? f[1] : `${f[1]}; charset=utf-8`;
      res.writeHead(200, { ...SECURITE, "Content-Type": contentType, "Cache-Control": "no-cache" });
      return res.end(contenu);
    }
    let m; const r = routes.find((x) => x.methode === req.method && (m = url.pathname.match(x.motif)));
    exiger(r, "Route inconnue.", 404);
    if (r.limite) exiger(!tropDeRequetes(`${adresse(req)} ${r.motif}`, r.limite, 15 * 60 * 1000), "Trop d’essais. Réessayez dans quelques minutes.", 429);
    const jeton = req.headers.authorization?.replace(/^Bearer /, "") || "";
    const u = jeton ? db.prepare("SELECT u.* FROM sessions s JOIN utilisateurs u ON u.id = s.utilisateur_id WHERE s.jeton = ? AND s.expire > ?").get(empreinte(jeton), Date.now()) : undefined;
    if (r.auth) exiger(u, "Connectez-vous pour continuer.", 401);
    const corps = ["POST", "PUT", "PATCH"].includes(req.method) ? await lireCorps(req) : {};
    const resultat = await r.action({ corps, u, jeton, id: Number(m[1]), params: url.searchParams });
    repondre(res, 200, resultat);
  } catch (e) {
    if (e instanceof Erreur) return repondre(res, e.code, { erreur: e.message });
    console.error(e); repondre(res, 500, { erreur: "Erreur du serveur." });
  }
});
serveur.listen(PORT, () => console.log(`TOUNKA PRESTATION : http://localhost:${serveur.address().port}`));
