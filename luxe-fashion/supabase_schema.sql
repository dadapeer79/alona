-- ============================================
-- ALONA LABEL SUPABASE SCHEMA
-- ============================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Profiles (for admin roles)
CREATE TABLE public.profiles (
    id UUID REFERENCES auth.users(id) PRIMARY KEY,
    email TEXT,
    role TEXT DEFAULT 'user',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 2. Products
CREATE TABLE public.products (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    description TEXT,
    price NUMERIC NOT NULL,
    sale_price NUMERIC,
    category TEXT,
    stock INTEGER DEFAULT 0,
    is_new_arrival BOOLEAN DEFAULT false,
    is_on_sale BOOLEAN DEFAULT false,
    is_trending BOOLEAN DEFAULT false,
    is_active BOOLEAN DEFAULT true,
    images JSONB DEFAULT '[]'::jsonb, -- Array of image URLs
    sizes JSONB DEFAULT '[]'::jsonb,  -- Array of available sizes
    colors JSONB DEFAULT '[]'::jsonb, -- Array of available colors
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 3. Customization Products
CREATE TABLE public.customization_products (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    is_active BOOLEAN DEFAULT true,
    images JSONB DEFAULT '[]'::jsonb,
    available_sizes JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 4. Customization Pricing
CREATE TABLE public.customization_pricing (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    min_quantity INTEGER NOT NULL,
    max_quantity INTEGER, -- NULL means infinity
    price_per_unit NUMERIC NOT NULL,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 5. Wholesale Products
CREATE TABLE public.wholesale_products (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    brand TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    wholesale_price NUMERIC NOT NULL,
    moq INTEGER NOT NULL,
    is_active BOOLEAN DEFAULT true,
    images JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 6. Hero Banners
CREATE TABLE public.hero_banners (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    title TEXT,
    subtitle TEXT,
    button_text TEXT,
    button_link TEXT,
    image_url TEXT,
    is_active BOOLEAN DEFAULT true,
    display_order INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 7. Website Content
CREATE TABLE public.site_content (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    section_id TEXT UNIQUE NOT NULL, -- e.g., 'about', 'announcement_bar'
    title TEXT,
    content TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 8. Settings
CREATE TABLE public.settings (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    key TEXT UNIQUE NOT NULL,
    value JSONB NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- Insert default settings (WhatsApp number)
INSERT INTO public.settings (key, value) VALUES ('whatsapp', '{"number": "917975213690"}'::jsonb) ON CONFLICT DO NOTHING;

-- 9. Orders (To track WhatsApp enquiries/orders if needed)
CREATE TABLE public.orders (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    customer_name TEXT,
    phone TEXT,
    order_type TEXT, -- 'ALONA', 'CUSTOMIZATION', 'WHOLESALE'
    status TEXT DEFAULT 'NEW',
    notes TEXT,
    total_amount NUMERIC,
    items JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 10. Coupons
CREATE TABLE public.coupons (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    description TEXT,
    discount_type TEXT NOT NULL DEFAULT 'percentage',
    discount_value NUMERIC NOT NULL,
    min_order_amount NUMERIC DEFAULT 0,
    max_discount NUMERIC,
    usage_limit INTEGER,
    usage_count INTEGER DEFAULT 0,
    valid_from TIMESTAMP WITH TIME ZONE,
    valid_until TIMESTAMP WITH TIME ZONE,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 11. Customization Posts (Portfolio)
CREATE TABLE public.customization_posts (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    price NUMERIC,
    image_url TEXT,
    category TEXT,
    is_published BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 12. Reviews
CREATE TABLE public.reviews (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    product_id UUID REFERENCES public.products(id) ON DELETE CASCADE,
    user_id UUID,
    user_name TEXT,
    user_avatar TEXT,
    rating INTEGER CHECK (rating >= 1 AND rating <= 5),
    title TEXT,
    comment TEXT,
    is_approved BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);


-- ============================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customization_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customization_pricing ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wholesale_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hero_banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customization_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
-- Create Admin Check Function
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE id = auth.uid() AND role = 'admin'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Public Read Access Policies (Everyone can read active data)
CREATE POLICY "Public can view active products" ON public.products FOR SELECT USING (is_active = true);
CREATE POLICY "Public can view active customization products" ON public.customization_products FOR SELECT USING (is_active = true);
CREATE POLICY "Public can view active pricing slabs" ON public.customization_pricing FOR SELECT USING (is_active = true);
CREATE POLICY "Public can view active wholesale" ON public.wholesale_products FOR SELECT USING (is_active = true);
CREATE POLICY "Public can view active banners" ON public.hero_banners FOR SELECT USING (is_active = true);
CREATE POLICY "Public can view active content" ON public.site_content FOR SELECT USING (is_active = true);
CREATE POLICY "Public can view settings" ON public.settings FOR SELECT USING (true);
CREATE POLICY "Public can view active customization posts" ON public.customization_posts FOR SELECT USING (is_published = true);
CREATE POLICY "Public can view active coupons" ON public.coupons FOR SELECT USING (is_active = true);
CREATE POLICY "Public can view approved reviews" ON public.reviews FOR SELECT USING (is_approved = true);
CREATE POLICY "Users can create reviews" ON public.reviews FOR INSERT WITH CHECK (true); -- Requires further auth check or open for simplicity


-- Admin Full Access Policies (Admins can do everything)
CREATE POLICY "Admin full access products" ON public.products FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access customization" ON public.customization_products FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access pricing" ON public.customization_pricing FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access wholesale" ON public.wholesale_products FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access banners" ON public.hero_banners FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access content" ON public.site_content FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access settings" ON public.settings FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access orders" ON public.orders FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access profiles" ON public.profiles FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access coupons" ON public.coupons FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access customization posts" ON public.customization_posts FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access reviews" ON public.reviews FOR ALL USING (public.is_admin());

-- Profile auto-creation trigger for auth.users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, role)
  VALUES (new.id, new.email, 'admin'); -- Defaulting to admin for this specific use case, modify later if normal users are allowed
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================
-- STORAGE SETUP (Requires manual bucket creation if not using SQL API)
-- ============================================
-- NOTE: Please go to Storage in Supabase and create a public bucket named 'media'.
-- Then configure the RLS policies for the bucket to allow authenticated users to INSERT/UPDATE/DELETE and public to SELECT.
