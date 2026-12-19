# GDGC MSIT — Landing page + member system

Vanilla HTML/CSS/JS frontend, Node.js backend, SQLite database. **No npm install needed** (Node 22.5+).

## Run
    node --no-warnings server.js        # http://localhost:3000
    npm test                            # 32 end-to-end checks on a throwaway DB

- Website: `/`   ·   Admin: `/admin`
- Default admin (created on first run): `admin` / `Admin@GDGC2026`
- Set your own **before first run**: `ADMIN_USERNAME=... ADMIN_PASSWORD=... node server.js`
  (or delete `data/gdgc.db` and restart). Set `NODE_ENV=production` behind HTTPS for Secure cookies.

## What's implemented
- Members: register (11 fields, validated server-side), log in, view/edit profile, log out. Stored in SQLite (`data/gdgc.db`).
- Admin: separate login and cookie; dashboard with stats, charts, search, filters, sorting, pagination, detail drawer, delete, CSV export.
- Security: scrypt password hashes, hashed session tokens, HttpOnly SameSite cookies, parameterised SQL, rate limiting, CSP, origin check, CSV formula-injection guard, all rendered user text escaped.
- Site: light/dark toggle (saved), responsive, hero network canvas, typed terminal, scroll reveals, counters, tilt cards, marquee, FAQ.

## Editing content
Team, domains, events, FAQ, stats and social links live in `data/content.json`.
To add a team member, fill `name` and `photo` (e.g. `/assets/team/asha.jpg`) on a role.
