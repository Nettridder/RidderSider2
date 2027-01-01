# RidderSider2

Nettsiden og den interne appen til Mannskoret Arme Riddere (armeriddere.no).

- Frontend: vanlig HTML + JS + Alpine.js. Ingen byggesteg.
- Backend: et tynt PHP-lag (`api/`) som bare gir JSON.
- Database: MariaDB.
- Plan og beslutninger: `.info/Plan.md`. Les den først.

## Utvikle

Du trenger ikke installere noe. Hele miljøet (PHP, Apache, MariaDB, phpMyAdmin) kjører i **GitHub Codespaces**, i nettleseren. Du trenger en GitHub-konto med tilgang til repoet.

### Start (Codespaces)

1. Åpne repoet på GitHub. Trykk **Code** → **Codespaces** → **Create codespace on main** (eller på din egen branch).
2. Vent 2–3 minutter første gang. Databasen lages og fylles automatisk.
3. Nettsiden åpner i forhåndsvisning. Hvis ikke: fanen **Ports** → port 8080 → globus-ikonet.

| Port | Hva |
|---|---|
| 8080 | Offentlig side. Appen ligger på `/app/logg-inn.html` |
| 8081 | phpMyAdmin (databasen) |

**Innlogging (admin med alle roller):** `dev@example.com` / `ridder123`

Rediger filer i VS Code og last siden på nytt. Ingen restart trengs. Codespacen stopper av seg selv etter en tid uten aktivitet og tar vare på endringene dine. Du får gratis timer hver måned på en vanlig GitHub-konto. Stopp den når du er ferdig: `Codespaces` nede til venstre → **Stop current codespace**.

Husk å commite og pushe endringene dine. Slettes en codespace, forsvinner alt som ikke er pushet.

### Alternativ: Docker på din egen maskin

Samme miljø, samme `compose.yaml`. Installer [Docker Desktop](https://www.docker.com/products/docker-desktop/), så:

```sh
git clone <repo-url> && cd <mappe>
docker compose up --build
```

Da er siden på http://localhost:8080 og phpMyAdmin på http://localhost:8081. Databasen kan også nås på `localhost:3307` (bruker `ridder`, passord `ridder`, database `ridder_dev`).

### Daglig bruk

- Rediger filer i mappen som vanlig. Last siden på nytt i nettleseren. Ingen restart trengs.
- PHP-feil og «sendte» e-poster: `tail -F /tmp/php-error.log`. Kjør det i VS Code-terminalen i Codespaces. Med Docker lokalt: `docker compose exec web tail -F /tmp/php-error.log`.
- Glemt-passord-lenken: e-post sendes ikke lokalt. Lenken står i samme logg (`log_only` er på i `dev/config.php`).

### Nullstille

**Codespaces:** slett codespacen (github.com/codespaces) og lag en ny. Husk å pushe først.

**Docker lokalt:**

```sh
docker compose down -v      # sletter databasen og opplastede filer
docker compose up --build   # lager alt på nytt
```

Bruk dette også etter at noen har lagt til en ny migrering i `db/migrations/`. Migreringer kjøres bare når databasen er tom.

### Hva er utviklingsmiljøet

| Fil | Oppgave |
|---|---|
| `.devcontainer/devcontainer.json` | Gjør at Codespaces starter `compose.yaml` og åpner port 8080 |
| `compose.yaml` | Starter web (PHP 8.3 + Apache), MariaDB 10.11 og phpMyAdmin |
| `dev/Dockerfile` | PHP-bildet: `pdo_mysql`, `mod_rewrite`, `.htaccess` på, større opplasting |
| `dev/config.php` | Lokal erstatning for `~/private/config.php`. Ingen ekte hemmeligheter. Leses via `RIDDER_CONFIG` |
| `dev/initdb/00-migrate.sh` | Kjører `db/migrations/*.sql` i rekkefølge (hopper over `010_import_old.sql`) |
| `dev/seed.sql` | Setter passordet til admin-brukeren |

`compose.yaml`, `dev/` og `.devcontainer/` lastes **ikke** opp til serveren (se `deploy.yml`).

### Ny migrering

1. Lag `db/migrations/0NN_navn.sql` (første linje kan fortsatt være `USE \`armeriddereno05\`;`, den fjernes lokalt).
2. Kjør den på dev-serveren i phpMyAdmin som før.
3. Nullstill miljøet (se over), så kjøres alle migreringer på nytt.

### Kjente begrensninger

- **Push-varsler** virker ikke (trenger HTTPS og ekte VAPID-nøkler). Lag nøkler med `php db/tools/gen_vapid.php` om du må teste.
- **RidderWiki og MAR Games** ligger på egne underdomener. `/ridderwiki` og `/margames` sender deg dit.
- **Sanger, bilder og lydfiler** finnes ikke lokalt. Databasen har ingen sanger. Legg dem inn via Note-admin, eller last opp filer i appen. Offentlige bilder (`hero`, `carousel`) ligger i `images/` i git.
- Mangler noe i dev-dataen? Legg det i `dev/seed.sql`, ikke i migreringene.

### Feilsøking

| Problem | Løsning |
|---|---|
| `port is already allocated` | Noe annet bruker 8080/8081/3307. Endre tallet før kolon i `compose.yaml` |
| `Config file missing` | Du åpnet siden utenfor Docker. Bruk http://localhost:8080 |
| Innlogging feiler, 503 | Databasen startet ikke. `docker compose logs db`, så nullstill (se over) |
| Tabeller mangler | Migrering feilet ved første start. `docker compose logs db`, rett SQL-en, nullstill |
| Opplasting feiler med 500 | `docker compose exec web chown -R www-data /var/storage` |

## Deploy

Push til `main` kopierer nettsiden til dev-serveren (`.github/workflows/deploy.yml`). Git er eneste kilde til koden. Alt som ikke ligger i git blir slettet på serveren. Se `.info/Plan.md`, punkt 8.
