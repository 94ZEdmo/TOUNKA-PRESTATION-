// Serveur TOUNKA PRESTATION : API REST + fichiers du front-end.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { db } from "./db.js";
import { METIERS, LIEUX } from "./donnees.js";
import {
  hacher,
  verifier,
  nouveauJeton,
  empreinte,
  tropDeRequetes,
} from "./securite.js";

const PORT = Number(process.env.PORT ?? 3000);
const FRONT = join(dirname(fileURLToPath(import.meta.url)), "..", "frontend");
const FICHIERS = {
  "/": ["index.html", "text/html"],
  "/app.js": ["app.js", "text/javascript"],
  "/style.css": ["style.css", "text/css"],
  "/manifest.webmanifest": [
    "manifest.webmanifest",
    "application/manifest+json",
  ],
};
const SECURITE = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "same-origin",
  "Content-Security-Policy":
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com",
};
const DUREE_SESSION = 30 * 24 * 3600 * 1000;

class Erreur extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}
const exiger = (condition, message, code = 400) => {
  if (!condition) throw new Erreur(code, message);
};

function texte(v, nom, max, min = 1) {
  exiger(v === undefined || typeof v === "string", `${nom} invalide.`);
  const t = (v ?? "").trim();
  exiger(
    t.length >= min,
    `${nom} : champ obligatoire${ min > 1 ? ` (${min} caractères minimum)` : "" }.`
  );
  exiger(t.length <= max, `${nom} : ${max} caractères maximum.`);
  return t;
}
function telephone(v) {
  const t = texte(v, "Téléphone", 25).replace(/[^\d]/g, "");
  exiger(
    t.length >= 8 && t.length <= 15,
    "Téléphone : entre 8 et 15 chiffres, avec l’indicatif du pays."
  );
  return t;
}
const normaliser = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function validerProfil(c) {
  const p = {
    type: c.type,
    nom: texte(c.nom, "Nom", 80),
    metier: c.metier,
    pays: c.pays,
    ville: texte(c.ville, "Ville", 60),
    quartier: texte(c.quartier, "Quartier", 60),
    tel: telephone(c.tel),
    description: texte(c.description, "Description", 1000, 0),
    photo: c.photo || "",
  };
  exiger(["artisan", "vendeur"].includes(p.type), "Type de profil invalide.");
  exiger(METIERS.includes(p.metier), "Métier inconnu.");
  exiger(Object.hasOwn(LIEUX, p.pays), "Pays inconnu.");
  exiger(
    typeof p.photo === "string" &&
      p.photo.length <= 400000 &&
      (p.photo === "" ||
        /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.photo)),
    "Photo invalide ou trop lourde."
  );
  const offres = c.offres ?? [];
  exiger(
    Array.isArray(offres) && offres.length <= 40,
    "40 prestations ou articles maximum."
  );
  p.offres = offres.map((o) => ({
    n: texte(o?.n, "Prestation", 100),
    p: texte(o?.p, "Prix", 20, 0),
  }));
  p.recherche = normaliser(
    [
      p.nom,
      p.metier,
      p.ville,
      p.quartier,
      p.description,
      ...p.offres.map((o) => o.n),
    ].join(" ")
  );
  p.offres = JSON.stringify(p.offres);
  return p;
}
const COLONNES = [
  "type",
  "nom",
  "metier",
  "pays",
  "ville",
  "quartier",
  "tel",
  "description",
  "offres",
  "photo",
  "recherche",
];

function publier(r, utilisateur) {
  const { recherche, proprietaire_id, offres, ...reste } = r;
  return {
    ...reste,
    offres: JSON.parse(offres),
    aMoi: utilisateur?.id === proprietaire_id,
  };
}
function ouvrirSession(u) {
  const jeton = nouveauJeton();
  db.prepare("DELETE FROM sessions WHERE expire < ?").run(Date.now());
  db.prepare(
    "INSERT INTO sessions (jeton, utilisateur_id, expire) VALUES (?,?,?)"
  ).run(empreinte(jeton), u.id, Date.now() + DUREE_SESSION);
  return {
    jeton,
    utilisateur: { id: u.id, nom: u.nom, tel: u.tel, admin: !!u.admin },
  };
}

const routes = [];
const route = (methode, motif, options, action) =>
  routes.push({
    methode,
    motif: new RegExp(`^${motif.replace(":id", "(\\d+)")}$`),
    ...options,
    action,
  });

route("GET", "/api/references", {}, () => ({ metiers: METIERS, lieux: LIEUX }));

route("POST", "/api/auth/inscription", { limite: 10 }, ({ corps }) => {
  const nom = texte(corps.nom, "Nom", 60);
  const tel = telephone(corps.tel);
  const mdp = texte(corps.motDePasse, "Mot de passe", 100, 8);
  exiger(
    !db.prepare("SELECT 1 FROM utilisateurs WHERE tel = ?").get(tel),
    "Ce numéro a déjà un compte.",
    409
  );
  const r = db
    .prepare("INSERT INTO utilisateurs (tel, nom, mdp) VALUES (?,?,?)")
    .run(tel, nom, hacher(mdp));
  return ouvrirSession({ id: Number(r.lastInsertRowid), nom, tel, admin: 0 });
});
route("POST", "/api/auth/connexion", { limite: 20 }, ({ corps }) => {
  const tel = telephone(corps.tel);
  const mdp = texte(corps.motDePasse, "Mot de passe", 100);
  const u = db.prepare("SELECT * FROM utilisateurs WHERE tel = ?").get(tel);
  exiger(u && verifier(mdp, u.mdp), "Numéro ou mot de passe incorrect.", 401);
  return ouvrirSession(u);
});
route("POST", "/api/auth/deconnexion", { auth: true }, ({ jeton }) => {
  db.prepare("DELETE FROM sessions WHERE jeton = ?").run(empreinte(jeton));
  return { ok: true };
});
route("GET", "/api/moi", { auth: true }, ({ u }) => ({
  id: u.id,
  nom: u.nom,
  tel: u.tel,
  admin: !!u.admin,
}));

route("GET", "/api/profils", {}, ({ params, u }) => {
  const conditions = [],
    valeurs = [];
  for (const champ of ["type", "metier"])
    if (params.get(champ)) {
      conditions.push(`${champ} = ?`);
      valeurs.push(params.get(champ));
    }
  if (params.get("miens")) {
    exiger(u, "Connectez-vous.", 401);
    conditions.push("proprietaire_id = ?");
    valeurs.push(u.id);
  }
  const q = normaliser(params.get("q") || "").slice(0, 60);
  if (q) {
    conditions.push("instr(recherche, ?) > 0");
    valeurs.push(q);
  }
  const page = Math.max(
    0,
    Math.min(1000, parseInt(params.get("page"), 10) || 0)
  );
  const lignes = db
    .prepare(
      `SELECT id, proprietaire_id, type, nom, metier, pays, ville, quartier, tel, description, offres, recherche FROM profils ${conditions.length ? "WHERE " + conditions.join(" AND ") : ""} ORDER BY (pays = ?) * 4 + (ville = ?) * 2 + (quartier = ?) DESC, maj_le DESC LIMIT 51 OFFSET ?`
    )
    .all(
      ...valeurs,
      params.get("pays") || "",
      params.get("ville") || "",
      params.get("quartier") || "",
      page * 50
    );
  return {
    profils: lignes.slice(0, 50).map((r) => publier(r, u)),
    suite: lignes.length > 50,
  };
});
const trouver = (id) => {
  const r = db.prepare("SELECT * FROM profils WHERE id = ?").get(id);
  exiger(r, "Profil introuvable.", 404);
  return r;
};
route("GET", "/api/profils/:id", {}, ({ id, u }) => publier(trouver(id), u));
route("POST", "/api/profils", { auth: true, limite: 30 }, ({ corps, u }) => {
  exiger(
    db
      .prepare("SELECT COUNT(*) AS n FROM profils WHERE proprietaire_id = ?")
      .get(u.id).n < 5,
    "5 profils maximum par compte."
  );
  const p = validerProfil(corps);
  const r = db
    .prepare(
      `INSERT INTO profils (proprietaire_id, ${COLONNES.join( "," )}) VALUES (?${",?".repeat(COLONNES.length)})`
    )
    .run(u.id, ...COLONNES.map((c) => p[c]));
  return publier(trouver(Number(r.lastInsertRowid)), u);
});
route("PUT", "/api/profils/:id", { auth: true }, ({ id, corps, u }) => {
  exiger(
    trouver(id).proprietaire_id === u.id,
    "Ce profil ne vous appartient pas.",
    403
  );
  const p = validerProfil(corps);
  db.prepare(
    `UPDATE profils SET ${COLONNES.map((c) => c + " = ?").join( ", " )}, maj_le = datetime('now') WHERE id = ?`
  ).run(...COLONNES.map((c) => p[c]), id);
  return publier(trouver(id), u);
});
route("DELETE", "/api/profils/:id", { auth: true }, ({ id, u }) => {
  exiger(
    trouver(id).proprietaire_id === u.id || u.admin,
    "Action non autorisée.",
    403
  );
  db.prepare("DELETE FROM profils WHERE id = ?").run(id);
  return { ok: true };
});

route("POST", "/api/demandes", { auth: true, limite: 30 }, ({ corps, u }) => {
  const p = trouver(Number(corps.profilId) || 0);
  exiger(
    p.proprietaire_id !== u.id,
    "Vous ne pouvez pas vous envoyer une demande."
  );
  db.prepare(
    "INSERT INTO demandes (profil_id, client_id, message) VALUES (?,?,?)"
  ).run(p.id, u.id, texte(corps.message, "Message", 1000, 5));
  return { ok: true };
});
route("GET", "/api/demandes", { auth: true }, ({ u }) => {
  const base = `SELECT d.id, d.message, d.statut, d.cree_le, p.nom AS profil, p.tel AS telProfil, c.nom AS client, c.tel AS telClient FROM demandes d JOIN profils p ON p.id = d.profil_id JOIN utilisateurs c ON c.id = d.client_id`;
  return {
    recues: db
      .prepare(
        `${base} WHERE p.proprietaire_id = ? ORDER BY d.id DESC LIMIT 100`
      )
      .all(u.id),
    envoyees: db
      .prepare(`${base} WHERE d.client_id = ? ORDER BY d.id DESC LIMIT 100`)
      .all(u.id),
  };
});
route("PATCH", "/api/demandes/:id", { auth: true }, ({ id, corps, u }) => {
  exiger(
    ["acceptée", "refusée", "terminée"].includes(corps.statut),
    "Statut invalide."
  );
  const r = db
    .prepare(
      "UPDATE demandes SET statut = ? WHERE id = ? AND profil_id IN (SELECT id FROM profils WHERE proprietaire_id = ?)"
    )
    .run(corps.statut, id, u.id);
  exiger(r.changes, "Demande introuvable.", 404);
  return { ok: true };
});

route(
  "POST",
  "/api/signalements",
  { auth: true, limite: 20 },
  ({ corps, u }) => {
    const p = trouver(Number(corps.profilId) || 0);
    db.prepare(
      "INSERT OR REPLACE INTO signalements (profil_id, auteur_id, motif) VALUES (?,?,?)"
    ).run(p.id, u.id, texte(corps.motif, "Motif", 300, 5));
    return { ok: true };
  }
);
route("GET", "/api/signalements", { auth: true }, ({ u }) => {
  exiger(u.admin, "Réservé à l’administrateur.", 403);
  return db
    .prepare(
      "SELECT s.id, s.motif, s.cree_le, p.id AS profilId, p.nom AS profil FROM signalements s JOIN profils p ON p.id = s.profil_id ORDER BY s.id DESC LIMIT 100"
    )
    .all();
});

async function lireCorps(req) {
  const morceaux = [];
  let taille = 0;
  for await (const m of req) {
    taille += m.length;
    if (taille <= 600000) morceaux.push(m);
  }
  exiger(taille <= 600000, "Envoi trop lourd.", 413);
  if (!taille) return {};
  exiger(
    (req.headers["content-type"] || "").startsWith("application/json"),
    "Format JSON attendu.",
    415
  );
  let c;
  try {
    c = JSON.parse(Buffer.concat(morceaux).toString());
  } catch {
    throw new Erreur(400, "JSON invalide.");
  }
  exiger(c && typeof c === "object" && !Array.isArray(c), "JSON invalide.");
  return c;
}
function repondre(res, code, donnees) {
  res.writeHead(code, {
    ...SECURITE,
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(donnees));
}
function adresse(req) {
  // Derrière un proxy de confiance (hébergeur), définissez PROXY=1.
  return (
    (process.env.PROXY === "1" &&
      req.headers["x-forwarded-for"]?.split(",").at(-1).trim()) ||
    req.socket.remoteAddress
  );
}

export const serveur = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://local");
    if (!url.pathname.startsWith("/api/")) {
      const f = Object.hasOwn(FICHIERS, url.pathname) && FICHIERS[url.pathname];
      if (!f || req.method !== "GET")
        return repondre(res, 404, { erreur: "Page introuvable." });
      const contenu = await readFile(join(FRONT, f[0]));
      res.writeHead(200, {
        ...SECURITE,
        "Content-Type": `${f[1]}; charset=utf-8`,
        "Cache-Control": "no-cache",
      });
      return res.end(contenu);
    }
    let m;
    const r = routes.find(
      (x) => x.methode === req.method && (m = url.pathname.match(x.motif))
    );
    exiger(r, "Route inconnue.", 404);
    if (r.limite)
      exiger(
        !tropDeRequetes(`${adresse(req)} ${r.motif}`, r.limite, 15 * 60 * 1000),
        "Trop d’essais. Réessayez dans quelques minutes.",
        429
      );
    const jeton = req.headers.authorization?.replace(/^Bearer /, "") || "";
    const u = jeton
      ? db
          .prepare(
            "SELECT u.* FROM sessions s JOIN utilisateurs u ON u.id = s.utilisateur_id WHERE s.jeton = ? AND s.expire > ?"
          )
          .get(empreinte(jeton), Date.now())
      : undefined;
    if (r.auth) exiger(u, "Connectez-vous pour continuer.", 401);
    const corps = ["POST", "PUT", "PATCH"].includes(req.method)
      ? await lireCorps(req)
      : {};
    repondre(
      res,
      200,
      r.action({ corps, u, jeton, id: Number(m[1]), params: url.searchParams })
    );
  } catch (e) {
    if (e instanceof Erreur)
      return repondre(res, e.code, { erreur: e.message });
    console.error(e);
    repondre(res, 500, { erreur: "Erreur du serveur." });
  }
});
serveur.listen(PORT, () =>
  console.log(`TOUNKA PRESTATION : http://localhost:${serveur.address().port}`)
);
