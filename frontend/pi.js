// pi.js - TOUNKA PRESTATION - Pi à part : Connexion + Paiement
let piReady = false;
function estDansPi(){ return typeof window.Pi !== 'undefined' && window.Pi; }
function initPi(){
  if(!estDansPi()) return false;
  if(piReady) return true;
  try{
    window.Pi.init({ version: "2.0", sandbox: false });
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
    });
  }catch(e){ console.log("Incomplet", e); }
}

async function tounkaConnectPi(){
  if(!estDansPi()) throw new Error("Ouvre dans Pi Browser avec pi://tounkaprestation5215");
  initPi();
  // 1. Pi te reconnait
  const auth = await window.Pi.authenticate(['username','payments'], gererPaiementIncomplet);
  // 2. On envoie le token à TOUNKA pour créer une VRAIE session
  const r = await fetch('/api/pi/auth', {
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ accessToken: auth.accessToken, username: auth.user.username, uid: auth.user.uid })
  });
  const d = await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(d.erreur || "Serveur TOUNKA a refusé la connexion Pi");
  // 3. On garde la vraie session
  localStorage.setItem('tounka-session', JSON.stringify(d));
  return d;
}

async function tounkaPayerPi(amount, memo, metadata){
  if(!estDansPi()) throw new Error("Ouvre dans Pi Browser");
  initPi();
  return await window.Pi.createPayment(
    { amount: amount, memo: memo, metadata: metadata },
    {
      onReadyForServerApproval: async (paymentId) => {
        const s = JSON.parse(localStorage.getItem('tounka-session') || 'null');
        const r = await fetch('/api/pi/approve', { method:'POST', headers:{'Content-Type':'application/json', ...(s && {Authorization:'Bearer '+s.jeton})}, body: JSON.stringify({ paymentId }) });
        const d = await r.json().catch(()=>({}));
        if(!r.ok) throw new Error(d.erreur || 'Serveur a refusé');
      },
      onReadyForServerCompletion: async (paymentId, txid) => {
        const s = JSON.parse(localStorage.getItem('tounka-session') || 'null');
        const r = await fetch('/api/pi/complete', { method:'POST', headers:{'Content-Type':'application/json', ...(s && {Authorization:'Bearer '+s.jeton})}, body: JSON.stringify({ paymentId, txid, article: metadata.article, montant: amount, vendeur: metadata.vendeur || "", vendeurTel: metadata.vendeurTel || "" }) });
        const d = await r.json().catch(()=>({}));
        if(!r.ok) throw new Error(d.erreur || 'Confirmation échouée');
        return d;
      },
      onCancel: () => { throw new Error("Paiement annulé"); },
      onError: (err) => { throw new Error(err?.message || "Erreur paiement"); }
    }
  );
}
window.TOUNKA_PI = { initPi, estDansPi, tounkaConnectPi, tounkaPayerPi };
