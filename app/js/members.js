/* Members: member lists, profiles, board, achievements, attendance, and the Medlemmer / Profil / Admin member pages. */

/* ==================== Medlemmer (medlemmer/medlemmer) ==================== */

function membersPage() {
  const RANK_ORDER = ['aspirant', 'knekt', 'ridder', 'ridder_1st_class', 'kommandorridder', 'storridder'];
  return {
    group: 'active',
    view: 'list',
    boardView: 'gallery',
    search: '',
    sortKey: '',        // '' = default order, else 'name' | 'rank' | 'voice' | 'joined' | 'tenure'
    sortDir: 'asc',     // 'asc' | 'desc' (only used when sortKey is set)
    get app() { return this.$store.app },
    get intro() {
      if (this.group === 'active') return this.app.activeMembers.length + ' aktive riddere';
      if (this.group === 'all') return this.app.db.members.length + ' medlemmer, nåværende og tidligere';
      return this.boardView === 'gallery' ? 'Styret for ' + this.semesterName(this.app.currentBoard).toLowerCase() + '.' : 'Alle styrer, nyeste først.';
    },
    get members() {
      const query = this.search.trim().toLowerCase();
      const group = this.group === 'active' ? this.app.activeMembers : this.app.db.members;
      return this.sorted(group.filter(member => !query || this.app.memberName(member).toLowerCase().includes(query)));
    },
    /* Default order: highest rank first, then earliest start. A column click sorts by that column instead. */
    sorted(list) {
      const direction = this.sortDir === 'desc' ? -1 : 1;
      return list.sort((a, b) => {
        if (this.sortKey) {
          const x = this.sortValue(a, this.sortKey), y = this.sortValue(b, this.sortKey);
          // A member without the value (no start year, not ypp.com. yet) goes last in both directions.
          if (x === null && y !== null) return 1;
          if (y === null && x !== null) return -1;
          if (x !== null && y !== null) {
            const diff = typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'nb', { numeric: true });
            if (diff) return diff * direction;
          }
        }
        const rankA = RANK_ORDER.indexOf(a.rank);
        const rankB = RANK_ORDER.indexOf(b.rank);
        if (rankA !== rankB) return rankB - rankA;
        return semesterOrder(a.joined_year, a.joined_term) - semesterOrder(b.joined_year, b.joined_term);
      });
    },
    /* The value a column sorts on. 'asc' is the order the user asked for: storridder first for rank, earliest start first for joined. */
    sortValue(member, key) {
      if (key === 'name') return this.app.memberName(member);
      if (key === 'rank') return RANK_ORDER.includes(member.rank) ? -RANK_ORDER.indexOf(member.rank) : null;
      if (key === 'voice') return LABELS.voices[member.voice_group] || '';
      if (key === 'joined') return member.joined_year ? semesterOrder(member.joined_year, member.joined_term) : null;
      if (key === 'tenure') return this.tenure(member);
      return null;
    },
    /* Click 1: ascending. Click 2: descending. Click 3: back to default order. */
    sortBy(key) {
      if (this.sortKey !== key) { this.sortKey = key; this.sortDir = 'asc'; return; }
      if (this.sortDir === 'asc') { this.sortDir = 'desc'; return; }
      this.sortKey = ''; this.sortDir = 'asc';
    },
    sortMark(key) { return this.sortKey !== key ? '' : this.sortDir === 'asc' ? ' ▲' : ' ▼' },
    ariaSort(key) { return this.sortKey !== key ? 'none' : this.sortDir === 'asc' ? 'ascending' : 'descending' },
    /* Aktiv fartstid: number of semesters from the start semester to the end semester, both included.
       V25 to H26 = 4 (V25, H25, V26, H26). Active members end in the current semester. */
    get currentSemester() {
      const today = this.app.today;
      return semesterOrder(today.getFullYear(), today.getMonth() >= 7 ? 'autumn' : 'spring');
    },
    tenure(member) {
      if (!member.joined_year) return null;
      const start = semesterOrder(member.joined_year, member.joined_term);
      const end = member.status === 'former'
        ? (member.left_year ? semesterOrder(member.left_year, member.left_term) : null)
        : this.currentSemester;
      return end === null || end < start ? null : end - start + 1;
    },
    tenureText(member) { const count = this.tenure(member); return count === null ? '' : String(count) },
    memberPeriod: format.memberPeriod,
    profileHref(member) { return pageHref('profil/profil') + '?id=' + member.id },

    /* ---------- Styre (the "Styre" choice on the same page) ---------- */
    semesterName(board) { return board ? format.semesterLong(board.year, board.term) : '' },
    get boardPositions() {
      return LABELS.boardPositions.map(position => ({
        key: position.key,
        title: position.label,
      }));
    },
    seats(board) {
      if (!board) return [];
      // One card per person. A position with two people gets two cards; an empty position gets one empty card.
      return LABELS.boardPositions.flatMap(position => {
        const seats = this.app.boardSeats(board, position.key).filter(seat => this.app.member(seat.member_id));
        if (!seats.length) return [{ key: position.key, title: position.label, member: null }];
        return seats.map(seat => ({ key: position.key + seat.id, title: this.app.seatTitle(position.label, seat), member: this.app.member(seat.member_id) }));
      });
    },
    /* The people on one position (can be more than one), as members. */
    boardPositionMembers(board, position) {
      return this.app.boardSeats(board, position.key).map(seat => this.app.member(seat.member_id)).filter(Boolean);
    },
  };
}

/* ==================== Profil (profil/profil) ==================== */

function profilePage() {
  const requestedId = Number(new URLSearchParams(location.search).get('id'));
  return {
    get app() { return this.$store.app },
    get member() { return this.app.member(requestedId || this.app.currentMemberId) },
    get isOwnProfile() { return this.member && this.member.id === this.app.currentMemberId },
    get membershipPeriod() {
      const member = this.member;
      const joined = format.semester(member.joined_year, member.joined_term);
      return member.status === 'former'
        ? `${joined}–${format.semester(member.left_year, member.left_term)}`
        : `Medlem siden ${format.semesterLong(member.joined_year, member.joined_term).toLowerCase()}`;
    },
    get boardPositions() {
      const positions = [];
      this.app.boardsNewestFirst.forEach(board => {
        LABELS.boardPositions.forEach(position => {
          this.app.boardSeats(board, position.key).filter(seat => seat.member_id === this.member.id).forEach(seat => {
            positions.push({ key: board.id + position.key, title: this.app.seatTitle(position.label, seat), semester: format.semesterLong(board.year, board.term) });
          });
        });
      });
      return positions;
    },
    get recentPractice() {
      return this.app.practiceLogs(this.member.id).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).slice(0, 5);
    },
    get earnedAchievements() { return this.app.achievementsFor(this.member.id).filter(achievement => achievement.earnedAt) },
  };
}

/* ==================== Achievements (profil/achievements) ==================== */

function achievementsPage() {
  return {
    get achievements() { return this.$store.app.achievementsFor() },
    get earnedCount() { return this.achievements.filter(achievement => achievement.earnedAt).length },
  };
}

/* ==================== Innstillinger (profil/innstillinger) ==================== */

/* sw.js announces every push it receives on the 'push' BroadcastChannel. Kept outside the Alpine component on purpose:
   Alpine wraps component data in proxies, and a BroadcastChannel does not work through a proxy. */
let pushChannel = null;
function listenForPush(onArrived) {
  stopListeningForPush();
  pushChannel = new BroadcastChannel('push');
  pushChannel.onmessage = event => { if (event.data && event.data.type === 'push-received') onArrived(); };
}
function stopListeningForPush() {
  if (pushChannel) pushChannel.close();
  pushChannel = null;
}

function settingsPage() {
  return {
    emailLevel: 'all',
    theme: THEME.get(),
    contactMessage: '',
    contactSending: false,
    get app() { return this.$store.app },
    get contactSubject() { return `App: feil med bruker ${this.app.me.first_name} ${this.app.me.last_name}`; },
    /* "Meld fra om feil": sends the message to Nettridder from the server (api/report-problem.php), as this member. */
    async sendEmailToNettridder() {
      const message = this.contactMessage.trim();
      if (this.contactSending) return;
      if (message.length < 5) { this.$store.ui.notify('Skriv hva som er galt først.', 'Minst 5 tegn.'); return; }
      this.contactSending = true;
      try {
        await api.post('report-problem.php', { message, page: location.href });
        this.contactMessage = '';
        this.$store.ui.notify('Takk! Meldingen er sendt til Nettridder.');
      } catch (error) {
        this.$store.ui.notify(error.message, 'Meldingen ble ikke sendt.');
      } finally { this.contactSending = false; }
    },
    /* Appearance changes at once and is remembered on this device; nothing to save. */
    setTheme(theme) { this.theme = theme; THEME.set(theme); },
    init() {
      this.emailLevel = this.app.me.email_level;
      this.loadPushState();
      // Coming back from the browser's or the phone's settings: look again, so the switch never shows a stale answer.
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !this.pushVerifying && !this.pushAsking) this.loadPushState(); });
    },

    /* ---------- Varsler on this device (see PUSH in global.js) ----------
       A web page cannot read the computer's or phone's own notification settings. So "on" is only shown when
       it has been PROVED: the server sends a test message, the service worker reports that it arrived, and the member
       confirms that they saw it. If either step fails the switch goes back to "Nei" and the device-settings help shows.
       The proof is remembered on this device (localStorage 'push_verified'). */
    pushOn: false,
    pushBusy: false,
    pushVerifying: false,   // waiting for the test message
    pushAsking: false,      // asking "did you see it?"
    pushProblem: '',        // why the test failed: 'not-delivered' | 'not-seen' ('' = no problem). See PUSH.helpFor in global.js.
    pushVerified: false,
    get pushAvailability() { return PUSH.availability },
    /* The browser itself blocks this website, or the test failed. */
    get pushProblemKind() { return this.pushProblem || (PUSH.availability === 'denied' ? 'blocked' : '') },
    get pushProblemTitle() {
      return { blocked: 'Varsler er blokkert for denne siden i nettleseren.', 'not-delivered': 'Testvarselet nådde ikke nettleseren.', 'not-seen': 'Testvarselet kom fram, men ble ikke vist av enheten.' }[this.pushProblemKind] || '';
    },
    get pushHelp() { return PUSH.helpFor(this.pushProblemKind) },
    async loadPushState() {
      this.pushOn = false;
      this.pushVerified = false;
      if (PUSH.availability !== 'ok' || Notification.permission !== 'granted') return;
      try {
        const subscription = await PUSH.currentSubscription();
        this.pushOn = !!subscription && (await api.post('push-subscribe.php', { action: 'status', endpoint: subscription.endpoint })).subscribed;
        this.pushVerified = this.pushOn && localStorage.getItem('push_verified') === '1';
      } catch (error) { /* shows as off; turning it on again fixes it */ }
    },
    async setPush(wanted) {
      if (this.pushBusy || this.pushVerifying || wanted === this.pushOn) return;
      this.pushBusy = true;
      this.pushProblem = '';
      try {
        if (wanted) {
          const result = await PUSH.enable();
          this.pushOn = result === 'on';
          if (!this.pushOn) this.$store.ui.notify('Varsler er blokkert i nettleseren.', 'Følg stegene som vises under.');
        } else {
          await PUSH.disable();
          this.pushOn = false;
          this.pushVerified = false;
          localStorage.removeItem('push_verified');
          this.$store.ui.notify('Varsler er slått av på denne enheten.');
        }
      } catch (error) { this.$store.ui.fail(error); } finally { this.pushBusy = false; }
      if (wanted && this.pushOn) await this.verifyPush();
    },
    /* The same check on every device: send a test message, then ASK the member whether they saw it on the screen.
       Only "Ja" keeps notifications on; "Nei" turns them off and shows the steps for this device.
       The service worker also reports when the message reached the browser (pushArrived), but that is only used to pick
       the right steps: some devices (iPhone) do not always pass that report on, so it must not decide the answer. */
    async verifyPush() {
      if (this.pushVerifying) return;
      this.pushVerifying = true;
      this.pushAsking = false;
      this.pushProblem = '';
      this.pushArrived = false;
      listenForPush(() => { this.pushArrived = true; });
      try {
        const result = await api.post('push-subscribe.php', { action: 'test' });
        if (!result.sent) throw new Error('not delivered');
        this.pushAsking = true;
      } catch (error) {
        stopListeningForPush();
        await this.failPush('not-delivered', 'Testvarselet nådde ikke nettleseren.');
      } finally {
        this.pushVerifying = false;
      }
    },
    pushArrived: false,
    /* "Send på nytt" while the question is showing. */
    async resendPush() {
      this.pushArrived = false;
      try {
        const result = await api.post('push-subscribe.php', { action: 'test' });
        this.$store.ui.notify(result.sent ? 'Nytt testvarsel sendt.' : 'Varselet kom ikke fram.');
      } catch (error) { this.$store.ui.notify(error.message, 'Testvarselet ble ikke sendt.'); }
    },
    async confirmPush(seen) {
      this.pushAsking = false;
      stopListeningForPush();
      if (seen) {
        localStorage.setItem('push_verified', '1');
        this.pushVerified = true;
        this.$store.ui.notify('Varsler fungerer på denne enheten.');
      } else if (this.pushArrived) {
        await this.failPush('not-seen', 'Varselet ble ikke vist av enheten.');
      } else {
        await this.failPush('not-delivered', 'Varselet kom ikke fram.');
      }
    },
    /* Turns notifications off again, so the switch never claims something that does not work.
       kind says why (see PUSH.helpFor in global.js); the matching steps are shown under the switch. */
    async failPush(kind, message) {
      await PUSH.disable().catch(() => {});
      this.pushOn = false;
      this.pushVerified = false;
      this.pushProblem = kind;
      localStorage.removeItem('push_verified');
      this.$store.ui.notify(message, 'Varsler er slått av igjen.');
    },
    async sendTestPush() {
      try {
        const result = await api.post('push-subscribe.php', { action: 'test' });
        this.$store.ui.notify(result.sent ? 'Testvarsel sendt.' : 'Varselet kom ikke fram.', result.sent ? 'Det skal dukke opp om et øyeblikk.' : 'Slå varsler av og på igjen.');
      } catch (error) { this.$store.ui.notify(error.message, 'Testvarselet ble ikke sendt.'); }
    },
    async save() {
      try { await this.app.save('members', this.app.me.id, { email_level: this.emailLevel }); } catch (error) { this.$store.ui.fail(error); return; }
      this.$store.ui.notify(this.emailLevel === 'all' ? 'Lagret. Du får e-postvarsel om opptellinger og påminnelser.' : 'Lagret. Du får bare viktige meldinger på e-post.');
    },
    async resetPassword() {
      try { await api.post('password-request.php', { email: this.app.me.email }); } catch (error) { this.$store.ui.fail(error); return; }
      this.$store.ui.notify(`Vi har sendt en lenke til ${this.app.me.email}.`, 'Lenken virker i 1 time.');
    },
  };
}

/* ==================== Admin: Medlemmer (admin/medlemmer) ==================== */

const MEMBER_FIELDS = ['first_name', 'last_name', 'email', 'phone', 'voice_group', 'rank', 'status', 'joined_term', 'joined_year', 'left_term', 'left_year', 'roles', 'description'];


function adminMembersPage() {
  return withAdminTools({
    statusFilter: 'active',
    newMember: null,
    editedMember: null,
    init() {
      this.newMember = this.emptyMember();
      this.editedMember = this.emptyMember();
    },
    get listedMembers() {
      return this.db.members
        .filter(member => this.statusFilter === 'all' || member.status === this.statusFilter)
        .filter(member => this.matchesSearch(this.app.memberName(member), member.email))
        .sort((a, b) => this.app.memberName(a).localeCompare(this.app.memberName(b), 'nb'));
    },
    memberSummary(member) {
      const roles = member.roles.map(role => LABELS.roles[role]);
      return [LABELS.voices[member.voice_group], LABELS.ranks[member.rank], member.status === 'former' ? 'ypp.com.' : '', ...roles].filter(Boolean).join(', ');
    },
    emptyMember() {
      return {
        id: null, first_name: '', last_name: '', email: '', phone: '', voice_group: 'T1', rank: 'aspirant', status: 'active',
        joined_term: 'autumn', joined_year: this.app.today.getFullYear(), left_term: '', left_year: '', roles: [], description: '',
        image_file: '', new_image_name: '', new_image: null, submitted: false,
      };
    },
    memberErrors(form) {
      const errors = {};
      if (!form) return errors;
      const validYear = year => Number(year) >= 1950 && Number(year) <= 2030;
      if (!form.first_name.trim()) errors.first_name = 'Skriv inn fornavn.';
      if (!form.last_name.trim()) errors.last_name = 'Skriv inn etternavn.';
      // E-post is optional (some members have none). When given it must be valid and not used by someone else.
      const email = (form.email || '').trim().toLowerCase();
      if (email && !/^\S+@\S+\.\S+$/.test(email)) errors.email = 'Skriv inn en gyldig e-postadresse.';
      else if (email && this.db.members.some(member => member.id !== form.id && (member.email || '').toLowerCase() === email)) errors.email = 'Et annet medlem bruker allerede denne e-postadressen.';
      // The start year is optional too (not known for some old members), but a year that is given must be a real one.
      if (form.joined_year !== '' && form.joined_year !== null && !validYear(form.joined_year)) errors.joined_year = 'Skriv inn året medlemmet begynte, eller la feltet stå tomt.';
      if (form.status === 'former' && (!form.left_term || !validYear(form.left_year))) errors.left = 'Velg semester og år medlemmet sluttet. Det må med når status er ypp.com.';
      const admins = this.db.members.filter(member => member.roles.includes('admin'));
      if (form.id && !form.roles.includes('admin') && admins.length === 1 && admins[0].id === form.id) errors.roles = 'Dette er den siste med rollen Admin. Gi rollen til noen andre først.';
      return errors;
    },
    hasErrors(form) { return Object.keys(this.memberErrors(form)).length > 0 },
    /* The picked profile image is kept on the form and uploaded when the member is saved (saveImage). */
    pickImage(event, form) {
      const file = event.target.files[0];
      if (!file) return;
      form.new_image = file;
      form.new_image_name = file.name;
    },
    async saveImage(form, member) {
      if (form.new_image) await this.app.upload('profile', form.new_image, { member_id: member.id });
    },
    fieldsFromForm(form) {
      const fields = {};
      MEMBER_FIELDS.forEach(key => { fields[key] = Array.isArray(form[key]) ? [...form[key]] : form[key]; });
      fields.first_name = form.first_name.trim();
      fields.last_name = form.last_name.trim();
      fields.email = (form.email || '').trim().toLowerCase() || null;
      fields.phone = form.phone.trim() || null;
      fields.description = form.description.trim() || null;
      fields.voice_group = form.voice_group || null;
      const hasStart = form.joined_year !== '' && form.joined_year !== null;
      fields.joined_year = hasStart ? Number(form.joined_year) : null;
      fields.joined_term = hasStart ? (form.joined_term || null) : null;
      fields.left_term = form.status === 'former' ? form.left_term : null;
      fields.left_year = form.status === 'former' ? Number(form.left_year) : null;
      return fields;
    },
    /* A new member gets no usable password. The invitation is the same email as "Glemt passord":
       the member opens the link and chooses a password. */
    async addMember() {
      const form = this.newMember;
      form.submitted = true;
      if (this.hasErrors(form)) { this.focusFirstInvalidField(); return; }
      let member;
      try {
        member = await this.app.save('members', null, this.fieldsFromForm(form));
        await this.saveImage(form, member);
        if (member.email) await api.post('password-request.php', { email: member.email });
      } catch (error) { this.fail(error); return; }
      this.newMember = this.emptyMember();
      this.notify(member.email
        ? `${this.app.memberName(member)} er lagt til. Invitasjonen er sendt til ${member.email}.`
        : `${this.app.memberName(member)} er lagt til uten e-post. Ingen invitasjon er sendt.`);
    },
    editMember(member, event) {
      this.editedMember = { ...member, roles: [...member.roles], email: member.email || '', voice_group: member.voice_group || '', joined_term: member.joined_term || 'autumn', joined_year: member.joined_year || '', phone: member.phone || '', left_term: member.left_term || '', left_year: member.left_year || '', description: member.description || '', new_image_name: '', new_image: null, submitted: false };
      this.openDrawer('Rediger medlem', this.app.memberName(member), event);
    },
    async saveMember() {
      const form = this.editedMember;
      form.submitted = true;
      if (this.hasErrors(form)) { this.focusFirstInvalidField(); return; }
      let member;
      try {
        member = await this.app.save('members', form.id, this.fieldsFromForm(form));
        await this.saveImage(form, member);
      } catch (error) { this.fail(error); return; }
      this.closeDrawer();
      this.notify(`Endringene for ${this.app.memberName(member)} er lagret.`);
    },
    async sendNewInvitation() {
      if (!this.editedMember.email) { this.fail(new Error('Medlemmet har ingen e-postadresse. Skriv den inn og lagre først.')); return; }
      try { await api.post('password-request.php', { email: this.editedMember.email }); } catch (error) { this.fail(error); return; }
      this.notify(`Ny invitasjon er sendt til ${this.editedMember.email}.`);
    },
    deleteBlockedReason(form) {
      if (!form || !form.id) return '';
      if (form.id === this.app.currentMemberId) return 'Du kan ikke fjerne deg selv.';
      const admins = this.db.members.filter(member => member.roles.includes('admin'));
      if (admins.length === 1 && admins[0].id === form.id) return 'Den siste med rollen Admin kan ikke fjernes.';
      return '';
    },
    async deleteMember() {
      const member = this.app.member(this.editedMember.id);
      try { await this.app.remove('members', member.id); } catch (error) { this.fail(error); return; }
      this.closeDrawer(false);
      this.notify(`${this.app.memberName(member)} er fjernet fra medlemslista.`);
      this.$nextTick(() => document.querySelector('main h1').focus());
    },
  });
}

/* ==================== Admin: Styret (admin/styret) ==================== */

const semesterOrder = (year, term) => Number(year) * 2 + (term === 'autumn' ? 1 : 0);


function adminBoardPage() {
  return withAdminTools({
    newBoard: null,
    editedBoard: null,
    init() {
      this.newBoard = this.boardFormForNextSemester();
      this.editedBoard = this.boardFormFrom(this.app.currentBoard || {});
    },
    memberOptions(selectedId) {
      return this.db.members
        .filter(member => member.status === 'active' || member.id === selectedId)
        .sort((a, b) => this.app.memberName(a).localeCompare(this.app.memberName(b), 'nb'));
    },
    /* positions[key] = a LIST of people (a position can have two in one semester). There is always at least one (empty) row. */
    boardFormFrom(board) {
      const positions = {};
      LABELS.boardPositions.forEach(({ key }) => {
        const seats = this.app.boardSeats(board, key).map(seat => ({ member_id: seat.member_id, number: seat.number || '' }));
        positions[key] = seats.length ? seats : [{ member_id: '', number: '' }];
      });
      return { id: board.id || null, year: board.year || this.app.today.getFullYear(), term: board.term || 'autumn', positions, submitted: false };
    },
    boardFormForNextSemester() {
      const current = this.app.currentBoard;
      const form = this.boardFormFrom(current || {});
      form.id = null;
      if (current) {
        form.year = current.term === 'autumn' ? current.year + 1 : current.year;
        form.term = current.term === 'autumn' ? 'spring' : 'autumn';
      }
      return form;
    },
    previousBoard(form) {
      const order = semesterOrder(form.year, form.term);
      return this.app.boardsNewestFirst.find(board => board.id !== form.id && semesterOrder(board.year, board.term) < order);
    },
    /* The same person as in the previous board keeps the number; a new person gets the highest previous number + 1. */
    renumber(form, key, index = 0) {
      const entry = form.positions[key][index];
      if (!entry) return;
      if (!entry.member_id) { entry.number = ''; return; }
      const previousSeats = this.app.boardSeats(this.previousBoard(form), key).filter(seat => seat.number);
      if (!previousSeats.length) { entry.number = entry.number || 1; return; }
      const same = previousSeats.find(seat => seat.member_id === entry.member_id);
      entry.number = same ? same.number : Math.max(...previousSeats.map(seat => seat.number)) + 1;
    },
    /* Called by the member search on the Styret form (FORM must come last for the form templates). */
    renumberPosition(key, form, index = 0) { this.renumber(form, key, index) },
    renumberAll(form) { LABELS.boardPositions.forEach(({ key }) => form.positions[key].forEach((entry, index) => this.renumber(form, key, index))); },
    addSeat(form, key) { form.positions[key].push({ member_id: '', number: '' }); },
    removeSeat(form, key, index) {
      form.positions[key].splice(index, 1);
      if (!form.positions[key].length) form.positions[key].push({ member_id: '', number: '' });
    },
    boardErrors(form) {
      const errors = {};
      if (!form) return errors;
      if (!(Number(form.year) >= 1990 && Number(form.year) <= 2035)) errors.semester = 'Skriv inn et gyldig år.';
      else if (this.db.boards.some(board => board.id !== form.id && board.year === Number(form.year) && board.term === form.term)) errors.semester = `Det finnes allerede et styre for ${format.semesterLong(form.year, form.term)}. Rediger det i lista under.`;
      return errors;
    },
    columnsFromForm(form) {
      return { year: Number(form.year), term: form.term };
    },
    /* One board_members row per person. Empty rows and the same person twice on one position are left out. */
    seatsFromForm(form) {
      const rows = [];
      LABELS.boardPositions.forEach(({ key }) => {
        const seen = new Set();
        form.positions[key].forEach(entry => {
          if (!entry.member_id || seen.has(entry.member_id)) return;
          seen.add(entry.member_id);
          rows.push({ position_key: key, member_id: entry.member_id, number: Number(entry.number) || null, sort_order: seen.size });
        });
      });
      return { board_members: rows };
    },
    async addBoard() {
      const form = this.newBoard;
      form.submitted = true;
      if (Object.keys(this.boardErrors(form)).length) { this.focusFirstInvalidField(); return; }
      try { await this.app.save('boards', null, this.columnsFromForm(form), this.seatsFromForm(form)); } catch (error) { this.fail(error); return; }
      this.notify(`Styret for ${format.semesterLong(form.year, form.term)} er lagret.`);
      this.newBoard = this.boardFormForNextSemester();
    },
    editBoard(board, event) {
      this.editedBoard = this.boardFormFrom(board);
      this.openDrawer('Rediger styret', format.semesterLong(board.year, board.term), event);
    },
    async saveBoard() {
      const form = this.editedBoard;
      form.submitted = true;
      if (Object.keys(this.boardErrors(form)).length) { this.focusFirstInvalidField(); return; }
      try { await this.app.save('boards', form.id, this.columnsFromForm(form), this.seatsFromForm(form)); } catch (error) { this.fail(error); return; }
      this.closeDrawer();
      this.notify(`Styret for ${format.semesterLong(form.year, form.term)} er oppdatert.`);
    },
    async deleteBoard(board) {
      try { await this.app.remove('boards', board.id); } catch (error) { this.fail(error); return; }
      this.db.board_members = this.db.board_members.filter(seat => seat.board_id !== board.id);   // deleted with the board in the database
      this.confirmingDeleteId = null;
      this.notify(`Styret for ${format.semesterLong(board.year, board.term)} er slettet.`);
    },
  });
}

/* ==================== Admin: Opptellinger (admin/opptellinger) ==================== */

function latestThursdayOnOrBefore(date) {
  return addDays(date, -((date.getDay() - 4 + 7) % 7));
}

function adminAttendancePage() {
  return withAdminTools({
    rehearsalDate: '',
    presentIds: [],
    init() { this.loadDate(format.dateKey(latestThursdayOnOrBefore(this.app.today))); },
    get existingRow() { return this.db.attendance.find(row => row.rehearsal_date === this.rehearsalDate) },
    get historyRows() { return [...this.db.attendance].sort((a, b) => b.rehearsal_date.localeCompare(a.rehearsal_date)) },
    membersIn(voice) {
      // voice '' = active members whose voice group is not known
      return this.app.activeMembers.filter(member => (member.voice_group || '') === voice)
        .sort((a, b) => this.app.memberName(a).localeCompare(this.app.memberName(b), 'nb'));
    },
    presentCount(row) { return row.present_member_ids.filter(id => this.app.member(id)).length },
    loadDate(dateKey) {
      if (!dateKey) return;
      this.rehearsalDate = dateKey;
      const row = this.existingRow;
      this.presentIds = row ? [...row.present_member_ids] : [];
    },
    openRow(row) {
      this.loadDate(row.rehearsal_date);
      this.$refs.attendanceForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
      this.$nextTick(() => document.getElementById('rehearsal-date').focus({ preventScroll: true }));
    },
    async submitAttendance() {
      const presentIds = [...this.presentIds].sort((a, b) => a - b);
      const dateLabel = format.fullDate(format.parseDate(this.rehearsalDate));
      const row = this.existingRow;
      try {
        await this.app.save('attendance', row && row.id, row ? { present_member_ids: presentIds } : { rehearsal_date: this.rehearsalDate, present_member_ids: presentIds });
      } catch (error) { this.fail(error); return; }
      this.notify(row
        ? `Opptellingen for ${dateLabel} er oppdatert: ${presentIds.length} til stede.`
        : `Opptellingen for ${dateLabel} er sendt inn: ${presentIds.length} til stede.`);
    },
  });
}

/* ==================== Admin: Achievements (admin/achievements) ==================== */

const TRIGGER_LABELS = {
  practice_logged: 'Registrert øving',
  song_knowledge_updated: 'Endret sangkunnskap',
  attendance_saved: 'Lagret opptelling',
};

/* The achievements are fixed in api/_lib/achievements.php. Admins can only give them to members or take them away. */
function adminAchievementsPage() {
  return withAdminTools({
    editedAchievement: { key: '', title: '', description: '', image: '', is_secret: false },
    grantMemberId: '',
    get sortedAchievements() { return [...this.db.achievements].sort((a, b) => a.sort_order - b.sort_order) },
    triggerLabel(trigger) { return TRIGGER_LABELS[trigger] || trigger },
    earnedCount(achievement) { return this.db.member_achievements.filter(row => row.achievement_key === achievement.key).length },
    get holders() {
      return this.db.member_achievements
        .filter(row => row.achievement_key === this.editedAchievement.key)
        .map(row => ({ row, member: this.app.member(row.member_id) }))
        .filter(holder => holder.member)
        .sort((a, b) => b.row.created_at.localeCompare(a.row.created_at));
    },
    get membersWithout() {
      const holderIds = this.holders.map(holder => holder.member.id);
      return this.db.members.filter(member => !holderIds.includes(member.id))
        .sort((a, b) => (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1) || this.app.memberName(a).localeCompare(this.app.memberName(b), 'nb'));
    },
    editAchievement(achievement, event) {
      this.editedAchievement = { ...achievement };
      this.grantMemberId = '';
      this.openDrawer('Achievement', achievement.title, event);
    },
    async grant() {
      const member = this.app.member(Number(this.grantMemberId));
      if (!member) return;
      try {
        await this.app.save('member_achievements', null, { member_id: member.id, achievement_key: this.editedAchievement.key });
      } catch (error) { this.fail(error); return; }
      this.grantMemberId = '';
      this.notify(`${this.app.memberName(member)} har fått «${this.editedAchievement.title}».`);
    },
    async revoke(holder) {
      try { await this.app.remove('member_achievements', holder.row.id); } catch (error) { this.fail(error); return; }
      this.notify(`«${this.editedAchievement.title}» er fjernet fra ${this.app.memberName(holder.member)}.`);
    },
  });
}
