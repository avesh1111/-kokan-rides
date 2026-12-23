import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";

initializeApp();
const db = getFirestore();

function requireAdmin(request: Parameters<Parameters<typeof onCall>[0]>[0]) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  if (request.auth.token.admin !== true) {
    throw new HttpsError("permission-denied", "Administrator permission is required.");
  }
  return request.auth.uid;
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > 120) {
    throw new HttpsError("invalid-argument", `Invalid ${field}.`);
  }
  return value.trim();
}

const allowedCategories = ["bike", "auto", "e_rickshaw", "car", "taxi"] as const;
type RideCategory = typeof allowedCategories[number];

export const setDriverApproval = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const driverUid = requiredString(request.data?.driverUid, "driverUid");
  const decision = request.data?.decision;
  if (decision !== "approved" && decision !== "rejected" && decision !== "pending") {
    throw new HttpsError("invalid-argument", "Invalid approval decision.");
  }
  const reason = typeof request.data?.reason === "string" ? request.data.reason.trim().slice(0, 500) : "";
  const driverRef = db.collection("driverApplications").doc(driverUid);
  const userRef = db.collection("users").doc(driverUid);
  const auditRef = db.collection("adminAuditLogs").doc();

  await db.runTransaction(async (tx) => {
    const driverSnap = await tx.get(driverRef);
    if (!driverSnap.exists) throw new HttpsError("not-found", "Driver application was not found.");
    tx.set(driverRef, {
      reviewStatus: decision,
      reviewReason: reason,
      reviewedBy: adminUid,
      reviewedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    tx.set(userRef, {
      driverApprovalStatus: decision,
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    tx.create(auditRef, {
      actorUid: adminUid,
      action: "driver_approval_changed",
      targetUid: driverUid,
      decision,
      reason,
      createdAt: FieldValue.serverTimestamp()
    });
  });
  return { ok: true, driverUid, decision };
});

export const publishFareConfig = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const category = request.data?.category as RideCategory;
  if (!allowedCategories.includes(category)) {
    throw new HttpsError("invalid-argument", "Unsupported ride category.");
  }
  const fields = ["baseFare", "perKm", "perMinute", "minimumFare", "commissionPercent"] as const;
  const values: Record<string, number> = {};
  for (const field of fields) {
    const value = request.data?.[field];
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100000) {
      throw new HttpsError("invalid-argument", `Invalid ${field}.`);
    }
    values[field] = value;
  }
  if (values.commissionPercent > 100) {
    throw new HttpsError("invalid-argument", "Commission cannot exceed 100 percent.");
  }
  const configRef = db.collection("fareConfigs").doc();
  const auditRef = db.collection("adminAuditLogs").doc();
  await db.runTransaction(async (tx) => {
    tx.create(configRef, {
      category,
      ...values,
      currency: "INR",
      status: "published",
      createdBy: adminUid,
      createdAt: FieldValue.serverTimestamp()
    });
    tx.create(auditRef, {
      actorUid: adminUid,
      action: "fare_config_published",
      targetId: configRef.id,
      category,
      values,
      createdAt: FieldValue.serverTimestamp()
    });
  });
  return { ok: true, configId: configRef.id, category };
});

// Bootstrap helper: callable only by an already-authorized project owner.
// Do not expose this function to the public app. Remove it after the first
// admin claim has been assigned, or replace it with a controlled IAM process.
export const grantAdminClaim = onCall(async (request) => {
  if (!request.auth || request.auth.token.projectOwner !== true) {
    throw new HttpsError("permission-denied", "Project-owner claim is required.");
  }
  const targetUid = requiredString(request.data?.targetUid, "targetUid");
  const user = await getAuth().getUser(targetUid);
  await getAuth().setCustomUserClaims(targetUid, { ...user.customClaims, admin: true });
  await db.collection("adminAuditLogs").add({
    actorUid: request.auth.uid,
    action: "admin_claim_granted",
    targetUid,
    createdAt: FieldValue.serverTimestamp()
  });
  return { ok: true, targetUid };
});
