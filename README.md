# Jira Primary School Workspace

A React + Vite workspace for coordinating school events, staff tasks and the school staff directory. The frontend is deployed to Vercel; its serverless API connects to a PostgreSQL database hosted on Render.

Access to school records is protected by a shared workspace password and an eight-hour, HTTP-only session cookie.

## Features

- Dashboard with upcoming events, open tasks, staff count and task completion.
- Create, edit and delete school events, staff tasks and staff records.
- Assign tasks and event coordination to staff; update task status and priority.
- Search and filter records, with a responsive layout for phones and desktops.

## Database setup

1. Create a PostgreSQL database on Render.
2. Open the Render database's SQL console and run [`database/schema.sql`](./database/schema.sql).
3. Copy the database's **external** connection string. Vercel needs the external URL because its functions connect from outside Render's private network. Keep the connection string private.

## Local development

1. Install Node.js 20.19+ and run `npm install`.
2. Copy `.env.example` to `.env` and replace all placeholders:
   - `DATABASE_URL`: paste the Render database's **External Database URL**.
   - `APP_PASSWORD`: choose a long, unique password for staff to sign in to the workspace.
   - `SESSION_SECRET`: generate a separate random secret of at least 32 characters. In PowerShell, run:
     ```powershell
     $bytes = New-Object byte[] 48
     $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
     $rng.GetBytes($bytes)
     $rng.Dispose()
     [Convert]::ToBase64String($bytes)
     ```
     Copy the generated value into `SESSION_SECRET`.
3. Run `npm run dev:vercel` to start the Vercel development server with the Vite app and `/api` functions. The standard `npm run dev` command starts Vite only, so API requests require the Vercel development server.

The app requires the database schema and `DATABASE_URL`; API failures are surfaced in the workspace.

## Deploy

1. Import this project into Vercel and leave the Vite framework, build command (`npm run build`) and output directory (`dist`) defaults.
2. In Vercel **Project Settings → Environment Variables**, add these variables for **Production** (and **Preview** too, if you use preview deployments):
   - `DATABASE_URL`: paste the Render database's **External Database URL** exactly. Do not use the internal URL or add a `VITE_` prefix. Do not include an `sslmode=disable` option; the API uses TLS with certificate verification.
   - `APP_PASSWORD`: choose a long, unique workspace password. This is the password staff enter on the app's sign-in screen.
   - `SESSION_SECRET`: paste a separately generated random value of at least 32 characters. You can generate one with the PowerShell commands in Local development.
3. Save the variables and redeploy. Vercel connects outward to Render; **you do not need to configure a Vercel URL or Vercel environment variables in Render** for this architecture. Render only hosts the database and needs the schema from step 2 of Database setup.

The API is implemented as Vercel Functions under `api/`. PostgreSQL connections use parameterized queries. Never put the database connection string in a `VITE_` variable; Vite variables are exposed to the browser.
