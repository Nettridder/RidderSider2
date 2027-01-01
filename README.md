# RidderSider2

Nettsiden og den interne appen til Mannskoret Arme Riddere (armeriddere.no).

- Frontend: vanlig HTML + JS + Alpine.js. Ingen byggesteg.
- Backend: et tynt PHP-lag (`api/`) som bare gir JSON.
- Database: MariaDB.
- Plan og beslutninger: `.info/Plan.md`. Les den først.

## Deploy

Push til `main` kopierer nettsiden til dev-serveren (`.github/workflows/deploy.yml`). Git er eneste kilde til koden. Alt som ikke ligger i git blir slettet på serveren. Se `.info/Plan.md`, punkt 8.
