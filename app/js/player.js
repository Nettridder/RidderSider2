/* The playlist player: one sound at a time for the whole visit to Noter, also with the screen locked or the app in
   the background. Loaded on every Noter page after js/global.js and js/songs.js.

   Two ways to play:
   - A list ("Spill alle" on Sanger, Favoritter or a repertoire): song after song, forever, in the list's order or
     shuffled. Next / previous skip songs, on the lock screen too.
   - One song (play on the song page): that song once, then it stops. Next / previous jump 10 seconds instead,
     on the lock screen too.
   "Gjenta sang" (repeat one) works in both: the song starts again until it is switched off.

   The rules:
   - Nothing is queued. The next song is picked when the current one ends or is skipped, from the list as it is then
     (the data is fetched again in the background while a song plays, at most once a minute).
   - In order: the song after the current one; if the current one was taken out of the list, the song now in its place.
     Shuffled: any song in the list, picked at random each time (the same song can come again).
     Songs without sound files are skipped.
   - Previous: within the first 3 seconds, the song before (shuffled: the song played before, remembered for this list
     only); later in the song, back to its start.
   - The voice (playerRules.pickTrack): the member's starred voice for the song; else the voice in memory, same kind
     (recorded / MIDI) first; else Mix; else the top file. The memory starts as the member's voice group and only
     changes when the member picks a voice. So 2.Tenor -> (a song with only Mix) -> 2.Tenor again on the next song.
   - A file that fails to load is tried 5 times, 2 seconds apart; then the player stops with a message.
   - Leaving Noter (Hjem, Profil, Note Admin, closing the tab or the app) stops the sound and the lock screen controls.
     Inside Noter the pages change without a page load while something plays (see "Soft navigation" in global.js).

   Only one <audio> element is used, and it is never connected to Web Audio: phones keep playing a plain <audio> in the
   background, and changing its file keeps that permission. The Stemmefiler mode on the song page (several voices at
   once) is a separate player; starting one stops the other. */

const PLAYER = { retries: 5, retryDelayMs: 2000, restartAfterSeconds: 3, seekStepSeconds: 10, refreshEveryMs: 60000 };

/* The rules without sound or page, so they can be tried in the browser console. */
const playerRules = {
  /* files: the song's sound files in Note Admin's order. memory: { name, kind } (kind null = any).
     favorite: the member's starred voice for this song, or null. Returns a file, or null when there are none. */
  pickTrack(files, memory, favorite) {
    if (!files.length) return null;
    const find = (name, kind) => files.find(file => voiceKey(file.name) === voiceKey(name) && (!kind || (file.kind || 'voice') === kind));
    if (favorite) {
      const starred = find(favorite.name, favorite.kind) || find(favorite.name);
      if (starred) return starred;
    }
    const kind = memory && memory.kind;
    if (memory && memory.name) {
      const sameVoice = find(memory.name, kind) || find(memory.name);   // same kind first, then the other kind
      if (sameVoice) return sameVoice;
    }
    return find('Mix', kind) || find('Mix') || files[0];
  },
  /* In order: the index of the next (step 1) or previous (step -1) playable song, going round the list.
     currentId gone from the list: the song now at its old place (lastIndex) is next, the one before it is previous.
     currentId null: the first playable song. null = no playable song. */
  stepIndex(ids, isPlayable, currentId, lastIndex, step) {
    const count = ids.length;
    if (!count) return null;
    const at = currentId === null ? -1 : ids.indexOf(currentId);
    let index = at >= 0 ? at + step : currentId === null ? 0 : step > 0 ? lastIndex : lastIndex - 1;
    for (let tries = 0; tries < count; tries++, index += step) {
      const wrapped = ((index % count) + count) % count;
      if (isPlayable(ids[wrapped])) return wrapped;
    }
    return null;
  },
  /* Shuffled: a random playable song (it may be the one playing now). null = no playable song. */
  randomIndex(ids, isPlayable, random = Math.random) {
    const playable = ids.map((id, index) => index).filter(index => isPlayable(ids[index]));
    return playable.length ? playable[Math.floor(random() * playable.length)] : null;
  },
};

const MINI_PLAYER = `
<div class="mini-player" x-data x-show="$store.player.mode && !$store.player.isOnOwnSongPage" x-cloak role="region" aria-label="Spiller nå"
     x-effect="document.body.classList.toggle('has-mini-player', !!$store.player.mode && !$store.player.isOnOwnSongPage)">
  <div class="mini-player__progress" :style="'--progress:' + ($store.player.duration ? $store.player.position / $store.player.duration * 100 : 0) + '%'"></div>
  <div class="container mini-player__inner">
    <a class="mini-player__info" :href="$store.player.songHref" :title="'Åpne ' + $store.player.songName">
      <span class="mini-player__title" x-text="$store.player.songName"></span>
      <span class="mini-player__meta" x-text="$store.player.subtitle"></span>
    </a>
    <div class="mini-player__controls" role="group" aria-label="Avspilling">
      <button type="button" class="mini-player__button" x-show="$store.player.mode === 'playlist'" :aria-pressed="$store.player.shuffle" @click="$store.player.toggleShuffle()" aria-label="Tilfeldig rekkefølge" title="Tilfeldig rekkefølge">
        <svg aria-hidden="true"><use href="#icon-shuffle"/></svg>
      </button>
      <button type="button" class="mini-player__button" @click="$store.player.prev()" :aria-label="$store.player.prevLabel" :title="$store.player.prevLabel">
        <svg aria-hidden="true"><use :href="$store.player.mode === 'playlist' ? '#icon-previous' : '#icon-back-10'"/></svg>
      </button>
      <button type="button" class="mini-player__play" @click="$store.player.toggle()" :aria-label="$store.player.playing ? 'Pause' : 'Spill av'">
        <svg aria-hidden="true"><use :href="$store.player.playing ? '#icon-pause' : '#icon-play'"/></svg>
      </button>
      <button type="button" class="mini-player__button" @click="$store.player.next()" :aria-label="$store.player.nextLabel" :title="$store.player.nextLabel">
        <svg aria-hidden="true"><use :href="$store.player.mode === 'playlist' ? '#icon-next' : '#icon-forward-10'"/></svg>
      </button>
      <button type="button" class="mini-player__button" :aria-pressed="$store.player.repeatOne" @click="$store.player.toggleRepeat()" aria-label="Gjenta sangen" title="Gjenta sangen">
        <svg aria-hidden="true"><use href="#icon-repeat-one"/></svg>
      </button>
      <button type="button" class="mini-player__button mini-player__close" @click="$store.player.stop()" aria-label="Stopp avspillingen" title="Stopp">
        <svg aria-hidden="true"><use href="#icon-close"/></svg>
      </button>
    </div>
  </div>
</div>`;

/* "Spill alle" and shuffle at the top of a list page. The page provides `songs` and `playlist` ({ type, id, name }). */
registerPiece('play-all', `
<div class="play-all" x-show="songs.length">
  <button type="button" class="button play-all__play" @click="$store.player.playList(playlist)">
    <svg aria-hidden="true"><use :href="$store.player.isPlayingList(playlist) ? '#icon-pause' : '#icon-play'"/></svg>
    <span x-text="$store.player.isPlayingList(playlist) ? 'Pause' : 'Spill alle'"></span>
  </button>
  <button type="button" class="icon-button play-all__shuffle" :aria-pressed="$store.player.isList(playlist) && $store.player.shuffle" @click="$store.player.shuffleList(playlist)"
          :aria-label="$store.player.isList(playlist) ? 'Tilfeldig rekkefølge' : 'Spill alle i tilfeldig rekkefølge'" title="Tilfeldig rekkefølge">
    <svg aria-hidden="true"><use href="#icon-shuffle"/></svg>
  </button>
</div>`);

document.addEventListener('alpine:init', () => {
  const audio = new Audio();
  audio.preload = 'auto';
  let failures = 0, retryTimer = null, lastRefresh = 0, lastPositionUpdate = 0, seekWhenLoaded = null;

  Alpine.store('player', {
    mode: null,           // 'playlist' | 'single' | null (nothing on)
    list: null,           // { type: 'all' | 'favorites' | 'repertoire', id, name } in playlist mode
    songId: null,
    track: null,          // the sound file playing: { id, song_id, name, kind, file }
    memory: { name: null, kind: null },   // the voice the member picked last (null = their voice group)
    shuffle: false,
    repeatOne: false,
    history: [],          // shuffled: the songs played before, for "previous"
    lastIndex: 0,         // in order: where the current song was in the list
    playing: false,
    position: 0,
    duration: 0,
    rate: 1,

    get app() { return Alpine.store('app') },
    get song() { return this.songId ? this.app.song(this.songId) : null },
    get songName() { return this.song ? this.song.name : '' },
    /* The voice playing, and the list ("album") in playlist mode. */
    get subtitle() { return [voiceLabel(this.track), this.mode === 'playlist' && this.list && this.list.name].filter(Boolean).join(' · ') },
    get songHref() { return this.songId ? pageHref('noter/sang') + '?id=' + this.songId : '#' },
    get prevLabel() { return this.mode === 'playlist' ? 'Forrige sang' : 'Tilbake 10 sekunder' },
    get nextLabel() { return this.mode === 'playlist' ? 'Neste sang' : 'Fram 10 sekunder' },
    /* The voice to look for: the one picked last, else the member's voice group. */
    get wantedVoice() {
      return this.memory.name ? this.memory : { name: VOICE_GROUP_PRESET[this.app.me.voice_group] || null, kind: null };
    },
    /* On the song page of the song playing, that page's own player shows it, so the mini player hides. */
    get isOnOwnSongPage() {
      const ui = Alpine.store('ui');
      return ui.page === 'noter/sang' && Number(new URLSearchParams(ui.search).get('id')) === this.songId;
    },
    isList(list) { return this.mode === 'playlist' && !!list && !!this.list && list.type === this.list.type && list.id === this.list.id },
    isPlayingList(list) { return this.isList(list) && this.playing },

    /* ---------- the lists ---------- */
    listSongIds(list) {
      const app = this.app;
      if (list.type === 'all') return app.visibleSongs.map(song => song.id);
      if (list.type === 'favorites') return app.favoriteSongs.map(song => song.id);
      if (list.type === 'repertoire' && app.visibleRepertoires.some(repertoire => repertoire.id === list.id)) {
        return app.repertoireSongIds(list.id).filter(id => app.canSeeSong(app.song(id)));
      }
      return [];
    },
    isPlayable(songId) { return this.app.songAudioFiles(songId).length > 0 },

    /* ---------- starting ---------- */
    /* "Spill alle": starts the list from the top, or pauses / resumes it when it is the one playing. */
    playList(list) { this.isList(list) ? this.toggle() : this.startList(list, false) },
    /* The shuffle button next to it: starts the list shuffled, or turns shuffle on / off for the list playing. */
    shuffleList(list) { this.isList(list) ? this.toggleShuffle() : this.startList(list, true) },
    startList(list, shuffle) {
      announceStart();
      Object.assign(this, { mode: 'playlist', list: { type: list.type, id: list.id, name: list.name }, shuffle, repeatOne: false, history: [], songId: null, lastIndex: 0 });
      this.advance(1);
    },
    /* Play on the song page: only this song, once. file = the voice chosen there (null = pick as usual). */
    playSong(songId, file = null) {
      announceStart();
      Object.assign(this, { mode: 'single', list: null, shuffle: false, history: [] });
      this.startSong(songId, file);
    },
    startSong(songId, file = null) {
      const chosen = file || playerRules.pickTrack(this.app.songAudioFiles(songId), this.wantedVoice, this.app.favoriteVoice(songId));
      if (!chosen) { this.stop(); Alpine.store('ui').notify('Sangen har ingen lydfiler.'); return; }
      this.songId = songId;
      this.load(chosen, 0, true);
      if (this.mode === 'playlist') this.refreshDataSoon();
    },
    /* Next (step 1) or previous (step -1) song in playlist mode. */
    advance(step) {
      const ids = this.listSongIds(this.list), playable = id => this.isPlayable(id);
      let index;
      if (this.shuffle && step < 0) {
        const previous = this.history.pop();
        if (previous === undefined) { this.seek(0); return; }   // nothing was played before this one: start it again
        index = ids.indexOf(previous);
        if (index < 0 || !playable(previous)) { this.advance(-1); return; }   // gone from the list since: go further back
      } else if (this.shuffle) {
        index = playerRules.randomIndex(ids, playable);
        if (index !== null && this.songId) this.history.push(this.songId);
      } else {
        index = playerRules.stepIndex(ids, playable, this.songId, this.lastIndex, step);
      }
      if (index === null) {
        const name = this.list.name;
        this.stop();
        Alpine.store('ui').notify(`Ingen sanger med lydfiler i «${name}».`, 'Avspillingen er stoppet.');
        return;
      }
      this.lastIndex = index;
      this.startSong(ids[index]);
    },

    /* ---------- controls ---------- */
    play() {
      if (!this.track) return;
      announceStart();
      this.playing = true;
      const attempt = audio.play();
      if (attempt) attempt.catch(error => {
        if (error.name === 'AbortError') return;   // another file was chosen before this one started
        if (error.name === 'NotSupportedError') return;   // the file failed to load: the audio 'error' event retries it
        if (error.name === 'NotAllowedError') { this.playing = false; this.syncPlaybackState(); return; }   // the browser wants a tap first
        this.failed(error);
      });
    },
    pause() { audio.pause(); this.playing = false; this.syncPlaybackState(); },
    toggle() { this.playing ? this.pause() : this.play() },
    next() {
      if (this.mode === 'playlist') this.advance(1);
      else if (this.mode === 'single') this.seekBy(PLAYER.seekStepSeconds);
    },
    prev() {
      if (this.mode === 'single') this.seekBy(-PLAYER.seekStepSeconds);
      else if (this.mode === 'playlist') this.position >= PLAYER.restartAfterSeconds ? this.seek(0) : this.advance(-1);
    },
    /* Jumping past the end counts as the song ending; before the start stops at 0. */
    seekBy(seconds) {
      const duration = audio.duration || this.duration;
      const target = this.position + seconds;
      if (seconds > 0 && duration && target >= duration) { this.onEnded(); return; }
      this.seek(target);
    },
    seek(seconds) {
      if (!this.track) return;
      const duration = audio.duration || this.duration;
      const target = Math.max(0, duration ? Math.min(seconds, duration) : seconds);
      if (audio.readyState >= 1) audio.currentTime = target; else seekWhenLoaded = target;
      this.position = target;
      this.syncPosition(true);
    },
    toggleRepeat() { this.repeatOne = !this.repeatOne },
    toggleShuffle() { this.shuffle = !this.shuffle; this.history = []; },
    setRate(rate) { this.rate = rate; audio.defaultPlaybackRate = rate; audio.playbackRate = rate; this.syncPosition(true); },
    /* The member picks a voice: it is remembered for the next songs, and the song playing switches to it where it is. */
    chooseVoice(file) {
      this.memory = { name: file.name, kind: file.kind || 'voice' };
      if (!this.mode || !this.track || this.songId !== file.song_id || this.track.id === file.id) return;
      this.load(file, audio.currentTime || this.position, this.playing);
    },
    stop() {
      clearTimeout(retryTimer);
      failures = 0;
      seekWhenLoaded = null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      Object.assign(this, { mode: null, list: null, songId: null, track: null, playing: false, position: 0, duration: 0, history: [] });
      this.syncMediaSession();
    },

    /* ---------- the sound file ---------- */
    load(file, at = 0, play = true) {
      clearTimeout(retryTimer);
      this.track = { id: file.id, song_id: file.song_id, name: file.name, kind: file.kind || 'voice', file: file.file };
      this.position = at;
      this.duration = 0;
      seekWhenLoaded = at > 0 ? at : null;
      audio.src = songFileUrl('audio', file.file);
      audio.defaultPlaybackRate = this.rate;
      audio.playbackRate = this.rate;
      this.syncMediaSession();
      if (play) this.play(); else this.playing = false;
    },
    onEnded() {
      if (this.repeatOne) { audio.currentTime = 0; this.position = 0; this.play(); return; }
      if (this.mode === 'playlist') { this.advance(1); return; }
      audio.pause();   // one song: stop at the end; play starts it again from the top
      audio.currentTime = 0;
      Object.assign(this, { playing: false, position: 0 });
      this.syncPlaybackState();
    },
    failed(error) {
      console.error(error);
      failures++;
      if (failures > PLAYER.retries) {
        const name = this.songName;
        this.stop();
        Alpine.store('ui').notify(`Kunne ikke spille av «${name}».`, 'Sjekk nettforbindelsen og prøv igjen.');
        return;
      }
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => { if (this.track) this.load(this.track, audio.currentTime || this.position, true); }, PLAYER.retryDelayMs);
    },
    refreshDataSoon() {
      if (Date.now() - lastRefresh < PLAYER.refreshEveryMs) return;
      lastRefresh = Date.now();
      this.app.refresh().catch(error => console.warn('Kunne ikke hente dataene på nytt', error));   // the data already loaded is used then
    },

    /* ---------- lock screen and control centre (Media Session) ---------- */
    syncMediaSession() {
      if (!('mediaSession' in navigator)) return;
      const session = navigator.mediaSession;
      const handle = (action, handler) => { try { session.setActionHandler(action, handler); } catch (error) { /* this browser lacks the action */ } };
      if (!this.mode || !this.track) {
        session.metadata = null;
        session.playbackState = 'none';
        ['play', 'pause', 'stop', 'seekto', 'previoustrack', 'nexttrack', 'seekbackward', 'seekforward'].forEach(action => handle(action, null));
        return;
      }
      session.metadata = new MediaMetadata({
        title: this.songName,
        artist: voiceLabel(this.track),
        album: this.mode === 'playlist' && this.list ? this.list.name : '',
        artwork: [{ src: new URL(APP_ROOT + 'img/icon-512.png', location.href).href, sizes: '512x512', type: 'image/png' }],
      });
      handle('play', () => this.play());
      handle('pause', () => this.pause());
      handle('stop', () => this.stop());
      handle('seekto', details => this.seek(details.seekTime));
      // Playlist: skip songs. One song: the same buttons jump 10 seconds (phones then show ±10 instead of skip).
      const playlist = this.mode === 'playlist';
      handle('previoustrack', playlist ? () => this.prev() : null);
      handle('nexttrack', playlist ? () => this.next() : null);
      handle('seekbackward', playlist ? null : details => this.seekBy(-(details.seekOffset || PLAYER.seekStepSeconds)));
      handle('seekforward', playlist ? null : details => this.seekBy(details.seekOffset || PLAYER.seekStepSeconds));
      this.syncPlaybackState();
    },
    syncPlaybackState() {
      if ('mediaSession' in navigator && this.mode) navigator.mediaSession.playbackState = this.playing ? 'playing' : 'paused';
    },
    syncPosition(force) {
      if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
      if (!force && Date.now() - lastPositionUpdate < 1000) return;
      lastPositionUpdate = Date.now();
      const duration = audio.duration;
      if (!isFinite(duration) || duration <= 0) return;
      try { navigator.mediaSession.setPositionState({ duration, position: Math.min(audio.currentTime, duration), playbackRate: audio.playbackRate || 1 }); }
      catch (error) { /* a position the browser does not accept: skip this update */ }
    },
  });

  const player = Alpine.store('player');
  audio.addEventListener('loadedmetadata', () => {
    player.duration = audio.duration || 0;
    if (seekWhenLoaded !== null) { audio.currentTime = Math.min(seekWhenLoaded, audio.duration || seekWhenLoaded); seekWhenLoaded = null; }
    player.syncPosition(true);
  });
  audio.addEventListener('timeupdate', () => { if (player.track) { player.position = audio.currentTime; player.syncPosition(false); } });
  audio.addEventListener('play', () => { if (player.track) { player.playing = true; player.syncPlaybackState(); } });
  audio.addEventListener('playing', () => { failures = 0; });
  // Paused from outside (a phone call, headphones out, the lock screen): show it. At the end the next song takes over.
  audio.addEventListener('pause', () => { if (player.track && !audio.ended) { player.playing = false; player.syncPlaybackState(); } });
  audio.addEventListener('ended', () => player.onEnded());
  audio.addEventListener('error', () => { if (player.track && audio.getAttribute('src')) player.failed(audio.error || new Error('Lydfilen kunne ikke lastes')); });

  // Leaving the page (another part of the app, closing the tab): no sound and no lock screen controls left behind.
  window.addEventListener('pagehide', () => { audio.pause(); if ('mediaSession' in navigator) { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } });
  window.addEventListener('pageshow', event => { if (event.persisted) { player.playing = false; player.syncMediaSession(); } });   // back from the browser's page cache

  // The mini player goes right under the header (global.js has built the layout by now).
  const header = document.querySelector('[data-site-header]');
  if (header) header.insertAdjacentHTML('afterend', MINI_PLAYER);
});

/* Tells the song page's Stemmefiler player to stop: only one player plays at a time. */
function announceStart() { window.dispatchEvent(new CustomEvent('player-start')); }
