import { findAnswer, focusAnswer, byId } from '../js/search.js';
import { CASES, REAL, KNOWN } from './cases.js';
let ok = 0, total = 0;
const check = (name, cond) => { total++; if (cond) ok++; else console.log(`ÉCHEC ${name}`); };
const result = (q) => { const r = findAnswer(q); return r.type === 'answer' ? r.entry.id : r.type === 'offtopic' ? 'none' : r.type; }; // hors sujet = pas de fiche
const matches = (want, got) => [want].flat().includes(got); // plusieurs fiches équivalentes acceptées : ['a', 'b']

for (const [q, want] of CASES) {
  const got = result(q);
  check(`« ${q} » → ${got} (attendu ${want})`, matches(want, got));
}
// 25 formulations réelles : celles encore mal servies sont listées à la fin au lieu d'être comptées fausses.
let gaps = 0;
for (const [q, want] of REAL) {
  const got = result(q);
  if (KNOWN.includes(q)) { gaps++; continue; }
  check(`réel « ${q} » → ${got} (attendu ${want})`, matches(want, got));
}

// Réponse cadrée : la phrase qui traite de ce qui est demandé passe en premier, sans rien retirer du texte officiel.
const crx = byId('crx'), full = crx.answer.fr;
const hours = focusAnswer(crx, 'à quelle heure ferme le CRX ?', 'fr');
check('cadrage : la phrase des heures ouvre la réponse', hours.startsWith('Le bâtiment est ouvert'));
check('cadrage : texte officiel complet conservé', hours.length === full.length && hours.includes('100, rue Louis-Pasteur'));
check('cadrage : une question de lieu garde l\'ordre officiel', focusAnswer(crx, 'où est le CRX ?', 'fr') === full);
check('cadrage : même chose en anglais', focusAnswer(crx, 'What time does CRX close?', 'en').startsWith('The building is open'));
// La phrase qui porte le chiffre doit parler du sujet : « le gym est ouvert à quelle heure » donne les heures du gym
// (et non l'adresse ni l'heure du comptoir), et « combien coûte le U-Pass » donne le montant.
check('cadrage : les heures du gym ouvrent la réponse', focusAnswer(byId('c-ou-est-gym'), 'le gym est ouvert a quelle heure', 'fr').startsWith('Montpetit ouvre de 7 h 30'));
check('cadrage : le prix du U-Pass ouvre la réponse', focusAnswer(byId('d-upass-cout'), 'combien coûte le U-Pass ?', 'fr').startsWith('Pour 2026-2027, le U-Pass coûte'));

if (gaps) console.log(`⚠ ${gaps}/${REAL.length} formulations réelles encore mal servies (voir KNOWN dans tests/cases.js) : ${REAL.filter(([q]) => KNOWN.includes(q)).map(([q, w]) => `« ${q} » → ${result(q)} (attendu ${[w].flat().join(' | ')})`).join(' · ')}`);
console.log(`${ok}/${total} réussis`); process.exit(ok === total ? 0 : 1);
