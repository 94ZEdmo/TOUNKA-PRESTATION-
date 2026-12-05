// Outils administrateur, à lancer sur le serveur.
//   node backend/admin.js promouvoir 22901XXXXXXXX
//   node backend/admin.js motdepasse 22901XXXXXXXX NouveauMotDePasse
import { db } from './db.js';
import { hacher } from './securite.js';

const [commande, numero = '', mdp = ''] = process.argv.slice(2);
const tel = numero.replace(/\D/g, '');
const u = db.prepare('SELECT id FROM utilisateurs WHERE tel = ?').get(tel);
if (!['promouvoir', 'motdepasse'].includes(commande)) console.log('Commandes : promouvoir <tel> | motdepasse <tel> <nouveau>');
else if (!u) console.log('Aucun compte avec ce numéro.');
else if (commande === 'promouvoir') { db.prepare('UPDATE utilisateurs SET admin = 1 WHERE id = ?').run(u.id); console.log('Compte promu administrateur.'); }
else if (mdp.length < 8) console.log('Mot de passe : 8 caractères minimum.');
else {
  db.prepare('UPDATE utilisateurs SET mdp = ? WHERE id = ?').run(hacher(mdp), u.id);
  db.prepare('DELETE FROM sessions WHERE utilisateur_id = ?').run(u.id);
  console.log('Mot de passe modifié.');
}
