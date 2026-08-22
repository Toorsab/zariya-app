// Single source of truth for booking status strings.
// Before this file existed, the same "which statuses count as active /
// cancellable / trackable" logic was hardcoded independently in several
// files (CustomerHomeScreen, WorkerHomeScreen, CancelBookingModal,
// DeclineReasonModal) with silently drifting definitions. One of those
// copies (CustomerHomeScreen) referenced a constant that was never even
// defined, crashing the customer home screen in production (Sentry
// REACT-NATIVE-G). Import from here instead of re-typing status arrays.

export const BOOKING_STATUS = {
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  ON_THE_WAY: 'on_the_way',
  ARRIVED: 'arrived',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  UNMATCHED: 'unmatched', // batch-matching cron exhausted every candidate worker
};

// A booking the customer still considers "in flight" — not yet completed,
// cancelled, or unmatched. Used to decide whether to show the tracking
// card on CustomerHomeScreen.
export const ACTIVE_BOOKING_STATUSES = [
  BOOKING_STATUS.PENDING,
  BOOKING_STATUS.ACCEPTED,
  BOOKING_STATUS.ON_THE_WAY,
  BOOKING_STATUS.ARRIVED,
  BOOKING_STATUS.IN_PROGRESS,
];

// Subset of ACTIVE_BOOKING_STATUSES relevant once a worker is assigned —
// used by WorkerHomeScreen to decide when to keep pushing live location.
// Pending is excluded: no worker is assigned yet, so there's nothing to track.
export const WORKER_TRACKING_STATUSES = ACTIVE_BOOKING_STATUSES.filter(
  (status) => status !== BOOKING_STATUS.PENDING
);

// Statuses a customer is still allowed to cancel/decline from. Kept as its
// own export (rather than reusing ACTIVE_BOOKING_STATUSES) because this is
// a narrower, deliberately-scoped business rule, not just "still active" —
// e.g. if on_the_way bookings become cancellable later, that's a decision
// for this list specifically, not a side effect of widening ACTIVE_BOOKING_STATUSES.
export const CANCELLABLE_STATUSES = [
  BOOKING_STATUS.PENDING,
  BOOKING_STATUS.ACCEPTED,
];

// Statuses a WORKER is allowed to cancel an already-accepted job from —
// real-world operational risks (a genuine emergency, the address turning
// out to be wrong/unreachable, vehicle trouble, etc.) don't stop happening
// just because the worker already tapped Accept. Deliberately narrower
// than CANCELLABLE_STATUSES (which is the customer's own list, and starts
// from 'pending' — a worker can't cancel a job they haven't been assigned
// yet, that's what declining an offer is for): scoped to 'accepted' and
// 'on_the_way' only. Once a worker has reached 'arrived'/'in_progress' the
// job is already physically underway — backing out at that point is a
// dispute/support matter, not a self-serve cancel, so those statuses are
// deliberately excluded here.
export const WORKER_CANCELLABLE_STATUSES = [
  BOOKING_STATUS.ACCEPTED,
  BOOKING_STATUS.ON_THE_WAY,
];

// Drives the single rotating primary CTA on an active job (WorkerActiveJobScreen,
// previously WorkerHomeScreen/WorkerJobCard) — what the NEXT status is, what
// the button should say, and what it should look like. Only reaches
// "Job Complete" once the booking is already `in_progress`, i.e. after
// arrival and after the worker has tapped "Start Job" — the completion CTA
// is not shown at any earlier status.
export function getNextStatusMeta(colors, status) {
  const map = {
    [BOOKING_STATUS.ACCEPTED]: {
      next: BOOKING_STATUS.ON_THE_WAY,
      label: 'On My Way',
      icon: 'navigation',
      color: colors.semantic.warning,
      bg: colors.semantic.warningLight
    },
    [BOOKING_STATUS.ON_THE_WAY]: {
      next: BOOKING_STATUS.ARRIVED,
      label: 'Arrived',
      icon: 'map-pin',
      color: colors.semantic.purple,
      bg: colors.semantic.purpleLight
    },
    [BOOKING_STATUS.ARRIVED]: {
      next: BOOKING_STATUS.IN_PROGRESS,
      label: 'Start Job',
      icon: 'tool',
      color: colors.semantic.info,
      bg: colors.semantic.infoLight
    },
    [BOOKING_STATUS.IN_PROGRESS]: {
      next: BOOKING_STATUS.COMPLETED,
      label: 'Job Complete',
      icon: 'check-circle',
      color: colors.semantic.success,
      bg: colors.semantic.successLight
    }
  };
  return map[status] || null;
}
