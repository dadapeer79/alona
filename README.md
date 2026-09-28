# ALONA LABEL

## 1. Project Overview

ALONA LABEL is a premium men's streetwear brand. This project serves as an e-commerce platform built to present limited drops and handle customer orders directly through WhatsApp. 

Main business sections:
1. **ALONA LABEL products**: The main retail streetwear collection.
2. **Customization**: A portfolio of previous customized works where customers can contact ALONA for their own custom bulk designs.
3. **Wholesale / Multi-Brand**: A system to showcase bulk / wholesale product availability.

The customer journey revolves around selecting products, customizing orders, and proceeding to a WhatsApp-based checkout where the order details (including coupons and discounts) are formatted and sent directly to the ALONA team.

---

## 2. Project Objectives

- **Online product presentation**: Showcase streetwear drops with high-quality images and bold design.
- **Product management**: Admin dashboard to manage inventory, sales, stock, colors, and sizes.
- **Customer ordering**: A sleek, slide-out cart drawer.
- **WhatsApp-based ordering**: Seamless conversion of cart data into a formatted WhatsApp message.
- **Coupon system**: Fully integrated discount codes with validation against Supabase.
- **Customization portfolio**: A CMS-driven portfolio of past customized work to inspire new bulk customization orders.
- **Wholesale system**: Showcase B2B multi-brand catalogs.
- **Admin management**: Secure portal to manage products, pricing slabs, content, and coupons.
- **Dynamic content**: Manage announcement bars and hero banners.
- **Supabase backend**: A robust, scalable, real-time database and authentication system.
- **Responsive UI**: Glassmorphism, animations, and neon accents optimized for mobile and desktop.

---

## 3. Technology Stack

- **React / Next.js**: The core frontend framework for rendering components, managing state, and routing.
- **JavaScript**: Handles user interactions, cart logic, coupon calculations, and WhatsApp message generation.
- **Tailwind CSS**: Used for rapid, responsive UI styling, custom neon text, and glassmorphic designs.
- **Framer Motion**: Provides the smooth micro-interactions, page transitions, and slide-out cart animations.
- **Zustand**: Lightweight global state management for the Cart and Auth states.
- **Supabase (supabase-js)**: The Backend-as-a-Service providing the PostgreSQL Database, Authentication, and Storage.
- **React Hot Toast**: For elegant toast notifications.

---

## 4. Architecture

```
CUSTOMER
   ↓
REACT FRONTEND (Next.js App)
   ↓
SUPABASE CLIENT
   ↓
SUPABASE
 ┌──────────────┐
 │ Auth         │
 │ Database     │
 │ Storage      │
 │ RLS          │
 └──────────────┘
```

Every layer communicates directly via the Supabase client using public anonymized keys. Data mutations (inserts/updates) are protected by Row Level Security (RLS) policies requiring an authenticated `admin` profile.

---

## 5. Folder Structure

```
luxe-fashion/
 ├── frontend/
 │    ├── components/    # Reusable React components (UI, cart, product cards)
 │    ├── lib/           # Supabase client config, Zustand store
 │    ├── pages/         # Next.js routes (index, shop, customization, wholesale)
 │    │    └── admin/    # Protected admin routes
 │    ├── public/        # Static assets (fonts, icons)
 │    └── styles/        # Global CSS (index.css with Tailwind)
 ├── backend/            # Legacy backend (Express/MongoDB) - Deprecated in favor of Supabase
 ├── supabase_schema.sql # Master schema and RLS policies
```

---

## 6. React Architecture

- **Components**: The UI is broken down into modular components (`Navbar`, `ProductCard`, `CartDrawer`).
- **State**: Local component state is handled via `useState`, while global states (like Cart items and Applied Coupons) use `Zustand`.
- **Data Fetching**: Next.js `getServerSideProps` is used for SSR on the homepage and dynamic product pages to ensure fast load times and SEO. Client-side fetching is used in the admin panel.
- **Routing**: Handled by Next.js file-based routing inside the `pages/` directory.

---

## 7. JavaScript Architecture

- **Cart Logic**: Managed in `lib/store.js` using Zustand. It handles adding items, checking sizes/colors, calculating subtotal, validating and applying coupons, and calculating the final discount.
- **WhatsApp Message Generation**: The cart and customization pages loop over selected items and format a text string containing all product details, quantities, coupons, and final prices, then open a `wa.me` link.
- **API Requests**: Directly uses `@supabase/supabase-js` to query tables.

---

## 8. CSS / UI Architecture

- **Styling**: Tailwind CSS combined with custom CSS classes in `globals.css` (e.g., `.glass`, `.gradient-neon`, `.text-neon`).
- **Responsive**: Tailwind's `sm:`, `md:`, and `lg:` prefixes ensure fluid layouts.
- **Animations**: `framer-motion` adds slide-in effects for the cart drawer and fade-ins for product grids.

---

## 9. Supabase Architecture

Supabase is the **single source of truth** for this project.

- **Supabase Database**: Stores all products, coupons, customization posts, wholesale items, and site content.
- **Supabase Auth**: Handles admin authentication.
- **Supabase Storage**: Stores uploaded images in the `media` bucket.
- **Supabase RLS**: Row Level Security ensures that only admins can modify data, while public users can only read active/published items.

---

## 10. Supabase Database Tables

- **`products`**: Stores ALONA label retail products.
  - *Columns*: id, name, price, sale_price, stock, sizes, colors, images, is_active
- **`coupons`**: Stores discount codes.
  - *Columns*: code, discount_type, discount_value, min_order_amount, max_discount, is_active
- **`customization_posts`**: Stores the portfolio of past customized works.
  - *Columns*: title, description, price, image_url, category, is_published
- **`customization_products`**: Base blanks available for bulk customization.
- **`customization_pricing`**: Bulk pricing slabs based on minimum quantity.
- **`wholesale_products`**: Products available for B2B multi-brand purchasing.
- **`hero_banners`** & **`site_content`**: Manage homepage dynamic content.
- **`profiles`**: Links to `auth.users` to designate admin roles.

---

## 11. Supabase RLS

Row Level Security ensures data safety.
- **SELECT**: Public users can read products where `is_active = true` (or `is_published = true`).
- **INSERT/UPDATE/DELETE**: Only users with an admin profile can mutate data.
- **Admin Function**: A custom Postgres function `public.is_admin()` checks the `profiles` table to authorize mutations.

---

## 12. Supabase Storage

- **Bucket**: `media` (Public bucket)
- **Usage**: Used to store product images, banner images, and customization portfolio images.
- **Flow**: Admin uploads file via React -> Supabase Storage -> Returns public URL -> URL saved to database table.

---

## 13. Authentication

- **Admin Login**: Uses Supabase Auth (`supabase.auth.signInWithPassword`).
- **Route Protection**: The `_app.js` and individual admin pages check for the admin role and redirect to `/admin/login` if unauthorized.
- **Security**: Service-role keys are NOT used in the frontend. Security is entirely handled by RLS policies.

---

## 14. Admin Portal

- **ALONA Products**: Manage main retail inventory.
- **Wholesale**: Manage B2B multi-brand products.
- **Customization**: Three tabs to manage Customization Blanks, Bulk Pricing, and the Portfolio CMS.
- **Coupons**: Manage percentage and fixed-value discount codes with validity dates and usage limits.
- **Content**: Manage the hero banner and announcement text.

---

## 15. Product System

- **Admin**: Creates product, uploads images, sets sizes/colors/stock -> Saves to `products` table.
- **Customer Website**: Fetches active products and displays them. Prices, stock, and variations are pulled directly from Supabase.

---

## 16. Coupon System

- **Creation**: Admin creates a coupon in the dashboard (e.g., "ALONA10", 10% off, min order 999).
- **Validation**: Customer enters code in the `CartDrawer`. The app queries the Supabase `coupons` table. If active, unexpired, and meets the minimum order, the discount is calculated.
- **WhatsApp**: The applied coupon code and discount amount are appended to the WhatsApp checkout message.

---

## 17. Customization System

- **CMS / Portfolio**: Admin uploads past work (Image, Title, Description, Price).
- **Customer View**: The customer visits `/customization`, sees the "Our Past Work" portfolio, and can click "Contact for Customization".
- **WhatsApp**: Generates an enquiry message referencing the specific portfolio item and price.

---

## 18. Wholesale System

- **Wholesale Products**: Admin manages products with a Minimum Order Quantity (MOQ).
- **Customer View**: Retailers view the B2B catalog and submit bulk enquiries via WhatsApp.

---

## 19. WhatsApp Ordering

- Customers select products, sizes, and colors.
- Items are added to the Zustand cart.
- On "Order on WhatsApp", JavaScript maps over the cart items and formats a message including:
  - Items, quantities, sizes, colors
  - Subtotal
  - Applied Coupon Code & Discount amount
  - Final Total
- The user is redirected to `https://wa.me/...`

---

## 20. API Keys / Environment Variables

The project uses `.env.local` to store environment variables safely.
DO NOT put real secret values in the README.

- `NEXT_PUBLIC_SUPABASE_URL`: The URL of your Supabase project (Public).
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: The public anon key for Supabase (Public).
- `NEXT_PUBLIC_WHATSAPP_NUMBER`: The business WhatsApp number for receiving orders (Public).

---

## 21. API Integration Explanation

- **Supabase**: Handles all Database queries and Authentication via the `@supabase/supabase-js` SDK.
- **Legacy API (`api.js`)**: Previously handled requests to a Node/Express backend. This has been largely deprecated in favor of direct Supabase integration to maintain a single source of truth.

---

## 22. Environment Setup

1. **Clone the project**
2. **Install dependencies**: `npm install` inside the `frontend/` directory.
3. **Configure Environment Variables**: Copy `.env.local.example` to `.env.local` and add your Supabase URL, Anon Key, and WhatsApp number.
4. **Run locally**: `npm run dev`
5. **Build for production**: `npm run build`

---

## 23. Supabase Setup

1. Create a Supabase Project.
2. Run the SQL from `supabase_schema.sql` in the Supabase SQL Editor to create tables and RLS policies.
3. Create a public storage bucket named `media`.
4. Create an admin user in Authentication and ensure their role is set to `admin` in the `profiles` table.

---

## 24. Deployment

Intended for deployment on **Vercel** (for the Next.js frontend).
Ensure environment variables are configured in the Vercel project settings.

---

## 25. Git / GitHub

To push changes to GitHub:
```bash
git add .
git commit -m "Description of changes"
git push
```
Ensure `.env` files are never tracked by Git. (Handled via `.gitignore`).

---

## 26. Common Problems & Solutions

- **Images not uploading**: Check if the `media` bucket exists in Supabase Storage and is set to public.
- **Coupons not working**: Ensure the SQL migration for `coupons` has been run and RLS allows reading.
- **WhatsApp not opening**: Check if `NEXT_PUBLIC_WHATSAPP_NUMBER` is set correctly in `.env.local`.
- **Admin login fails**: Verify the user exists in Supabase Auth and has an `admin` role in the `profiles` table.

---

## 27. How Data Flows Through the Website

```
ADMIN -> React Admin UI -> Supabase Client -> Supabase Database -> Customer React UI

Coupon Example:
Admin creates coupon -> Supabase coupons table -> Customer enters code in cart -> Validated via Supabase -> Discount calculated in Zustand -> Final total sent to WhatsApp
```

---

## 28. Learning Guide — "HOW THIS WEBSITE WORKS"

- **Page Load**: Next.js loads the page, fetching initial product data from Supabase using `getServerSideProps` for fast rendering.
- **Interactions**: React state and Framer Motion handle UI updates, such as the slide-out cart.
- **Data Integrity**: Supabase stores the products and coupons. When a customer adds an item or applies a coupon, it checks against Supabase or uses the local Zustand store state to calculate totals safely before sending the intent via WhatsApp.

---

## 29. Viva / Interview Questions

- **Why React?** Allows for modular, reusable components and fast client-side rendering.
- **Why Supabase?** Provides a robust, scalable backend with a built-in PostgreSQL database, Auth, Storage, and Realtime capabilities without managing servers.
- **What is RLS?** Row Level Security ensures that even if API keys are public, only authorized users (admins) can modify the database.
- **How does the coupon system work?** Customers enter a code, it is validated against the Supabase `coupons` table. If valid, Zustand calculates the subtotal and applies the percentage/fixed discount. The final breakdown is sent to WhatsApp.
- **How does WhatsApp integration work?** JavaScript formats the cart data and order details into a URL-encoded string and opens a `wa.me` link, acting as a seamless checkout flow without a payment gateway integration.

---

## 30. Future Improvements

- Full Payment Gateway Integration (Stripe/Razorpay) to replace WhatsApp ordering.
- Automated Email Invoices on order placement.
- Real-time stock decrementing upon order confirmation.
- User accounts for customers to view order history.
