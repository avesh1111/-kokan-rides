import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
initializeApp();
const db = getFirestore();

/** Server-side access check: only approved, non-suspended drivers may go online. */
export const getMyDriverAccess = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in required.');
  const snap = await db.collection('drivers').doc(request.auth.uid).get();
  if (!snap.exists) return { registered: false, approved: false, canGoOnline: false };
  const data = snap.data()!;
  const approved = data.approvalStatus === 'approved' && data.isSuspended !== true;
  return { registered: true, approved, canGoOnline: approved };
});

/** Creates a request record only. Dispatch and authoritative fare quote are separate server workflows. */
export const createRideRequest = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in required.');
  const { pickup, dropoff, category } = request.data ?? {};
  const allowed = ['bike', 'auto', 'e_rickshaw', 'car', 'taxi'];
  if (!pickup || !dropoff || !allowed.includes(category)) {
    throw new HttpsError('invalid-argument', 'Valid pickup, dropoff and ride category are required.');
  }
  const ref = await db.collection('rideRequests').add({
    customerId: request.auth.uid, pickup, dropoff, category,
    status: 'requested', paymentStatus: 'pending',
    createdAt: FieldValue.serverTimestamp(),
  });
  return { rideRequestId: ref.id, status: 'requested' };
});
