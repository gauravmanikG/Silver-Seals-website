# Silver Muller Seals LLP - Website

A simple, fast website built with:

| Part | Technology |
|------|-----------|
| Backend / API | Node.js + Express |
| Database | PostgreSQL (`pg` driver) |
| Frontend | Plain HTML, CSS, and ES modules (no build step) |
| 3D (products and gallery) | Three.js (GLB/GLTF models) |

## Pages

| Page | File | Notes |
|------|------|-------|
| Home + banner | `public/index.html` | Two banner videos play one after another; swipe to switch |
| About | `public/about.html` | Placeholder text to edit |
| Achievements | `public/achievements.html` | ACMA awards and certificates; images in `public/assets/images/achievements/` |
| Products (3D) | `public/products.html` | Drag to rotate 360°, scroll to zoom, auto-rotate |
| 3D Gallery | `public/gallery.html` | Walk into a hall and open any door |
| Enquiry | `public/enquiry.html` | Saved to PostgreSQL table `enquiries` |

Page addresses have no `.html`: `/about` serves `public/about.html`.

## Folder structure

```
website/
├── server/
│   ├── index.js          # Express server (serves the site + API)
│   ├── db.js             # PostgreSQL connection pool
│   ├── schema.sql        # Database tables
│   ├── migrate.js        # Creates the tables (npm run db:init)
│   └── routes/
│       └── enquiries.js  # POST /api/enquiries
├── public/               # Everything the browser loads
│   ├── index.html, about.html, achievements.html, products.html,
│   │   gallery.html, enquiry.html, 404.html
│   ├── css/style.css
│   ├── js/main.js        # nav, banner
│   ├── js/products.js    # 3D product viewer
│   ├── js/gallery.js     # 3D gallery room
│   ├── js/enquiry.js     # enquiry form
│   ├── data/products.json   # product list (name, description, model path, specs)
│   ├── data/exhibits.json   # gallery rooms (title, text, optional model)
│   ├── models/           # <-- put your .glb 3D files here
│   └── assets/banner/    # <-- put your 2 banner animations here
├── .env.example
└── package.json
```

---

## 1. Setup (first time)

### Requirements
- Node.js 18 or newer (you have v22)
- PostgreSQL 14 or newer (you have 18)

### Create the database
Open **psql** (or pgAdmin) and run:

```sql
CREATE DATABASE silver_muller;
```

### Configure the app
```bash
copy .env.example .env      # Windows (use cp on Mac/Linux)
```
Open `.env` and set your PostgreSQL password:
```
DATABASE_URL=postgres://postgres:YOUR_PASSWORD@localhost:5432/silver_muller
```

### Install and create the tables
```bash
npm install
npm run db:init
```

### Run the website
```bash
npm start
```
Open http://localhost:3000

Use `npm run dev` while developing (restarts automatically when server files change).

---

## 2. Adding your banner animations

1. Export each of your two animations as **MP4** (H.264) or **WebM**.
2. Save them as:
   - `public/assets/banner/banner-1.mp4`
   - `public/assets/banner/banner-2.mp4`
3. Phones (800px and narrower) use `banner-1-mobile.mp4` and `banner-2-mobile.mp4` (720p), so replace those too.
4. Refresh the page. They play one after another and repeat, and visitors can swipe between them. Playback speed is `BANNER_SPEED` in `public/js/main.js`.

If your animations are a different format (Lottie JSON, GIF, or an HTML/JS animation), tell the developer and the banner code can be adapted.

---

## 3. Adding 3D oil seal models (Products page)

1. Convert your 3D model to **GLB** (binary glTF). In Blender: *File → Export → glTF 2.0 (.glb)*. Most CAD formats (STEP, IGES, SolidWorks) can be exported to OBJ or FBX first, then to GLB.
2. Keep the file small: under about 10 MB is ideal. Decimate or simplify very dense meshes.
3. Copy the file into `public/models/`, for example `public/models/oil-seal-tc.glb`.
4. Add or edit the entry in `public/data/products.json`:

```json
{
  "id": "oil-seal-tc",
  "name": "TC Oil Seal",
  "description": "Double-lip rubber oil seal with metal case.",
  "model": "/models/oil-seal-tc.glb",
  "specs": {
    "Shaft diameter": "20 - 200 mm",
    "Material": "NBR / FKM",
    "Temperature range": "-40 to 120 °C"
  }
}
```

5. Refresh the Products page. The viewer:
   - Rotates the model automatically (toggle "Auto-rotate" off to stop).
   - Lets the user drag to rotate it 360° in any direction.
   - Lets the user scroll to zoom.

---

## 4. 3D gallery rooms

Each wall of the hall has one door. Each door opens into its own exhibit room.

Edit `public/data/exhibits.json` to change the title and text on each door. To show a 3D model on a room's pedestal, set `"model"` to a GLB path such as `"/models/my-product.glb"`.

The gallery supports up to 4 doors. To add more doors, edit `BAY_LAYOUT` in `public/js/gallery.js`.

---

## 5. Enquiries in PostgreSQL

Form submissions go to `POST /api/enquiries` and are stored in the `enquiries` table:

| Column | Type | Notes |
|--------|------|-------|
| id | SERIAL | Auto number |
| name | VARCHAR(120) | Required |
| email | VARCHAR(255) | Required, validated |
| phone | VARCHAR(30) | Optional |
| company | VARCHAR(160) | Optional |
| product_interest | VARCHAR(160) | Optional, chosen from product list |
| message | TEXT | Required |
| ip_address | INET | Stored for spam control |
| user_agent | VARCHAR(500) | Browser info |
| created_at | TIMESTAMPTZ | Set automatically |

View the latest enquiries in psql:
```sql
SELECT id, name, email, product_interest, created_at
FROM enquiries
ORDER BY created_at DESC
LIMIT 20;
```

Spam protection: a hidden "website" field catches simple bots, and all inputs are length-limited and validated on the server.

---

## 6. Health check

`GET /api/health` returns `{"ok": true, "database": "connected"}` when the server can reach PostgreSQL.

---

## Next steps (suggested)

- **Replace placeholder text** (search for `TODO` in `public/`) with real company content.
- **Admin page** to view enquiries (protected with a login).
- **Email notification** to the sales team when an enquiry arrives (e.g. with Nodemailer).
- **Hosting**: Render, Railway, or a VPS (Ubuntu + Nginx + PM2) all work well for Node + PostgreSQL.
- **Company logo and colours**: edit the variables at the top of `public/css/style.css`.
