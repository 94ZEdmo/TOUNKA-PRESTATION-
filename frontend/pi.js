// pi.js - TOUNKA - COMME AZO - VRAI PI
let piReady = false;
function estDansPi(){ return typeof window.Pi !== 'undefined' && !!window.Pi; }
function initPi(){
  if(!estDansPi()) return false;
  if(piReady) return true;
  try{
    window.Pi.init({ version: "2.0", sandbox: false }); // VRAI Pi
    piReady = true;
    return true;
  }catch(e){ console.log("Pi init erreur", e); return false; }
}
if(document.readyState === "loading"){ document.addEventListener("DOMContentLoaded", initPi); } else { initPi(); }
setTimeout(initPi, 1000);

async function tounkaConnectPi(){
  if(!estDansPi()) throw new Error("Ouvre TOUNKA dans Pi Browser, pas Chrome");
  initPi();
  const auth = await window.Pi.authenticate(['username','payments'], async (payment) => {
    try{
      const s = JSON.parse(localStorage.getItem('tounka-session') || 'null');
      await fetch('/api/pi/complete', { method:'POST', headers:{'Content-Type':'application/json', ...(s && {Authorization:'Bearer '+s.jeton})}, body: JSON.stringify({ paymentId: payment.identifier, txid: payment.transaction?.txid || "" }) }).catch(()=>{});
    }catch{}
  });
  const r = await fetch('/api/pi/auth', {
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ accessToken: auth.accessToken, username: auth.user.username, uid: auth.user.uid })
  });
  const d = await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(d.erreur || d.error || "Jeton Pi invalide. Ouvre TOUNKA dans Pi Browser.");
  localStorage.setItem('tounka-session', JSON.stringify(d));
  return d;
}
async function tounkaPayerPi(amount, memo, metadata){
  if(!estDansPi()) throw new Error("Ouvre TOUNKA dans Pi Browser pour payer en Pi");
  initPi();
  return await window.Pi.createPayment(
    { amount: Number(amount), memo, metadata: metadata || {} },
    {
      onReadyForServerApproval: async (paymentId) => {
        const s = JSON.parse(localStorage.getItem('tounka-session') || 'null');
        await fetch('/api/pi/approve', { method:'POST', headers:{'Content-Type':'application/json', ...(s && {Authorization:'Bearer '+s.jeton})}, body: JSON.stringify({ paymentId }) });
      },
      onReadyForServerCompletion: async (paymentId, txid) => {
        const s = JSON.parse(localStorage.getItem('tounka-session') || 'null');
        await fetch('/api/pi/complete', { method:'POST', headers:{'Content-Type':'application/json', ...(s && {Authorization:'Bearer '+s.jeton})}, body: JSON.stringify({ paymentId, txid, article: metadata?.article || "", montant: amount, vendeur: metadata?.vendeur || "", vendeurTel: metadata?.vendeurTel || "" }) });
      },
      onCancel: (paymentId) => { console.log("Paiement annulé", paymentId); },
      onError: (err) => { console.log("Erreur paiement Pi", err); }
    }
  );
}
window.TOUNKA_PI = { initPi, estDansPi, tounkaConnectPi, tounkaPayerPi };
