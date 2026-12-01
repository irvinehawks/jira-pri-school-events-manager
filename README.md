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
3. Copy the database's **external** connection string for Vercel. Keep the connection string private.

## Local development

1. Install Node.js 20.19+ and run `npm install`.
2. Copy `.env.example` to `.env` and set `DATABASE_URL`, a strong `APP_PASSWORD`, and a random `SESSION_SECRET` of at least 32 characters.
3. Run `npm run dev:vercel` to start the Vercel development server with the Vite app and `/api` functions. The standard `npm run dev` command starts Vite only, so API requests require the Vercel development server.

The app requires the database schema and `DATABASE_URL`; API failures are surfaced in the workspace.

## Deploy

1. Import this project into Vercel and leave the Vite framework, build command (`npm run build`) and output directory (`dist`) defaults.
2. Add `DATABASE_URL`, `APP_PASSWORD` and `SESSION_SECRET` to the Vercel project's environment variables for Preview and Production. Use the Render external database URL and require SSL as configured by Render. Choose a long random password to share with school staff and a different random secret for `SESSION_SECRET`.
3. Redeploy after setting the environment variable.

The API is implemented as Vercel Functions under `api/`. PostgreSQL connections use parameterized queries. Never put the database connection string in a `VITE_` variable; Vite variables are exposed to the browser.
