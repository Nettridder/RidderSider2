/* Songs: song list, knowledge colours, starting notes, the note player, and the Noter / Note Admin pages. */

/* ==================== Shared: pitch player ==================== */

function noteFrequency(note) {
  const match = /^([A-G])([♭b♯#]?)(\d)$/.exec(note);
  if (!match) return 220;
  const semitone = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[match[1]] + (match[2] === '♭' || match[2] === 'b' ? -1 : match[2] ? 1 : 0);
  const midiNumber = 12 * (Number(match[3]) + 1) + semitone;
  return 440 * Math.pow(2, (midiNumber - 69) / 12);
}

/* Plays pitch-pipe tones. `notes` is a list like ['E4', 'C4'], `gap` the seconds between tones in a sequence. */
function pitchPlayer() {
  const NOTE_LENGTH_SECONDS = 1.1;
  return {
    playingSongId: null,
    playingNoteIndex: null,
    scheduledOscillators: [],
    scheduledTimers: [],
    noteParts(note) { return { letter: note[0], accidental: note.slice(1, -1), octave: note.slice(-1) } },
    stopNotes() {
      this.scheduledOscillators.forEach(oscillator => { try { oscillator.stop(); } catch (error) { /* already stopped */ } });
      this.scheduledTimers.forEach(clearTimeout);
      this.scheduledOscillators = []; this.scheduledTimers = [];
      this.playingSongId = null; this.playingNoteIndex = null;
    },
    playSequence(songId, notes, indexes, gap = 0.8) {
      this.stopNotes();
      try {
        this.audioContext = this.audioContext || new (window.AudioContext || window.webkitAudioContext)();
        if (this.audioContext.state === 'suspended') this.audioContext.resume();
        const startTime = this.audioContext.currentTime + 0.03;
        indexes.forEach((noteIndex, position) => {
          const time = startTime + position * gap;
          const oscillator = this.audioContext.createOscillator(), volume = this.audioContext.createGain();
          oscillator.type = 'triangle';
          oscillator.frequency.value = noteFrequency(notes[noteIndex]);
          volume.gain.setValueAtTime(0, time);
          volume.gain.linearRampToValueAtTime(0.25, time + 0.04);
          volume.gain.exponentialRampToValueAtTime(0.001, time + NOTE_LENGTH_SECONDS);
          oscillator.connect(volume).connect(this.audioContext.destination);
          oscillator.start(time); oscillator.stop(time + NOTE_LENGTH_SECONDS + 0.05);
          this.scheduledOscillators.push(oscillator);
        });
      } catch (error) { /* no audio available: still show the playing state */ }
      this.playingSongId = songId; this.playingNoteIndex = indexes[0];
      indexes.forEach((noteIndex, position) => {
        if (position) this.scheduledTimers.push(setTimeout(() => { this.playingNoteIndex = noteIndex; }, position * gap * 1000));
      });
      this.scheduledTimers.push(setTimeout(() => { this.playingSongId = null; this.playingNoteIndex = null; }, ((indexes.length - 1) * gap + NOTE_LENGTH_SECONDS) * 1000));
    },
    playNotes(songId, notes, gap) { this.playSequence(songId, notes, notes.map((note, index) => index), gap); },
    playNote(songId, notes, index) { this.playSequence(songId, notes, [index]); },
    isPlayingNote(songId, index) { return this.playingSongId === songId && this.playingNoteIndex === index },
  };
}

/* ==================== Shared: song list (used by Sanger, Favoritter and Repertoar; the page provides `songs` and `emptySongListText`) ==================== */

/* `list` = the name of the song array on the page. `starred` = favorites get a star and the empty text shows.
   The song the playlist player is on is marked (is-playing). */
const songListMarkup = (list, starred) => `
<ul class="list song-list">
  <template x-for="song in ${list}" :key="song.id">
    <li class="list__row song-list__row" :class="$store.player && $store.player.mode && $store.player.songId === song.id && 'is-playing'">
      <span class="knowledge-dot" :class="'knowledge-dot--' + knowledgeLevel($store.app.knowledgeOf(song.id)).key"
            :title="knowledgeLevel($store.app.knowledgeOf(song.id)).label" role="img" :aria-label="knowledgeLevel($store.app.knowledgeOf(song.id)).label"></span>
      <a class="song-list__link" :href="pageHref('noter/sang') + '?id=' + song.id">
        <span class="list__title">
          <span x-text="song.name"></span>
          ${starred ? '<svg class="song-list__favorite" x-show="$store.app.isFavorite(song.id)" aria-label="Favoritt"><use href="#icon-star-fill"/></svg>' : ''}
        </span>
        <span class="list__meta">
          <span x-text="$store.app.songGenreNames(song.id)"></span>
          <span class="song-list__media">
            <svg x-show="song.sheet_file" aria-label="Noter"><use href="#icon-sheet"/></svg>
            <svg x-show="$store.app.songAudioFiles(song.id).length" aria-label="Lydfiler"><use href="#icon-audio"/></svg>
            <svg x-show="song.choreography_url" aria-label="Video"><use href="#icon-video"/></svg>
          </span>
        </span>
      </a>
      <span class="badge badge--muted" x-show="song.is_secret">Hemmelig</span>
    </li>
  </template>
</ul>${starred ? '<p class="empty-state" x-show="!songs.length" x-text="emptySongListText"></p>' : ''}`;
registerPiece('song-list', songListMarkup('songs', true));

/* ==================== Sanger (noter/sanger) ==================== */

function songLibraryPage() {
  return {
    search: '',
    knowledgeFilter: null,
    genreFilter: 0,
    get app() { return this.$store.app },
    /* "Spill alle" plays every song you can see, A–Å, whatever the search and filters show. */
    playlist: { type: 'all', id: null, name: 'Alle sanger' },
    countWithKnowledge(level) { return this.app.visibleSongs.filter(song => this.app.knowledgeOf(song.id) === level).length },
    emptySongListText: 'Ingen sanger passer. Prøv et kortere søk eller en annen farge.',
    get songs() {
      const query = this.search.trim().toLowerCase();
      return this.app.visibleSongs.filter(song =>
        (!query || (song.name + ' ' + this.app.songGenreNames(song.id)).toLowerCase().includes(query)) &&
        (this.knowledgeFilter === null || this.app.knowledgeOf(song.id) === this.knowledgeFilter) &&
        (!this.genreFilter || this.app.songGenreIds(song.id).includes(this.genreFilter)));
    },
    knowledgeLevel,
  };
}

/* ==================== Favoritter (noter/favoritter) ==================== */

function favoritesPage() {
  return {
    get app() { return this.$store.app },
    emptySongListText: 'Ingen favoritter ennå. Trykk på stjernen på en sang for å legge den til her.',
    get songs() { return this.app.favoriteSongs },   // A–Å
    playlist: { type: 'favorites', id: null, name: 'Favoritter' },
  };
}

/* ==================== Repertoar (noter/repertoar) ==================== */

function repertoirePage() {
  return {
    get app() { return this.$store.app },
    get selectedId() { return Number(new URLSearchParams(location.search).get('id')) },
    get repertoire() {
      const repertoires = this.app.visibleRepertoires;
      return repertoires.find(repertoire => repertoire.id === this.selectedId) || repertoires[0] || null;
    },
    emptySongListText: 'Repertoaret er tomt ennå.',
    get songs() { return this.repertoire ? this.app.repertoireSongIds(this.repertoire.id).map(id => this.app.song(id)).filter(Boolean) : [] },
    /* "Spill alle" plays the repertoire in concert order. */
    get playlist() { return this.repertoire ? { type: 'repertoire', id: this.repertoire.id, name: this.repertoire.name } : null },
    init() {
      this.$watch('repertoire', () => this.showRepertoireTitle());
      this.showRepertoireTitle();
    },
    /* The list of repertoires is in the Noter sub menu (see repertoireItems in global.js). */
    showRepertoireTitle() {
      if (this.repertoire) document.title = `${this.repertoire.name} – Mannskoret Arme Riddere`;
    },
  };
}

/* ==================== Sang (noter/sang) ==================== */

/* pdf.js is loaded the first time notes are shown, so the song page also works when it is opened without a page load
   (soft navigation, see global.js). */
const PDFJS_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
const loadedScripts = {};
function loadScriptOnce(src) {
  loadedScripts[src] = loadedScripts[src] || new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement('script'), { src, onload: resolve });
    script.onerror = () => { delete loadedScripts[src]; reject(new Error('Kunne ikke laste ' + src)); };
    document.head.append(script);
  });
  return loadedScripts[src];
}

/* The song page has two players:
   - The main one (play, voice, tempo at the top) is the playlist player in js/player.js: play here plays this song
     once ("one song" mode). While the player is on this song, from a list or not, this page shows it.
   - Stemmefiler: several voices at once, in sync, through Web Audio. Starting one stops the other. */
function songPage() {
  const SYNC_TOLERANCE_SECONDS = 0.12;
  const audioByTrackId = new Map();
  const gainByTrackId = new Map();
  let audioContext = null;
  let onPageHide = null, onPlayerStart = null;
  /* marker drawing: blue, a fixed thin line (as a fraction of the page width) so every note is small and neat */
  const INK_COLOR = '#1f4fff', INK_WIDTH = 0.0032, INK_MIN_STEP = 0.0012, INK_ERASER_RADIUS = 0.014;
  let inkStrokes = [], inkCanvases = [], inkSaveTimer = null, inkHistory = [];

  return {
    ...pitchPlayer(),
    songId: Number(new URLSearchParams(location.search).get('id')),
    tracks: [],
    selectedTrack: null,     // the sound file playing; the first in Note Admin's order by default
    chosenIds: [],           // ticked boxes in the Stemmefiler tab
    groupIds: null,          // ids playing together after "Spill valgte" / "Spill alle"; null = just selectedTrack
    showVoiceMenu: false,
    showSpeedMenu: false,
    marker: false,           // drawing mode is on: the overlay shows the drawing tools, and the player is closed
    eraser: false,           // in drawing mode: erase lines instead of drawing
    strokeCount: 0,          // how many lines are drawn, for the delete button
    historyCount: 0,         // how many steps can be undone
    SPEED_OPTIONS: [0.5, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 2],
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    speed: 1,
    activeTab: 'sheet',
    playerOpen: localStorage.getItem('playerOpen') === 'true',

    get app() { return this.$store.app },
    get player() { return this.$store.player },
    get song() { const song = this.app.song(this.songId); return this.app.canSeeSong(song) ? song : null },
    /* The main player shows the playlist player while it is on this song (not in Stemmefiler mode). */
    get followsPlayer() { return !this.groupIds && !!this.player.mode && this.player.songId === this.songId },
    get shownTrack() { return (this.followsPlayer && this.player.track && this.tracks.find(track => track.id === this.player.track.id)) || this.selectedTrack },
    get shownPlaying() { return this.followsPlayer ? this.player.playing : this.isPlaying },
    get shownTime() { return this.followsPlayer ? this.player.position : this.currentTime },
    get shownDuration() { return this.followsPlayer ? this.player.duration || this.duration : this.duration },
    /* Playing from a list: the step buttons skip songs. Otherwise they jump 10 seconds. */
    get stepsSkipSongs() { return this.followsPlayer && this.player.mode === 'playlist' },
    get startNotes() { return this.app.songStartNotes(this.songId) },
    get noteGap() { return this.app.songNoteGap(this.songId) },
    get playingTracks() {
      if (this.groupIds) return this.tracks.filter(track => this.groupIds.includes(track.id));
      return this.selectedTrack ? [this.selectedTrack] : [];
    },
    get leadAudio() { return this.playingTracks.length ? audioByTrackId.get(this.playingTracks[0].id) : null },
    get sheetUrl() { return this.song ? songFileUrl('sheet', this.song.sheet_file) : '' },
    get youtubeId() { const match = /(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{6,})/.exec((this.song && this.song.choreography_url) || ''); return match ? match[1] : '' },
    get videoFileUrl() { const url = this.song && this.song.choreography_url; return url && !/^https?:/.test(url) ? songFileUrl('video', url) : '' },
    get tabs() {
      return [
        { key: 'sheet', label: 'Noter' },
        { key: 'video', label: 'Video' },
        { key: 'lyrics', label: 'Tekst' },
        ...(this.tracks.length ? [{ key: 'voices', label: 'Stemmefiler' }] : []),
      ];
    },

    init() {
      if (!this.song) return;
      document.title = `${this.song.name} – Mannskoret Arme Riddere`;
      this.tracks = this.app.songAudioFiles(this.song.id).map(file => ({
        id: file.id, song_id: file.song_id, name: file.name, kind: file.kind || 'voice', file: file.file, url: songFileUrl('audio', file.file),
        downloadName: `${this.song.name} – ${voiceLabel(file)}.${(/\.(\w{2,5})$/.exec(file.file) || [])[1] || 'mp3'}`,   // name the saved file gets
      }));
      // The same voice the playlist player would pick: the starred one, the one picked last, the voice group, Mix, the top one.
      this.selectedTrack = playerRules.pickTrack(this.tracks, this.player.wantedVoice, this.app.favoriteVoice(this.song.id));
      this.speed = this.player.rate;
      if (!this.sheetUrl && this.song.choreography_url) this.activeTab = 'video';
      else if (!this.sheetUrl && this.song.lyrics) this.activeTab = 'lyrics';
      this.tracks.forEach(track => {
        const audio = new Audio();
        audio.preload = 'metadata';
        audio.src = track.url;
        audio.addEventListener('loadedmetadata', () => { if (audio === this.leadAudio || !this.duration) this.duration = audio.duration; });
        audio.addEventListener('timeupdate', () => { if (audio === this.leadAudio) this.onLeadTimeUpdate(audio); });
        audio.addEventListener('ended', () => { if (audio === this.leadAudio) this.onEnded(); });
        audioByTrackId.set(track.id, audio);
      });
      onPageHide = () => {
        this.pause();
        if (inkSaveTimer) navigator.sendBeacon(API_URL + 'drawing.php', new Blob([JSON.stringify({ song_id: this.song.id, strokes: inkStrokes })], { type: 'application/json' }));   // a drawing not saved yet
      };
      onPlayerStart = () => { if (this.groupIds) { this.pause(); this.groupIds = null; this.applyAudible(); } };
      window.addEventListener('pagehide', onPageHide);
      window.addEventListener('player-start', onPlayerStart);
      this.$watch('chosenIds', () => this.applyAudible());
      if (this.sheetUrl) this.renderPdf(this.sheetUrl);
    },
    /* Leaving the page without a page load (soft navigation): stop the Stemmefiler player and save the drawing.
       The main player (js/player.js) keeps playing. */
    destroy() {
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('player-start', onPlayerStart);
      this.pause();
      this.stopNotes();
      audioByTrackId.forEach(audio => { audio.removeAttribute('src'); audio.load(); });
      audioByTrackId.clear();
      gainByTrackId.clear();
      if (audioContext) audioContext.close().catch(() => {});
      audioContext = null;
      if (inkSaveTimer) this.saveDrawing();
    },

    async renderPdf(url) {
      await this.$nextTick();   // #sheet-pages is inside an x-if that Alpine draws just after start
      const container = document.getElementById('sheet-pages');
      if (!container) return;
      let pdf;
      try {
        await loadScriptOnce(PDFJS_URL);
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        pdf = await pdfjsLib.getDocument(url).promise;
      } catch (error) {
        container.innerHTML = '<p class="empty-state">Fant ikke notefilen. Si fra til Note Admin.</p>';
        this.$store.ui.notify('Fant ikke notefilen.', 'Si fra til Note Admin.');
        return;
      }
      container.innerHTML = '';
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        const viewport = page.getViewport({ scale: 2 });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvasContext: context, viewport }).promise;
        canvas.className = 'sheet-page';
        // each page gets a see-through canvas on top for the marker drawing
        const wrap = document.createElement('div');
        wrap.className = 'sheet-page-wrap';
        const ink = document.createElement('canvas');
        ink.className = 'sheet-ink';
        ink.width = canvas.width;
        ink.height = canvas.height;
        wrap.append(canvas, ink);
        container.appendChild(wrap);
        this.attachInk(ink, i - 1);
        inkCanvases.push(ink);
      }
      this.loadDrawing();
    },

    /* ---------- marker drawing (experimental) ----------
       The drawing is saved on the server per member and song (api/drawing.php), so it is the same on every device
       the member signs in on and nobody else sees it. Points are saved as fractions of the page width, so it fits any
       screen size. With the marker on: one finger (or the mouse) draws; a second finger scrolls the page instead. */
    attachInk(canvas, pageIndex) {
      const pointers = new Map();   // finger or mouse id -> last position
      let stroke = null;            // the line being drawn
      let gesture = null;           // the eraser gesture in progress: { snapshot: history saved, changed: something was erased }
      const toFraction = event => {
        const rect = canvas.getBoundingClientRect();
        return [(event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.width];   // y is also divided by the width
      };
      const drawSegment = (from, to) => {
        const context = canvas.getContext('2d');
        context.strokeStyle = INK_COLOR; context.lineWidth = INK_WIDTH * canvas.width; context.lineCap = 'round'; context.lineJoin = 'round';
        context.beginPath(); context.moveTo(from[0] * canvas.width, from[1] * canvas.width); context.lineTo(to[0] * canvas.width, to[1] * canvas.width); context.stroke();
      };
      canvas.addEventListener('pointerdown', event => {
        if (!this.marker || (event.pointerType === 'mouse' && event.button !== 0)) return;
        event.preventDefault();
        canvas.setPointerCapture(event.pointerId);
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (pointers.size === 1) {
          if (this.eraser) { gesture = { snapshot: false, changed: false }; this.eraseAt(pageIndex, toFraction(event), gesture); return; }
          stroke = { p: pageIndex, pts: toFraction(event) };
          drawSegment(stroke.pts, stroke.pts);   // a dot
        } else if (stroke) {   // a second finger: this is a scroll, not a drawing; remove what was drawn so far
          stroke = null;
          this.redrawInk();
        }
      });
      canvas.addEventListener('pointermove', event => {
        const last = pointers.get(event.pointerId);
        if (!last) return;
        if (pointers.size >= 2) {   // two fingers: scroll the page by the average movement of the fingers
          window.scrollBy((last.x - event.clientX) / pointers.size, (last.y - event.clientY) / pointers.size);
        } else if (gesture) {
          this.eraseAt(pageIndex, toFraction(event), gesture);
        } else if (stroke) {
          const point = toFraction(event), n = stroke.pts.length;
          if (Math.hypot(point[0] - stroke.pts[n - 2], point[1] - stroke.pts[n - 1]) >= INK_MIN_STEP) {
            drawSegment([stroke.pts[n - 2], stroke.pts[n - 1]], point);
            stroke.pts.push(...point);
          }
        }
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      });
      const finish = event => {
        if (!pointers.delete(event.pointerId)) return;
        if (stroke && pointers.size === 0) {
          if (stroke.pts.length === 2) stroke.pts.push(stroke.pts[0], stroke.pts[1]);   // a single tap is a dot
          this.pushHistory();
          inkStrokes = [...inkStrokes, { p: stroke.p, pts: stroke.pts.map(number => Math.round(number * 10000) / 10000) }];
          this.strokeCount = inkStrokes.length;
          this.scheduleInkSave();
        }
        if (gesture && gesture.changed) this.scheduleInkSave();
        if (pointers.size === 0) gesture = null;
        stroke = null;
      };
      canvas.addEventListener('pointerup', finish);
      canvas.addEventListener('pointercancel', finish);
    },
    redrawInk() {
      inkCanvases.forEach((canvas, pageIndex) => {
        const context = canvas.getContext('2d');
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.strokeStyle = INK_COLOR; context.lineWidth = INK_WIDTH * canvas.width; context.lineCap = 'round'; context.lineJoin = 'round';
        inkStrokes.filter(stroke => stroke.p === pageIndex).forEach(stroke => {
          context.beginPath();
          for (let i = 0; i < stroke.pts.length; i += 2) {
            const x = stroke.pts[i] * canvas.width, y = stroke.pts[i + 1] * canvas.width;
            i ? context.lineTo(x, y) : context.moveTo(x, y);
          }
          context.stroke();
        });
      });
    },
    async loadDrawing() {
      try {
        const result = await api.get('drawing.php?song_id=' + this.song.id);
        inkStrokes = Array.isArray(result.strokes) ? result.strokes : [];
        inkHistory = [];
        this.historyCount = 0;
        this.strokeCount = inkStrokes.length;
        this.redrawInk();
      } catch (error) { /* no drawing available: the notes still work */ }
    },
    scheduleInkSave() {
      clearTimeout(inkSaveTimer);
      inkSaveTimer = setTimeout(() => this.saveDrawing(), 700);
    },
    async saveDrawing() {
      clearTimeout(inkSaveTimer);
      inkSaveTimer = null;
      try { await api.post('drawing.php', { song_id: this.song.id, strokes: inkStrokes }); }
      catch (error) { this.$store.ui.notify('Tegningen ble ikke lagret.', error.message); }
    },
    /* Undo: every change (a line, an erase, delete all) first saves how the drawing looked, so each can be taken back. */
    pushHistory() {
      inkHistory.push(inkStrokes);
      if (inkHistory.length > 60) inkHistory.shift();
      this.historyCount = inkHistory.length;
    },
    undoInk() {
      if (!inkHistory.length) return;
      inkStrokes = inkHistory.pop();
      this.historyCount = inkHistory.length;
      this.strokeCount = inkStrokes.length;
      this.redrawInk();
      this.scheduleInkSave();
    },
    clearInk() {
      if (!inkStrokes.length || !confirm('Slette hele tegningen din på denne sangen?')) return;
      this.pushHistory();
      inkStrokes = [];
      this.strokeCount = 0;
      this.redrawInk();
      this.scheduleInkSave();
    },
    /* Eraser: removes every line on this page that passes close to the point. */
    eraseAt(pageIndex, point, gesture) {
      const near = stroke => {
        if (stroke.p !== pageIndex) return false;
        for (let i = 0; i + 3 < stroke.pts.length + 2; i += 2) {
          const ax = stroke.pts[i], ay = stroke.pts[i + 1];
          const bx = stroke.pts[i + 2] ?? ax, by = stroke.pts[i + 3] ?? ay;
          const dx = bx - ax, dy = by - ay, length = dx * dx + dy * dy;
          const t = length ? Math.max(0, Math.min(1, ((point[0] - ax) * dx + (point[1] - ay) * dy) / length)) : 0;
          if (Math.hypot(point[0] - (ax + t * dx), point[1] - (ay + t * dy)) < INK_ERASER_RADIUS) return true;
        }
        return false;
      };
      const kept = inkStrokes.filter(stroke => !near(stroke));
      if (kept.length === inkStrokes.length) return;
      if (!gesture.snapshot) { this.pushHistory(); gesture.snapshot = true; }
      inkStrokes = kept;
      gesture.changed = true;
      this.strokeCount = inkStrokes.length;
      this.redrawInk();
    },

    connectAudioGraph() {
      if (audioContext) return;
      try {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
        audioByTrackId.forEach((audio, trackId) => {
          const gain = audioContext.createGain();
          audioContext.createMediaElementSource(audio).connect(gain).connect(audioContext.destination);
          gainByTrackId.set(trackId, gain);
        });
      } catch (error) { audioContext = null; }
    },
    applySpeed() { audioByTrackId.forEach(audio => { audio.playbackRate = this.speed; }); },
    setSpeed(speed) { this.speed = speed; this.applySpeed(); this.player.setRate(speed); this.showSpeedMenu = false; },

    /* ---------- the main player ---------- */
    /* Play / pause. Stemmefiler mode: its own player. The player on this song: pause or go on (a list keeps going).
       Otherwise: play this song once, in the chosen voice, from where the timeline is. */
    togglePlay() {
      if (this.groupIds) { this.isPlaying ? this.pause() : this.play(); return; }
      if (this.followsPlayer) { this.player.toggle(); return; }
      if (!this.selectedTrack) return;
      const from = this.currentTime;
      this.player.setRate(this.speed);
      this.player.playSong(this.songId, this.selectedTrack);
      if (from > 0) this.player.seek(from);
    },
    seekTo(seconds) {
      if (this.followsPlayer) { this.player.seek(seconds); return; }
      this.currentTime = Math.max(0, Math.min(seconds, this.duration || seconds));
      this.playingTracks.forEach(track => { audioByTrackId.get(track.id).currentTime = this.currentTime; });
    },
    seekBy(seconds) { this.seekTo(this.currentTime + seconds) },
    /* The buttons left and right of play: skip songs when playing a list, else 10 seconds back / forward. */
    stepBack() { this.followsPlayer ? this.player.prev() : this.seekBy(-PLAYER.seekStepSeconds) },
    stepForward() { this.followsPlayer ? this.player.next() : this.seekBy(PLAYER.seekStepSeconds) },

    /* ---------- Stemmefiler (several voices at once) ---------- */
    async play() {
      this.connectAudioGraph();
      if (audioContext && audioContext.state === 'suspended') await audioContext.resume();
      this.applySpeed();
      this.applyAudible();
      const audios = this.playingTracks.map(track => audioByTrackId.get(track.id));
      audios.forEach(audio => { audio.currentTime = Math.min(this.currentTime, audio.duration || this.currentTime); });
      this.isPlaying = true;
      try { await Promise.all(audios.map(audio => audio.play())); }
      catch (error) { this.isPlaying = false; this.$store.ui.notify('Kunne ikke spille av lyden.', 'Sjekk at lyden er på, og prøv igjen.'); }
    },
    pause() {
      audioByTrackId.forEach(audio => audio.pause());
      this.isPlaying = false;
    },
    /* Keeps the voice button's text as big as the button allows: starts at the normal size and shrinks until it fits.
       The extra arguments are only there so this re-runs when the shown voice changes. */
    fitVoiceLabel(label, groupIds, selectedTrack) {
      this.$nextTick(() => {
        label.style.fontSize = '';
        const button = label.parentElement;
        const available = button.clientWidth - parseFloat(getComputedStyle(button).paddingLeft) - parseFloat(getComputedStyle(button).paddingRight);
        let size = parseFloat(getComputedStyle(label).fontSize);
        while (label.scrollWidth > available && size > 8) { size -= 0.5; label.style.fontSize = size + 'px'; }
      });
    },
    toggleVoiceMenu() { this.showVoiceMenu = !this.showVoiceMenu; },
    /* The member picks a voice: the player remembers it for the next songs, and switches to it where it is when it
       plays this song. From Stemmefiler mode while it plays: this voice alone goes on from the same place. */
    selectTrack(track) {
      const groupWasPlaying = this.groupIds && this.isPlaying, from = this.currentTime;
      if (this.groupIds) { this.pause(); this.groupIds = null; this.applyAudible(); }
      this.selectedTrack = track;
      if (this.leadAudio && this.leadAudio.duration) this.duration = this.leadAudio.duration;
      this.player.chooseVoice(track);
      if (groupWasPlaying) {
        this.player.setRate(this.speed);
        this.player.playSong(this.songId, track);
        this.player.seek(from);
      }
    },
    /* Stemmefiler tab: every file plays in sync, and the ticked ones are heard (all of them when none is ticked).
       Ticking and unticking while it plays turns a voice up or down at once, so nothing restarts. */
    playChosen() {
      if (this.groupIds && this.isPlaying) { this.pause(); return; }
      if (this.player.mode) this.player.stop();   // one player at a time
      this.pause();
      this.groupIds = this.tracks.map(track => track.id);
      if (this.leadAudio && this.leadAudio.duration) this.duration = this.leadAudio.duration;
      this.play();
    },
    /* Sets the volume of every file: 1 for the ones to hear, 0 for the rest. Outside the Stemmefiler mode all are 1. */
    applyAudible() {
      const heard = !this.groupIds ? null : this.chosenIds.length ? this.chosenIds.map(Number) : this.groupIds;
      this.tracks.forEach(track => {
        const audible = !heard || heard.includes(track.id);
        const gain = gainByTrackId.get(track.id);
        if (gain) gain.gain.value = audible ? 1 : 0;
        audioByTrackId.get(track.id).muted = !gain && !audible;   // fallback when the audio graph is not available
      });
    },
    playStartTones() { this.playNotes(this.song.id, this.startNotes, this.noteGap) },
    onLeadTimeUpdate(lead) {
      this.currentTime = lead.currentTime;
      if (!this.isPlaying) return;
      this.playingTracks.forEach(track => {
        const audio = audioByTrackId.get(track.id);
        if (audio !== lead && !audio.ended && Math.abs(audio.currentTime - lead.currentTime) > SYNC_TOLERANCE_SECONDS) audio.currentTime = lead.currentTime;
      });
    },
    onEnded() {
      this.pause();
      this.currentTime = 0;
    },
    togglePlayer() { this.playerOpen = !this.playerOpen; localStorage.setItem('playerOpen', this.playerOpen); },
  };
}

/* ==================== Øvingsplan (noter/ovingsplan) ==================== */

function practicePlanPage() {
  return {
    get app() { return this.$store.app },
    startTime(plan) {
      const eventsThatDay = this.app.calendarEvents.filter(event => event.dateKey === plan.date && event.time && event.summary !== 'Styremøte');
      const rehearsal = eventsThatDay.find(event => event.summary === 'Øving') || eventsThatDay[0];
      return rehearsal ? rehearsal.time : '';
    },
    get upcomingPlans() {
      const today = format.dateKey(this.app.today);
      return this.app.db.practice_plans.filter(plan => plan.date >= today).sort((a, b) => a.date.localeCompare(b.date));
    },
  };
}

/* ==================== Toneangiver (noter/toneangiver) ==================== */

function pitchPipePage() {
  return {
    ...pitchPlayer(),
    search: '',
    get app() { return this.$store.app },
    get songs() {
      const query = this.search.trim().toLowerCase();
      return this.app.visibleSongs.filter(song => this.app.songStartNotes(song.id).length && (!query || song.name.toLowerCase().includes(query)));
    },
    playSong(song) { this.playNotes(song.id, this.app.songStartNotes(song.id), this.app.songNoteGap(song.id)) },
    playOne(song, index) { this.playNote(song.id, this.app.songStartNotes(song.id), index) },
  };
}

/* ==================== Note Admin: Sanger (noter/admin/sanger) ==================== */

const emptySongForm = () => ({
  id: null, name: '', genreIds: [], isSecret: false, lyrics: '', choreographyUrl: '',
  sheetFile: '', pitchNotes: '', pitchGap: '0.8', files: [], showErrors: false,
});

let previewAudio = null;   // the sound file playing in the song editor, if any (kept out of Alpine's reactivity)

function adminSongsPage() {
  return withAdminTools({
    ...pitchPlayer(),
    editedSong: emptySongForm(),
    newGenreName: '',
    genreError: '',
    renamingGenreId: null,
    renamingGenreName: '',
    renameError: '',
    previewRowKey: null,
    // Closing the editor any way (Lukk, Escape, backdrop, save, delete) stops the sound preview.
    init() { this.$watch('drawerOpen', open => { if (!open) this.stopSoundPreview(); }) },
    destroy() { this.stopSoundPreview() },
    get sortedGenres() { return [...this.db.genres].sort((a, b) => a.sort_order - b.sort_order) },
    get filteredSongs() {
      return [...this.db.songs].sort((a, b) => a.name.localeCompare(b.name, 'nb'))
        .filter(song => this.matchesSearch(song.name, this.app.songGenreNames(song.id)));
    },
    fileSummary(songId) {
      const song = this.app.song(songId), sounds = this.app.songAudioFiles(songId).length;
      const parts = [sounds && `Lyd ${sounds}`, song.sheet_file && 'Noter', this.app.songStartNotes(songId).length && 'Toner'].filter(Boolean);
      return parts.length ? parts.join(' · ') : 'Ingen filer';
    },
    songCountForGenre(genreId) { return this.db.song_genres.filter(link => link.genre_id === genreId).length },

    /* ---------- the song editor (same drawer for a new song and for editing) ---------- */
    get isNewSong() { return !this.editedSong.id },
    songFormFromRow(song) {
      return {
        id: song.id, name: song.name, genreIds: this.app.songGenreIds(song.id), isSecret: song.is_secret,
        lyrics: song.lyrics || '', choreographyUrl: song.choreography_url || '', sheetFile: song.sheet_file || '',
        pitchNotes: song.pitch_notes || '', pitchGap: String((song.pitch_gap_ms || 800) / 1000), showErrors: false,
        files: this.app.songFiles(song.id).map(file => ({ rowKey: ++this.rowKey, id: file.id, name: file.name, kind: file.kind || 'voice', file: file.file })),
      };
    },
    /* "Legg til sang": opens the editor empty. Nothing is saved until "Legg til sang" in the editor is pressed. */
    newSong(event) {
      this.editedSong = emptySongForm();
      this.openDrawer('Ny sang', '', event);
    },
    editSong(song, event) {
      this.editedSong = this.songFormFromRow(song);
      this.openDrawer('Rediger sang', song.name, event);
    },

    /* Only the file name is stored; the file itself goes in storage/songs/pdf/ or storage/songs/melody/. */
    pickFileName(event) { const file = event.target.files[0]; event.target.value = ''; return file ? file : null },
    async pickSheet(event, form) {
      const file = this.pickFileName(event);
      if (!file) return;
      try {
        const result = await this.$store.app.upload('songpdf', file);
        form.sheetFile = result.fileName;
      } catch (error) {
        this.$store.ui.fail(error);
      }
    },
    /* "Velg fil" on a row. Several files picked: the first fills this row, and each of the others gets a new row
       right below, exactly as if "Legg til lydfil" had been pressed for each one. Uploaded one after another. */
    async pickSound(row, event, form) {
      const files = [...event.target.files];
      event.target.value = '';
      if (!files.length) return;
      await this.fillSoundRow(row, files[0]);
      for (const file of files.slice(1)) {
        const newRow = { rowKey: ++this.rowKey, id: null, name: '', kind: 'voice', file: '' };
        form.files.splice(form.files.indexOf(row) + 1, 0, newRow);
        row = newRow;
        await this.fillSoundRow(newRow, file);
      }
    },
    async fillSoundRow(row, file) {
      this.stopSoundPreview(row);
      try {
        const result = await this.$store.app.upload('songaudio', file);
        row.file = result.fileName;
        // A new row gets its voice from the file name when it has one ("Bromance_2tenor_MIDI.mp3" -> 2.Tenor, MIDI).
        if (!row.name.trim()) {
          const guess = guessVoiceFromFileName(file.name);
          row.name = guess.name || file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
          row.kind = guess.kind;
        }
      } catch (error) {
        this.$store.ui.fail(error);
      }
    },
    /* Listen to a sound file before saving: plays once from the start; a second click stops it. */
    toggleSoundPreview(row) {
      if (this.previewRowKey === row.rowKey) { this.stopSoundPreview(); return; }
      this.stopSoundPreview();
      const fileName = row.file.trim(), audio = new Audio(songFileUrl('audio', fileName));
      const failed = () => {
        if (previewAudio !== audio) return;
        this.stopSoundPreview();
        this.$store.ui.notify(`Fant ikke lydfilen «${fileName}».`);
      };
      audio.addEventListener('ended', () => { if (previewAudio === audio) this.stopSoundPreview(); });
      audio.addEventListener('error', failed);
      previewAudio = audio;
      this.previewRowKey = row.rowKey;
      audio.play().catch(error => { if (error.name !== 'AbortError') failed(); });
    },
    stopSoundPreview(row) {
      if (row && this.previewRowKey !== row.rowKey) return;
      if (previewAudio) { previewAudio.pause(); previewAudio.removeAttribute('src'); previewAudio.load(); }
      previewAudio = null;
      this.previewRowKey = null;
    },
    removeSoundRow(index, form) { this.stopSoundPreview(form.files[index]); form.files.splice(index, 1); },
    addSoundRow(form) { form.files.push({ rowKey: ++this.rowKey, id: null, name: '', kind: 'voice', file: '' }) },
    moveSoundRow(index, step, form) {
      const target = index + step;
      if (target < 0 || target >= form.files.length) return;
      const [row] = form.files.splice(index, 1);
      form.files.splice(target, 0, row);
    },

    /* Pitch pipe: tones typed as "E4 C4 G3"; a wrong tone is shown in red and stops saving. */
    pitchTones(form) { return parseNotes(form.pitchNotes) },
    badTones(form) { return this.pitchTones(form).filter(note => !NOTE_PATTERN.test(note)) },
    pitchGapMs(form) { const seconds = Number(String(form.pitchGap).replace(',', '.')); return seconds > 0 && seconds <= 10 ? Math.round(seconds * 1000) : null },
    previewTones(form) { this.playNotes('preview', this.pitchTones(form).filter(note => NOTE_PATTERN.test(note)), (this.pitchGapMs(form) || 800) / 1000) },

    songProblems(form) {
      const problems = {};
      if (!form.name.trim()) problems.name = 'Skriv inn navnet på sangen.';
      if (this.badTones(form).length) problems.tones = 'Ukjent tone: ' + this.badTones(form).join(', ') + '. Skriv for eksempel E4, Bb3 eller F#4.';
      if (this.pitchTones(form).length && !this.pitchGapMs(form)) problems.gap = 'Skriv antall sekunder mellom tonene, for eksempel 0.8.';
      if (form.files.some(row => !row.file.trim())) problems.files = 'Hver lydfil trenger et filnavn. Velg fil eller fjern raden.';
      return problems;
    },
    isValidSong(form) {
      form.showErrors = true;
      if (Object.keys(this.songProblems(form)).length) { this.focusFirstInvalidField(); return false; }
      return true;
    },
    /* Saves the song with its genres and sound files (the sound files replace the old ones, in this order). */
    saveSongToServer(form) {
      const tones = this.pitchTones(form);
      return this.app.save('songs', form.id, {
        name: form.name.trim(), lyrics: form.lyrics || null, choreography_url: form.choreographyUrl.trim() || null,
        sheet_file: form.sheetFile.trim() || null, is_secret: form.isSecret,
        pitch_notes: tones.length ? tones.join(' ') : null, pitch_gap_ms: tones.length ? this.pitchGapMs(form) : null,
      }, {
        song_genres: form.genreIds.map(genreId => ({ genre_id: genreId })),
        song_voice_files: form.files.map((row, index) => ({
          name: row.name.trim() || row.file.trim().replace(/\.[^.]+$/, ''), kind: row.kind || 'voice', file: row.file.trim(), sort_order: index + 1,
        })),
      });
    },
    async saveSong() {
      const form = this.editedSong, isNew = this.isNewSong;
      if (!this.isValidSong(form)) return;
      let song;
      try { song = await this.saveSongToServer(form); } catch (error) { this.fail(error); return; }
      this.stopNotes();
      this.closeDrawer();
      this.notify(isNew ? `«${song.name}» er lagt til` + (song.is_secret ? ' som hemmelig.' : '.') : `Endringene i «${song.name}» er lagret.`);
    },
    /* "Slett sang" on a song that was never saved just closes the editor — nothing is created. */
    async deleteSong() {
      this.stopNotes();
      if (this.isNewSong) { this.closeDrawer(); return; }
      const songId = this.editedSong.id, name = this.app.song(songId).name;
      try { await this.app.remove('songs', songId); } catch (error) { this.fail(error); return; }
      // The database removed the linked rows too (ON DELETE CASCADE); do the same in the store.
      ['song_genres', 'song_voice_files', 'repertoire_songs', 'member_songs'].forEach(table => { this.db[table] = this.db[table].filter(row => row.song_id !== songId); });
      this.closeDrawer(false);
      this.notify(`«${name}» er slettet.`);
    },
    genreNameProblem(name, exceptId) {
      if (!name.trim()) return 'Skriv inn et navn på sjangeren.';
      if (this.db.genres.some(genre => genre.id !== exceptId && genre.name.toLowerCase() === name.trim().toLowerCase())) return 'Den sjangeren finnes allerede.';
      return '';
    },
    async addGenre() {
      this.genreError = this.genreNameProblem(this.newGenreName);
      if (this.genreError) { this.focusFirstInvalidField(); return; }
      const name = this.newGenreName.trim();
      try {
        await this.app.save('genres', null, { name, sort_order: Math.max(0, ...this.db.genres.map(genre => genre.sort_order)) + 1 });
      } catch (error) { this.fail(error); return; }
      this.newGenreName = '';
      this.notify(`Sjangeren «${name}» er lagt til.`);
    },
    startRenamingGenre(genre) { this.renamingGenreId = genre.id; this.renamingGenreName = genre.name; this.renameError = ''; this.confirmingDeleteId = null; },
    async saveGenreName(genre) {
      this.renameError = this.genreNameProblem(this.renamingGenreName, genre.id);
      if (this.renameError) return;
      try { await this.app.save('genres', genre.id, { name: this.renamingGenreName.trim() }); } catch (error) { this.fail(error); return; }
      this.renamingGenreId = null;
      this.notify(`Sjangeren heter nå «${genre.name}».`);
    },
    async deleteGenre(genre) {
      try { await this.app.remove('genres', genre.id); } catch (error) { this.fail(error); return; }
      this.db.song_genres = this.db.song_genres.filter(link => link.genre_id !== genre.id);
      this.confirmingDeleteId = null;
      this.notify(`Sjangeren «${genre.name}» er slettet.`);
    },
  });
}

/* ==================== Note Admin: Repertoar (noter/admin/repertoar) ==================== */

function adminRepertoiresPage() {
  return withAdminTools({
    newRepertoire: { name: '', isVisible: false, hiddenForFormer: true, showErrors: false },
    editedRepertoire: { id: null, name: '', isVisible: false, hiddenForFormer: true, songIds: [], showErrors: false },
    songSearch: '',
    /* Search to add a song: up to 8 matches that are not in the repertoire yet. */
    get songMatches() {
      const query = this.songSearch.trim().toLowerCase();
      if (!query) return [];
      return [...this.db.songs]
        .filter(song => !this.editedRepertoire.songIds.includes(song.id) && song.name.toLowerCase().includes(query))
        .sort((a, b) => a.name.toLowerCase().indexOf(query) - b.name.toLowerCase().indexOf(query) || a.name.localeCompare(b.name, 'nb'))
        .slice(0, 8);
    },
    songName(songId) { return (this.app.song(songId) || {}).name },
    songCountText(repertoireId) { const count = this.app.repertoireSongIds(repertoireId).length; return count + (count === 1 ? ' sang' : ' sanger'); },
    async addRepertoire() {
      const form = this.newRepertoire;
      form.showErrors = true;
      if (!form.name.trim()) { this.focusFirstInvalidField(); return; }
      const lastOrder = Math.max(0, ...this.db.repertoires.map(repertoire => repertoire.sort_order || 0));
      try { await this.app.save('repertoires', null, { name: form.name.trim(), is_visible: form.isVisible, hidden_for_former: form.hiddenForFormer, sort_order: lastOrder + 1 }); } catch (error) { this.fail(error); return; }
      this.notify(`«${form.name.trim()}» er opprettet. Trykk Rediger for å legge til sanger.`);
      this.newRepertoire = { name: '', isVisible: false, hiddenForFormer: true, showErrors: false };
    },
    /* Moves a repertoire one step up or down. Numbers the whole list 1..n and saves only the rows whose number changed.
       This is the order every member sees in the Noter menu. */
    async moveRepertoire(repertoire, step) {
      const list = this.app.repertoiresInOrder;
      const index = list.indexOf(repertoire), target = index + step;
      if (index < 0 || target < 0 || target >= list.length) return;
      list.splice(target, 0, list.splice(index, 1)[0]);
      try {
        for (const [position, row] of list.entries()) {
          if (row.sort_order !== position + 1) await this.app.save('repertoires', row.id, { sort_order: position + 1 });
        }
      } catch (error) { this.fail(error); }
    },
    /* The two switches in the list save at once, so the edit panel is not needed for them. */
    async setFlag(repertoire, field, event, inverted = false) {
      const checkbox = event.target;
      try { await this.app.save('repertoires', repertoire.id, { [field]: checkbox.checked !== inverted }); } catch (error) { checkbox.checked = !checkbox.checked; this.fail(error); }
    },
    editRepertoire(repertoire, event) {
      this.editedRepertoire = { id: repertoire.id, name: repertoire.name, isVisible: repertoire.is_visible, hiddenForFormer: repertoire.hidden_for_former, songIds: this.app.repertoireSongIds(repertoire.id), showErrors: false };
      this.songSearch = '';
      this.openDrawer('Rediger repertoar', repertoire.name, event);
    },
    moveSong(index, step) {
      const songIds = this.editedRepertoire.songIds, target = index + step;
      if (target < 0 || target >= songIds.length) return;
      const [songId] = songIds.splice(index, 1);
      songIds.splice(target, 0, songId);
    },
    /* Adds the song at the end; Enter in the search field adds the first match. */
    addSongToRepertoire(song) {
      if (!song) return;
      this.editedRepertoire.songIds.push(song.id);
      this.songSearch = '';
      this.$nextTick(() => this.$refs.songSearch && this.$refs.songSearch.focus());
    },
    async saveRepertoire() {
      const form = this.editedRepertoire;
      form.showErrors = true;
      if (!form.name.trim()) { this.focusFirstInvalidField(); return; }
      let repertoire;
      try {
        repertoire = await this.app.save('repertoires', form.id, { name: form.name.trim(), is_visible: form.isVisible, hidden_for_former: form.hiddenForFormer }, {
          repertoire_songs: form.songIds.map((songId, index) => ({ song_id: songId, sort_order: index + 1 })),
        });
      } catch (error) { this.fail(error); return; }
      this.closeDrawer();
      this.notify(`«${repertoire.name}» er lagret.`);
    },
    async deleteRepertoire(repertoire) {
      try { await this.app.remove('repertoires', repertoire.id); } catch (error) { this.fail(error); return; }
      this.db.repertoire_songs = this.db.repertoire_songs.filter(link => link.repertoire_id !== repertoire.id);
      this.confirmingDeleteId = null;
      this.notify(`«${repertoire.name}» er slettet.`);
    },
  });
}

/* ==================== Note Admin: Sangkunnskap (noter/admin/sangkunnskap) ==================== */

function songKnowledgePage() {
  return {
    selectedSongId: null,
    get app() { return this.$store.app },
    init() {
      const firstRepertoire = this.app.db.repertoires.find(repertoire => repertoire.is_visible);
      const firstSongId = firstRepertoire && this.app.repertoireSongIds(firstRepertoire.id)[0];
      this.selectedSongId = firstSongId || (this.sortedSongs[0] || {}).id;
    },
    get sortedSongs() { return [...this.app.db.songs].sort((a, b) => a.name.localeCompare(b.name, 'nb')) },
    get selectedSong() { return this.sortedSongs.find(song => song.id === this.selectedSongId) },
    // Share of the active members' max score (Kjent = 2 per member) that each song gets; ties sort alphabetically.
    get songRanking() {
      const members = this.app.activeMembers;
      return this.sortedSongs.map(song => {
        const points = members.reduce((sum, member) => sum + this.app.knowledgeOf(song.id, member.id), 0);
        return { song, points, percent: members.length ? Math.round(points / (2 * members.length) * 100) : 0 };
      });
    },
    get mostKnown() {
      return [...this.songRanking].sort((a, b) => b.points - a.points || a.song.name.localeCompare(b.song.name, 'nb')).slice(0, 15);
    },
    get leastKnown() {
      return [...this.songRanking].sort((a, b) => a.points - b.points || a.song.name.localeCompare(b.song.name, 'nb')).slice(0, 15);
    },
    // Fixed order (not by knowledge): longest member first, newest at the bottom. Same start -> alphabetical.
    membersInVoice(voice) {
      const start = member => new Date(member.joined_year, member.joined_term === 'spring' ? 1 : 8);
      return this.app.activeMembers.filter(member => member.voice_group === voice)
        .sort((a, b) => start(a) - start(b) || this.app.memberName(a).localeCompare(this.app.memberName(b), 'nb'));
    },
    countFor(knowledge) { return this.app.activeMembers.filter(member => this.app.knowledgeOf(this.selectedSongId, member.id) === knowledge).length },
  };
}

/* ==================== Note Admin: Øvingsplan (noter/admin/ovingsplan) ==================== */

const emptyPlanForm = () => ({ id: null, date: '', title: '', description: '', showErrors: false });

function adminPracticePlanPage() {
  return withAdminTools({
    showing: 'upcoming',
    newPlan: emptyPlanForm(),
    editedPlan: emptyPlanForm(),
    get todayKey() { return format.dateKey(this.app.today) },
    get upcomingPlans() { return this.db.practice_plans.filter(plan => plan.date >= this.todayKey).sort((a, b) => a.date.localeCompare(b.date)) },
    get pastPlans() { return this.db.practice_plans.filter(plan => plan.date < this.todayKey).sort((a, b) => b.date.localeCompare(a.date)) },
    get shownPlans() { return this.showing === 'upcoming' ? this.upcomingPlans : this.pastPlans },
    isValidPlan(form) {
      form.showErrors = true;
      if (!form.date || !form.title.trim()) { this.focusFirstInvalidField(); return false; }
      return true;
    },
    planFields(form) { return { date: form.date, title: form.title.trim(), description: form.description.trim() || null } },
    async addPlan() {
      const form = this.newPlan;
      if (!this.isValidPlan(form)) return;
      try { await this.app.save('practice_plans', null, this.planFields(form)); } catch (error) { this.fail(error); return; }
      this.showing = form.date >= this.todayKey ? 'upcoming' : 'past';
      this.notify(`«${form.title.trim()}» er lagt til i øvingsplanen.`);
      this.newPlan = emptyPlanForm();
    },
    editPlan(plan, event) {
      this.editedPlan = { id: plan.id, date: plan.date, title: plan.title, description: plan.description || '', showErrors: false };
      this.openDrawer('Rediger øving', format.longDate(format.parseDate(plan.date)), event);
    },
    async savePlan() {
      const form = this.editedPlan;
      if (!this.isValidPlan(form)) return;
      let plan;
      try { plan = await this.app.save('practice_plans', form.id, this.planFields(form)); } catch (error) { this.fail(error); return; }
      this.closeDrawer();
      this.notify(`«${plan.title}» er lagret.`);
    },
    async deletePlan(plan) {
      try { await this.app.remove('practice_plans', plan.id); } catch (error) { this.fail(error); return; }
      this.confirmingDeleteId = null;
      this.notify(`«${plan.title}» er slettet fra øvingsplanen.`);
    },
  });
}

/* ==================== Note Admin: Øvingskonkurranse (noter/admin/ovingskonkurranse) ==================== */

const emptyCompetitionForm = () => ({ id: null, name: '', startDate: '', endDate: '', showErrors: false });

function adminCompetitionsPage() {
  return withAdminTools({
    newCompetition: emptyCompetitionForm(),
    editedCompetition: emptyCompetitionForm(),
    selectedCompetitionId: null,
    weeklyGoalMinutes: 60,
    weeklyGoalError: '',
    init() {
      const running = this.sortedCompetitions.find(competition => this.statusOf(competition) === 'running');
      this.selectedCompetitionId = (running || this.sortedCompetitions[0] || {}).id;
      this.weeklyGoalMinutes = this.app.weeklyGoal;
    },
    get todayKey() { return format.dateKey(this.app.today) },
    get sortedCompetitions() { return [...this.db.practice_competitions].sort((a, b) => b.start_date.localeCompare(a.start_date)) },
    get selectedCompetition() { return this.db.practice_competitions.find(competition => competition.id === this.selectedCompetitionId) },
    get standings() {
      const competition = this.selectedCompetition;
      if (!competition) return [];
      return this.app.activeMembers.map(member => ({
        member,
        minutes: this.app.practiceLogs(member.id).filter(log => log.date >= competition.start_date && log.date <= competition.end_date).reduce((sum, log) => sum + log.minutes, 0),
      })).sort((a, b) => b.minutes - a.minutes || this.app.memberName(a.member).localeCompare(this.app.memberName(b.member), 'nb'));
    },
    get topMinutes() { return this.standings.length ? this.standings[0].minutes : 0 },
    get recentLogs() { return [...this.db.practice_logs].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).slice(0, 15) },
    statusOf(competition) {
      if (competition.start_date > this.todayKey) return 'upcoming';
      if (competition.end_date < this.todayKey) return 'finished';
      return 'running';
    },
    statusLabel(competition) { return { running: 'Pågår', finished: 'Ferdig', upcoming: 'Kommer' }[this.statusOf(competition)] },
    statusBadgeClass(competition) { return { running: '', finished: 'badge--muted', upcoming: 'badge--success' }[this.statusOf(competition)] },
    periodText(competition) {
      return `${format.fullDate(format.parseDate(competition.start_date))} – ${format.fullDate(format.parseDate(competition.end_date))}`;
    },
    isValidCompetition(form) {
      form.showErrors = true;
      if (!form.name.trim() || !form.startDate || !form.endDate || form.endDate < form.startDate) { this.focusFirstInvalidField(); return false; }
      return true;
    },
    competitionFields(form) { return { name: form.name.trim(), start_date: form.startDate, end_date: form.endDate } },
    async addCompetition() {
      const form = this.newCompetition;
      if (!this.isValidCompetition(form)) return;
      let competition;
      try { competition = await this.app.save('practice_competitions', null, this.competitionFields(form)); } catch (error) { this.fail(error); return; }
      this.selectedCompetitionId = competition.id;
      this.notify(`«${form.name.trim()}» er opprettet.`);
      this.newCompetition = emptyCompetitionForm();
    },
    editCompetition(competition, event) {
      this.editedCompetition = { id: competition.id, name: competition.name, startDate: competition.start_date, endDate: competition.end_date, showErrors: false };
      this.openDrawer('Rediger konkurranse', competition.name, event);
    },
    async saveCompetition() {
      const form = this.editedCompetition;
      if (!this.isValidCompetition(form)) return;
      let competition;
      try { competition = await this.app.save('practice_competitions', form.id, this.competitionFields(form)); } catch (error) { this.fail(error); return; }
      this.closeDrawer();
      this.notify(`«${competition.name}» er lagret.`);
    },
    async deleteCompetition(competition) {
      try { await this.app.remove('practice_competitions', competition.id); } catch (error) { this.fail(error); return; }
      if (this.selectedCompetitionId === competition.id) this.selectedCompetitionId = (this.sortedCompetitions[0] || {}).id;
      this.confirmingDeleteId = null;
      this.notify(`«${competition.name}» er slettet.`);
    },
    async saveWeeklyGoal() {
      const minutes = Math.round(Number(this.weeklyGoalMinutes));
      if (!(minutes >= 5 && minutes <= 1000)) { this.weeklyGoalError = 'Skriv inn et tall mellom 5 og 1000.'; this.focusFirstInvalidField(); return; }
      this.weeklyGoalError = '';
      const setting = this.db.settings.find(row => row.key === 'weekly_practice_goal_minutes');
      try {
        await this.app.save('settings', setting && setting.id, setting ? { value: minutes } : { key: 'weekly_practice_goal_minutes', value: minutes });
      } catch (error) { this.fail(error); return; }
      this.notify(`Ukemålet er satt til ${minutes} minutter.`);
    },
    async deleteLog(log) {
      try { await this.app.remove('practice_logs', log.id); } catch (error) { this.fail(error); return; }
      this.confirmingDeleteId = null;
      this.notify(`Registreringen på ${log.minutes} min er slettet.`);
    },
  });
}
