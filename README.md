# 📅 BookFlow - Appointment Booking System

A modern, full-featured appointment booking web application built with React, TypeScript, and Supabase.

![BookFlow](https://via.placeholder.com/800x400/0ea5e9/ffffff?text=BookFlow+Appointment+Scheduler)

## ✨ Features

### 🔐 Authentication
- Email/password signup and login with Supabase Auth
- Protected routes for authenticated users
- Role-based access control (Admin/User)

### 👤 User Features
- **Dashboard**: View stats, upcoming appointments, and available slots
- **Book Appointment**: Interactive calendar with time slot selection
- **My Appointments**: View, filter, and cancel appointments
- **Notifications**: Real-time notifications for booking updates
- **File Attachments**: Upload documents with appointments

### 👑 Admin Features
- **Admin Dashboard**: Comprehensive overview with stats and charts
- **Manage Appointments**: View all bookings, confirm/cancel appointments
- **Manage Time Slots**: Add, remove, and view availability calendar
- **User Management**: View all registered users

### 🎨 Design
- Premium glassmorphism UI with gradient accents
- Fully responsive design (mobile-first)
- Smooth animations and transitions
- Dark theme optimized
- Inter font for modern typography

### ⚡ Technical Features
- Real-time updates with Supabase subscriptions
- Row Level Security (RLS) for data protection
- Toast notifications for user feedback
- TypeScript for type safety
- Modular React components

## 🚀 Getting Started

### Prerequisites
- Node.js 18+ installed
- A Supabase account ([sign up here](https://supabase.com))

### 1. Clone and Install

```bash
npm install
```

### 2. Set Up Supabase

1. Create a new project at [supabase.com](https://supabase.com)
2. Go to **SQL Editor** and run the schema file: `supabase/schema.sql`
3. Go to **Settings > API** and copy your project URL and anon key

### 3. Configure Environment Variables

Create a `.env` file in the root directory:

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

### 4. Set Up Storage (Optional - for file uploads)

1. Go to **Storage** in Supabase Dashboard
2. Create a new bucket called `attachments`
3. Set the bucket to **Public**
4. Add the storage policies from the schema.sql file

### 5. Run the Development Server

```bash
npm run dev
```

The app will be available at `http://localhost:5173`

### 6. Create an Admin User

1. Sign up through the application
2. Go to Supabase Dashboard > Table Editor > users
3. Find your user and change `role` to `admin`

## 📁 Project Structure

```
src/
├── components/
│   ├── Auth/
│   │   ├── ProtectedRoute.tsx    # Auth guard
│   │   └── AdminRoute.tsx        # Admin guard
│   └── Layout/
│       └── Layout.tsx            # Main layout with sidebar
├── contexts/
│   └── AuthContext.tsx           # Authentication context
├── lib/
│   └── supabase.ts              # Supabase client & types
├── pages/
│   ├── Admin/
│   │   ├── Dashboard.tsx         # Admin dashboard
│   │   ├── Appointments.tsx      # Manage all appointments
│   │   ├── TimeSlots.tsx         # Manage time slots
│   │   └── Users.tsx             # View users
│   ├── Auth/
│   │   └── LoginPage.tsx         # Login/Signup page
│   ├── Notifications/
│   │   └── NotificationsPage.tsx # User notifications
│   └── User/
│       ├── Dashboard.tsx         # User dashboard
│       ├── BookAppointment.tsx   # Book new appointment
│       └── MyAppointments.tsx    # View own appointments
├── services/
│   └── api.ts                    # API functions for CRUD
├── App.tsx                       # Main app with routing
├── main.tsx                      # Entry point
└── index.css                     # Global styles with Tailwind
```

## 🗄️ Database Schema

### Tables

| Table | Description |
|-------|-------------|
| `users` | User profiles with roles (admin/user) |
| `time_slots` | Available appointment slots |
| `appointments` | Booked appointments |
| `notifications` | In-app notifications |

### Relationships
- `appointments.user_id` → `users.id`
- `appointments.time_slot_id` → `time_slots.id`
- `notifications.user_id` → `users.id`

## 🔒 Security

- **Row Level Security (RLS)**: All tables have RLS enabled
- **Role-based access**: Admins can access all data, users only their own
- **Protected routes**: Frontend routes are guarded based on authentication and role

## 🛠️ Tech Stack

- **Frontend**: React 18, TypeScript, Vite
- **Styling**: Tailwind CSS, custom glassmorphism design
- **Icons**: Lucide React
- **Backend**: Supabase (PostgreSQL, Auth, Storage, Realtime)
- **Date Handling**: date-fns
- **Notifications**: react-hot-toast

## 📝 Available Scripts

```bash
npm run dev      # Start development server
npm run build    # Build for production
npm run preview  # Preview production build
npm run lint     # Run ESLint
```

## 🚀 Deployment

### Build for Production

```bash
npm run build
```

The build output will be in the `dist` folder.

### Deploy to Vercel

1. Push your code to GitHub
2. Import the repository in Vercel
3. Add environment variables in Vercel project settings
4. Deploy!

### Deploy to Netlify

1. Push your code to GitHub
2. Connect to Netlify
3. Set build command: `npm run build`
4. Set publish directory: `dist`
5. Add environment variables
6. Deploy!

## 🎯 Future Improvements

- [ ] Email notifications via Supabase Edge Functions
- [ ] Calendar integration (Google Calendar, iCal)
- [ ] Recurring appointments
- [ ] Multiple service types
- [ ] Payment integration
- [ ] SMS reminders
- [ ] Multi-language support

## 📄 License

MIT License - feel free to use this project for personal or commercial purposes.

---

Built with ❤️ using React & Supabase
