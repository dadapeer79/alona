# ALONA LABEL — Premium Men's Streetwear

[![Framework: Next.js 14](https://img.shields.io/badge/Framework-Next.js_14-black?style=flat&logo=next.js)](https://nextjs.org/)
[![Database: Supabase](https://img.shields.io/badge/Database-Supabase_PostgreSQL-3ECF8E?style=flat&logo=supabase)](https://supabase.com/)
[![Styling: Tailwind CSS](https://img.shields.io/badge/Styling-Tailwind_CSS-38B2AC?style=flat&logo=tailwind-css)](https://tailwindcss.com/)
[![Animation: Framer Motion](https://img.shields.io/badge/Animations-Framer_Motion-black?style=flat&logo=framer)](https://www.framer.com/motion/)
[![Deployment: Vercel](https://img.shields.io/badge/Deployment-Vercel-black?style=flat&logo=vercel)](https://vercel.com/)

---

## 1. Project Overview

**ALONA LABEL** is a high-end streetwear and custom apparel brand designed for exclusive drops, custom apparel manufacturing, and B2B wholesale orders. 

The application is built on **Next.js 14** paired with **Supabase (PostgreSQL, Supabase Auth, and Supabase Storage)**. The legacy Express/MongoDB server on port 5000 has been completely retired; all backend operations now run directly through serverless Next.js API routes and Supabase cloud services.

### Core Business Pillars:
1. **Retail Streetwear Drops**: Limited-edition apparel showcasing bold graphics, 3D interactive hero canvas, and full variant selection (sizes, colors, stock).
2. **Customization Studio & Portfolio**: A CMS-driven portfolio of past craftsmanship (Puff Print, Chenille Patches, Embroidery) and bulk pricing tiers for customized orders.
3. **Wholesale / Multi-Brand (B2B)**: Catalog with Minimum Order Quantity (MOQ) tracking for bulk retail buyers.
4. **WhatsApp Checkout Engine**: Seamless conversion of cart items, applied coupon discounts, and customer details into a pre-formatted, itemized WhatsApp order.
5. **Secure Admin Portal**: Protected dashboard for inventory, orders, customer reviews, content, pricing slabs, and coupons.

---

## 2. What Was Created & Uploaded to the Website

### A. Customer Storefront
* **Streetwear Homepage (`/`)**:
  * Dynamic 3D interactive canvas background with fallback hero banners.
  * Live hero banner slider managed directly from the Admin CMS.
  * Trending product drops, category filter tabs (`tops`, `bottoms`, `outerwear`, `sale`).
  * Scrolling announcement banner with custom promo text.
* **Product Catalog & Details (`/shop`, `/product/[slug]`)**:
  * Real-time product inventory, stock status (`in_stock`, `low_stock`, `out_of_stock`).
  * Image carousels, responsive size selector, color chips, and real-time pricing.
  * Related products algorithm fetching items in the same collection.
* **Interactive Cart Drawer (`CartDrawer.js`)**:
  * Slide-out glassmorphic cart drawer powered by Zustand state with browser persistence.
  * Real-time quantity adjustment, subtotal calculations, and item removal.
  * Integrated **Coupon Input Engine** checking validity, expiry, and minimum order requirements directly against Supabase.
* **WhatsApp Checkout**:
  * Auto-formats selected items, sizes, colors, coupon codes, discount deductions, and final payable amount into an encrypted `wa.me` message sent to the business phone (`917975213690`).
* **Customer Reviews System**:
  * Public review submission form on product detail pages with input bounds checking (`rating BETWEEN 1 AND 5`).
  * Instant review refresh upon submission.
  * Star rating breakdown and moderation controls in the Admin panel.

### B. Customization Studio (`/customization` & `/admin/customization`)
* **3-in-1 Management System**:
  1. **Portfolio Showcase CMS**: Upload and showcase completed client work, print techniques, and estimated pricing.
  2. **T-Shirt / Apparel Base Blanks**: Manage available blank fabrics, GSM specifications, and colors for custom orders.
  3. **Bulk Pricing Slabs**: Define quantity tiers (e.g., 10–25 pcs, 26–50 pcs, 100+ pcs) with real-time per-piece pricing.
* **Responsive Layout Correction**:
  * Upgraded to a clean 2-column form grid (`grid-cols-1 md:grid-cols-2`) on desktop with full-width descriptions (`md:col-span-2`).
  * Smooth single-column stacking on mobile viewports with horizontal scroll wrappers (`overflow-x-auto`) for the pricing table.

### C. Wholesale / B2B (`/wholesale` & `/admin/wholesale`)
* Multi-brand wholesale product catalog.
* Displays wholesale pricing and Minimum Order Quantity (MOQ) rules.
* Direct WhatsApp B2B inquiry generator.

### D. Protected Admin Dashboard (`/admin/*`)
* **Isolated Portal**: Accessible exclusively via direct navigation to `/admin/login`. No public links are exposed in header navigation or footer.
* **Admin Layout Protection**: [AdminLayout.js](file:///c:/projects%20final/MY%20WEB/luxe-fashion/frontend/components/admin/AdminLayout.js) enforces session hydration and verifies `profiles.role === 'admin'`. Unauthenticated or customer accounts are immediately redirected.
* **Admin Modules**:
  * **ALONA Products** (`/admin/products`): Add/edit products, stock, SKUs, sizes, colors, and multiple image uploads to Supabase CDN.
  * **Wholesale** (`/admin/wholesale`): Manage B2B inventory and MOQ specifications.
  * **Customization CMS** (`/admin/customization`): Manage portfolio, blanks, and pricing slabs.
  * **Reviews Moderation** (`/admin/reviews`): Approve or delete customer product reviews.
  * **Website Content** (`/admin/content`): Manage hero banners, announcement bar, and promo coupons.
  * **Profile & Settings** (`/admin/profile`, `/admin/settings`): Business WhatsApp number, store address, contact email, and flat-rate shipping configuration.

---

## 3. Technology Stack & Architecture

```
┌────────────────────────────────────────────────────────┐
│                   CLIENT (BROWSER)                     │
│  Next.js 14 · React 18 · Tailwind CSS · Framer Motion  │
│          Zustand Global State (Cart & Auth)            │
└───────────────────────────┬────────────────────────────┘
                            │
               ┌────────────┴────────────┐
               │                         │
     Public Queries / RLS       Serverless API Routes
               │                 (/pages/api/admin/*)
               │                         │
               ▼                         ▼
┌───────────────────────────┐ ┌──────────────────────────┐
│     SUPABASE (CLOUD)      │ │   NEXT.JS API BACKEND    │
│  PostgreSQL (15 Tables)   │ │  Node.js Serverless      │
│  Row Level Security (RLS) │ │  Bearer Token Validation │
│  Auth (Bcrypt / Argon2)   │ │  Service Role Execution  │
│  Storage (media bucket)   │ └──────────────────────────┘
└───────────────────────────┘
```

| Layer | Technologies Used |
| :--- | :--- |
| **Frontend Framework** | Next.js 14 (Pages Router), React 18 |
| **Styling** | Tailwind CSS, Custom Glassmorphism, Neon Dark Theme |
| **Animations & 3D** | Framer Motion, Three.js, React Three Fiber (`@react-three/fiber`) |
| **State Management** | Zustand with `persist` middleware (`alona-cart`, `alona-auth`) |
| **Backend & Database** | Supabase Cloud (PostgreSQL 15), Serverless Next.js API Routes |
| **Authentication** | Supabase Auth (JWT Bearer tokens, encrypted password hashing) |
| **File Storage** | Supabase Storage (`media` bucket CDN) |
| **Deployment** | Vercel (Frontend & Serverless API Routes) |

---

## 4. Database Schema (Supabase PostgreSQL)

The database schema is defined in [COMPLETE_SUPABASE_SETUP.sql](file:///c:/projects%20final/MY%20WEB/luxe-fashion/COMPLETE_SUPABASE_SETUP.sql).

### Tables Overview:
1. **`profiles`**: User profiles linked to `auth.users(id)`. Stores name, email, phone, addresses, and `role` (`customer` or `admin`).
2. **`products`**: Streetwear inventory with name, slug, price, sale_price, stock, SKU, sizes, colors, and images.
3. **`categories`**: Product taxonomy (`tops`, `bottoms`, `outerwear`, `accessories`, `sale`).
4. **`orders`**: Customer and guest orders with item lists, payment status, total amount, and WhatsApp tracking.
5. **`coupons`**: Discount engine (percentage or fixed discounts, minimum order threshold, max cap, validity window).
6. **`reviews`**: Product ratings (1–5 stars), customer name, comments, approval status, and timestamps.
7. **`customization_posts`**: CMS portfolio showcases with craft category, images, and estimated prices.
8. **`customization_products`**: Blank apparel products available for customization.
9. **`customization_pricing`**: Bulk pricing slabs with min/max quantities and price per piece.
10. **`wholesale_products`**: Wholesale catalog items with MOQ and bulk pricing.
11. **`hero_banners`**: Homepage hero slides, subtitles, CTA button links, and display order.
12. **`site_content`**: Key-value store for announcement bars and dynamic text.
13. **`settings`**: Store configuration (WhatsApp number, address, shipping rates).
14. **`newsletter_subscribers`**: Email collection with subscription status.
15. **`contact_messages`**: Contact form inquiries.

---

## 5. Security & Authorization Architecture

### Multi-Layer Defense:
1. **Database Row Level Security (RLS)**:
   - Enabled on all 15 tables.
   - Public users can only read active products, active banners, approved reviews, and published customization posts.
   - All data mutation (INSERT / UPDATE / DELETE) requires `public.is_admin()` execution.
2. **Hardened `is_admin()` Function**:
   - Configured with `SECURITY DEFINER SET search_path = public, pg_temp;` to prevent search path hijacking.
   - Implements an early exit check: `IF auth.uid() IS NULL THEN RETURN false;` to eliminate infinite recursion risks.
3. **Server-Side API Route Protection (`/api/admin/*`)**:
   - Validates Bearer token via `supabaseAdmin.auth.getUser(token)`.
   - Re-checks `profiles.role === 'admin'` on the server before executing requests.
   - Unauthenticated or customer requests are rejected with `403 Forbidden`.
4. **Customer Data Privacy**:
   - `profiles` table is restricted so customers can only read their own profile (`auth.uid() = id`). Anonymous data harvesting is blocked.
   - `orders` table ensures non-admins can only query orders matching their verified `user_id` (IDOR prevention).
5. **Storage Bucket Security**:
   - `media` bucket allows public read-only access for CDN delivery.
   - Anonymous file uploads are blocked; upload operations require authenticated credentials.
6. **Key Isolation**:
   - `SUPABASE_SERVICE_ROLE_KEY` is strictly used in server-side API files (`pages/api/*`).
   - Browser client files only use `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

---

## 6. Directory Structure

```
luxe-fashion/
├── .env.example                     # Root environment variable template
├── .gitignore                       # Root Git ignore rules (ignores all real .env files)
├── COMPLETE_SUPABASE_SETUP.sql      # Master database setup, schema, and RLS policies
├── README.md                        # Project documentation
│
├── frontend/                        # Next.js Application Root
│   ├── .env.example                 # Frontend environment template
│   ├── .env.local                   # Local credentials (strictly git-ignored)
│   ├── .gitignore                   # Next.js specific git ignore
│   ├── next.config.js               # Next.js headers, image domains, Three.js transpilation
│   ├── package.json                 # Dependencies and scripts
│   │
│   ├── components/                  # Modular React Components
│   │   ├── 3d/                      # Three.js 3D Canvas Hero scene
│   │   ├── admin/                   # AdminLayout, sidebar, and dashboard components
│   │   ├── cart/                    # CartDrawer and coupon application widget
│   │   ├── layout/                  # Navbar and brand Footer
│   │   ├── product/                 # ProductCard and variant pickers
│   │   └── ui/                      # AnnouncementBar, CustomCursor, modals
│   │
│   ├── lib/                         # State & API Configurations
│   │   ├── api.js                   # API helper functions
│   │   ├── apiBaseUrl.js            # Environment-aware base URL resolver
│   │   ├── store.js                 # Zustand global stores (useCartStore, useAuthStore)
│   │   ├── supabase.js              # Supabase browser client initialization
│   │   └── supabaseHealth.js        # Health check utility
│   │
│   ├── pages/                       # Next.js Routing
│   │   ├── _app.js                  # App root with layout guards and toast providers
│   │   ├── index.js                 # Streetwear homepage
│   │   ├── shop.js                  # Product catalog
│   │   ├── customization.js         # Public customization showcase & inquiry
│   │   ├── wholesale.js             # B2B wholesale catalog
│   │   ├── product/[slug].js        # Dynamic product detail & reviews
│   │   │
│   │   ├── admin/                   # Protected Admin Panel
│   │   │   ├── index.js             # Admin router redirect
│   │   │   ├── login.js             # Admin authentication gateway
│   │   │   ├── products.js          # Product management
│   │   │   ├── customization.js     # Customization CMS, blanks & pricing slabs
│   │   │   ├── wholesale.js         # Wholesale inventory
│   │   │   ├── reviews.js           # Reviews moderation panel
│   │   │   ├── banners.js           # Hero banner management
│   │   │   ├── content.js           # Website content management
│   │   │   └── settings.js          # Store configuration
│   │   │
│   │   └── api/                     # Serverless API Endpoints
│   │       ├── admin/               # Protected dashboard, settings, and user endpoints
│   │       ├── coupons/             # Coupon creation and public checkout validation
│   │       ├── products/            # Product queries
│   │       ├── orders/              # Order management and IDOR-safe lookups
│   │       ├── reviews/             # Customer review submission and approvals
│   │       └── analytics/           # Privacy-focused page view tracking
│   │
│   └── styles/
│       └── globals.css              # Tailwind CSS and custom glassmorphism styles
│
└── backend/                         # Legacy backend (Fully migrated to Next.js API routes)
```

---

## 7. Environment Variables Reference

Copy `.env.example` to `frontend/.env.local`:

```env
# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=https://nbwzzwpkusthdhogogqi.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_anon_key_here

# Server-Only Secret (Never expose in browser or prefix with NEXT_PUBLIC_)
SUPABASE_SERVICE_ROLE_KEY=sb_secret_your_service_role_key_here

# WhatsApp Business Configuration
NEXT_PUBLIC_WHATSAPP_NUMBER=917975213690

# Store Configuration
NEXT_PUBLIC_SITE_NAME=ALONA LABEL
NEXT_PUBLIC_API_URL=/api
```

---

## 8. Local Development & Second-Laptop Setup

### Prerequisites:
* Node.js v18.0.0 or higher
* npm v9.0.0 or higher

### Steps:
```bash
# 1. Clone repository
git clone https://github.com/dadapeer79/alona.git
cd alona/frontend

# 2. Install dependencies
npm install

# 3. Create environment file
cp .env.example .env.local
# (Fill in your Supabase URL and keys in .env.local)

# 4. Start development server
npm run dev
# The website will be available at http://localhost:3000

# 5. Build for production
npm run build
```

---

## 9. Vercel Deployment Guide

1. Sign in to [Vercel](https://vercel.com) using your GitHub account.
2. Click **"Add New..."** → **"Project"** → Import **`dadapeer79/alona`**.
3. **Configure Project Settings**:
   * **Framework Preset**: `Next.js`
   * **Root Directory**: `frontend` *(Important)*
   * **Build Command**: `npm run build`
   * **Output Directory**: Default (`.next`)
4. **Add Environment Variables**:
   * `NEXT_PUBLIC_SUPABASE_URL`
   * `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   * `SUPABASE_SERVICE_ROLE_KEY`
   * `NEXT_PUBLIC_WHATSAPP_NUMBER`
   * `NEXT_PUBLIC_SITE_NAME`
   * `NEXT_PUBLIC_API_URL`
5. Click **"Deploy"**. Your application will be live globally in under 60 seconds with SSL enabled.

---

## 10. Access Credentials & Navigation

* **Public Website**: `http://localhost:3000/` (or your live Vercel URL)
* **Admin Portal**: `http://localhost:3000/admin/login`
* **Admin Email**: `shoukathdiyan@gmail.com`

---

## 11. License

© 2026 ALONA LABEL. All rights reserved. Private commercial project.
