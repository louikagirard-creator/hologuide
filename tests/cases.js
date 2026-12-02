// Questions types et réponse attendue (id de la base ou type spécial). Utilisé par tests/search.test.mjs et tests.html.
export const CASES = [
  ['Où est le pavillon CRX ?', 'crx'], ['where is the library', ['bibliotheque', 'd-morisset']], ['comment payer mes frais de scolarité', 'paiement-frais'],
  ['je veux créer un club', 'creer-club'], ['wifi eduroam', ['wifi', 'e-eduroam-connexion']], ['stationnement', 'stationnement'], ['how do I print', ['impression', 'c-impression-gratuite']],
  ['examen différé', 'examen-differe'], ['où manger', 'alimentation'], ['urgence', ['urgence', 'c-urgence-campus']], ['je me sens en dépression', 'sensitive'],
  ['bonjour', 'hello'], ['merci beaucoup', 'thanks'], ['quelle est la recette des crêpes', 'none'],
  // Salutations telles qu'elles sont dites à la borne : le sujet qui suit ne doit pas être avalé
  ['salutations', 'hello'], ['mes salutations', 'hello'], ['cc', 'hello'], ['good day', 'hello'], ['bonjour les amis', 'hello'],
  ['tu fais quoi', 'smalltalk'], ['merci c est tout', 'thanks'],
  ['bonjour la bibliothèque', ['bibliotheque']], ['salut la bibli', ['d-morisset', 'bibliotheque']],
  // Questions courtes avec mots parasites : le sujet doit gagner, pas un mot de la phrase parasite
  ['la bibli', ['d-morisset', 'bibliotheque']], ['la bibliothèque', ['bibliotheque', 'd-morisset']],
  ['salut je cherche la cafet', ['c-salle-a-manger', 'alimentation']], ['la cafet', ['c-salle-a-manger', 'alimentation']],
  ['bonjour le gym', 'c-ou-est-gym'], ['bonjour combien coûte le U-Pass', 'd-upass-cout'],
  ['ou est la biblioteque', 'bibliotheque'], ['parking on campus', 'stationnement'], ['code qr', 'resume-qr'],
  // Base élargie (novembre 2026)
  ['où est le gym', 'c-ou-est-gym'], ["j'ai perdu ma carte étudiante", 'c-carte-perdue'], ['quand commence la session d\'hiver', 'b-debut-hiver-2027'],
  ['où est le pavillon Fauteux', 'd-fauteux'], ["j'ai oublié mon mot de passe uoAccess", 'e-mot-de-passe-oublie'], ['combien coûte le U-Pass', 'd-upass-cout'],
  ['where can I get coffee', 'c-cafe'], ['permis de travail post-diplôme', ['a-permis-travail-postdiplome', 'k-documents-pgwp']], ['comment aller à Roger-Guindon', ['d-roger-guindon', 'd-aller-roger-guindon']],
  ['c\'est quoi ITI1120', 'j-iti1120'], ['GNG1503', 'j-gng1503'], ['Tim Hortons au CRX', 'i-crx-tim-hortons'], ['alarme incendie', 'g-alarme-incendie'],
  ['c\'est quoi le club d\'escalade', 'q-club-escalade'], ['is there a chess club', 'q-club-chess'],
  ['labo informatique', ['r-labo-info-sciences-mnt', 'r-labo-info-connexion']], ['formation SIMDUT', 'r-simdut-obligatoire'],
  ['combien coute le depot de residence', 'm-residence-acompte'], ['upass exemption', 'w-upass-exemption-autres'],
  ['révision de note', 'v-revision-note-etapes'], ['ligne de crise texto', 'x-texto-crise'],
  ['bourse schulich leader', 'z-bourse-schulich-leader'], ['échange étudiant à l étranger', 'a-echange-etudiant-sortant'],
  // Base élargie (23 novembre 2026)
  ['combien de crédits pour une mineure', 'zb-mineure-definition'], ['réglages eduroam android', 'zb-eduroam-android'],
  ['Copilot uottawa', ['zb-copilot-gratuit', 'zb-copilot-bouclier-vert']], ['toefl score minimum', 'zc-toefl-admission'],
  ['FAFSA prêt américain', ['zc-fafsa-etapes', 'z-prets-americains']], ['cours bilingue', ['zb-cours-bilingue-code', 'b-cours-bilingue']],
  // Le nom du pavillon doit battre un simple mot d'aspect (« ouvert », « samedi »)
  ['le CRX est-il ouvert samedi', 'crx'], ['à quelle heure ferme la bibliothèque', 'bibliotheque']
];

// 25 formulations réelles, écrites comme des étudiants les tapent (oral, fautes, sigles, anglais).
// La réponse attendue est la BONNE fiche, pas celle que la recherche donne aujourd'hui : les questions listées
// dans KNOWN sont encore mal servies, elles sont affichées à chaque exécution pour ne pas les oublier.
export const REAL = [
  ['c quoi le crx', 'crx'], ['où je peux imprimer', ['impression', 'c-impression-gratuite']], ['jpeux tu manger ou', 'alimentation'],
  ['horaire du ssc', 'c-sigle-ssc'], // le sigle SSC n'existe pas officiellement : la fiche le dit au lieu de donner un horaire au hasard
  ['le gym est ouvert a quelle heure', ['c-ou-est-gym', 'l-heures-femmes-gym']],
  ['comment je menvoie un courriel a mon prof', 'u-ti-professeurs'], ['cest ou la bibli', ['bibliotheque', 'd-morisset']],
  ['je cherche une job sur le campus', ['h-emploi-campus', 'carriere']], ['how much is the upass', 'd-upass-cout'],
  ['what time does the library close', ['bibliotheque', 'd-morisset']], ['i lost my student card', ['c-carte-perdue', 'c-objets-perdus']],
  ['ou est le bâtiment 800 king edward', 'site'], ['je suis malade je peux tu manquer un examen', 'b-declaration-absence-examen'],
  ['bus pass', ['d-upass-utiliser', 'd-upass-cout']], ['comment obtenir un relevé de notes', 'releves'],
  ['residence move in date', ['d-emmenagement', 'logement-residence']], ['quand sont les examens finaux', ['examens-session', 'dates']],
  ['uottawa email', 'e-courriel-outlook'], ['comment contacter mon conseiller academique', ['none']],
  ['pavillon des sciences', ['a-faculte-sciences', 'fss', 'site', 'd-biosciences']], ['je veux abandonner un cours', ['retrait', 'zc-abandon-cours-offre']],
  ['financial aid', 'bourses'], ['ou est le service de sante', 'sante'], ['infirmiere', ['c-voir-infirmiere', 'sante']],
  ['comment réserver une salle détude', 'salle-etude']
];
// Formulations connues comme mal servies : liste vide depuis que les huit dernières ont été corrigées par le
// contenu et le vocabulaire de data/kb.js (sigles, « 800 King Edward », « pavillon des sciences », « infirmière »).
export const KNOWN = [];
