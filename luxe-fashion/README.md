# ALONA — Premium Full-Stack Ecommerce Platform

A professional fashion brand website with 3D elements, admin CMS, Google/Phone auth, UPI payments, and auto deployment.

---

## TECH STACK

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14 + React 18 |
| 3D Graphics | Three.js + React Three Fiber |
| Styling | Tailwind CSS + Framer Motion |
| Backend | Node.js + Express.js |
| Database | MongoDB + Mongoose |
| Auth | Google OAuth + Phone OTP (Twilio) |
| Images | Cloudinary |
| State | Zustand |
| Deployment | Vercel (FE) + Render (BE) + MongoDB Atlas (DB) |

---

## QUICK START

### Prerequisites
- Node.js 18+
- MongoDB (local or Atlas)
- npm or yarn

### 1. Clone / Setup

```bash
cd path/to/alona
```

### 2. Setup Backend

```bash
cd backend
cp .env.example .env
# Fill in your .env values (see below)
npm install
npm run dev
```

### 3. Setup Frontend

```bash
cd frontend
cp .env.local.example .env.local
# Set NEXT_PUBLIC_API_URL=http://localhost:5000/api
npm install
npm run dev
```

Open http://localhost:3000

---

## ENVIRONMENT VARIABLES

### Backend (backend/.env)

```env
NODE_ENV=development
PORT=5000
FRONTEND_URL=http://localhost:3000

# MongoDB - Get free cluster at https://mongodb.com/atlas
MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/alona

# JWT
JWT_SECRET=your-super-secret-key-min-32-chars
JWT_EXPIRE=30d
SESSION_SECRET=another-secret-key

# Google OAuth - https://console.cloud.google.com
GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-xxxxx
GOOGLE_CALLBACK_URL=http://localhost:5000/api/auth/google/callback

# Cloudinary - https://cloudinary.com (free tier)
CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=123456789
CLOUDINARY_API_SECRET=your-secret

# Twilio SMS for OTP - https://twilio.com (trial is free)
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your-auth-token
TWILIO_PHONE_NUMBER=+1234567890

# Email (Gmail App Password)
EMAIL_SERVICE=gmail
EMAIL_USER=your@gmail.com
EMAIL_PASSWORD=your-app-password
ADMIN_EMAIL=admin@yourbrand.com

# UPI Payment
UPI_ID=yourid@upi
UPI_NAME=YOUR BRAND NAME
```

### Frontend (frontend/.env.local)

```env
NEXT_PUBLIC_API_URL=http://localhost:5000/api
```

---

## PROJECT STRUCTURE

```
alona/
├── .github/
│   └── workflows/
│       └── deploy.yml          # Auto CI/CD
│
├── backend/
│   ├── config/
│   │   ├── passport.js         # Google OAuth setup
│   │   └── cloudinary.js       # Image upload config
│   ├── middleware/
│   │   └── auth.js             # JWT middleware
│   ├── models/
│   │   ├── User.js             # User schema
│   │   ├── Product.js          # Product schema
│   │   ├── Order.js            # Order schema
│   │   ├── Review.js           # Review schema
│   │   ├── Coupon.js           # Coupon schema
│   │   └── SiteSettings.js     # CMS schema
│   ├── routes/
│   │   ├── auth.js             # Login routes
│   │   ├── products.js         # Product CRUD
│   │   ├── orders.js           # Order management
│   │   ├── users.js            # User profile
│   │   ├── admin.js            # Admin-only routes
│   │   ├── reviews.js          # Reviews
│   │   ├── coupons.js          # Coupon validation
│   │   ├── upload.js           # Image upload
│   │   └── payment.js          # UPI payment
│   ├── utils/
│   │   ├── otp.js              # Twilio OTP
│   │   └── email.js            # Nodemailer
│   ├── .env.example
│   ├── package.json
│   └── server.js               # Entry point
│
├── frontend/
│   ├── components/
│   │   ├── 3d/
│   │   │   ├── HeroCanvas.js   # 3D hero scene
│   │   │   └── ProductViewer3D.js # 360° product viewer
│   │   ├── admin/
│   │   │   └── AdminLayout.js  # Admin sidebar
│   │   ├── cart/
│   │   │   └── CartDrawer.js   # Slide-in cart
│   │   ├── layout/
│   │   │   ├── Navbar.js       # Navigation
│   │   │   └── Footer.js       # Footer
│   │   ├── product/
│   │   │   └── ProductCard.js  # Product card
│   │   └── ui/
│   │       ├── AnnouncementBar.js
│   │       └── CustomCursor.js
│   ├── lib/
│   │   ├── api.js              # Axios API helpers
│   │   └── store.js            # Zustand state
│   ├── pages/
│   │   ├── admin/
│   │   │   ├── index.js        # Dashboard
│   │   │   ├── products.js     # Product management
│   │   │   ├── orders.js       # Order management
│   │   │   └── settings.js     # Site CMS
│   │   ├── auth/
│   │   │   └── callback.js     # OAuth callback
│   │   ├── product/
│   │   │   └── [slug].js       # Product detail
│   │   ├── _app.js
│   │   ├── _document.js
│   │   ├── index.js            # Homepage
│   │   ├── shop.js             # Product listing
│   │   ├── checkout.js         # Checkout + UPI
│   │   ├── login.js            # Auth page
│   │   ├── profile.js          # User profile
│   │   └── wishlist.js         # Wishlist
│   ├── styles/
│   │   └── globals.css         # Global styles
│   ├── .env.local.example
│   ├── next.config.js
│   ├── package.json
│   ├── postcss.config.js
│   └── tailwind.config.js
│
├── .github/workflows/deploy.yml
├── .gitignore
├── render.yaml                 # Render config
└── vercel.json                 # Vercel config
```

---

## FEATURES CHECKLIST

### Design & UI
- [x] 3D animated hero section (Three.js + React Three Fiber)
- [x] 3D rotating elements (golden helix, floating rings, particle field)
- [x] 3D product viewer (360° view, GLB/GLTF support)
- [x] Glassmorphism UI elements
- [x] Gradient backgrounds & gold color theme
- [x] Smooth Framer Motion animations
- [x] Custom cursor with magnetic effects
- [x] Parallax scrolling
- [x] Mobile-responsive design
- [x] Dark theme throughout
- [x] Premium typography (Playfair Display + Cormorant)
- [x] Scrolling announcement bar

### Authentication
- [x] Google OAuth (popup → token → session)
- [x] Phone number + OTP (Twilio SMS)
- [x] JWT authentication
- [x] Protected routes
- [x] Session persistence (Zustand + localStorage)

### Shopping
- [x] Product listing with filters (category, price, sort)
- [x] Search functionality
- [x] Product detail with image zoom
- [x] Size & color selection
- [x] Shopping cart (slide-in drawer)
- [x] Wishlist system (with toggle)
- [x] Product reviews & ratings
- [x] Product badges (New, Sale, Trending, Bestseller)
- [x] Related products

### Checkout & Payment
- [x] Multi-step checkout process
- [x] Auto geolocation (OpenStreetMap reverse geocoding)
- [x] UPI payment with QR code
- [x] Deep links for GPay, PhonePe, Paytm, BHIM
- [x] Cash on Delivery option
- [x] Coupon code support
- [x] Order confirmation emails
- [x] Free shipping calculation

### Admin Panel
- [x] Dashboard with stats (orders, revenue, users)
- [x] Product management (CRUD + image upload)
- [x] Multi-image upload via Cloudinary
- [x] Product flags (New/Sale/Trending/Bestseller)
- [x] Order management with status updates
- [x] Order timeline/history
- [x] Customer management
- [x] Site CMS settings
- [x] Hero section editor
- [x] Banner management
- [x] Announcement bar editor
- [x] Admin email notifications on new orders

### Technical
- [x] MongoDB schemas with validation
- [x] Serverside props (SSR) for SEO
- [x] Rate limiting & helmet security
- [x] Input validation (express-validator)
- [x] Skeleton loading states
- [x] Error handling
- [x] .env configuration
- [x] GitHub Actions CI/CD
- [x] Vercel deployment config
- [x] Render deployment config
- [x] MongoDB Atlas support

---

## DEPLOYMENT GUIDE

### Step 1: MongoDB Atlas (Database)
1. Go to https://mongodb.com/atlas → Create free cluster
2. Create database user & password
3. Whitelist 0.0.0.0/0 (allow all IPs for Render)
4. Copy connection string → set as `MONGODB_URI`

### Step 2: Cloudinary (Images)
1. Sign up at https://cloudinary.com (free plan)
2. Copy Cloud Name, API Key, API Secret
3. Set in backend .env

### Step 3: Google OAuth
1. Go to https://console.cloud.google.com
2. Create new project → APIs & Services → Credentials
3. Create OAuth 2.0 Client ID
4. Add authorized redirect URIs:
   - `http://localhost:5000/api/auth/google/callback` (dev)
   - `https://your-render-url.onrender.com/api/auth/google/callback` (prod)
5. Copy Client ID & Secret to .env

### Step 4: Twilio (OTP - Optional for Dev)
1. Sign up at https://twilio.com (free trial gives $15 credit)
2. Get Account SID, Auth Token, Phone Number
3. Set in backend .env
4. In development, OTP is printed to console (no Twilio needed)

### Step 5: Deploy Backend to Render
1. Push code to GitHub
2. Go to https://render.com → New Web Service
3. Connect GitHub repo
4. Set **Root Directory** to `backend`
5. Build: `npm install` | Start: `node server.js`
6. Add all environment variables from `.env.example`
7. Deploy → copy your Render URL

### Step 6: Deploy Frontend to Vercel
1. Go to https://vercel.com → Import Project
2. Connect GitHub repo
3. Set **Root Directory** to `frontend`
4. Add environment variable:
   - `NEXT_PUBLIC_API_URL` = `https://your-render-url.onrender.com/api`
5. Deploy → copy your Vercel URL

### Step 7: Update Google OAuth Callback
- Go back to Google Console
- Add production callback URL to authorized redirects
- Update `GOOGLE_CALLBACK_URL` in Render env vars
- Update `FRONTEND_URL` to your Vercel URL in Render

### Step 8: Set up GitHub Actions (Auto Deploy)
Add these secrets to your GitHub repo (Settings → Secrets):
| Secret | Description |
|--------|-------------|
| `VERCEL_TOKEN` | From https://vercel.com/account/tokens |
| `VERCEL_ORG_ID` | From .vercel/project.json |
| `VERCEL_PROJECT_ID` | From .vercel/project.json |
| `RENDER_DEPLOY_HOOK` | From Render service settings |

Now every push to `main` automatically deploys!

---

## FIRST ADMIN USER

After deployment, create an admin user via MongoDB Atlas or Compass:
```javascript
// Update user role to admin
db.users.updateOne(
  { email: "your@email.com" },
  { $set: { role: "admin" } }
)
```

---

## DEVELOPMENT

```bash
# Start both servers simultaneously
# Terminal 1:
cd backend && npm run dev

# Terminal 2:
cd frontend && npm run dev
```

Backend: http://localhost:5000
Frontend: http://localhost:3000
Admin: http://localhost:3000/admin

---

## CUSTOMIZATION

### Change Brand Name
1. Update `siteName` in Admin → Site Settings
2. Update `NEXT_PUBLIC_SITE_NAME` in frontend .env

### Change Colors
Edit `frontend/styles/globals.css`:
```css
:root {
  --color-gold: #c9a84c;    /* Primary accent */
  --color-black: #0a0a0a;   /* Background */
}
```

### Add Product Categories
Edit the `category` enum in `backend/models/Product.js`

---

Built with ❤️ — Alone Platform
