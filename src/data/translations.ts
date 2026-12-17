
export const LANG_LABELS = {
  en: "English",
  kn: "ಕನ್ನಡ",
  hi: "हिन्दी",
};

const english = {
  nav: {
    home: "Home",
    collections: "Collections",
    artisans: "Artisans",
    customerLogin: "Customer Login",
    artisanLogin: "Artisan Login",
    heritage: "Heritage",
    wishlist: "Wishlist",
  },
  home: "Home",
  collections: "Collections",
  artisans: "Artisans",
  customerLogin: "Customer Login",
  artisanLogin: "Artisan Login",
  heritage: "Heritage",
  wishlist: "Wishlist",
  cart: "Cart",
  footer: {
    tagline: "Celebrating India's Living Heritage",
    mission: "Connecting traditional artisans with the world through technology.",
    rights: "All rights reserved.",
  },
  hero: {
    badge: "Heritage Meets Innovation",
    headlinePrefix: "Discover the beauty of",
    headlineAccent: "Indian Handcrafts",
    searchTitle: "Find something extraordinary",
    searchPlaceholder: "Search crafts, artisans and traditions...",
    lensBtn: "Visual Search",
    searchBtn: "Explore",
    joinLabel: "Be part of our community",
    customerCta: "Shop Handmade",
    artisanCta: "Join as an Artisan",
  },
  mosaic: {
    heading: "Explore India's Craft Heritage",
    subheading: "Every creation carries a story.",
    c1Title: "Pottery",
    c1Sub: "Earth & Clay",
    c2Title: "Textiles",
    c2Sub: "Threads of Tradition",
    c3Title: "Wooden Crafts",
    c3Sub: "Carved with Care",
    c4Title: "Traditional Art",
    c4Sub: "Stories in Colour",
  },
  roots: {
    eyebrow: "Our Roots",
    title: "Preserving Heritage, Empowering Artisans",
    body: "KalaSetu brings India's traditional crafts and talented artisans closer to customers everywhere.",
    cta: "Discover Our Story",
  },
  respect: {
    title: "Craft Deserves Respect",
    body: "Every handmade product represents skill, culture and generations of knowledge.",
    cta: "Meet Our Artisans",
  },
  utility: {
    back: "Back",
    archiveLine: "Explore the heritage archive",
    aiAssistant: "AI Assistant",
  },
  orderStages: {
    placed: "Placed",
    confirmed: "Confirmed",
    processing: "Processing",
    shipped: "Shipped",
    delivered: "Delivered",
    cancelled: "Cancelled",
  },
  paymentStatuses: {
    pending: "Pending",
    paid: "Paid",
    failed: "Failed",
    refunded: "Refunded",
  },
  bulkStatuses: {
    pending: "Pending",
    accepted: "Accepted",
    rejected: "Rejected",
    processing: "Processing",
    completed: "Completed",
    cancelled: "Cancelled",
  },
};

const kannada = {
  ...english,
  nav: {
    home: "ಮುಖಪುಟ",
    collections: "ಸಂಗ್ರಹಗಳು",
    artisans: "ಕುಶಲಕರ್ಮಿಗಳು",
    customerLogin: "ಗ್ರಾಹಕರ ಲಾಗಿನ್",
    artisanLogin: "ಕುಶಲಕರ್ಮಿ ಲಾಗಿನ್",
    heritage: "ಪರಂಪರೆ",
    wishlist: "ಆಸೆಪಟ್ಟಿ",
  },
  home: "ಮುಖಪುಟ",
  collections: "ಸಂಗ್ರಹಗಳು",
  artisans: "ಕುಶಲಕರ್ಮಿಗಳು",
  customerLogin: "ಗ್ರಾಹಕರ ಲಾಗಿನ್",
  artisanLogin: "ಕುಶಲಕರ್ಮಿ ಲಾಗಿನ್",
  heritage: "ಪರಂಪರೆ",
  wishlist: "ಆಸೆಪಟ್ಟಿ",
  cart: "ಕಾರ್ಟ್",
  footer: {
    tagline: "ಭಾರತದ ಜೀವಂತ ಪರಂಪರೆಯ ಸಂಭ್ರಮ",
    mission: "ತಂತ್ರಜ್ಞಾನದ ಮೂಲಕ ಸಾಂಪ್ರದಾಯಿಕ ಕುಶಲಕರ್ಮಿಗಳನ್ನು ಜಗತ್ತಿಗೆ ಸಂಪರ್ಕಿಸುವುದು.",
    rights: "ಎಲ್ಲ ಹಕ್ಕುಗಳನ್ನು ಕಾಯ್ದಿರಿಸಲಾಗಿದೆ.",
  },
  utility: {
    back: "ಹಿಂದಕ್ಕೆ",
    archiveLine: "ಪರಂಪರೆಯ ಸಂಗ್ರಹವನ್ನು ಅನ್ವೇಷಿಸಿ",
    aiAssistant: "AI ಸಹಾಯಕ",
  },
};

const hindi = {
  ...english,
  nav: {
    home: "होम",
    collections: "संग्रह",
    artisans: "कारीगर",
    customerLogin: "ग्राहक लॉगिन",
    artisanLogin: "कारीगर लॉगिन",
    heritage: "विरासत",
    wishlist: "इच्छा सूची",
  },
  home: "होम",
  collections: "संग्रह",
  artisans: "कारीगर",
  customerLogin: "ग्राहक लॉगिन",
  artisanLogin: "कारीगर लॉगिन",
  heritage: "विरासत",
  wishlist: "इच्छा सूची",
  cart: "कार्ट",
  footer: {
    tagline: "भारत की जीवंत विरासत का उत्सव",
    mission: "प्रौद्योगिकी के माध्यम से पारंपरिक कारीगरों को दुनिया से जोड़ना।",
    rights: "सर्वाधिकार सुरक्षित।",
  },
  utility: {
    back: "वापस",
    archiveLine: "विरासत संग्रह देखें",
    aiAssistant: "AI सहायक",
  },
};

export const TRANSLATIONS = {
  en: english,
  kn: kannada,
  hi: hindi,
};

