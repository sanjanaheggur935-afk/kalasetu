export type Lang = 'en' | 'kn' | 'hi';

export type RouteKey =
  | 'home'
  | 'marketplace'
  | 'product'
  | 'artisans'
  | 'artisan-detail'
  | 'heritage'
  | 'materials'
  | 'customer-login'
  | 'artisan-login'
  | 'admin-dashboard';

export interface SavedAddress {
  id: string;
  label: string;
  line1: string;
  city: string;
  state: string;
  pinCode: string;
  phone?: string;
}

export interface UserAccount {
  id: string;
  email: string;
  role: 'customer' | 'artisan';
  isAdmin?: boolean;
  name: string;
  preferredLang: Lang;
  phone: string;
  savedAddresses: SavedAddress[];
  background?: string;
  interests?: string[];
  craftGoals?: string;
  createdAt: string;
}

export interface ArtisanReadinessProgress {
  completedStepIds: string[];
  notes: string;
}

export interface ArtisanProfile {
  id: string;
  userId: string;
  studioName: string;
  ownerName: string;
  email: string;
  phone: string;
  location: string;
  state: string;
  specialization: string;
  bio: string;
  familyHeritage: string;
  experienceYears: number;
  monthlyCapacity: number;
  portraitUrl: string;
  verified: boolean;
  readinessProgress: ArtisanReadinessProgress;
  createdAt: string;
  updatedAt: string;
}

export interface ProductEditEntry {
  timestamp: string;
  editorName: string;
  summary: string;
  previousPrice?: number;
  newPrice?: number;
  previousStock?: number;
  newStock?: number;
}

export interface Product {
  id: string;
  accessionCode: string;
  artisanId: string;
  artisanName: string;
  artisanLocation: string;
  title: string;
  category: string;
  subcategory: string;
  price: number;
  stock: number;
  prepDays: number;
  state: string;
  region: string;
  materials: string[];
  technique: string;
  dimensions: string;
  description: string;
  story: string;
  careInstructions: string;
  tags: string[];
  images: string[];
  status: 'active' | 'archived';
  ratingAvg: number;
  reviewCount: number;
  editHistory: ProductEditEntry[];
  createdAt: string;
  updatedAt: string;
}

export type OrderStage =
  | 'Order Placed'
  | 'Order Confirmed'
  | 'Artisan Preparing'
  | 'Quality Checking'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Return Requested'
  | 'Exchange Requested'
  | 'Returned'
  | 'Exchanged';

export interface OrderStageEntry {
  stage: OrderStage;
  timestamp: string;
  note?: string;
}

export interface OrderAfterSales {
  type: 'Return & Refund' | 'Refund Only' | 'Exchange';
  reason: string;
  details: string;
  status: 'Pending Review' | 'Approved & Pickup Scheduled' | 'Refunded & Restocked' | 'Exchange Completed' | 'Declined';
  artisanReply?: string;
  requestedAt: string;
  updatedAt: string;
}

export interface OrderItem {
  productId: string;
  accessionCode: string;
  title: string;
  artisanId: string;
  artisanName: string;
  price: number;
  quantity: number;
  image?: string;
}

export interface Order {
  id: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  deliveryCity: string;
  deliveryState: string;
  deliveryPin: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  paymentMethod: 'Razorpay' | 'Cash on Delivery';
  paymentStatus: 'Pending' | 'Paid' | 'Refunded';
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  stage: OrderStage;
  stageHistory: OrderStageEntry[];
  afterSales?: OrderAfterSales | null;
  createdAt: string;
  updatedAt: string;
}

export type BulkStatus =
  | 'New'
  | 'Under Review'
  | 'Quote Sent'
  | 'Accepted'
  | 'In Craft Production'
  | 'Dispatched & Shipped'
  | 'Delivered'
  | 'Declined'
  | 'Cancelled';

export type DeliveryMode =
  | 'Insured Courier Parcel'
  | 'Export-Grade Wooden Crate / Freight'
  | 'Direct Workshop Pickup';

export type BulkPaymentMethod =
  | '50% Workshop Advance + 50% on Delivery'
  | 'Full Online Payment (UPI/Card/NetBanking)'
  | 'Direct NEFT/RTGS/UPI Bank Transfer'
  | 'Cash on Delivery (Insured Freight)';

export interface BulkEnquiry {
  id: string;
  productId?: string;
  productTitle: string;
  artisanId: string;
  artisanName: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  quantity: number;
  targetUnitPrice: number;
  requiredDate: string;
  customizationNotes: string;
  contactPhone: string;
  deliveryMode: DeliveryMode;
  deliveryCity: string;
  deliveryState: string;
  deliveryPin: string;
  deliveryAddress: string;
  paymentMethod: BulkPaymentMethod;
  paymentStatus: 'Unpaid' | 'Advance Paid' | 'Paid in Full';
  paymentType?: 'Advance' | 'Full Balance';
  utrReference?: string;
  billingNote?: string;
  status: BulkStatus;
  quotedUnitPrice?: number;
  shippingFee?: number;
  totalQuoted?: number;
  advancePercent?: number;
  advanceAmount?: number;
  estDispatchDate?: string;
  trackingInfo?: string;
  artisanReply?: string;
  declineReason?: string;
  stageHistory: Array<{ status: BulkStatus; timestamp: string; note?: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface Review {
  id: string;
  productId: string;
  customerId: string;
  customerName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface RawMaterial {
  id: string;
  artisanId?: string;
  supplierName: string;
  originState: string;
  category: string;
  title: string;
  unit: string;
  unitPrice: number;
  minBulkQty: number;
  availableStock: number;
  description: string;
  createdAt: string;
}

export interface MaterialRequest {
  id: string;
  materialId: string;
  materialTitle: string;
  requesterId: string;
  requesterName: string;
  requesterEmail: string;
  quantity: number;
  notes: string;
  status: string;
  createdAt: string;
}

export interface AccessRequest {
  id: string;
  artisanId: string;
  userId: string;
  studioName: string;
  email: string;
  reason: string;
  status: 'pending' | 'approved' | 'declined';
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  roleContext: 'customer' | 'artisan' | 'guest';
  sender: 'user' | 'assistant';
  content: string;
  productId?: string;
  createdAt: string;
}

export interface CartItem {
  productId: string;
  quantity: number;
}

export interface CraftMatchRecommendation {
  tradition: string;
  state: string;
  category: string;
  suitabilityScore: number;
  reasoning: string;
  materialsToExplore: string[];
  suggestedNextSteps: string[];
}

export interface CraftAssessmentRecord {
  id: string;
  responses: {
    interests: string[];
    spaceOrPurpose: string;
    preferredMaterials: string[];
    budgetTier: string;
    appreciationStyle: string;
  };
  recommendations: CraftMatchRecommendation[];
  createdAt: string;
}
