# BookFlow

An appointment booking app with separate user and admin dashboards, built with React 19, TypeScript, Tailwind CSS and Supabase.

**Demo:** <https://appbookflow.netlify.app/>

## Features

**Users**

- Sign up and log in with email and password
- See open time slots in a weekly calendar and book one
- Attach a file to a booking (PDF, Word, JPG or PNG, up to 5 MB)
- View, filter and cancel appointments
- Get notifications in real time

**Admins**

- Dashboard with booking statistics
- Confirm or cancel any appointment
- Add, generate, disable and delete time slots
- View all users

## Tech stack

| Area | Tools |
| --- | --- |
| Frontend | React 19, TypeScript 5.9, Vite 7, React Router 7 |
| Styling | Tailwind CSS 4 |
| Backend | Supabase: Postgres, Auth, Storage, Realtime |
| Hosting | Netlify |

## Getting started

### Requirements

- Node.js 20.19 or later in the 20 line, or 22.12 or later
- A free [Supabase](https://supabase.com/dashboard/sign-up) account

### 1. Get the code

```bash
git clone https://github.com/iignlu/bookflow-project.git
cd bookflow-project
npm ci
cp .env.example .env
```

### 2. Create the Supabase project

1. Open the [Supabase dashboard](https://supabase.com/dashboard) and create a project.
2. Open **SQL Editor**, paste the whole of [`supabase/schema.sql`](supabase/schema.sql) and run it.

The script creates everything the app needs: tables, access policies, triggers, real-time updates, and the private `attachments` bucket with its policies, size limit and allowed file types. There is nothing to set up by hand in **Storage**.

It is safe to run again, and it upgrades a project that has an older version of the schema without deleting rows.

### 3. Set the environment variables

Copy the project URL and the public key from your project's settings in Supabase into `.env`:

| Variable | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | Project URL, such as `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | The publishable key, or the legacy `anon` key |

> [!WARNING]
> Never use a secret or `service_role` key here. Every `VITE_` variable is included in the public JavaScript.

### 4. Set up authentication

In Supabase, open **Authentication → URL Configuration**:

| Setting | Local development | Production |
| --- | --- | --- |
| Site URL | `http://localhost:5173` | `https://<your-site>.netlify.app` |
| Redirect URLs | `http://localhost:5173/**` | `https://<your-site>.netlify.app/**` |

Confirmation emails send people to the **Site URL**, so change it to the production address when you deploy. You can keep both addresses under **Redirect URLs**.

With **Confirm email** on (**Authentication → Sign In / Providers → Email**), new users must open the link in their email before they can log in. Supabase's built-in email service is only meant for testing and sends very few messages per hour. For real users, set up your own SMTP server.

### 5. Start the app

```bash
npm run dev
```

Open <http://localhost:5173>.

### 6. Make the first admin

The app has no way to grant the admin role, on purpose.

1. Sign up in the app and confirm your email.
2. Run this in the Supabase **SQL Editor**:

   ```sql
   UPDATE public.users SET role = 'admin' WHERE email = 'you@example.com';
   ```

3. Reload the app. Then open **Manage Time Slots** and add some slots, so users have something to book.

## Deploy to Netlify

1. In Netlify, import the GitHub repository.
2. Set the build command to `npm run build` and the publish directory to `dist`.
3. Under **Environment variables**, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Deploy, then set the production addresses in Supabase as shown in [step 4](#4-set-up-authentication).

Vite reads the variables at build time, so deploy again after you change them. `public/_redirects` already makes page addresses such as `/dashboard` work on reload.

> [!NOTE]
> Supabase pauses free projects that are not used for a while. If the site loads but login fails, check in the Supabase dashboard that the project is active.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Check types and build to `dist` |
| `npm run preview` | Serve the build locally |
| `npm run lint` | Run ESLint |
| `npm run test:db` | Test the schema and policies on a temporary Postgres |

`test:db` needs the PostgreSQL server binaries, for example from `apt install postgresql` or `brew install postgresql`. It does not touch your Supabase project.

## Security model

The browser talks to the database directly, so the rules are enforced in Postgres and not in the interface.

| Data | Visitor | User | Admin |
| --- | --- | --- | --- |
| Profiles | No access | Read own, change own name | Read all |
| Time slots | Read available | Read available and own booked | Full control |
| Appointments | No access | Book, read own, cancel own | Read all, confirm, cancel |
| Notifications | No access | Read own, mark as read | Same, and send |
| Attachments | No access | Upload and read own | Read all |

- **Roles:** new accounts are always `user`. No browser request can change a role.
- **Double booking:** a unique index allows one active appointment per slot. A cancelled slot can be booked again.
- **Notifications:** database triggers create them when a booking changes.
- **Attachments:** the bucket is private and files open through links that expire after one minute.

## Project structure

```text
src/
├── components/      Layout, route guards, shared components
├── contexts/        Authentication state
├── lib/             Supabase client and types
├── pages/           Admin, Auth, Notifications and User pages
└── services/api.ts  All database and storage calls
supabase/
├── schema.sql       Tables, triggers, policies and storage
└── tests/           Database tests
```

## License

[MIT](LICENSE)
