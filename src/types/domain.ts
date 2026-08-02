// Domain types — single source of truth for all Supabase table shapes
// These mirror the actual database schema and are used across providers, screens, and hooks

// ============================================================
// PROFILES (workers & customers)
// ============================================================
export type UserRole = 'customer' | 'worker' | 'admin';
export type AuthProviderType = 'phone' | 'email' | 'google' | 'facebook';
export type VerificationStatus = 'not_started' | 'pending' | 'approved' | 'rejected';

export interface WorkingHours {
  morning: boolean;
  afternoon: boolean;
  evening: boolean;
}

export interface Course {
  id: string;
  title: string;
  completed_at: string;
}

export interface Profile {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  role: UserRole;
  service_type: string | null;
  age: number | null;
  city: string | null;
  cnic: string | null;
  cnic_front_url: string | null;
  cnic_back_url: string | null;
  selfie_url: string | null;
  is_available: boolean;
  is_verified: boolean;
  verification_status: VerificationStatus;
  auto_assign_enabled: boolean;
  show_phone: boolean;
  auth_provider: AuthProviderType;
  push_token: string | null;
  working_hours: WorkingHours;
  bio: string | null;
  experience: string | null;
  skills: string[];
  courses: Course[];
  profile_photo_url: string | null;
  last_lat: number | null;
  last_lng: number | null;
  location_updated_at: string | null;
  avg_rating: number | null;
  is_admin: boolean;
  is_suspended: boolean;
  created_at: string;
  updated_at: string;
}

// Partial for updates
export type PartialProfile = Partial<Profile>;

// Profile creation data (used by createProfileStep)
export interface CreateProfileData {
  id: string;
  name?: string;
  phone?: string;
  email?: string;
  role?: UserRole;
  service_type?: string;
  age?: number;
  city?: string;
  cnic?: string;
  cnic_front_url?: string;
  cnic_back_url?: string;
  selfie_url?: string;
}

// ============================================================
// SERVICES & SUB-SERVICES
// ============================================================
export interface Service {
  id: string;
  service_type: string;
  display_name: string;
  icon: string;
  description: string | null;
  color_hex: string;
  accent_hex: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export interface SubService {
  id: string;
  name: string;
  price: number;
  description: string | null;
  service_type: string;
  is_active: boolean;
  sort_order: number;
  is_general_visit: boolean;
  created_at: string;
}

// ============================================================
// BOOKINGS
// ============================================================
// BUG FIX: this type was stale — it had 'offered', 'expired', 'rejected',
// 'worker_cancelled', 'customer_cancelled' which don't exist on the
// `bookings` table, and was missing 'on_the_way', 'arrived', 'unmatched'
// which do. Source of truth: validate_booking_status_transition() in
// 20260718_booking_status_transition_trigger.sql (the enforced sequence)
// plus 'unmatched' from progress_booking_offer_batches(). Note: 'offered'/
// 'expired'/'rejected' are booking_offers.status values, not bookings.status
// — easy to conflate since both tables have a `status` column.
export type BookingStatus =
  | 'pending'
  | 'accepted'
  | 'on_the_way'
  | 'arrived'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'unmatched';

export interface Booking {
  id: string;
  customer_id: string;
  worker_id: string | null;
  preferred_worker_id: string | null;
  service_type: string;
  address: string;
  address_lat: number | null;
  address_lng: number | null;
  description: string;
  sub_service_id: string | null;
  sub_service_name: string | null;
  sub_service_ids: string[];
  price: number;
  commission_percent: number;
  commission_amount: number;
  worker_earning: number;
  status: BookingStatus;
  scheduled_date: string | null; // ISO date string 'YYYY-MM-DD'
  scheduled_time_slot: 'morning' | 'afternoon' | 'evening' | null;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  customer_rated: boolean;
  worker_rated: boolean;
}

// Booking insert data
export interface CreateBookingData {
  customer_id: string;
  worker_id: null;
  preferred_worker_id: string | null;
  service_type: string;
  address: string;
  address_lat: number | null;
  address_lng: number | null;
  description: string;
  sub_service_id: string;
  sub_service_name: string;
  sub_service_ids: string[];
  price: number;
  commission_percent: number;
  commission_amount: number;
  worker_earning: number;
  status: 'pending';
  scheduled_date: string | null;
  scheduled_time_slot: 'morning' | 'afternoon' | 'evening' | null;
}

// ============================================================
// BOOKING OFFERS
// ============================================================
export interface BookingOffer {
  id: string;
  booking_id: string;
  worker_id: string;
  status: 'pending' | 'accepted' | 'rejected' | 'expired';
  offered_at: string;
  expires_at: string;
  responded_at: string | null;
}

// ============================================================
// CHAT / MESSAGES
// ============================================================
export interface Message {
  id: string;
  booking_id: string;
  sender_id: string;
  content: string;
  message_type: 'text' | 'image' | 'voice' | 'location';
  media_url: string | null;
  is_read: boolean;
  created_at: string;
}

// ============================================================
// REVIEWS / RATINGS
// ============================================================
export interface Review {
  id: string;
  booking_id: string;
  reviewer_id: string;
  reviewee_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
}

// ============================================================
// PLATFORM SETTINGS
// ============================================================
export interface PlatformSettings {
  min_job_value: number;
  commission_percent: number;
  slot_start_hour: number;
  queue_threshold_ms: number;
  // ... other settings
}

// ============================================================
// RPC RETURN TYPES
// ============================================================
export interface GetMyProfileResult extends Profile {}

export interface GetEmailByPhoneResult {
  email: string;
}

// ============================================================
// NAVIGATION PARAMS (for type-safe navigation)
// ============================================================
export interface AuthStackParams {
  Login: undefined;
  PhoneEntry: undefined;
  PhoneOtp: { phone: string; flow: 'login' | 'signup' };
  RoleSelection: { userId: string; phone: string | null; email: string; name: string; isNewUser: boolean };
  ServiceSelection: { userId: string; phone: string | null; email: string; name: string; isNewUser: boolean };
  NameScreen: { userId: string; phone: string | null; email: string; serviceType: string; isNewUser: boolean };
  AgeScreen: { userId: string; phone: string | null; email: string; serviceType: string; name: string; isNewUser: boolean };
  CitySelection: { userId: string; phone: string | null; email: string; serviceType: string; name: string; age: number; isNewUser: boolean; role?: 'customer' | 'worker' };
  CnicScreen: { userId: string; phone: string | null; email: string; serviceType: string; name: string; age: number; city: string; isNewUser: boolean };
  CompleteProfileCustomer: { userId: string; phone: string | null; email: string; name: string; city: string; isNewUser: boolean };
  CompleteProfile: { userId: string; name: string; email: string; city: string; role: 'customer' | 'worker'; serviceType?: string; provider: 'google' | 'facebook' | 'email' };
  VerifyOtp: { email: string; flow: 'signup' | 'login' };
}

export interface CustomerStackParams {
  Home: undefined;
  Bookings: undefined;
  Profile: undefined;
  WorkerSelection: { serviceType: string };
  WorkerPublicProfile: { workerId: string; serviceType: string };
  Booking: { worker: Profile; serviceType: string; preSelectedSubServices?: SubService[]; startAtStep?: number };
  Rating: { bookingId: string; workerId: string };
  Chat: { bookingId: string; workerId: string; workerName: string };
}

export interface WorkerStackParams {
  WorkerTabs: undefined;
  Verification: undefined;
  Chat: { bookingId: string; customerId: string; customerName: string };
  WorkerNavigationMap: { bookingId: string; customerLat: number; customerLng: number; customerAddress: string; customerName: string };
}

export interface WorkerTabParams {
  Requests: undefined;
  History: undefined;
  Profile: undefined;
}

// ============================================================
// UTILITY TYPES
// ============================================================
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

export type Nullable<T> = T | null;
export type Optional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

// ============================================================
// ANALYTICS / EVENT TYPES
// ============================================================
export interface AnalyticsEvent {
  event: string;
  properties?: Record<string, any>;
  timestamp?: number;
}