// What the member typed on the sign-up form, held while they answer the onboarding pages.
// The account is only created when they tap Finish, so Back on the first page can return to the form.
// Kept in memory only (never saved to storage or put in a route), so the password doesn't linger.
export interface PendingSignUp {
  username: string;
  email: string;
  password: string;
}

let pending: PendingSignUp | null = null;

export function setPendingSignUp(details: PendingSignUp) {
  pending = details;
}

export function getPendingSignUp(): PendingSignUp | null {
  return pending;
}

export function clearPendingSignUp() {
  pending = null;
}
