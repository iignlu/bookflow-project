📅 BookFlow - Appointment Booking System

A modern, full-featured appointment booking web application built with React, TypeScript, and Supabase.

🌐 Live Demo: https://appbookflow.netlify.app/

✨ Features
🔐 Authentication
Email/password signup and login with Supabase Auth
Protected routes for authenticated users
Role-based access control (Admin/User)
👤 User Features
Dashboard: View stats, upcoming appointments, and available slots
Book Appointment: Interactive calendar with time slot selection
My Appointments: View, filter, and cancel appointments
Notifications: Real-time notifications for booking updates
File Attachments: Upload documents with appointments
👑 Admin Features
Admin Dashboard: Comprehensive overview with stats and charts
Manage Appointments: View all bookings, confirm/cancel appointments
Manage Time Slots: Add, remove, and view availability calendar
User Management: View all registered users
🎨 Design
Premium glassmorphism UI with gradient accents
Fully responsive design (mobile-first)
Smooth animations and transitions
Dark theme optimized
Inter font for modern typography
⚡ Technical Features
Real-time updates with Supabase subscriptions
Row Level Security (RLS) for data protection
Toast notifications for user feedback
TypeScript for type safety
Modular React components
🚀 Live Application

👉 Access the app here:
https://appbookflow.netlify.app/

🚀 Getting Started
Prerequisites
Node.js 18+ installed
A Supabase account (sign up here
)
1. Clone and Install
npm install
2. Set Up Supabase
Create a new project at supabase.com
Go to SQL Editor and run the schema file: supabase/schema.sql
Go to Settings > API and copy your project URL and anon key
3. Configure Environment Variables

Create a .env file in the root directory:

VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
4. Set Up Storage (Optional - for file uploads)
Go to Storage in Supabase Dashboard
Create a new bucket called attachments
Set the bucket to Public
Add the storage policies from the schema.sql file
5. Run the Development Server
npm run dev

The app will be available at http://localhost:5173

6. Create an Admin User
Sign up through the application
Go to Supabase Dashboard > Table Editor > users
Find your user and change role to admin
📁 Project Structure
src/
├── components/
│   ├── Auth/
│   │   ├── ProtectedRoute.tsx
│   │   └── AdminRoute.tsx
│   └── Layout/
│       └── Layout.tsx
├── contexts/
│   └── AuthContext.tsx
├── lib/
│   └── supabase.ts
├── pages/
│   ├── Admin/
│   ├── Auth/
│   ├── Notifications/
│   └── User/
├── services/
│   └── api.ts
├── App.tsx
├── main.tsx
└── index.css
🗄️ Database Schema
Tables
Table	Description
users	User profiles with roles (admin/user)
time_slots	Available appointment slots
appointments	Booked appointments
notifications	In-app notifications
Relationships
appointments.user_id → users.id
appointments.time_slot_id → time_slots.id
notifications.user_id → users.id
🔒 Security
Row Level Security (RLS) enabled on all tables
Role-based access (admin vs user)
Protected frontend routes
🛠️ Tech Stack
React 18 + TypeScript + Vite
Tailwind CSS
Supabase (Auth, DB, Storage, Realtime)
date-fns
react-hot-toast
🚀 Deployment
Production Build
npm run build
Platforms
Vercel
Netlify (current live deployment)

🌐 Production URL: https://appbookflow.netlify.app/

🎯 Future Improvements
Email notifications
Calendar integration
Recurring appointments
Payments
SMS reminders
Multi-language support
📄 License

MIT License

Built with ❤️ using React & Supabase
