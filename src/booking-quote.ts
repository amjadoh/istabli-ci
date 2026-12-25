export type BookingQuote = { expectedPrice: number; expectedPolicy: string };

export function confirmedBookingQuote(accepted: BookingQuote | null, current: BookingQuote) {
  return accepted && accepted.expectedPrice === current.expectedPrice && accepted.expectedPolicy === current.expectedPolicy
    ? accepted : null;
}
