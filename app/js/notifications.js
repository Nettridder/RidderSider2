/* Admin pages for notifications and events: admin/varsler and admin/arrangement.
   Needs js/global.js first. Server side: api/send-notification.php, api/cron/dispatch.php, api/_lib/notify.php. */

/* "2026-12-24 18:00:00" -> "24. des 18:00" */
const formatDateTime = text => text ? `${format.dayMonth(format.parseDate(text))} ${text.slice(11, 16)}` : '';
const TARGET_LABELS = () => ({ all: 'Alle aktive', ...LABELS.voices });

/* ==================== Admin: Varsler (admin/varsler) ==================== */

function adminNotificationsPage() {
  return withAdminTools({
    form: { title: '', body: '', url: '', target: 'all', schedule: false, send_at: '', submitted: false },
    sending: false,
    TARGETS: ['all', 'T1', 'T2', 'B1', 'B2', 'DIR'],
    targetLabel(target) { return TARGET_LABELS()[target] || target },
    get history() { return [...this.db.notifications].sort((a, b) => b.id - a.id) },
    get songs() { return [...this.db.songs].sort((a, b) => a.name.localeCompare(b.name, 'nb')) },
    get subscriberHint() { return 'Varselet går til medlemmer som har slått på varsler under Profil > Innstillinger.' },
    formatDateTime,

    /* Fills in the "practice these songs" message. Pick songs with the search field below it. */
    useSongTemplate() {
      this.form.title = 'Øv på disse sangene';
      this.form.body = 'Husk å øve på:\n';
      this.form.url = 'noter/sanger.html';
    },
    addSong(id) {
      const song = this.db.songs.find(entry => entry.id === id);
      if (!song) return;
      const body = this.form.body.replace(/\s+$/, '');
      this.form.body = (body ? body + '\n' : '') + '• ' + song.name;
      if (!this.form.url) this.form.url = 'noter/sanger.html';
    },
    errors() {
      const errors = {};
      const form = this.form;
      if (!form.title.trim()) errors.title = 'Skriv en tittel.';
      else if (form.title.trim().length > 100) errors.title = 'Maks 100 tegn.';
      if (!form.body.trim()) errors.body = 'Skriv selve meldingen.';
      else if (form.body.trim().length > 1000) errors.body = 'Maks 1000 tegn.';
      if (form.url.trim() && !/^(https:\/\/\S+|[A-Za-z0-9_./?=&#%-]+)$/.test(form.url.trim())) errors.url = 'Skriv en lenke i appen (f.eks. noter/sanger.html) eller en full https-adresse.';
      if (form.schedule && !form.send_at) errors.send_at = 'Velg når varselet skal sendes.';
      return errors;
    },
    async send() {
      if (this.sending) return;
      this.form.submitted = true;
      if (Object.keys(this.errors()).length) { this.focusFirstInvalidField(); return; }
      this.sending = true;
      try {
        const form = this.form;
        const result = await api.post('send-notification.php', {
          title: form.title.trim(), body: form.body.trim(), url: form.url.trim(), target: form.target,
          send_at: form.schedule ? form.send_at : '',
        });
        this.db.notifications.push(result.row);
        this.notify(result.row.status === 'sent'
          ? `Sendt til ${result.row.sent_count || 0} ${result.row.sent_count === 1 ? 'enhet' : 'enheter'}.`
          : `Planlagt til ${formatDateTime(result.row.send_at)}.`);
        this.form = { title: '', body: '', url: '', target: 'all', schedule: false, send_at: '', submitted: false };
      } catch (error) { this.notify(error.message); } finally { this.sending = false; }
    },
    async cancel(notification) {
      try { await this.app.remove('notifications', notification.id); } catch (error) { this.fail(error); return; }
      this.confirmingDeleteId = null;
      this.notify('Det planlagte varselet er avlyst.');
    },
    statusLabel(notification) {
      if (notification.status === 'sent') return `Sendt ${formatDateTime(notification.sent_at)} til ${notification.sent_count || 0}`;
      return `Planlagt ${formatDateTime(notification.send_at)}`;
    },
  });
}

/* ==================== Admin: Arrangement (admin/arrangement) ==================== */

function adminEventsPage() {
  return withAdminTools({
    newEvent: null,
    editedEvent: null,
    init() {
      this.newEvent = this.emptyEvent();
      this.editedEvent = this.emptyEvent();
    },
    emptyEvent() { return { id: null, title: '', starts_at: '', location: '', description: '', remind_day_before: true, submitted: false } },
    formatDateTime,
    /* The database has "2026-12-24 18:00:00", the datetime-local field wants "2026-12-24T18:00" (see editEvent). */
    isUpcoming(event) { return new Date(event.starts_at.replace(' ', 'T')) >= new Date(new Date().setHours(0, 0, 0, 0)) },
    get upcoming() { return this.db.events.filter(event => this.isUpcoming(event) && this.matchesSearch(event.title, event.location)).sort((a, b) => a.starts_at.localeCompare(b.starts_at)) },
    get past() { return this.db.events.filter(event => !this.isUpcoming(event) && this.matchesSearch(event.title, event.location)).sort((a, b) => b.starts_at.localeCompare(a.starts_at)) },
    eventErrors(form) {
      const errors = {};
      if (!form) return errors;
      if (!form.title.trim()) errors.title = 'Skriv inn en tittel.';
      if (!form.starts_at) errors.starts_at = 'Velg dato og klokkeslett.';
      return errors;
    },
    fieldsFromForm(form) {
      return {
        title: form.title.trim(), starts_at: form.starts_at.replace('T', ' ') + ':00', location: form.location.trim() || null,
        description: form.description.trim() || null, remind_day_before: !!form.remind_day_before,
      };
    },
    async addEvent() {
      const form = this.newEvent;
      form.submitted = true;
      if (Object.keys(this.eventErrors(form)).length) { this.focusFirstInvalidField(); return; }
      try { await this.app.save('events', null, this.fieldsFromForm(form)); } catch (error) { this.fail(error); return; }
      this.notify(`«${form.title.trim()}» er lagt til.`);
      this.newEvent = this.emptyEvent();
    },
    editEvent(event, openEvent) {
      this.editedEvent = { ...event, starts_at: event.starts_at.slice(0, 16).replace(' ', 'T'), location: event.location || '', description: event.description || '', remind_day_before: !!event.remind_day_before, submitted: false };
      this.openDrawer('Rediger arrangement', event.title, openEvent);
    },
    async saveEvent() {
      const form = this.editedEvent;
      form.submitted = true;
      if (Object.keys(this.eventErrors(form)).length) { this.focusFirstInvalidField(); return; }
      try { await this.app.save('events', form.id, this.fieldsFromForm(form)); } catch (error) { this.fail(error); return; }
      this.closeDrawer();
      this.notify('Arrangementet er lagret.');
    },
    async deleteEvent(event) {
      try { await this.app.remove('events', event.id); } catch (error) { this.fail(error); return; }
      this.confirmingDeleteId = null;
      this.notify('Arrangementet er slettet.');
    },
  });
}
