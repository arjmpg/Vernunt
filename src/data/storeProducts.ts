import type { StoreProduct, StoreCategory, StoreCoupon, StoreOrder, StoreAttribute } from '../types/store.ts';
import {
  KIDS_3D_CASTING_PRODUCT_ID,
  KIDS_3D_CASTING_IMAGES,
  CASTING_PACKAGES,
  CASTING_ADDONS,
  CASTING_MATERIALS_TABLE,
  CASTING_FRAME_CUSTOMIZATION_NOTE,
} from '../utils/castingServiceUtils.ts';
import {
  FREE_ENGLISH_ALPHABET_BOOK_ID,
  ALPHABET_BOOK_MRP,
  ALPHABET_BOOK_BANGALORE_PRICE,
  ALPHABET_BOOK_BANGALORE_SHIPPING,
} from '../utils/alphabetBookPricing.ts';

export const STORE_CATEGORIES: StoreCategory[] = [
  {
    id: 'all',
    name: 'All Products',
    slug: 'all',
    icon: '✨',
    description: 'Explore full catalog of safe, curated, and developmental play products.',
    ageTag: 'All Ages',
    displayOrder: 1
  },
  {
    id: 'kids-clothing',
    name: 'Kids Clothing',
    slug: 'kids-clothing',
    icon: '👕',
    description: '100% skin-safe, breathable organic cotton apparel, festive ethnic wear, and daily sets curated for boys and girls.',
    ageTag: '0 - 12y',
    ageRange: '0 - 12y',
    isFeatured: true,
    displayOrder: 2,
    thumbnailImage: 'https://images.unsplash.com/photo-1518831959646-742c3a14ebf7?w=800&auto=format&fit=crop&q=80',
    bannerImage: 'https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?w=1200&auto=format&fit=crop&q=80',
    subcategories: ['Boy', 'Girl']
  },
  {
    id: 'kids-jewellery',
    name: 'Kids Jewellery',
    slug: 'kids-jewellery',
    icon: '👑',
    description: 'Hallmarked 925 sterling silver, hypoallergenic nazariya bangles, baby payal, and smooth screw-back earrings safe for sensitive baby skin.',
    ageTag: '0 - 10y',
    ageRange: '0 - 10y',
    isFeatured: true,
    displayOrder: 3,
    thumbnailImage: 'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?w=800&auto=format&fit=crop&q=80',
    bannerImage: 'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?w=1200&auto=format&fit=crop&q=80',
    subcategories: ['Nazariya & Bangles', 'Silver Payal & Anklets', 'Baby Earrings & Studs', 'Pendants & Necklaces', 'Charm Bracelets']
  },
  {
    id: 'baby-care',
    name: 'Baby Care Products',
    slug: 'baby-care',
    icon: '🧴',
    description: 'Pediatrician-tested chemical-free bamboo diapers, 99% pure water wipes, gentle tear-free soaps, soothing lotions, and rash relief.',
    ageTag: '0 - 3y',
    ageRange: '0 - 3y',
    isFeatured: true,
    displayOrder: 4,
    thumbnailImage: 'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=800&auto=format&fit=crop&q=80',
    bannerImage: 'https://images.unsplash.com/photo-1555252333-9f8e92e65df9?w=1200&auto=format&fit=crop&q=80',
    subcategories: ['Diapers & Wipes', 'Baby Lotions & Creams', 'Gentle Soaps & Washes', 'Rash Relief & Powders', 'Hair Oils & Massage Oils']
  },
  {
    id: 'kids-food',
    name: 'Kids Food & Organic Nutrition',
    slug: 'kids-food',
    icon: '🥑',
    description: '100% organic sprouted porridges, freeze-dried real fruit melts, teething rusks, and wholesome snacks without preservatives.',
    ageTag: '6m - 10y',
    ageRange: '6m - 10y',
    isFeatured: true,
    displayOrder: 5,
    thumbnailImage: 'https://images.unsplash.com/photo-1590080875515-8a3a8dc5735e?w=800&auto=format&fit=crop&q=80',
    bannerImage: 'https://images.unsplash.com/photo-1498837167922-ddd27525d352?w=1200&auto=format&fit=crop&q=80',
    subcategories: ['Sprouted Porridges & Purees', 'Freeze-Dried Fruit Melts', 'Teething Biscuits & Rusks', 'Brain-Growth Superfoods', 'Millet Crunchies & Puffs', 'Immune Booster Bites']
  },
  {
    id: 'montessori-stem',
    name: 'Montessori & STEM',
    slug: 'montessori-stem',
    icon: '🧩',
    description: 'Sensory wooden toys, robotics kits, logic puzzles, and brain boosters.',
    ageTag: '1 - 12y',
    isFeatured: true,
    displayOrder: 3,
    thumbnailImage: 'https://images.unsplash.com/photo-1596461404969-9ae70f2830c1?w=800&auto=format&fit=crop&q=80',
    bannerImage: 'https://images.unsplash.com/photo-1516627145497-ae6968895b74?w=1200&auto=format&fit=crop&q=80',
    subcategories: ['Sensory Puzzles', 'Solar Robotics', 'Logic Blocks', 'Math & Geometry']
  },
  {
    id: 'art-craft',
    name: 'Art & Creative Craft',
    slug: 'art-craft',
    icon: '🎨',
    description: 'Non-toxic paints, modeling clay, origami sets, and DIY pottery kits.',
    ageTag: '2 - 10y',
    isFeatured: true,
    displayOrder: 4,
    thumbnailImage: 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=800&auto=format&fit=crop&q=80',
    bannerImage: 'https://images.unsplash.com/photo-1460661419201-fd4cecdf8a8b?w=1200&auto=format&fit=crop&q=80',
    subcategories: ['Finger Paints', 'Organic Clay', 'Origami & Paper Craft', 'Canvas Painting Sets']
  },
  {
    id: 'kids-books',
    name: 'Books & Story Sets',
    slug: 'kids-books',
    icon: '📚',
    description: 'Bilingual picture books, early phonics, moral tales, and interactive sound books.',
    ageTag: '0 - 8y',
    isFeatured: true,
    displayOrder: 5,
    thumbnailImage: 'https://images.unsplash.com/photo-1512820790803-83ca734da794?w=800&auto=format&fit=crop&q=80',
    bannerImage: 'https://images.unsplash.com/photo-1457369804613-52c61a468e7d?w=1200&auto=format&fit=crop&q=80',
    subcategories: ['Board Books', 'Phonics & Letters', 'Bedtime Stories', 'Bilingual Panchatantra']
  },
  {
    id: 'safety-health',
    name: 'Child Safety & Care',
    slug: 'safety-health',
    icon: '🛡️',
    description: 'Silicone corner guards, organic teething cutlery, GPS safety bands, and first-aid.',
    ageTag: '0 - 6y',
    isFeatured: true,
    displayOrder: 6,
    thumbnailImage: 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=800&auto=format&fit=crop&q=80',
    bannerImage: 'https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?w=1200&auto=format&fit=crop&q=80',
    subcategories: ['Baby Proofing', 'Teething Cutlery', 'First Aid', 'Safety Smart Wear']
  },
  {
    id: 'playdate-gear',
    name: 'Playdate & Outdoor Gear',
    slug: 'playdate-gear',
    icon: '⚽',
    description: 'Toddler balance bikes, splash play mats, agility cones, and kids sports gear.',
    ageTag: '2 - 12y',
    isFeatured: false,
    displayOrder: 7,
    thumbnailImage: 'https://images.unsplash.com/photo-1576788366964-b5860d5b78f6?w=800&auto=format&fit=crop&q=80',
    bannerImage: 'https://images.unsplash.com/photo-1516627145497-ae6968895b74?w=1200&auto=format&fit=crop&q=80',
    subcategories: ['Balance Bikes', 'Outdoor Balls', 'Play Tents', 'Agility Obstacles']
  },
  {
    id: 'digital-kits',
    name: 'Digital Activity Packs',
    slug: 'digital-kits',
    icon: '⚡',
    description: 'Printable homeschool worksheets, flashcards, sensory prompts, and milestone charts.',
    ageTag: '2 - 8y',
    isFeatured: false,
    displayOrder: 8,
    thumbnailImage: 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=800&auto=format&fit=crop&q=80',
    bannerImage: 'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=1200&auto=format&fit=crop&q=80',
    subcategories: ['Printable Worksheets', 'Sensory Milestone Trackers', 'Flashcards', 'Audiobook Guides']
  }
];

export const DEFAULT_STORE_ATTRIBUTES: StoreAttribute[] = [
  {
    id: 'attr-flavor',
    name: 'Flavor / Taste',
    slug: 'flavor',
    type: 'select',
    isGlobal: true,
    visibleOnProductPage: true,
    description: 'Flavor profiles for organic kid foods and nutrition blends',
    terms: [
      { id: 'term-fl-1', name: 'Alphonso Mango & Strawberry', slug: 'alphonso-mango-strawberry' },
      { id: 'term-fl-2', name: 'Banana & Sprouted Ragi', slug: 'banana-sprouted-ragi' },
      { id: 'term-fl-3', name: 'Apple & Ceylon Cinnamon', slug: 'apple-ceylon-cinnamon' },
      { id: 'term-fl-4', name: 'Raw Cacao & Sprouted Almond', slug: 'raw-cacao-almond' },
      { id: 'term-fl-5', name: 'Creamy Tomato & Basil Herb', slug: 'creamy-tomato-herb' },
      { id: 'term-fl-6', name: 'Wild Berry Burst', slug: 'wild-berry-burst' },
      { id: 'term-fl-7', name: 'Cardamom & Palm Jaggery', slug: 'cardamom-palm-jaggery' }
    ]
  },
  {
    id: 'attr-pack-size',
    name: 'Pack Size / Weight',
    slug: 'pack-size',
    type: 'button',
    isGlobal: true,
    visibleOnProductPage: true,
    description: 'Weight and container sizes for pantry and toy bundles',
    terms: [
      { id: 'term-ps-1', name: '150g Trial Pouch', slug: '150g-trial' },
      { id: 'term-ps-2', name: '300g Standard Jar', slug: '300g-standard' },
      { id: 'term-ps-3', name: '600g Family Value Pack', slug: '600g-family' },
      { id: 'term-ps-4', name: 'Pack of 3 Assorted Flavors', slug: 'pack-of-3' }
    ]
  },
  {
    id: 'attr-dietary',
    name: 'Dietary & Organic Standard',
    slug: 'dietary-standard',
    type: 'select',
    isGlobal: true,
    visibleOnProductPage: true,
    description: 'Certifications and pediatric dietary safety classifications',
    terms: [
      { id: 'term-dt-1', name: '100% Certified Organic & Non-GMO', slug: 'organic-non-gmo' },
      { id: 'term-dt-2', name: 'Zero Added Refined Sugar / Jaggery Only', slug: 'zero-refined-sugar' },
      { id: 'term-dt-3', name: 'Gluten-Free & Easy To Digest', slug: 'gluten-free' },
      { id: 'term-dt-4', name: '100% Vegan / Dairy-Free', slug: 'vegan-dairy-free' },
      { id: 'term-dt-5', name: 'Nut-Free School-Safe', slug: 'nut-free' }
    ]
  },
  {
    id: 'attr-age-stage',
    name: 'Milestone Age Stage',
    slug: 'age-stage',
    type: 'button',
    isGlobal: true,
    visibleOnProductPage: true,
    description: 'Pediatric stage recommendation for foods and learning kits',
    terms: [
      { id: 'term-as-1', name: 'Stage 1: Infants (6m - 12m)', slug: 'stage-1-infants' },
      { id: 'term-as-2', name: 'Stage 2: Toddlers (1y - 3y)', slug: 'stage-2-toddlers' },
      { id: 'term-as-3', name: 'Stage 3: Preschoolers (3y - 6y)', slug: 'stage-3-preschool' },
      { id: 'term-as-4', name: 'Stage 4: Juniors (6y - 12y)', slug: 'stage-4-juniors' }
    ]
  },
  {
    id: 'attr-material',
    name: 'Toy Material & Safety',
    slug: 'material',
    type: 'select',
    isGlobal: true,
    visibleOnProductPage: true,
    description: 'Non-toxic raw material certification',
    terms: [
      { id: 'term-mat-1', name: 'Neem Wood & Organic Beeswax Polish', slug: 'neem-wood' },
      { id: 'term-mat-2', name: 'Food-Grade LFGB Platinum Silicone', slug: 'platinum-silicone' },
      { id: 'term-mat-3', name: '100% Organic GOTS Cotton Canvas', slug: 'gots-cotton' },
      { id: 'term-mat-4', name: 'BPA-Free Recyclable ABS', slug: 'bpa-free-abs' }
    ]
  }
];

export const STORE_COUPONS: StoreCoupon[] = [
  {
    code: 'VERNUNT15',
    description: '15% Off across all products on orders above ₹999',
    discountType: 'percentage',
    amount: 15,
    minSpend: 999,
    maxDiscount: 450,
    isActive: true,
    usageCount: 412,
    highlightText: '🎉 Best Value'
  },
  {
    code: 'FIRSTPLAY200',
    description: 'Flat ₹200 Off for your child’s first store purchase (Min order ₹800)',
    discountType: 'fixed_cart',
    amount: 200,
    minSpend: 800,
    isActive: true,
    usageCount: 890,
    highlightText: '👶 New Parent Welcome'
  },
  {
    code: 'FREESHIP',
    description: 'Free Express 24-Hour Shipping on any order',
    discountType: 'free_shipping',
    amount: 0,
    minSpend: 499,
    isActive: true,
    usageCount: 1250,
    highlightText: '🚚 Express Courier'
  },
  {
    code: 'VIPFAMILY500',
    description: 'Exclusive ₹500 OFF for VIP Family Club Members (Min order ₹2,000)',
    discountType: 'fixed_cart',
    amount: 500,
    minSpend: 2000,
    isActive: true,
    usageCount: 165,
    highlightText: '👑 VIP Exclusive'
  }
];

export { FREE_ENGLISH_ALPHABET_BOOK_ID };

export const INITIAL_STORE_PRODUCTS: StoreProduct[] = [
  {
    id: KIDS_3D_CASTING_PRODUCT_ID,
    name: 'Kids 3D Casting',
    slug: 'kids-3d-casting',
    shortDescription:
      '3D Baby Hand & Foot Casting Keepsake — Capture every tiny wrinkle, crease & fingerprint forever with 100% baby-safe, seaweed-based molding. Home visits across Bangalore & Bangalore Rural.',
    description: `3D Baby Hand & Foot Casting — Capture Every Tiny Detail Forever

Preserve your baby’s earliest milestones with our safe, artist-assisted 3D Hand and Foot Casting keepsake experience. Designed to capture the finest skin textures, tiny wrinkles, and delicate fingerprints, every session transforms a fleeting childhood moment into a timeless, museum-grade 3D framed sculpture.

Crafted using 100% non-toxic, hypoallergenic, seaweed-based molding powder, the gentle gel sets in just 60–90 seconds—making it completely comfortable for newborn skin and stress-free for parents. Once cured, high-strength dental-grade casting stone creates a durable, porcelain-like finish hand-painted in radiant metallic hues and custom-framed for your nursery or as an unforgettable gift.

Key Highlights:
• Ultra-Fine Precision: Captures microscopic creases, tiny lines, and delicate nail beds with lifelike clarity.
• 100% Baby-Safe Materials: Dermatologically tested, hypoallergenic, biodegradable, and completely gentle on sensitive newborn skin.
• Fast & Fuss-Free Molding: Quick-setting seaweed gel solidifies in 60–90 seconds to keep your little one calm and happy.
• Complimentary Personalization Included: Baby birth details (DOB, birth weight, time & blood group charms) and Baby / Family Name are included FREE with every package.

Standard Photo Frame Sizes (Included in Base Package Cost):
• One Hand + One Leg: Approx. 12 × 16 inches
• Two Hands + Two Legs: Approx. 16 × 18 inches
• With Full Photo (2 Hands + 2 Legs + Photo): Approx. 18 × 20 inches

Frame & Customization Note:
All listed package prices include a standard photo frame without lighting. If you require larger frame dimensions, alternative frame styles, or LED lighting, additional charges will apply based on your selections. Please note that final frame sizes may vary slightly depending on mould proportions, and the exact dimensions will be confirmed by Kushi Memories 3D Casting once they visit your location.

Ideal For: Newborns, infants (0–12 months), toddlers, baby showers, first birthdays, family keepsakes, and thoughtful new-parent gifts.

Booking & Delivery Info:
• Home visits available across Bangalore & Bangalore Rural — pick from available slots.
• Pay 50% advance online to confirm your slot; pay the remaining 50% upon final delivery.
• Handcrafted & delivered within 20–25 days after your casting session.`,
    price: 5500,
    regularPrice: 6500,
    salePrice: 5500,
    onSale: true,
    discountPercentage: 15,
    sku: 'VRN-CAST-3D-01',
    stockQuantity: 50,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Art & Creative Craft',
    subcategory: '3D Keepsake Casting',
    ageGroup: '0-12m',
    ageLabel: '0m - 5y & Family',
    featuredImage: KIDS_3D_CASTING_IMAGES.main,
    galleryImages: KIDS_3D_CASTING_IMAGES.gallery,
    tags: [
      'Kids 3D Casting',
      'Baby Hand Foot Casting',
      'Family Casting',
      'Bangalore Home Visit',
      'Baby Keepsake',
      'Newborn Gift',
      'Hypoallergenic',
    ],
    attributes: [
      {
        name: 'Casting Package',
        options: CASTING_PACKAGES.map((pkg) => pkg.name),
      },
    ],
    variations: CASTING_PACKAGES.map((pkg) => ({
      id: pkg.variationId,
      sku: pkg.sku,
      attributes: { 'Casting Package': pkg.name },
      price: pkg.price,
      regularPrice: pkg.regularPrice,
      stockQuantity: 25,
      inStock: true,
      imageUrl: KIDS_3D_CASTING_IMAGES.main,
    })),
    rating: 4.9,
    reviewCount: 48,
    reviews: [],
    qaList: [
      {
        id: 'qa-cast-1',
        question: 'Is the molding material safe for a newborn baby?',
        askedBy: 'Ananya R.',
        date: '2026-08-12',
        answer:
          'Yes! We use 100% non-toxic, hypoallergenic Sodium Alginate derived from natural seaweed extract. It forms a soft, skin-safe gel that sets in 60–90 seconds with zero heat or irritation.',
        answeredBy: 'Kushi Memories 3D Casting',
      },
      {
        id: 'qa-cast-2',
        question: 'When can the casting artist visit our home?',
        askedBy: 'Karthik M.',
        date: '2026-08-19',
        answer:
          'Home casting visits are available across Bangalore and Bangalore Rural by appointment. You can pick from the available slots for home visit right here before booking.',
        answeredBy: 'Kushi Memories 3D Casting',
      },
    ],
    isFeatured: true,
    isHighlighted: true,
    isBestSeller: true,
    isNewArrival: true,
    badges: [
      '100% Baby-Safe Seaweed Gel',
      '50% Advance • 50% On Delivery',
      'Home Visit Available (BLR)',
      'Baby Details & Name FREE',
      'Delivery: 20–25 Days',
    ],
    gstRate: 12,
    brand: 'Kushi Memories 3D Casting',
    vendorName: 'Kushi Memories 3D Casting',
    deliveryDaysEstimate: 25,
    deliveryWindowLabel: '20–25 Days',
    approvalStatus: 'approved',
    isActive: true,
    isAllIndiaDelivery: false,
    isFreeShipping: false,
    shippingFee: 0,
    defaultShippingFee: 0,
    isServiceBookingProduct: true,
    serviceAreaType: 'bangalore_and_rural',
    hideVendorUntilPaid: true,
    weekendOnlyBooking: true,
    advancePaymentPercent: 50,
    vendorSplitPercent: 40,
    platformCommissionPercent: 10,
    frameCustomizationNote: CASTING_FRAME_CUSTOMIZATION_NOTE,
    includedFreeItems: [
      'Baby Birth Details (DOB, Weight, Time & Blood Group Charms) — FREE',
      'Custom Baby / Family Name Engraving — FREE',
    ],
    optionalAddOns: CASTING_ADDONS,
    materialsTable: CASTING_MATERIALS_TABLE,
    assignedVendorIds: ['vend-kushi-memories-pending'],
    createdAt: '2026-12-13T00:00:00.000Z',
  },
  {
    id: FREE_ENGLISH_ALPHABET_BOOK_ID,
    name: 'English Alphabet With Activities Book (Millennium Series)',
    slug: 'english-alphabet-with-activities-free',
    shortDescription:
      'Illustrated English Alphabet (Aa–Zz) & interactive phonics revision workbook for kids aged 2 to 6 years by Subhas (Millennium Series). Printed MRP ₹125/- — FREE (₹0) in Bangalore (+₹65 shipping) & ₹100 sale price (+₹50 delivery) for other locations.',
    description: `English Alphabet With Activities — Millennium Series by Subhas (The Book People)

Give your child a joyful, screen-free head start in English reading, letter recognition, and early writing! Designed with bright, relatable full-color illustrations and guided revision exercises, this workbook keeps toddlers and preschoolers engaged step by step.

Recommended Age Group:
• Useful for kids from 2 Years to 6 Years (Toddlers, Playgroup, Pre-Nursery, Nursery, LKG & UKG / Pre-Primary learners).

Complete Book Details & Inside Pages:
• Publisher & Series: Subhas (The Book People) — Millennium Series
• Book Format: Illustrated Glossy Paperback Activity Book (Large Preschool A4 Size, ~180g)
• Complete A–Z Alphabet Learning Spreads (Aa to Zz): Each page introduces uppercase and lowercase letters (e.g., Aa, Bb, Jj, Mm, Nn) paired with 4 vivid everyday objects and highlighted red starting letters (Apple, Ant, Aeroplane, Alligator; Bat, Boy, Ball, Bear, Banana; Jellyfish, Jelly, Jug, Jet; Monkey, Mat, Meal, Mouse; Nurse, Nest, Net, Nuts).
• Interactive Phonics Revision Worksheets: Fun activity pages including "Circle (○) the letters which belong to the pictures" and "Write the first alphabet of the pictures" to test recall, sharpen visual discrimination, and develop early pencil control.
• Child-Safe Print & Paper Quality: Thick smooth pages with vibrant non-toxic vegetable-ink printing, large kid-friendly typography, and durable softcover binding.
• HSN Code & Tax: 49019900 (Printed Books — 0% GST Exempt).

Location-Based Pricing & Shipping Charges:
• Printed Book MRP: ₹125/-
• Bangalore Location (560xxx / Bengaluru): Book Price FREE (₹0/- • 100% OFF) + ₹65/- Shipping Charges (Total Payable: ₹65/-).
• Other Locations (Outside Bangalore, Pan-India): Sale Price ₹100/- (20% OFF ₹125 MRP) + ₹50/- Delivery Charges (Total Payable: ₹150/-).

Direct Google Pay Checkout:
• Pay seamlessly directly via Google Pay (UPI) with zero payment gateway fees. Clicking Pay via Google Pay opens Google Pay on your mobile, verifies your transaction ID/UTR before confirming the order, and dispatches right away.`,
    price: ALPHABET_BOOK_BANGALORE_PRICE,
    regularPrice: ALPHABET_BOOK_MRP,
    salePrice: ALPHABET_BOOK_BANGALORE_PRICE,
    onSale: true,
    discountPercentage: 100,
    sku: 'VRN-BOK-ALPH-FREE',
    stockQuantity: 100,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Books & Story Sets',
    subcategory: 'Phonics & Letters',
    ageGroup: '1-3y',
    ageLabel: 'Ages 2 - 6 Years',
    featuredImage: '/assets/aistudio/file_000000006a008211966d335e9b3516f8_b84021df.png',
    galleryImages: [
      '/assets/aistudio/file_000000006a008211966d335e9b3516f8_b84021df.png',
      '/assets/aistudio/file_00000000fd2082089d1426128a536caf_0efe5a53.png',
      '/assets/aistudio/file_00000000971c82a7a101a2a0cc296af9_1bc6287a.png',
      '/assets/aistudio/file_0000000095b082a7b3c1aa990dd73582_4ced3472.png',
      '/assets/aistudio/file_00000000025c8208abfd15b8beaffc3e_70092327.png',
    ],
    tags: [
      'Free Product Bangalore',
      'English Alphabet Book',
      'Phonics & Activities',
      'Millennium Series',
      'Subhas Books',
      'Preschool Workbook',
      'Ages 2 to 6 Years',
      'Direct GPay',
    ],
    attributes: [
      {
        name: 'Edition',
        options: ['English Alphabet With Activities (Paperback · MRP ₹125)'],
      },
    ],
    rating: 4.9,
    reviewCount: 18,
    reviews: [],
    qaList: [
      {
        id: 'qa-alph-1',
        question: 'What age group is this English Alphabet activity book best suited for?',
        askedBy: 'Meera K.',
        date: '2026-12-10',
        answer:
          'It is ideal for children aged 2 to 6 years — from toddlers learning first picture-word associations (ages 2–3) up through Nursery, LKG, and UKG kids practicing letter recognition and revision worksheets.',
        answeredBy: 'Vernunt Early Learning Team',
      },
      {
        id: 'qa-alph-2',
        question: 'How do pricing and shipping charges work for Bangalore vs other cities?',
        askedBy: 'Rohan S.',
        date: '2026-12-12',
        answer:
          'In Bangalore (560xxx PIN codes), the book itself is 100% FREE (₹0 against ₹125 MRP) with a flat ₹65 shipping charge. Outside Bangalore across India, it is available at ₹100 sale price plus ₹50 delivery charges.',
        answeredBy: 'Vernunt Store Support',
      },
    ],
    customFields: [
      { key: 'Recommended Age', value: '2 to 6 Years (Toddler, Nursery, LKG & UKG)' },
      { key: 'Publisher & Series', value: 'Subhas (The Book People) — Millennium Series' },
      { key: 'Language & Binding', value: 'English • Glossy Illustrated Paperback' },
      { key: 'Printed MRP', value: '₹125/-' },
      { key: 'Bangalore Price & Shipping', value: 'FREE (₹0) + ₹65/- Shipping Charges' },
      { key: 'Other Locations Price & Delivery', value: '₹100/- Sale Price + ₹50/- Delivery Charges' },
      { key: 'Payment Mode', value: 'Direct Google Pay (UPI) — Verified Order Placement' },
      { key: 'HSN / GST', value: '49019900 (0% GST — Printed Book)' },
    ],
    isFeatured: true,
    isBestSeller: false,
    isNewArrival: true,
    isDigital: false,
    weightGrams: 180,
    dimensionsCm: { length: 28, width: 22, height: 1 },
    badges: [
      'Ages 2–6 Yrs',
      'FREE in Bangalore (+₹65 Ship)',
      '₹100 + ₹50 Del (Other Cities)',
      'Direct GPay (No Gateway)',
    ],
    hsnCode: '49019900',
    gstRate: 0,
    brand: 'Subhas (Millennium Series)',
    deliveryDaysEstimate: 2,
    isAllIndiaDelivery: true,
    isFreeShipping: false,
    shippingFee: ALPHABET_BOOK_BANGALORE_SHIPPING,
    defaultShippingFee: ALPHABET_BOOK_BANGALORE_SHIPPING,
    shippingClass: 'standard',
    directGpayOnly: true,
    approvalStatus: 'approved',
    isActive: true,
    createdAt: '2026-12-16T00:00:00.000Z',
  },
  {
    id: 'prod-teether-01',
    name: 'Wooden Teether',
    slug: 'natural-wooden-teether-ring',
    shortDescription: '100% organic beechwood teether with food-grade pastel silicone beads. Chemical-free, splinter-free, soothing for tender gums.',
    description: 'Specially crafted from smooth organic beechwood and baby-safe BPA-free silicone beads. Designed for little fingers to grasp comfortably while providing firm yet gentle counter-pressure on aching teething gums.',
    price: 299,
    regularPrice: 499,
    salePrice: 299,
    onSale: true,
    discountPercentage: 40,
    sku: 'VRN-TEETH-01',
    stockQuantity: 80,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Toys & Games',
    subcategory: 'Teethers & Rattles',
    ageGroup: '0-12m',
    ageLabel: '3m - 18m',
    featuredImage: 'https://images.unsplash.com/photo-1596461404969-9ae70f2830c1?w=800&auto=format&fit=crop&q=80',
    galleryImages: [
      'https://images.unsplash.com/photo-1596461404969-9ae70f2830c1?w=800&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=800&auto=format&fit=crop&q=80'
    ],
    tags: ['Teether', 'Wooden Toy', 'Baby Essentials', 'BPA Free', 'Organic Beechwood'],
    attributes: [{ name: 'Color', options: ['Sage Mint & Wood', 'Pastel Peach', 'Sky Blue'] }],
    rating: 4.6,
    reviewCount: 124,
    reviews: [],
    qaList: [],
    isFeatured: true,
    badges: ['100% Organic Beechwood', 'BPA-Free Food Grade', 'Pediatrician Endorsed', 'Free Shipping'],
    isFreeShipping: true,
    shippingFee: 0,
    defaultShippingFee: 0,
    gstRate: 12,
    brand: 'Vernunt Little Beginnings',
    deliveryDaysEstimate: 1,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-clothing-set-01',
    name: 'Baby Clothing Set',
    slug: 'pure-organic-cotton-baby-clothing-set',
    shortDescription: '100% breathable organic combed cotton 3-piece daily wear set with nickel-free snaps and tagless comfort.',
    description: 'Luxuriously soft GOTS-certified organic cotton keeps baby cool, rash-free, and unrestricted during active tummy time and afternoon naps.',
    price: 799,
    regularPrice: 999,
    salePrice: 799,
    onSale: true,
    discountPercentage: 20,
    sku: 'VRN-CLOTH-SET-01',
    stockQuantity: 65,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Kids Clothing',
    subcategory: 'Baby Wear Sets',
    ageGroup: '0-12m',
    ageLabel: '0 - 12m',
    featuredImage: 'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?w=800&auto=format&fit=crop&q=80',
    galleryImages: [
      'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?w=800&auto=format&fit=crop&q=80'
    ],
    tags: ['Baby Clothes', 'Organic Cotton', 'Infant Wear', 'Breathable'],
    attributes: [{ name: 'Size', options: ['0-3 Months', '3-6 Months', '6-12 Months'] }],
    rating: 4.8,
    reviewCount: 89,
    reviews: [],
    qaList: [],
    isFeatured: true,
    badges: ['GOTS Certified Organic Cotton', 'Nickel-Free Snaps', 'Tagless Comfort'],
    gstRate: 5,
    brand: 'Vernunt Organic Baby',
    deliveryDaysEstimate: 1,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-stacking-toy-01',
    name: 'Learning Stacking Toy',
    slug: 'rainbow-developmental-stacking-rings',
    shortDescription: 'Montessori-inspired color gradient stacking tower supporting fine motor coordination, spatial logic, and color recognition.',
    description: 'Brightly colored, velvety smooth rounded rings encourage baby to sort, grasp, and sequence sizes. Water-based non-toxic vegetable dyes safe for mouthing.',
    price: 649,
    regularPrice: 799,
    salePrice: 649,
    onSale: true,
    discountPercentage: 19,
    sku: 'VRN-STACK-01',
    stockQuantity: 50,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Toys & Games',
    subcategory: 'Montessori Toys',
    ageGroup: '1-3y',
    ageLabel: 'Ages 6m - 3y',
    featuredImage: 'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=800&auto=format&fit=crop&q=80',
    galleryImages: [
      'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=800&auto=format&fit=crop&q=80'
    ],
    tags: ['Stacking Toy', 'Montessori', 'Sensory Play', 'Motor Skills'],
    attributes: [{ name: 'Material', options: ['Smooth Solid Wood', 'Food-Grade Flexible Silicone'] }],
    rating: 4.5,
    reviewCount: 76,
    reviews: [],
    qaList: [],
    isFeatured: true,
    badges: ['Zero Sharp Edges', 'Non-Toxic Vegetable Inks', 'Fine Motor Mastery'],
    gstRate: 12,
    brand: 'Vernunt Play Learn',
    deliveryDaysEstimate: 1,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-organic-wash-01',
    name: 'Organic Baby Wash & Lotion',
    slug: 'gentle-calendula-baby-wash-lotion-duo',
    shortDescription: 'Dermatologist-tested tear-free foaming cleanser paired with ultra-hydrating calendula and shea butter lotion.',
    description: 'Hypoallergenic formulas pH-balanced for infant skin barriers. Free of parabens, sulfates, synthetic fragrances, and harsh mineral oils.',
    price: 499,
    regularPrice: 599,
    salePrice: 499,
    onSale: true,
    discountPercentage: 17,
    sku: 'VRN-WASH-01',
    stockQuantity: 90,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Baby Care Products',
    subcategory: 'Soaps & Washes',
    ageGroup: '0-12m',
    ageLabel: 'From Day 1',
    featuredImage: 'https://images.unsplash.com/photo-1556228720-195a672e8a03?w=800&auto=format&fit=crop&q=80',
    galleryImages: [
      'https://images.unsplash.com/photo-1556228720-195a672e8a03?w=800&auto=format&fit=crop&q=80'
    ],
    tags: ['Baby Wash', 'Baby Lotion', 'Tear Free', 'Pediatrician Approved'],
    attributes: [{ name: 'Pack', options: ['Single 300ml Pump', 'Duo Pack (Wash + Lotion)'] }],
    rating: 4.7,
    reviewCount: 52,
    reviews: [],
    qaList: [],
    isFeatured: true,
    badges: ['Tear-Free Formula', 'Dermatologist Tested', 'Ayurvedic Calendula'],
    gstRate: 18,
    brand: 'PureSprout Baby Care',
    deliveryDaysEstimate: 1,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-highchair-01',
    name: 'Baby High Chair',
    slug: 'ergonomic-convertible-baby-high-chair',
    shortDescription: 'Multi-stage convertible high chair with 5-point safety harness, removable dishwasher-safe food tray, and wipe-clean leatherette cushion.',
    description: 'Transitions seamlessly from infant feeding seat to toddler booster chair. Non-slip beechwood legs provide rock-solid stability during meal times.',
    price: 4499,
    regularPrice: 4999,
    salePrice: 4499,
    onSale: true,
    discountPercentage: 10,
    sku: 'VRN-CHAIR-01',
    stockQuantity: 30,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Toys & Games',
    subcategory: 'Nursery & Gear',
    ageGroup: '6m-3y',
    ageLabel: 'Ages 6m - 4y',
    featuredImage: 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=800&auto=format&fit=crop&q=80',
    galleryImages: [
      'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=800&auto=format&fit=crop&q=80'
    ],
    tags: ['High Chair', 'Baby Feeding', 'Nursery Gear', 'Convertible'],
    attributes: [{ name: 'Color', options: ['Minimalist Cream & Beech', 'Nordic Grey', 'Blush Pink'] }],
    rating: 4.4,
    reviewCount: 56,
    reviews: [],
    qaList: [],
    isFeatured: true,
    badges: ['5-Point Safety Harness', 'Dishwasher Safe Tray', 'Convertible 3-in-1'],
    gstRate: 18,
    brand: 'Vernunt Gear',
    deliveryDaysEstimate: 2,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-stroller-01',
    name: 'Stroller',
    slug: 'lightweight-compact-fold-travel-stroller',
    shortDescription: 'One-hand compact folding stroller with multi-recline backrest, all-wheel suspension, and UPF 50+ extendable canopy.',
    description: 'Ultra-lightweight aviation-grade aluminum frame glides effortlessly over city sidewalks, parks, and shopping malls. Fits in flight overhead cabins.',
    price: 8999,
    regularPrice: 9999,
    salePrice: 8999,
    onSale: true,
    discountPercentage: 10,
    sku: 'VRN-STROLL-01',
    stockQuantity: 20,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Toys & Games',
    subcategory: 'Nursery & Gear',
    ageGroup: '0-12m',
    ageLabel: 'Ages 0 - 4y',
    featuredImage: 'https://images.unsplash.com/photo-1591088398332-8a7791972843?w=800&auto=format&fit=crop&q=80',
    galleryImages: [
      'https://images.unsplash.com/photo-1591088398332-8a7791972843?w=800&auto=format&fit=crop&q=80'
    ],
    tags: ['Stroller', 'Travel Gear', 'Compact Fold', 'All-Terrain'],
    attributes: [{ name: 'Color', options: ['Midnight Carbon', 'Heather Grey', 'Sage Green'] }],
    rating: 4.6,
    reviewCount: 102,
    reviews: [],
    qaList: [],
    isFeatured: true,
    badges: ['One-Hand Quick Fold', 'All-Wheel Shock Absorption', 'Cabin Baggage Friendly'],
    gstRate: 18,
    brand: 'Vernunt Travel',
    deliveryDaysEstimate: 2,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-rattle-01',
    name: 'Rattle Set',
    slug: 'montessori-auditory-wooden-rattle-set',
    shortDescription: 'Set of 3 soothing auditory rattles made of natural neem wood with melodic gentle chimes that nurture hearing development.',
    description: 'Naturally antibacterial neem wood rattles shaped for tiny palms. Produces soothing warm acoustic chimes that develop auditory tracking.',
    price: 399,
    regularPrice: 499,
    salePrice: 399,
    onSale: true,
    discountPercentage: 20,
    sku: 'VRN-RATTLE-01',
    stockQuantity: 95,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Toys & Games',
    subcategory: 'Teethers & Rattles',
    ageGroup: '0-12m',
    ageLabel: '0 - 18m',
    featuredImage: 'https://images.unsplash.com/photo-1516627145497-ae6968895b74?w=800&auto=format&fit=crop&q=80',
    galleryImages: [
      'https://images.unsplash.com/photo-1516627145497-ae6968895b74?w=800&auto=format&fit=crop&q=80'
    ],
    tags: ['Rattle', 'Neem Wood', 'Baby Toy', 'Auditory Skills'],
    attributes: [{ name: 'Set', options: ['Standard 3-Piece Set', 'Deluxe 5-Piece Gift Box'] }],
    rating: 4.3,
    reviewCount: 48,
    reviews: [],
    qaList: [],
    isFeatured: true,
    badges: ['Organic Neem Wood', 'Natural Antibacterial', 'Gentle Acoustic Sound'],
    gstRate: 12,
    brand: 'Vernunt Little Beginnings',
    deliveryDaysEstimate: 1,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-swaddle-01',
    name: 'Muslin Swaddle',
    slug: 'pure-organic-bamboo-muslin-swaddle',
    shortDescription: 'Super-soft pre-washed organic bamboo muslin swaddle blanket (120x120cm) that gets softer with every wash.',
    description: 'Generously sized breathable swaddle blanket that recreates womb-like snugness, preventing startle reflex and encouraging deeper restful sleep.',
    price: 699,
    regularPrice: 899,
    salePrice: 699,
    onSale: true,
    discountPercentage: 22,
    sku: 'VRN-SWADDLE-01',
    stockQuantity: 70,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Kids Clothing',
    subcategory: 'Swaddles & Blankets',
    ageGroup: '0-12m',
    ageLabel: 'Newborn to 1y',
    featuredImage: 'https://images.unsplash.com/photo-1518831959646-742c3a14ebf7?w=800&auto=format&fit=crop&q=80',
    galleryImages: [
      'https://images.unsplash.com/photo-1518831959646-742c3a14ebf7?w=800&auto=format&fit=crop&q=80'
    ],
    tags: ['Swaddle', 'Muslin', 'Newborn Essential', 'Bamboo Cotton'],
    attributes: [{ name: 'Print', options: ['Minimalist Woodland', 'Golden Stars', 'Botanical Flora'] }],
    rating: 4.5,
    reviewCount: 32,
    reviews: [],
    qaList: [],
    isFeatured: true,
    badges: ['100% Breathable Muslin', 'Pre-Washed Silky Softness', 'Prevents Overheating'],
    gstRate: 5,
    brand: 'Vernunt Organic Baby',
    deliveryDaysEstimate: 1,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-carrier-01',
    name: 'Baby Carrier',
    slug: 'ergonomic-lumbar-support-baby-carrier',
    shortDescription: 'Hip-healthy certified M-position baby carrier with padded crossover shoulder straps and breathable 3D mesh airflow panel.',
    description: 'Evenly distributes weight between parent shoulders and hips. Suitable for front facing in, front facing out, and back carry from 3.5kg to 20kg.',
    price: 2999,
    regularPrice: 3499,
    salePrice: 2999,
    onSale: true,
    discountPercentage: 14,
    sku: 'VRN-CARR-01',
    stockQuantity: 40,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Toys & Games',
    subcategory: 'Nursery & Gear',
    ageGroup: '0-12m',
    ageLabel: '0 - 3y (3.5kg - 20kg)',
    featuredImage: 'https://images.unsplash.com/photo-1544717305-2782549b5136?w=800&auto=format&fit=crop&q=80',
    galleryImages: [
      'https://images.unsplash.com/photo-1544717305-2782549b5136?w=800&auto=format&fit=crop&q=80'
    ],
    tags: ['Baby Carrier', 'Ergonomic', 'Hip Healthy', 'Lumbar Support'],
    attributes: [{ name: 'Color', options: ['Classic Slate', 'Oatmeal Beige', 'Denim Blue'] }],
    rating: 4.7,
    reviewCount: 68,
    reviews: [],
    qaList: [],
    isFeatured: true,
    badges: ['Ergonomic M-Seat', 'Padded Lumbar Support', 'Cooling 3D Mesh'],
    gstRate: 18,
    brand: 'Vernunt Travel',
    deliveryDaysEstimate: 1,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-mitts-01',
    name: 'Teething Mitts',
    slug: 'stay-on-sensory-silicone-teething-mitten',
    shortDescription: 'Food-grade textured silicone teething mitt with crinkle sound sensory fabric and adjustable stay-on velcro strap.',
    description: 'Protects delicate baby hands from excess saliva irritation and accidental scratches while delivering soothing gum relief wherever baby goes.',
    price: 449,
    regularPrice: 599,
    salePrice: 449,
    onSale: true,
    discountPercentage: 25,
    sku: 'VRN-MITT-01',
    stockQuantity: 110,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Toys & Games',
    subcategory: 'Teethers & Rattles',
    ageGroup: '0-12m',
    ageLabel: '3m - 12m',
    featuredImage: 'https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=800&auto=format&fit=crop&q=80',
    galleryImages: [
      'https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=800&auto=format&fit=crop&q=80'
    ],
    tags: ['Teething Mitt', 'BPA Free', 'Sensory Play', 'Baby Care'],
    attributes: [{ name: 'Color', options: ['Soft Mint', 'Pastel Pink', 'Sky Blue'] }],
    rating: 4.2,
    reviewCount: 21,
    reviews: [],
    qaList: [],
    isFeatured: true,
    badges: ['Textured Food-Grade Silicone', 'Crinkle Sound Stimulation', 'Stay-On Wrist Strap'],
    gstRate: 12,
    brand: 'Vernunt Little Beginnings',
    deliveryDaysEstimate: 1,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-blanket-01',
    name: 'Baby Blanket',
    slug: 'organic-cotton-cable-knit-baby-blanket',
    shortDescription: 'Heirloom quality 100% combed cotton cable-knit blanket with breathable thermal warmth and silky bound edges.',
    description: 'Perfect for strollers, cribs, car seats, and tummy time. Lightweight yet cozy, ideal for year-round Indian climates.',
    price: 1299,
    regularPrice: 1499,
    salePrice: 1299,
    onSale: true,
    discountPercentage: 13,
    sku: 'VRN-BLANK-01',
    stockQuantity: 45,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Kids Clothing',
    subcategory: 'Swaddles & Blankets',
    ageGroup: 'all-ages',
    ageLabel: 'All Ages',
    featuredImage: 'https://images.unsplash.com/photo-1505253716362-afaea1d3d1af?w=800&auto=format&fit=crop&q=80',
    galleryImages: [
      'https://images.unsplash.com/photo-1505253716362-afaea1d3d1af?w=800&auto=format&fit=crop&q=80'
    ],
    tags: ['Baby Blanket', 'Cotton Knit', 'Nursery Bedding'],
    attributes: [{ name: 'Color', options: ['Soft Cream', 'Powder Blue', 'Pastel Peach'] }],
    rating: 4.8,
    reviewCount: 44,
    reviews: [],
    qaList: [],
    isFeatured: true,
    badges: ['100% Combed Cotton', 'Breathable Cable Knit', 'Machine Washable'],
    gstRate: 5,
    brand: 'Vernunt Organic Baby',
    deliveryDaysEstimate: 1,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-blocks-01',
    name: 'Wooden Blocks',
    slug: 'solid-hardwood-geometric-building-blocks',
    shortDescription: 'Classic 50-piece solid hardwood building block set with smooth sanded beveled edges in a canvas storage sack.',
    description: 'Nurtures spatial reasoning, architecture skills, hand-eye balance, and imaginative open-ended play for toddlers and preschoolers.',
    price: 799,
    regularPrice: 999,
    salePrice: 799,
    onSale: true,
    discountPercentage: 20,
    sku: 'VRN-BLOCKS-01',
    stockQuantity: 60,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Toys & Games',
    subcategory: 'Montessori Toys',
    ageGroup: '1-3y',
    ageLabel: 'Ages 18m - 6y',
    featuredImage: 'https://images.unsplash.com/photo-1596461404969-9ae70f2830c1?w=800&auto=format&fit=crop&q=80',
    galleryImages: [
      'https://images.unsplash.com/photo-1596461404969-9ae70f2830c1?w=800&auto=format&fit=crop&q=80'
    ],
    tags: ['Wooden Blocks', 'Building Toys', 'Montessori', 'STEM'],
    attributes: [{ name: 'Pack', options: ['50-Piece Hardwood Set', '100-Piece Grand Builder Set'] }],
    rating: 4.9,
    reviewCount: 92,
    reviews: [],
    qaList: [],
    isFeatured: true,
    badges: ['Solid Sustainably Sourced Wood', 'Zero Chemical Finishes', 'Cotton Storage Bag Included'],
    gstRate: 12,
    brand: 'Vernunt Play Learn',
    deliveryDaysEstimate: 1,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-romper-01',
    name: 'Cotton Romper',
    slug: 'pure-cotton-printed-infant-romper',
    shortDescription: 'Breathable lightweight organic cotton one-piece romper with two-way easy diaper change zip and chin guard.',
    description: 'Designed for effortless dress-up and breezy afternoon comfort. Pre-washed cotton fabric prevents shrinkage and keeps baby cool.',
    price: 999,
    regularPrice: 1199,
    salePrice: 999,
    onSale: true,
    discountPercentage: 16,
    sku: 'VRN-ROMP-01',
    stockQuantity: 75,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Kids Clothing',
    subcategory: 'Baby Wear Sets',
    ageGroup: '0-12m',
    ageLabel: '0 - 18m',
    featuredImage: 'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?w=800&auto=format&fit=crop&q=80',
    galleryImages: [
      'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?w=800&auto=format&fit=crop&q=80'
    ],
    tags: ['Romper', 'Organic Cotton', 'Infant Clothes', 'Easy Zip'],
    attributes: [{ name: 'Size', options: ['0-6 Months', '6-12 Months', '12-18 Months'] }],
    rating: 4.7,
    reviewCount: 35,
    reviews: [],
    qaList: [],
    isFeatured: true,
    badges: ['Two-Way Safety Zipper', 'Protective Chin Guard', '100% Breathable Cotton'],
    gstRate: 5,
    brand: 'Vernunt Organic Baby',
    deliveryDaysEstimate: 1,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-food-01',
    name: 'Organic Sprouted Ragi & Almond Baby Porridge Mix (Stage 1 & 2)',
    slug: 'organic-sprouted-ragi-almond-baby-porridge',
    shortDescription: '100% whole sprouted ragi with Californian almonds and cardamom. No added sugar, no milk solids, pediatrician approved.',
    description: `Crafted specifically for gentle infant and toddler digestion, our Sprouted Ragi & Almond Porridge is made from 100% certified organic finger millet that has been naturally sprouted for 48 hours to unlock 3x bioavailable calcium, iron, and fiber.

    Enriched with finely milled Californian almonds for brain-boosting healthy fats and natural elaichi for aroma.
    
    • 0% Added Refined Sugar / Salt
    • 0% Preservatives, Artificial Colors, or Flavors
    • Certified Organic by FSSAI & Jaivik Bharat
    • Easy 5-minute prep with warm water or milk`,
    price: 349,
    regularPrice: 499,
    salePrice: 349,
    onSale: true,
    discountPercentage: 30,
    sku: 'VRN-FOOD-001',
    stockQuantity: 45,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Kids Food & Organic Nutrition',
    subcategory: 'Sprouted Porridges & Purees',
    ageGroup: '0-12m',
    ageLabel: 'Ages 6m - 2 Years',
    featuredImage: 'https://images.unsplash.com/photo-1590080875515-8a3a8dc5735e?w=800&auto=format&fit=crop&q=80',
    galleryImages: [
      'https://images.unsplash.com/photo-1590080875515-8a3a8dc5735e?w=800&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=800&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1505253716362-afaea1d3d1af?w=800&auto=format&fit=crop&q=80'
    ],
    tags: ['Organic Food', 'Baby Nutrition', 'Sprouted Ragi', 'Sugar Free', 'FSSAI Certified'],
    attributes: [
      { name: 'Flavor', options: ['Banana & Almond', 'Original Sprouted Ragi', 'Apple & Cinnamon'] },
      { name: 'Pack Size', options: ['300g Pouch', '600g Value Pack'] }
    ],
    rating: 4.9,
    reviewCount: 38,
    reviews: [
      {
        id: 'rev-food-1',
        authorName: 'Sneha Kulkarni',
        authorLocation: 'Pune, Maharashtra',
        childAge: 'Child Age: 8 months',
        rating: 5,
        date: 'Aug 24, 2026',
        title: 'Baby loved the natural taste!',
        comment: 'We started weaning at 6 months with this sprouted ragi mix. It cooks super smoothly without lumps and my son finishes his bowl happily every morning.',
        verifiedBuyer: true,
        helpfulCount: 19
      }
    ],
    qaList: [
      {
        id: 'qa-food-1',
        question: 'Does this contain any added sugar or milk powder?',
        askedBy: 'Pooja V.',
        date: 'Aug 15, 2026',
        answer: 'Zero added sugar, zero salt, and zero milk powder. It is 100% pure sprouted grain and nuts.',
        answeredBy: 'Vernunt Certified Pediatric Nutritionist'
      }
    ],
    isFeatured: true,
    isHighlighted: true,
    isBestSeller: true,
    isNewArrival: true,
    isDigital: false,
    weightGrams: 300,
    badges: ['FSSAI Organic Certified', 'Zero Sugar', '100% Sprouted', 'Pediatrician Approved'],
    hsnCode: '190410',
    gstRate: 5,
    brand: 'NourishSprouts Organics',
    deliveryDaysEstimate: 2,
    vendorId: 'vend-nourishsprouts',
    vendorName: 'NourishSprouts Organics',
    vendorSlug: 'nourishsprouts-organics',
    approvalStatus: 'approved'
  },
  {
    id: 'prod-food-02',
    name: 'Freeze-Dried 100% Real Strawberry & Alphonso Mango Toddler Melts',
    slug: 'freeze-dried-strawberry-mango-melts',
    shortDescription: 'Melt-in-mouth real fruit cubes retaining 98% raw vitamins. No added sugar or preservatives. Great for pincer grasp development.',
    description: `The ultimate guilt-free toddler snack! Made with 100% hand-picked Ratnagiri Alphonso Mangoes and Mahabaleshwar Strawberries using gentle NASA-grade freeze-drying technology that locks in 98% of natural vitamins, fiber, and taste without high-heat processing.

    • Melts safely on baby's tongue within 3 seconds (reduces choking risk)
    • Encourages self-feeding and pincer-grasp fine motor coordination
    • 100% Vegan, Gluten-Free, and Dairy-Free
    • Resealable on-the-go travel pouch`,
    price: 228,
    regularPrice: 399,
    salePrice: 228,
    onSale: true,
    discountPercentage: 43,
    sku: 'VRN-FOOD-002',
    stockQuantity: 60,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Kids Food & Organic Nutrition',
    subcategory: 'Freeze-Dried Fruit Melts',
    ageGroup: '1-3y',
    ageLabel: 'Ages 12m - 6 Years',
    featuredImage: 'https://images.unsplash.com/photo-1589733955941-5eeaf752f6dd?w=800&auto=format&fit=crop&q=80',
    galleryImages: [
      'https://images.unsplash.com/photo-1589733955941-5eeaf752f6dd?w=800&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1563729784474-d77dbb933a9e?w=800&auto=format&fit=crop&q=80'
    ],
    tags: ['Freeze Dried', 'Real Fruit', 'Toddler Snacks', 'No Added Sugar', 'Gluten Free'],
    attributes: [
      { name: 'Flavor', options: ['Strawberry & Mango Duo', 'Blueberry & Banana', 'Cheeku & Apple'] },
      { name: 'Pack Size', options: ['30g Pouch', 'Pack of 3 Variety Box'] }
    ],
    rating: 4.8,
    reviewCount: 42,
    reviews: [
      {
        id: 'rev-food-2',
        authorName: 'Ritu Sharma',
        authorLocation: 'Delhi NCR',
        childAge: 'Child Age: 2 years',
        rating: 5,
        date: 'Aug 26, 2026',
        title: 'Perfect healthy snack for car rides!',
        comment: 'No messy hands, no artificial sugar rush. My daughter loves the crunch and how they melt. Must-have for diaper bags.',
        verifiedBuyer: true,
        helpfulCount: 15
      }
    ],
    qaList: [
      {
        id: 'qa-food-2',
        question: 'Are there any preservatives or sulfites added?',
        askedBy: 'Kavita M.',
        date: 'Aug 19, 2026',
        answer: 'None at all. The ingredient list is literally just strawberries and mangoes.',
        answeredBy: 'NourishSprouts Quality Team'
      }
    ],
    isFeatured: true,
    isBestSeller: true,
    isNewArrival: true,
    isDigital: false,
    weightGrams: 50,
    badges: ['100% Real Fruit', 'Zero Preservatives', 'Melt in Mouth', 'Travel Friendly'],
    hsnCode: '081340',
    gstRate: 5,
    brand: 'NourishSprouts Organics',
    deliveryDaysEstimate: 1,
    vendorId: 'vend-nourishsprouts',
    vendorName: 'NourishSprouts Organics',
    vendorSlug: 'nourishsprouts-organics',
    approvalStatus: 'approved'
  },
  {
    id: 'prod-food-03',
    name: 'Organic Foxtail Millet & Palm Jaggery Teething Rusks with Cardamom',
    slug: 'foxtail-millet-teething-rusks',
    shortDescription: 'Gentle on sore gums during teething. Baked whole grain millet sweetened mildly with iron-rich organic palm jaggery.',
    description: `Designed in consultation with pediatric dentists, these organic teething biscuits provide the ideal firm texture that gently massages sore baby gums while dissolving slowly without breaking into sharp crumbs.

    • Made from ancient Indian Foxtail Millet (Kangni) & Whole Wheat
    • Sweetened naturally with chemical-free Palm Jaggery (rich in iron & zinc)
    • Zero Palm Oil, Zero Maida, Zero Emulsifiers
    • Individually wrapped pairs for hygienic outdoor carrying`,
    price: 249,
    regularPrice: 349,
    salePrice: 249,
    onSale: true,
    discountPercentage: 28,
    sku: 'VRN-FOOD-003',
    stockQuantity: 50,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Kids Food & Organic Nutrition',
    subcategory: 'Teething Biscuits & Rusks',
    ageGroup: '1-3y',
    ageLabel: 'Ages 7m - 3 Years',
    featuredImage: 'https://images.unsplash.com/photo-1558961363-fa8fdf82db35?w=800&auto=format&fit=crop&q=80',
    galleryImages: [
      'https://images.unsplash.com/photo-1558961363-fa8fdf82db35?w=800&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=800&auto=format&fit=crop&q=80'
    ],
    tags: ['Teething Rusk', 'Millet Biscuit', 'Palm Jaggery', 'Baby Teething', 'Non GMO'],
    attributes: [
      { name: 'Flavor', options: ['Cardamom & Palm Jaggery', 'Ajwain & Cumin (Digestion)'] },
      { name: 'Pack Size', options: ['150g Box (12 Rusks)', '300g Value Pack'] }
    ],
    rating: 4.7,
    reviewCount: 29,
    reviews: [],
    qaList: [],
    isFeatured: true,
    isBestSeller: false,
    isNewArrival: true,
    isDigital: false,
    weightGrams: 200,
    badges: ['Dentist Approved', 'Zero Palm Oil', 'Millet Goodness', 'Iron Rich Jaggery'],
    hsnCode: '190531',
    gstRate: 5,
    brand: 'NourishSprouts Organics',
    deliveryDaysEstimate: 2,
    vendorId: 'vend-nourishsprouts',
    vendorName: 'NourishSprouts Organics',
    vendorSlug: 'nourishsprouts-organics',
    approvalStatus: 'approved'
  },
  {
    id: 'prod-food-04',
    name: 'Sprouted Nut, Seed & Raw Cacao Brain Growth Superfood Powder (1y - 10y)',
    slug: 'sprouted-nut-seed-cacao-brain-superfood',
    shortDescription: 'Rich in plant DHA, Omega-3, Calcium & Protein. Mix 1 spoon in daily warm milk or smoothie. 100% natural, no maltodextrin.',
    description: `A nutrient-dense daily brain and physical growth booster formulated by pediatric nutrition specialists. Combines sprouted walnuts, flaxseeds, pumpkin seeds, soaked almonds, and pure single-origin Kerala raw cacao.

    • High Bio-available DHA & Omega 3 for cognitive focus and brain myelin formation
    • 7g Clean Plant Protein per serving
    • No maltodextrin, no artificial fillers, no synthetic vitamins
    • Naturally sweetened with dehydrated dates and organic coconut sugar`,
    price: 499,
    regularPrice: 699,
    salePrice: 499,
    onSale: true,
    discountPercentage: 28,
    sku: 'VRN-FOOD-004',
    stockQuantity: 35,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Kids Food & Organic Nutrition',
    subcategory: 'Brain-Growth Superfoods',
    ageGroup: '3-6y',
    ageLabel: 'Ages 2 - 12 Years',
    featuredImage: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=800&auto=format&fit=crop&q=80',
    galleryImages: [
      'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=800&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1505253716362-afaea1d3d1af?w=800&auto=format&fit=crop&q=80'
    ],
    tags: ['Brain Nutrition', 'Kids Protein', 'DHA Omega 3', 'Raw Cacao', 'Malt Free'],
    attributes: [
      { name: 'Flavor', options: ['Rich Dark Cacao', 'Royal Kesar Badam'] },
      { name: 'Pack Size', options: ['250g Jar', '500g Jar'] }
    ],
    rating: 4.9,
    reviewCount: 64,
    reviews: [],
    qaList: [],
    isFeatured: true,
    isBestSeller: true,
    isNewArrival: false,
    isDigital: false,
    weightGrams: 300,
    badges: ['High DHA & Omega-3', 'Zero Maltodextrin', 'Real Almonds & Seeds', 'Clean Label'],
    hsnCode: '210690',
    gstRate: 5,
    brand: 'BrainyBites Kids Wellness',
    deliveryDaysEstimate: 2,
    vendorId: 'vend-nourishsprouts',
    vendorName: 'NourishSprouts Organics',
    vendorSlug: 'nourishsprouts-organics',
    approvalStatus: 'approved'
  },
  {
    id: 'prod-food-05',
    name: 'Crispy Little Millet & Beetroot Star Puffs (Creamy Tomato & Herb)',
    slug: 'crispy-little-millet-star-puffs',
    shortDescription: '100% roasted organic millet stars dusted with freeze-dried tomato and basil. Zero maida, zero palm oil, school snack safe.',
    description: `Light, crunchy, and nutritious! Our star puffs are slow-roasted (never deep fried) using 100% Indian Little Millet and native red beetroot powder.

    • Dusted with real freeze-dried tomato, basil herb, and Himalayan pink salt
    • 100% palm oil free (made with cold-pressed sunflower oil)
    • High dietary fiber and low glycemic index for sustained playtime energy
    • Perfect finger snack for school tiffin boxes and evening playdates`,
    price: 199,
    regularPrice: 280,
    salePrice: 199,
    onSale: true,
    discountPercentage: 29,
    sku: 'VRN-FOOD-005',
    stockQuantity: 80,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Kids Food & Organic Nutrition',
    subcategory: 'Millet Crunchies & Puffs',
    ageGroup: '3-6y',
    ageLabel: 'Ages 2 - 10 Years',
    featuredImage: 'https://images.unsplash.com/photo-1563729784474-d77dbb933a9e?w=800&auto=format&fit=crop&q=80',
    galleryImages: [
      'https://images.unsplash.com/photo-1563729784474-d77dbb933a9e?w=800&auto=format&fit=crop&q=80'
    ],
    tags: ['Millet Puffs', 'Healthy Snacks', 'Zero Maida', 'Tiffin Safe', 'Roasted Snack'],
    attributes: [
      { name: 'Flavor', options: ['Creamy Tomato & Herb', 'Cheesy Cheddar & Herbs', 'Tangy Masala Magic'] },
      { name: 'Pack Size', options: ['Pack of 3 (45g each)', 'Party Pack (6 Pouches)'] }
    ],
    rating: 4.8,
    reviewCount: 31,
    reviews: [],
    qaList: [],
    isFeatured: true,
    isBestSeller: false,
    isNewArrival: true,
    isDigital: false,
    weightGrams: 150,
    badges: ['Zero Maida', 'Zero Palm Oil', '100% Roasted', 'School Tiffin Friendly'],
    hsnCode: '190410',
    gstRate: 5,
    brand: 'NourishSprouts Organics',
    deliveryDaysEstimate: 1,
    vendorId: 'vend-nourishsprouts',
    vendorName: 'NourishSprouts Organics',
    vendorSlug: 'nourishsprouts-organics',
    approvalStatus: 'approved'
  },
  {
    id: 'prod-food-06',
    name: 'Natural Pectin Real Fruit Jellies with Vitamin C & Zinc (Berry Burst)',
    slug: 'natural-pectin-real-fruit-jellies-immunity',
    shortDescription: '100% vegan gummy bites made with citrus pectin and real apple-strawberry juice. Immunity booster for kids 3y+.',
    description: `A smart, natural alternative to synthetic candy gummies. Crafted from real apple and wild berry fruit purees set with citrus fruit pectin (0% pork or beef gelatin).

    Each gummy bite delivers:
    • 100% Recommended Daily Vitamin C from Amla Fruit Extract
    • Zinc & Prebiotic Chicory Root Fiber for gut health and seasonal resilience
    • 0% High Fructose Corn Syrup / Artificial Food Dyes
    • Tooth-friendly formula with plant xylitol`,
    price: 329,
    regularPrice: 450,
    salePrice: 329,
    onSale: true,
    discountPercentage: 27,
    sku: 'VRN-FOOD-006',
    stockQuantity: 40,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Kids Food & Organic Nutrition',
    subcategory: 'Immune Booster Bites',
    ageGroup: '3-6y',
    ageLabel: 'Ages 3 - 12 Years',
    featuredImage: 'https://images.unsplash.com/photo-1582058091505-f87a2e55a40f?w=800&auto=format&fit=crop&q=80',
    galleryImages: [
      'https://images.unsplash.com/photo-1582058091505-f87a2e55a40f?w=800&auto=format&fit=crop&q=80'
    ],
    tags: ['Immunity Gummies', 'Vegan Jellies', 'Vitamin C', 'Zero Gelatin', 'Fruit Puree'],
    attributes: [
      { name: 'Flavor', options: ['Wild Berry Burst', 'Citrus Orange Splash'] },
      { name: 'Pack Size', options: ['30 Gummies Jar (1 Month Supply)', '60 Gummies Value Jar'] }
    ],
    rating: 4.9,
    reviewCount: 53,
    reviews: [],
    qaList: [],
    isFeatured: true,
    isBestSeller: true,
    isNewArrival: true,
    isDigital: false,
    weightGrams: 180,
    badges: ['100% Vegan Pectin', 'Zero Gelatin', 'Immunity Boost', 'Real Fruit Juice'],
    hsnCode: '170490',
    gstRate: 12,
    brand: 'BrainyBites Kids Wellness',
    deliveryDaysEstimate: 2,
    vendorId: 'vend-nourishsprouts',
    vendorName: 'NourishSprouts Organics',
    vendorSlug: 'nourishsprouts-organics',
    approvalStatus: 'approved'
  },
  {
    id: 'prod-stem-01',
    name: 'Vernunt STEM Explorer: 6-in-1 Solar Robotics & Logic Kit',
    slug: 'stem-explorer-solar-robotics-kit',
    shortDescription: 'Hands-on DIY solar & battery dual-power robotic set teaching mechanical gears and clean energy.',
    description: `Inspire the young scientist at home with the Vernunt STEM Explorer kit. Certified non-toxic and BIS compliant, this comprehensive kit allows children to build 6 unique moving robots—including a Mars Rover, Space Walking Robot, Solar Car, and Windmill Bot. 
    
    Includes detailed illustrated color manuals, precision snap-together ABS parts (no solder or glue required), and a real miniature solar panel module with dual micro-gearbox.`,
    price: 1275,
    regularPrice: 2199,
    salePrice: 1275,
    onSale: true,
    discountPercentage: 42,
    sku: 'VRN-STEM-001',
    stockQuantity: 28,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Montessori & STEM',
    subcategory: 'Robotics & Electronics',
    ageGroup: '6-10y',
    ageLabel: 'Ages 6 - 12 Years',
    featuredImage: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&q=80&w=800',
    galleryImages: [
      'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&q=80&w=800',
      'https://images.unsplash.com/photo-1532094349884-543bc11b234d?auto=format&fit=crop&q=80&w=800',
      'https://images.unsplash.com/photo-1581092335397-9583fe92d232?auto=format&fit=crop&q=80&w=800'
    ],
    tags: ['Robotics', 'STEM', 'Solar Power', 'Science Kit', 'Best Seller'],
    attributes: [
      {
        name: 'Edition',
        options: ['Standard 6-in-1', 'Deluxe 12-in-1 + Motorized Pack (+₹499)']
      },
      {
        name: 'Storage Box',
        options: ['Eco Carton', 'Heavy Duty Organizer Toolcase (+₹250)']
      }
    ],
    rating: 4.9,
    reviewCount: 142,
    reviews: [
      {
        id: 'rev-1',
        authorName: 'Sneha Kulkarni',
        authorLocation: 'Bengaluru, HSR Layout',
        authorPhoto: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200',
        childAge: 'Child Age: 7 yrs',
        rating: 5,
        date: '3 days ago',
        title: 'Outstanding quality, kept my 7-year-old engaged for hours!',
        comment: 'My son and I assembled the solar rover over the weekend. The gears run smoothly and the solar cell works even in indirect sunlight on our balcony. Wonderful educational value.',
        verifiedBuyer: true,
        helpfulCount: 24
      },
      {
        id: 'rev-2',
        authorName: 'Arun Varma',
        authorLocation: 'Hyderabad, Gachibowli',
        childAge: 'Child Age: 9 yrs',
        rating: 5,
        date: '1 week ago',
        title: 'Much better build than cheap imports',
        comment: 'Parts fit cleanly with no sharp burrs. The instruction book is simple for kids to follow on their own.',
        verifiedBuyer: true,
        helpfulCount: 18
      }
    ],
    qaList: [
      {
        id: 'qa-1',
        question: 'Does it require batteries or only solar power?',
        askedBy: 'Priya M.',
        date: 'August 2026',
        answer: 'It has a dual mode! It runs directly under sunlight via the solar panel or indoors using 1 standard AAA battery (not included).',
        answeredBy: 'Vernunt STEM Specialist'
      }
    ],
    isFeatured: true,
    isHighlighted: true,
    isBestSeller: true,
    isNewArrival: false,
    isDigital: false,
    weightGrams: 520,
    dimensionsCm: { length: 28, width: 20, height: 7 },
    badges: ['BIS Certified', 'BPA-Free', 'Top Rated 2026', 'Free 24h Shipping'],
    hsnCode: '95030090',
    gstRate: 12,
    brand: 'BrainyBlocks STEM Labs',
    deliveryDaysEstimate: 1,
    vendorId: 'vend-brainy-stem',
    vendorName: 'BrainyBlocks STEM Labs',
    vendorSlug: 'brainy-blocks-stem-labs',
    approvalStatus: 'approved'
  },
  {
    id: 'prod-mont-02',
    name: 'Organic Neem Wood Sensory Balancing Stones & Rainbow Blocks (18 Pcs)',
    slug: 'organic-wooden-sensory-balancing-stones',
    shortDescription: 'Handcrafted smooth non-toxic wooden tactile blocks for motor skill precision and spatial balance.',
    description: `Crafted from seasoned natural neem wood and coated with food-grade water-based plant dyes, each stone is uniquely multi-faceted to encourage patience, fine motor coordination, and artistic balance construction. 
    
    Unlike standard geometric cubes, these organic pebble shapes challenge toddler intuition and concentration without screens.`,
    price: 899,
    regularPrice: 1399,
    salePrice: 899,
    onSale: true,
    discountPercentage: 35,
    sku: 'VRN-MONT-002',
    stockQuantity: 45,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Montessori & STEM',
    subcategory: 'Wooden Toys',
    ageGroup: '1-3y',
    ageLabel: 'Ages 18 Months - 6 Years',
    featuredImage: 'https://images.unsplash.com/photo-1596461404969-9ae70f2830c1?auto=format&fit=crop&q=80&w=800',
    galleryImages: [
      'https://images.unsplash.com/photo-1596461404969-9ae70f2830c1?auto=format&fit=crop&q=80&w=800',
      'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?auto=format&fit=crop&q=80&w=800'
    ],
    tags: ['Montessori', 'Neem Wood', 'Eco Friendly', 'Sensory Play', 'Toddler Gift'],
    attributes: [
      {
        name: 'Color Palette',
        options: ['Earth Pastel Palette', 'Natural Raw Wood Grain', 'Vibrant Rainbow Palette']
      },
      {
        name: 'Pack Size',
        options: ['18 Pieces Set', '32 Pieces Grand Set (+₹550)']
      }
    ],
    rating: 4.95,
    reviewCount: 98,
    reviews: [
      {
        id: 'rev-3',
        authorName: 'Deepa Hegde',
        authorLocation: 'Bengaluru, Whitefield',
        childAge: 'Child Age: 2.5 yrs',
        rating: 5,
        date: '5 days ago',
        title: 'Smooth edges and zero chemical smell',
        comment: 'My daughter loves stacking these in different patterns. The wood is lightweight and silky smooth.',
        verifiedBuyer: true,
        helpfulCount: 31
      }
    ],
    qaList: [
      {
        id: 'qa-2',
        question: 'Are the dyes baby-safe if put in mouth?',
        askedBy: 'Kavita Rao',
        date: 'August 2026',
        answer: 'Yes, 100%. We use certified vegetable dyes and cold-pressed linseed oil finish with zero toxic lead or synthetic varnishes.',
        answeredBy: 'Vernunt Safety Team'
      }
    ],
    isFeatured: true,
    isBestSeller: true,
    isNewArrival: false,
    isDigital: false,
    weightGrams: 680,
    dimensionsCm: { length: 22, width: 16, height: 9 },
    badges: ['100% Organic Wood', 'Zero Chemical Dye', 'Plastic Free Packaging'],
    hsnCode: '95030010',
    gstRate: 5,
    brand: 'Montessori Minds India',
    deliveryDaysEstimate: 2,
    vendorId: 'vend-montessori-minds',
    vendorName: 'Montessori Minds India',
    vendorSlug: 'montessori-minds-india',
    approvalStatus: 'approved'
  },
  {
    id: 'prod-art-03',
    name: 'Mess-Free Sensory Modeling Clay & Pottery Sculpting Studio',
    slug: 'mess-free-modeling-clay-sculpting-studio',
    shortDescription: 'Air-dry wheat-based modeling clay with 24 vibrant hues, 10 sculpting tools, and ceramic varnish.',
    description: `Complete sensory crafting studio for budding artists. Includes 24 individually sealed cups of non-sticky, ultra-pliable, non-crumbly air-dry clay. Air dries in 24 hours into sturdy keepsake figurines without baking or oven firing.
    
    Includes 10 child-safe smoothing and cutting tools, roller pin, googly eyes, keychain loops, and a gloss glaze topcoat bottle.`,
    price: 649,
    regularPrice: 999,
    salePrice: 649,
    onSale: true,
    discountPercentage: 35,
    sku: 'VRN-ART-003',
    stockQuantity: 62,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Art & Creative Craft',
    subcategory: 'Clay & Sculpting',
    ageGroup: '3-6y',
    ageLabel: 'Ages 3 - 10 Years',
    featuredImage: 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&q=80&w=800',
    galleryImages: [
      'https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&q=80&w=800',
      'https://images.unsplash.com/photo-1560421683-680b9c814e52?auto=format&fit=crop&q=80&w=800'
    ],
    tags: ['Art', 'Clay', 'Sensory Play', 'Craft Kit', 'Air Dry'],
    rating: 4.85,
    reviewCount: 76,
    reviews: [
      {
        id: 'rev-4',
        authorName: 'Meenakshi Sundaram',
        authorLocation: 'Chennai, Adyar',
        childAge: 'Child Age: 4 yrs',
        rating: 5,
        date: '2 weeks ago',
        title: 'Does not stain carpets or tables!',
        comment: 'Truly non-sticky and cleans off easily with a damp wipe. The colors blend beautifully.',
        verifiedBuyer: true,
        helpfulCount: 15
      }
    ],
    qaList: [],
    isFeatured: false,
    isBestSeller: true,
    isNewArrival: false,
    isDigital: false,
    weightGrams: 850,
    badges: ['Wheat-Based', 'Zero Stain Formula', 'Air Dry 24H'],
    hsnCode: '34070010',
    gstRate: 12,
    brand: 'Little Sprouts Sensory & Arts',
    deliveryDaysEstimate: 2,
    vendorId: 'vend-littlesprouts',
    vendorName: 'Little Sprouts Sensory & Arts',
    vendorSlug: 'little-sprouts-sensory-crafts',
    approvalStatus: 'approved'
  },
  {
    id: 'prod-book-04',
    name: 'Indian Wildlife & Moral Tales Bilingual Hardcover Library (Set of 6 Books)',
    slug: 'indian-wildlife-moral-tales-bilingual-library',
    shortDescription: 'Vibrantly illustrated bilingual stories celebrating Indian flora, fauna, kindness, and courage.',
    description: `A rich collection of 6 hardbound storybooks written by acclaimed Indian children’s authors and illustrated in warm, vivid Indian folk-art styles. 
    
    Includes stories of the Western Ghats elephants, Kaziranga rhinos, Gir lions, and Himalayan snow leopards with paired English and Hindi/Kannada side-by-side vocabulary notes.`,
    price: 1199,
    regularPrice: 1799,
    salePrice: 1199,
    onSale: true,
    discountPercentage: 33,
    sku: 'VRN-BOK-004',
    stockQuantity: 34,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Books & Story Sets',
    subcategory: 'Picture & Story Books',
    ageGroup: '3-6y',
    ageLabel: 'Ages 2 - 8 Years',
    featuredImage: 'https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&q=80&w=800',
    galleryImages: [
      'https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&q=80&w=800',
      'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&q=80&w=800'
    ],
    tags: ['Books', 'Moral Stories', 'Bilingual', 'Hardcover', 'Bedtime Stories'],
    attributes: [
      {
        name: 'Language Pair',
        options: ['English + Hindi', 'English + Kannada', 'English + Tamil', 'English Only']
      }
    ],
    rating: 4.92,
    reviewCount: 64,
    reviews: [
      {
        id: 'rev-5',
        authorName: 'Vikram Joshi',
        authorLocation: 'Pune, Baner',
        childAge: 'Child Age: 5 yrs',
        rating: 5,
        date: '1 week ago',
        title: 'Heartwarming stories with stunning illustrations',
        comment: 'Our nightly bedtime ritual now revolves around the Western Ghats elephant tale. Thick matte paper that handles toddler hands well.',
        verifiedBuyer: true,
        helpfulCount: 22
      }
    ],
    qaList: [],
    isFeatured: true,
    isBestSeller: false,
    isNewArrival: true,
    isDigital: false,
    weightGrams: 1100,
    badges: ['Hardcover Keepsake', 'Soy Ink Printed', 'Award Winning'],
    hsnCode: '49019900',
    gstRate: 0,
    brand: 'Vernunt Story Tree',
    deliveryDaysEstimate: 2,
    vendorId: 'vend-montessori-minds',
    vendorName: 'Montessori Minds India',
    vendorSlug: 'montessori-minds-india',
    approvalStatus: 'approved'
  },
  {
    id: 'prod-safe-05',
    name: 'Complete Toddler Home Childproofing & Corner Safety Suite (36 Pcs)',
    slug: 'complete-toddler-childproofing-corner-safety-suite',
    shortDescription: 'High-density transparent corner cushions, multi-surface strap locks, and socket cover shields with 3M VHB tape.',
    description: `Engineered for curious crawling babies and active toddlers. Includes 16 crystal-clear ultra-soft silicone corner bumpers, 8 adjustable multi-surface cabinet latch straps, 8 heavy-duty plug socket guards, and 4 foam door pinch protectors.
    
    Uses genuine baby-safe 3M VHB adhesive that holds firm against toddler tugs but removes cleanly without peeling furniture wood varnish.`,
    price: 749,
    regularPrice: 1199,
    salePrice: 749,
    onSale: true,
    discountPercentage: 37,
    sku: 'VRN-SAF-005',
    stockQuantity: 80,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Child Safety & Care',
    subcategory: 'Home Safety & Locks',
    ageGroup: '0-12m',
    ageLabel: 'Ages 6 Months - 4 Years',
    featuredImage: 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&q=80&w=800',
    galleryImages: [
      'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&q=80&w=800',
      'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&q=80&w=800'
    ],
    tags: ['Safety', 'Baby Proofing', 'Corner Guards', 'Socket Locks', 'Essential'],
    rating: 4.88,
    reviewCount: 112,
    reviews: [
      {
        id: 'rev-6',
        authorName: 'Ananya Deshmukh',
        authorLocation: 'Mumbai, Powai',
        childAge: 'Child Age: 10 mos',
        rating: 5,
        date: '4 days ago',
        title: 'Gives immense peace of mind as our baby started pulling up to stand',
        comment: 'The transparent corner guards are practically invisible on our glass coffee table and stay firmly attached.',
        verifiedBuyer: true,
        helpfulCount: 29
      }
    ],
    qaList: [],
    isFeatured: false,
    isBestSeller: true,
    isNewArrival: false,
    isDigital: false,
    weightGrams: 420,
    badges: ['3M VHB Adhesive', 'Invisible Crystal Clear', 'BPA & Phthalate Free'],
    hsnCode: '39269099',
    gstRate: 18,
    brand: 'KiddySafe Protection & Health',
    deliveryDaysEstimate: 1,
    vendorId: 'vend-kiddysafe',
    vendorName: 'KiddySafe Protection & Health',
    vendorSlug: 'kiddysafe-child-protection',
    approvalStatus: 'approved'
  },
  {
    id: 'prod-gear-06',
    name: 'Vernunt Junior Agility & Playmate Sports Cone & Goal Set',
    slug: 'junior-agility-playmate-sports-set',
    shortDescription: 'Pop-up foldable football goal, 10 soft training cones, mini ball with pump, and agility ladder.',
    description: `Turn any living room, terrace, society lawn, or park into an active energy-burning play zone. Sets up in 30 seconds with instant twist-fold fiberglass poles.
    
    Includes weather-resistant nylon net, 10 flexible step-on cones, 1 soft-grip size-2 junior football with hand pump, and a handy shoulder tote bag.`,
    price: 1299,
    regularPrice: 1999,
    salePrice: 1299,
    onSale: true,
    discountPercentage: 35,
    sku: 'VRN-GER-006',
    stockQuantity: 22,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Playdate & Outdoor Gear',
    subcategory: 'Outdoor & Sports',
    ageGroup: '3-6y',
    ageLabel: 'Ages 3 - 9 Years',
    featuredImage: 'https://images.unsplash.com/photo-1516567727-459e4558f8cf?auto=format&fit=crop&q=80&w=800',
    galleryImages: [
      'https://images.unsplash.com/photo-1516567727-459e4558f8cf?auto=format&fit=crop&q=80&w=800',
      'https://images.unsplash.com/photo-1502086223501-7ea6ecd79368?auto=format&fit=crop&q=80&w=800'
    ],
    tags: ['Sports', 'Football', 'Outdoor Play', 'Playdate', 'Agility'],
    rating: 4.81,
    reviewCount: 45,
    reviews: [],
    qaList: [],
    isFeatured: true,
    isBestSeller: false,
    isNewArrival: true,
    isDigital: false,
    weightGrams: 1250,
    badges: ['Pop-Up in 30 Sec', 'Tear-Proof Netting', 'All-Weather'],
    hsnCode: '95066200',
    gstRate: 12,
    brand: 'BrainyBlocks STEM Labs',
    deliveryDaysEstimate: 1,
    vendorId: 'vend-brainy-stem',
    vendorName: 'BrainyBlocks STEM Labs',
    vendorSlug: 'brainy-blocks-stem-labs',
    approvalStatus: 'approved'
  },
  {
    id: 'prod-digi-07',
    name: '1000+ Screen-Free Developmental Play & Sensory Activity Mega Bundle (Digital Download)',
    slug: 'screen-free-developmental-play-sensory-activity-bundle',
    shortDescription: 'Instant high-resolution PDF printables, milestone journals, chore charts, and flashcards across all age groups.',
    description: `Instant download VIP archive packed with over 1,000 professionally curated screen-free learning resources designed by pediatric occupational therapists and Montessori educators.
    
    Includes printable alphabet dot markers, fine-motor scissor cutting guides, sensory tray recipes, emotion check-in wheels, routine visual schedules, and holiday science experiments. Unlimited lifetime reprint rights for your family.`,
    price: 349,
    regularPrice: 999,
    salePrice: 349,
    onSale: true,
    discountPercentage: 65,
    sku: 'VRN-DIG-007',
    stockQuantity: 9999,
    stockStatus: 'instock',
    manageStock: false,
    category: 'Digital Activity Kits',
    subcategory: 'Printables & Curriculum',
    ageGroup: 'all-ages',
    ageLabel: 'All Ages (0 - 12 Years)',
    featuredImage: 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&q=80&w=800',
    galleryImages: [
      'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&q=80&w=800',
      'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?auto=format&fit=crop&q=80&w=800'
    ],
    tags: ['Digital Download', 'Printables', 'Montessori', 'Instant Access', 'Homeschool'],
    rating: 4.97,
    reviewCount: 320,
    reviews: [
      {
        id: 'rev-7',
        authorName: 'Shalini Nair',
        authorLocation: 'Kochi, Kakkanad',
        childAge: 'Child Age: 3 & 6 yrs',
        rating: 5,
        date: 'Yesterday',
        title: 'Incredible value, printed 40 pages immediately on our home printer',
        comment: 'The scissor cutting guides and emotion wheels are fantastic. Keeps our weekends productive and screen-free.',
        verifiedBuyer: true,
        helpfulCount: 52
      }
    ],
    qaList: [],
    isFeatured: true,
    isBestSeller: true,
    isNewArrival: false,
    isDigital: true,
    digitalDownloadUrl: 'https://vernunt.com/downloads/Vernunt-Mega-Screen-Free-Activity-Bundle-2026.pdf',
    digitalFileType: 'PDF (Vector High-Res, 280MB)',
    badges: ['Instant Email & App Download', 'Lifetime Updates', 'Print Anywhere'],
    hsnCode: '998439',
    gstRate: 18,
    brand: 'Vernunt Digital Labs',
    deliveryDaysEstimate: 0,
    vendorId: 'vend-montessori-minds',
    vendorName: 'Montessori Minds India',
    vendorSlug: 'montessori-minds-india',
    approvalStatus: 'approved'
  },
  {
    id: 'prod-feed-08',
    name: 'Organic Bamboo & Food-Grade Silicone Baby Weaning Suction Bowl & Cutlery Set',
    slug: 'organic-bamboo-silicone-baby-weaning-bowl-set',
    shortDescription: 'Super-grip anti-spill suction base with soft ergonomic gum-friendly silicone training spoon and fork.',
    description: `Make baby-led weaning joyful and mess-free. Features 100% natural antibacterial organic bamboo bowl with a powerful food-grade silicone suction base that locks firmly onto highchair trays.
    
    Includes soft flexible silicone spoon and fork designed to protect sensitive teething gums while developing independent self-feeding grasp.`,
    price: 799,
    regularPrice: 1299,
    salePrice: 799,
    onSale: true,
    discountPercentage: 38,
    sku: 'VRN-FEE-008',
    stockQuantity: 38,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Child Safety & Care',
    subcategory: 'Feeding & Weaning',
    ageGroup: '0-12m',
    ageLabel: 'Ages 6 Months - 3 Years',
    featuredImage: 'https://images.unsplash.com/photo-1596464716127-f2a82984de30?auto=format&fit=crop&q=80&w=800',
    galleryImages: [
      'https://images.unsplash.com/photo-1596464716127-f2a82984de30?auto=format&fit=crop&q=80&w=800'
    ],
    tags: ['Weaning', 'Bamboo', 'Silicone', 'Suction Bowl', 'Non-Toxic'],
    attributes: [
      {
        name: 'Silicone Color',
        options: ['Sage Green', 'Dusty Rose', 'Warm Ochre', 'Sky Blue']
      }
    ],
    rating: 4.87,
    reviewCount: 84,
    reviews: [],
    qaList: [],
    isFeatured: false,
    isBestSeller: true,
    isNewArrival: false,
    isDigital: false,
    weightGrams: 360,
    badges: ['100% Food Grade Silicone', 'BPA & PVC Free', 'Anti-Spill Suction'],
    hsnCode: '39241090',
    gstRate: 12,
    brand: 'KiddySafe Protection & Health',
    deliveryDaysEstimate: 1,
    vendorId: 'vend-kiddysafe',
    vendorName: 'KiddySafe Protection & Health',
    vendorSlug: 'kiddysafe-child-protection',
    approvalStatus: 'approved'
  },
  // Kids Clothing - Boy
  {
    id: 'prod-cloth-boy-01',
    name: 'Boys 100% Organic Cotton Dino Adventure T-Shirt & Shorts Set',
    slug: 'boys-organic-cotton-dino-tshirt-shorts-set',
    shortDescription: 'Certified GOTS organic cotton combo with playful dinosaur screen-print and elasticated drawstring shorts.',
    description: `Handcrafted from 100% certified organic cotton, this breathable, super-soft two-piece set is designed for active play and all-day lounging.
    
    • 100% GOTS Certified Organic Cotton
    • Pre-washed with gentle natural enzyme washes
    • Zero chemical fading or artificial softeners
    • Elasticated waistband with soft inner cover to prevent chafing
    • Nickel-free, skin-safe snap buttons`,
    price: 699,
    regularPrice: 999,
    salePrice: 699,
    onSale: true,
    discountPercentage: 30,
    sku: 'VRN-CLOTH-B01',
    stockQuantity: 42,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Kids Clothing',
    subcategory: 'Boy',
    ageGroup: '3-6y',
    ageLabel: 'Ages 2 - 6 Years',
    featuredImage: 'https://images.unsplash.com/photo-1519238263530-99bdd11df2ea?w=800&auto=format&fit=crop&q=80',
    galleryImages: [
      'https://images.unsplash.com/photo-1519238263530-99bdd11df2ea?w=800&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1503944583220-79d8926ad5e2?w=800&auto=format&fit=crop&q=80'
    ],
    tags: ['Boys Clothing', 'Organic Cotton', 'T-Shirt Set', 'Breathable', 'GOTS Certified'],
    attributes: [
      { name: 'Size', options: ['2-3Y', '3-4Y', '4-5Y', '5-6Y'] },
      { name: 'Color', options: ['Sage Green Dino', 'Ocean Navy Dino'] }
    ],
    rating: 4.9,
    reviewCount: 26,
    reviews: [
      {
        id: 'rev-cb-1',
        authorName: 'Rohan Sharma',
        authorLocation: 'Bengaluru, Karnataka',
        childAge: 'Child Age: 4 years',
        rating: 5,
        date: 'Aug 28, 2026',
        title: 'Super soft material, baby loves the print!',
        comment: 'The cotton is thick yet so breathable. No synthetic feel and zero color bleed after washing.',
        verifiedBuyer: true,
        helpfulCount: 14
      }
    ],
    qaList: [
      {
        id: 'qa-cb-1',
        question: 'Are the dyes chemical-free?',
        askedBy: 'Meera P.',
        date: 'Aug 20, 2026',
        answer: 'Yes, 100% OEKO-TEX certified organic non-toxic dyes.',
        answeredBy: 'Vernunt Apparel Specialist'
      }
    ],
    isFeatured: true,
    isBestSeller: true,
    isNewArrival: true,
    badges: ['GOTS Certified Organic', 'Zero Chemical Bleed', 'Nickel-Free Snaps', 'Tagless Neck'],
    gstRate: 5,
    brand: 'TinyThreads Organic',
    deliveryDaysEstimate: 2,
    vendorId: 'vend-tinythreads',
    vendorName: 'TinyThreads Organic Kids',
    vendorSlug: 'tinythreads-organic-kids',
    approvalStatus: 'approved'
  },
  {
    id: 'prod-cloth-boy-02',
    name: 'Boys Handwoven Linen Festive Kurta & Dhoti Pants Set',
    slug: 'boys-handwoven-linen-festive-kurta-dhoti',
    shortDescription: 'Traditional Indian festive wear woven in breathable organic linen-cotton blend with malmal inner lining.',
    description: `Make family celebrations and festivals memorable with this royal yet cloud-soft kurta & dhoti set. Lined with 100% breathable malmal cotton so young boys stay happy and itch-free all day long.
    
    • 100% Pure Malmal Cotton Inner Lining
    • Pre-stitched dhoti with soft elasticated waistband
    • Handcrafted wooden button accents
    • Zero prickly zari or metallic thread itch`,
    price: 1199,
    regularPrice: 1699,
    salePrice: 1199,
    onSale: true,
    discountPercentage: 29,
    sku: 'VRN-CLOTH-B02',
    stockQuantity: 28,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Kids Clothing',
    subcategory: 'Boy',
    ageGroup: '1-3y',
    ageLabel: 'Ages 1 - 5 Years',
    featuredImage: 'https://images.unsplash.com/photo-1622290291468-a28f7a7dc6a8?w=800&auto=format&fit=crop&q=80',
    galleryImages: [
      'https://images.unsplash.com/photo-1622290291468-a28f7a7dc6a8?w=800&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1518831959646-742c3a14ebf7?w=800&auto=format&fit=crop&q=80'
    ],
    tags: ['Boys Ethnic', 'Kurta Dhoti', 'Festive Wear', 'Handwoven Linen', 'Malmal Lining'],
    attributes: [
      { name: 'Size', options: ['1-2Y', '2-3Y', '3-4Y', '4-5Y'] },
      { name: 'Color', options: ['Haldi Yellow', 'Royal Peacock Indigo'] }
    ],
    rating: 4.8,
    reviewCount: 19,
    reviews: [
      {
        id: 'rev-cb-2',
        authorName: 'Sunita Venkatesh',
        authorLocation: 'Chennai, Tamil Nadu',
        childAge: 'Child Age: 2 years',
        rating: 5,
        date: 'Sep 02, 2026',
        title: 'Ideal for Diwali and weddings!',
        comment: 'Usually my toddler refuses to wear traditional clothes because of the zari itch. This had soft cotton inner lining and he wore it whole day happily!',
        verifiedBuyer: true,
        helpfulCount: 18
      }
    ],
    qaList: [
      {
        id: 'qa-cb-2',
        question: 'Is the dhoti pre-stitched?',
        askedBy: 'Ananya S.',
        date: 'Aug 29, 2026',
        answer: 'Yes, it is ready-to-wear with a soft stretch waistband for instant dressing.',
        answeredBy: 'Vernunt Apparel Specialist'
      }
    ],
    isFeatured: true,
    badges: ['Soft Malmal Lining', 'Pre-Stitched Dhoti', 'Zero Itch Guarantee', 'Festive Ready'],
    gstRate: 5,
    brand: 'Pehnawa Kids Atelier',
    deliveryDaysEstimate: 2,
    vendorId: 'vend-pehnawa',
    vendorName: 'Pehnawa Kids Atelier',
    vendorSlug: 'pehnawa-kids-atelier',
    approvalStatus: 'approved'
  },
  {
    id: 'prod-cloth-boy-03',
    name: 'Boys Polar-Fleece Zip Hoodie & Joggers Winter Tracksuit',
    slug: 'boys-polar-fleece-zip-hoodie-joggers-tracksuit',
    category: 'Kids Clothing',
    subcategory: 'Boy',
    ageGroup: '3-6y',
    ageLabel: 'Ages 3 - 8 Years',
    price: 949,
    regularPrice: 1399,
    salePrice: 949,
    onSale: true,
    discountPercentage: 32,
    sku: 'VRN-CLOTH-B03',
    stockQuantity: 35,
    stockStatus: 'instock',
    manageStock: true,
    shortDescription: 'Thermal double-brushed cotton-fleece tracksuit with chin-guard zip protector and deep pockets.',
    description: 'Warm and snug without feeling bulky. Features a safety zipper garage to protect delicate toddler neck skin, ribbed cuffs to lock in warmth, and reinforced knee pads.',
    featuredImage: 'https://images.unsplash.com/photo-1503944583220-79d8926ad5e2?w=800&auto=format&fit=crop&q=80',
    galleryImages: ['https://images.unsplash.com/photo-1503944583220-79d8926ad5e2?w=800&auto=format&fit=crop&q=80'],
    tags: ['Boys Tracksuit', 'Fleece Hoodie', 'Winterwear', 'Playground Ready'],
    attributes: [
      { name: 'Size', options: ['3-4Y', '5-6Y', '7-8Y'] },
      { name: 'Color', options: ['Heather Grey & Navy', 'Oatmeal & Amber'] }
    ],
    rating: 4.7,
    reviewCount: 15,
    reviews: [],
    qaList: [],
    isFeatured: false,
    badges: ['Chin-Guard Zipper', 'Anti-Pill Fleece', 'Reinforced Knees'],
    gstRate: 5,
    brand: 'TinyThreads Organic',
    deliveryDaysEstimate: 2,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-cloth-boy-04',
    name: 'Boys Active Play Pique Cotton Polo & Cargo Shorts Set',
    slug: 'boys-active-play-cotton-polo-cargo-shorts',
    category: 'Kids Clothing',
    subcategory: 'Boy',
    ageGroup: '6-10y',
    ageLabel: 'Ages 4 - 10 Years',
    price: 799,
    regularPrice: 1199,
    salePrice: 799,
    onSale: true,
    discountPercentage: 33,
    sku: 'VRN-CLOTH-B04',
    stockQuantity: 30,
    stockStatus: 'instock',
    manageStock: true,
    shortDescription: 'Smart collar polo with pure cotton multi-pocket cargo shorts for playgrounds and playdates.',
    description: 'Crafted from breathable pique knit cotton with flexible button placket. The cargo shorts include 4 spacious pockets for collecting playground treasures.',
    featuredImage: 'https://images.unsplash.com/photo-1471286174890-9c112ffca564?w=800&auto=format&fit=crop&q=80',
    galleryImages: ['https://images.unsplash.com/photo-1471286174890-9c112ffca564?w=800&auto=format&fit=crop&q=80'],
    tags: ['Boys Polo', 'Cargo Shorts', 'Smart Casual', 'Playdate Gear'],
    attributes: [
      { name: 'Size', options: ['4-5Y', '6-7Y', '8-9Y', '9-10Y'] },
      { name: 'Color', options: ['Sky Blue Polo & Olive Shorts', 'Crimson Polo & Khaki Shorts'] }
    ],
    rating: 4.8,
    reviewCount: 12,
    reviews: [],
    qaList: [],
    isFeatured: false,
    badges: ['100% Breathable Pique', 'Multi-Pocket Utility', 'Stain Resistant'],
    gstRate: 5,
    brand: 'TinyThreads Organic',
    deliveryDaysEstimate: 2,
    approvalStatus: 'approved'
  },

  // Kids Clothing - Girl
  {
    id: 'prod-cloth-girl-01',
    name: 'Girls Botanical Floral Pure Organic Cotton Twirl Dress with Ribbon Sash',
    slug: 'girls-botanical-floral-organic-cotton-twirl-dress',
    shortDescription: 'A-line flared twirl dress with hand-drawn botanical floral print and featherweight malmal cotton lining.',
    description: `Made for little dreamers who love to twirl! Crafted from buttery soft 100% organic cambric cotton with generous gathers.
    
    • Maximum twirl flare cut
    • Full inner lining in super-soft malmal cotton
    • Invisible back zipper with safety fabric guard
    • Eco-friendly vegetable dyes that stay vibrant wash after wash`,
    price: 849,
    regularPrice: 1299,
    salePrice: 849,
    onSale: true,
    discountPercentage: 34,
    sku: 'VRN-CLOTH-G01',
    stockQuantity: 40,
    stockStatus: 'instock',
    manageStock: true,
    category: 'Kids Clothing',
    subcategory: 'Girl',
    ageGroup: '3-6y',
    ageLabel: 'Ages 2 - 7 Years',
    featuredImage: 'https://images.unsplash.com/photo-1622290291468-a28f7a7dc6a8?w=800&auto=format&fit=crop&q=80',
    galleryImages: ['https://images.unsplash.com/photo-1622290291468-a28f7a7dc6a8?w=800&auto=format&fit=crop&q=80'],
    tags: ['Girls Dress', 'Twirl Frock', 'Floral Dress', 'Organic Cotton', 'Summer Wear'],
    attributes: [
      { name: 'Size', options: ['2-3Y', '3-4Y', '5-6Y', '7Y'] },
      { name: 'Color', options: ['Pastel Rose Floral', 'Buttercup Yellow Daisy'] }
    ],
    rating: 4.9,
    reviewCount: 31,
    reviews: [
      {
        id: 'rev-cg-1',
        authorName: 'Deepa Nambiar',
        authorLocation: 'Bengaluru, Karnataka',
        childAge: 'Child Age: 3 years',
        rating: 5,
        date: 'Aug 25, 2026',
        title: 'Daughter refuses to take it off!',
        comment: 'The twirl factor is 10/10 and the cotton is so cool and gentle. Ordered a second color immediately.',
        verifiedBuyer: true,
        helpfulCount: 22
      }
    ],
    qaList: [],
    isFeatured: true,
    isBestSeller: true,
    isNewArrival: true,
    badges: ['Max Twirl Flare', '100% Malmal Lined', 'Hidden Anti-Rub Zipper', 'Machine Washable'],
    gstRate: 5,
    brand: 'Pehnawa Kids Atelier',
    deliveryDaysEstimate: 2,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-cloth-girl-02',
    name: 'Girls Festive Handloom Chanderi Anarkali & Dupatta Set (Soft Cotton Lining)',
    slug: 'girls-festive-chanderi-anarkali-dupatta-set',
    category: 'Kids Clothing',
    subcategory: 'Girl',
    ageGroup: '3-6y',
    ageLabel: 'Ages 3 - 10 Years',
    price: 1449,
    regularPrice: 2199,
    salePrice: 1449,
    onSale: true,
    discountPercentage: 34,
    sku: 'VRN-CLOTH-G02',
    stockQuantity: 22,
    stockStatus: 'instock',
    manageStock: true,
    shortDescription: 'Royal festive attire featuring gold gota patti work with 100% cotton voile lining for complete itch-free comfort.',
    description: 'Stunning festive Anarkali with flared kalis, paired with straight pants and a feather-soft net dupatta. Full inner cotton lining guarantees your daughter will celebrate without any scratchiness.',
    featuredImage: 'https://images.unsplash.com/photo-1518831959646-742c3a14ebf7?w=800&auto=format&fit=crop&q=80',
    galleryImages: ['https://images.unsplash.com/photo-1518831959646-742c3a14ebf7?w=800&auto=format&fit=crop&q=80'],
    tags: ['Girls Ethnic', 'Anarkali Set', 'Festive Attire', 'Wedding Ready'],
    attributes: [
      { name: 'Size', options: ['3-4Y', '5-6Y', '7-8Y', '9-10Y'] },
      { name: 'Color', options: ['Rani Pink & Gold', 'Emerald Sage & Gold'] }
    ],
    rating: 4.9,
    reviewCount: 18,
    reviews: [],
    qaList: [],
    isFeatured: true,
    badges: ['100% Voile Lining', 'Zero Zari Scratch', 'Festive Perfection'],
    gstRate: 5,
    brand: 'Pehnawa Kids Atelier',
    deliveryDaysEstimate: 2,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-cloth-girl-03',
    name: 'Girls Pastel Butterfly Knit Romper Dungarees & Striped Tee 2-Piece Set',
    slug: 'girls-pastel-butterfly-romper-dungarees-set',
    category: 'Kids Clothing',
    subcategory: 'Girl',
    ageGroup: '1-3y',
    ageLabel: 'Ages 1 - 4 Years',
    price: 899,
    regularPrice: 1299,
    salePrice: 899,
    onSale: true,
    discountPercentage: 30,
    sku: 'VRN-CLOTH-G03',
    stockQuantity: 34,
    stockStatus: 'instock',
    manageStock: true,
    shortDescription: 'Cute pastel overalls with delicate butterfly embroidery and button strap adjustment.',
    description: 'Made from premium combed stretch cotton with snap crotch closure for hassle-free diaper changes. Complete with a matching striped tee.',
    featuredImage: 'https://images.unsplash.com/photo-1596870230751-ebdfce98ec42?w=800&auto=format&fit=crop&q=80',
    galleryImages: ['https://images.unsplash.com/photo-1596870230751-ebdfce98ec42?w=800&auto=format&fit=crop&q=80'],
    tags: ['Girls Dungarees', 'Romper Set', 'Butterfly Embroidery', 'Toddler Outfit'],
    attributes: [
      { name: 'Size', options: ['1-2Y', '2-3Y', '3-4Y'] },
      { name: 'Color', options: ['Lilac Butterfly', 'Blush Pink Butterfly'] }
    ],
    rating: 4.8,
    reviewCount: 20,
    reviews: [],
    qaList: [],
    isFeatured: false,
    badges: ['Easy Diaper Snaps', 'Adjustable Shoulder Buttons', 'OEKO-TEX Certified'],
    gstRate: 5,
    brand: 'TinyThreads Organic',
    deliveryDaysEstimate: 2,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-cloth-girl-04',
    name: 'Girls Ruffled Peplum Top & Wide-Leg Culottes Co-ord Set',
    slug: 'girls-ruffled-peplum-culottes-coord-set',
    category: 'Kids Clothing',
    subcategory: 'Girl',
    ageGroup: '6-10y',
    ageLabel: 'Ages 4 - 9 Years',
    price: 749,
    regularPrice: 1099,
    salePrice: 749,
    onSale: true,
    discountPercentage: 31,
    sku: 'VRN-CLOTH-G04',
    stockQuantity: 29,
    stockStatus: 'instock',
    manageStock: true,
    shortDescription: 'Modern vacation and playdate co-ord set in breathable slub cotton with flutter ruffle sleeves.',
    description: 'A chic, breezy two-piece outfit featuring a peplum silhouette top with ruffle sleeves and matching relaxed culotte pants with comfortable elasticated waistband.',
    featuredImage: 'https://images.unsplash.com/photo-1543332164-6e82f355badc?w=800&auto=format&fit=crop&q=80',
    galleryImages: ['https://images.unsplash.com/photo-1543332164-6e82f355badc?w=800&auto=format&fit=crop&q=80'],
    tags: ['Girls Co-ord Set', 'Culottes', 'Peplum Top', 'Summer Chic'],
    attributes: [
      { name: 'Size', options: ['4-5Y', '6-7Y', '8-9Y'] },
      { name: 'Color', options: ['Terracotta Coral', 'Sky Mist Blue'] }
    ],
    rating: 4.7,
    reviewCount: 14,
    reviews: [],
    qaList: [],
    isFeatured: false,
    badges: ['Ultra-Light Slub Cotton', 'Stretch Waistband', 'Wrinkle Resistant'],
    gstRate: 5,
    brand: 'TinyThreads Organic',
    deliveryDaysEstimate: 2,
    approvalStatus: 'approved'
  },

  // Kids Jewellery
  {
    id: 'prod-jewel-01',
    name: '925 Pure Sterling Silver Baby Nazariya Anklet & Bracelet Set (Black Beads)',
    slug: '925-pure-sterling-silver-baby-nazariya-set',
    category: 'Kids Jewellery',
    subcategory: 'Nazariya & Bangles',
    ageGroup: '0-12m',
    ageLabel: 'Ages 0 - 3 Years',
    price: 899,
    regularPrice: 1299,
    salePrice: 899,
    onSale: true,
    discountPercentage: 30,
    sku: 'VRN-JEWEL-001',
    stockQuantity: 50,
    stockStatus: 'instock',
    manageStock: true,
    shortDescription: 'Traditional 925 hallmarked sterling silver protection evil-eye nazariya with hand-strung black glass beads and smooth rounded ball ends.',
    description: `A cherished traditional blessing for newborn babies and toddlers. Crafted exclusively in certified 925 hallmarked sterling silver with silky smooth edges that never scratch sensitive infant skin.
    
    • Certified 925 Hallmarked Pure Sterling Silver
    • Authentic handcrafted protective black beads
    • Completely lead-free, nickel-free & hypoallergenic
    • Extendable chain link to grow comfortably with your baby`,
    featuredImage: 'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?w=800&auto=format&fit=crop&q=80',
    galleryImages: ['https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?w=800&auto=format&fit=crop&q=80'],
    tags: ['Kids Jewellery', 'Silver Nazariya', 'Baby Bangle', 'Evil Eye Protection', '925 Silver'],
    attributes: [{ name: 'Piece Count', options: ['Set of 2 (Hands)', 'Set of 4 (Hands & Feet)'] }],
    rating: 5.0,
    reviewCount: 42,
    reviews: [
      {
        id: 'rev-j-1',
        authorName: 'Priya Narayanan',
        authorLocation: 'Coimbatore, Tamil Nadu',
        childAge: 'Child Age: 5 months',
        rating: 5,
        date: 'Aug 29, 2026',
        title: 'Authentic 925 hallmarked silver, perfectly smooth!',
        comment: 'The edges are so smooth and the black beads are securely locked. Highly recommend for newborn gifting.',
        verifiedBuyer: true,
        helpfulCount: 30
      }
    ],
    qaList: [
      {
        id: 'qa-j-1',
        question: 'Does this come with a silver authenticity certificate?',
        askedBy: 'Vikas G.',
        date: 'Aug 22, 2026',
        answer: 'Yes, includes a genuine 925 Sterling Silver BIS hallmark certificate card.',
        answeredBy: 'Vernunt Certified Jeweller'
      }
    ],
    isFeatured: true,
    isBestSeller: true,
    isNewArrival: true,
    badges: ['925 BIS Hallmarked', 'Hypoallergenic Silver', 'Zero Sharp Corners', 'Gift Box Included'],
    gstRate: 3,
    brand: 'Ananda Little Gems',
    deliveryDaysEstimate: 2,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-jewel-02',
    name: 'Hypoallergenic 925 Silver Enamel Butterfly Safety Screw-Back Baby Studs',
    slug: 'hypoallergenic-925-silver-butterfly-safety-studs',
    category: 'Kids Jewellery',
    subcategory: 'Baby Earrings & Studs',
    ageGroup: '1-3y',
    ageLabel: 'Ages 1 - 8 Years',
    price: 749,
    regularPrice: 1099,
    salePrice: 749,
    onSale: true,
    discountPercentage: 31,
    sku: 'VRN-JEWEL-002',
    stockQuantity: 38,
    stockStatus: 'instock',
    manageStock: true,
    shortDescription: 'Flat-backed covered screw safety studs in 925 silver with non-toxic pastel enamel butterfly.',
    description: 'Engineered specifically for toddlers and young girls. The flat screw-back completely encloses the post so it never pokes the child during sleep or active playground play.',
    featuredImage: 'https://images.unsplash.com/photo-1630019852942-f89202989a59?w=800&auto=format&fit=crop&q=80',
    galleryImages: ['https://images.unsplash.com/photo-1630019852942-f89202989a59?w=800&auto=format&fit=crop&q=80'],
    tags: ['Kids Jewellery', 'Silver Studs', 'Baby Earrings', 'Screw Back', 'Hypoallergenic'],
    attributes: [{ name: 'Enamel Color', options: ['Pastel Pink & Mint', 'Sky Blue & Lilac'] }],
    rating: 4.9,
    reviewCount: 23,
    reviews: [],
    qaList: [],
    isFeatured: true,
    badges: ['Flat Screw-Back Enclosure', 'Zero Poking During Sleep', 'Lead & Nickel Free'],
    gstRate: 3,
    brand: 'Ananda Little Gems',
    deliveryDaysEstimate: 2,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-jewel-03',
    name: 'Pure Silver Melodic Ghungroo Baby Payal with Soft Tinkling Bells (Pair)',
    slug: 'pure-silver-melodic-ghungroo-baby-payal-pair',
    category: 'Kids Jewellery',
    subcategory: 'Silver Payal & Anklets',
    ageGroup: '0-12m',
    ageLabel: 'Ages 6m - 4 Years',
    price: 1299,
    regularPrice: 1899,
    salePrice: 1299,
    onSale: true,
    discountPercentage: 31,
    sku: 'VRN-JEWEL-003',
    stockQuantity: 25,
    stockStatus: 'instock',
    manageStock: true,
    shortDescription: 'Traditional pair of handcrafted 925 silver payal with soothing chime bells and secure child-safe clasp.',
    description: 'Celebrate baby’s first steps with the gentle, soothing musical sound of authentic silver ghungroo payal. Polished to a mirror finish with rounded clasps.',
    featuredImage: 'https://images.unsplash.com/photo-1611591475880-92815124b426?w=800&auto=format&fit=crop&q=80',
    galleryImages: ['https://images.unsplash.com/photo-1611591475880-92815124b426?w=800&auto=format&fit=crop&q=80'],
    tags: ['Kids Jewellery', 'Silver Payal', 'Baby Anklet', 'Ghungroo', 'Traditional'],
    attributes: [{ name: 'Length', options: ['5.5 inches (Infant)', '6.5 inches (Toddler)'] }],
    rating: 4.9,
    reviewCount: 27,
    reviews: [],
    qaList: [],
    isFeatured: false,
    badges: ['Soft Chime Sound', '925 Hallmarked', 'Smooth Edge Polish'],
    gstRate: 3,
    brand: 'Ananda Little Gems',
    deliveryDaysEstimate: 2,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-jewel-04',
    name: '18K Gold Plated Little Star & Moon Adjustable Baby Charm Bracelet',
    slug: '18k-gold-plated-star-moon-baby-charm-bracelet',
    category: 'Kids Jewellery',
    subcategory: 'Charm Bracelets',
    ageGroup: '1-3y',
    ageLabel: 'Ages 1 - 7 Years',
    price: 649,
    regularPrice: 949,
    salePrice: 649,
    onSale: true,
    discountPercentage: 31,
    sku: 'VRN-JEWEL-004',
    stockQuantity: 32,
    stockStatus: 'instock',
    manageStock: true,
    shortDescription: 'Anti-tarnish 18K micron gold-plated chain bracelet with smooth miniature star and crescent moon charms.',
    description: 'A delicate keepsake charm bracelet crafted over surgical-grade skin-safe core. Waterproof, anti-tarnish, and resistant to daily baby spills and sweat.',
    featuredImage: 'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?w=800&auto=format&fit=crop&q=80',
    galleryImages: ['https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?w=800&auto=format&fit=crop&q=80'],
    tags: ['Kids Jewellery', 'Gold Charm Bracelet', 'Star Moon', 'Anti Tarnish'],
    attributes: [{ name: 'Finish', options: ['Warm 18K Gold', 'Rose Gold Tone'] }],
    rating: 4.8,
    reviewCount: 16,
    reviews: [],
    qaList: [],
    isFeatured: false,
    badges: ['Waterproof & Anti-Tarnish', 'Surgical Steel Core', 'Grow-With-Me Extension'],
    gstRate: 3,
    brand: 'Ananda Little Gems',
    deliveryDaysEstimate: 2,
    approvalStatus: 'approved'
  },

  // Baby Care Products (diapers, lotions, soaps, etc.)
  {
    id: 'prod-babycare-01',
    name: 'Organic Bamboo Plant-Based Baby Diaper Pants (Zero Chlorine, 48 Pcs)',
    slug: 'organic-bamboo-plant-based-baby-diaper-pants',
    category: 'Baby Care Products',
    subcategory: 'Diapers & Wipes',
    ageGroup: '0-12m',
    ageLabel: 'Ages 0 - 3 Years',
    price: 799,
    regularPrice: 1099,
    salePrice: 799,
    onSale: true,
    discountPercentage: 27,
    sku: 'VRN-CARE-001',
    stockQuantity: 65,
    stockStatus: 'instock',
    manageStock: true,
    shortDescription: '12-Hour leak-lock protection crafted with 100% unbleached organic bamboo fiber. Ultra-breathable, silky soft, zero rash guarantee.',
    description: `Say goodbye to diaper rashes with nature’s gentlest diaper. Our plant-based diapers feature a 100% biodegradable bamboo top sheet and back sheet.
    
    • 100% Unbleached Organic Bamboo Fibers
    • 12-Hour leak-lock Japanese super-absorbent core
    • Zero chlorine bleaching, latex, fragrances, or lotions
    • Color-changing wetness indicator stripe
    • 360° elastic cloud-soft waistband`,
    featuredImage: 'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=800&auto=format&fit=crop&q=80',
    galleryImages: ['https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=800&auto=format&fit=crop&q=80'],
    tags: ['Baby Care', 'Diapers', 'Organic Bamboo', 'Zero Rash', 'Eco Friendly'],
    attributes: [
      { name: 'Size', options: ['Small (4-8 kg, 48 Pcs)', 'Medium (7-12 kg, 44 Pcs)', 'Large (9-14 kg, 40 Pcs)', 'XL (12-17 kg, 36 Pcs)'] }
    ],
    rating: 4.9,
    reviewCount: 54,
    reviews: [
      {
        id: 'rev-bc-1',
        authorName: 'Kavita Iyer',
        authorLocation: 'Hyderabad, Telangana',
        childAge: 'Child Age: 7 months',
        rating: 5,
        date: 'Aug 30, 2026',
        title: 'Solved our recurring diaper rash problem!',
        comment: 'Standard brand diapers were causing redness. We switched to these bamboo diapers and within 2 days the rash cleared up completely. Excellent absorbency overnight too.',
        verifiedBuyer: true,
        helpfulCount: 39
      }
    ],
    qaList: [
      {
        id: 'qa-bc-1',
        question: 'Does this hold up overnight without leaking?',
        askedBy: 'Harish M.',
        date: 'Aug 24, 2026',
        answer: 'Yes! It features a 5-layer Japanese SAP core rated for up to 12 hours of overnight leak lock.',
        answeredBy: 'Vernunt Pediatric Care Specialist'
      }
    ],
    isFeatured: true,
    isBestSeller: true,
    isNewArrival: true,
    badges: ['100% Bamboo Topsheet', '12h Leak Lock', 'Zero Chlorine & Latex', 'Dermatologist Tested'],
    gstRate: 12,
    brand: 'PureSprout Baby Care',
    deliveryDaysEstimate: 1,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-babycare-02',
    name: '99% Pure Water Biodegradable Baby Wipes with Organic Aloe (72 Wipes x 3 Packs)',
    slug: '99-percent-pure-water-biodegradable-baby-wipes',
    category: 'Baby Care Products',
    subcategory: 'Diapers & Wipes',
    ageGroup: '0-12m',
    ageLabel: 'All Ages (Newborn Safe)',
    price: 399,
    regularPrice: 599,
    salePrice: 399,
    onSale: true,
    discountPercentage: 33,
    sku: 'VRN-CARE-002',
    stockQuantity: 80,
    stockStatus: 'instock',
    manageStock: true,
    shortDescription: 'Thick embossed plant fiber wipes soaked in 99% pure EDI water and organic aloe vera. 0% alcohol, fragrance, or parabens.',
    description: 'Gentle as pure cotton wool and water. Formulated with only 4 food-grade natural ingredients including organic aloe extract and grapefruit seed oil. Perfect for sensitive newborn bums, messy hands, and face cleaning.',
    featuredImage: 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=800&auto=format&fit=crop&q=80',
    galleryImages: ['https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=800&auto=format&fit=crop&q=80'],
    tags: ['Baby Care', 'Water Wipes', 'Biodegradable', 'Fragrance Free', 'Newborn Safe'],
    attributes: [{ name: 'Pack Bundle', options: ['3-Pack Bundle (216 Wipes)', '6-Pack Family Box (432 Wipes)'] }],
    rating: 5.0,
    reviewCount: 48,
    reviews: [],
    qaList: [],
    isFeatured: true,
    badges: ['99% Pure EDI Water', '100% Biodegradable Viscose', 'Fragrance & Alcohol Free'],
    gstRate: 18,
    brand: 'PureSprout Baby Care',
    deliveryDaysEstimate: 1,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-babycare-03',
    name: 'Deep Nourishing Cold-Pressed Virgin Coconut & Shea Butter Baby Lotion (300ml)',
    slug: 'cold-pressed-virgin-coconut-shea-butter-baby-lotion',
    category: 'Baby Care Products',
    subcategory: 'Baby Lotions & Creams',
    ageGroup: '0-12m',
    ageLabel: 'Ages 0 - 5 Years',
    price: 449,
    regularPrice: 649,
    salePrice: 449,
    onSale: true,
    discountPercentage: 30,
    sku: 'VRN-CARE-003',
    stockQuantity: 55,
    stockStatus: 'instock',
    manageStock: true,
    shortDescription: '24-Hour moisture lock formula with certified organic cold-pressed coconut oil, oat milk, and chamomile extract.',
    description: 'A velvet-smooth, non-sticky daily body lotion that absorbs in seconds while providing deep cellular hydration. Safe for eczema-prone skin. pH 5.5 balanced to safeguard the delicate infant acid mantle.',
    featuredImage: 'https://images.unsplash.com/photo-1556228720-195a672e8a03?w=800&auto=format&fit=crop&q=80',
    galleryImages: ['https://images.unsplash.com/photo-1556228720-195a672e8a03?w=800&auto=format&fit=crop&q=80'],
    tags: ['Baby Care', 'Baby Lotion', 'Virgin Coconut', 'Shea Butter', 'Eczema Safe'],
    attributes: [{ name: 'Bottle Size', options: ['300ml Pump Dispenser', '500ml Family Value Pump'] }],
    rating: 4.9,
    reviewCount: 37,
    reviews: [],
    qaList: [],
    isFeatured: true,
    badges: ['24h Hydration', 'pH 5.5 Balanced', 'Zero Mineral Oils & Silicones'],
    gstRate: 18,
    brand: 'PureSprout Baby Care',
    deliveryDaysEstimate: 1,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-babycare-04',
    name: 'Calming Organic Goat Milk & Oatmeal Baby Bath Bar (Pack of 3 x 100g, Tear-Free)',
    slug: 'organic-goat-milk-oatmeal-baby-soap-pack',
    category: 'Baby Care Products',
    subcategory: 'Gentle Soaps & Washes',
    ageGroup: '0-12m',
    ageLabel: 'All Ages (From Day 1)',
    price: 429,
    regularPrice: 599,
    salePrice: 429,
    onSale: true,
    discountPercentage: 28,
    sku: 'VRN-CARE-004',
    stockQuantity: 60,
    stockStatus: 'instock',
    manageStock: true,
    shortDescription: 'Handcrafted cold-processed moisturizing bath soap bar with fresh organic goat milk and finely ground colloidal oatmeal.',
    description: 'Traditional saponified oils of coconut, olive, and sweet almond enriched with fresh goat milk vitamins A, D, B6, and B12. Gently purifies infant skin without stripping natural barrier lipids. Completely free from SLS, parabens, synthetic perfumes, or petrochemicals.',
    featuredImage: 'https://images.unsplash.com/photo-1607006411601-775c8cc632dc?w=800&auto=format&fit=crop&q=80',
    galleryImages: ['https://images.unsplash.com/photo-1607006411601-775c8cc632dc?w=800&auto=format&fit=crop&q=80'],
    tags: ['Baby Care', 'Baby Soap', 'Goat Milk', 'Colloidal Oatmeal', 'SLS Free'],
    attributes: [{ name: 'Pack Size', options: ['Pack of 3 (300g Total)', 'Pack of 6 (600g Total)'] }],
    rating: 5.0,
    reviewCount: 45,
    reviews: [],
    qaList: [],
    isFeatured: true,
    badges: ['Artisanal Cold-Processed', 'Zero Synthetic Detergents', 'Tear-Free Formula'],
    gstRate: 18,
    brand: 'PureSprout Baby Care',
    deliveryDaysEstimate: 1,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-babycare-05',
    name: 'Fast-Acting 15% Zinc Oxide & Organic Calendula Diaper Rash Relief Cream (100g)',
    slug: 'fast-acting-zinc-oxide-calendula-diaper-rash-cream',
    category: 'Baby Care Products',
    subcategory: 'Rash Relief & Powders',
    ageGroup: '0-12m',
    ageLabel: 'Ages 0 - 3 Years',
    price: 349,
    regularPrice: 499,
    salePrice: 349,
    onSale: true,
    discountPercentage: 30,
    sku: 'VRN-CARE-005',
    stockQuantity: 45,
    stockStatus: 'instock',
    manageStock: true,
    shortDescription: 'Forms an immediate breathable protective moisture shield that calms redness, diaper chafing, and friction within 4-6 hours.',
    description: 'Pediatrician-formulated with pharmaceutical grade 15% non-nano zinc oxide, organic calendula flower extract, and beeswax. Creates an impenetrable physical barrier against wetness while allowing skin to breathe and regenerate naturally.',
    featuredImage: 'https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?w=800&auto=format&fit=crop&q=80',
    galleryImages: ['https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?w=800&auto=format&fit=crop&q=80'],
    tags: ['Baby Care', 'Diaper Rash Cream', 'Zinc Oxide', 'Calendula', 'Fast Relief'],
    attributes: [{ name: 'Tube Size', options: ['100g Squeeze Tube', '150g Family Tub'] }],
    rating: 4.9,
    reviewCount: 38,
    reviews: [],
    qaList: [],
    isFeatured: false,
    badges: ['15% Non-Nano Zinc Oxide', 'Fast 4-Hour Relief', 'Zero Mineral Oils'],
    gstRate: 18,
    brand: 'PureSprout Baby Care',
    deliveryDaysEstimate: 1,
    approvalStatus: 'approved'
  },
  {
    id: 'prod-babycare-06',
    name: 'Tear-Free Avocado & Sweet Almond Head-to-Toe Baby Wash & Shampoo (400ml Pump)',
    slug: 'tear-free-avocado-sweet-almond-baby-wash-shampoo',
    category: 'Baby Care Products',
    subcategory: 'Gentle Soaps & Washes',
    ageGroup: '0-12m',
    ageLabel: 'All Ages (From Day 1)',
    price: 479,
    regularPrice: 699,
    salePrice: 479,
    onSale: true,
    discountPercentage: 31,
    sku: 'VRN-CARE-006',
    stockQuantity: 50,
    stockStatus: 'instock',
    manageStock: true,
    shortDescription: 'Ultra-mild 2-in-1 foaming liquid wash designed for soft baby hair, sensitive scalp, and delicate body skin.',
    description: 'Infused with cold-pressed organic avocado oil and sweet almond protein to maintain silky softness and prevent cradle cap. Soap-free, sulfate-free, and guaranteed ophthalmologist-tested tear-free.',
    featuredImage: 'https://images.unsplash.com/photo-1555252333-9f8e92e65df9?w=800&auto=format&fit=crop&q=80',
    galleryImages: ['https://images.unsplash.com/photo-1555252333-9f8e92e65df9?w=800&auto=format&fit=crop&q=80'],
    tags: ['Baby Care', 'Baby Shampoo', 'Body Wash', 'Tear Free', 'Avocado Oil'],
    attributes: [{ name: 'Volume', options: ['400ml Easy Pump Dispenser', '800ml Refill Pack'] }],
    rating: 4.9,
    reviewCount: 33,
    reviews: [],
    qaList: [],
    isFeatured: false,
    badges: ['Ophthalmologist Tested Tear-Free', 'Soap & Sulfate Free', 'Natural Plant Actives'],
    gstRate: 18,
    brand: 'PureSprout Baby Care',
    deliveryDaysEstimate: 1,
    approvalStatus: 'approved'
  }
];

// Zero demo orders — only genuine customer orders are stored
export const INITIAL_MOCK_ORDERS: StoreOrder[] = [];

// Helper to get Products from storage
export const getStoredProducts = (): StoreProduct[] => {
  try {
    const saved = localStorage.getItem('vernunt_store_products_v1');
    if (saved) {
      const parsed: StoreProduct[] = JSON.parse(saved);
      const missing = INITIAL_STORE_PRODUCTS.filter(ip => !parsed.some(p => p.id === ip.id));
      // Keep Kids 3D Casting & Free Alphabet Book schemas synced if an older cached version lacks new fields
      const castingSeed = INITIAL_STORE_PRODUCTS.find(ip => ip.id === KIDS_3D_CASTING_PRODUCT_ID);
      const alphabetBookSeed = INITIAL_STORE_PRODUCTS.find(ip => ip.id === FREE_ENGLISH_ALPHABET_BOOK_ID);
      let updatedList = parsed.map(p => {
        if (
          p.id === KIDS_3D_CASTING_PRODUCT_ID &&
          castingSeed &&
          (!p.isServiceBookingProduct ||
            !p.materialsTable ||
            !p.frameCustomizationNote ||
            !p.createdAt ||
            (p.description && (p.description.includes('Optional Add-On Pricing') || /weekend/i.test(p.description))) ||
            p.vendorName !== 'Kushi Memories 3D Casting' ||
            (p.badges && p.badges.some((b) => /weekend/i.test(b))) ||
            (p.galleryImages?.length || 0) < (castingSeed.galleryImages?.length || 0))
        ) {
          return { ...castingSeed, ...p, ...castingSeed };
        }
        if (
          p.id === FREE_ENGLISH_ALPHABET_BOOK_ID &&
          alphabetBookSeed &&
          (!p.directGpayOnly ||
            p.isFreeShipping !== false ||
            p.shippingFee !== ALPHABET_BOOK_BANGALORE_SHIPPING ||
            p.ageLabel !== alphabetBookSeed.ageLabel)
        ) {
          return { ...alphabetBookSeed, ...p, ...alphabetBookSeed };
        }
        return p;
      });
      if (missing.length > 0) {
        // Place featured new products (Kids 3D Casting & Free Alphabet Book) at the front so customers immediately see them
        const priorityIds = new Set([KIDS_3D_CASTING_PRODUCT_ID, FREE_ENGLISH_ALPHABET_BOOK_ID]);
        const priorityMissing = missing.filter(m => priorityIds.has(m.id));
        const regularMissing = missing.filter(m => !priorityIds.has(m.id));
        updatedList = [...priorityMissing, ...updatedList, ...regularMissing];
      }
      if (missing.length > 0 || updatedList !== parsed) {
        localStorage.setItem('vernunt_store_products_v1', JSON.stringify(updatedList));
      }
      return updatedList;
    }
    return INITIAL_STORE_PRODUCTS;
  } catch {
    return INITIAL_STORE_PRODUCTS;
  }
};

// Helper to save Products to storage
export const saveStoredProducts = (products: StoreProduct[]) => {
  try {
    // Identify exact published or modified product(s) for single-product Merchant Center delta sync
    let previousProducts: StoreProduct[] = [];
    try {
      const prevRaw = localStorage.getItem('vernunt_store_products_v1');
      if (prevRaw) {
        const parsed = JSON.parse(prevRaw);
        if (Array.isArray(parsed)) previousProducts = parsed;
      }
    } catch {
      previousProducts = [];
    }

    const prevMap = new Map<string, string>();
    for (const prev of previousProducts) {
      if (prev && prev.id) prevMap.set(prev.id, JSON.stringify(prev));
    }

    const changedProducts: Array<{ product: StoreProduct; action: 'publish' | 'update' }> = [];
    for (const prod of products) {
      if (!prod || !prod.id) continue;
      const prevSerialized = prevMap.get(prod.id);
      if (!prevSerialized) {
        changedProducts.push({ product: prod, action: 'publish' });
      } else if (prevSerialized !== JSON.stringify(prod)) {
        changedProducts.push({ product: prod, action: 'update' });
      }
    }

    localStorage.setItem('vernunt_store_products_v1', JSON.stringify(products));
    window.dispatchEvent(new CustomEvent('vernunt_products_updated', { detail: products }));

    // Automatic Real-Time Single-Product Delta Sync to Google Merchant Center (ID: 5909118279)
    if (typeof window !== 'undefined' && changedProducts.length > 0 && changedProducts.length <= 5) {
      const savedMerchantId = (() => {
        try {
          const val = localStorage.getItem('vernunt_gmc_account_id');
          return val && val !== 'VMH-89410523-IN' ? val : '5909118279';
        } catch {
          return '5909118279';
        }
      })();

      for (const { product: targetProd, action } of changedProducts) {
        fetch('/api/google/merchant/sync-product', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            product: targetProd,
            action,
            merchantCenterId: savedMerchantId
          })
        }).catch(() => {});

        import('../services/seoAutoIndexer.ts').then(({ triggerAutoIndex }) => {
          triggerAutoIndex({
            type: 'product',
            item: {
              id: targetProd.id,
              name: targetProd.name,
              title: targetProd.name,
              slug: targetProd.slug || targetProd.id,
              sku: targetProd.sku || targetProd.id,
              price: targetProd.salePrice || targetProd.price,
              regularPrice: targetProd.regularPrice || targetProd.price,
              category: targetProd.category,
              featuredImage: targetProd.featuredImage,
              shortDescription: targetProd.shortDescription || targetProd.description,
              onSale: targetProd.onSale,
              salePrice: targetProd.salePrice
            }
          }).catch(() => {});
        });
      }
    }
  } catch (err) {
    console.error('Error saving products:', err);
  }
};

// Helper to get Categories from storage
export const getStoredCategories = (): StoreCategory[] => {
  try {
    const saved = localStorage.getItem('vernunt_store_categories_v1');
    if (saved) {
      const parsed: StoreCategory[] = JSON.parse(saved);
      // Ensure all standard categories exist (including kids-clothing, kids-jewellery, baby-care)
      const missing = STORE_CATEGORIES.filter(sc => !parsed.some(p => p.id === sc.id));
      if (missing.length > 0) {
        const merged = [...parsed, ...missing];
        localStorage.setItem('vernunt_store_categories_v1', JSON.stringify(merged));
        return merged;
      }
      return parsed;
    }
    return STORE_CATEGORIES;
  } catch {
    return STORE_CATEGORIES;
  }
};

// Helper to save Categories to storage
export const saveStoredCategories = (categories: StoreCategory[]) => {
  try {
    localStorage.setItem('vernunt_store_categories_v1', JSON.stringify(categories));
    window.dispatchEvent(new CustomEvent('vernunt_categories_updated', { detail: categories }));
  } catch (err) {
    console.error('Error saving categories:', err);
  }
};

// Helper to get Attributes from storage
export const getStoredAttributes = (): StoreAttribute[] => {
  try {
    const saved = localStorage.getItem('vernunt_store_attributes_v1');
    return saved ? JSON.parse(saved) : DEFAULT_STORE_ATTRIBUTES;
  } catch {
    return DEFAULT_STORE_ATTRIBUTES;
  }
};

// Helper to save Attributes to storage
export const saveStoredAttributes = (attributes: StoreAttribute[]) => {
  try {
    localStorage.setItem('vernunt_store_attributes_v1', JSON.stringify(attributes));
    window.dispatchEvent(new CustomEvent('vernunt_attributes_updated', { detail: attributes }));
  } catch (err) {
    console.error('Error saving attributes:', err);
  }
};

// Helper to get Real Orders from storage (auto-purging any legacy demo order)
export const getStoredOrders = (): StoreOrder[] => {
  try {
    const saved = localStorage.getItem('vernunt_store_orders_v1');
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) return [];
    const cleaned = parsed.filter((o: any) => o && o.id !== 'ord-8901' && o.customerId !== 'cust-demo-1');
    if (cleaned.length !== parsed.length) {
      localStorage.setItem('vernunt_store_orders_v1', JSON.stringify(cleaned));
    }
    return cleaned;
  } catch {
    return [];
  }
};

// Helper to save Orders to storage
export const saveStoredOrders = (orders: StoreOrder[]) => {
  try {
    localStorage.setItem('vernunt_store_orders_v1', JSON.stringify(orders));
    window.dispatchEvent(new CustomEvent('vernunt_orders_updated', { detail: orders }));
  } catch (err) {
    console.error('Error saving orders:', err);
  }
};

export const STORAGE_KEY_RECENTLY_VIEWED = 'vernunt_store_recently_viewed_v1';
export const MAX_RECENTLY_VIEWED = 5;

// Helper to get Recently Viewed product IDs from storage
export const getStoredRecentlyViewedIds = (): string[] => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_RECENTLY_VIEWED);
    if (saved !== null) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed.filter((id): id is string => typeof id === 'string').slice(0, MAX_RECENTLY_VIEWED);
      }
    }
    // Default initial demonstration items if user has never visited before
    const defaultIds = ['prod-stem-01', 'prod-food-01', 'prod-mont-02'];
    try {
      localStorage.setItem(STORAGE_KEY_RECENTLY_VIEWED, JSON.stringify(defaultIds));
    } catch {
      // ignore
    }
    return defaultIds;
  } catch (err) {
    console.warn('Failed to load recently viewed from localStorage', err);
    return ['prod-stem-01', 'prod-food-01', 'prod-mont-02'];
  }
};

// Helper to save Recently Viewed product IDs to storage
export const saveStoredRecentlyViewedIds = (ids: string[]) => {
  try {
    const sanitized = ids.filter(id => typeof id === 'string').slice(0, MAX_RECENTLY_VIEWED);
    localStorage.setItem(STORAGE_KEY_RECENTLY_VIEWED, JSON.stringify(sanitized));
    window.dispatchEvent(new CustomEvent('vernunt_recently_viewed_updated', { detail: sanitized }));
  } catch (err) {
    console.error('Error saving recently viewed:', err);
  }
};

