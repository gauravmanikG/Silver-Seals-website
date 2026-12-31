# Silver Muller Seals LLP - Website

A simple, fast website built with:

| Part | Technology |
|------|-----------|
| Backend / API | Node.js + Express |
| Enquiry email | Nodemailer via Google Workspace (no database) |
| Frontend | Plain HTML, CSS, and ES modules (no build step) |
| 3D (products and gallery) | Three.js (GLB/GLTF models) |

## Pages

| Page | File | Notes |
|------|------|-------|
| Home + banner | `public/index.html` | Two banner videos play one after another; swipe to switch |
| About | `public/about.html` | Placeholder text to edit |
| Achievements | `public/achievements.html` | ACMA awards and certificates; images in `public/assets/images/achievements/` |
| Products | `public/products.html` | Domestic, European, Latin American and North American ranges; filter by market, industry and product type |
| 3D Gallery | `public/gallery.html` | Walk into a hall and open any door |
| Enquiry | `public/enquiry.html` | Emailed to sales@silverseals.com, not stored |

Page addresses have no `.html`: `/about` serves `public/about.html`.

## Folder structure

```
website/
├── server/
│   ├── index.js          # Express server (serves the site + API)
│   ├── mailer.js         # Builds and sends the enquiry email
│   └── routes/
│       └── enquiries.js  # POST /api/enquiries
├── public/               # Everything the browser loads
│   ├── index.html, about.html, achievements.html, products.html,
│   │   gallery.html, enquiry.html, 404.html
│   ├── css/style.css
│   ├── js/main.js        # nav, banner
│   ├── js/products.js    # products page: markets, filters, cards, product dialog
│   ├── js/gallery.js     # 3D gallery room
│   ├── js/enquiry.js     # enquiry form
│   ├── data/catalogue.json  # THE product range: markets, industries, product types, products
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

### Configure the app
```bash
copy .env.example .env      # Windows (use cp on Mac/Linux)
```
Open `.env` and fill in `SMTP_PASS` (see section 5).

### Install
```bash
npm install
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

## 3. Editing the product range (Products page)

Everything on the Products page comes from **`public/data/catalogue.json`**. The enquiry form's
"Product of interest" list is built from the same file, grouped by market.

The file has four lists:

| List | What it is |
|------|-----------|
| `markets` | Domestic, European, Latin American, North American. The main split of the range: each has a card, a tab and its own colour. |
| `industries` | Vehicle industries for the "Vehicle industry" filter (two-wheelers, HCV, ...). |
| `categories` | Product types for the "Product type" filter (oil & shaft seals, gaskets, ...). |
| `products` | One entry per product category. |

To add a product, add an entry to `products`:

```json
{
  "id": "eu-oil-seals-hcv",
  "market": "european",
  "industry": "hcv",
  "category": "oil-seals",
  "name": "Oil Seals",
  "qualifier": "Heavy commercial vehicles",
  "label": "Oil Seals – HCV",
  "tagline": "Lubricant retention for the demands of commercial transport.",
  "uses": "...",
  "significance": "...",
  "why": "...",
  "image": "/assets/images/products/international/eu-oil-seals-hcv.webp"
}
```

- `market`, `industry` and `category` must match an `id` in the lists above.
- `id` must be unique: it is also the link to the product (`/products#eu-oil-seals-hcv`).
- `label` is the name sent with an enquiry, after the market (e.g. "European · Oil Seals – HCV").
- `tagline` is optional; without it the card shows the start of `uses`.
- Pictures: square WebP, about 900 × 900 px, dark background. Domestic pictures live in
  `assets/images/products/families/`, international ones in `assets/images/products/international/`.
  Full-size originals are kept in `image-originals/products/`.
- Market colours are set at the top of `public/css/products.css`.

Filtered views can be linked to, for example `/products?market=european&industry=hcv&type=gaskets`.

---

## 4. 3D gallery rooms

Each wall of the hall has one door. Each door opens into its own exhibit room.

Edit `public/data/exhibits.json` to change the title and text on each door. To show a 3D model on a room's pedestal, set `"model"` to a GLB path such as `"/models/my-product.glb"`.

The gallery supports up to 4 doors. To add more doors, edit `BAY_LAYOUT` in `public/js/gallery.js`.

---

## 5. Enquiries by email

Form submissions go to `POST /api/enquiries` and are emailed from enquiry@silverseals.com to sales@silverseals.com. Nothing is stored on the server. "Reply" on the email answers the customer.

The visitor sees "Thank you" only after the mail server has accepted the email. Otherwise they are asked to try again or write to sales@silverseals.com.

Settings in `.env`: `SMTP_USER`, `SMTP_PASS` (a Google App password, not the normal password) and `ENQUIRY_TO`.

Spam protection: a hidden "website" field catches simple bots, and all inputs are length-limited and validated on the server.

---

## 6. Health check

`GET /api/health` returns `{"ok": true, "website": "running", "email": "configured"}`. `not configured` means `SMTP_USER` / `SMTP_PASS` are missing.

---

## 7. OEM number search (header)

Anyone can type an OEM number in the header.

Every OEM number has its own page at `/<number>-<size>-<application>` (e.g. `/90450040-46.15x80x16.5-jcb`; the number alone redirects there), made by `server/oemPages.js` from `public/seal.html` so Google can list it. Sizes shared by two or more OEM numbers also have a page, e.g. `/size/70x90x10`. `/sitemap-oem.xml` lists them all and updates itself with the data. `/seal` only shows the search box and "No seal found".

To update the list, run this with **all** the Excels (each run replaces the whole list) and restart the server:

```
python scripts/import-seals.py "C:/path/to/Domestic+Repair kit.xlsx" "C:/path/to/Export-Item Master - Clean Seal Images.xlsx"
```

- The Type column is shown as "Design": the drawing in that cell. Pictures not to show are listed by SMS code in the script (`SKIP_PHOTO`, `SKIP_DESIGN`).
- It reads the first tab of each and copies only the columns listed at the top of the script; empty cells are not shown.
- The data goes to `server/data/seals.json`, which visitors cannot download. Never put the Excel in `public/`.
- One OEM cell may hold several numbers, separated by commas, `|` or new lines. Rows without an OEM number are skipped.
- The customer login (`/parts`) is separate: it searches the sheet in S3 (`PARTS_S3_*` in `.env`) and shows every column.

## Next steps (suggested)

- **Replace placeholder text** (search for `TODO` in `public/`) with real company content.
- **Hosting**: Render, Railway, or a VPS (Ubuntu + Nginx + PM2) all work well for Node.
- **Company logo and colours**: edit the variables at the top of `public/css/style.css`.
