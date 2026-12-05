# MilkMan — Dairy Milk Weight, Fat Adjustment & Billing App

A full-stack dairy billing web application built with **Python FastAPI** and **vanilla HTML, CSS, and JavaScript**, ready for direct deployment to **Vercel**.

## Project Structure

```text
Milkman/
├── api/
│   ├── __init__.py
│   └── index.py          # FastAPI backend (/api/health, /api/clients, /api/entries, /api/calculate-cycle)
├── public/
│   ├── index.html        # Client management & Milk Report Sheet UI
│   ├── style.css         # Pantone 7710 (#00AFBA) and white responsive & print-ready PDF styles
│   └── app.js            # Vanilla JS state, localStorage cache & MongoDB/FastAPI sync
├── requirements.txt      # fastapi, pydantic, uvicorn, pymongo
├── vercel.json           # @vercel/python and @vercel/static routing config
└── README.md
```

## Fat & Weight Calculation Formula

For every shift entry (`AM` / `PM`) with `weight` and `fat`:

- `final_wt = (weight * fat) / fixed_fat`
- `in_out_wt = final_wt - weight`
- `amount = final_wt * rate`

All intermediate calculations and cycle summations preserve full unrounded precision (for example, `10 * 58 / 60 = 9.666666666666666` instead of rounding to `9.7` before multiplying by `rate` or summing), while the UI formats final displayed values to 2 decimal places (`0.00`).

## Running Locally (Manual Steps)

1. **Create and activate a Python virtual environment** (from the project root):

   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```

   *(On macOS/Linux: `python3 -m venv .venv && source .venv/bin/activate`)*

2. **Install dependencies:**

   ```powershell
   pip install -r requirements.txt
   ```

3. **Configure MongoDB (optional locally, recommended for production):**

   Open [.env](.env) in the project root (created from [.env.example](.env.example)) and set `MONGODB_URI` (and optionally `MONGODB_DB`, which defaults to `milkman`):

   ```env
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
   MONGODB_DB=milkman
   ```

   *(If `MONGODB_URI` is left blank, the backend automatically uses `InMemoryDairyRepository` for local testing.)*

4. **Start the FastAPI server:**

   ```powershell
   uvicorn api.index:app --reload
   ```

5. **Open the application in your browser:**

   Visit `http://127.0.0.1:8000` (FastAPI serves both `/api/*` endpoints and the static files in `public/`).

## Deploying to Vercel with MongoDB Atlas

1. **Create a MongoDB Atlas cluster** and copy your connection string (`mongodb+srv://...`).
   In MongoDB Atlas **Network Access**, allow access from Vercel serverless IPs (`0.0.0.0/0` or Vercel's integration).
2. **Add Environment Variables in Vercel** (Project Settings -> Environment Variables, or via CLI):
   - `MONGODB_URI`: your MongoDB Atlas connection string
   - `MONGODB_DB`: `milkman` (optional; defaults to `milkman`)
3. **Install the Vercel CLI** (if not already installed):

   ```powershell
   npm install -g vercel
   ```

4. **Log in and deploy:**

   ```powershell
   vercel login
   vercel
   ```

5. **For a production deployment:**

   ```powershell
   vercel --prod
   ```

`vercel.json` automatically builds `api/index.py` with `@vercel/python` for `/api/*` routes and serves `public/` with `@vercel/static`.

## MongoDB Collections

When `MONGODB_URI` is set, `MongoDairyRepository` in [api/index.py](api/index.py) stores data in:

- `clients`: `{ id, name, rate, fixed_fat, created_at }` (unique index on `id`)
- `entries`: `{ client_id, month_key, shifts, updated_at }` (unique compound index on `(client_id, month_key)`)
- `meta`: one-time initialization flag (`seed_v1`) so initial sample clients are only seeded on a brand-new database.
