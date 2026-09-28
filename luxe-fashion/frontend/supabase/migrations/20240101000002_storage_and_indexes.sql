-- Storage and Indexes

-- Create media bucket
INSERT INTO storage.buckets (id, name, public) VALUES ('media', 'media', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for media bucket
CREATE POLICY "Media objects are public" ON storage.objects FOR SELECT USING (bucket_id = 'media');
CREATE POLICY "Admins can insert media" ON storage.objects FOR INSERT WITH CHECK (
  bucket_id = 'media' AND
  EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
);
CREATE POLICY "Admins can update media" ON storage.objects FOR UPDATE USING (
  bucket_id = 'media' AND
  EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
);
CREATE POLICY "Admins can delete media" ON storage.objects FOR DELETE USING (
  bucket_id = 'media' AND
  EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
);

-- Indexes
CREATE INDEX IF NOT EXISTS products_is_active_idx ON public.products (is_active);
CREATE INDEX IF NOT EXISTS products_slug_idx ON public.products (slug);
CREATE INDEX IF NOT EXISTS wholesale_products_is_active_idx ON public.wholesale_products (is_active);
CREATE INDEX IF NOT EXISTS hero_banners_is_active_idx ON public.hero_banners (is_active);
CREATE INDEX IF NOT EXISTS orders_created_at_idx ON public.orders (created_at DESC);
