// HoloGuide : déroulement dans la boîte Holotech d'INNOVA (veille > accueil > conversation > fin).
// Une seule réponse à l'écran à la fois : le texte s'illumine mot par mot pendant que Gee-Gee parle (il sert de sous-titre).
// Les échanges précédents restent dans l'historique (transcription complète).
import { TEXT, LINKS, TOPIC_ORDER, TOPIC_SHORT } from './i18n.js';
import { findAnswer, focusAnswer, byId, inCategory, CATEGORIES } from './search.js';
import { speak, stopSpeaking, listen, canListen } from './speech.js';
import { GeeGee } from './mascot.js';
import { VideoGeeGee, CLIPS } from './avatar-video.js';
import { loadCampus, routeForEntry, drawRoute } from './campusmap.js';
import { loadLinks, searchLinks } from './links.js';
import { ai, aiSupported, loadAI, aiAnswer, AI_ENDPOINT } from './ai.js';
import { recapData, recapLink } from './recap.js';
import { loadSemantic, senseScores } from './semantic.js';

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const IDLE_MS = 45000, IDLE_COUNTDOWN = 15, SESSION_NOTICE_MS = 180000, END_COUNTDOWN = 30;

const DEFAULTS = { mascot: 'geegee', useAI: Boolean(AI_ENDPOINT), voice: true, // IA en ligne activée dès que le relais est configuré ; IA du navigateur à activer à la main
  scale: 1, theme: 'light', contrast: false, speed: 1, volume: 1, highlight: true, calm: false, font: 'std', spacing: 'normal', patience: 1, qr: true };
const SCALES = [1, 1.2, 1.4]; // tailles offertes par les boutons A− / A+ (mêmes valeurs que dans Paramètres)
const state = { lang: 'fr', profile: 'student', ...DEFAULTS, session: null, idleTimer: null, idleTick: null, endTick: null };
const t = (key) => TEXT[state.lang][key];
const L = (o) => (o && typeof o === 'object' ? o[state.lang] || o.fr : o);
const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k]);

// ---------- Petits outils d'affichage ----------
function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter((k) => k != null && k !== false));
  return e;
}
const icon = (id) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.innerHTML = `<use href="#i-${id}"/>`; return s; };

// ---------- Gee-Gee (sans WebGL : son nom s'affiche à la place) ----------
let gg = null;
// Vidéo du vrai costume si les clips sont configurés (js/avatar-video.js), sinon Gee-Gee en 3D.
try { gg = CLIPS ? new VideoGeeGee(CLIPS) : new GeeGee(); } catch (err) { console.warn('Avatar indisponible :', err); }
// Monté une seule fois dans la colonne de gauche : Gee-Gee reste à sa place d'un écran à l'autre.
function placeMascot() {
  const stage = $('#stage');
  if (gg) gg.mount(stage);
  else stage.append(h('p', { class: 'fallback', text: 'Gee-Gee' }));
}

// ---------- Indicateurs de succès (dans la boîte seulement, rien de personnel) ----------
const STATS_KEY = 'hologuide-v2-stats';
const blank = () => ({ sessions: 0, questions: 0, unanswered: 0, qr: 0, up: 0, down: 0, ratings: [0, 0, 0], top: {}, profiles: {}, langs: {} });
function stats() { try { return { ...blank(), ...JSON.parse(localStorage.getItem(STATS_KEY) || '{}') }; } catch { return blank(); } }
function bump(change) { const s = stats(); change(s); try { localStorage.setItem(STATS_KEY, JSON.stringify(s)); } catch { /* stockage indisponible */ } }

// ---------- Textes fixes ----------
function applyText() {
  document.documentElement.lang = state.lang;
  $$('[data-t]').forEach((e) => { e.textContent = t(e.dataset.t); });
  $$('[data-ph]').forEach((e) => { e.placeholder = t(e.dataset.ph); });
  $$('[data-aria]').forEach((e) => { e.setAttribute('aria-label', t(e.dataset.aria)); e.title = t(e.dataset.aria); });
  $$('[data-profile]').forEach((b) => { $('[data-profile-label]', b).textContent = TEXT[state.lang].profiles[b.dataset.profile]; });
  $('#langLabel').textContent = t('otherLang');
  $('#attractEn').textContent = TEXT.en.attractSub;
  // Sans reconnaissance vocale (certains navigateurs) : le champ texte remplace le bouton « Parler »
  $('#micBtn').hidden = !canListen; $('#typeBtn').hidden = !canListen; if (!canListen) $('#askForm').hidden = false;
  applyA11y(); // les libellés des boutons d'accessibilité suivent la langue
}

// Boutons d'accessibilité du haut : taille du texte et thème clair/sombre.
function applyA11y() {
  const dark = state.theme === 'dark';
  $('#fontDown').disabled = state.scale <= SCALES[0];
  $('#fontUp').disabled = state.scale >= SCALES[SCALES.length - 1];
  const theme = $('#themeBtn');
  theme.setAttribute('aria-pressed', String(dark));
  const label = t(dark ? 'lightMode' : 'darkMode');
  theme.setAttribute('aria-label', label); theme.title = label;
  $('use', theme).setAttribute('href', dark ? '#i-sun' : '#i-moon');
}

// ---------- Écrans ----------
function show(id) {
  $$('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  resetIdle();
}
let tipTimer = null;
function attract() {
  stopSpeaking(); gg?.stopTalking();
  clearTimeout(state.session?.noticeTimer); state.session = null;
  clearInterval(state.endTick); clearTimeout(state.qrGesture);
  state.lang = 'fr'; Object.assign(state, DEFAULTS); applySettings(); applyText(); // réglages par défaut pour la personne suivante
  show('attract');
  gg?.setIdle?.(true); // personne n'utilise la boîte : la mascotte alterne marche sur place et salut
  gg?.react('hello'); // elle salue d'abord à l'accueil, puis reprend son manège
  let i = 0;
  const tick = () => {
    const k = i % TEXT.fr.tips.length;
    $('#tip').textContent = `${TEXT.fr.tips[k]} · ${TEXT.en.tips[k]}`;
    i++;
  };
  clearInterval(tipTimer); tick(); tipTimer = setInterval(tick, 6000);
}
// La session commence au premier toucher : son journal (questions, réponses, liens officiels) est prêt dès l'accueil.
function openStart() { clearInterval(tipTimer); gg?.setIdle?.(false); startLog(); show('start'); markChoices(); } // quelqu'un touche la boîte : la veille s'arrête
function markChoices() {
  $$('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === state.lang)));
  $$('[data-profile]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.profile === state.profile)));
}

// ---------- Parole synchronisée : le texte s'illumine mot par mot ----------
function spokenText(text) {
  const p = h('p', { class: 'spoken' });
  let i = 0;
  for (const part of text.split(/(\s+)/)) {
    if (!part) continue;
    if (/^\s+$/.test(part)) p.append(part); else p.append(h('span', { class: 'w', 'data-i': i, text: part }));
    i += part.length;
  }
  return p;
}
let karaoke = null;
function say(text, p) {
  clearInterval(karaoke);
  const words = p ? $$('.w', p) : [];
  const mark = (k) => words.forEach((w, j) => { w.classList.toggle('said', j < k); w.classList.toggle('now', j === k); });
  const done = () => { clearInterval(karaoke); p?.classList.remove('reading'); words.forEach((w) => w.classList.remove('said', 'now')); };
  const sweep = (ms) => { // sans minutage des mots : la surbrillance avance à vitesse estimée
    let k = 0; const step = ms / Math.max(1, words.length);
    karaoke = setInterval(() => { mark(k++); if (k > words.length) done(); }, step);
  };
  if (!state.voice) { gg?.sayText(text, Math.min(9000, 400 + text.length * 55)); return; }
  if (state.highlight) p?.classList.add('reading');
  speak(text, state.lang, {
    speed: state.speed, volume: state.volume,
    onStart: () => gg?.startTalking(),
    onWord: (w, rate, idx) => {
      gg?.sayWord(w, rate);
      const k = words.findIndex((s) => Number(s.dataset.i) > idx);
      mark(Math.max(0, (k < 0 ? words.length : k) - 1));
    },
    onNoWords: (ms) => { gg?.sayText(text, ms); sweep(ms); },
    onEnd: () => { gg?.stopTalking(); done(); resetIdle(); }
  });
}

// ---------- Contenu du panneau ----------
function setView(...children) {
  const v = $('#view');
  v.replaceChildren(...children.flat().filter(Boolean));
  v.scrollTop = 0;
}
// Sujets : liste numérotée (01, 02…), le nombre de questions à droite.
function topicTiles(ids) {
  return h('ol', { class: 'topics' }, ids.map((id, i) => {
    const c = CATEGORIES.find((x) => x.id === id);
    return h('li', {}, h('button', { onclick: () => showTopic(id) },
      h('span', { class: 'num', text: String(i + 1).padStart(2, '0') }), h('span', { class: 'name', text: L(c) }), h('span', { class: 'count', text: inCategory(id).length }), icon('next')));
  }));
}
function profileTopics() {
  const order = TOPIC_ORDER[state.profile] || TOPIC_ORDER.student;
  return order.filter((id) => CATEGORIES.some((c) => c.id === id) && inCategory(id).length);
}
function questionList(entries) {
  return h('ul', { class: 'list' }, entries.map((e) => h('li', {}, h('button', { onclick: () => ask('', e.id) }, h('span', { text: L(e.question) }), icon('next')))));
}
function sourceLinks(sources, extra) {
  return h('div', { class: 'foot' }, sources.map((s) => h('a', { class: 'src', href: s.url, target: '_blank', rel: 'noopener' }, icon('link'), L(s.label))), extra);
}
const asked = (q) => (q ? h('p', { class: 'asked', text: q }) : null);

function viewHome(greeting) {
  const p = spokenText(greeting);
  // Accueil compact : quelques sujets en petites puces, plus un exemple de question
  const chip = (id) => h('button', { class: 'chip', onclick: () => showTopic(id) }, L(TOPIC_SHORT[id]) || L(CATEGORIES.find((c) => c.id === id)));
  setView(p,
    h('div', { class: 'chips' }, profileTopics().slice(0, 5).map(chip), h('button', { class: 'chip all', onclick: showAllTopics }, `${t('allTopics')} →`)),
    h('p', { class: 'hint', text: t('tryAsk') }));
  return p;
}
function showAllTopics() {
  setView(h('button', { class: 'back', onclick: () => viewHome(t('homeTitle')) }, icon('back'), t('back')),
    h('h2', { class: 'view-title', text: t('allTopics') }), topicTiles(CATEGORIES.map((c) => c.id).filter((id) => inCategory(id).length)));
}
function showTopic(id) {
  const c = CATEGORIES.find((x) => x.id === id);
  const intro = fill(t('topicIntro'), { cat: L(c) });
  const p = spokenText(intro);
  setView(h('button', { class: 'back', onclick: showAllTopics }, icon('back'), t('allTopics')),
    h('h2', { class: 'view-title', text: L(c) }), p, questionList(inCategory(id)));
  say(intro, p);
}
// Journal de la session : une entrée par échange (question, réponse, fiche et lien officiel).
// Il alimente l'historique, le récapitulatif de fin et son code QR.
function logExchange(item) {
  if (!state.session || !item?.q) return;
  state.session.log.push({ ...item, at: Date.now() });
  const n = state.session.log.length;
  $('#histCount').hidden = !n; $('#histCount').textContent = n;
}

// ---------- Questions ----------
async function ask(text, id, opts = {}) {
  const started = performance.now();
  const entry = id ? byId(id) : null;
  const q = entry ? L(entry.question) : text.trim();
  if (!q) return;
  // Recherche par le sens en plus des mots-clés dès que le modèle est prêt (quelques dizaines de ms, sur place)
  const sem = entry ? null : await senseScores(q).catch(() => null);
  const res = entry ? { type: 'answer', entry, alts: [], score: 99 } : findAnswer(q, { sem });
  const ms = Math.max(1, Math.round(performance.now() - started));
  if (!opts.retry) bump((s) => { s.questions++; });

  // Recherche hésitante (correspondance faible ou aucune fiche) : l'IA relit les fiches les plus proches et répond si elles le permettent
  const weak = (res.type === 'answer' && res.score < 6) || (res.type === 'none' && res.top?.length);
  if (weak && state.useAI && ai.state === 'ready') setTimeout(() => enhanceAI(q, res), 0); // en arrière-plan : la réponse habituelle s'affiche tout de suite

  if (res.type === 'answer') {
    const e = res.entry, answer = focusAnswer(e, q, state.lang); // phrase qui répond à la question en premier, texte officiel complet
    logExchange({ q, id: e.id, a: answer, url: e.sources[0]?.url || '' });
    bump((s) => { s.top[e.id] = (s.top[e.id] || 0) + 1; });
    const p = spokenText(answer);
    const related = [...new Set([...(e.related || []).map(byId).filter(Boolean), ...res.alts])].filter((r) => r.id !== e.id).slice(0, 3);
    const fb = h('div', { class: 'actions' },
      h('button', { class: 'tool', 'aria-label': t('listenAgain'), title: t('listenAgain'), onclick: () => say(answer, p) }, icon('replay')),
      h('span', { class: 'spacer' }), h('span', { text: t('helpful') }),
      ...[['up', 'yes'], ['down', 'no']].map(([k, lab]) => h('button', { class: 'pill', onclick: (ev) => {
        const box = ev.currentTarget.parentNode; if (box.dataset.done) return;
        box.dataset.done = '1'; bump((s) => { s[k]++; });
        box.replaceChildren(h('span', { class: 'spacer' }), h('span', { text: t('thanksFb') }));
      } }, t(lab))));
    // Pavillon : vraie carte avec le trajet depuis la borne ; plan du campus : carte d'ensemble ; plan d'étage en plus si disponible
    const route = routeCard(e, q);
    const sitePlan = /site-plan/.test(e.image?.src || '');
    setView(asked(q), p, route || (sitePlan && campusCard()),
      e.image?.src && !sitePlan && h('button', { class: 'plan', onclick: () => openPlan(e.image) }, h('img', { src: e.image.src, alt: L(e.image.alt) }), h('span', { text: route ? t('floorPlan') : t('zoom') })),
      takeAway(q, answer, e.sources[0]?.url, route ? routeForEntry(e, q) : null),
      sourceLinks(e.sources), h('p', { class: 'meta', text: `${e.status === 'pointer' ? `${t('pointer')} · ` : ''}${fill(t('time'), { ms })}${e.verifiedOn ? ` · ${t('verified')} ${e.verifiedOn}` : ''}` }),
      fb, related.length && h('p', { class: 'section', text: t('relatedTitle') }), related.length && questionList(related),
      !route && pageList(searchLinks(q, state.lang, 3), t('morePages')));
    gg?.react('answer');
    say(answer, p);
  } else if (res.type === 'sensitive') {
    logExchange({ q, a: t('sensitive'), url: LINKS.wellness.url, type: 'sensitive' });
    const p = spokenText(t('sensitive'));
    setView(asked(q), p, sourceLinks([LINKS.wellness], h('a', { class: 'src alert', href: 'tel:911' }, t('urgent'))));
    gg?.react('sensitive');
    say(t('sensitive'), p);
  } else if (res.type === 'hello' || res.type === 'thanks') {
    const p = viewHome(t(res.type));
    $('#view').prepend(asked(q));
    gg?.react(res.type);
    say(t(res.type), p);
  } else if (res.type === 'smalltalk' || res.type === 'unclear' || res.type === 'offtopic') {
    // Bavardage ou charabia : une courte réplique de Gee-Gee, puis les sujets pour repartir
    const list = res.type === 'smalltalk' ? t(`st_${res.intent}`) : [t(res.type)];
    const said = list[Math.floor(Math.random() * list.length)];
    logExchange({ q, a: said, url: '', type: res.type });
    if (res.type !== 'smalltalk') bump((s) => { s.unanswered++; });
    const p = spokenText(said);
    setView(asked(q), p, h('p', { class: 'section', text: t('popular') }), topicTiles(profileTopics().slice(0, 3)));
    gg?.react({ bye: 'bye', howareyou: 'hello', whoareyou: 'hello', help: 'answer', joke: 'answer', compliment: 'thanks', insult: 'none', yesno: 'answer' }[res.intent] || 'none');
    say(said, p);
  } else {
    // Pas de fiche : on cherche dans l'index des ~36 000 pages officielles
    const pages = searchLinks(q, state.lang);
    const said = pages.length ? t('noneLinks') : t('none');
    logExchange({ q, a: said, url: pages[0]?.url || LINKS.infoservice.url });
    bump((s) => { s.unanswered++; });
    const p = spokenText(said);
    setView(asked(q), p, pageList(pages), sourceLinks([{ label: t('infoservice'), url: LINKS.infoservice.url }]),
      res.alts.length && h('p', { class: 'section', text: t('didYouMean') }), res.alts.length && questionList(res.alts),
      h('p', { class: 'section', text: t('popular') }), topicTiles(profileTopics().slice(0, 3)));
    gg?.react(pages.length ? 'answer' : 'none');
    say(said, p);
  }
}

// ---------- Session ----------
function startLog() { state.session = { startedAt: Date.now(), lang: state.lang, profile: state.profile, log: [], noticeTimer: null }; }
function startSession() {
  if (!state.session) startLog();
  state.session.lang = state.lang; state.session.profile = state.profile;
  state.session.noticeTimer = setTimeout(() => {
    toast(t('timeNotice'));
    if (state.voice) speak(t('timeNotice'), state.lang, { onStart: () => gg?.startTalking(), onWord: (w, r) => gg?.sayWord(w, r), onEnd: () => gg?.stopTalking() });
  }, SESSION_NOTICE_MS);
  bump((s) => { s.sessions++; s.profiles[state.profile] = (s.profiles[state.profile] || 0) + 1; s.langs[state.lang] = (s.langs[state.lang] || 0) + 1; });
  $('#histCount').hidden = true;
  applyText();
  show('chat');
  gg?.react('hello');
  const greet = t('greet')[state.profile];
  say(greet, viewHome(greet));
}
function endSession() {
  hideIdle(); closeOverlays();
  gg?.setIdle?.(false);
  stopSpeaking(); gg?.stopTalking();
  clearTimeout(state.session?.noticeTimer);
  const log = state.session?.log || [];
  const recap = log.length ? endQR(log, state.session?.startedAt) : null;
  $('#qr').replaceChildren();
  if (recap) {
    $('#qrText').textContent = recap.kept < recap.total ? fill(t('qrPartial'), { n: recap.kept, total: recap.total }) : t('qrText');
    $('#qr').innerHTML = recap.svg;
    $('#qr').append(h('p', { class: 'qr-link' }, h('a', { href: recap.url, target: '_blank', rel: 'noopener', text: t('qrOpen') })));
    bump((s) => { s.qr++; });
  } else $('#qrText').textContent = t('noQr');
  $$('#rating .choice').forEach((b) => b.setAttribute('aria-pressed', 'false'));
  state.session = null;
  show('end');
  gg?.react('bye'); // au revoir à la fin de la conversation
  clearTimeout(state.qrGesture);
  // Une fois le salut terminé, les mains s'ouvrent vers le code QR et la pose reste pendant l'écran de fin.
  if (recap) state.qrGesture = setTimeout(() => { if ($('#end').classList.contains('active')) gg?.react('present'); }, 5600);
  let left = END_COUNTDOWN;
  const tick = () => { $('#closing').textContent = fill(t('closing'), { s: left }); if (left-- <= 0) attract(); };
  clearInterval(state.endTick); tick(); state.endTick = setInterval(tick, 1000);
}
// QR de fin : il pointe sur le récapitulatif de la session (recap.html), qui contient les questions,
// les réponses et les pages officielles d'où elles viennent. Aucune donnée personnelle.
function qrSvg(text, level = 'M') {
  try {
    qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
    const code = qrcode(0, level); code.addData(text, 'Byte'); code.make();
    return code.createSvgTag({ cellSize: 4, margin: 2, scalable: true, alt: t('qrText') });
  } catch { return null; } // trop long pour tenir dans un code QR
}
function endQR(log, startedAt) {
  const data = recapData(log, state.lang, startedAt);
  // Si le lien est trop long à scanner, on garde les premières questions plutôt que de rendre le code illisible.
  for (let kept = data.i.length; kept > 0; kept--) {
    const url = recapLink({ ...data, i: data.i.slice(0, kept) });
    const svg = qrSvg(url);
    if (svg) return { url, svg, kept, total: data.i.length };
  }
  return null;
}

// ---------- Fenêtres : historique, plan, rappel, inactivité, tableau de bord ----------
function openHistory() {
  const log = state.session?.log || [];
  $('#historyList').replaceChildren(...(log.length ? log.map((x) => h('li', {}, h('p', { class: 'q', text: x.q }), h('p', { class: 'a', text: x.a })))
    : [h('li', { class: 'empty', text: t('historyEmpty') })]));
  $('#history').hidden = false;
}
function openPlan(img) { $('#lightboxMap').replaceChildren(); $('#lightboxImg').hidden = false; $('#lightboxImg').src = img.src; $('#lightboxImg').alt = L(img.alt); $('#lightbox').hidden = false; }
// ---------- Résumé par l'IA (à partir des fiches officielles seulement) ----------
// La réponse habituelle est déjà à l'écran ; si l'IA produit une réponse vérifiée, elle s'ajoute en haut dans un encadré.
async function enhanceAI(q, res) {
  const marker = $('#view').firstElementChild; // la question affichée : si elle change, on abandonne
  const cands = [...new Set([...(res.entry ? [res.entry] : []), ...(res.top || res.alts)])].slice(0, 6);
  const note = h('p', { class: 'thinking small', text: t('aiThinking') });
  marker?.after(note);
  const out = await aiAnswer(q, cands.map((e) => ({ q: L(e.question), a: L(e.answer) })), state.lang);
  note.remove();
  if (!out || $('#view').firstElementChild !== marker) return;
  const used = out.used.map((i) => cands[i]);
  marker.after(h('section', { class: 'ai-card' },
    h('p', { class: 'ai-badge', text: t('aiBadge') }), h('p', { class: 'ai-text', text: out.text }),
    h('ul', { class: 'list' }, used.map((e) => h('li', {}, h('button', { onclick: () => ask('', e.id) }, h('span', { text: L(e.question) }), icon('next')))))));
}
// Statut de l'IA dans les Paramètres (téléchargement du modèle la première fois)
function aiStatus() {
  if (!aiSupported()) return t('aiNoGpu');
  if (ai.online) return state.useAI ? t('aiOnline') : t('aiOff');
  return { off: t('aiOff'), loading: fill(t('aiLoading'), { p: ai.progress }), ready: t('aiReady'), unsupported: t('aiNoGpu'), error: t('aiError') }[ai.state];
}

// Code QR « Emporte cette réponse » : la question, la réponse courte, le lien officiel et l'itinéraire (rien de personnel)
function takeAway(q, answer, url, route) {
  const lines = [`HoloGuide — ${q}`, answer.length > 220 ? `${answer.slice(0, 217).trim()}…` : answer];
  if (route) lines.push(`${t('directions')} :`, ...route.steps[state.lang].map((s, i) => `${i + 1}. ${s}`));
  if (url) lines.push(url);
  let text = lines.join('\n'); if (text.length > 900) text = `${text.slice(0, 880)}…\n${url || ''}`;
  qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
  const code = qrcode(0, 'L'); code.addData(text, 'Byte'); code.make();
  const qr = h('div', { class: 'take-qr' }); qr.innerHTML = code.createSvgTag({ cellSize: 3, margin: 1, scalable: true, alt: t('takeAway') });
  return h('section', { class: 'take' }, qr, h('div', {}, h('p', { class: 'take-t', text: t('takeAway') }), h('p', { class: 'take-s', text: t('takeAwaySub') })));
}

// Pages officielles trouvées dans l'index : toucher une page affiche un code QR pour l'ouvrir sur son téléphone
function pageList(pages, heading = t('officialPages')) {
  if (!pages.length) return null;
  return h('section', { class: 'pages' }, h('p', { class: 'section', text: heading }),
    h('ul', { class: 'list' }, pages.map((pg) => h('li', {}, h('button', { onclick: () => openLinkQR(pg) },
      h('span', {}, h('span', { class: 'pg-title', text: pg.title }), h('span', { class: 'pg-sec', text: pg.section })), icon('next'))))));
}
function openLinkQR(pg) {
  qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
  const code = qrcode(0, 'M'); code.addData(pg.url, 'Byte'); code.make();
  const box = h('div', { class: 'link-qr' }, h('p', { class: 'title', text: pg.title }), h('p', { class: 'lead', text: t('scanToOpen') }));
  const qr = h('div', { class: 'qr' }); qr.innerHTML = code.createSvgTag({ cellSize: 4, margin: 2, scalable: true, alt: pg.url });
  box.append(qr, h('p', { class: 'fine', text: pg.url }));
  logExchange({ q: pg.title, url: pg.url }); // la page ouverte fait aussi partie du récapitulatif de fin
  $('#lightboxImg').hidden = true; $('#lightboxMap').replaceChildren(box); $('#lightbox').hidden = false;
}
function openMap(svg) { $('#lightboxImg').hidden = true; $('#lightboxMap').replaceChildren(svg); $('#lightbox').hidden = false; }

// ---------- Itinéraire à pied (carte d'ensemble + une petite carte zoomée par étape) ----------
function routeCard(e, asked) {
  const r = routeForEntry(e, asked);
  if (!r) return null;
  const lang = state.lang, steps = r.steps[lang] || r.steps.fr;
  const head = r.distance_m ? fill(t('walk'), { m: r.distance_m, min: r.minutes }) : t('hereAlready');
  return h('section', { class: 'route' },
    h('p', { class: 'route-head' }, h('strong', { text: t('directions') }), h('span', { text: head })),
    h('button', { class: 'route-map', 'aria-label': t('enlargeMap'), onclick: () => openMap(drawRoute(r.code, { lang, aspect: 0.8, pad: 50 })) },
      drawRoute(r.code, { lang, aspect: 1.3 }), h('span', { class: 'route-zoom', text: t('enlargeMap') })),
    h('ol', { class: 'route-steps' }, steps.map((txt, i) => h('li', {},
      r.stepRanges?.[i] && r.line.length > 1 ? h('span', { class: 'step-map', 'aria-hidden': 'true' }, drawRoute(r.code, { lang, focus: r.stepRanges[i], aspect: 1, pad: 30, min: 110, mini: true })) : null,
      h('span', { class: 'step-num', text: i + 1 }), h('span', { class: 'step-text', text: txt })))));
}
function campusCard() {
  try {
    const lang = state.lang;
    return h('section', { class: 'route' },
      h('p', { class: 'route-head' }, h('strong', { text: t('campusMap') })),
      h('button', { class: 'route-map', 'aria-label': t('enlargeMap'), onclick: () => openMap(drawRoute('CRX', { lang, aspect: 0.8, min: 1150, pad: 0 })) },
        drawRoute('CRX', { lang, aspect: 1, min: 1000, pad: 0 }), h('span', { class: 'route-zoom', text: t('enlargeMap') })));
  } catch { return null; } // données pas encore chargées
}
function closeOverlays() { $('#history').hidden = true; $('#lightbox').hidden = true; $('#settings').hidden = true; }

// ---------- Paramètres ----------
// Chaque réglage : un libellé et des choix côte à côte (un seul actif). Tout revient par défaut pour la personne suivante.
const SETTINGS = [
  { key: 'lang', label: 'setLang', choices: [['fr', 'Français'], ['en', 'English']] },
  { key: 'mascot', label: 'setMascot', choices: [['geegee', 'optMascotReal'], ['horse', 'optMascotHorse'], ['cartoon', 'optMascotCartoon']] },
  { key: 'useAI', label: 'setAI', choices: [[true, 'optOn'], [false, 'optOff']] },
  { key: 'scale', label: 'setSize', choices: [[1, 'A'], [1.2, 'A+'], [1.4, 'A++']] },
  { key: 'contrast', label: 'setContrast', choices: [[false, 'optNormal'], [true, 'optHigh']] },
  { key: 'voice', label: 'setVoice', choices: [[true, 'optOn'], [false, 'optOff']] },
  { key: 'speed', label: 'setSpeed', choices: [[0.85, 'optSlow'], [1, 'optNormal'], [1.2, 'optFast']] },
  { key: 'volume', label: 'setVolume', choices: [[0.5, 'optLow'], [0.8, 'optMedium'], [1, 'optLoud']] },
  { key: 'font', label: 'setFont', choices: [['std', 'optStandard'], ['legible', 'optLegible']] },
  { key: 'spacing', label: 'setSpacing', choices: [['normal', 'optNormal'], ['wide', 'optWide']] },
  { key: 'highlight', label: 'setHighlight', choices: [[true, 'optYes'], [false, 'optNo']] },
  { key: 'qr', label: 'setQr', choices: [[true, 'optYes'], [false, 'optNo']] },
  { key: 'patience', label: 'setTime', choices: [[1, 'optNormal'], [2, 'optMoreTime']] },
  { key: 'calm', label: 'setMotion', choices: [[false, 'optNormalF'], [true, 'optReduced']] }
];
function applySettings() {
  document.documentElement.style.setProperty('--scale', state.scale);
  gg?.setStyle?.(state.mascot);
  document.body.classList.toggle('dark', state.theme === 'dark');
  document.documentElement.style.colorScheme = state.theme === 'dark' ? 'dark' : 'light';
  document.body.classList.toggle('contrast', state.contrast);
  document.body.classList.toggle('calm', state.calm);
  document.body.classList.toggle('legible', state.font === 'legible');
  document.body.classList.toggle('airy', state.spacing === 'wide');
  document.body.classList.toggle('no-qr', !state.qr);
  applyA11y();
  resetIdle();
  if (!state.voice) { stopSpeaking(); gg?.stopTalking(); }
  if (!state.highlight || !state.voice) $$('.spoken.reading').forEach((p) => p.classList.remove('reading'));
}
function renderSettings() {
  $('#settingsRows').replaceChildren(...SETTINGS.map((st) => h('div', { class: 'set-row' },
    h('p', { class: 'set-label', text: t(st.label) }),
    st.key === 'useAI' && h('p', { class: 'set-note', id: 'aiStatus', text: aiStatus() }),
    h('div', { class: 'seg', role: 'group', 'aria-label': t(st.label) }, st.choices.map(([val, lab]) => h('button', {
      class: 'seg-btn', 'aria-pressed': String(state[st.key] === val), text: TEXT[state.lang][lab] || lab,
      onclick: () => {
        const langChanged = st.key === 'lang' && state.lang !== val;
        state[st.key] = val; applySettings(); if (st.key === 'useAI') startAI();
        if (langChanged) { applyText(); if (state.session) viewHome(t('homeTitle')); }
        renderSettings();
      }
    }))))));
}
function openSettings() { renderSettings(); $('#settings').hidden = false; }
function startAI() { // téléchargé en arrière-plan, une seule fois ; le site marche normalement en attendant
  if (!state.useAI || !aiSupported()) return;
  loadAI(() => { const el = $('#aiStatus'); if (el) el.textContent = aiStatus(); });
}
function toast(text) {
  const el = h('div', { class: 'toast', role: 'status', text });
  document.body.append(el); setTimeout(() => el.remove(), 7000);
}
function resetIdle() {
  clearTimeout(state.idleTimer);
  if (!['start', 'chat'].includes($('.screen.active')?.id) || !$('#idle').hidden) return;
  state.idleTimer = setTimeout(() => {
    if ('speechSynthesis' in window && speechSynthesis.speaking) return resetIdle(); // Gee-Gee parle encore
    let left = IDLE_COUNTDOWN;
    $('#idle').hidden = false;
    const tick = () => { $('#idleText').textContent = fill(t('idleText'), { s: left }); if (left-- <= 0) { hideIdle(); state.session ? endSession() : attract(); } };
    tick(); state.idleTick = setInterval(tick, 1000);
    $('#stayBtn').focus();
  }, IDLE_MS * state.patience); // « Plus de temps » dans les Paramètres : 90 s au lieu de 45 s
}
function hideIdle() { $('#idle').hidden = true; clearInterval(state.idleTick); }
function openAdmin() {
  const s = stats(), S = t('stats');
  const top = Object.entries(s.top).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) => `${L(byId(id)?.question) || id} (${n})`).join(' · ') || '—';
  const rows = [[S.sessions, s.sessions], [S.questions, s.questions], [S.unanswered, s.unanswered], [S.qr, s.qr], [S.up, s.up], [S.down, s.down],
    [S.ratings, s.ratings.join(' / ')], [S.profiles, Object.entries(s.profiles).map(([k, v]) => `${TEXT[state.lang].profiles[k] || k} ${v}`).join(' · ') || '—'],
    [S.langs, Object.entries(s.langs).map(([k, v]) => `${k.toUpperCase()} ${v}`).join(' · ') || '—'], [S.top, top]];
  $('#stats').replaceChildren(...rows.flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: String(v) })]));
  $('#admin').hidden = false;
}

// ---------- Événements ----------
function bind() {
  ['pointerdown', 'keydown', 'input'].forEach((ev) => document.addEventListener(ev, () => { if ($('#idle').hidden) resetIdle(); }, true));
  $('#attract').addEventListener('click', openStart);
  $('#holo').addEventListener('click', () => { // glisser l'avatar pour le tourner ne compte pas comme un appui
    if (performance.now() - (gg?.lastDragEnd || 0) < 400) return;
    if ($('#attract').classList.contains('active')) openStart();
  });
  $('#attract').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') openStart(); });
  $('#start').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.lang) { state.lang = b.dataset.lang; applyText(); }
    if (b.dataset.profile) state.profile = b.dataset.profile;
    markChoices();
  });
  $('#go').addEventListener('click', startSession);
  $('#askForm').addEventListener('submit', (e) => { e.preventDefault(); const v = $('#askInput').value; $('#askInput').value = ''; $('#askInput').blur(); ask(v); });
  $('#micBtn').addEventListener('click', () => listen(state.lang, {
    onState: (on) => { $('#micBtn').classList.toggle('on', on); $('#talkLabel').textContent = on ? t('listening') : t('talk'); },
    onText: (txt) => ask(txt),
    onError: (err) => { if (err !== 'aborted') toast(t('micError')); }
  }));
  let taps = [];
  $('#brand').addEventListener('click', () => {
    const n = Date.now(); taps = [...taps.filter((x) => n - x < 3000), n];
    if (taps.length >= 5) { taps = []; openAdmin(); } else if (state.session) viewHome(t('homeTitle'));
  });
  $('#langBtn').addEventListener('click', () => { state.lang = state.lang === 'fr' ? 'en' : 'fr'; applyText(); viewHome(t('homeTitle')); });
  $('#settingsBtn').addEventListener('click', openSettings);
  // Boutons d'accessibilité : un toucher suffit, sans ouvrir les Paramètres.
  const stepScale = (dir) => {
    const i = Math.max(0, SCALES.indexOf(state.scale));
    const next = SCALES[Math.min(SCALES.length - 1, Math.max(0, i + dir))];
    if (next === state.scale) return;
    state.scale = next; applySettings();
  };
  $('#fontDown').addEventListener('click', () => stepScale(-1));
  $('#fontUp').addEventListener('click', () => stepScale(1));
  $('#themeBtn').addEventListener('click', () => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; applySettings(); });
  $('#typeBtn').addEventListener('click', (e) => { // affiche ou cache le champ pour écrire
    const open = $('#askForm').hidden; $('#askForm').hidden = !open; e.currentTarget.setAttribute('aria-pressed', String(open));
    if (open) $('#askInput').focus();
  });
  $('#closeSettings').addEventListener('click', closeOverlays);
  $('#doneSettings').addEventListener('click', closeOverlays);
  $('#resetSettings').addEventListener('click', () => { Object.assign(state, DEFAULTS); applySettings(); renderSettings(); });
  $('#settings').addEventListener('click', (e) => { if (e.target.id === 'settings') closeOverlays(); });
  $('#historyBtn').addEventListener('click', openHistory);
  $('#closeHistory').addEventListener('click', closeOverlays);
  $('#closeLightbox').addEventListener('click', closeOverlays);
  $('#lightbox').addEventListener('click', (e) => { if (e.target.id === 'lightbox') closeOverlays(); });
  $('#history').addEventListener('click', (e) => { if (e.target.id === 'history') closeOverlays(); });
  $('#endBtn').addEventListener('click', endSession);
  $('#stayBtn').addEventListener('click', () => { hideIdle(); resetIdle(); });
  $('#rating').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rate]'); if (!b || $('#rating [aria-pressed="true"]')) return;
    b.setAttribute('aria-pressed', 'true'); bump((s) => { s.ratings[Number(b.dataset.rate)]++; });
  });
  $('#doneBtn').addEventListener('click', attract);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeOverlays();
    if (e.shiftKey && e.key.toLowerCase() === 'a' && document.activeElement?.tagName !== 'INPUT') openAdmin();
  });
  $('#closeAdmin').addEventListener('click', () => { $('#admin').hidden = true; });
  $('#resetStats').addEventListener('click', () => { try { localStorage.removeItem(STATS_KEY); } catch { /* rien */ } openAdmin(); });
}

loadCampus();
loadLinks();
setTimeout(() => loadSemantic(), 3000); // modèle de la recherche par le sens : téléchargé en arrière-plan, une seule fois
setTimeout(startAI, 4000); // IA : après l'affichage, pour ne pas ralentir le démarrage
applyText();
placeMascot();
bind();
attract();
window.HoloGuide = { findAnswer, ask, gg, state, showTopic, endSession }; // accès pour les tests
