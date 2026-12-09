// pi.js - TOUNKA PRESTATION - Pi Network à part, propre
// Ce fichier gère SEULEMENT Pi : connexion + paiement

let piReady = false;

function estDansPi(){
  return typeof window.Pi !== 'undefined' && window.Pi;
}

function initPi(){
  if(!estDansPi()){
    console.log("TOUNKA Pi : Pi SDK non trouvé");
    return false;
  }
  if(piReady) return true;
  try{
    // false = Vrai Pi (Mainnet). Ne mets true que pour tester avec Test-Pi.
    window.Pi.init({ version: "2.0", sandbox: false });
    piReady = true;
    console.log("TOUNKA Pi : Pi.init OK");
    return true;
  }catch(e){
    console.log("TOUNKA Pi init erreur", e);
    return false;
  }
}

// On essaie d'init Pi dès que la page est prête
if(document.readyState === "loading"){
  document.addEventListener("DOMContentLoaded", initPi);
} else {
  initPi();
}
setTimeout(initPi, 1000);
setTimeout(initPi, 3000);

async function gererPaiementIncomplet(payment){
  console.log("TOUNKA Pi : paiement incomplet trouvé", payment.identifier);
  try{
    const sessionPi = JSON.parse(localStorage.getItem('tounka-session') || 'null');
    await fetch('/api/pi/complete', {
      method: 'POST',
      headers: {'Content-Type':'application/json', ...(sessionPi && {Authorization:'Bearer '+sessionPi.jeton})},
      body: JSON.stringify({
        paymentId: payment.identifier,
        txid: payment.transaction?.txid || "",
        article: payment.metadata?.article || "Article TOUNKA",
        montant: payment.amount
      })
    });
  }catch(e){ console.log("TOUNKA Pi : incomplet non terminé", e); }
}

async function tounkaConnectPi(){
  if(!estDansPi()) throw new Error("Ouvre TOUNKA dans Pi Browser avec pi://tounkaprestation5215");
  initPi();
  const auth = await window.Pi.authenticate(['username','payments'], gererPaiementIncomplet);
  return auth;
}

async function tounkaPayerPi(amount, memo, metadata){
  if(!estDansPi()) throw new Error("Ouvre TOUNKA dans Pi Browser");
  initPi();
  return await window.Pi.createPayment(
    { amount: amount, memo: memo, metadata: metadata },
    {
      onReadyForServerApproval: async (paymentId) => {
        const sessionPi = JSON.parse(localStorage.getItem('tounka-session') || 'null');
        const r = await fetch('/api/pi/approve', {
          method:'POST',
          headers:{'Content-Type':'application/json', ...(sessionPi && {Authorization:'Bearer '+sessionPi.jeton})},
          body: JSON.stringify({ paymentId })
        });
        const d = await r.json().catch(()=>({}));
        if(!r.ok) throw new Error(d.erreur || 'Serveur TOUNKA a refusé');
      },
      onReadyForServerCompletion: async (paymentId, txid) => {
        const sessionPi = JSON.parse(localStorage.getItem('tounka-session') || 'null');
        const r = await fetch('/api/pi/complete', {
          method:'POST',
          headers:{'Content-Type':'application/json', ...(sessionPi && {Authorization:'Bearer '+sessionPi.jeton})},
          body: JSON.stringify({ paymentId, txid, article: metadata.article, montant: amount, vendeur: metadata.vendeur || "", vendeurTel: metadata.vendeurTel || "" })
        });
        const d = await r.json().catch(()=>({}));
        if(!r.ok) throw new Error(d.erreur || 'Confirmation Pi échouée');
        return d;
      },
      onCancel: () => { throw new Error("Paiement Pi annulé"); },
      onError: (err) => { throw new Error(err?.message || "Erreur paiement Pi"); }
    }
  );
}

// On expose pour app.js
window.TOUNKA_PI = { initPi, estDansPi, tounkaConnectPi, tounkaPayerPi, gererPaiementIncomplet };
