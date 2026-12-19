// pi.js - TOUNKA PRESTATION - CORRIGÉ
// Raison du bug avant : sandbox: false alors que l'app n'est pas listée = Connexion refusée
// Maintenant : sandbox: true = mode TEST, ça marche même si app pas listée

let piReady = false;

function estDansPi(){ return typeof window.Pi !== 'undefined' && !!window.Pi; }

function initPi(){
  if(!estDansPi()) return false;
  if(piReady) return true;
  try{
    // IMPORTANT : true tant que Pi n'a pas validé ton app
    // Quand Pi te valide, tu mettras false ici
    window.Pi.init({ version: "2.0", sandbox: true });
    piReady = true;
    return true;
  }catch(e){ console.log("Pi init erreur", e); return false; }
}

if(document.readyState === "loading"){ document.addEventListener("DOMContentLoaded", initPi); } else { initPi(); }
setTimeout(initPi, 1000);
setTimeout(initPi, 3000);

async function gererPaiementIncomplet(payment){
  try{
    const s = JSON.parse(localStorage.getItem('tounka-session') || 'null');
    await fetch('/api/pi/complete', {
      method:'POST',
      headers:{'Content-Type':'application/json', ...(s && {Authorization:'Bearer '+s.jeton})},
      body: JSON.stringify({ paymentId: payment.identifier, txid: payment.transaction?.txid || "", article: payment.metadata?.article || "Article TOUNKA", montant: payment.amount })
    }).catch(()=>{});
  }catch(e){ console.log("Incomplet", e); }
}

async function tounkaConnectPi(){
  if(!estDansPi()) throw new Error("Ouvre TOUNKA dans Pi Browser, pas dans Chrome. Tape : tounka-prestation.onrender.com");
  initPi();

  // 1. Pi te reconnait
  const auth = await window.Pi.authenticate(['username','payments'], gererPaiementIncomplet);

  // 2. On essaie le serveur TOUNKA
  try{
    const r = await fetch('/api/pi/auth', {
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ accessToken: auth.accessToken, username: auth.user.username, uid: auth.user.uid })
    });
    const d = await r.json().catch(()=>({}));
    if(r.ok){
      localStorage.setItem('tounka-session', JSON.stringify(d));
      return d;
    }
    // Si serveur pas encore prêt, on ne bloque pas, on continue en mode local
    console.log("Serveur Pi pas prêt, mode local", d);
  }catch(e){
    console.log("Serveur Pi pas joignable, mode local", e);
  }

  // 3. MODE LOCAL SECOURS - Ça marche même si backend pas encore fait
  const sessionLocale = {
    jeton: 'pi-' + auth.user.uid,
    utilisateur: { nom: auth.user.username, tel: '', admin: false, piUid: auth.user.uid, piUsername: auth.user.username }
  };
  localStorage.setItem('tounka-session', JSON.stringify(sessionLocale));
  return sessionLocale;
}

async function tounkaPayerPi(amount, memo, metadata){
  if(!estDansPi()) throw new Error("Ouvre TOUNKA dans Pi Browser pour payer en Pi");
  initPi();
  return await window.Pi.createPayment(
    { amount: Number(amount), memo: memo, metadata: metadata || {} },
    {
      onReadyForServerApproval: async (paymentId) => {
        try{
          const s = JSON.parse(localStorage.getItem('tounka-session') || 'null');
          const r = await fetch('/api/pi/approve', { method:'POST', headers:{'Content-Type':'application/json', ...(s && {Authorization:'Bearer '+s.jeton})}, body: JSON.stringify({ paymentId }) });
          const d = await r.json().catch(()=>({}));
          if(!r.ok) console.log("Approve serveur pas prêt, on continue en test", d);
        }catch(e){ console.log("Approve serveur pas prêt, mode test", e); }
      },
      onReadyForServerCompletion: async (paymentId, txid) => {
        try{
          const s = JSON.parse(localStorage.getItem('tounka-session') || 'null');
          await fetch('/api/pi/complete', { method:'POST', headers:{'Content-Type':'application/json', ...(s && {Authorization:'Bearer '+s.jeton})}, body: JSON.stringify({ paymentId, txid, article: metadata?.article || "", montant: amount, vendeur: metadata?.vendeur || "", vendeurTel: metadata?.vendeurTel || "" }) }).catch(()=>{});
        }catch(e){ console.log("Complete serveur pas prêt", e); }
      },
      onCancel: (paymentId) => { console.log("Paiement annulé", paymentId); },
      onError: (err) => { console.log("Erreur paiement Pi", err); }
    }
  );
}

window.TOUNKA_PI = { initPi, estDansPi, tounkaConnectPi, tounkaPayerPi };
