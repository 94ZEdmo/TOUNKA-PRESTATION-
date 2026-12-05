import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';

export function hacher(motDePasse) {
  const sel = randomBytes(16);
  return `${sel.toString('hex')}:${scryptSync(motDePasse, sel, 64).toString('hex')}`;
}
export function verifier(motDePasse, stocke) {
  const [sel, h] = stocke.split(':');
  return timingSafeEqual(Buffer.from(h, 'hex'), scryptSync(motDePasse, Buffer.from(sel, 'hex'), 64));
}
export const nouveauJeton = () => randomBytes(32).toString('hex');
export const empreinte = (jeton) => createHash('sha256').update(jeton).digest('hex');

// Limite simple en mémoire contre les essais répétés.
const compteurs = new Map();
export function tropDeRequetes(cle, max, dureeMs) {
  const maintenant = Date.now();
  if (compteurs.size > 10000) for (const [k, v] of compteurs) if (v.fin < maintenant) compteurs.delete(k);
  let c = compteurs.get(cle);
  if (!c || c.fin < maintenant) compteurs.set(cle, (c = { n: 0, fin: maintenant + dureeMs }));
  return ++c.n > max;
}
