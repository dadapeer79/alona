// ============================================
// ADMIN - Plain Text Project Reference
// ============================================
import AdminLayout from '../../components/admin/AdminLayout';

const projectReference = String.raw`
ALONA PROJECT REFERENCE
=======================

PROJECT SUMMARY
---------------
Name: ALONA
Type: Full-stack fashion ecommerce web application
Architecture: Next.js frontend + Express.js backend + MongoDB database
Frontend folder: frontend/
Backend folder: backend/
Deployment targets: Vercel (frontend), Render (backend)

LANGUAGES USED
--------------
1. JavaScript
2. HTML
3. CSS

FRONTEND STACK
--------------
Framework: Next.js 14
UI Library: React 18
Styling: Tailwind CSS
Animation: Framer Motion, GSAP
3D: Three.js, @react-three/fiber, @react-three/drei
HTTP client: Axios
State management: Zustand
Data fetching: React Query
Notifications: react-hot-toast
SEO: next-seo
Carousel: Swiper
Scroll smoothing: @studio-freight/lenis
QR code: qrcode.react
Date utils: date-fns

BACKEND STACK
-------------
Runtime: Node.js
Framework: Express.js
Database layer: Mongoose
Authentication: JWT + Passport Google OAuth
Password hashing: bcryptjs
Validation: express-validator
Sessions: express-session
Security: helmet, express-rate-limit, cors
Uploads: multer, multer-storage-cloudinary
Email: nodemailer
Phone OTP: twilio
Logging: morgan

DATABASE
--------
Database: MongoDB
Current URI: mongodb://localhost:27017/alona
Main collections/models:
- User
- Product
- Order
- Review
- Coupon
- SiteSettings

CURRENT ENVIRONMENT VALUES
--------------------------
NODE_ENV=development
PORT=5000
FRONTEND_URL=http://localhost:3000
MONGODB_URI=mongodb://localhost:27017/alona
JWT_SECRET=your-super-secret-jwt-key-change-in-production
JWT_EXPIRE=30d
SESSION_SECRET=your-session-secret-key

GOOGLE OAUTH KEYS
-----------------
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-client-secret
GOOGLE_CALLBACK_URL=http://localhost:5000/api/auth/google/callback

CLOUDINARY KEYS
---------------
CLOUDINARY_CLOUD_NAME=your-cloudinary-cloud-name
CLOUDINARY_API_KEY=your-cloudinary-api-key
CLOUDINARY_API_SECRET=your-cloudinary-api-secret

TWILIO CONFIG
-------------
TWILIO_ACCOUNT_SID=your-twilio-account-sid
TWILIO_AUTH_TOKEN=your-twilio-auth-token
TWILIO_PHONE_NUMBER=+1234567890
Status: Placeholder values still present

EMAIL CONFIG
------------
EMAIL_SERVICE=gmail
EMAIL_USER=your-email@example.com
EMAIL_PASSWORD=your-email-app-password
Status: Production should use a Gmail App Password

ADMIN CONFIG
------------
ADMIN_EMAIL=admin@example.com
ADMIN_PHONE=your-admin-phone
ADMIN_PASSWORD=your-admin-password

MAIN USER FLOWS
---------------
1. Home / catalog browsing flow
   - User visits homepage
   - User browses featured products
   - User opens shop page
   - User opens product details page
   - User adds item to cart / wishlist

2. Authentication flow
   - Google login
   - Phone OTP login
   - Email + password registration
   - Email + password login
   - Forgot password by email OTP
   - Reset password using email OTP

3. Checkout flow
   - Add products to cart
   - Open checkout page
   - Enter shipping details
   - Apply coupon if available
   - Create order
   - Continue to payment flow

4. Admin flow
   - Admin logs in from /login
   - Redirects to /admin
   - Manages products
   - Manages orders
   - Manages customers
   - Manages coupons
   - Updates site settings

5. Media upload flow
   - Admin uploads product images / avatars / banners
   - Backend handles upload with multer
   - Cloudinary stores images

AUTH FLOWS IN DETAIL
--------------------
Google OAuth flow:
1. Frontend login page triggers /api/auth/google
2. Backend redirects to Google consent screen
3. Google returns to /api/auth/google/callback
4. Backend creates JWT
5. Frontend auth callback stores token and user in Zustand/localStorage

Phone OTP flow:
1. User enters mobile number
2. Frontend calls POST /api/auth/send-otp
3. Backend/Twilio sends OTP or dev OTP fallback
4. User enters OTP
5. Frontend calls POST /api/auth/verify-otp
6. Backend logs in existing user or creates new user

Email/password registration flow:
1. User fills name, email, phone, password
2. Frontend calls POST /api/auth/register
3. Backend validates fields
4. Backend creates user with hashed password
5. Backend returns JWT and user payload

Email/password login flow:
1. User enters email or phone and password
2. Frontend calls POST /api/auth/login-password
3. Backend finds user by email or phone
4. Backend compares bcrypt hash
5. Backend returns JWT and user payload

Forgot/reset password flow:
1. User clicks Forgot
2. Frontend calls POST /api/auth/forgot-password
3. Backend creates OTP, stores hash + expiry
4. Email utility sends OTP by email or dev fallback
5. User enters OTP and new password
6. Frontend calls POST /api/auth/reset-password
7. Backend validates OTP and sets new password

BACKEND API ROUTES
------------------
Mounted route groups from server.js:
- /api/auth
- /api/products
- /api/orders
- /api/users
- /api/admin
- /api/reviews
- /api/coupons
- /api/upload
- /api/payment

IMPORTANT AUTH ROUTES
---------------------
GET    /api/auth/google
GET    /api/auth/google/callback
POST   /api/auth/register
POST   /api/auth/login-password
POST   /api/auth/forgot-password
POST   /api/auth/reset-password
POST   /api/auth/send-otp
POST   /api/auth/verify-otp
GET    /api/auth/me

MAIN FRONTEND PAGES
-------------------
/                     -> homepage
/login                -> authentication page
/shop                 -> product listing
/product/[slug]       -> product detail page
/checkout             -> checkout page
/profile              -> user profile
/wishlist             -> wishlist
/admin                -> admin dashboard
/admin/products       -> admin product management
/admin/orders         -> admin order management
/admin/customers      -> admin customer management
/admin/coupons        -> admin coupon management
/admin/settings       -> admin settings
/admin/project-info   -> this text reference page

IMPORTANT FILES
---------------
Backend:
- backend/server.js
- backend/routes/auth.js
- backend/routes/products.js
- backend/routes/orders.js
- backend/routes/admin.js
- backend/models/User.js
- backend/models/Product.js
- backend/models/Order.js
- backend/config/passport.js
- backend/config/cloudinary.js
- backend/utils/email.js
- backend/utils/otp.js
- backend/middleware/auth.js
- backend/scripts/createAdmin.js
- backend/scripts/resetAdminPass.js
- backend/scripts/fixAdmin.js

Frontend:
- frontend/pages/index.js
- frontend/pages/login.js
- frontend/pages/shop.js
- frontend/pages/checkout.js
- frontend/pages/profile.js
- frontend/pages/wishlist.js
- frontend/pages/product/[slug].js
- frontend/pages/admin/index.js
- frontend/components/admin/AdminLayout.js
- frontend/lib/api.js
- frontend/lib/store.js
- frontend/styles/globals.css

AUTH STORAGE DETAILS
--------------------
Frontend state library: Zustand
Persisted storage: localStorage
Storage key used by auth flow: alona-auth
Backend auth transport: JWT token in Authorization header

CURRENT HOSTING CONFIG FILES
----------------------------
Frontend config file: vercel.json
Backend config file: render.yaml

NOTES / RISKS
-------------
1. This page contains real secrets and should only be visible to trusted admins.
2. Google, Cloudinary, email, and JWT secrets should be rotated before production launch.
3. Twilio values are still placeholders.
4. Gmail production setup should use App Password, not a normal account password.
5. Admin credentials here should not be exposed to normal users.

UTILITY COMMANDS
----------------
Backend dev server:
npm run dev

Frontend dev server:
npm run dev

Create admin:
node scripts/createAdmin.js

Reset admin password:
node scripts/resetAdminPass.js "NewPassword123!"

Fix admin credentials:
node scripts/fixAdmin.js
`;

export default function ProjectInfoPage() {
  return (
    <AdminLayout>
      <div className="max-w-6xl">
        <div className="mb-6">
          <h1 className="font-heading text-2xl tracking-widest font-bold mb-2">Project Reference</h1>
          <p className="text-white/40 text-sm">Plain text project document with stack, flows, routes, and configured keys.</p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#060606] overflow-hidden">
          <div className="px-5 py-3 border-b border-white/10 text-xs tracking-[0.3em] text-white/35 uppercase">
            Plain Text View
          </div>
          <pre className="p-5 text-[13px] leading-7 text-white/72 whitespace-pre-wrap break-words overflow-x-auto font-mono">
            {projectReference}
          </pre>
        </div>
      </div>
    </AdminLayout>
  );
}
