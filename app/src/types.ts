export type PageRoute =
  | 'home'
  | 'tools'
  | 'tool-workspace'
  | 'document-rescue'
  | 'document-dna'
  | 'privacy-radar'
  | 'trust-check'
  | 'layout-memory'
  | 'pricing'
  | 'how-it-works'
  | 'reviews'
  | 'contact'
  | 'login'
  | 'register'
  | 'dashboard'
  | 'history'
  | 'human-review'
  | 'admin'
  | 'admin-requests'
  | 'about'
  | 'faq'
  | 'privacy'
  | 'terms'
  | 'refunds'
  | 'security'
  | 'blog'
  | 'blog-post'
  | 'not-found';

export type ToolCategory =
  | 'Organise PDF'
  | 'Convert PDF'
  | 'Compress PDF'
  | 'Edit PDF'
  | 'PDF Security'
  | 'OCR and Text Extraction'
  | 'PDF Quality and Comparison'
  | 'Additional PDF Utilities';

export interface ToolDefinition {
  id: string;
  name: string;
  category: ToolCategory;
  description: string;
  supported: boolean;
  comingSoonReason?: string;
  acceptsMultiple?: boolean;
  acceptMime?: string;
  seoKeyword?: string;
}

export type CurrencyCode =
  | 'USD' | 'INR' | 'EUR' | 'GBP' | 'CAD' | 'AUD' | 'SGD'
  | 'AED' | 'SAR' | 'JPY' | 'CNY' | 'MYR' | 'IDR' | 'BRL' | 'CHF';

export interface ExchangeRatesResponse {
  available: boolean;
  base: string;
  rates: Record<string, number> | null;
  suggestedCurrency: CurrencyCode;
  supportedCurrencies: CurrencyCode[];
  source?: string;
  updatedAt?: string;
  error?: string;
}

export type UserPlanType = 'free' | 'business' | 'business_monthly' | 'business_yearly';

export type SubscriptionStatusType = 'none' | 'active' | 'cancelled' | 'expired';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  plan: UserPlanType;
  /** Free Starter welcome credits (total granted). */
  freeCreditsTotal?: number;
  /** Free Starter credits consumed so far. */
  freeJobsUsed: number;
  /**
   * Purchased Pay-as-you-go balance, measured in PAGES (not credits).
   * Survives subscription expiry and is never touched while a subscription
   * already covers the tool.
   */
  paidCreditsBalance?: number;
  /** Alias kept for readability in new code — same value as above. */
  pageAllowance?: number;
  /** Processing credits granted by the current subscription. */
  subscriptionCredits?: number;
  /** Total processing credits granted when the subscription activated. */
  subscriptionCreditsTotal?: number;
  /** Remaining per-use purchases for the five Exclusive Intelligence tools. */
  exclusiveUses?: Record<string, number>;
  subscriptionStatus?: SubscriptionStatusType;
  subscriptionActivatedAt?: string;
  subscriptionExpiresAt?: string;
  subscriptionAutoRenew?: boolean;
  preferredCurrency: string;
  latestPaymentId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProcessingJob {
  id: string;
  userId: string;
  toolId: string;
  toolName: string;
  fileName: string;
  originalSize: number;
  outputSize: number;
  status: 'completed' | 'failed';
  summary: string;
  createdAt?: unknown;
}

export interface RepairPassportRecord {
  id: string;
  userId: string;
  reportId: string;
  fileName: string;
  pageCount: number;
  integrityScore: number;
  scoreExplanation: string;
  detectedIssuesCount: number;
  verifiedFixesCount: number;
  unresolvedCount: number;
  summary: string;
  createdAt?: unknown;
}

export interface LayoutMemoryProfile {
  id: string;
  userId: string;
  name: string;
  fileName: string;
  pageCount: number;
  pageDimensions: string;
  fonts: string[];
  headings: string[];
  tableCount: number;
  marginsSummary: string;
  createdAt?: unknown;
}

export interface ReviewItem {
  id: string;
  displayName: string;
  rating: number;
  title: string;
  comment: string;
  toolName: string;
  publicConsent: boolean;
  status: 'pending' | 'approved' | 'rejected';
  adminResponse: string;
  createdAt?: unknown;
}

export interface CustomerRequestItem {
  requestId: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  country: string;
  category:
    | 'Custom PDF requirement'
    | 'Document repair request'
    | 'Technical support'
    | 'Feature suggestion'
    | 'Business enquiry'
    | 'Payment issue'
    | 'Refund request'
    | 'General question';
  subject: string;
  requirement: string;
  relatedTool: string;
  priority: 'Low' | 'Normal' | 'High' | 'Urgent';
  attachmentName: string;
  status: 'New' | 'Under Review' | 'In Progress' | 'Waiting for Customer' | 'Completed' | 'Rejected';
  adminNotes: string;
  excelSynced: boolean;
  emailSent: boolean;
  syncDetails: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HumanReviewOrder {
  orderId: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  fileName: string;
  instructions: string;
  priceInr?: number;
  priceUsd: number;
  currency: string;
  displayAmount: string;
  paymentStatus: 'Pending' | 'Confirmed';
  reviewStatus: 'Submitted' | 'Assigned' | 'In Review' | 'Completed';
  adminNotes: string;
  completedSummary: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PaymentItemType =
  | 'simple_repair'
  | 'advanced_repair'
  | 'document_dna_passport'
  | 'human_review'
  | 'document_rescue'
  | 'privacy_radar'
  | 'layout_memory'
  | 'trust_checker'
  | 'signature_checker'
  | 'business_plan'
  | 'pay_as_you_go'
  | 'business_monthly'
  | 'business_yearly';

export type PaymentStatusType = 'Pending' | 'Confirmed' | 'Failed' | 'Cancelled' | 'Refunded';

export interface PaymentRecord {
  id: string;
  userId: string;
  itemType: PaymentItemType;
  itemName: string;
  amountUsd: number;
  amountInr?: number;
  creditsGranted?: number;
  /** Pages granted by a Pay-as-you-go purchase. */
  pagesGranted?: number;
  /** Exclusive Intelligence tool uses granted by this payment. */
  exclusiveUsesGranted?: number;
  validityLabel?: string;
  verificationSignature?: string;
  currency: string;
  displayAmount: string;
  status: PaymentStatusType;
  checkoutId?: string;
  failureReason?: string;
  createdAt?: unknown;
}

/** One line in the credit / page transaction ledger. */
export interface CreditTransaction {
  id: string;
  userId: string;
  toolId: string;
  toolName: string;
  /** Which balance was charged. */
  source: 'free' | 'subscription' | 'page_allowance' | 'exclusive' | 'admin' | 'none';
  /** Credits charged (0 for page-based or free operations). */
  creditsCharged: number;
  /** Input pages charged (0 for credit-based operations). */
  pagesCharged: number;
  /** Human-readable reason, e.g. "Standard level · 2 credits". */
  reason: string;
  status: 'charged' | 'skipped_failed' | 'skipped_admin' | 'skipped_subscription' | 'skipped_included';
  jobId?: string;
  createdAt?: unknown;
}

/** A published or draft article in the DociPDF Journal (Firestore `blog_posts`). */
export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  /** Rich HTML, sanitized on write and again on render. */
  contentHtml: string;
  /** Plain-text version used for reading time and search. */
  contentText: string;
  coverImageUrl: string;
  coverImageAlt: string;
  category: string;
  tags: string[];
  authorName: string;
  authorRole: string;
  status: 'draft' | 'published';
  seoTitle: string;
  metaDescription: string;
  canonicalUrl: string;
  ogImageUrl: string;
  readingMinutes: number;
  publishedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminAuditLog {
  id: string;
  adminUid: string;
  adminEmail: string;
  action: string;
  targetType: 'user' | 'payment' | 'request' | 'review' | 'human_review' | 'settings' | 'blog';
  targetId: string;
  details: string;
  createdAt?: unknown;
}

export interface PricingOverrides {
  /** ₹ per page for Pay-as-you-go. */
  paygPagePrice: number;
  /** Admin-configurable minimum page quantity for one Pay-as-you-go purchase. */
  paygMinPages: number;
  /** Admin-configurable maximum page quantity for one Pay-as-you-go purchase. */
  paygMaxPages: number;
  /** Monthly plan price (INR). */
  businessMonthlyPrice: number;
  /** Annual plan price (INR). */
  businessYearlyPrice: number;
  monthlyCredits: number;
  annualCredits: number;
  /** Free Starter welcome credits. */
  freeCredits: number;
  /** Credit cost per processing level. */
  creditLevelCosts: { basic: number; standard: number; advanced: number; intensive: number };
  /** Per-use price for each Exclusive Intelligence tool (INR). */
  exclusivePrices: Record<string, number>;
  /** Price for each add-on service (INR). */
  addonPrices: Record<string, number>;
  /** When false, Monthly is not restricted from the advanced tool groups. */
  monthlyRestrictionEnabled: boolean;
}

export interface PlatformConfigSettings {
  freeStarterCredits: number;
  standardMaxFileSizeMb: number;
  businessMaxFileSizeMb: number;
  monthlyValidityDays: number;
  yearlyValidityDays: number;
  maintenanceNotice: string;
  /** Admin-managed pricing & access overrides (optional; falls back to catalog defaults). */
  pricing?: PricingOverrides;
  updatedAt?: unknown;
}

export interface PdfPageInspection {
  pageNumber: number;
  widthPt: number;
  heightPt: number;
  rotation: number;
  orientation: 'Portrait' | 'Landscape' | 'Square';
  charCount: number;
  wordCount: number;
  isBlank: boolean;
  text: string;
  previewDataUrl?: string;
  imageCountEstimate: number;
}

export interface PdfInspectionResult {
  fileName: string;
  fileSize: number;
  pageCount: number;
  fonts: string[];
  pages: PdfPageInspection[];
  blankPages: number[];
  duplicatePages: number[];
  unusualDimensionPages: number[];
  orientationMismatchPages: number[];
  metadata: Record<string, string>;
  formFieldNames: string[];
  hasBookmarks: boolean;
  integrityScore: number;
  structuralIssues: string[];
  headings: string[];
  tableHintsCount: number;
  dimensionsSummary: string;
}

export interface PrivacyFinding {
  id: string;
  category: 'Email' | 'Phone' | 'Identification' | 'Financial' | 'Name' | 'Address';
  value: string;
  pageNumber: number;
  source: 'pattern' | 'ai';
}

export interface DocumentVersionSnapshot {
  versionId: string;
  label: string;
  timestamp: string;
  fileName: string;
  bytes: Uint8Array;
  pageCount: number;
  integrityScore: number;
  previewDataUrls: string[];
  extractedText: string;
}
