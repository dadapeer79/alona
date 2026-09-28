// ============================================
// PRODUCT ROUTES
// ============================================
const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Product = require('../models/Product');
const { protect, adminOnly } = require('../middleware/auth');

const COLLECTION_PATTERNS = {
  tops: /(tops?|t-?shirts?|shirts?|tees?|polos?|tank tops?)/i,
  bottoms: /(bottoms?|jeans?|pants?|trousers?|joggers?|shorts?)/i,
  outerwear: /(outerwear|jackets?|hoodies?|sweatshirts?|coats?)/i,
  accessories: /(accessories|caps?|hats?|belts?|wallets?|socks?|bags?)/i,
};

const hasValidSalePrice = (price, salePrice) => (
  Number.isFinite(Number(price)) &&
  Number.isFinite(Number(salePrice)) &&
  Number(salePrice) > 0 &&
  Number(salePrice) < Number(price)
);

const normalizeProductPayload = (payload = {}) => {
  const normalized = {
    ...payload,
    collection: payload.collection || 'tops',
  };

  if (typeof normalized.price !== 'undefined') {
    normalized.price = Number(normalized.price);
  }

  if (normalized.salePrice === '' || normalized.salePrice === null) {
    delete normalized.salePrice;
  } else if (typeof normalized.salePrice !== 'undefined') {
    normalized.salePrice = Number(normalized.salePrice);
  }

  const derivedOnSale = hasValidSalePrice(normalized.price, normalized.salePrice);
  normalized.isOnSale = typeof payload.isOnSale === 'boolean'
    ? payload.isOnSale || derivedOnSale
    : derivedOnSale;

  return normalized;
};

// ─── GET All Products (with filters) ─────────
router.get('/', async (req, res) => {
  try {
    const { category, collection, subCategory, minPrice, maxPrice, sizes, colors,
            isBestseller, isNewArrival, isTrending, isOnSale, isFeatured,
            search, sort, page = 1, limit = 12 } = req.query;

    // Build filter object
    const filter = { isActive: true };
    if (category) filter.category = category;
    if (collection && COLLECTION_PATTERNS[collection]) {
      filter.$or = [
        { collection },
        { subCategory: COLLECTION_PATTERNS[collection] },
        ...(collection === 'accessories' ? [{ category: 'accessories' }, { category: 'bags' }] : []),
      ];
    }
    if (subCategory) {
      const subCategoryRegex = new RegExp(subCategory, 'i');
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { subCategory: subCategoryRegex }];
        delete filter.$or;
      } else {
        filter.subCategory = subCategoryRegex;
      }
    }
    if (isBestseller === 'true') filter.isBestseller = true;
    if (isNewArrival === 'true') filter.isNewArrival = true;
    if (isTrending === 'true') filter.isTrending = true;
    if (isOnSale === 'true') {
      const saleCondition = {
        $or: [
          { isOnSale: true },
          {
            $and: [
              { salePrice: { $gt: 0 } },
              { $expr: { $lt: ['$salePrice', '$price'] } },
            ],
          },
        ],
      };

      if (filter.$and) {
        filter.$and.push(saleCondition);
      } else if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, saleCondition];
        delete filter.$or;
      } else {
        filter.$or = saleCondition.$or;
      }
    }
    if (isFeatured === 'true') filter.isFeatured = true;

    // Price range
    if (minPrice || maxPrice) {
      filter.price = {};
      if (minPrice) filter.price.$gte = Number(minPrice);
      if (maxPrice) filter.price.$lte = Number(maxPrice);
    }

    // Search
    if (search) {
      const searchFilter = [
        { name: new RegExp(search, 'i') },
        { description: new RegExp(search, 'i') },
        { tags: new RegExp(search, 'i') },
      ];
      if (filter.$or || filter.$and) {
        filter.$and = [...(filter.$and || []), { $or: searchFilter }];
        delete filter.$or;
      } else {
        filter.$or = searchFilter;
      }
    }

    // Sort options
    let sortObj = { createdAt: -1 };
    if (sort === 'price-asc') sortObj = { price: 1 };
    if (sort === 'price-desc') sortObj = { price: -1 };
    if (sort === 'rating') sortObj = { rating: -1 };
    if (sort === 'popular') sortObj = { soldCount: -1 };
    if (sort === 'newest') sortObj = { createdAt: -1 };

    const skip = (Number(page) - 1) * Number(limit);
    const [products, total] = await Promise.all([
      Product.find(filter).sort(sortObj).skip(skip).limit(Number(limit)).lean(),
      Product.countDocuments(filter)
    ]);

    const normalizedProducts = products.map((product) => ({
      ...product,
      isOnSale: Boolean(product.isOnSale || hasValidSalePrice(product.price, product.salePrice)),
    }));

    res.json({
      success: true,
      products: normalizedProducts,
      total,
      page: Number(page),
      totalPages: Math.ceil(total / Number(limit))
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── GET Single Product ────────────────────────
router.get('/:slug', async (req, res) => {
  try {
    const productQuery = { isActive: true };
    if (mongoose.Types.ObjectId.isValid(req.params.slug)) {
      productQuery.$or = [{ slug: req.params.slug }, { _id: req.params.slug }];
    } else {
      productQuery.slug = req.params.slug;
    }

    const product = await Product.findOne(productQuery);
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });

    // Increment view count
    product.viewCount = (product.viewCount || 0) + 1;
    await product.save();

    res.json({
      success: true,
      product: {
        ...product.toObject(),
        isOnSale: Boolean(product.isOnSale || hasValidSalePrice(product.price, product.salePrice)),
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Admin: Create Product ─────────────────────
router.post('/', protect, adminOnly, async (req, res) => {
  try {
    const payload = normalizeProductPayload(req.body);
    const product = new Product(payload);
    product.totalStock = product.calculateTotalStock?.() || 0;
    await product.save();
    res.status(201).json({ success: true, product });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// ─── Admin: Update Product ─────────────────────
router.put('/:id', protect, adminOnly, async (req, res) => {
  try {
    const payload = {
      ...normalizeProductPayload(req.body),
      updatedAt: new Date(),
    };
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      payload,
      { new: true, runValidators: true }
    );
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
    res.json({ success: true, product });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// ─── Admin: Delete Product ─────────────────────
router.delete('/:id', protect, adminOnly, async (req, res) => {
  try {
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { isActive: false },
      { new: true }
    );
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
    res.json({ success: true, message: 'Product deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Admin: Update product flags ──────────────
router.patch('/:id/flags', protect, adminOnly, async (req, res) => {
  try {
    const { isBestseller, isNewArrival, isTrending, isOnSale, isFeatured } = req.body;
    const update = {};
    if (typeof isBestseller !== 'undefined') update.isBestseller = isBestseller;
    if (typeof isNewArrival !== 'undefined') update.isNewArrival = isNewArrival;
    if (typeof isTrending !== 'undefined') update.isTrending = isTrending;
    if (typeof isOnSale !== 'undefined') update.isOnSale = isOnSale;
    if (typeof isFeatured !== 'undefined') update.isFeatured = isFeatured;

    const product = await Product.findByIdAndUpdate(req.params.id, update, { new: true });
    res.json({ success: true, product });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
