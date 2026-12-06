# ConnecChat

Progresívna webová aplikácia (PWA) na textovú komunikáciu v štýle IRC / zjednodušeného Slacku.

**Autori:** Kristína Sollárová, David Lencsés

## Funkcionality aplikácie

- registrácia, prihlásenie, odhlásenie a úprava profilu (aj s profilovou fotkou)
- verejné a súkromné kanály - vytvorenie, pripojenie, opustenie a zrušenie
- pozvánky do kanálov sa zobrazia zvýraznené navrchu zoznamu
- správy aj príkazy cez jeden príkazový riadok
- zmienky `@nickname` - správa je adresátovi zvýraznená
- história správ s infinite scrollom (načítava sa po 20 správach)
- stav používateľa **online / DND / offline**, ktorý vidia aj ostatní
- notifikácie o nových správach (aj keď je aplikácia na pozadí), voliteľne iba pre zmienky
- „xx is typing…“ a po kliknutí živý náhľad rozpísanej správy
- kanál bez novej správy viac ako 30 dní automaticky zaniká
- všetko v reálnom čase cez WebSocket
- inštalácia do počítača ako PWA

### Príkazy

| Príkaz | Popis |
|---|---|
| `/join kanal [private]` | pripojenie do verejného kanála, ak neexistuje, vytvorí sa |
| `/invite nick` | pozvanie používateľa (v súkromnom kanáli iba správca) |
| `/revoke nick` | odobratie člena zo súkromného kanála (iba správca) |
| `/kick nick` | vyhodenie člena - správca hneď, ostatní hlasujú (3 hlasy = trvalý ban) |
| `/quit` | zrušenie kanála (iba správca) |
| `/cancel` | opustenie kanála (ak odíde správca, kanál zanikne) |
| `/list` | zoznam členov kanála |

## Technológie

| Časť | Technológie |
|---|---|
| Frontend | Quasar (Vue 3), Pinia, axios, socket.io |
| Backend | AdonisJS, Lucid ORM, VineJS, socket.io |
| Databáza | SQLite (migrácie + seeder) |

## Štruktúra projektu

```
├── backend/     # AdonisJS, WebSocket server, migrácie, seeder
├── frontend/    # Quasar - SPA / PWA klient
└── diagram/     # UML diagram dátového modelu
```

## Spustenie

Potrebné: **Node.js 22.12+** a npm.

### Backend

```bash
cd backend
npm install
cp .env.example .env
node ace generate:key
node ace migration:run
npm run dev
```

### Testovacie dáta

```bash
node ace migration:fresh --seed
```

Vytvorí 6 používateľov (`tomas`, `lucka`, `kubo`, `zuzka`, `mato`, `petra`), 4 kanály a ukážkové správy. Heslo všetkých účtov je `heslo1234`.

### Frontend

```bash
cd frontend
npm install
npx quasar dev -m pwa
# alebo
npm run dev
```