#!/usr/bin/env python3
"""Turns the member lists (CSV) into SQL that fills or corrects members and boards. Run on YOUR computer.

    python3 db/tools/import_csv.py \\
        --active-list  ~/Desktop/aktive_medlemmer.csv \\
        --active       ~/Desktop/1-Aktive-medlemmer-2027-01-01.csv \\
        --history      ~/Desktop/2-Medlemshistorie-2027-01-01.csv \\
        --boards       ~/Desktop/3-Styreoversikt-2027-01-01.csv \\
        [--aliases aliases.txt] [--out ~/Desktop/old_csv_import.sql] [--report ~/Desktop/medlemmer_rettelser.csv]

Then run the SQL AFTER 011_import_old_rest.sql, in the same database (see .info/MIGRATION.md, step 4b).
It also works on a database without the old site's data: everybody is then created from the lists.

The four files
  --history      every member ever (name, birth date, voice, decoration, first/last semester). Decides who exists.
  --active       the current members: phone, email, (birth date, used ONLY to match people; never written anywhere).
  --active-list  the current members: voice, name, rank, short description.
  --boards       the board of each semester: "<number> <full name>" per role.

What it fills in
  status, rank, joined/left semester, voice, phone, description on members; new rows for people that are not in the
  database yet; the whole boards table. The report at the end of the SQL lists everything that needs a person's eyes.

Rules (all guesses are also printed when you run the script):
  * EMPTY STAYS EMPTY. No email, phone, voice group or start semester in the lists = NULL in the database. Nothing is
    made up (no placeholder emails). Needs migration 017_optional_member_fields.sql.
  * Status: last semester "Aktiv" = active, otherwise former.
  * Rank: the active list if the person is on it. Otherwise the decoration (Dekor) in the history: no star = Aspirant,
    Knekt or Ridder (the file does not say which: up to 1 semester = Knekt, more = Ridder; marked as a guess in the
    report), one star = Ridder av 1. klasse, two = Kommandørridder, three = Storridder.
  * Left semester = the last semester in the history.
  * Boards: a position can have two people in one semester ("9 Kari Nordmann 10 Ola Hansen" in one cell): all are
    registered (table board_members, needs 001 of 01.01.2027 or migration 018).
  * Everybody gets show_public = 1 (shown on the public page). A member who does not want it turns it off in their
    profile, or mails the admin, who turns it off.
  * Birth dates and study places are NOT stored.

Also writes a list of everything a person should look at or fix (missing or conflicting data) as a CSV
(--report, default: medlemmer_rettelser.csv next to the history file). It holds names: never commit it.

--aliases: optional text file for names that do not match. One line per name, "name in one file = name in the history",
for example:   Jon "Jonny" Hansen = Jon Hansen
"""
import argparse
import collections
import csv
import difflib
import re
import sys
import unicodedata
from pathlib import Path


def read(path):
    with open(Path(path).expanduser(), encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f))


def norm(text):
    text = unicodedata.normalize('NFC', text or '').lower().replace('-', ' ')
    text = text.replace('å', 'aa')   # Årvik = Aarvik in Norwegian
    text = re.sub(r'["“”„«»]', '', text)
    return re.sub(r'\s+', ' ', text).strip()


def name_key(full):
    tokens = norm(full).split(' ') if norm(full) else []
    return f'{tokens[0]}|{tokens[-1]}' if tokens else ''


def semester(text):
    m = re.match(r'^\s*(\d{4})\s*([HV])\s*$', text or '')
    if not m:
        return None
    return int(m.group(1)), 'autumn' if m.group(2) == 'H' else 'spring'


def board_semester(text):
    m = re.match(r'^\s*([HV])\s*(\d{2})\s*$', text or '')
    if not m:
        return None
    yy = int(m.group(2))
    return (1900 + yy if yy >= 90 else 2000 + yy), 'autumn' if m.group(1) == 'H' else 'spring'


def voice(text):
    t = re.sub(r'[\s.]', '', (text or '').lower())
    return {'1tenor': 'T1', '2tenor': 'T2', '1bass': 'B1', '2bass': 'B2', 'dirigent': 'DIR'}.get(t)


RANK_WORDS = {'knekt': 'knekt', 'ridder': 'ridder', 'ridderav1.klasse': 'ridder_1st_class',
              'kommandørridder': 'kommandorridder', 'storridder': 'storridder', 'aspirant': 'aspirant'}


def rank_from_list(text):
    return RANK_WORDS.get(re.sub(r'\s+', '', (text or '').lower()))


def sql(value):
    if value is None:
        return 'NULL'
    if isinstance(value, int):
        return str(value)
    return "'" + str(value).replace('\\', '\\\\').replace("'", "''") + "'"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--active-list', required=True)
    ap.add_argument('--active', required=True)
    ap.add_argument('--history', required=True)
    ap.add_argument('--boards', required=True)
    ap.add_argument('--aliases')
    ap.add_argument('--fixes', help='text file with corrections, one per line: "Full name: status=former"')
    ap.add_argument('--db', default='armeriddereno05', help='database name for the USE line (default: the Domeneshop dev database)')
    ap.add_argument('--out', default=None)
    ap.add_argument('--report', default=None, help='CSV with everything a person should check (default: next to the history file)')
    args = ap.parse_args()

    history = read(args.history)
    active = read(args.active)
    active_list = read(args.active_list)
    boards = read(args.boards)
    notes = []   # things a person must look at
    todo = []    # the same, as rows for the CSV report: (type, who, field, problem)

    def flag(kind, who, field, problem):
        todo.append((kind, who, field, problem))
        notes.append(f'{who}: {field}: {problem}' if who else f'{field}: {problem}')

    aliases = {}
    if args.aliases:
        for line in Path(args.aliases).expanduser().read_text(encoding='utf-8').splitlines():
            if '=' in line and not line.strip().startswith('#'):
                left, right = line.split('=', 1)
                aliases[norm(left)] = norm(right)

    fuzzy_hits = []   # (name asked for, index of the person it was matched to by similar spelling)

    def canon(full):
        return aliases.get(norm(full), norm(full))

    # ---- people = the history, in file order. Index = position. ----
    people = []
    for r in history:
        given, surname = r['Fornavn'].strip(), r['Etternavn'].strip()
        first, last = semester(r['Første semester']), (None if r['Siste semester'].strip() == 'Aktiv' else semester(r['Siste semester']))
        people.append({
            'given': given, 'surname': surname, 'birth': r['Fødselsdato'].strip(),
            'voice': voice(r['Stemmegruppe']), 'stars': r['Dekor'].count('⛊'),
            'first': first, 'last': last, 'active': r['Siste semester'].strip() == 'Aktiv',
            'semesters': int(r['Antall semester'] or 0), 'email': None, 'phone': None, 'desc': None, 'rank_list': None,
            'source': 'history',
        })
        who = f'{given} {surname}'
        people[-1]['voice_raw'] = r['Stemmegruppe']
        if first is None:
            flag('medlem', who, 'Første semester', f'Mangler eller forstås ikke ("{r["Første semester"]}"). Importert uten startsemester.')
        if not people[-1]['active'] and last is None:
            flag('medlem', who, 'Siste semester', f'Forstås ikke ("{r["Siste semester"]}"). Importert uten sluttsemester.')

    by_key = collections.defaultdict(list)
    by_swapped = collections.defaultdict(list)   # the history sometimes has first and last name in the wrong columns
    by_birth = collections.defaultdict(list)
    for i, p in enumerate(people):
        by_key[name_key(f"{p['given']} {p['surname']}")].append(i)
        by_key['full|' + norm(f"{p['given']} {p['surname']}")].append(i)
        by_swapped[name_key(f"{p['surname']} {p['given']}")].append(i)
        by_swapped['full|' + norm(f"{p['surname']} {p['given']}")].append(i)
        if p['birth']:
            by_birth[p['birth']].append(i)

    def find_person(full, birth=None):
        """Index of the one person in the history this name (and birth date) points at, or None."""
        name = canon(full)
        if birth and len(by_birth.get(birth, [])) == 1:
            return by_birth[birth][0]
        for key in ('full|' + name, name_key(name)):
            hits = by_key.get(key, [])
            if birth:
                hits = [i for i in hits if people[i]['birth'] in ('', birth)] or hits
            if len(hits) == 1:
                return hits[0]
            if len(hits) > 1:
                return -1   # ambiguous
        for key in ('full|' + name, name_key(name)):
            hits = by_swapped.get(key, [])
            if len(hits) == 1:
                people[hits[0]]['swapped'] = True
                return hits[0]
        # Last try: same first name, a surname that is almost the same (typo, Smestad/Smedstad, Jansson/Johansson).
        # The middle name and nickname are ignored. Only accepted when exactly one person fits. Listed in the report.
        tokens = name.split(' ')
        if len(tokens) >= 2:
            first, last = tokens[0], tokens[-1]
            fits = []
            for i, p in enumerate(people):
                given_tokens, surname_tokens = norm(p['given']).split(), norm(p['surname']).split()
                if not given_tokens or not surname_tokens:
                    continue
                if given_tokens[0] == first and difflib.SequenceMatcher(None, surname_tokens[-1], last).ratio() >= 0.75:
                    fits.append(i)
            if len(fits) == 1:
                fuzzy_hits.append((full, fits[0]))
                return fits[0]
        return None

    def add_extra(full, source):
        parts = full.strip().split(' ')
        people.append({'given': ' '.join(parts[:-1]) or full, 'surname': parts[-1] if len(parts) > 1 else '', 'birth': '',
                       'voice': None, 'stars': 0, 'first': None, 'last': None, 'active': False, 'semesters': 0,
                       'email': None, 'phone': None, 'desc': None, 'rank_list': None, 'source': source,
                       'rank': 'ridder', 'rank_guess': True})
        return len(people) - 1

    # ---- current members: phone, email ----
    for r in active:
        idx = find_person(r['Navn'], r['Fødselsdato'].strip())
        if idx is None or idx == -1:
            flag('aktiv liste', r['Navn'], 'Navn', f'Finnes ikke i medlemshistorien ({"flere treff" if idx == -1 else "ingen treff"}). Telefon og e-post er ikke importert. Rett navnet eller legg til en alias.')
            continue
        p = people[idx]
        phone = re.sub(r'[^\d+]', '', r['Telefonnummer'] or '')
        p['phone'] = phone[:20] or None
        p['email'] = (r['E-post'] or '').strip().lower() or None
        p['in_active_file'] = True
        if not p['active']:
            flag('medlem', f'{p["given"]} {p["surname"]}', 'Status', 'Står i aktivlisten, men medlemshistorien sier at personen har sluttet. Satt til aktiv.')
            p['active'] = True
            p['last'] = None

    # ---- current members: rank, description, voice check ----
    for r in active_list:
        idx = find_person(r['navn'])
        if idx is None or idx == -1:
            flag('aktiv liste', r['navn'], 'Navn', f'Finnes ikke i medlemshistorien ({"flere treff" if idx == -1 else "ingen treff"}). Rang og beskrivelse er ikke importert. Rett navnet eller legg til en alias.')
            continue
        p = people[idx]
        p['in_active_list'] = True
        p['rank_list'] = rank_from_list(r['rang'])
        if p['rank_list'] is None and (r['rang'] or '').strip():
            flag('medlem', r['navn'], 'Rang', f'Forstås ikke ("{r["rang"]}"). Rangen er utledet fra medlemshistorien i stedet.')
        p['desc'] = (r['beskrivelse'] or '').strip() or None
        list_voice = voice(r['stemme'])
        if list_voice and not p['voice']:
            p['voice'] = list_voice   # the active list fills a gap in the history
            p['voice_from_list'] = True
        elif list_voice and list_voice != p['voice']:
            flag('medlem', r['navn'], 'Stemmegruppe', f'Aktivlisten sier {list_voice}, medlemshistorien sier {p["voice"]}. Historien brukes.')
        if not p['active']:
            p['active'] = True
            p['last'] = None

    # ---- corrections from a person (--fixes). They win over the lists. ----
    if args.fixes:
        for line in Path(args.fixes).expanduser().read_text(encoding='utf-8').splitlines():
            line = line.strip()
            if not line or line.startswith('#') or ':' not in line:
                continue
            who_fix, setting = line.rsplit(':', 1)
            idx = find_person(who_fix.strip())
            if idx is None or idx == -1:
                flag('rettelse', who_fix.strip(), 'Navn', 'Rettelsen i --fixes treffer ingen (eller flere) i medlemshistorien.')
            elif setting.strip() == 'status=former':
                people[idx]['active'] = False
                people[idx]['last'] = None   # when he left is not known: stays empty
            else:
                flag('rettelse', who_fix.strip(), 'Rettelse', f'Forstås ikke: "{setting.strip()}". Bare status=former støttes.')

    for p in people:
        if p.get('swapped'):
            flag('medlem', f'{p["surname"]} {p["given"]}', 'Navn', f'Fornavn og etternavn står i feil kolonner i medlemshistorien. Byttet til "{p["surname"]} {p["given"]}". Sjekk om flere rader har samme feil.')
            p['given'], p['surname'] = p['surname'], p['given']
    for p in people:
        who = f'{p["given"]} {p["surname"]}'
        if p['voice'] is None:
            flag('medlem', who, 'Stemmegruppe', f'Mangler eller forstås ikke ("{p.get("voice_raw", "")}"). Importert uten stemmegruppe.')
        if p['active']:
            if not p['email']:
                flag('medlem', who, 'E-post', 'Aktivt medlem uten e-post. Kan ikke logge inn eller få e-post før en admin legger den inn.')
            if not p['phone']:
                flag('medlem', who, 'Telefon', 'Aktivt medlem uten telefonnummer.')
            if not p.get('in_active_file'):
                flag('medlem', who, 'Aktivliste', 'Står som aktiv i historien, men ikke i 1-Aktive-medlemmer. Ingen e-post eller telefon.')
            if not p.get('in_active_list'):
                flag('medlem', who, 'Aktivliste', 'Står som aktiv i historien, men ikke i aktive_medlemmer (rang og beskrivelse mangler).')
    for p in people:
        p['rank_guess'] = False
        if p['rank_list']:
            p['rank'] = p['rank_list']
        elif p['stars'] >= 3:
            p['rank'] = 'storridder'
        elif p['stars'] == 2:
            p['rank'] = 'kommandorridder'
        elif p['stars'] == 1:
            p['rank'] = 'ridder_1st_class'
        else:
            # No star: Dekor cannot tell aspirant, knekt and ridder apart. Guess from the number of semesters.
            p['rank'] = 'knekt' if p['semesters'] <= 1 else 'ridder'
            p['rank_guess'] = True
            if p['active']:
                flag('medlem', f'{p["given"]} {p["surname"]}', 'Rang', f'Aktivt medlem uten rang i aktivlisten og uten stjerner i historien. Gjettet {p["rank"]}.')

    # ---- boards ----
    board_rows, board_notes = [], []
    extras = {}   # normalised name -> index of a person made from a board cell only
    roles = ['Rittmester', 'Paragrafrytter', 'Finansridder', 'Noteridder', 'Lagersjef', 'Dirigent']
    for r in boards:
        sem = board_semester(r['Semester'])
        if sem is None:
            flag('styre', r['Semester'], 'Semester', 'Forstås ikke. Raden er ikke importert.')
            continue
        row = {'sem': sem}
        for role in roles:
            # A cell can hold more than one person ("9 Kari Nordmann 10 Ola Hansen"): all of them get the position.
            row[role] = []   # list of (member index, number)
            cell = (r[role] or '').strip()
            persons = [x.strip() for x in re.split(r'[\r\n]+|\s+(?=\d+\s+\S)', cell) if x.strip()]
            for person in persons:
                m = re.match(r'^(\d+)\s+(.*)$', person)
                if not m:
                    flag('styre', f'{r["Semester"]} {role}', 'Celle', f'Kan ikke leses: "{person}". Forventet "<nummer> <navn>". Personen er ikke lagt inn.')
                    continue
                number, name = int(m.group(1)), m.group(2)
                idx = find_person(name)
                if idx == -1:
                    flag('styre', f'{r["Semester"]} {role}', 'Navn', f'"{name}" har flere treff i medlemshistorien. Personen er ikke lagt inn i styret. Legg til en alias.')
                elif idx is None and len(name.split()) >= 2:
                    # Not in the member history at all: still a real person on a real board. Make a former member with only the name.
                    extra = extras.get(norm(name))
                    if extra is None:
                        extra = extras[norm(name)] = add_extra(name, 'board')
                        flag('styre', f'{r["Semester"]} {role}', 'Navn', f'"{name}" finnes ikke i medlemshistorien. Opprettet som tidligere medlem med bare navn (ingen stemme, semester eller rang). Hvis dette er en stavemåte av et eksisterende medlem: legg til en alias og kjør på nytt.')
                    row[role].append((extra, number))
                elif idx is None:
                    flag('styre', f'{r["Semester"]} {role}', 'Navn', f'"{name}" kan ikke brukes som navn. Personen er ikke lagt inn i styret.')
                else:
                    row[role].append((idx, number))
        board_rows.append(row)

    for asked, idx in sorted(set(fuzzy_hits)):
        flag('navn', asked, 'Navn', f'Ikke eksakt treff. Brukt "{people[idx]["given"]} {people[idx]["surname"]}" (lik stavemåte, samme fornavn). Sjekk at det er samme person, ellers skriv en alias.')

    # ---- which people go in the database: everybody with a name. Missing voice / start semester stay empty (NULL). ----
    export = [i for i, p in enumerate(people) if (p['given'] or p['surname'])]
    exported = set(export)

    out = []
    w = out.append
    w('-- Generated by db/tools/import_csv.py. HOLDS PERSONAL DATA: never commit it, delete it when done.')
    w('-- Run in ONE session, AFTER 011_import_old_rest.sql, in the DEV database. Put its name on the USE line.')
    w(f'USE `{args.db}`;')
    w('SET NAMES utf8mb4;')
    w("SET @STOP_this_is_the_live_database_choose_the_dev_database = IF(DATABASE() IN ('armeriddere', 'armeriddere3'), (SELECT 1 UNION SELECT 2), 1);")
    w("SET @STOP_no_board_members_table_run_001_or_018 = IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'board_members'), 1, (SELECT 1 UNION SELECT 2));")
    w("SET @STOP_run_017_optional_member_fields_first = IF((SELECT IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'members' AND COLUMN_NAME = 'email') = 'YES', 1, (SELECT 1 UNION SELECT 2));")
    w("SET @STOP_no_members_table = IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'members'), 1, (SELECT 1 UNION SELECT 2));")
    w('')
    w('CREATE TEMPORARY TABLE _csv (')
    w('  idx int NOT NULL PRIMARY KEY, given varchar(100) NOT NULL, surname varchar(100) NOT NULL, k varchar(200) COLLATE utf8mb4_bin NOT NULL,')
    w('  voice varchar(3) NULL, email varchar(255) NULL, phone varchar(20) NULL,')
    w('  description text NULL, `rank` varchar(20) NOT NULL, status varchar(10) NOT NULL,')
    w('  j_year smallint NULL, j_term varchar(6) NULL, l_year smallint NULL, l_term varchar(6) NULL,')
    w('  show_public tinyint NOT NULL, member_id int NULL')
    w(') DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;')
    w('INSERT INTO _csv (idx, given, surname, k, voice, email, phone, description, `rank`, status, j_year, j_term, l_year, l_term, show_public) VALUES')
    values = []
    for i in export:
        p = people[i]
        jy, jt = p['first'] if p['first'] else (None, None)
        ly, lt = p['last'] if p['last'] else (None, None)
        values.append('  (' + ', '.join([
            str(i), sql(p['given']), sql(p['surname']), sql(name_key(f"{p['given']} {p['surname']}")), sql(p['voice']),
            sql(p['email']), sql(p['phone']), sql(p['desc']), sql(p['rank']),
            sql('active' if p['active'] else 'former'), sql(jy), sql(jt), sql(ly), sql(lt), '1']) + ')')
    w(',\n'.join(values) + ';')
    w('')
    w('-- 1. Same email = same person.')
    w('UPDATE _csv c JOIN members m ON m.email = c.email SET c.member_id = m.id WHERE c.email IS NOT NULL;')
    w('-- 2. Same first + last name, when exactly one person in each list has it, and the member is not taken already.')
    w("CREATE TEMPORARY TABLE _ckey AS SELECT k FROM _csv GROUP BY k HAVING COUNT(*) = 1;")
    w("CREATE TEMPORARY TABLE _taken AS SELECT member_id AS id FROM _csv WHERE member_id IS NOT NULL;")
    w("CREATE TEMPORARY TABLE _mkey AS")
    w("  SELECT CONCAT(SUBSTRING_INDEX(REPLACE(LOWER(TRIM(first_name)), '-', ' '), ' ', 1), '|', SUBSTRING_INDEX(REPLACE(LOWER(TRIM(last_name)), '-', ' '), ' ', -1)) COLLATE utf8mb4_bin AS k, MIN(id) AS id")
    w("  FROM members WHERE id NOT IN (SELECT id FROM _taken) GROUP BY 1 HAVING COUNT(*) = 1;")
    w('UPDATE _csv c JOIN _ckey ck ON ck.k = c.k JOIN _mkey mk ON mk.k = c.k SET c.member_id = mk.id WHERE c.member_id IS NULL;')
    w('')
    w('SET @matched = (SELECT COUNT(*) FROM _csv WHERE member_id IS NOT NULL);')
    w('-- 3. People already in the database: the lists are right about status, rank and the left semester. A value that is EMPTY in')
    w('--    the lists never erases one that is already in the database (voice, start semester, phone, email, description).')
    w('UPDATE members m JOIN _csv c ON c.member_id = m.id SET')
    w("  m.status = c.status, m.`rank` = c.`rank`, m.voice_group = COALESCE(c.voice, m.voice_group),")
    w("  m.joined_year = COALESCE(c.j_year, m.joined_year), m.joined_term = COALESCE(c.j_term, m.joined_term),")
    w('  m.left_year = c.l_year, m.left_term = c.l_term, m.phone = COALESCE(c.phone, m.phone), m.description = COALESCE(c.description, m.description);')
    w('')
    w('-- 4. Everybody else is new. Inserted in one statement ordered by idx: the new ids are consecutive from LAST_INSERT_ID().')
    w('CREATE TEMPORARY TABLE _new (idx int NOT NULL PRIMARY KEY, n int NOT NULL);')
    w('SET @n = 0;')
    w('INSERT INTO _new (idx, n) SELECT idx, (@n := @n + 1) FROM _csv WHERE member_id IS NULL ORDER BY idx;')
    w('SET @new_count = (SELECT COUNT(*) FROM _new);')
    w("INSERT INTO members (email, first_name, last_name, voice_group, status, `rank`, roles, joined_year, joined_term, left_year, left_term,")
    w("                     phone, description, show_public, email_level)")
    w("SELECT c.email, c.given, c.surname, c.voice, c.status, c.`rank`, '[]', c.j_year, c.j_term, c.l_year, c.l_term, c.phone, c.description, c.show_public, 'all'")
    w('FROM _csv c JOIN _new n ON n.idx = c.idx ORDER BY c.idx;')
    w('SET @first_new_id = LAST_INSERT_ID();')
    w('UPDATE _csv c JOIN _new n ON n.idx = c.idx SET c.member_id = @first_new_id + n.n - 1;')
    w('-- Check that the ids were handed out one after the other (stops the script with an error if not).')
    w("SET @STOP_new_ids_not_consecutive = IF(@new_count = 0 OR (SELECT COUNT(*) FROM _csv c JOIN members m ON m.id = c.member_id WHERE c.idx IN (SELECT idx FROM _new) AND m.first_name = c.given AND m.last_name = c.surname) = @new_count, 1, (SELECT 1 UNION SELECT 2));")
    w('')
    w('-- 5. Boards. Replaces anything in the table (nobody has edited it yet).')
    w('DELETE FROM boards;   -- board_members goes with it (ON DELETE CASCADE)')
    for row in board_rows:
        year, term = row['sem']
        w(f'INSERT INTO boards (year, term) VALUES ({year}, {sql(term)});')
        w('SET @board = LAST_INSERT_ID();')
        for role, key in zip(roles, ['rittmester', 'paragrafrytter', 'finansridder', 'noteridder', 'lagersjef', 'dirigent']):
            seen = set()
            for idx, number in row[role]:
                if idx not in exported or idx in seen:
                    continue
                seen.add(idx)
                w(f"INSERT INTO board_members (board_id, position_key, member_id, number, sort_order) "
                  f"SELECT @board, '{key}', member_id, {number if number is not None else 'NULL'}, {len(seen)} FROM _csv WHERE idx = {idx};")
    w('')
    w('-- ==================== Report ====================')
    w("SELECT 'people in the lists' AS what, COUNT(*) AS n FROM _csv UNION ALL")
    w("SELECT 'matched to a member already in the database', @matched UNION ALL")
    w("SELECT 'members now', COUNT(*) FROM members UNION ALL")
    w("SELECT 'active', COUNT(*) FROM members WHERE status = 'active' UNION ALL")
    w("SELECT 'former', COUNT(*) FROM members WHERE status = 'former' UNION ALL")
    w("SELECT 'without email (cannot log in)', COUNT(*) FROM members WHERE email IS NULL UNION ALL")
    w("SELECT 'without voice group', COUNT(*) FROM members WHERE voice_group IS NULL UNION ALL")
    w("SELECT 'without start semester', COUNT(*) FROM members WHERE joined_year IS NULL UNION ALL")
    w("SELECT 'shown on the public page', COUNT(*) FROM members WHERE show_public = 1 UNION ALL")
    w("SELECT 'boards', COUNT(*) FROM boards UNION ALL")
    w("SELECT 'board seats (people on positions)', COUNT(*) FROM board_members;")
    w("-- Members that were in the old database but in none of the lists (check them by hand; probably test users or duplicates):")
    w("SELECT id, first_name, last_name, status FROM members WHERE id NOT IN (SELECT member_id FROM _csv WHERE member_id IS NOT NULL) AND is_owner = 0;")
    w("-- Names the database could not tell apart (same first and last name twice), left as new people:")
    w("SELECT given, surname, COUNT(*) AS n FROM _csv GROUP BY k, given, surname HAVING COUNT(*) > 1;")

    out_path = Path(args.out).expanduser() if args.out else Path(args.history).expanduser().parent / 'old_csv_import.sql'
    out_path.write_text('\n'.join(out) + '\n', encoding='utf-8')

    counts = collections.Counter(people[i]['rank'] for i in export)
    print(f'Wrote {out_path}')
    print(f'People in the SQL: {len(export)} of {len(people)} (everyone with a name).')
    print(f'Without voice group: {sum(1 for i in export if not people[i]["voice"])}; without start semester: {sum(1 for i in export if not people[i]["first"])}; '
          f'without email: {sum(1 for i in export if not people[i]["email"])}; rank guessed (no star, not on the active list): {sum(1 for i in export if people[i]["rank_guess"])}')
    print(f'Active: {sum(1 for i in export if people[i]["active"])}; former: {sum(1 for i in export if not people[i]["active"])}')
    print('Ranks:', dict(counts))
    print(f'Boards: {len(board_rows)} semesters')
    report_path = Path(args.report).expanduser() if args.report else Path(args.history).expanduser().parent / 'medlemmer_rettelser.csv'
    with open(report_path, 'w', encoding='utf-8-sig', newline='') as f:   # utf-8-sig and ';' so Excel opens it directly
        writer = csv.writer(f, delimiter=';')
        writer.writerow(['Type', 'Hvem', 'Felt', 'Problem', 'Riktig verdi (fyll ut)'])
        for row in sorted(todo, key=lambda x: (x[0], x[1], x[2])):
            writer.writerow([*row, ''])
    guessed = sum(1 for i in export if people[i]['rank_guess'] and not people[i]['active'])
    print(f'\n{len(todo)} thing(s) to look at, written to {report_path} (names inside: do not commit):')
    for n in notes:
        print(' -', n)
    print(f'\nNot in the list above: {guessed} former members have rank guessed from the number of semesters (no star in Dekor).')


if __name__ == '__main__':
    sys.exit(main())
