import { supabaseAdmin, requireAdmin, getActiveStores, resolveAdminWriteStoreId, recordAdminAuditLog, sanitizeProductImages, PUBLIC_PRODUCT_COLUMNS, slugifyProductSegment, resolveUniqueProductSlug } from '../../../lib/supabaseAdmin';

export default async function handler(req, res) {
  const { slug } = req.query;

  if (req.method === 'GET') {
    const { storeMap, error: storeErr } = await getActiveStores();
    if (storeErr || storeMap.size === 0) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    // Try by slug first, then by id (explicit public projection excludes cost_price)
    let { data: product } = await supabaseAdmin
      .from('products')
      .select(PUBLIC_PRODUCT_COLUMNS)
      .eq('slug', slug)
      .eq('is_active', true)
      .eq('publication_status', 'published')
      .single();

    if (!product) {
      ({ data: product } = await supabaseAdmin
        .from('products')
        .select(PUBLIC_PRODUCT_COLUMNS)
        .eq('id', slug)
        .eq('is_active', true)
        .eq('publication_status', 'published')
        .single());
    }

    // Enforce strict active-store visibility; never expose unassigned or inactive-store listings
    if (
      !product ||
      !product.is_active ||
      (product.publication_status ?? 'published') !== 'published' ||
      !product.store_id ||
      !storeMap.has(product.store_id)
    ) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    // Increment view count (non-blocking)
    supabaseAdmin.from('products').update({ view_count: (product.view_count || 0) + 1 }).eq('id', product.id).then(() => {});

    const normalized = {
      ...product,
      store: storeMap.get(product.store_id) || null,
      is_on_sale: Boolean(product.is_on_sale || (product.sale_price && product.sale_price > 0 && product.sale_price < product.price)),
      isOnSale: Boolean(product.is_on_sale || (product.sale_price && product.sale_price > 0 && product.sale_price < product.price)),
      isNewArrival: product.is_new_arrival,
      isBestseller: product.is_bestseller,
      salePrice: product.sale_price,
      numReviews: product.num_reviews,
    };

    return res.json({ success: true, product: normalized });
  }

  if (req.method === 'PUT') {
    const auth = await requireAdmin(req, res);
    if (!auth) return;

    const { data: existingProduct, error: existingErr } = await supabaseAdmin
      .from('products')
      .select('id, slug, store_id, name')
      .eq('id', slug)
      .maybeSingle();

    if (existingErr) return res.status(400).json({ success: false, message: existingErr.message });
    if (!existingProduct) return res.status(404).json({ success: false, message: 'Product not found.' });

    const body = req.body;
    const salePrice = body.salePrice !== undefined ? Number(body.salePrice) : (body.sale_price !== undefined ? Number(body.sale_price) : undefined);
    const price = body.price !== undefined ? Number(body.price) : undefined;
    const isOnSale = body.isOnSale ?? (salePrice && price && salePrice > 0 && salePrice < price);

    let explicitStoreUpdate = {};
    if (body.store_id !== undefined || body.storeId !== undefined) {
      const { storeId, error: storeErr } = await resolveAdminWriteStoreId({
        storeId: body.store_id ?? body.storeId,
      });
      if (storeErr || !storeId) {
        return res.status(400).json({ success: false, message: storeErr || 'Invalid store_id.' });
      }
      explicitStoreUpdate = { store_id: storeId };
    }

    let explicitSlugUpdate = {};
    if (body.slug !== undefined) {
      const rawSlug = String(body.slug ?? '').trim();
      if (rawSlug) {
        const normalizedSlug = slugifyProductSegment(rawSlug, { fallback: '' });
        if (!normalizedSlug) {
          return res.status(400).json({ success: false, message: 'Product slug must contain letters or numbers.' });
        }
        if (normalizedSlug !== existingProduct.slug) {
          const slugCheck = await resolveUniqueProductSlug({
            desiredSlug: normalizedSlug,
            productName: body.name ?? existingProduct.name,
            storeId: explicitStoreUpdate.store_id ?? existingProduct.store_id,
            excludeProductId: existingProduct.id,
            autoDisambiguate: false,
          });
          if (slugCheck.conflict) {
            return res.status(409).json({
              success: false,
              message: `Slug "${slugCheck.slug}" is already used by another product. Choose a different slug.`,
            });
          }
          explicitSlugUpdate = { slug: slugCheck.slug };
        }
      }
    }

    const payload = {
      ...explicitStoreUpdate,
      ...(body.name !== undefined && { name: body.name }),
      ...explicitSlugUpdate,
      ...(body.description !== undefined && { description: body.description }),
      ...(body.shortDescription !== undefined && { short_description: body.shortDescription }),
      ...(price !== undefined && { price }),
      ...(salePrice !== undefined && { sale_price: salePrice > 0 ? salePrice : null }),
      ...(body.images !== undefined && { images: sanitizeProductImages(body.images) }),
      ...(body.category && { category: body.category }),
      ...(body.collection && { collection: body.collection }),
      ...(body.subCategory !== undefined && { sub_category: body.subCategory }),
      ...(body.tags !== undefined && { tags: body.tags }),
      ...(body.brand !== undefined && { brand: body.brand }),
      ...(body.colors !== undefined && { colors: body.colors }),
      ...(body.sizes !== undefined && {
        sizes: body.sizes,
        size_stock: body.sizes,
        ...(body.stock === undefined && {
          total_stock: Array.isArray(body.sizes) ? body.sizes.reduce((t, s) => t + (Number(s?.stock) || 0), 0) : 0,
        }),
      }),
      ...(body.stock !== undefined && { stock: Number(body.stock) || 0, total_stock: Number(body.stock) || 0 }),
      ...(body.stock_status !== undefined && { stock_status: body.stock_status }),
      ...(body.sku !== undefined && { sku: body.sku || null }),
      ...(isOnSale !== undefined && { is_on_sale: Boolean(isOnSale) }),
      ...(body.isNewArrival !== undefined && { is_new_arrival: body.isNewArrival }),
      ...(body.isBestseller !== undefined && { is_bestseller: body.isBestseller }),
      ...(body.isTrending !== undefined && { is_trending: body.isTrending }),
      ...(body.isFeatured !== undefined && { is_featured: body.isFeatured }),
      ...(body.material !== undefined && { material: body.material }),
      ...(body.fit !== undefined && { fit: body.fit }),
      ...(body.fabric !== undefined && { fabric: body.fabric || null }),
      ...(body.gsm !== undefined && { gsm: body.gsm ? parseInt(body.gsm, 10) : null }),
      ...(body.moq !== undefined && { moq: Math.max(parseInt(body.moq, 10) || 1, 1) }),
      ...(body.price_unit !== undefined && { price_unit: body.price_unit || 'piece' }),
      ...(body.is_customizable !== undefined && { is_customizable: Boolean(body.is_customizable) }),
      ...(body.customization_options !== undefined && { customization_options: body.customization_options }),
      ...(body.is_sponsored !== undefined && { is_sponsored: Boolean(body.is_sponsored) }),
      ...(body.is_active !== undefined && { is_active: Boolean(body.is_active) }),
      ...(body.isActive !== undefined && { is_active: Boolean(body.isActive) }),
      ...(body.category_id !== undefined && { category_id: body.category_id || null }),
      ...(body.publication_status !== undefined && ['draft', 'pending_review', 'published', 'archived'].includes(body.publication_status)
        && { publication_status: body.publication_status }),
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabaseAdmin.from('products').update(payload).eq('id', slug).select().single();
    if (error) {
      if (error.code === '23505' || String(error.message || '').includes('products_slug_key')) {
        return res.status(409).json({
          success: false,
          message: 'That product slug is already in use by another product. Choose a different slug.',
        });
      }
      return res.status(400).json({ success: false, message: error.message });
    }
    if (!data) return res.status(404).json({ success: false, message: 'Product not found' });
    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: 'product_updated',
      entityType: 'product',
      entityId: slug,
      details: { updated_fields: Object.keys(payload) },
    });
    return res.json({ success: true, product: data });
  }

  if (req.method === 'DELETE') {
    const auth = await requireAdmin(req, res);
    if (!auth) return;

    const hardDelete = req.query.hard === 'true';
    const { error } = hardDelete
      ? await supabaseAdmin.from('products').delete().eq('id', slug)
      : await supabaseAdmin.from('products').update({ is_active: false }).eq('id', slug);
    if (error) return res.status(500).json({ success: false, message: error.message });
    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: hardDelete ? 'product_deleted' : 'product_deactivated',
      entityType: 'product',
      entityId: slug,
      details: { hard_delete: hardDelete },
    });
    return res.json({ success: true, message: 'Product deleted' });
  }

  if (req.method === 'PATCH') {
    // Update flags: isBestseller, isNewArrival, isTrending, isOnSale, isFeatured
    const auth = await requireAdmin(req, res);
    if (!auth) return;

    const { isBestseller, isNewArrival, isTrending, isOnSale, isFeatured } = req.body;
    const update = {};
    if (isBestseller !== undefined) update.is_bestseller = isBestseller;
    if (isNewArrival !== undefined) update.is_new_arrival = isNewArrival;
    if (isTrending !== undefined) update.is_trending = isTrending;
    if (isOnSale !== undefined) update.is_on_sale = isOnSale;
    if (isFeatured !== undefined) update.is_featured = isFeatured;

    const { data, error } = await supabaseAdmin.from('products').update(update).eq('id', slug).select().single();
    if (error) return res.status(500).json({ success: false, message: error.message });
    return res.json({ success: true, product: data });
  }

  res.setHeader('Allow', ['GET', 'PUT', 'DELETE', 'PATCH']);
  res.status(405).end();
}
