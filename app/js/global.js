/* Global script for every page: data loading, the logged-in member, access rules, shared calculations,
   menu and layout, messages, reusable pieces and the admin tools.

   Where code goes:
   1. Used by one page only        -> a <script> / <style> section in that page's HTML.
   2. Used by pages in one category -> js/songs.js, js/members.js or js/documents.js (+ the matching css/ file).
   3. Used across categories        -> js/global.js / css/global.css.
   4. New page                      -> one HTML file + one line in MENU below.

   Every page loads css/global.css + js/global.js first, then its category file, then Alpine. */

/* ==================== Data, member and rules ==================== */

/* ==================== Theme (System / Mørk / Lys) ==================== */

/* Chosen in Profil -> Innstillinger -> Utseende and remembered on this device (localStorage).
   The choice is 'system' (default: follow the phone or computer), 'dark' or 'light'. data-theme on <html> is always
   the result, 'dark' or 'light'. Every page's <head> has a one-line script that sets data-theme="light" before
   drawing, so it doesn't flash; the colours are in css/global.css under "Light theme". */
const THEME = {
  key: 'theme',
  systemQuery: matchMedia('(prefers-color-scheme: light)'),
  get() { try { const saved = localStorage.getItem(this.key); return saved === 'light' || saved === 'dark' ? saved : 'system'; } catch (error) { return 'system'; } },
  resolve(choice = this.get()) { return choice === 'system' ? (this.systemQuery.matches ? 'light' : 'dark') : choice; },
  apply() { document.documentElement.dataset.theme = this.resolve(); },
  set(choice) {
    try { localStorage.setItem(this.key, choice); } catch (error) { /* private browsing: works until the page is closed */ }
    this.apply();
  },
};
THEME.apply();
THEME.systemQuery.addEventListener('change', () => { if (THEME.get() === 'system') THEME.apply(); });

/* `let`: soft navigation inside Noter (see "Soft navigation" below) changes the page without loading it again.
   APP_ROOT stays the same then, because those pages are all in the same folder. */
let PAGE_PATH = document.body.dataset.page || 'hjem';
const APP_ROOT = '../'.repeat(PAGE_PATH.split('/').length - 1);
const API_URL = APP_ROOT + '../api/';
const LOGO_URL = APP_ROOT + '../images/logoColor.png';
/* Pages that work without login. Every other page sends you to logg-inn.html. */
const PUBLIC_PAGES = ['logg-inn', 'nytt-passord'];

/* Every table api/bootstrap.php sends. A table that is missing or failed becomes an empty list, so pages never hit undefined. */
const DB_TABLES = [
  'members', 'boards', 'board_members', 'songs', 'song_voice_files', 'genres', 'song_genres', 'member_songs', 'repertoires', 'repertoire_songs',
  'practice_plans', 'practice_logs', 'practice_competitions', 'attendance', 'achievements', 'member_achievements',
  'documents', 'resolutions', 'login_backgrounds', 'settings', 'events', 'notifications',
];

const LABELS = {
  voices: { T1: '1. tenor', T2: '2. tenor', T3: '3. tenor', B1: '1. bass', B2: '2. bass', DIR: 'Dirigent' },
  voiceGroups: ['T1', 'T2', 'B1', 'B2'],   // the singing voices (song knowledge per voice)
  memberGroups: ['T1', 'T2', 'B1', 'B2', 'DIR'],   // what a member can be: a voice, or Dirigent (members.voice_group)
  ranks: {
    aspirant: 'Aspirant', knekt: 'Knekt', ridder: 'Ridder', ridder_1st_class: 'Ridder av 1. klasse',
    kommandorridder: 'Kommandørridder', storridder: 'Storridder',
  },
  roles: { admin: 'Admin', noteadmin: 'Note Admin' },   // members.roles keys -> names shown
  statuses: { active: 'Aktiv', former: 'ypp.com.' },
  terms: { spring: 'Vår', autumn: 'Høst' },
  boardPositions: [
    { key: 'rittmester', label: 'Rittmester' },
    { key: 'paragrafrytter', label: 'Paragrafrytter' },
    { key: 'finansridder', label: 'Finansridder' },
    { key: 'noteridder', label: 'Noteridder' },
    { key: 'lagersjef', label: 'Lagersjef' },
    { key: 'dirigent', label: 'Dirigent' },
  ],
};

/* Sound file voices (song_voice_files.name + kind). Note Admin picks one of the fixed names, or types another one
   (e.g. "Baritone"). The playlist player matches voices across songs with voiceKey(), so "2. tenor" = "2.Tenor". */
const VOICE_PRESETS = ['1.Tenor', '2.Tenor', '3.Tenor', '1.Bass', '2.Bass', 'Mix'];
/* The voice the player looks for first, from the member's voice group (until they pick a voice themselves). */
const VOICE_GROUP_PRESET = { T1: '1.Tenor', T2: '2.Tenor', T3: '3.Tenor', B1: '1.Bass', B2: '2.Bass' };
/* Other ways the same voice is written (lower case, without dots and spaces) -> the fixed name's key.
   Same list as the name clean-up in db/migrations/013_voice_kind_and_favourite_voice.sql. */
const VOICE_ALIASES = {
  tenor1: '1tenor', '1t': '1tenor', t1: '1tenor', førstetenor: '1tenor',
  tenor2: '2tenor', '2t': '2tenor', t2: '2tenor', andretenor: '2tenor',
  tenor3: '3tenor', '3t': '3tenor', t3: '3tenor', tredjetenor: '3tenor',
  bass1: '1bass', '1bas': '1bass', bas1: '1bass', '1b': '1bass', b1: '1bass', førstebass: '1bass',
  bass2: '2bass', '2bas': '2bass', bas2: '2bass', '2b': '2bass', b2: '2bass', andrebass: '2bass',
  miks: 'mix', tutti: 'mix', alle: 'mix',
};
const voiceKey = name => { const key = String(name || '').toLowerCase().replace(/[^0-9a-zæøå]/g, ''); return VOICE_ALIASES[key] || key; };
/* What the player shows for a sound file: "2.Tenor", or "2.Tenor · MIDI". */
const voiceLabel = file => file ? file.name + (file.kind === 'midi' ? ' · MIDI' : '') : '';
/* Guesses voice and kind from an uploaded file name, e.g. "Bromance_2tenor_MIDI.mp3" -> 2.Tenor, midi.
   name is '' when no fixed voice is in the file name. */
function guessVoiceFromFileName(fileName) {
  const base = String(fileName || '').replace(/\.[^.]+$/, '').toLowerCase();
  const words = base.split(/[^0-9a-zæøå]+/).filter(Boolean);
  const candidates = [...words, ...words.slice(1).map((word, index) => words[index] + word)];
  const name = VOICE_PRESETS.find(preset => candidates.some(candidate => voiceKey(candidate) === voiceKey(preset))) || '';
  return { name, kind: /midi/.test(base) ? 'midi' : 'voice' };
}

const KNOWLEDGE_LEVELS = [
  { value: 2, key: 'known', label: 'Kjent' },
  { value: 1, key: 'partly', label: 'Litt kjent' },
  { value: 0, key: 'unknown', label: 'Ikke kjent' },
];
const knowledgeLevel = value => KNOWLEDGE_LEVELS.find(level => level.value === value);

const MONTH_NAMES = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
const MONTH_SHORT = ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'des'];
const DAY_NAMES = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'];

const format = {
  capitalize: text => text ? text[0].toUpperCase() + text.slice(1) : '',
  number: value => Number(value).toLocaleString('nb-NO'),
  dateKey: date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
  parseDate: text => { const [y, m, d] = text.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); },
  longDate: date => `${format.capitalize(DAY_NAMES[date.getDay()])} ${date.getDate()}. ${MONTH_NAMES[date.getMonth()]}`,
  shortDate: date => `${format.capitalize(DAY_NAMES[date.getDay()].slice(0, 3))} ${date.getDate()}. ${MONTH_SHORT[date.getMonth()]}`,
  dayMonth: date => `${date.getDate()}. ${MONTH_SHORT[date.getMonth()]}`,
  fullDate: date => `${date.getDate()}. ${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`,
  monthYear: date => `${format.capitalize(MONTH_NAMES[date.getMonth()])} ${date.getFullYear()}`,
  semester: (year, term) => year ? `${term === 'spring' ? 'V' : 'H'}${String(year).slice(-2)}` : '',
  semesterLong: (year, term) => year ? `${LABELS.terms[term]} ${year}` : '',
  memberPeriod: member => member.status === 'former'
    ? `${format.semester(member.joined_year, member.joined_term)}–${format.semester(member.left_year, member.left_term)}`
    : `Siden ${format.semester(member.joined_year, member.joined_term)}`,
  duration: seconds => { const s = Math.max(0, Math.floor(seconds || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; },
};

const addDays = (date, days) => { const copy = new Date(date); copy.setDate(copy.getDate() + days); return copy; };
const startOfWeek = date => addDays(date, -((date.getDay() + 6) % 7));
const isoWeekNumber = date => {
  const thursday = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7));
  return Math.ceil(((thursday - new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1))) / 864e5 + 1) / 7);
};
/* Media rule (same everywhere): a value starting with http is an external URL (YouTube, SmugMug) and is used
   as-is. Anything else is a path inside storage/, which lives outside the web root and is served by api/media.php. */
const storageUrl = path => /^https?:\/\//.test(path) ? path : API_URL + 'media.php?path=' + encodeURIComponent(path);

/* Song files: the database stores only the file name; these are the folders in storage/ they live in. */
const SONG_FOLDERS = { audio: 'songs/melody/', sheet: 'songs/pdf/', video: 'songs/video/' };
const songFileUrl = (kind, file) => !file ? '' : /^https?:\/\//.test(file) ? file : storageUrl(SONG_FOLDERS[kind] + file);

/* Pitch pipe: "E4 C4 G3" -> ['E4', 'C4', 'G3']. Accepts b/♭ and #/♯, e.g. "Bb3", "F#4". */
const NOTE_PATTERN = /^[A-G][♭b♯#]?\d$/;
const parseNotes = text => (text || '').split(/[\s,]+/).filter(Boolean);

/* ==================== Server API (PHP endpoints in /api) ==================== */

/* api.get('me.php') / api.post('login.php', {...}) -> parsed JSON.
   Throws an Error with the server's Norwegian message on failure. A 401 on a page that needs login
   means the login has ended (expired or removed by an admin), so go to the login page. */
const api = {
  async request(endpoint, options = {}) {
    let response;
    try {
      response = await fetch(API_URL + endpoint, { credentials: 'same-origin', ...options });
    } catch (error) {
      // No answer at all: offline, or the server is unreachable.
      throw Object.assign(new Error('Fikk ikke kontakt med serveren. Sjekk nettforbindelsen og prøv igjen.'), { status: 0 });
    }
    // An error page from the web server (not our JSON) comes back as HTML: then the status decides the message.
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 && !PUBLIC_PAGES.includes(PAGE_PATH)) goToLogin();
    if (!response.ok) {
      const fallback = response.status >= 500 ? 'Noe gikk galt på serveren.' : response.status === 404 ? 'Fant ikke det du ba om.' : 'Noe gikk galt.';
      throw Object.assign(new Error(data.error || fallback), { status: response.status });
    }
    return data;
  },
  get(endpoint) { return this.request(endpoint) },
  post(endpoint, body = {}) {
    return this.request(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  },
};

function goToLogin() {
  const here = location.pathname + location.search + location.hash;
  location.replace(APP_ROOT + 'logg-inn.html?next=' + encodeURIComponent(here));
}

/* Only follow ?next= links that stay on this site, so the login page can't be used to send people elsewhere. */
function safeNextUrl(fallback = APP_ROOT + 'index.html') {
  const next = new URLSearchParams(location.search).get('next');
  if (!next) return fallback;
  const url = new URL(next, location.href);
  return url.origin === location.origin ? url.pathname + url.search + url.hash : fallback;
}

async function logOut() {
  await api.post('logout.php').catch(() => {});
  location.href = APP_ROOT + 'logg-inn.html';
}

/* ==================== Safety nets ==================== */

/* Any error nobody caught becomes a toast instead of a silent failure. At most one toast every 5 seconds. */
let lastCrashToast = 0;
function reportCrash(reason) {
  console.error(reason);
  const ui = window.Alpine && Alpine.store('ui');
  if (!ui || Date.now() - lastCrashToast < 5000) return;
  lastCrashToast = Date.now();
  // Errors from the server already carry a Norwegian message; anything else is a bug in the page.
  const fromServer = reason && typeof reason.status === 'number' && reason.message;
  ui.notify(fromServer ? reason.message : 'Noe gikk galt.', 'Last siden på nytt hvis noe ikke virker.');
}
window.addEventListener('unhandledrejection', event => reportCrash(event.reason));
window.addEventListener('error', event => {
  if (event.message && /ResizeObserver/.test(event.message)) return;   // harmless browser notice
  reportCrash(event.error || event.message);
});
/* A profile picture that is not found (missing or broken file) shows the unknown knight instead of nothing.
   Image errors do not bubble, so listen in the capture phase. Covers every app.memberImage() on every page. */
const UNKNOWN_MEMBER_IMAGE_URL = APP_ROOT + '../images/UkjendRidder.jpg';
window.addEventListener('error', event => {
  const image = event.target;
  if (!(image instanceof HTMLImageElement) || !image.src.includes(encodeURIComponent('images/profile/'))) return;
  image.src = UNKNOWN_MEMBER_IMAGE_URL;
}, true);

/* If Alpine itself never arrived (blocked or the CDN is down) the page is just raw templates.
   Replace it with a plain message that needs nothing else. */
window.addEventListener('load', () => {
  if (window.Alpine) return;
  document.body.innerHTML = `
    <main style="max-width:30rem;margin:15vh auto;padding:0 1.25rem;font-family:system-ui,sans-serif;line-height:1.5">
      <h1 style="font-weight:400">Siden kunne ikke lastes</h1>
      <p>Noe som siden trenger ble ikke hentet. Sjekk nettforbindelsen og prøv igjen.</p>
      <p><button onclick="location.reload()" style="font:inherit;padding:.5rem 1rem;cursor:pointer">Last på nytt</button></p>
    </main>`;
});

/* Keepalive: check the login when the member comes back to the tab (no timer, the app is used in short visits).
   A valid check also extends the login on the server. */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !PUBLIC_PAGES.includes(PAGE_PATH)) api.get('me.php').catch(() => {});
});

document.addEventListener('alpine:init', () => {
  Alpine.store('ui', {
    toast: null,
    nestedMenu: [],
    /* The page shown now, kept here so markup outside the page (the mini player) updates on soft navigation. */
    page: PAGE_PATH,
    search: location.search,
    notify(message, note = '') {
      this.toast = { message, note, id: Date.now() };
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => { this.toast = null; }, 4200);
    },
    /* Shows why saving failed (the server's message). The form stays as it was, so nothing typed is lost. */
    fail(error) { this.notify(error.message, 'Endringen ble ikke lagret.') },
  });

  Alpine.store('app', {
    ready: false,
    loadError: null,
    db: {},
    calendar: [],
    currentMemberId: null,
    today: new Date(),

    /* Loads everything the logged-in member may see from api/bootstrap.php (a 401 sends you to the login page).
       The calendar is optional: if it fails, the rest of the app still works. */
    async load() {
      this.loadError = null;
      try {
        // Who you are is required (no member = login page, handled by api.request on 401).
        // The data is not: if it fails, the pages open empty and a toast says something is missing.
        const [me, database, calendar] = await Promise.all([
          api.get('me.php'),
          api.get('bootstrap.php').catch(error => ({ _failed: ['alt'], _error: error })),
          Promise.resolve({ items: [] }),   // TODO: api/calendar.php (plan step 8) — empty calendar until then
        ]);
        if (!me || !me.member || !me.member.id) throw new Error('Fant ikke brukeren din. Prøv å logge inn på nytt.');
        this.currentMemberId = me.member.id;
        this.db = Object.fromEntries(DB_TABLES.map(table => [table, Array.isArray(database[table]) ? database[table] : []]));
        applyRankIcon(this.me.rank);
        if (database._failed && database._failed.length) {
          Alpine.store('ui').notify('Noe av innholdet kunne ikke lastes.', database._error ? database._error.message : 'Last siden på nytt hvis noe mangler.');
        }
        this.calendar = calendar.items.map(event => {
          const isAllDay = !event.start.dateTime;
          const start = event.start.dateTime || event.start.date;
          return { ...event, isAllDay, date: format.parseDate(start), dateKey: start.slice(0, 10), time: isAllDay ? '' : start.slice(11, 16), isPublic: event.visibility === 'public' };
        });
        this.ready = true;
      } catch (error) {
        this.loadError = error;
      }
    },
    /* Fetches the data again without touching the page state (the playlist player uses this while it plays, so the
       next song is picked from today's lists). Throws when it fails; the data already loaded stays then. */
    async refresh() {
      const savesBefore = this.saveCount;
      const database = await api.get('bootstrap.php');
      if (this.saveCount !== savesBefore) return;   // something was saved meanwhile: this answer may be older than it, so keep the store
      DB_TABLES.forEach(table => { if (Array.isArray(database[table])) this.db[table] = database[table]; });
    },
    saveCount: 0,   // counts saves and deletes, so refresh() never puts back data from before a save

    /* ---------- saving (api/save.php) ----------
       Every change goes to the server first; the store is only updated with what the server actually saved.
       save(table, id, fields, children): id null = new row. children replace all child rows, e.g.
         save('songs', 12, { name: 'X' }, { song_genres: [{ genre_id: 3 }] })
       Both throw on failure (no access, invalid value, ...): catch and call $store.ui.fail(error). */
    async save(table, id, fields, children) {
      this.saveCount++;
      const result = await api.post('save.php', { action: id ? 'update' : 'insert', table, id, fields, children });
      const row = result.row;
      const existing = this.db[table].find(entry => entry.id === row.id);
      existing ? Object.assign(existing, row) : this.db[table].push(row);
      Object.entries(result.children).forEach(([childTable, { fk, rows }]) => {
        this.db[childTable] = this.db[childTable].filter(child => child[fk] !== row.id).concat(rows);
      });
      return existing || row;
    },
    async remove(table, id) {
      this.saveCount++;
      await api.post('save.php', { action: 'delete', table, id });
      this.db[table] = this.db[table].filter(row => row.id !== id);
    },
    /* Uploads a file with api/upload.php, which stores it in storage/ and saves it in the database in one step.
       upload('profile', file, { member_id })        -> the member with the new image_file (storage/images/profile/)
       upload('background', file)                    -> the new login_backgrounds row (storage/images/backgrounds/)
       upload('document', file, { title })           -> the new documents row (storage/documents/)
       upload('document', file, { document_id })     -> the document with its file replaced
       upload('songpdf', file)                       -> {fileName} (storage/songs/pdf/, no DB change)
       upload('songaudio', file)                     -> {fileName} (storage/songs/melody/, no DB change) */
    async upload(kind, file, extra = {}) {
      const body = new FormData();
      body.append('kind', kind);
      body.append('file', file);
      Object.entries(extra).forEach(([key, value]) => body.append(key, value));
      const result = await api.request('upload.php', { method: 'POST', body });
      // Song files don't update the database; just return the fileName
      if (kind === 'songpdf' || kind === 'songaudio') return { fileName: result.fileName };
      const table = { profile: 'members', background: 'login_backgrounds', document: 'documents' }[kind];
      const row = result.member || result.row;
      const existing = this.db[table].find(entry => entry.id === row.id);
      existing ? Object.assign(existing, row) : this.db[table].push(row);
      return existing || row;
    },

    /* ---------- the logged-in member and access ---------- */
    get me() { return this.member(this.currentMemberId) || {} },
    get isActiveMember() { return this.me.status === 'active' },
    hasRole(role) {
      const roles = this.me.roles || [];
      return roles.includes('admin') || roles.includes(role);   // Admin can do everything Note Admin can
    },
    canSee(access) {
      if (!access || access === 'all') return true;
      if (access === 'active') return this.isActiveMember;
      if (access === 'repertoire') return this.visibleRepertoires.length > 0;   // former members only when one is shown to them
      return this.hasRole(access);
    },

    /* ---------- members ---------- */
    member(id) { return (this.db.members || []).find(member => member.id === id) },
    memberName(member) { return member ? [member.first_name, member.last_name].filter(Boolean).join(' ') : '' },
    memberImage(member) { return storageUrl('images/profile/' + ((member && member.image_file) || 'portrett.png')) },
    memberSummary(member) { return member ? [LABELS.voices[member.voice_group], LABELS.ranks[member.rank]].filter(Boolean).join(' · ') : '' },
    get activeMembers() { return this.db.members.filter(member => member.status === 'active') },
    get formerMembers() { return this.db.members.filter(member => member.status === 'former') },

    /* ---------- songs ---------- */
    song(id) { return this.db.songs.find(song => song.id === id) },
    genre(id) { return this.db.genres.find(genre => genre.id === id) },
    songGenreIds(songId) { return this.db.song_genres.filter(link => link.song_id === songId).map(link => link.genre_id) },
    songGenreNames(songId) { return this.songGenreIds(songId).map(id => (this.genre(id) || {}).name).filter(Boolean).join(', ') },
    songFiles(songId) { return this.db.song_voice_files.filter(file => file.song_id === songId).sort((a, b) => a.sort_order - b.sort_order) },
    /* Sound files in the order Note Admin chose. */
    songAudioFiles(songId) { return this.songFiles(songId).filter(file => file.file) },
    /* The pitch pipe: the tones in playing order, and the time between them in seconds. */
    songStartNotes(songId) { return parseNotes((this.song(songId) || {}).pitch_notes).filter(note => NOTE_PATTERN.test(note)) },
    songNoteGap(songId) { return ((this.song(songId) || {}).pitch_gap_ms || 800) / 1000 },
    /* Songs in the repertoires this member can open (for former members: only those not hidden for ypp.com.). */
    get songIdsInVisibleRepertoires() {
      const visibleIds = (this.db.repertoires || []).filter(repertoire => repertoire.is_visible && (this.isActiveMember || !repertoire.hidden_for_former)).map(repertoire => repertoire.id);
      return new Set((this.db.repertoire_songs || []).filter(link => visibleIds.includes(link.repertoire_id)).map(link => link.song_id));
    },
    canSeeSong(song) {
      if (!song) return false;
      if (!song.is_secret) return true;
      if (this.isActiveMember) return true;   // active members see every secret song, in a repertoire or not
      return this.songIdsInVisibleRepertoires.has(song.id);
    },
    get visibleSongs() {
      return this.db.songs.filter(song => this.canSeeSong(song)).sort((a, b) => a.name.localeCompare(b.name, 'nb'));
    },
    /* The member's starred songs, in name order (Noter -> Favoritter). */
    get favoriteSongs() { return this.visibleSongs.filter(song => this.isFavorite(song.id)) },

    /* ---------- song knowledge (member_songs: no row = ikke kjent) ---------- */
    memberSong(songId, memberId = this.currentMemberId) {
      return this.db.member_songs.find(row => row.song_id === songId && row.member_id === memberId);
    },
    knowledgeOf(songId, memberId = this.currentMemberId) { return (this.memberSong(songId, memberId) || {}).knowledge || 0 },
    isFavorite(songId) { return !!(this.memberSong(songId) || {}).is_favorite },
    setKnowledge(songId, knowledge) { return this.updateMemberSong(songId, { knowledge }) },
    toggleFavorite(songId) { return this.updateMemberSong(songId, { is_favorite: !this.isFavorite(songId) }) },
    /* The voice the member starred for this song: { name, kind }, or null. One per song. */
    favoriteVoice(songId) {
      const row = this.memberSong(songId);
      return row && row.favorite_voice_name ? { name: row.favorite_voice_name, kind: row.favorite_voice_kind || 'voice' } : null;
    },
    isFavoriteVoice(songId, file) {
      const favorite = this.favoriteVoice(songId);
      return !!favorite && !!file && voiceKey(favorite.name) === voiceKey(file.name) && favorite.kind === (file.kind || 'voice');
    },
    /* Stars this sound file's voice for the song, replacing the one starred before. Starring the starred one removes it. */
    toggleFavoriteVoice(songId, file) {
      const remove = this.isFavoriteVoice(songId, file);
      return this.updateMemberSong(songId, { favorite_voice_name: remove ? null : file.name, favorite_voice_kind: remove ? null : (file.kind || 'voice') });
    },
    /* member_songs is sparse: a row only exists while knowledge > 0, it is a favourite or it has a favourite voice. */
    async updateMemberSong(songId, changes) {
      const row = this.memberSong(songId);
      const next = { knowledge: 0, is_favorite: false, favorite_voice_name: null, ...row, ...changes };
      try {
        if (!next.knowledge && !next.is_favorite && !next.favorite_voice_name) { if (row) await this.remove('member_songs', row.id); }
        else await this.save('member_songs', row && row.id, row ? changes : { song_id: songId, ...changes });
      } catch (error) {
        Alpine.store('ui').fail(error);
      }
    },
    knownSongCount(memberId = this.currentMemberId) {
      return this.db.member_songs.filter(row => row.member_id === memberId && row.knowledge === 2).length;
    },

    /* ---------- repertoires ---------- */
    /* Active members: the visible ones (Note Admin: all). Former members (ypp.com.): visible ones not hidden for them. */
    /* All repertoires in the order Note Admin chose (sort_order, then id). Same order in every member's menu. */
    get repertoiresInOrder() {
      return [...this.db.repertoires].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0) || a.id - b.id);
    },
    get visibleRepertoires() {
      if (!this.ready) return [];   // the menu asks before the data has loaded
      if (!this.isActiveMember) return this.repertoiresInOrder.filter(repertoire => repertoire.is_visible && !repertoire.hidden_for_former);
      return this.repertoiresInOrder.filter(repertoire => repertoire.is_visible || this.hasRole('noteadmin'));
    },
    repertoireSongIds(repertoireId) {
      return this.db.repertoire_songs.filter(link => link.repertoire_id === repertoireId).sort((a, b) => a.sort_order - b.sort_order).map(link => link.song_id);
    },

    /* ---------- practice ---------- */
    get weeklyGoal() { return this.setting('weekly_practice_goal_minutes') || 60 },
    practiceLogs(memberId) { return this.db.practice_logs.filter(log => log.member_id === memberId) },
    totalMinutes(memberId = this.currentMemberId) { return this.practiceLogs(memberId).reduce((sum, log) => sum + log.minutes, 0) },
    minutesThisWeek(memberId = this.currentMemberId) {
      const from = format.dateKey(startOfWeek(this.today)), to = format.dateKey(this.today);
      return this.practiceLogs(memberId).filter(log => log.date >= from && log.date <= to).reduce((sum, log) => sum + log.minutes, 0);
    },
    currentStreak(memberId = this.currentMemberId) {
      const days = new Set(this.practiceLogs(memberId).map(log => log.date));
      let day = days.has(format.dateKey(this.today)) ? this.today : addDays(this.today, -1);
      let streak = 0;
      while (days.has(format.dateKey(day))) { streak++; day = addDays(day, -1); }
      return streak;
    },
    hasPracticedToday(memberId = this.currentMemberId) {
      const today = format.dateKey(this.today);
      return this.practiceLogs(memberId).some(log => log.date === today);
    },
    logPractice(minutes) { return this.save('practice_logs', null, { date: format.dateKey(this.today), minutes }) },
    /* The longest run of practice days this member has ever had (not only the one running now). */
    longestStreakEver(memberId) {
      const days = [...new Set(this.practiceLogs(memberId).map(log => log.date))].sort();
      let best = 0, run = 0, previous = null;
      for (const day of days) {
        const nextAfterPrevious = previous && format.dateKey(addDays(new Date(previous + 'T12:00:00'), 1));
        run = nextAfterPrevious === day ? run + 1 : 1;
        best = Math.max(best, run);
        previous = day;
      }
      return best;
    },
    /* The same for everyone (all practice logs go to every member):
       streak = the longest streak running right now among active members, or the longest ever recorded when nobody has one;
       month  = the active member with the most minutes this calendar month, or null when nobody has practised this month. */
    get leaderboard() {
      const month = format.dateKey(this.today).slice(0, 7);
      const rows = this.activeMembers.map(member => ({
        member,
        current: this.currentStreak(member.id),
        record: this.longestStreakEver(member.id),
        monthMinutes: this.practiceLogs(member.id).filter(log => log.date.startsWith(month)).reduce((sum, log) => sum + log.minutes, 0),
      }));
      const top = field => [...rows].sort((a, b) => b[field] - a[field])[0];
      const current = top('current'), record = top('record'), monthly = top('monthMinutes');
      return {
        streak: current && current.current > 0 ? { member: current.member, days: current.current, isRecord: false }
          : record && record.record > 0 ? { member: record.member, days: record.record, isRecord: true } : null,
        month: monthly && monthly.monthMinutes > 0 ? { member: monthly.member, minutes: monthly.monthMinutes } : null,
      };
    },

    /* ---------- achievements ---------- */
    achievementsFor(memberId = this.currentMemberId) {
      return [...this.db.achievements].sort((a, b) => a.sort_order - b.sort_order).map(achievement => {
        const earned = this.db.member_achievements.find(row => row.member_id === memberId && row.achievement_key === achievement.key);
        return { ...achievement, earnedAt: earned ? format.parseDate(earned.created_at) : null };
      });
    },
    earnedAchievementCount(memberId = this.currentMemberId) {
      return this.db.member_achievements.filter(row => row.member_id === memberId).length;
    },

    /* ---------- calendar (Google Calendar) ---------- */
    get calendarEvents() { return this.calendar.filter(event => this.isActiveMember || event.isPublic) },
    get upcomingEvents() {
      const today = format.dateKey(this.today);
      return this.calendarEvents.filter(event => event.dateKey >= today);
    },

    /* ---------- board, documents, settings ---------- */
    get boardsNewestFirst() {
      return [...this.db.boards].sort((a, b) => b.year - a.year || (b.term === 'autumn') - (a.term === 'autumn'));
    },
    get currentBoard() { return this.boardsNewestFirst[0] },
    /* The people on one position of a board, in order: [{ member_id, number, sort_order, ... }]. Can be more than one. */
    boardSeats(board, positionKey) {
      if (!board) return [];
      return (this.db.board_members || []).filter(seat => seat.board_id === board.id && seat.position_key === positionKey)
        .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
    },
    seatTitle(label, seat) { return label + (seat && seat.number ? ' nr. ' + seat.number : '') },
    get documentsNewestFirst() { return [...this.db.documents].sort((a, b) => b.created_at.localeCompare(a.created_at)) },
    setting(key) { return (this.db.settings.find(row => row.key === key) || {}).value },
  });

  if (!PUBLIC_PAGES.includes(PAGE_PATH)) Alpine.store('app').load();
});

/* ==================== Menu and layout (the menu list is also the folder structure) ==================== */

const MENU = [
  { key: 'hjem', label: 'Hjem', href: 'index.html' },
  {
    key: 'noter', label: 'Noter',
    defaultPage: 'noter/sanger',   // where the main menu link goes; without it, the first item
    items: [
      { page: 'noter/toneangiver', label: 'Toneangiver' },
      { page: 'noter/sanger', label: 'Sanger' },
      { page: 'noter/favoritter', label: 'Favoritter' },
      { repertoires: true },   // one entry per visible repertoire, see repertoireItems in siteLayout()
    ],
    admin: {
      label: 'Note Admin', access: 'noteadmin',
      items: [
        { page: 'noter/admin/sanger', label: 'Sanger' },
        { page: 'noter/admin/repertoar', label: 'Repertoar' },
        { page: 'noter/admin/sangkunnskap', label: 'Sangkunnskap' },
        { page: 'noter/admin/ovingsplan', label: 'Øvingsplan' },
        { page: 'noter/admin/ovingskonkurranse', label: 'Øvingskonkurranse' },
      ],
    },
  },
  {
    key: 'ridderdata', label: 'Ridderdata',
    defaultPage: 'noter/ovingsplan',   // active members only; others fall back to the first item
    items: [
      { page: 'medlemmer/medlemmer', label: 'Medlemmer' },
      { page: 'ridderdata/kalender', label: 'Kalender' },
      { page: 'noter/ovingsplan', label: 'Øvingsplan', access: 'active' },
      { page: 'ridderdata/dokumenter', label: 'Arkiv' },   // the links to RidderWiki, Videoarkiv and Bildearkiv are buttons at the top of this page
      { page: 'kontakt/epostlister', label: 'Epostlister' },
      { page: 'kontakt/forum', label: 'Anonym Forum' },
    ],
    admin: {
      label: 'Admin', access: 'admin',
      items: [
        { page: 'admin/medlemmer', label: 'Medlemmer' },
        { page: 'admin/styret', label: 'Styret' },
        { page: 'admin/opptellinger', label: 'Opptellinger' },
        { page: 'admin/dokumenter', label: 'Dokumenter' },
        { page: 'admin/resolusjonar', label: 'Resolusjonar' },
        { page: 'admin/bakgrunnsbilete', label: 'Bakgrunnsbilete' },
        { page: 'admin/achievements', label: 'Achievements' },
        { page: 'admin/varsler', label: 'Varsler' },
        { page: 'admin/arrangement', label: 'Arrangement' },
      ],
    },
  },
];

/* Pages that show no header, main menu or sub menu: the song view is a temporary view for the notes, so you go back through the X in the player. */
const MENUS_HIDDEN_PAGES = ['noter/sang'];

/* Pages reached from the profile button, not the main menu. */
const PROFILE_SECTION = {
  key: 'profil', label: 'Profil',
  items: [
    { page: 'profil/profil', label: 'Profil' },
    { page: 'profil/achievements', label: 'Achievements' },
    { page: 'profil/innstillinger', label: 'Innstillinger' },
  ],
};

/* Pages that are not in a menu, shown under a menu item. */
const PAGES_OUTSIDE_MENU = {
  'noter/sang': { parent: 'noter/sanger', label: 'Sang' },
  'noter/repertoar': { parent: 'noter/sanger', label: 'Repertoar', highlightParent: false },   // its menu entries are made per repertoire
};

const CHOIR_NAME = 'Mannskoret Arme Riddere';
const pageHref = page => APP_ROOT + (page === 'hjem' ? 'index' : page) + '.html';

function findCurrentPlace() {
  const lookup = PAGES_OUTSIDE_MENU[PAGE_PATH];
  const path = lookup ? lookup.parent : PAGE_PATH;
  for (const section of [...MENU, PROFILE_SECTION]) {
    if (section.key === path) return { section, item: section, isAdmin: false };
    const item = (section.items || []).find(entry => entry.page === path);
    if (item) return { section, item, isAdmin: false, label: lookup && lookup.label };
    const adminItem = section.admin && section.admin.items.find(entry => entry.page === path);
    if (adminItem) return { section, item: adminItem, isAdmin: true };
  }
  return { section: MENU[0], item: MENU[0], isAdmin: false };
}
let CURRENT, PAGE_ACCESS;
/* Works out where the page is in the menu, who may see it and its title. Runs again on soft navigation. */
function setCurrentPage() {
  CURRENT = findCurrentPlace();
  PAGE_ACCESS = CURRENT.isAdmin ? CURRENT.section.admin.access : CURRENT.item.access;
  if (PAGE_PATH !== 'logg-inn') document.title = `${CURRENT.isAdmin ? CURRENT.section.admin.label + ': ' : ''}${CURRENT.label || CURRENT.item.label} – ${CHOIR_NAME}`;
}
setCurrentPage();

function siteLayout() {
  return {
    menu: MENU,
    current: CURRENT,
    profileMenuOpen: false,
    showMenus: !MENUS_HIDDEN_PAGES.includes(PAGE_PATH),
    pageHref,
    get app() { return this.$store.app },
    get visibleItems() {
      return (this.current.section.items || []).flatMap(item => item.repertoires ? this.repertoireItems : this.app.canSee(item.access) ? [item] : []);
    },
    get repertoireItems() {
      return this.app.visibleRepertoires.map(repertoire => ({
        key: 'repertoire-' + repertoire.id,
        label: repertoire.name,
        href: pageHref('noter/repertoar') + '?id=' + repertoire.id,
        repertoireId: repertoire.id,
      }));
    },
    selectedRepertoireId() {
      const id = Number(new URLSearchParams(location.search).get('id'));
      const repertoires = this.app.visibleRepertoires;
      return (repertoires.find(repertoire => repertoire.id === id) || repertoires[0] || {}).id;
    },
    get showAdminLink() { return this.current.section.admin && this.app.canSee(this.current.section.admin.access) },
    get showAdminMenu() { return this.current.isAdmin && this.showAdminLink },
    firstPageOf(section) {
      if (section.href) return APP_ROOT + section.href;
      const preferred = section.defaultPage && section.items.find(item => item.page === section.defaultPage);
      if (preferred && this.app.canSee(preferred.access)) return pageHref(preferred.page);
      const first = section.items.find(item => item.page && this.app.canSee(item.access));
      return pageHref(first.page);
    },
    isCurrentPage(item) {
      if (item.repertoireId) return PAGE_PATH === 'noter/repertoar' && item.repertoireId === this.selectedRepertoireId();
      const outside = PAGES_OUTSIDE_MENU[PAGE_PATH] || {};
      return !!item.page && (item.page === PAGE_PATH || (outside.highlightParent !== false && item.page === outside.parent));
    },
    toggleProfileMenu() {
      this.profileMenuOpen = !this.profileMenuOpen;
      if (this.profileMenuOpen) this.$nextTick(() => this.$refs.profileMenu.querySelector('a, button').focus());
    },
    moveFocusInProfileMenu(step) {
      const items = [...this.$refs.profileMenu.querySelectorAll('a, button')];
      const index = items.indexOf(document.activeElement);
      items[(index + step + items.length) % items.length].focus();
    },
    init() {
      document.body.classList.toggle('menus-hidden', !this.showMenus);   // lets the CSS drop the space kept for the menus
      this.$nextTick(() => requestAnimationFrame(() => {
        document.querySelectorAll('.sub-menu .sub-menu__link.is-active').forEach(link => {
          const strip = link.closest('.sub-menu__inner');
          if (strip && strip.scrollWidth > strip.clientWidth) strip.scrollLeft = link.offsetLeft - strip.clientWidth / 2 + link.offsetWidth / 2;
        });
      }));
    },
    closeMenus() {
      if (this.profileMenuOpen) { this.profileMenuOpen = false; this.$refs.profileButton.focus(); }
    },
  };
}

function canSeeThisPage() { return Alpine.store('app').canSee(PAGE_ACCESS) }

const ICONS = {
  hjem: '<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M4 10.5 12 4l8 6.5V20h-5.2v-5.5H9.2V20H4z"/>',
  noter: '<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 17.5V5.5l10-2v12"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/></g>',
  medlemmer: '<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="9" cy="8" r="3.3"/><path d="M3 20c.4-3.4 2.9-5.6 6-5.6s5.6 2.2 6 5.6"/><path d="M15.5 4.9a3.2 3.2 0 0 1 0 6.2M17.6 14.6c1.9.7 3.2 2.6 3.4 5.4"/></g>',
  ridderdata: '<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><rect x="3" y="4" width="18" height="5" rx="1.2"/><path d="M5 9v10.5h14V9M10 13h4"/></g>',
  kontakt: '<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.8 7 12 13l8.2-6"/></g>',
};

const ICON_SPRITE = `
<svg id="icon-sprite" width="0" height="0" style="position:absolute" aria-hidden="true">
  <symbol id="icon-external" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M8 16 16 8M9.5 8H16v6.5"/></symbol>
  <symbol id="icon-play" viewBox="0 0 24 24"><path fill="currentColor" d="M7 4.5v15l12.5-7.5z"/></symbol>
  <symbol id="icon-tempo" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M8 21 10 4h4l2 17zM12 17l4-9M9.4 8h5.2"/></symbol>
  <symbol id="icon-pause"viewBox="0 0 24 24"><path fill="currentColor" d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z"/></symbol>
  <symbol id="icon-back-10" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/></g></symbol>
  <symbol id="icon-forward-10" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v4h-4"/></g></symbol>
  <symbol id="icon-previous" viewBox="0 0 24 24"><path fill="currentColor" d="M6 5h2.2v14H6zM19 5v14L9 12z"/></symbol>
  <symbol id="icon-next" viewBox="0 0 24 24"><path fill="currentColor" d="M15.8 5H18v14h-2.2zM5 5l10 7-10 7z"/></symbol>
  <symbol id="icon-shuffle" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h3.5c4.5 0 6.5 10 11 10H21M3 17h3.5c1.6 0 2.8-1.3 3.9-3M13.6 10c1.1-1.7 2.3-3 3.9-3H21M18 4l3 3-3 3M18 14l3 3-3 3"/></g></symbol>
  <symbol id="icon-repeat-one" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11V9a3 3 0 0 1 3-3h12M16 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H5M8 21l-3-3 3-3"/><path d="M11.2 10.2 12.4 9.5v5" stroke-width="1.6"/></g></symbol>
  <symbol id="icon-flame" viewBox="0 0 96 112"><path fill="currentColor" d="M48 4c4 17 30 29 30 62a30 30 0 0 1-60 0c0-14 7-23 14-29 0 12 5 18 11 20C40 43 38 26 48 4z"/></symbol>
  <symbol id="icon-download" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19.5h14"/></symbol>
  <symbol id="icon-check" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M5 12.5 10 17 19 7"/></symbol>
  <symbol id="icon-left" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M15 5 8 12l7 7"/></symbol>
  <symbol id="icon-right" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="m9 5 7 7-7 7"/></symbol>
  <symbol id="icon-up" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="m5 15 7-7 7 7"/></symbol>
  <symbol id="icon-down" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="m5 9 7 7 7-7"/></symbol>
  <symbol id="icon-close-bold" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" d="M6 6l12 12M18 6 6 18"/></symbol>
  <symbol id="icon-close" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M6 6l12 12M18 6 6 18"/></symbol>
  <symbol id="icon-calendar" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></g></symbol>
  <symbol id="icon-marker" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19zM14.5 6.5l3 3M4 21h6"/></symbol>
  <symbol id="icon-eraser" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M8.5 20H19M4.6 15.4l9.9-9.9a2 2 0 0 1 2.8 0l2.2 2.2a2 2 0 0 1 0 2.8L11 20H8.5l-3.9-3.9a1.2 1.2 0 0 1 0-1.7zM9 10.5l6 6"/></symbol>
  <symbol id="icon-undo" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M9 8 4.5 12.5 9 17M5 12.5h9a5 5 0 0 1 0 10"/></symbol>
  <symbol id="icon-trash" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></symbol>
  <symbol id="icon-star" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M12 3.4l2.7 5.5 6 .9-4.4 4.2 1 6-5.3-2.8-5.3 2.8 1-6-4.4-4.2 6-.9z"/></symbol>
  <symbol id="icon-star-fill" viewBox="0 0 24 24"><path fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M12 3.4l2.7 5.5 6 .9-4.4 4.2 1 6-5.3-2.8-5.3 2.8 1-6-4.4-4.2 6-.9z"/></symbol>
  <symbol id="icon-sheet" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/></g></symbol>
  <symbol id="icon-audio" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/></g></symbol>
  <symbol id="icon-video" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3z"/></g></symbol>
  <symbol id="icon-medal" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M8 3h8l-2 6h-4z"/><circle cx="12" cy="15" r="6"/><path d="m12 12 .9 1.9 2.1.3-1.5 1.4.4 2-1.9-1-1.9 1 .4-2-1.5-1.4 2.1-.3z" fill="currentColor"/></g></symbol>
  ${Object.entries(ICONS).map(([key, paths]) => `<symbol id="icon-${key}" viewBox="0 0 24 24">${paths}</symbol>`).join('')}
</svg>`;

const SITE_HEADER = `
<div x-data="siteLayout()" data-site-header @keydown.escape.window="closeMenus()">
  <header class="site-header" x-show="showMenus">
    <div class="container site-header__inner">
      <a class="brand" :href="pageHref('hjem')">
        <img class="brand__logo" src="${LOGO_URL}" alt="">
        <span class="brand__name">Mannskoret <span class="brand__name-line">Arme Riddere</span></span>
      </a>
      <div class="profile" @click.outside="profileMenuOpen = false">
        <button class="profile-button" x-ref="profileButton" type="button" aria-haspopup="true" :aria-expanded="profileMenuOpen" aria-controls="profile-menu"
                @click="toggleProfileMenu()" @keydown.down.prevent="profileMenuOpen || toggleProfileMenu()">
          <span>
            <span class="profile-button__name" x-text="app.memberName(app.me)"></span>
            <span class="profile-button__details" x-text="app.isActiveMember ? app.memberSummary(app.me) : (app.me.rank ? LABELS.ranks[app.me.rank] + ' · ypp.com.' : '')"></span>
          </span>
          <span class="portrait"><img :src="app.memberImage(app.me)" alt=""></span>
        </button>
        <ul class="profile-menu" id="profile-menu" x-ref="profileMenu" x-show="profileMenuOpen" x-cloak
            @keydown.down.prevent="moveFocusInProfileMenu(1)" @keydown.up.prevent="moveFocusInProfileMenu(-1)" @keydown.tab="profileMenuOpen = false">
          <li><a class="profile-menu__link" :href="pageHref('profil/profil')">Vis profil</a></li>
          <li><a class="profile-menu__link" :href="pageHref('profil/achievements')">Achievements</a></li>
          <li><a class="profile-menu__link" :href="pageHref('profil/innstillinger')">Innstillinger</a></li>
          <li class="profile-menu__divider" role="presentation"></li>
          <li><button class="profile-menu__link profile-menu__link--quiet" type="button" @click="logOut()">Logg ut</button></li>
        </ul>
      </div>
    </div>
  </header>

  <nav class="main-menu" x-show="showMenus" aria-label="Hovedmeny">
    <div class="container">
      <ul class="main-menu__list">
        <template x-for="section in menu" :key="section.key">
          <li>
            <a class="main-menu__link" :class="current.section.key === section.key && 'is-active'" :href="firstPageOf(section)"
               :aria-current="current.section.key === section.key ? 'page' : null">
              <svg class="main-menu__icon" aria-hidden="true"><use :href="'#icon-' + section.key"/></svg>
              <span x-text="section.label"></span>
            </a>
          </li>
        </template>
      </ul>
    </div>
  </nav>

  <template x-if="current.section.items">
    <nav class="sub-menu" x-show="showMenus" :aria-label="'Undermeny ' + current.section.label">
      <div class="container">
        <div class="sub-menu__inner" x-show="!showAdminMenu">
          <ul class="sub-menu__links">
            <template x-for="item in visibleItems" :key="item.key || item.label">
              <li>
                <a class="sub-menu__link" :class="isCurrentPage(item) && 'is-active'" :aria-current="isCurrentPage(item) ? 'page' : null"
                   :href="item.external || item.href || pageHref(item.page)" :target="item.external ? '_blank' : null" :rel="item.external ? 'noopener' : null">
                  <span x-text="item.label"></span>
                  <svg class="sub-menu__external-icon" x-show="item.external" aria-label="åpnes i ny fane"><use href="#icon-external"/></svg>
                </a>
              </li>
            </template>
          </ul>
          <div class="sub-menu__admin" x-show="showAdminLink">
            <a :href="current.section.admin && pageHref(current.section.admin.items[0].page)" x-text="current.section.admin && current.section.admin.label"></a>
          </div>
        </div>
        <div class="sub-menu__inner" x-show="showAdminMenu">
          <a class="sub-menu__back" :href="firstPageOf(current.section)"><svg aria-hidden="true"><use href="#icon-left"/></svg><span x-text="current.section.label"></span></a>
          <span class="badge sub-menu__label" x-text="current.section.admin && current.section.admin.label"></span>
          <ul class="sub-menu__links">
            <template x-for="item in (current.section.admin ? current.section.admin.items : [])" :key="item.page">
              <li><a class="sub-menu__link" :class="item.page === PAGE_PATH && 'is-active'" :href="pageHref(item.page)" x-text="item.label"></a></li>
            </template>
          </ul>
        </div>
      </div>
    </nav>
  </template>

  <nav class="sub-menu sub-menu--nested" x-show="showMenus && $store.ui.nestedMenu.length" x-cloak aria-label="Velg liste"
       x-effect="document.body.classList.toggle('has-nested-menu', showMenus && $store.ui.nestedMenu.length > 0)">
    <div class="container">
      <div class="sub-menu__inner">
        <ul class="sub-menu__links">
          <template x-for="item in $store.ui.nestedMenu" :key="item.href">
            <li>
              <a class="sub-menu__link" :class="item.isActive && 'is-active'" :aria-current="item.isActive ? 'page' : null" :href="item.href">
                <span x-text="item.label"></span><span class="badge badge--muted" x-show="item.badge" x-text="item.badge"></span>
              </a>
            </li>
          </template>
        </ul>
      </div>
    </div>
  </nav>

</div>`;

const PAGE_STATES = `
<p class="loading-state" x-show="!$store.app.ready && !$store.app.loadError">Laster …</p>
<div class="access-notice" x-show="$store.app.loadError" x-cloak>
  <h1>Kunne ikke hente dataene</h1>
  <p x-text="$store.app.loadError && $store.app.loadError.message"></p>
  <p>Last siden på nytt. Hjelper ikke det, si fra til Nettridder.</p>
  <p>
    <button class="button" type="button" @click="$store.app.load()">Prøv igjen</button>
    <a class="button button--secondary" href="${APP_ROOT}logg-inn.html">Til innlogging</a>
  </p>
</div>
<template x-if="$store.app.ready && !canSeeThisPage()">
  <div class="access-notice">
    <h1 x-text="PAGE_ACCESS === 'active' ? 'Bare for aktive medlemmer' : 'Bare for administratorer'"></h1>
    <p x-text="PAGE_ACCESS === 'active' ? 'Denne siden er for aktive medlemmer. Sanger, kalender og dokumenter finner du fortsatt i menyen.' : 'Denne siden krever en egen rolle. Be styret om tilgang hvis du trenger den.'"></p>
    <a class="button button--secondary" href="${pageHref('hjem')}">Til Hjem</a>
  </div>
</template>`;

const TOAST = `
<div x-data>
  <template x-if="$store.ui.toast">
    <div class="toast" role="status" :key="$store.ui.toast.id">
      <div>
        <p class="toast__message" x-text="$store.ui.toast.message"></p>
        <p class="toast__note" x-show="$store.ui.toast.note" x-text="$store.ui.toast.note"></p>
      </div>
    </div>
  </template>
</div>`;

/* Home screen app (manifest) and the icon. The manifest lets the app open full screen from the home screen. */
const APP_HEAD_TAGS = `
<link rel="icon" type="image/png" href="${APP_ROOT}img/icon/ridder.png" data-rank-icon>
<link rel="manifest" href="${APP_ROOT}manifest.json" crossorigin="use-credentials">
<link rel="apple-touch-icon" href="${APP_ROOT}img/icon/ridder.png" data-rank-icon>
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Arme Riddere">
<meta name="theme-color" content="#1d1e20">`;

/* Tab, desktop and home screen icon follow the member's rank. Knekt and unknown ranks use the Ridder icon.
   The home screen copy does not update by itself: the member adds the page to the home screen again. */
const RANK_ICONS = { aspirant: 'aspirant', ridder_1st_class: 'rafk', kommandorridder: 'kommandorridder', storridder: 'storridder' };
function applyRankIcon(rank) {
  const href = `${APP_ROOT}img/icon/${RANK_ICONS[rank] || 'ridder'}.png`;
  document.querySelectorAll('link[data-rank-icon]').forEach(link => link.setAttribute('href', href));
}

/* Wraps a page's own content in the loading / no-access states. */
function wrapPage(main) {
  const pageContent = main.innerHTML;
  main.className = 'page';
  main.setAttribute('x-data', '');
  main.innerHTML = `<div class="container">${PAGE_STATES}<template x-if="$store.app.ready && canSeeThisPage()"><div>${pageContent}</div></template></div>`;
}

function buildLayout() {
  document.head.insertAdjacentHTML('beforeend', APP_HEAD_TAGS);
  if (PUBLIC_PAGES.includes(PAGE_PATH)) {
    document.body.insertAdjacentHTML('beforeend', TOAST);   // login pages show their errors as toasts too
    return;
  }
  wrapPage(document.querySelector('main'));
  document.body.insertAdjacentHTML('afterbegin', ICON_SPRITE + SITE_HEADER);
  document.body.insertAdjacentHTML('beforeend', TOAST);
}

/* ==================== Soft navigation (Noter, while the playlist player is on) ==================== */

/* Every link is normally a full page load, which stops any sound. While the player (js/player.js) has something on,
   links between these Noter pages swap only <main> and the header instead, so the sound keeps playing.
   Links anywhere else (Hjem, Profil, Note Admin, ...) still load the page, and that stops the player on purpose. */
const SOFT_NAV_PAGES = ['noter/sanger', 'noter/favoritter', 'noter/repertoar', 'noter/sang', 'noter/toneangiver', 'noter/ovingsplan'];
let softNavUsed = false;

function softNavPage(url) {
  if (url.origin !== location.origin) return null;
  const match = /\/noter\/([a-z]+)\.html$/.exec(url.pathname);   // not noter/admin/...: [a-z]+ stops at the slash
  const page = match && 'noter/' + match[1];
  return SOFT_NAV_PAGES.includes(page) ? page : null;
}
function softNavWanted() {
  const player = window.Alpine && Alpine.store('player');
  return SOFT_NAV_PAGES.includes(PAGE_PATH) && !!(player && player.mode);
}

/* Fetches the page, then swaps <main> and the header. Alpine starts the new parts by itself when they are added,
   and stops the old ones (their destroy()) when they are removed. Anything going wrong = an ordinary page load. */
async function softNavigate(href, push = true) {
  const url = new URL(href, location.href);
  try {
    const response = await fetch(url, { credentials: 'same-origin' });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    const page = doc.body.dataset.page, newMain = doc.querySelector('main');
    if (!SOFT_NAV_PAGES.includes(page) || !newMain) throw new Error('Not a Noter page: ' + url.pathname);
    // stylesheets the new page has that this one lacks
    const ownSheets = [...document.querySelectorAll('link[rel="stylesheet"]')].map(link => link.href);
    doc.querySelectorAll('link[rel="stylesheet"]').forEach(link => {
      const sheet = new URL(link.getAttribute('href'), url).href;
      if (!ownSheets.includes(sheet)) document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: sheet }));
    });
    if (push) history.pushState({ softNav: true }, '', url);
    softNavUsed = true;

    PAGE_PATH = page;
    document.body.dataset.page = page;
    setCurrentPage();
    Object.assign(Alpine.store('ui'), { page, search: url.search, nestedMenu: [] });

    const main = document.createElement('main');
    main.innerHTML = newMain.innerHTML;
    insertPieces(main);
    wrapPage(main);
    document.querySelector('[data-site-header]').remove();
    document.querySelector('main').replaceWith(main);
    document.getElementById('icon-sprite').insertAdjacentHTML('afterend', SITE_HEADER);
    window.scrollTo(0, 0);
  } catch (error) {
    console.error(error);
    if (push) location.href = url.href; else location.reload();
  }
}

document.addEventListener('click', event => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest('a[href]');
  if (!link || link.target || link.hasAttribute('download') || !softNavWanted()) return;
  const url = new URL(link.href, location.href);
  if (!softNavPage(url)) return;
  if (url.pathname === location.pathname && url.search === location.search && url.hash) return;   // a link inside the page
  event.preventDefault();
  softNavigate(url.href);
});
/* Back and forward after a soft navigation: the address changed, but the page did not. */
window.addEventListener('popstate', () => {
  if (!softNavUsed) return;
  softNavPage(new URL(location.href)) ? softNavigate(location.href, false) : location.reload();
});

/* ==================== Admin tools: reusable forms, edit drawer, confirm step ==================== */

function prepareAdminMarkup() {
  (function fillFormTemplates(root) {
    root.querySelectorAll('template').forEach(template => { if (!template.id) fillFormTemplates(template.content); });
    root.querySelectorAll('[data-form-template]').forEach(element => {
      const [templateId, formVariable, idPrefix] = element.dataset.formTemplate.split(':');
      element.innerHTML = document.getElementById(templateId).innerHTML
        .replaceAll('FORM.', formVariable + '.').replaceAll('FORM)', formVariable + ')').replaceAll('ID-', idPrefix + '-');
      element.removeAttribute('data-form-template');
      fillFormTemplates(element);
    });
  })(document);

  document.querySelectorAll('[data-edit-drawer]').forEach(element => {
    element.outerHTML = `
<div class="drawer" x-show="drawerOpen" x-cloak @keydown.tab="keepFocusInDrawer($event)" @keydown.escape.window="drawerOpen && (confirmingDelete ? confirmingDelete = false : closeDrawer())">
  <div class="overlay-backdrop" @click="closeDrawer()" aria-hidden="true"></div>
  <aside class="drawer__panel" role="dialog" aria-modal="true" aria-labelledby="drawer-title" x-ref="drawerPanel">
    <div class="dialog-header">
      <h2 id="drawer-title"><span x-text="drawerTitle"></span><small x-text="drawerSubtitle"></small></h2>
      <button class="close-button" type="button" x-ref="drawerCloseButton" @click="closeDrawer()">Lukk</button>
    </div>
    ${element.innerHTML}
  </aside>
</div>`;
  });
}

function adminTools() {
  return {
    search: '',
    drawerOpen: false,
    drawerTitle: '',
    drawerSubtitle: '',
    confirmingDelete: false,
    confirmingDeleteId: null,
    rowKey: 0,
    get app() { return this.$store.app },
    get db() { return this.$store.app.db },
    matchesSearch(...texts) {
      const query = this.search.trim().toLowerCase();
      return !query || texts.join(' ').toLowerCase().includes(query);
    },
    notify(message) { this.$store.ui.notify(message) },
    fail(error) { this.$store.ui.fail(error) },
    toggleInList(list, value) { const index = list.indexOf(value); index < 0 ? list.push(value) : list.splice(index, 1); },
    focusFirstInvalidField() { this.$nextTick(() => { const field = document.querySelector('[aria-invalid="true"]'); field && field.focus(); }); },
    openDrawer(title, subtitle, event) {
      this.drawerOpener = event && event.currentTarget;
      this.drawerTitle = title;
      this.drawerSubtitle = subtitle || '';
      this.confirmingDelete = false;
      this.drawerOpen = true;
      document.documentElement.style.overflow = 'hidden';
      this.$nextTick(() => requestAnimationFrame(() => this.$refs.drawerCloseButton.focus()));
    },
    closeDrawer(returnFocus = true) {
      this.drawerOpen = false;
      this.confirmingDelete = false;
      document.documentElement.style.overflow = '';
      if (returnFocus && this.drawerOpener && this.drawerOpener.isConnected) this.drawerOpener.focus();
    },
    keepFocusInDrawer(event) {
      const focusable = [...this.$refs.drawerPanel.querySelectorAll('a[href], button:not([disabled]), input:not([type=file]), select, textarea')].filter(element => element.getClientRects().length);
      if (!focusable.length) return;
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    },
  };
}

function withAdminTools(page) {
  const component = Object.defineProperties({}, Object.getOwnPropertyDescriptors(adminTools()));
  return Object.defineProperties(component, Object.getOwnPropertyDescriptors(page));
}

/* ==================== Search field instead of a dropdown ==================== */

/* For choosing one item from a long list (songs, members). Use it like this:
     <div x-data="searchSelect({ items: () => listOfItems, get: () => currentId, set: id => currentId = id,
                                label: item => item.name, empty: 'Ikke satt' })"><div data-piece="search-select"></div></div>
   - Type to filter; click a match or press Enter for the first one.
   - empty (optional): adds a choice for "none" at the top, e.g. 'Ikke satt'. Without it there is no empty choice.
   - The field shows the chosen item's name when you are not typing. */
function searchSelect({ items, get, set, label, empty = null, placeholder = 'Søk …' }) {
  return {
    query: '',
    open: false,
    placeholder,
    get selected() { return items().find(item => item.id === get()) || null },
    get selectedLabel() { return this.selected ? label(this.selected) : '' },
    get matches() {
      const query = this.query.trim().toLowerCase();
      const found = items().filter(item => !query || label(item).toLowerCase().includes(query)).slice(0, 30);
      return empty !== null && !query ? [{ id: '', isEmpty: true }, ...found] : found;
    },
    itemLabel(item) { return item.isEmpty ? empty : label(item) },
    focus() { this.query = ''; this.open = true; },
    pick(item) {
      if (!item) return;
      set(item.isEmpty ? '' : item.id);
      this.query = '';
      this.open = false;
    },
    close() { this.open = false; this.query = ''; },
  };
}

const SEARCH_SELECT_PIECE = `
<div class="search-select" @click.outside="close()" @keydown.escape.stop="close()">
  <input class="input search-select__input" type="search" autocomplete="off" x-model="query"
         :placeholder="selectedLabel || placeholder" :class="selectedLabel && 'search-select__input--chosen'"
         @focus="focus()" @click="open = true" @input="open = true" @keydown.enter.prevent="pick(matches.find(item => !item.isEmpty) || matches[0])"
         :aria-label="'Søk og velg' + (selectedLabel ? ', valgt: ' + selectedLabel : '')">
  <ul class="search-select__results" x-show="open" x-cloak>
    <template x-for="item in matches" :key="item.id">
      <li><button type="button" class="search-select__result" :class="item.id === (selected && selected.id) && 'is-chosen'" @mousedown.prevent @click="pick(item)" x-text="itemLabel(item)"></button></li>
    </template>
    <li class="search-select__none" x-show="!matches.length">Ingen treff</li>
  </ul>
</div>`;

/* ==================== Pieces and page start ==================== */

/* Reusable markup: a category file registers a piece, a page uses it with <div data-piece="name"></div>. */
const PAGE_PIECES = {};
function registerPiece(name, markup) { PAGE_PIECES[name] = markup; }
registerPiece('search-select', SEARCH_SELECT_PIECE);
function insertPieces(root = document) {
  root.querySelectorAll('template').forEach(template => insertPieces(template.content));
  root.querySelectorAll('[data-piece]').forEach(element => {
    element.outerHTML = PAGE_PIECES[element.dataset.piece] || '';
  });
}

/* ==================== Push notifications (sw.js, api/push-subscribe.php) ==================== */

/* Notifications are per device: turning them on here only affects this browser or this home screen app.
   iPhone/iPad only allow it from the app added to the Home Screen (iOS 16.4+); there PushManager is missing in a Safari tab. */
const PUSH = {
  supported: 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
  isIos: /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  isStandalone: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
  /* 'ios-install' | 'unsupported' | 'denied' | 'ok': what this device can do right now. */
  get availability() {
    if (!this.supported) return this.isIos && !this.isStandalone ? 'ios-install' : 'unsupported';
    return Notification.permission === 'denied' ? 'denied' : 'ok';
  },
  get browserName() {
    const ua = navigator.userAgent;
    if (/edg\//i.test(ua)) return 'Microsoft Edge';
    if (/chrome|crios/i.test(ua)) return 'Google Chrome';
    if (/safari/i.test(ua)) return 'Safari';
    return 'nettleseren';
  },
  /* Where the DEVICE lets apps show notifications (the operating system's own setting). A web page cannot read or change it. */
  get systemSettingsHelp() {
    const ua = navigator.userAgent;
    if (this.isIos) return 'Åpne Innstillinger, velg Varsler, finn «Arme Riddere» (eller Safari) og slå på Tillat varsler. Sjekk også at Fokus (Ikke forstyrr) er av.';
    if (/android/i.test(ua)) return 'Åpne Innstillinger, velg Apper > ' + this.browserName + ' > Varsler og slå på. Sjekk også at Ikke forstyrr er av.';
    if (/windows/i.test(ua)) return 'Åpne Innstillinger > System > Varsler, og slå på varsler for ' + this.browserName + '. Sjekk også at Fokusassistent (Ikke forstyrr) er av.';
    if (/mac/i.test(ua)) return 'Åpne Systeminnstillinger på Mac-en > Varsler > ' + this.browserName + ', og slå på Tillat varsler. Sjekk også at Fokus (Ikke forstyrr) er av.';
    return 'Åpne varselinnstillingene i systemet ditt og tillat varsler for ' + this.browserName + '. Sjekk også at Ikke forstyrr er av.';
  },
  /* Where the BROWSER allows this one website to send notifications. */
  get browserSettingsHelp() {
    const ua = navigator.userAgent;
    if (this.isIos) return this.systemSettingsHelp;
    if (/android/i.test(ua)) return 'Åpne Chrome, trykk ⋮ > Innstillinger > Innstillinger for nettsted > Varsler, og tillat denne siden. Er appen lagt til på Hjem-skjermen: hold inne appikonet > Info > Varsler.';
    if (this.browserName === 'Safari') return 'Åpne Safari > Innstillinger > Nettsteder > Varsler, og sett denne siden til Tillat.';
    if (this.browserName === 'Microsoft Edge') return 'Åpne ⋯ > Innstillinger > Informasjonskapsler og nettstedstillatelser > Varsler, og tillat denne siden.';
    if (this.browserName !== 'Google Chrome') return 'Åpne nettleserens innstillinger, finn tillatelser for nettsteder, velg Varsler og tillat denne siden.';
    return 'Åpne Chrome-menyen ⋮ > Innstillinger > Personvern og sikkerhet > Nettstedsinnstillinger > Varsler, og tillat denne siden (fjern den fra «Ikke tillatt å sende varsler»).';
  },
  /* What to tell the member, depending on what went wrong:
       'blocked'       the browser blocks this website
       'not-delivered' the test message never reached the browser
       'not-seen'      it reached the browser but the member did not see it, so the device hides it */
  helpFor(kind) {
    if (kind === 'blocked') return this.browserSettingsHelp;
    if (kind === 'not-seen') return this.systemSettingsHelp;
    const mobile = this.isIos || /android/i.test(navigator.userAgent);
    return 'Sjekk at du er på nett' + (mobile ? '' : ' og at ' + this.browserName + ' er åpen') + ', og prøv igjen. Hjelper ikke det: ' + this.systemSettingsHelp;
  },
  register() { return navigator.serviceWorker.register(APP_ROOT + 'sw.js') },
  async currentSubscription() {
    await this.register();
    const registration = await navigator.serviceWorker.ready;
    return registration.pushManager.getSubscription();
  },
  keyToBytes(base64url) {
    const text = atob((base64url + '='.repeat((4 - base64url.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(text, character => character.charCodeAt(0));
  },
  /* Asks permission (must run straight from a click), subscribes this device and tells the server. Returns 'on' or 'denied'. */
  async enable() {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return 'denied';
    await this.register();
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const { public_key } = await api.get('push-subscribe.php');
      subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: this.keyToBytes(public_key) });
    }
    await api.post('push-subscribe.php', { action: 'subscribe', subscription: subscription.toJSON() });
    return 'on';
  },
  async disable() {
    const subscription = await this.currentSubscription();
    if (!subscription) return;
    await api.post('push-subscribe.php', { action: 'unsubscribe', endpoint: subscription.endpoint });
    await subscription.unsubscribe();
  },
};

/* Keeps the service worker up to date on devices that already allowed notifications. */
window.addEventListener('load', () => {
  if (PUSH.supported && Notification.permission === 'granted' && !PUBLIC_PAGES.includes(PAGE_PATH)) PUSH.register().catch(() => {});
});

/* Before Alpine reads the page: fill in pieces and admin forms, then add header, menus and notices. */
document.addEventListener('alpine:init', () => {
  insertPieces();
  prepareAdminMarkup();
  buildLayout();
});
