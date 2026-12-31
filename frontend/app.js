'use strict';
// Front-end TOUNKA PRESTATION - COMPLET CORRIGÉ - COMME AZO - VRAI PI - + BOUTON GROK
let REF = { metiers: [], lieux: {} };
const lire = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
let lieu = lire('tounka-lieu');
let session = lire('tounka-session');
let stack = [{ v: lieu ? 'accueil' : 'pays' }];
let tour = 0;
const COMMISSION = 0.05;

let commandesPi = lire('tounka-commandes-pi') || [];
const sauverCommandesPi = () => ecrire('tounka-commandes-pi', commandesPi);

let bandeaux = lire('tounka-bandeaux') || {
  accueil: "🔥 TOUNKA PRESTATION • Trouvez le meilleur artisan près de chez vous • Carreleur • Plombier • Électricien • Menuisier • Livraison rapide à Cotonou, Calavi, Porto-Novo •",
  boutique: "🛒 BOUTIQUE TOUNKA • Ciment • Fer • Portes • Peinture • Matériel pro à petit prix • Commandez sur WhatsApp • Paiement en Pi sécurisé •"
};
const sauverBandeaux = () => ecrire('tounka-bandeaux', bandeaux);
function bandeauAccueil(){ const s=document.createElement('span'); s.textContent=bandeaux.accueil; return h('div',{class:'bandeau bandeau-accueil'}, s); }
function bandeauBoutique(){ const s=document.createElement('span'); s.textContent=bandeaux.boutique; return h('div',{class:'bandeau bandeau-boutique'}, s); }

async function seConnecterAvecPi(st){
  try{
    st.textContent = 'Connexion avec Pi... Ne ferme pas.';
    if(!window.TOUNKA_PI) throw new Error("pi.js non chargé. Vérifie index.html");
    const d = await window.TOUNKA_PI.tounkaConnectPi();
    if(!d || !d.utilisateur || !d.utilisateur.nom) throw new Error("Pi n'a pas renvoyé ton nom. Réessaie.");
    session = d;
    ecrire('tounka-session', session);
    st.textContent = 'Bienvenue ' + d.utilisateur.nom + ' (Pi)';
    racine('compte');
  }catch(e){
    console.log("Pi auth erreur", e);
    st.textContent = 'Connexion Pi annulée : ' + e.message;
  }
}
async function payerEnPi(article, vendeur, st){
  const montantPi = Number(article.prixPi) || 1;
  const commission = montantPi * COMMISSION;
  const pourVendeur = montantPi - commission;
  try{
    if(!window.TOUNKA_PI) throw new Error("pi.js non chargé");
    if(!session) throw new Error("Connecte-toi d'abord avec Pi");
    if(st) st.textContent = 'Paiement Pi en cours... Ne ferme pas.';
    const resPaiement = await window.TOUNKA_PI.tounkaPayerPi(montantPi, 'TOUNKA : ' + article.n, { app: 'tounka', article: article.n, vendeur: vendeur.nom, vendeurTel: vendeur.tel });
    console.log("Paiement Pi OK", resPaiement);
    commandesPi.push({ id: Date.now(), article: article.n, vendeur: vendeur.nom, telVendeur: vendeur.tel, client: session?.utilisateur?.nom || 'Client Pi', montant: montantPi, commission: commission, pourVendeur: pourVendeur, statut: 'En attente - Pi bloqué chez TOUNKA', date: new Date().toLocaleDateString() });
    sauverCommandesPi();
    if(st) st.textContent = `Paiement de ${montantPi} Pi reçu par TOUNKA ! Le vendeur doit livrer. Après livraison, tu cliques sur "J'ai reçu".`;
    setTimeout(()=>racine('compte'), 800);
  }catch(e){ console.log("Paiement Pi erreur", e); if(st) st.textContent = 'Paiement Pi annulé : ' + e.message; }
}
async function confirmerReception(id, st){
  try { await fetch('/api/pi/livrer', { method:'POST', headers:{'Content-Type':'application/json', ...(session && {Authorization:'Bearer '+session.jeton})}, body: JSON.stringify({ id }) }).catch(()=>{}); } catch {}
  const c = commandesPi.find(x=>x.id===id);
  if(c){
    c.statut = 'Livré - TOUNKA a envoyé ' + c.pourVendeur.toFixed(2) + ' Pi au vendeur';
    sauverCommandesPi();
  }
  if(st) st.textContent = 'Merci ! TOUNKA va libérer le Pi pour le vendeur.';
  rendre();
}

async function api(chemin, methode = 'GET', corps) {
  let r;
  try {
    r = await fetch('/api' + chemin, {
      method: methode,
      headers: { ...(corps && { 'Content-Type': 'application/json' }), ...(session && { Authorization: 'Bearer ' + session.jeton }) },
      body: corps && JSON.stringify(corps)
    });
  } catch { throw new Error('Pas de connexion au serveur. Vérifiez votre réseau.'); }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && session && !chemin.startsWith('/auth')) { session = null; ecrire('tounka-session', null); }
  if (!r.ok) {
    console.log("Erreur serveur détail:", r.status, d);
    throw new Error(d.erreur || d.error || ('Erreur du serveur (' + r.status + '). Réessaie, ou réduis tes photos.'));
  }
  return d;
}

const $ = (id) => document.getElementById(id);
function h(tag, props, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k.startsWith('on')) e[k] = v; else if (k === 'class') e.className = v; else e.setAttribute(k, v);
  }
  for (const c of enfants.flat()) if (c != null && c !== false) e.append(c);
  return e;
}
const btn = (t, f, c) => h('button', { type: 'button', class: c || '', onclick: f }, t);
const champ = (t, el) => h('label', {}, t, el);
const saisir = (id, valeur = '', props = {}) => { const e = h('input', { id, ...props }); e.value = valeur; return e; };
const zone = (id, valeur = '', lignes = 4) => { const e = h('textarea', { id, rows: lignes }); e.value = valeur; return e; };
const choix = (id, options, valeur) => { const e = h('select', { id }, options.map(([k, t]) => h('option', { value: k }, t))); e.value = valeur; return e; };
const statut = () => h('p', { role: 'status' });
const vide = (t) => h('p', { class: 'mute' }, t);
const prix = (p) => (p ? p + ' FCFA' : 'Sur devis');
const go = (v, a) => { stack.push({ v, ...a }); rendre(); };
const racine = (v) => { stack = [{ v }]; rendre(); };

function action(texte, st, f, classe = 'primary') {
  const b = btn(texte, async () => {
    b.disabled = true; st.textContent = '';
    try { await f(); } catch (e) { st.textContent = e.message; } finally { b.disabled = false; }
  }, classe);
  return b;
}
function aConfirmer(texte, st, f) {
  let sur = false;
  const b = action(texte, st, async () => {
    if (!sur) { sur = true; b.textContent = 'Toucher encore pour confirmer'; return; }
    await f();
  }, '');
  return b;
}
function filtres(extra) {
  return new URLSearchParams({ ...(lieu || {}), ...extra }).toString();
}
const fiche = (p) => h('button', { type: 'button', class: 'card', onclick: () => go('profil', { id: p.id }) },
  (p.offres?.[0]?.photo || p.photo) ? h('img', { class: 'photo', src: p.offres?.[0]?.photo || p.photo, alt: 'Photo de ' + p.nom }) : null,
  h('strong', {}, p.nom), h('span', { class: 'mute' }, `${p.type === 'vendeur' ? 'Vendeur · ' : ''}${p.metier} · ${p.quartier}, ${p.ville}`),
  p.description ? h('span', { class: 'mute' }, p.description.slice(0, 80)) : null);
const contact = (tel) => h('a', { class: 'link', href: 'https://wa.me/' + tel, target: '_blank', rel: 'noopener' }, 'WhatsApp +' + tel);

function saisieLibre(titre, f) {
  const i = saisir('autre', '', { maxlength: 60 });
  const ok = () => { if (i.value.trim()) f(i.value.trim()); };
  i.onkeydown = (e) => { if (e.key === 'Enter') ok(); };
  return h('div', { class: 'card' }, champ(titre, i), btn('Valider', ok, 'primary'));
}
function reduirePhoto(fichier) {
  return new Promise((ok, ko) => {
    const url = URL.createObjectURL(fichier), image = new Image();
    image.onload = () => {
      const k = Math.min(1, 800 / Math.max(image.width, image.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(image.width * k)); c.height = Math.max(1, Math.round(image.height * k));
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(image, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      let qualite = 0.7;
      let data = c.toDataURL('image/jpeg', qualite);
      while (data.length > 250000 && qualite > 0.2) {
        qualite -= 0.1;
        data = c.toDataURL('image/jpeg', qualite);
      }
      ok(data);
    };
    image.onerror = () => { URL.revokeObjectURL(url); ko(new Error('Image illisible. Choisissez un fichier JPEG ou PNG.')); };
    image.src = url;
  });
}

const V = {
  pays: () => ['Choisissez votre pays', 'Étape 1 sur 3', Object.keys(REF.lieux).map((pays) => btn(pays, () => go('ville', { pays })))],
  ville: ({ pays }) => ['Choisissez votre ville', `Étape 2 sur 3 · ${pays}`, [
    ...Object.keys(REF.lieux[pays]).map((ville) => btn(ville, () => go('quartier', { pays, ville }))),
    saisieLibre('Autre ville', (ville) => go('quartier', { pays, ville }))]],
  quartier: ({ pays, ville }) => {
    const fixer = (quartier) => { lieu = { pays, ville, quartier }; ecrire('tounka-lieu', lieu); racine('accueil'); };
    return ['Choisissez votre quartier', `Étape 3 sur 3 · ${ville}`, [...(REF.lieux[pays][ville] || []).map((q) => btn(q, () => fixer(q))), saisieLibre('Autre quartier', fixer)]];
  },
  accueil: () => {
    const grille = h('div', { class: 'grid' }, REF.metiers.map((m) => btn(m, () => go('liste', { m }))));
    const q = saisir('q', '', { type: 'search', placeholder: 'Ex. : carreleur, porte, Akpakpa', maxlength: 60 });
    const res = h('div', { class: 'col' });
    let attente, n = 0;
    const montrerMetiers = () => res.replaceChildren(h('h2', {}, 'Nos métiers'), grille);
    q.oninput = () => {
      clearTimeout(attente); const mien = ++n;
      if (!q.value.trim()) return montrerMetiers();
      attente = setTimeout(async () => {
        try {
          const { profils } = await api('/profils?' + filtres({ q: q.value.trim() }));
          if (mien === n) res.replaceChildren(...(profils.length ? profils.map(fiche) : [vide('Aucun résultat. Essayez un autre mot.')]));
        } catch (e) { if (mien === n) res.replaceChildren(vide(e.message)); }
      }, 300);
    };
    montrerMetiers();
    return ['Trouvez le bon artisan', lieu ? `${lieu.quartier}, ${lieu.ville}` : '', [
      bandeauAccueil(),
      btn('🤖 Demander à l’IA TOUNKA - Trouve-moi un artisan', () => go('ia'), 'primary'),
      // ===== NOUVEAU BOUTON GROK - SEUL AJOUT ICI =====
      btn('💬 Parler à TOUNKA IA - Grok, il connaît tout sur TOUNKA', () => go('grok'), 'primary'),
      session?.utilisateur?.admin && btn('🎛️ Interface Admin', () => go('admin'), ''),
      btn('Changer de lieu', () => go('pays')),
      h('h2', {}, 'Voir les profils publiés'),
      h('div', { class: 'row' }, [
        btn('👷 Voir TOUS les Artisans', () => go('tous-artisans'), 'primary'),
        btn('🛒 Voir TOUS les Vendeurs', () => go('tous-vendeurs'), 'primary'),
      ]),
      h('p', { class: 'mute' }, 'Clique pour voir tous les profils déjà publiés, avec leurs photos.'),
      champ('Rechercher', q), res]];
  },
  ia: () => {
    const input = saisir('ia-q', '', { placeholder: 'Ex: mon frigo ne marche plus, je veux un photographe...', maxlength: 200 });
    const res = h('div', { class: 'col' });
    const st = statut();
    const demander = async () => {
      if (!input.value.trim()) { st.textContent = 'Dis-moi ce que tu cherches.'; return; }
      st.textContent = 'L’IA TOUNKA réfléchit...';
      try {
        const d = await api('/ia/recommander', 'POST', { message: input.value });
        res.replaceChildren(
          h('p', { class: 'card' }, d.reponse),
          ...(d.profils.length ? d.profils.map(fiche) : [vide('Aucun profil pour ce métier pour le moment.')])
        );
        st.textContent = '';
      } catch (e) { st.textContent = e.message; }
    };
    input.onkeydown = (e) => { if (e.key === 'Enter') demander(); };
    return ['🤖 IA TOUNKA', 'Dis-moi ton problème, je te trouve le bon artisan', [champ('Ton besoin', input), btn('Demander à l’IA', demander, 'primary'), st, res]];
  },
  // ===== NOUVELLE PAGE GROK - CHAT COMME WHATSAPP - SEUL AJOUT =====
  grok: () => {
    const chat = h('div', { class: 'col' });
    const input = saisir('grok-q', '', { placeholder: 'Ex: Comment je publie mon profil ? Comment je paie en Pi ? Trouve-moi un plombier à Cotonou...', maxlength: 1000 });
    const st = statut();
    const ajouterMsg = (qui, texteMsg) => {
      chat.append(h('div', { class: 'card' }, h('strong', {}, qui === 'moi' ? 'Toi :' : 'TOUNKA IA (Grok) :'), h('span', {}, texteMsg)));
      chat.scrollIntoView({ behavior: 'smooth', block: 'end' });
    };
    ajouterMsg('ia', 'Salut bro, bienvenue sur TOUNKA PRESTATION ! Moi c’est TOUNKA IA, je connais tout sur la plateforme. Tu veux trouver un artisan ? Publier ton profil ? Payer en Pi ? Demande-moi tout, je te réponds.');
    const envoyer = async (texteForce) => {
      const msg = (texteForce || input.value || '').trim();
      if (!msg) { st.textContent = 'Écris ta question bro.'; return; }
      ajouterMsg('moi', msg);
      input.value = '';
      st.textContent = 'TOUNKA IA (Grok) réfléchit, il cherche dans la plateforme...';
      try {
        const d = await api('/ia/grok', 'POST', { message: msg });
        ajouterMsg('ia', d.reponse);
        if (d.profils && d.profils.length) {
          chat.append(h('h2', {}, 'Artisans / Vendeurs trouvés pour toi :'));
          for (const p of d.profils) chat.append(fiche(p));
        }
        st.textContent = '';
      } catch (e) { st.textContent = e.message; ajouterMsg('ia', 'Désolé bro, Grok ne répond pas pour le moment. Réessaie dans 1 min, ou demande à l’Admin TOUNKA sur WhatsApp.'); }
    };
    input.onkeydown = (e) => { if (e.key === 'Enter') envoyer(); };
    return ['💬 TOUNKA IA - Grok', 'Il connaît tout sur TOUNKA, il répond aux clients, il cherche dans la plateforme', [
      h('div', { class: 'row' }, [
        btn('Comment publier mon profil ?', () => envoyer('Comment je publie mon profil sur TOUNKA ? Explique-moi étape par étape.'), ''),
        btn('Comment payer en Pi ?', () => envoyer('Comment je paie en Pi sur TOUNKA ? Explique-moi la commission 5% et la livraison.'), ''),
        btn('Trouve-moi un plombier', () => envoyer('Trouve-moi un plombier près de chez moi.'), ''),
        btn('C’est quoi TOUNKA-TRUST ?', () => envoyer('C’est quoi TOUNKA-TRUST et la vérification sur Polygon ?'), ''),
      ]),
      chat,
      champ('Ta question sur TOUNKA', input),
      btn('Envoyer à TOUNKA IA', () => envoyer(), 'primary'),
      st
    ]];
  },
  verification: () => {
    const CONTRACT_ADDRESS = '0xfc9b294EF729c1C6b9bbFb31756c771D191C45A4';
    const CONTRACT_ABI = [
      "function ancrer(string hashDocument, string nomEleve, string nomEcole, string fichierNom) public",
      "function verifier(string hashDocument) public view returns (bool, string, string, string, uint256, address)"
    ];
    let docs = lire('tounka-trust-docs') || {};
    const sauverDocs = () => ecrire('tounka-trust-docs', docs);
    const st = h('div', { class: 'card' });
    const searchHash = saisir('trust-search', '', { placeholder: 'Coller un Hash ou Scanner QR...' });
    const nomEleve = saisir('trust-eleve', '', { placeholder: "Nom de l'élève - ex: SALIFOU MOU" });
    const nomEcole = saisir('trust-ecole', '', { placeholder: "Nom de l'école - ex: Lycée de Natitingou" });
    const hashAffiche = h('div', { class: 'card' }, 'Hash : En attente...');
    const infoFichier = h('div', { class: 'card' }, 'Aucun fichier choisi.');
    const lienContrat = h('a', { class: 'link', href: 'https://polygonscan.com/address/' + CONTRACT_ADDRESS, target: '_blank', rel: 'noopener' }, 'Voir mon contrat sur Polygonscan : ' + CONTRACT_ADDRESS.slice(0,10) + '...');
    let hashActuel = '', dernierHash = '';
    const getHash = async (file) => {
      const buf = await file.arrayBuffer();
      const h = await crypto.subtle.digest('SHA-256', buf);
      return Array.from(new Uint8Array(h)).map(b=>b.toString(16).padStart(2,'0')).join('');
    };
    const lireFichier = (file) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(file); });
    const inputFichier = h('input', { type: 'file', accept: '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.jpg,.jpeg,.png,.webp,.gif,.mp4,.mov,.avi,.mp3,.wav,.zip,.rar' });
    let veutVerifier = false;
    const ouvrirDB = () => new Promise((ok, ko) => {
      const req = indexedDB.open('tounka-trust-db', 1);
      req.onupgradeneeded = () => { try{ req.result.createObjectStore('fichiers'); }catch{} };
      req.onsuccess = () => ok(req.result);
      req.onerror = () => ko(req.error);
    });
    const sauverFichierGros = async (hash, file) => {
      try{
        const db = await ouvrirDB();
        await new Promise((ok, ko) => {
          const tx = db.transaction('fichiers', 'readwrite');
          tx.objectStore('fichiers').put(file, hash);
          tx.oncomplete = ok; tx.onerror = () => ko(tx.error);
        });
      }catch(e){ console.log('IndexedDB erreur', e); }
    };
    const lireFichierGros = async (hash) => {
      try{
        const db = await ouvrirDB();
        return await new Promise((ok, ko) => {
          const tx = db.transaction('fichiers', 'readonly');
          const req = tx.objectStore('fichiers').get(hash);
          req.onsuccess = () => ok(req.result);
          req.onerror = () => ko(req.error);
        });
      }catch(e){ return null; }
    };
    const ouvrirDansMetaMask = () => {
      const site = window.location.host + window.location.pathname;
      window.location.href = 'https://metamask.app.link/dapp/' + site;
    };
    const btnOuvrirMetaMask = btn('🦊 OUVRIR DANS METAMASK', ouvrirDansMetaMask, 'primary');
    const btnRetelchargerDoc = btn('📄 RETÉLÉCHARGER MON DOCUMENT D’ORIGINE', async () => {
      const h = dernierHash || hashActuel; const d = docs[h]; if(!d) return;
      const gros = await lireFichierGros(h);
      if(gros){
        const a = document.createElement('a');
        a.href = URL.createObjectURL(gros);
        a.download = d.fichierNom || gros.name || 'document';
        a.click();
        st.textContent = '✅ Ton document d’origine est retéléchargé : ' + a.download;
        return;
      }
      if(d.fichierData){
        const a = document.createElement('a'); a.href = d.fichierData; a.download = d.fichierNom; a.click();
        st.textContent = '✅ Ton document d’origine est retéléchargé : ' + d.fichierNom;
        return;
      }
      if(inputFichier.files[0]){
        const a = document.createElement('a'); a.href = URL.createObjectURL(inputFichier.files[0]); a.download = inputFichier.files[0].name; a.click();
        st.textContent = '✅ Ton document d’origine est retéléchargé : ' + inputFichier.files[0].name;
        return;
      }
      st.textContent = 'Ce document a été ancré avant la correction, il n’a pas été gardé.';
    }, 'primary');
    const btnCertificat = btn('📜 TÉLÉCHARGER MON CERTIFICAT', () => {
      const h = dernierHash || hashActuel; const d = docs[h]; if(!d) return;
      const texte = `CERTIFICAT TOUNKA-TRUST\n\nNom : ${d.eleve}\nEcole : ${d.ecole}\nFichier : ${d.fichierNom}\nHash : ${h}\nDate : ${d.date}\nContrat : ${CONTRACT_ADDRESS}\n`;
      const blob = new Blob([texte], { type: 'text/plain' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'Certificat-TOUNKA-TRUST-' + d.fichierNom + '.txt'; a.click();
      st.textContent = '✅ Certificat téléchargé.';
    }, '');
    const btnQR = btn('🔳 TÉLÉCHARGER MON QR CODE', () => {
      const h = dernierHash || hashActuel; const d = docs[h]; if(!d) return;
      const lien = 'TOUNKA-TRUST - Verification Hash : ' + h + '\nEleve : ' + d.eleve + '\nEcole : ' + d.ecole + '\nFichier : ' + d.fichierNom + '\nContrat : ' + CONTRACT_ADDRESS;
      const blob = new Blob([lien], { type: 'text/plain' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'QR-TOUNKA-TRUST-' + h.slice(0,8) + '.txt'; a.click();
      st.textContent = '✅ QR Code téléchargé.';
    }, '');
    const griserBoutons = () => { for(const b of [btnRetelchargerDoc, btnCertificat, btnQR]){ b.disabled = true; b.style.opacity = '0.45'; b.style.filter = 'grayscale(1)'; } };
    const activerBoutons = () => { for(const b of [btnRetelchargerDoc, btnCertificat, btnQR]){ b.disabled = false; b.style.opacity = '1'; b.style.filter = 'none'; } };
    griserBoutons();
    const RPCS_POLYGON = ['https://rpc.ankr.com/polygon','https://polygon-bor-rpc.publicnode.com','https://1rpc.io/matic','https://polygon.llamarpc.com'];
    const mettreSurPolygon = async () => {
      if(!window.ethereum) return;
      try{ await window.ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x89' }] }); }
      catch(e){ if(e.code === 4902){ await window.ethereum.request({ method: 'wallet_addEthereumChain', params: [{ chainId: '0x89', chainName: 'Polygon Mainnet', nativeCurrency: { name: 'POL', symbol: 'POL', decimals: 18 }, rpcUrls: ['https://rpc.ankr.com/polygon'], blockExplorerUrls: ['https://polygonscan.com'] }] }); } }
    };
    const getContractLecture = async () => {
      for(const rpc of RPCS_POLYGON){
        try{
          const provider = new window.ethers.JsonRpcProvider(rpc);
          const contract = new window.ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, provider);
          await provider.getBlockNumber();
          return contract;
        }catch(e){}
      }
      throw new Error('Serveurs Polygon en panne, réessaie dans 1 min.');
    };
    const getContractEcriture = async () => {
      if(!window.ethers) throw new Error('Ethers non chargé.');
      if(!window.ethereum){ ouvrirDansMetaMask(); throw new Error('Ouverture de MetaMask... Re-clique sur ANCRER dans MetaMask.'); }
      await mettreSurPolygon();
      const provider = new window.ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      return new window.ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
    };
    const afficherInfoFichier = (file) => {
      const tailleMo = (file.size / 1024 / 1024).toFixed(2);
      infoFichier.textContent = `Fichier : ${file.name} | Taille : ${tailleMo} Mo`;
    };
    inputFichier.onchange = async () => {
      if(!inputFichier.files[0]) return;
      const file = inputFichier.files[0];
      afficherInfoFichier(file);
      hashActuel = await getHash(file);
      hashAffiche.textContent = 'Hash : ' + hashActuel;
      if(veutVerifier){ veutVerifier = false; verifier(); }
    };
    const ancrer = async () => {
      const file = inputFichier.files[0];
      if(!file){ st.textContent = 'Choisis un fichier.'; inputFichier.click(); return; }
      try{
        st.textContent = 'Calcul du Hash...';
        const hash = await getHash(file);
        await sauverFichierGros(hash, file);
        let fichierData = '';
        if(file.size < 4000000){ fichierData = await lireFichier(file); }
        st.textContent = 'Ouverture de MetaMask...';
        const contract = await getContractEcriture();
        const tx = await contract.ancrer(hash, nomEleve.value || '', nomEcole.value || '', file.name);
        st.textContent = 'Transaction envoyée sur Polygon : ' + tx.hash + ' - Attends confirmation...';
        await tx.wait();
        docs[hash] = { eleve: nomEleve.value, ecole: nomEcole.value, fichierNom: file.name, fichierType: file.type, fichierTaille: (file.size/1024/1024).toFixed(2)+' Mo', fichierData, date: new Date().toLocaleString(), tx: tx.hash };
        sauverDocs();
        hashActuel = hash; dernierHash = hash;
        hashAffiche.textContent = 'Hash ANCRÉ sur Polygon : ' + hash;
        st.textContent = '✅ DOCUMENT ANCRÉ SUR POLYGON ! (' + file.name + ') Tx : ' + tx.hash;
        activerBoutons();
      }catch(e){ st.textContent = 'Ancrage annulé / erreur : ' + e.message; }
    };
    const verifier = async () => {
      const file = inputFichier.files[0];
      if(!file){ veutVerifier = true; st.textContent = 'Choisis le fichier à vérifier...'; inputFichier.click(); return; }
      try{
        st.textContent = 'Vérification sur Polygon...';
        const hash = await getHash(file);
        const contract = await getContractLecture();
        const res = await contract.verifier(hash);
        if(res[0]){
          st.textContent = `✅ VRAI SUR POLYGON - Élève : ${res[1]} | École : ${res[2]} | Fichier : ${res[3]} | Ancré le ${new Date(Number(res[4])*1000).toLocaleString()}`;
          dernierHash = hash; hashActuel = hash;
          if(docs[hash]) activerBoutons();
          else { docs[hash] = { eleve: res[1], ecole: res[2], fichierNom: res[3], fichierData: '', date: new Date(Number(res[4])*1000).toLocaleString() }; sauverDocs(); }
        } else {
          st.textContent = `❌ FAUX - DOCUMENT MODIFIÉ ! Hash : ${hash} - Ce hash n'existe pas sur Polygon.`;
        }
      }catch(e){ st.textContent = 'Erreur vérification : ' + e.message; }
    };
    const verifierParHash = async () => {
      const h = searchHash.value.trim().toLowerCase() || hashActuel;
      if(!h){ st.textContent = 'Colle un hash'; return; }
      try{
        st.textContent = 'Vérification sur Polygon...';
        const contract = await getContractLecture();
        const res = await contract.verifier(h);
        if(res[0]){
          st.textContent = `✅ VRAI SUR POLYGON - Document trouvé : ${res[1]} - ${res[2]} - ${new Date(Number(res[4])*1000).toLocaleString()}`;
          dernierHash = h; hashActuel = h; activerBoutons();
        } else { st.textContent = '❌ FAUX - Aucun document avec ce hash sur Polygon.'; }
      }catch(e){ st.textContent = 'Erreur : ' + e.message; }
    };
    return ['🛡️ TOUNKA-TRUST - Vérification', 'La Confiance de Natitingou • Sur Polygon Mainnet, le vrai', [
      h('div', { class: 'card' }, h('strong', {}, 'BLOCKCHAIN • VÉRIFIABLE • SÉCURISÉ • POLYGON MAINNET')),
      h('div', { class: 'card' }, lienContrat),
      h('div', { class: 'card' }, btnOuvrirMetaMask),
      h('div', { class: 'card' }, champ('Coller un Hash ou Scanner QR', searchHash), btn('Vérifier', verifierParHash, 'primary')),
      h('p', { class: 'card' }, 'Plus de faux documents à Natitingou - Ancrez, Vérifiez, Faites confiance. Sur Polygon, le vrai.'),
      h('div', { class: 'row' }, [btn('+ ANCRER SUR POLYGON', ancrer, 'primary'), btn('🔍 VÉRIFIER SUR POLYGON', verifier, '')]),
      h('div', { class: 'card' },
        h('h2', {}, '📄 MODULE 1 - DOCUMENTS • ACTIF • POLYGON'),
        champ("Nom de l'élève", nomEleve),
        champ("Nom de l'école", nomEcole),
        champ('Choisir un fichier', inputFichier),
        infoFichier,
        hashAffiche,
        btn('1. ANCRER LE DOCUMENT SUR POLYGON', ancrer, 'primary'),
        btn('2. VÉRIFIER LE DOCUMENT SUR POLYGON', verifier, ''),
        st
      ),
      h('div', { class: 'card' },
        h('h2', {}, '📥 MES TÉLÉCHARGEMENTS'),
        h('p', { class: 'mute' }, 'Les boutons sont grisés au début. Après avoir ancré sur Polygon, ils deviennent colorés, tu peux cliquer.'),
        btnRetelchargerDoc,
        btnCertificat,
        btnQR
      ),
      h('div', { class: 'card' }, h('strong', {}, '🌍 Parcelles'), h('span', { class: 'mute' }, '1 Parcelle = 1 NFT'), h('span', { class: 'tag' }, 'BIENTÔT')),
      h('div', { class: 'card' }, h('strong', {}, '🌾 Agriculture'), h('span', { class: 'mute' }, 'Du champ à l’assiette'), h('span', { class: 'tag' }, 'BIENTÔT')),
      h('div', { class: 'card' }, h('strong', {}, '🤝 Aide ONG'), h('span', { class: 'mute' }, 'Chaque franc tracé'), h('span', { class: 'tag' }, 'BIENTÔT')),
      h('div', { class: 'card' }, h('strong', {}, '👩🏾‍🤝‍👩🏾 Tontines'), h('span', { class: 'mute' }, 'Contrat qui ne vole pas'), h('span', { class: 'tag' }, 'BIENTÔT')),
      h('p', { class: 'mute' }, 'TOUNKA-TRUST © 2026 - Natitingou / Cotonou, Bénin - Propulsé par Polygon Mainnet'),
    ]];
  },
  admin: async () => {
    if (!session?.utilisateur?.admin) return ['Accès refusé', '', [vide('Réservé à l’administrateur.')]];
    const stats = await api('/admin/stats');
    const users = await api('/admin/utilisateurs');
    const st = statut();
    const inputPromouvoir = saisir('promouvoir-tel', '', { placeholder: '229 01 ...', type: 'tel' });
    const promouvoir = async (retirer) => {
      const tel = inputPromouvoir.value;
      if (!tel.trim()) { st.textContent = 'Tape le numéro WhatsApp de la personne.'; return; }
      try {
        await api(retirer ? '/admin/retirer' : '/admin/promouvoir', 'POST', { tel });
        st.textContent = retirer ? 'C’est bon, elle n’est plus Admin.' : 'C’est bon Boss, cette personne est maintenant Admin !';
        setTimeout(() => rendre(), 800);
      } catch (e) { st.textContent = e.message; }
    };
    return ['🎛️ Interface Admin', 'Tableau de bord TOUNKA', [
      h('div', { class: 'card' },
        h('strong', {}, 'Utilisateurs : ' + stats.nbUtilisateurs),
        h('span', {}, 'Profils : ' + stats.nbProfils),
        h('span', {}, 'Demandes : ' + stats.nbDemandes),
        h('span', {}, 'Signalements : ' + stats.nbSignalements),
        h('span', {}, 'Commandes Pi : ' + stats.nbCommandes + ' | Total Pi : ' + stats.ca + ' Pi')
      ),
      h('div', { class: 'card' },
        h('h2', {}, '➕ Nommer quelqu’un Admin - Réservé au Super Admin'),
        h('p', { class: 'mute' }, 'La personne doit déjà avoir créé son compte sur TOUNKA. Tape son numéro WhatsApp avec indicatif. Seul le Super Admin peut faire ça, les autres Admins seront bloqués.'),
        champ('Numéro WhatsApp de la personne', inputPromouvoir),
        h('div', { class: 'row' }, [
          btn('✅ Mettre cette personne Admin', () => promouvoir(false), 'primary'),
          btn('❌ Enlever cette personne Admin', () => promouvoir(true), '')
        ]),
        st
      ),
      h('h2', {}, 'Tous les utilisateurs'),
      ...users.map(u => h('div', { class: 'card' }, h('strong', {}, u.nom), h('span', { class: 'mute' }, '+' + u.tel + (u.admin ? ' - ADMIN' : '')), u.admin ? null : btn('✅ Nommer Admin', () => { inputPromouvoir.value = u.tel; promouvoir(false); }, ''))),
      btn('Voir les signalements', () => go('compte'), ''),
      btn('Voir mes commandes Pi', () => go('compte'), 'primary')
    ]];
  },
  liste: async ({ m, page = 0 }) => {
    const { profils, suite } = await api('/profils?' + filtres({ type: 'artisan', metier: m, page }));
    return [m, 'Les plus proches de vous en premier', [
      ...(profils.length ? profils.map(fiche) : [vide('Aucun profil pour ce métier.'), btn('Créer un profil', () => go('edit'), 'primary')]),
      suite && btn('Voir plus', () => go('liste', { m, page: page + 1 }))]];
  },
  'tous-artisans': async ({ page = 0 }) => {
    const { profils, suite } = await api('/profils?type=artisan&page=' + page);
    return ['Tous les Artisans', 'Tous les artisans qui ont publié leur profil', [
      ...(profils.length ? profils.map(fiche) : [vide('Aucun artisan pour le moment. Sois le premier !'), btn('Créer un profil', () => go('edit'), 'primary')]),
      suite && btn('Voir plus', () => go('tous-artisans', { page: page + 1 }))]];
  },
  'tous-vendeurs': async ({ page = 0 }) => {
    const { profils, suite } = await api('/profils?type=vendeur&page=' + page);
    return ['Tous les Vendeurs', 'Tous les vendeurs qui ont publié leur profil', [
      ...(profils.length ? profils.map((p) => h('button', { type: 'button', class: 'card', onclick: () => go('profil', { id: p.id }) },
        (p.offres?.[0]?.photo || p.photo) ? h('img', { class: 'photo', src: p.offres?.[0]?.photo || p.photo, alt: p.nom }) : null,
        h('strong', {}, p.nom), h('span', { class: 'mute' }, `${p.metier} · ${p.quartier}, ${p.ville}`),
        h('span', { class: 'mute' }, (p.offres.length || 0) + ' article(s) en boutique')
      )) : [vide('Aucun vendeur pour le moment.')]),
      suite && btn('Voir plus', () => go('tous-vendeurs', { page: page + 1 }))]];
  },
  boutique: async ({ page = 0 }) => {
    const { profils, suite } = await api('/profils?type=vendeur&page=' + page);
    const stB = statut();
    const articles = profils.flatMap((p) => p.offres.map((o) => {
      const articlePi = { n: o.n, prixPi: 1 };
      const photoArticle = o.photo || p.photo;
      return h('div', { class: 'card' },
        photoArticle ? h('img', { class: 'photo', src: photoArticle, alt: o.n }) : h('p', { class: 'mute' }, '📦 Pas de photo - Le vendeur doit ajouter une photo'),
        h('strong', {}, o.n), h('span', { class: 'price' }, prix(o.p)),
        h('span', { class: 'mute' }, `${p.nom} · ${p.quartier}, ${p.ville}`),
        contact(p.tel),
        h('div', { class: 'row' }, [
          p.aMoi ? null : btn('Commander sur WhatsApp', () => go('demande', { id: p.id, objet: o.n }), 'primary'),
          btn('🟣 Payer en Pi via TOUNKA', () => payerEnPi(articlePi, p, stB), '')
        ]),
        h('p', { class: 'mute' }, 'Paiement sécurisé : Ton Pi va d’abord chez TOUNKA (5% commission), puis chez le vendeur après livraison.'));
    }));
    return ['Matériel et accessoires', 'Articles des vendeurs', [bandeauBoutique(), stB, ...(articles.length ? articles : [vide('Aucun article pour le moment.')]), suite && btn('Voir plus', () => go('boutique', { page: page + 1 }))]];
  },
  profil: async ({ id }) => {
    const p = await api('/profils/' + id);
    const st = statut();
    const motif = saisir('motif', '', { maxlength: 300 });
    return [p.nom, `${p.metier} · ${p.quartier}, ${p.ville}, ${p.pays}`, [
      p.photo && h('img', { class: 'photo', src: p.photo, alt: 'Réalisation de ' + p.nom }),
      p.description && h('p', { class: 'card' }, p.description),
      h('h2', {}, p.type === 'vendeur' ? 'Articles' : 'Prestations'),
      ...p.offres.map((o) => h('div', { class: 'card' },
        (o.photo || p.photo) ? h('img', { class: 'photo', src: o.photo || p.photo, alt: o.n }) : null,
        h('span', {}, o.n), h('span', { class: 'price' }, prix(o.p)), contact(p.tel), btn('🟣 Payer en Pi via TOUNKA', () => payerEnPi({ n: o.n, prixPi: 1 }, p, st), ''))),
      contact(p.tel),
      !p.aMoi && btn(p.type === 'vendeur' ? 'Passer une commande' : 'Demander un devis', () => go('demande', { id }), 'primary'),
      p.aMoi && btn('Modifier ce profil', () => go('edit', { id })),
      (p.aMoi || session?.utilisateur.admin) && aConfirmer('Supprimer ce profil', st, async () => { await api('/profils/' + id, 'DELETE'); racine('compte'); }),
      !p.aMoi && session && h('div', { class: 'card' }, champ('Signaler un problème', motif),
        action('Envoyer le signalement', st, async () => { await api('/signalements', 'POST', { profilId: id, motif: motif.value }); st.textContent = 'Signalement envoyé.'; motif.value = ''; }, '')),
      st]];
  },
  demande: async ({ id, objet }) => {
    if (!session) return V.connexion();
    const p = await api('/profils/' + id);
    const t = zone('message', objet ? `Je souhaite commander : ${objet}. Quantité : ` : '', 6), st = statut();
    return [objet ? 'Commande' : 'Demande de devis', 'À : ' + p.nom, [champ('Votre besoin', t), contact(p.tel),
      action('Envoyer la demande', st, async () => { await api('/demandes', 'POST', { profilId: id, message: t.value }); racine('compte'); }),
      btn('🟣 Payer en Pi via TOUNKA', () => payerEnPi({ n: objet || 'Prestation', prixPi: 1 }, p, st), ''), st]];
  },
  connexion: () => {
    const nom = saisir('nom', '', { autocomplete: 'name', maxlength: 80, placeholder: 'Ex : Moussiliou Tounka' });
    const telLogin = saisir('tel-login', '', { type: 'tel', autocomplete: 'tel', placeholder: '229 01 …' });
    const mdpLogin = saisir('mdp-login', '', { type: 'password', autocomplete: 'current-password', maxlength: 100, placeholder: 'Ton mot de passe' });
    const telIns = saisir('tel-ins', '', { type: 'tel', autocomplete: 'tel', placeholder: '229 01 …' });
    const mdpIns = saisir('mdp-ins', '', { type: 'password', autocomplete: 'new-password', maxlength: 100, placeholder: '8 caractères minimum' });
    const st = statut();
    const entrer = async (chemin) => {
      const tel = chemin === 'connexion' ? telLogin.value : telIns.value;
      const mdp = chemin === 'connexion' ? mdpLogin.value : mdpIns.value;
      if (!tel.trim()) { st.textContent = 'Mets ton numéro WhatsApp.'; return; }
      if (!mdp.trim()) { st.textContent = 'Mets ton mot de passe.'; return; }
      if (chemin === 'inscription' && !nom.value.trim()) { st.textContent = 'Mets ton Nom et Prénom.'; return; }
      session = await api('/auth/' + chemin, 'POST', { nom: nom.value, tel: tel, motDePasse: mdp });
      ecrire('tounka-session', session);
      if (stack[stack.length - 1].v === 'connexion') racine('compte'); else rendre();
    };
    return ['Mon compte', 'Connectez-vous ou créez un compte', [
      btn('🟣 Se connecter avec Pi', () => seConnecterAvecPi(st), 'primary'),
      h('p', { class: 'mute' }, 'Si tu as Pi Browser, connecte-toi en 1 clic avec ton compte Pi. Sinon utilise WhatsApp ci-dessous.'),
      h('h2', {}, 'Déjà un compte ? Se connecter'),
      champ('Numéro WhatsApp avec indicatif', telLogin),
      champ('Mot de passe', mdpLogin),
      action('Se connecter', st, () => entrer('connexion')),
      btn('Mot de passe oublié ?', () => { st.textContent = 'Tu as oublié ton mot de passe ? Contacte l’Admin TOUNKA PRESTATION sur WhatsApp pour le réinitialiser.'; }, ''),
      h('h2', {}, 'Nouveau ? Créer mon compte'),
      champ('Nom et Prénom', nom),
      champ('Numéro WhatsApp avec indicatif', telIns),
      champ('Mot de passe (8 caractères minimum)', mdpIns),
      action('Créer mon compte', st, () => entrer('inscription'), ''),
      st]];
  },
  compte: async () => {
    if (!session) return V.connexion();
    const [miens, demandes, signalements] = await Promise.all([
      api('/profils?miens=1'), api('/demandes'), session.utilisateur.admin ? api('/signalements') : []]);
    const st = statut();
    const carte = (d, recue) => h('div', { class: 'card' },
      h('strong', {}, recue ? `De ${d.client} pour ${d.profil}` : 'À ' + d.profil),
      h('span', { class: 'tag' }, d.statut), h('span', {}, d.message), h('span', { class: 'mute' }, d.cree_le + ' (UTC)'),
      contact(recue ? d.telClient : d.telProfil),
      recue && d.statut !== 'terminée' && h('div', { class: 'row' }, ['acceptée', 'refusée', 'terminée'].map((s) =>
        action('Marquer ' + s, st, async () => { await api('/demandes/' + d.id, 'PATCH', { statut: s }); rendre(); }, ''))));
    const cartesPi = commandesPi.map((c) => h('div', { class: 'card' },
      h('strong', {}, c.article + ' - ' + c.montant + ' Pi'),
      h('span', { class: 'mute' }, `Vendeur : ${c.vendeur} - Client : ${c.client}`),
      h('span', { class: 'tag' }, c.statut),
      h('span', { class: 'mute' }, `TOUNKA garde 5% = ${c.commission.toFixed(2)} Pi | Vendeur reçoit ${c.pourVendeur.toFixed(2)} Pi`),
      contact(c.telVendeur),
      c.statut.startsWith('En attente') && btn("✅ J'ai reçu - Libérer le Pi pour le vendeur", () => confirmerReception(c.id, st), 'primary'),
      session.utilisateur.admin && c.statut.startsWith('En attente') && btn('🛡️ Admin : Valider livraison', () => confirmerReception(c.id, st), '')
    ));
    return ['Mon compte', session.utilisateur.nom, [
      session.utilisateur.admin && h('div', { class: 'card' }, h('h2', {}, '🎛️ Mes Bandeaux - C’est toi qui modifies'),
        champ('Bandeau Accueil (texte qui défile)', zone('b-accueil', bandeaux.accueil, 3)),
        champ('Bandeau Boutique (texte qui défile)', zone('b-boutique', bandeaux.boutique, 3)),
        btn('Enregistrer mes bandeaux', () => {
          bandeaux.accueil = document.getElementById('b-accueil').value;
          bandeaux.boutique = document.getElementById('b-boutique').value;
          sauverBandeaux(); alert('Bandeaux enregistrés !'); rendre();
        }, 'primary')),
      btn('Créer un profil', () => go('edit'), 'primary'),
      h('h2', {}, '🟣 Mes Commandes Pi via TOUNKA (5%)'), ...(cartesPi.length ? cartesPi : [vide('Aucune commande Pi pour le moment.')]),
      h('h2', {}, 'Mes profils'), ...(miens.profils.length ? miens.profils.map(fiche) : [vide('Aucun profil créé.')]),
      h('h2', {}, 'Demandes reçues'), ...(demandes.recues.length ? demandes.recues.map((d) => carte(d, true)) : [vide('Aucune demande reçue.')]),
      h('h2', {}, 'Demandes envoyées'), ...(demandes.envoyees.length ? demandes.envoyees.map((d) => carte(d, false)) : [vide('Aucune demande envoyée.')]),
      session.utilisateur.admin && h('h2', {}, 'Signalements'),
      ...signalements.map((s) => h('button', { type: 'button', class: 'card', onclick: () => go('profil', { id: s.profilId }) }, h('strong', {}, s.profil), h('span', {}, s.motif))),
      st,
      btn('Se déconnecter', async () => { await api('/auth/deconnexion', 'POST').catch(() => {}); session = null; ecrire('tounka-session', null); racine('accueil'); })]];
  },
  edit: async ({ id }) => {
    if (!session) return V.connexion();
    const v = id ? await api('/profils/' + id) : { type: 'artisan', nom: '', metier: REF.metiers[0], pays: 'Bénin', ville: '', quartier: '', ...lieu, tel: session.utilisateur.tel, description: '', offres: [], photo: '' };
    const type = choix('type', [['artisan', 'Artisan'], ['vendeur', 'Vendeur de matériel']], v.type);
    const nom = saisir('nom', v.nom, { maxlength: 80 });
    const metier = choix('metier', REF.metiers.map((m) => [m, m]), v.metier);
    const pays = choix('pays', Object.keys(REF.lieux).map((m) => [m, m]), v.pays);
    const ville = saisir('ville', v.ville, { maxlength: 60 }), quartier = saisir('quartier', v.quartier, { maxlength: 60 });
    const tel = saisir('tel', v.tel, { type: 'tel' });
    const description = zone('description', v.description, 3);
    const st = statut();
    let articles = (v.offres && v.offres.length ? v.offres : [{ n: '', p: '', photo: '' }]).map(o => ({ n: o.n || '', p: o.p == null ? '' : String(o.p), photo: o.photo || '' }));
    const zoneArticles = h('div', { class: 'col' });
    const dessinerArticles = () => {
      zoneArticles.replaceChildren(...articles.map((a, i) => {
        const inputNom = saisir('art-nom-' + i, a.n, { maxlength: 100, placeholder: 'Nom article ex: Porte en fer' });
        const inputPrix = saisir('art-prix-' + i, a.p, { maxlength: 20, placeholder: 'Prix ex: 45000' });
        const apercu = h('div', {});
        if (a.photo) apercu.append(h('img', { class: 'photo', src: a.photo, alt: 'Photo article' }));
        const inputPhoto = h('input', { type: 'file', accept: 'image/*' });
        inputNom.oninput = () => { articles[i].n = inputNom.value; };
        inputPrix.oninput = () => { articles[i].p = inputPrix.value; };
        inputPhoto.onchange = async () => {
          if (!inputPhoto.files[0]) return;
          try { const p = await reduirePhoto(inputPhoto.files[0]); articles[i].photo = p; apercu.replaceChildren(h('img', { class: 'photo', src: p, alt: 'Photo article' })); st.textContent = 'Photo article ' + (i+1) + ' prête.'; }
          catch (e) { st.textContent = e.message; }
        };
        return h('div', { class: 'card' },
          h('strong', {}, 'Article ' + (i+1)),
          apercu,
          champ('Nom de l’article', inputNom),
          champ('Prix en FCFA', inputPrix),
          champ('Photo de CET article', inputPhoto),
          articles.length > 1 ? btn('❌ Supprimer cet article', () => { articles.splice(i, 1); dessinerArticles(); }) : null
        );
      }));
    };
    dessinerArticles();
    const btnAjouter = btn('➕ + Ajouter un autre article avec sa photo', () => { if (articles.length >= 200) { st.textContent = '200 articles maximum.'; return; } articles.push({ n: '', p: '', photo: '' }); dessinerArticles(); }, 'primary');
    const fichier = h('input', { id: 'photo', type: 'file', accept: 'image/*' });
    let photo = v.photo || '';
    fichier.onchange = async () => {
      if (!fichier.files[0]) return;
      try { photo = await reduirePhoto(fichier.files[0]); st.textContent = 'Photo profil prête.'; } catch (e) { st.textContent = e.message; }
    };
    const enregistrer = async () => {
      const offres = articles.filter(a => a.n.trim()).map(a => ({ n: a.n.trim(), p: String(a.p || '').trim().replace(/\s*FCFA$/i, ''), photo: a.photo || '' }));
      const corps = { type: type.value, nom: nom.value, metier: metier.value, pays: pays.value, ville: ville.value, quartier: quartier.value, tel: tel.value, description: description.value, photo, offres };
      const p = await api(id ? '/profils/' + id : '/profils', id ? 'PUT' : 'POST', corps);
      stack = [{ v: 'compte' }, { v: 'profil', id: p.id }]; rendre();
    };
    return [id ? 'Modifier le profil' : 'Créer un profil', 'Présentez vos prestations ou articles', [
      champ('Je suis', type), champ('Nom ou nom de l’atelier', nom), champ('Métier concerné', metier), champ('Pays', pays), champ('Ville', ville), champ('Quartier', quartier),
      champ('Téléphone / WhatsApp avec indicatif', tel), champ('Description', description),
      h('h2', {}, 'Mes articles - Chaque article avec SA photo'),
      h('p', { class: 'mute' }, 'Pour chaque article : écris le nom, le prix, et choisis SA photo. Clique sur + Ajouter pour un nouvel article.'),
      zoneArticles, btnAjouter,
      champ('Photo principale du profil (photo de l’atelier)', fichier),
      action('Enregistrer le profil', st, enregistrer), st]];
  }
};

async function rendre() {
  const mien = ++tour, ecran = stack[stack.length - 1], base = stack[0].v;
  $('back').hidden = stack.length < 2;
  $('nav').replaceChildren(...[['accueil', 'Accueil'], ['boutique', 'Boutique'], ['verification', '✅ Vérification'], ['edit', 'Publier'], ['compte', 'Mon compte']].map(([v, n]) => {
    const b = btn(n, () => racine(v)); if (base === v) b.setAttribute('aria-current', 'page'); return b;
  }));
  $('main').replaceChildren(vide('Chargement…'));
  let resultat;
  try { resultat = await V[ecran.v](ecran); }
  catch (e) { resultat = ['Un problème est survenu', '', [vide(e.message), btn('Réessayer', rendre, 'primary')]]; }
  if (mien !== tour) return;
  const [titre, sous, elements] = resultat;
  $('title').textContent = titre; $('sub').textContent = sous;
  $('main').replaceChildren(...elements.filter(Boolean));
  scrollTo(0, 0);
}
$('back').onclick = () => { stack.pop(); rendre(); };
(async function demarrer() {
  try { REF = await api('/references'); } catch (e) { $('main').replaceChildren(vide(e.message), btn('Réessayer', demarrer, 'primary')); return; }
  rendre();
})();
