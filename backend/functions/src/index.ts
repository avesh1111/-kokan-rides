import { createHash, randomInt } from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore, type Transaction } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { getMessaging } from "firebase-admin/messaging";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { onSchedule } from "firebase-functions/v2/scheduler";

initializeApp();
const db = getFirestore();
const googleMapsServerKey = defineSecret("GOOGLE_MAPS_SERVER_KEY");

function requireAdmin(request: Parameters<Parameters<typeof onCall>[0]>[0]) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  if (request.auth.token.admin !== true) {
    throw new HttpsError("permission-denied", "Administrator permission is required.");
  }
  return request.auth.uid;
}


async function sendUserPush(uid: string, title: string, body: string, data: Record<string, string>) {
  try {
    const tokens = await db.collection("users").doc(uid).collection("deviceTokens").get();
    const values = tokens.docs.map((doc) => doc.get("token")).filter((token): token is string => typeof token === "string" && token.length > 20);
    if (values.length === 0) return { sent: 0 };
    const response = await getMessaging().sendEachForMulticast({
      tokens: values,
      notification: { title, body },
      data,
      android: { priority: "high", notification: { channelId: "kokan_rides_updates" } },
      apns: { payload: { aps: { sound: "default" } } }
    });
    const invalid = response.responses.flatMap((result, index) =>
      !result.success && (result.error?.code === "messaging/registration-token-not-registered" || result.error?.code === "messaging/invalid-registration-token")
        ? [tokens.docs[index].ref] : []);
    if (invalid.length) await Promise.all(invalid.map((ref) => ref.delete()));
    return { sent: response.successCount };
  } catch (error) {
    console.error("Push delivery failed", error);
    return { sent: 0 };
  }
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > 120) {
    throw new HttpsError("invalid-argument", `Invalid ${field}.`);
  }
  return value.trim();
}

const allowedCategories = ["bike", "auto", "eco"] as const;
type RideCategory = typeof allowedCategories[number];
const allowedEcoSubtypes = [
  "electric_rickshaw",
  "electric_auto",
  "electric_car",
  "other_electric_passenger_vehicle"
] as const;


/**
 * Confirms that each submitted private object exists and its Storage metadata
 * matches the app's upload contract. This does not prove document authenticity
 * or inspect the underlying file bytes.
 */
async function verifyDriverDocumentObjects(
  driverUid: string,
  paths: Record<string, string>
): Promise<void> {
  const expected = ["aadhaar", "drivingLicense", "vehicleRc", "vehiclePhoto", "profilePhoto"] as const;
  const bucket = getStorage().bucket();

  await Promise.all(expected.map(async (key) => {
    const path = paths[key];
    const prefix = `driverDocuments/${driverUid}/`;
    const fileName = path.startsWith(prefix) ? path.slice(prefix.length) : "";
    const expectedPrefix = `${key}_`;

    if (!fileName.startsWith(expectedPrefix) ||
        !/^[A-Za-z0-9._-]{1,180}$/.test(fileName.slice(expectedPrefix.length))) {
      throw new HttpsError("invalid-argument", `Invalid ${key} document path.`);
    }

    try {
      const [metadata] = await bucket.file(path).getMetadata();
      const size = Number(metadata.size);
      const contentType = (metadata.contentType ?? "").toLowerCase();
      const allowedTypes = key === "vehiclePhoto" || key === "profilePhoto"
        ? ["image/jpeg", "image/png"]
        : ["application/pdf", "image/jpeg", "image/png"];

      if (metadata.name !== path || !Number.isFinite(size) || size <= 0 ||
          size > 8 * 1024 * 1024 || !allowedTypes.includes(contentType)) {
        throw new HttpsError(
          "failed-precondition",
          "A required document has invalid file metadata. Please upload it again."
        );
      }
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      throw new HttpsError(
        "failed-precondition",
        "A required document is missing or unreadable. Please upload all four documents again."
      );
    }
  }));
}


/**
 * Creates or resubmits the signed-in driver's application.
 * Document files must be uploaded separately to private Storage paths; this
 * callable accepts only their expected object paths, never public URLs or
 * client-supplied review/approval state.
 */
export const submitDriverApplication = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const driverUid = request.auth.uid;
  const driverName = requiredString(request.data?.driverName, "driverName");
  const vehicleNumber = requiredString(request.data?.vehicleNumber, "vehicleNumber").toUpperCase();
  const vehicleModel = requiredString(request.data?.vehicleModel, "vehicleModel");
  const category = request.data?.category as RideCategory;
  if (!allowedCategories.includes(category)) {
    throw new HttpsError("invalid-argument", "Unsupported vehicle category. Choose Bike, Auto or Eco.");
  }
  const vehicleSubtype = category === "eco"
    ? request.data?.vehicleSubtype
    : null;
  if (category === "eco" &&
      (typeof vehicleSubtype !== "string" ||
       !allowedEcoSubtypes.includes(vehicleSubtype as typeof allowedEcoSubtypes[number]))) {
    throw new HttpsError("invalid-argument", "Select a supported electric passenger vehicle type.");
  }
  const documents = request.data?.documents;
  const documentKeys = ["aadhaar", "drivingLicense", "vehicleRc", "vehiclePhoto", "profilePhoto"] as const;
  if (!documents || typeof documents !== "object" || Array.isArray(documents)) {
    throw new HttpsError("invalid-argument", "Document paths are required.");
  }
  const documentPaths: Record<string, string> = {};
  for (const key of documentKeys) {
    const path = documents[key];
    if (typeof path !== "string" || !path.startsWith(`driverDocuments/${driverUid}/`) ||
        path.includes("..") || path.includes("\\") || path.length > 300) {
      throw new HttpsError("invalid-argument", `Invalid ${key} document path.`);
    }
    documentPaths[key] = path;
  }

  await verifyDriverDocumentObjects(driverUid, documentPaths);

  const appRef = db.collection("driverApplications").doc(driverUid);
  const userRef = db.collection("users").doc(driverUid);
  await db.runTransaction(async (tx) => {
    const existing = await tx.get(appRef);
    if (existing.exists && existing.get("reviewStatus") === "approved") {
      throw new HttpsError("failed-precondition", "An approved driver must contact support to change verified details.");
    }
    tx.set(appRef, {
      uid: driverUid,
      driverName,
      phoneNumber: request.auth?.token.phone_number ?? null,
      vehicleNumber,
      vehicleModel,
      category,
      vehicleSubtype,
      documents: documentPaths,
      documentsUploadedAndMetadataChecked: true,
      documentsCheckedAt: FieldValue.serverTimestamp(),
      reviewStatus: "pending",
      submittedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    tx.set(userRef, {
      role: "driver",
      driverApprovalStatus: "pending",
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
  });
  return { ok: true, reviewStatus: "pending" };
});

export const listPendingDriverApplications = onCall(async (request) => {
  requireAdmin(request);
  const snapshot = await db.collection("driverApplications")
    .where("reviewStatus", "==", "pending")
    .orderBy("submittedAt", "asc")
    .limit(100)
    .get();
  return {
    applications: snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        name: typeof data.driverName === "string" ? data.driverName : "Unknown driver",
        phone: typeof data.phoneNumber === "string" ? data.phoneNumber : "",
        category: typeof data.category === "string" ? data.category : "",
        vehicleSubtype: typeof data.vehicleSubtype === "string" ? data.vehicleSubtype : null,
        vehicle: typeof data.vehicleNumber === "string" ? data.vehicleNumber : "",
        vehicleModel: typeof data.vehicleModel === "string" ? data.vehicleModel : "",
        submittedAt: data.submittedAt?.toMillis?.() ?? null
      };
    })
  };
});

export const getDriverDocumentReviewLinks = onCall(async (request) => {
  requireAdmin(request);
  const driverUid = requiredString(request.data?.driverUid, "driverUid");
  const application = await db.collection("driverApplications").doc(driverUid).get();
  if (!application.exists) throw new HttpsError("not-found", "Driver application was not found.");
  if (application.get("reviewStatus") !== "pending") {
    throw new HttpsError("failed-precondition", "Only pending applications can be opened for document review.");
  }

  const documents = application.get("documents") as Record<string, unknown> | undefined;
  const keys = ["aadhaar", "drivingLicense", "vehicleRc", "vehiclePhoto", "profilePhoto"] as const;
  if (!documents || typeof documents !== "object") {
    throw new HttpsError("failed-precondition", "Driver documents are unavailable.");
  }

  const bucket = getStorage().bucket();
  const expiresAt = Date.now() + 5 * 60 * 1000;
  const links: Record<string, { url: string; contentType: string }> = {};
  await Promise.all(keys.map(async (key) => {
    const objectPath = documents[key];
    const prefix = `driverDocuments/${driverUid}/`;
    if (typeof objectPath !== "string" || !objectPath.startsWith(prefix) ||
        objectPath.includes("..") || objectPath.includes("\\\\")) {
      throw new HttpsError("failed-precondition", "A stored document path is invalid.");
    }
    try {
      const file = bucket.file(objectPath);
      const [metadata] = await file.getMetadata();
      const contentType = (metadata.contentType ?? "").toLowerCase();
      const allowed = key === "vehiclePhoto" || key === "profilePhoto"
        ? ["image/jpeg", "image/png"]
        : ["application/pdf", "image/jpeg", "image/png"];
      const size = Number(metadata.size);
      if (metadata.name !== objectPath || !Number.isFinite(size) || size <= 0 ||
          size > 8 * 1024 * 1024 || !allowed.includes(contentType)) {
        throw new HttpsError("failed-precondition", "A document failed the metadata review checks.");
      }
      const [url] = await file.getSignedUrl({
        version: "v4",
        action: "read",
        expires: expiresAt,
        responseDisposition: "inline"
      });
      links[key] = { url, contentType };
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      throw new HttpsError("failed-precondition", "A required document is missing or cannot be opened.");
    }
  }));

  return { links, expiresAt };
});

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
      accountStatus: decision === "approved" ? "active" : "suspended",
      reviewReason: reason,
      reviewedBy: adminUid,
      reviewedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    tx.set(userRef, {
      driverApprovalStatus: decision,
      driverAccountStatus: decision === "approved" ? "active" : "suspended",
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

export const ensureCustomerProfile = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const uid = request.auth.uid;
  const phone = request.auth.token.phone_number;
  const userRef = db.collection("users").doc(uid);
  let profile;
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(userRef);
    const existingRole = snap.get("role");
    if (existingRole && existingRole !== "customer") {
      throw new HttpsError("permission-denied", "This account is registered for another platform role.");
    }
    const data = {
      role: "customer",
      phoneNumber: typeof phone === "string" ? phone : null,
      accountStatus: snap.exists ? (snap.get("accountStatus") ?? "active") : "active",
      createdAt: snap.exists ? snap.get("createdAt") ?? FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    };
    tx.set(userRef, data, { merge: true });
    profile = {
      uid,
      role: "customer",
      phoneNumber: data.phoneNumber,
      accountStatus: "active"
    };
  });
  return profile;
});

export const getDriverAccessStatus = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const uid = request.auth.uid;
  const [application, user] = await Promise.all([
    db.collection("driverApplications").doc(uid).get(),
    db.collection("users").doc(uid).get()
  ]);
  if (!application.exists) return { hasApplication: false, reviewStatus: "not_submitted", accountStatus: "inactive" };
  return {
    hasApplication: true,
    reviewStatus: application.get("reviewStatus") ?? "pending",
    accountStatus: application.get("accountStatus") ?? user.get("driverAccountStatus") ?? "active"
  };
});

export const setDriverAvailability = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const driverUid = request.auth.uid;
  const online = request.data?.online;
  if (typeof online !== "boolean") throw new HttpsError("invalid-argument", "Online must be true or false.");

  const driverRef = db.collection("driverApplications").doc(driverUid);
  const userRef = db.collection("users").doc(driverUid);
  const presenceRef = db.collection("driverPresence").doc(driverUid);
  const newSessionRef = db.collection("driverOnlineSessions").doc();
  const now = new Date();
  await db.runTransaction(async (tx) => {
    const [driverSnap, userSnap, presenceSnap] = await Promise.all([
      tx.get(driverRef), tx.get(userRef), tx.get(presenceRef)
    ]);
    const approved = driverSnap.exists && driverSnap.get("reviewStatus") === "approved";
    const active = driverSnap.exists && (driverSnap.get("accountStatus") ?? "active") === "active";
    const userApproved = userSnap.exists && userSnap.get("driverApprovalStatus") === "approved";
    const userActive = userSnap.exists && (userSnap.get("driverAccountStatus") ?? "active") === "active";
    if (online && (!approved || !active || !userApproved || !userActive)) {
      throw new HttpsError("permission-denied", "Only approved and active drivers can go online.");
    }
    if (!driverSnap.exists) throw new HttpsError("not-found", "Driver application was not found.");

    const currentSessionId = presenceSnap.get("activeSessionId") as string | undefined;
    const wasOnline = presenceSnap.get("online") === true;
    if (online && (!wasOnline || !currentSessionId)) {
      tx.create(newSessionRef, {
        driverUid, startedAt: now, endedAt: null, durationSeconds: null, status: "open",
        createdAt: now
      });
      tx.set(presenceRef, {
        uid: driverUid, online: true, status: "online",
        activeSessionId: newSessionRef.id, updatedAt: now
      }, { merge: true });
    } else if (!online && wasOnline && currentSessionId) {
      const sessionRef = db.collection("driverOnlineSessions").doc(currentSessionId);
      const sessionSnap = await tx.get(sessionRef);
      if (sessionSnap.exists && sessionSnap.get("status") === "open") {
        const startedAt = sessionSnap.get("startedAt")?.toMillis?.() ?? now.getTime();
        tx.update(sessionRef, {
          endedAt: now, durationSeconds: Math.max(0, Math.floor((now.getTime() - startedAt) / 1000)),
          status: "closed"
        });
      }
      tx.set(presenceRef, {
        uid: driverUid, online: false, status: "offline",
        activeSessionId: null, updatedAt: now
      }, { merge: true });
    } else {
      tx.set(presenceRef, {
        uid: driverUid, online, status: online ? "online" : "offline",
        updatedAt: now
      }, { merge: true });
    }
    tx.set(driverRef, { online, presenceUpdatedAt: now }, { merge: true });
  });
  return { ok: true, online };
});

export const getMyDriverAvailability = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const uid = request.auth.uid;
  const [driverSnap, presenceSnap] = await Promise.all([
    db.collection("driverApplications").doc(uid).get(),
    db.collection("driverPresence").doc(uid).get()
  ]);
  if (!driverSnap.exists) throw new HttpsError("not-found", "Driver application was not found.");
  const approved = driverSnap.get("reviewStatus") === "approved";
  const active = (driverSnap.get("accountStatus") ?? "active") === "active";
  const online = presenceSnap.get("online") === true && approved && active;
  return {
    ok: true,
    online,
    reviewStatus: driverSnap.get("reviewStatus") ?? "pending",
    accountStatus: driverSnap.get("accountStatus") ?? "active",
    updatedAt: asMillis(presenceSnap.get("updatedAt")) || null
  };
});

export const getMyDriverPerformance = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const uid = request.auth.uid;
  const [applicationSnap, presenceSnap, sessionsSnap, earningsSnap] = await Promise.all([
    db.collection("driverApplications").doc(uid).get(),
    db.collection("driverPresence").doc(uid).get(),
    db.collection("driverOnlineSessions").where("driverUid", "==", uid).limit(200).get(),
    db.collection("driverEarnings").where("driverUid", "==", uid).limit(200).get()
  ]);
  const now = Date.now();
  const cutoff = now - 30 * 24 * 60 * 60 * 1000;
  let onlineSeconds30d = 0;
  let sessionCount30d = 0;
  for (const doc of sessionsSnap.docs) {
    const d = doc.data();
    const start = asMillis(d.startedAt);
    if (start < cutoff || !start) continue;
    const seconds = typeof d.durationSeconds === "number" ? d.durationSeconds :
      (d.status === "open" ? Math.max(0, Math.floor((now - start) / 1000)) : 0);
    onlineSeconds30d += seconds;
    sessionCount30d++;
  }
  const earnings = earningsSnap.docs.map(doc => doc.data());
  const recorded = earnings.reduce((sum, d) => sum + (typeof d.driverGrossEarning === "number" ? d.driverGrossEarning : 0), 0);
  const paid = earnings.filter(d => d.payoutStatus === "paid")
    .reduce((sum, d) => sum + (typeof d.driverGrossEarning === "number" ? d.driverGrossEarning : 0), 0);
  const app = applicationSnap.data() ?? {};
  return {
    online: presenceSnap.get("online") === true,
    onlineSeconds30d, sessionCount30d,
    completedRidesRecorded: earnings.length,
    recordedEarnings: Math.round(recorded * 100) / 100,
    paidEarnings: Math.round(paid * 100) / 100,
    averageRating: typeof app.averageRating === "number" ? app.averageRating : null,
    ratingCount: typeof app.ratingCount === "number" ? app.ratingCount : 0,
    measurementNote: "Ride totals and earnings reflect completed rides with an earnings ledger record."
  };
});

export const listDriverPerformanceAdmin = onCall(async (request) => {
  requireAdmin(request);
  const [driversSnap, sessionsSnap, earningsSnap] = await Promise.all([
    db.collection("driverApplications").orderBy("updatedAt", "desc").limit(200).get(),
    db.collection("driverOnlineSessions").orderBy("startedAt", "desc").limit(1000).get(),
    db.collection("driverEarnings").orderBy("createdAt", "desc").limit(1000).get()
  ]);
  const now = Date.now();
  const cutoff = now - 30 * 24 * 60 * 60 * 1000;
  const rows = new Map<string, { onlineSeconds30d: number; sessions30d: number; completedRidesRecorded: number; recordedEarnings: number; paidEarnings: number; openSessionId: string | null }>();
  const rowFor = (uid: string) => {
    if (!rows.has(uid)) rows.set(uid, { onlineSeconds30d: 0, sessions30d: 0, completedRidesRecorded: 0, recordedEarnings: 0, paidEarnings: 0, openSessionId: null });
    return rows.get(uid)!;
  };
  for (const doc of sessionsSnap.docs) {
    const d = doc.data(); const uid = String(d.driverUid ?? ""); const start = asMillis(d.startedAt);
    if (!uid || start < cutoff || !start) continue;
    const seconds = typeof d.durationSeconds === "number" ? d.durationSeconds :
      (d.status === "open" ? Math.max(0, Math.floor((now - start) / 1000)) : 0);
    const row = rowFor(uid); row.onlineSeconds30d += seconds; row.sessions30d++; if (d.status === "open") row.openSessionId = doc.id;
  }
  for (const doc of earningsSnap.docs) {
    const d = doc.data(); const uid = String(d.driverUid ?? ""); if (!uid) continue;
    const row = rowFor(uid); row.completedRidesRecorded++;
    row.recordedEarnings += typeof d.driverGrossEarning === "number" ? d.driverGrossEarning : 0;
    if (d.payoutStatus === "paid") row.paidEarnings += typeof d.driverGrossEarning === "number" ? d.driverGrossEarning : 0;
  }
  return { drivers: driversSnap.docs.map(doc => {
    const d = doc.data(); const row = rowFor(doc.id);
    return {
      driverUid: doc.id, name: d.name ?? "Driver", phone: d.phoneNumber ?? "",
      online: d.online === true, reviewStatus: d.reviewStatus ?? "pending",
      onlineSeconds30d: row.onlineSeconds30d, sessions30d: row.sessions30d, openSessionId: row.openSessionId,
      completedRidesRecorded: row.completedRidesRecorded,
      recordedEarnings: Math.round(row.recordedEarnings * 100) / 100,
      paidEarnings: Math.round(row.paidEarnings * 100) / 100,
      averageRating: typeof d.averageRating === "number" ? d.averageRating : null,
      ratingCount: typeof d.ratingCount === "number" ? d.ratingCount : 0
    };
  }) };
});


export const closeStaleDriverOnlineSessions = onSchedule("every 15 minutes", async () => {
  const now = Date.now();
  const staleBefore = now - 12 * 60 * 60 * 1000;
  const stale = await db.collection("driverOnlineSessions")
    .where("status", "==", "open")
    .where("startedAt", "<=", new Date(staleBefore))
    .limit(200)
    .get();
  for (const session of stale.docs) {
    const driverUid = String(session.get("driverUid") ?? "");
    if (!driverUid) continue;
    const presenceRef = db.collection("driverPresence").doc(driverUid);
    const driverRef = db.collection("driverApplications").doc(driverUid);
    await db.runTransaction(async tx => {
      const [freshSession, presence] = await Promise.all([tx.get(session.ref), tx.get(presenceRef)]);
      if (!freshSession.exists || freshSession.get("status") !== "open") return;
      const startedAt = asMillis(freshSession.get("startedAt"));
      if (!startedAt || startedAt > staleBefore) return;
      const closedAt = new Date(staleBefore);
      tx.update(session.ref, {
        endedAt: closedAt,
        durationSeconds: Math.max(0, Math.floor((closedAt.getTime() - startedAt) / 1000)),
        status: "auto_closed_stale",
        closeReason: "No offline update received within 12 hours",
        autoClosedAt: new Date(now)
      });
      if (presence.get("activeSessionId") === session.id) {
        tx.set(presenceRef, { online: false, status: "offline", activeSessionId: null, updatedAt: new Date(now) }, { merge: true });
        tx.set(driverRef, { online: false, presenceUpdatedAt: new Date(now) }, { merge: true });
      }
    });
  }
});

export const listDriverAttendanceSessionsAdmin = onCall(async (request) => {
  requireAdmin(request);
  const snapshot = await db.collection("driverOnlineSessions").orderBy("startedAt", "desc").limit(300).get();
  return { sessions: snapshot.docs.map(doc => {
    const d = doc.data();
    return {
      id: doc.id, driverUid: d.driverUid ?? "", startedAt: asMillis(d.startedAt),
      endedAt: asMillis(d.endedAt), durationSeconds: typeof d.durationSeconds === "number" ? d.durationSeconds : null,
      status: d.status ?? "unknown", closeReason: d.closeReason ?? null,
      correctionNote: d.correctionNote ?? null
    };
  }) };
});

export const listDriverAttendanceAuditAdmin = onCall(async (request) => {
  requireAdmin(request);
  const snapshot = await db.collection("adminAuditLogs")
    .where("action", "==", "driver_attendance_corrected")
    .orderBy("createdAt", "desc").limit(100).get();
  return { corrections: snapshot.docs.map(doc => {
    const d = doc.data();
    return { id: doc.id, driverUid: d.driverUid ?? "", sessionId: d.sessionId ?? "",
      durationSeconds: d.durationSeconds ?? 0, note: d.note ?? "",
      actorUid: d.actorUid ?? "", createdAt: asMillis(d.createdAt) };
  }) };
});

export const correctDriverAttendanceAdmin = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const sessionId = requiredString(request.data?.sessionId, "sessionId");
  const durationSeconds = request.data?.durationSeconds;
  const note = requiredString(request.data?.note, "note");
  if (!Number.isInteger(durationSeconds) || durationSeconds < 0 || durationSeconds > 24 * 60 * 60) {
    throw new HttpsError("invalid-argument", "Duration must be between 0 and 24 hours in whole seconds.");
  }
  if (note.length < 8 || note.length > 1000) throw new HttpsError("invalid-argument", "Correction reason must be 8 to 1000 characters.");
  const sessionRef = db.collection("driverOnlineSessions").doc(sessionId);
  const auditRef = db.collection("adminAuditLogs").doc();
  await db.runTransaction(async tx => {
    const session = await tx.get(sessionRef);
    if (!session.exists) throw new HttpsError("not-found", "Attendance session not found.");
    const d = session.data()!;
    const startedAt = asMillis(d.startedAt);
    if (!startedAt) throw new HttpsError("failed-precondition", "Session start time is unavailable.");
    const endedAt = new Date(startedAt + durationSeconds * 1000);
    const presenceRef = db.collection("driverPresence").doc(String(d.driverUid));
    const presence = await tx.get(presenceRef);
    tx.update(sessionRef, {
      endedAt, durationSeconds, status: "admin_corrected",
      correctionNote: note, correctedBy: adminUid, correctedAt: FieldValue.serverTimestamp()
    });
    if (presence.get("activeSessionId") === sessionId) {
      tx.set(presenceRef, { online: false, status: "offline", activeSessionId: null, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      tx.set(db.collection("driverApplications").doc(String(d.driverUid)), { online: false, presenceUpdatedAt: FieldValue.serverTimestamp() }, { merge: true });
    }
    tx.create(auditRef, {
      actorUid: adminUid, action: "driver_attendance_corrected", sessionId,
      driverUid: d.driverUid, durationSeconds, note, createdAt: FieldValue.serverTimestamp()
    });
  });
  return { ok: true, sessionId, durationSeconds };
});



function asMillis(value: unknown): number {
  if (value && typeof value === "object" && "toMillis" in value &&
      typeof (value as { toMillis?: unknown }).toMillis === "function") {
    return (value as { toMillis: () => number }).toMillis();
  }
  return value instanceof Date ? value.getTime() : 0;
}

function hasScheduleConflict(candidate: Record<string, unknown>, existing: Record<string, unknown>): boolean {
  const candidateStart = asMillis(candidate.scheduledAt);
  const existingStart = asMillis(existing.scheduledAt);
  if (!candidateStart || !existingStart) return true;
  const bufferMs = 60 * 60 * 1000;
  const candidateDuration = Math.max(30 * 60 * 1000,
    typeof candidate.estimatedDurationSeconds === "number" ? candidate.estimatedDurationSeconds * 1000 : 60 * 60 * 1000);
  const existingDuration = Math.max(30 * 60 * 1000,
    typeof existing.estimatedDurationSeconds === "number" ? existing.estimatedDurationSeconds * 1000 : 60 * 60 * 1000);
  return candidateStart < existingStart + existingDuration + bufferMs &&
    existingStart < candidateStart + candidateDuration + bufferMs;
}

async function assertDriverHasNoScheduleConflict(
  tx: Transaction,
  driverUid: string,
  candidateRideId: string,
  candidate: Record<string, unknown>
) {
  const assigned = await tx.get(db.collection("rides")
    .where("driverUid", "==", driverUid)
    .where("bookingType", "==", "scheduled")
    .where("status", "in", ["driver_assigned", "driver_accepted"]));
  for (const doc of assigned.docs) {
    if (doc.id === candidateRideId) continue;
    if (hasScheduleConflict(candidate, doc.data())) {
      throw new HttpsError("failed-precondition",
        "This driver already has another scheduled ride overlapping this time. Choose another driver or time.");
    }
  }
}

export const listScheduledRideBookings = onCall(async (request) => {
  requireAdmin(request);
  const snapshot = await db.collection("rides")
    .where("bookingType", "==", "scheduled")
    .where("status", "in", ["scheduled", "driver_assigned", "driver_accepted"])
    .orderBy("scheduledAt", "asc")
    .limit(100)
    .get();
  return {
    rides: snapshot.docs.map((doc) => {
      const data = doc.data();
      const point = (value: unknown) => {
        if (!value || typeof value !== "object") return null;
        const p = value as Record<string, unknown>;
        return {
          latitude: typeof p.latitude === "number" ? p.latitude : null,
          longitude: typeof p.longitude === "number" ? p.longitude : null,
          placeName: typeof p.placeName === "string" ? p.placeName : null
        };
      };
      return {
        id: doc.id,
        category: typeof data.category === "string" ? data.category : "",
        pickup: point(data.pickup),
        drop: point(data.drop),
        scheduledAt: data.scheduledAt?.toMillis?.() ?? null,
        driverUid: typeof data.driverUid === "string" ? data.driverUid : null,
        assignedAt: asMillis(data.assignedAt) || null,
        driverRespondedAt: asMillis(data.driverRespondedAt) || null,
        driverResponseReason: typeof data.driverResponseReason === "string" ? data.driverResponseReason : null,
        quotedFare: typeof data.fareSnapshot?.quotedFare === "number" ? data.fareSnapshot.quotedFare : null
      };
    })
  };
});

export const assignScheduledRideDriver = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const rideId = requiredString(request.data?.rideId, "rideId");
  const driverUid = requiredString(request.data?.driverUid, "driverUid");
  const reason = requiredString(request.data?.reason, "reason");
  const rideRef = db.collection("rides").doc(rideId);
  const driverRef = db.collection("driverApplications").doc(driverUid);
  const userRef = db.collection("users").doc(driverUid);
  const auditRef = db.collection("rideAuditLogs").doc();

  await db.runTransaction(async (tx) => {
    const [rideSnap, driverSnap, userSnap] = await Promise.all([
      tx.get(rideRef), tx.get(driverRef), tx.get(userRef)
    ]);
    if (!rideSnap.exists) throw new HttpsError("not-found", "Scheduled ride was not found.");
    if (!driverSnap.exists) throw new HttpsError("not-found", "Driver application was not found.");
    const ride = rideSnap.data()!;
    const driver = driverSnap.data()!;
    if (ride.bookingType !== "scheduled" || !["scheduled", "driver_assigned"].includes(String(ride.status))) {
      throw new HttpsError("failed-precondition", "This ride is not awaiting scheduled assignment.");
    }
    if (driver.reviewStatus !== "approved" || (driver.accountStatus ?? "active") !== "active" ||
        !userSnap.exists || userSnap.get("driverApprovalStatus") !== "approved" ||
        (userSnap.get("driverAccountStatus") ?? "active") !== "active") {
      throw new HttpsError("failed-precondition", "Only approved and active drivers can be assigned.");
    }
    if (driver.category !== ride.category) {
      throw new HttpsError("failed-precondition", "Driver vehicle category does not match this ride.");
    }
    const scheduledAt = ride.scheduledAt?.toMillis?.() ?? 0;
    if (!scheduledAt || scheduledAt <= Date.now()) {
      throw new HttpsError("failed-precondition", "Past or invalid scheduled rides cannot be assigned here.");
    }
    await assertDriverHasNoScheduleConflict(tx, driverUid, rideId, ride);
    tx.update(rideRef, {
      driverUid,
      status: "driver_assigned",
      assignedBy: adminUid,
      assignedAt: FieldValue.serverTimestamp(),
      driverRespondedAt: null,
      driverResponseReason: null,
      assignmentReason: reason,
      updatedAt: FieldValue.serverTimestamp()
    });
    const customerNotificationRef = db.collection("users").doc(String(ride.customerUid)).collection("notifications").doc();
    const driverNotificationRef = db.collection("users").doc(driverUid).collection("notifications").doc();
    tx.create(customerNotificationRef, { title: "Driver assigned", body: "A driver has been assigned to your scheduled ride.", type: "ride_driver_assigned", rideId, isRead: false, createdAt: FieldValue.serverTimestamp() });
    tx.create(driverNotificationRef, { title: "New scheduled ride", body: "A scheduled ride has been assigned to you. Open Trips to accept or decline.", type: "ride_driver_assigned", rideId, isRead: false, createdAt: FieldValue.serverTimestamp() });
    tx.create(auditRef, {
      rideId,
      actorUid: adminUid,
      actorRole: "admin",
      action: "scheduled_driver_assigned",
      driverUid,
      reason,
      fromState: ride.status,
      toState: "driver_assigned",
      createdAt: FieldValue.serverTimestamp()
    });
  });
  await sendUserPush(driverUid, "New scheduled ride assigned", "Open Kokan Rides Driver to review and respond.", {
    type: "scheduled_ride_assigned", rideId
  });
  return { ok: true, rideId, driverUid, status: "driver_assigned" };
});


export const listMyScheduledRideOffers = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const snapshot = await db.collection("rides")
    .where("driverUid", "==", request.auth.uid)
    .where("bookingType", "==", "scheduled")
    .where("status", "in", ["driver_assigned", "driver_accepted", "in_progress"])
    .orderBy("scheduledAt", "asc")
    .limit(50)
    .get();
  return {
    rides: snapshot.docs.map((doc) => {
      const data = doc.data();
      const point = (value: unknown) => {
        if (!value || typeof value !== "object") return null;
        const p = value as Record<string, unknown>;
        return {
          latitude: typeof p.latitude === "number" ? p.latitude : null,
          longitude: typeof p.longitude === "number" ? p.longitude : null,
          placeName: typeof p.placeName === "string" ? p.placeName : null
        };
      };
      return {
        id: doc.id,
        category: data.category,
        pickup: point(data.pickup),
        drop: point(data.drop),
        scheduledAt: data.scheduledAt?.toMillis?.() ?? null,
        quotedFare: typeof data.fareSnapshot?.quotedFare === "number" ? data.fareSnapshot.quotedFare : null,
        status: typeof data.status === "string" ? data.status : "driver_assigned"
      };
    })
  };
});

export const respondToScheduledRideAssignment = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const driverUid = request.auth.uid;
  const rideId = requiredString(request.data?.rideId, "rideId");
  const decision = request.data?.decision;
  if (decision !== "accept" && decision !== "decline") {
    throw new HttpsError("invalid-argument", "Decision must be accept or decline.");
  }
  const reason = typeof request.data?.reason === "string" ? request.data.reason.trim().slice(0, 300) : "";
  const rideRef = db.collection("rides").doc(rideId);
  const auditRef = db.collection("rideAuditLogs").doc();
  let customerUid = "";
  await db.runTransaction(async (tx) => {
    const rideSnap = await tx.get(rideRef);
    if (!rideSnap.exists) throw new HttpsError("not-found", "Scheduled ride was not found.");
    const ride = rideSnap.data()!;
    customerUid = typeof ride.customerUid === "string" ? ride.customerUid : "";
    if (ride.driverUid !== driverUid || ride.bookingType !== "scheduled" || ride.status !== "driver_assigned") {
      throw new HttpsError("permission-denied", "This assignment is not available to your account.");
    }
    const driverRef = db.collection("driverApplications").doc(driverUid);
    const userRef = db.collection("users").doc(driverUid);
    const [driverSnap, userSnap] = await Promise.all([tx.get(driverRef), tx.get(userRef)]);
    if (!driverSnap.exists || driverSnap.get("reviewStatus") !== "approved" ||
        (driverSnap.get("accountStatus") ?? "active") !== "active" ||
        !userSnap.exists || userSnap.get("driverApprovalStatus") !== "approved" ||
        (userSnap.get("driverAccountStatus") ?? "active") !== "active") {
      throw new HttpsError("permission-denied", "Your driver account is not currently eligible.");
    }
    if (decision === "accept") {
      const scheduledAt = asMillis(ride.scheduledAt);
      if (!scheduledAt || scheduledAt <= Date.now()) {
        throw new HttpsError("failed-precondition", "This scheduled pickup time has passed. Contact support or wait for the ride to be reassigned.");
      }
      await assertDriverHasNoScheduleConflict(tx, driverUid, rideId, ride);
    }
    const nextStatus = decision === "accept" ? "driver_accepted" : "scheduled";
    tx.update(rideRef, {
      status: nextStatus,
      driverUid: decision === "accept" ? driverUid : null,
      driverRespondedAt: FieldValue.serverTimestamp(),
      driverResponseReason: reason || null,
      updatedAt: FieldValue.serverTimestamp()
    });
    if (customerUid) {
      const notificationRef = db.collection("users").doc(customerUid).collection("notifications").doc();
      tx.create(notificationRef, decision === "accept"
        ? { title: "Driver accepted your ride", body: "Your driver has accepted the scheduled ride.", type: "ride_driver_accepted", rideId, isRead: false, createdAt: FieldValue.serverTimestamp() }
        : { title: "Driver declined the assignment", body: "The driver could not take this scheduled ride. We are arranging another driver.", type: "ride_driver_declined", rideId, isRead: false, createdAt: FieldValue.serverTimestamp() });
    }
    tx.create(auditRef, {
      rideId,
      actorUid: driverUid,
      actorRole: "driver",
      action: decision === "accept" ? "scheduled_ride_accepted" : "scheduled_ride_declined",
      reason: reason || null,
      fromState: "driver_assigned",
      toState: nextStatus,
      createdAt: FieldValue.serverTimestamp()
    });
  });
  if (customerUid) {
    await sendUserPush(
      customerUid,
      decision === "accept" ? "Your Kokan Rides driver accepted" : "Driver could not take the ride",
      decision === "accept"
        ? "Your scheduled ride has a driver. Open the app for details."
        : "We are arranging another driver for your scheduled ride.",
      { type: decision === "accept" ? "scheduled_ride_driver_accepted" : "scheduled_ride_driver_declined", rideId }
    );
  }
  return { ok: true, rideId, decision, status: decision === "accept" ? "driver_accepted" : "scheduled" };
});



export const listMyRideBookings = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const snapshot = await db.collection("rides")
    .where("customerUid", "==", request.auth.uid)
    .orderBy("createdAt", "desc")
    .limit(50)
    .get();
  return {
    rides: snapshot.docs.map((doc) => {
      const data = doc.data();
      const point = (value: unknown) => {
        if (!value || typeof value !== "object") return null;
        const p = value as Record<string, unknown>;
        return {
          latitude: typeof p.latitude === "number" ? p.latitude : null,
          longitude: typeof p.longitude === "number" ? p.longitude : null,
          placeName: typeof p.placeName === "string" ? p.placeName : null
        };
      };
      return {
        id: doc.id,
        category: typeof data.category === "string" ? data.category : "",
        bookingType: typeof data.bookingType === "string" ? data.bookingType : "now",
        pickup: point(data.pickup),
        drop: point(data.drop),
        status: typeof data.status === "string" ? data.status : "unknown",
        scheduledAt: asMillis(data.scheduledAt) || null,
        createdAt: asMillis(data.createdAt) || null,
        quotedFare: typeof data.fareSnapshot?.quotedFare === "number" ? data.fareSnapshot.quotedFare : null,
        finalFare: typeof data.finalFare === "number" ? data.finalFare : null,
        paymentStatus: typeof data.paymentStatus === "string" ? data.paymentStatus : "pending",
        paymentMethod: typeof data.paymentMethod === "string" ? data.paymentMethod : null,
        driverAssigned: typeof data.driverUid === "string" && data.driverUid.length > 0
      };
    })
  };
});

export const getMyRideStartOtp = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const rideId = requiredString(request.data?.rideId, "rideId");
  const rideRef = db.collection("rides").doc(rideId);
  const auditRef = db.collection("rideAuditLogs").doc();
  const otp = String(randomInt(100000, 1000000));
  const otpHash = createHash("sha256").update(otp).digest("hex");
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(rideRef);
    if (!snap.exists) throw new HttpsError("not-found", "Ride was not found.");
    const ride = snap.data()!;
    if (ride.customerUid !== request.auth!.uid || ride.bookingType !== "scheduled" ||
        ride.status !== "driver_accepted") {
      throw new HttpsError("failed-precondition", "The start code is available only for your accepted scheduled ride.");
    }
    if (ride.startOtpIssuedAt && asMillis(ride.startOtpIssuedAt) > Date.now() - 10 * 60 * 1000) {
      throw new HttpsError("resource-exhausted", "A start code was already issued recently. Please use the code shown in your app.");
    }
    tx.update(rideRef, {
      startOtpHash: otpHash,
      startOtpIssuedAt: FieldValue.serverTimestamp(),
      startOtpAttempts: 0,
      updatedAt: FieldValue.serverTimestamp()
    });
    tx.create(auditRef, {
      rideId, actorUid: request.auth!.uid, actorRole: "customer",
      action: "ride_start_otp_issued", createdAt: FieldValue.serverTimestamp()
    });
  });
  return { ok: true, rideId, otp };
});

export const startRideWithOtp = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const driverUid = request.auth.uid;
  const rideId = requiredString(request.data?.rideId, "rideId");
  const otp = request.data?.otp;
  if (typeof otp !== "string" || !/^\d{6}$/.test(otp)) {
    throw new HttpsError("invalid-argument", "Enter the six-digit customer start code.");
  }
  const rideRef = db.collection("rides").doc(rideId);
  const auditRef = db.collection("rideAuditLogs").doc();
  let customerUid = "";
  const outcome = await db.runTransaction(async (tx) => {
    const snap = await tx.get(rideRef);
    if (!snap.exists) throw new HttpsError("not-found", "Ride was not found.");
    const ride = snap.data()!;
    if (ride.driverUid !== driverUid || ride.bookingType !== "scheduled" || ride.status !== "driver_accepted") {
      throw new HttpsError("permission-denied", "This ride is not assigned and ready to start for your account.");
    }
    customerUid = typeof ride.customerUid === "string" ? ride.customerUid : "";
    if (!ride.startOtpHash || !ride.startOtpIssuedAt ||
        asMillis(ride.startOtpIssuedAt) < Date.now() - 10 * 60 * 1000) {
      throw new HttpsError("deadline-exceeded", "Customer start code is missing or expired. Ask the customer to generate a new code.");
    }
    const attempts = typeof ride.startOtpAttempts === "number" ? ride.startOtpAttempts : 0;
    if (attempts >= 5) throw new HttpsError("resource-exhausted", "Too many incorrect codes. Contact support.");
    const submittedHash = createHash("sha256").update(otp).digest("hex");
    if (submittedHash !== ride.startOtpHash) {
      tx.update(rideRef, { startOtpAttempts: attempts + 1, updatedAt: FieldValue.serverTimestamp() });
      return { matched: false };
    }
    tx.update(rideRef, {
      status: "in_progress",
      tripStartedAt: FieldValue.serverTimestamp(),
      startOtpHash: FieldValue.delete(),
      startOtpAttempts: FieldValue.delete(),
      updatedAt: FieldValue.serverTimestamp()
    });
    if (customerUid) {
      const notificationRef = db.collection("users").doc(customerUid).collection("notifications").doc();
      tx.create(notificationRef, { title: "Your ride has started", body: "Your Kokan Rides trip is now in progress.", type: "ride_started", rideId, isRead: false, createdAt: FieldValue.serverTimestamp() });
    }
    tx.create(auditRef, {
      rideId, actorUid: driverUid, actorRole: "driver", action: "ride_started",
      fromState: "driver_accepted", toState: "in_progress",
      createdAt: FieldValue.serverTimestamp()
    });
    return { matched: true };
  });
  if (!outcome.matched) throw new HttpsError("permission-denied", "Incorrect start code.");
  if (customerUid) await sendUserPush(customerUid, "Your Kokan Rides trip has started", "Your driver verified the start code and started the trip.", { type: "ride_started", rideId });
  return { ok: true, rideId, status: "in_progress" };
});

export const completeMyRide = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const driverUid = request.auth.uid;
  const rideId = requiredString(request.data?.rideId, "rideId");
  const paymentMethod = request.data?.paymentMethod;
  if (paymentMethod !== "cash" && paymentMethod !== "upi") {
    throw new HttpsError("invalid-argument", "Choose cash or UPI payment.");
  }
  const rideRef = db.collection("rides").doc(rideId);
  const auditRef = db.collection("rideAuditLogs").doc();
  let customerUid = "";
  let finalFare = 0;
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(rideRef);
    if (!snap.exists) throw new HttpsError("not-found", "Ride was not found.");
    const ride = snap.data()!;
    if (ride.driverUid !== driverUid || ride.bookingType !== "scheduled" || ride.status !== "in_progress") {
      throw new HttpsError("permission-denied", "Only the assigned driver can complete an active trip.");
    }
    const quoted = ride.fareSnapshot?.quotedFare;
    if (typeof quoted !== "number" || !Number.isFinite(quoted) || quoted <= 0) {
      throw new HttpsError("failed-precondition", "The confirmed fare is unavailable. Contact support.");
    }
    customerUid = typeof ride.customerUid === "string" ? ride.customerUid : "";
    finalFare = quoted;
    const commissionPercent = typeof ride.fareSnapshot?.commissionPercent === "number" ? Math.max(0, Math.min(100, ride.fareSnapshot.commissionPercent)) : 0;
    const platformFee = Math.round(finalFare * commissionPercent) / 100;
    const driverGrossEarning = Math.round((finalFare - platformFee) * 100) / 100;
    const earningRef = db.collection("driverEarnings").doc(rideId);
    tx.create(earningRef, { rideId, driverUid, customerUid, grossFare: finalFare, commissionPercent, platformFee, driverGrossEarning, paymentMethod, paymentStatus: "pending_confirmation", payoutStatus: "not_ready", createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    tx.update(rideRef, { status: "completed", tripCompletedAt: FieldValue.serverTimestamp(), finalFare, paymentMethod, paymentStatus: "pending", driverLocation: FieldValue.delete(), updatedAt: FieldValue.serverTimestamp() });
    if (customerUid) {
      const notificationRef = db.collection("users").doc(customerUid).collection("notifications").doc();
      tx.create(notificationRef, { title: "Ride completed", body: "Your ride is complete. You can now review your driver.", type: "ride_completed", rideId, isRead: false, createdAt: FieldValue.serverTimestamp() });
    }
    tx.create(auditRef, {
      rideId, actorUid: driverUid, actorRole: "driver", action: "ride_completed",
      paymentMethod, finalFare, fromState: "in_progress", toState: "completed",
      createdAt: FieldValue.serverTimestamp()
    });
  });
  if (customerUid) await sendUserPush(customerUid, "Your Kokan Rides trip is complete", `Please pay ₹${finalFare} by ${paymentMethod.toUpperCase()}.`, { type: "ride_completed", rideId });
  return { ok: true, rideId, status: "completed", finalFare, paymentStatus: "pending" };
});

export const saveMyPayoutProfile = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const uid = request.auth.uid;
  const accountHolderName = requiredString(request.data?.accountHolderName, "accountHolderName");
  const bankName = typeof request.data?.bankName === "string" ? request.data.bankName.trim() : "";
  const accountNumber = typeof request.data?.accountNumber === "string" ? request.data.accountNumber.replace(/\s/g, "") : "";
  const ifsc = typeof request.data?.ifsc === "string" ? request.data.ifsc.trim().toUpperCase() : "";
  const upiId = typeof request.data?.upiId === "string" ? request.data.upiId.trim() : "";
  const preferredMethod = request.data?.preferredMethod;
  if (accountHolderName.length > 100 || bankName.length > 100) throw new HttpsError("invalid-argument", "Name or bank name is too long.");
  const hasBank = accountNumber.length > 0 || ifsc.length > 0 || bankName.length > 0;
  if (hasBank && (!/^\d{9,18}$/.test(accountNumber) || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc) || !bankName)) throw new HttpsError("invalid-argument", "Enter a valid bank name, 9–18 digit account number and IFSC.");
  if (upiId && !/^[A-Za-z0-9._-]{2,256}@[A-Za-z0-9.-]{2,64}$/.test(upiId)) throw new HttpsError("invalid-argument", "Enter a valid UPI ID.");
  if (preferredMethod !== "bank" && preferredMethod !== "upi") throw new HttpsError("invalid-argument", "Choose bank or UPI payout.");
  if (preferredMethod === "bank" && !hasBank) throw new HttpsError("failed-precondition", "Bank details are required for bank payout.");
  if (preferredMethod === "upi" && !upiId) throw new HttpsError("failed-precondition", "UPI ID is required for UPI payout.");
  const ref = db.collection("driverPayoutProfiles").doc(uid);
  await ref.set({ uid, accountHolderName, bankName: bankName || null, accountNumber: accountNumber || null, ifsc: ifsc || null, upiId: upiId || null, preferredMethod, verificationStatus: "pending", updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  return { ok: true, verificationStatus: "pending", maskedAccount: accountNumber ? `••••${accountNumber.slice(-4)}` : null };
});

export const getMyPayoutProfile = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const snap = await db.collection("driverPayoutProfiles").doc(request.auth.uid).get();
  if (!snap.exists) return { exists: false };
  const d = snap.data()!;
  const account = typeof d.accountNumber === "string" ? d.accountNumber : "";
  return { exists: true, accountHolderName: d.accountHolderName ?? "", bankName: d.bankName ?? "", accountNumber: account, ifsc: d.ifsc ?? "", upiId: d.upiId ?? "", preferredMethod: d.preferredMethod ?? "bank", verificationStatus: d.verificationStatus ?? "pending", maskedAccount: account ? `••••${account.slice(-4)}` : null };
});

export const listDriverPayoutProfilesAdmin = onCall(async (request) => {
  requireAdmin(request);
  const snapshot = await db.collection("driverPayoutProfiles").orderBy("updatedAt", "desc").limit(200).get();
  return { profiles: snapshot.docs.map(doc => { const d = doc.data(); const account = typeof d.accountNumber === "string" ? d.accountNumber : ""; return { driverUid: doc.id, accountHolderName: d.accountHolderName ?? "", bankName: d.bankName ?? "", maskedAccount: account ? `••••${account.slice(-4)}` : null, ifsc: d.ifsc ?? null, upiId: d.upiId ?? null, preferredMethod: d.preferredMethod ?? null, verificationStatus: d.verificationStatus ?? "pending", updatedAt: d.updatedAt?.toMillis?.() ?? null }; }) };
});
export const listMyDriverEarnings = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const snapshot = await db.collection("driverEarnings").where("driverUid", "==", request.auth.uid).orderBy("createdAt", "desc").limit(100).get();
  const earnings = snapshot.docs.map(doc => { const d = doc.data(); return { rideId: d.rideId, grossFare: d.grossFare, commissionPercent: d.commissionPercent, platformFee: d.platformFee, driverGrossEarning: d.driverGrossEarning, paymentMethod: d.paymentMethod, paymentStatus: d.paymentStatus, payoutStatus: d.payoutStatus, payoutReference: d.payoutReference ?? null, createdAt: d.createdAt?.toMillis?.() ?? null }; });
  const total = earnings.reduce((sum, row) => sum + (typeof row.driverGrossEarning === "number" ? row.driverGrossEarning : 0), 0);
  const paid = earnings.filter(row => row.payoutStatus === "paid").reduce((sum, row) => sum + (typeof row.driverGrossEarning === "number" ? row.driverGrossEarning : 0), 0);
  return { earnings, totals: { recorded: Math.round(total * 100) / 100, paid: Math.round(paid * 100) / 100, pending: Math.round((total - paid) * 100) / 100 } };
});

export const sendAdminAnnouncement = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const title = requiredString(request.data?.title, "title");
  const body = requiredString(request.data?.body, "body");
  const audience = request.data?.audience;
  if (title.length > 90 || body.length > 1000) throw new HttpsError("invalid-argument", "Title or message is too long.");
  if (!["all", "drivers", "customers"].includes(audience)) throw new HttpsError("invalid-argument", "Choose a valid audience.");
  const recipients = audience === "all"
    ? await db.collection("users").limit(450).get()
    : await db.collection("users").where("role", "==", audience === "drivers" ? "driver" : "customer").limit(450).get();
  if (recipients.empty) return { ok: true, sent: 0, audience, truncated: false };
  const batch = db.batch();
  const announcementId = db.collection("adminAnnouncements").doc().id;
  for (const userDoc of recipients.docs) {
    const notificationRef = userDoc.ref.collection("notifications").doc();
    batch.create(notificationRef, { title, body, type: "admin_announcement", announcementId, audience, isRead: false, createdAt: FieldValue.serverTimestamp() });
  }
  const announcementRef = db.collection("adminAnnouncements").doc(announcementId);
  batch.create(announcementRef, { title, body, audience, recipientCount: recipients.size, createdBy: adminUid, createdAt: FieldValue.serverTimestamp(), delivery: "in_app" });
  batch.create(db.collection("adminAuditLogs").doc(), { actorUid: adminUid, action: "announcement_sent", announcementId, audience, recipientCount: recipients.size, title, createdAt: FieldValue.serverTimestamp() });
  await batch.commit();
  return { ok: true, announcementId, sent: recipients.size, audience, truncated: recipients.size === 450 };
});

export const scheduleAdminAnnouncement = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const title = requiredString(request.data?.title, "title");
  const body = requiredString(request.data?.body, "body");
  const audience = request.data?.audience;
  const scheduledAtMs = Number(request.data?.scheduledAt);
  if (title.length > 90 || body.length > 1000) throw new HttpsError("invalid-argument", "Title or message is too long.");
  if (!["all", "drivers", "customers"].includes(audience)) throw new HttpsError("invalid-argument", "Choose a valid audience.");
  if (!Number.isFinite(scheduledAtMs) || scheduledAtMs < Date.now() + 60_000 || scheduledAtMs > Date.now() + 90 * 24 * 60 * 60 * 1000) {
    throw new HttpsError("invalid-argument", "Choose a time at least one minute from now and within 90 days.");
  }
  const ref = db.collection("adminAnnouncements").doc();
  await ref.create({ title, body, audience, status: "queued", recipientCount: 0, createdBy: adminUid,
    scheduledAt: new Date(scheduledAtMs), createdAt: FieldValue.serverTimestamp(), delivery: "in_app" });
  await db.collection("adminAuditLogs").add({ actorUid: adminUid, action: "announcement_scheduled", announcementId: ref.id, audience, title, scheduledAt: new Date(scheduledAtMs), createdAt: FieldValue.serverTimestamp() });
  return { ok: true, announcementId: ref.id, status: "queued" };
});

export const dispatchScheduledAdminAnnouncements = onSchedule("every 5 minutes", async () => {
  const due = await db.collection("adminAnnouncements").where("status", "==", "queued")
    .where("scheduledAt", "<=", new Date()).orderBy("scheduledAt", "asc").limit(10).get();
  for (const announcement of due.docs) {
    const claimed = await db.runTransaction(async tx => {
      const fresh = await tx.get(announcement.ref);
      if (!fresh.exists || fresh.get("status") !== "queued") return false;
      tx.update(announcement.ref, { status: "processing", processingAt: FieldValue.serverTimestamp() });
      return true;
    });
    if (!claimed) continue;
    try {
      const data = announcement.data();
      const audience = String(data.audience ?? "all");
      const users = audience === "all" ? await db.collection("users").limit(450).get()
        : await db.collection("users").where("role", "==", audience === "drivers" ? "driver" : "customer").limit(450).get();
      const batch = db.batch();
      for (const user of users.docs) {
        batch.create(user.ref.collection("notifications").doc(), {
          title: String(data.title), body: String(data.body), type: "admin_announcement",
          announcementId: announcement.id, audience, isRead: false, createdAt: FieldValue.serverTimestamp()
        });
      }
      batch.update(announcement.ref, { status: "sent", recipientCount: users.size, sentAt: FieldValue.serverTimestamp(),
        truncated: users.size === 450 });
      await batch.commit();
    } catch (error) {
      await announcement.ref.update({ status: "failed", failureReason: error instanceof Error ? error.message.slice(0, 300) : "Dispatch failed", failedAt: FieldValue.serverTimestamp() });
    }
  }
});

export const listAdminAnnouncements = onCall(async (request) => {
export const listAdminAnnouncements = onCall(async (request) => {
  requireAdmin(request);
  const snapshot = await db.collection("adminAnnouncements").orderBy("createdAt", "desc").limit(100).get();
  return { announcements: snapshot.docs.map(doc => {
    const d = doc.data();
    return { id: doc.id, title: String(d.title ?? ""), body: String(d.body ?? ""), audience: String(d.audience ?? "all"), recipientCount: Number(d.recipientCount ?? 0), createdAt: asMillis(d.createdAt), delivery: String(d.delivery ?? "in_app"), status: String(d.status ?? "sent"), scheduledAt: asMillis(d.scheduledAt) };
  }) };
});

export const listAdminLiveDriverLocations = onCall(async (request) => {
  requireAdmin(request);
  const cutoff = Date.now() - 5 * 60 * 1000;
  const [presenceSnap, ridesSnap] = await Promise.all([
    db.collection("driverPresence").where("online", "==", true).limit(500).get(),
    db.collection("rides").where("status", "in", ["driver_accepted", "in_progress", "started"]).limit(500).get()
  ]);
  const online = new Map(presenceSnap.docs.map(doc => [doc.id, doc.data()]));
  const activeRides = ridesSnap.docs.filter(doc => {
    const loc = doc.get("driverLocation");
    return typeof doc.get("driverUid") === "string" && loc &&
      typeof loc.latitude === "number" && typeof loc.longitude === "number" &&
      asMillis(loc.updatedAt) >= cutoff;
  });
  const driverIds = [...new Set(activeRides.map(doc => String(doc.get("driverUid"))))];
  const profiles = await Promise.all(driverIds.map(uid => db.collection("driverApplications").doc(uid).get()));
  const profileMap = new Map(profiles.map(doc => [doc.id, doc.data() ?? {}]));
  return { generatedAt: Date.now(), onlineDrivers: online.size, locations: activeRides.map(doc => {
    const d = doc.data(); const uid = String(d.driverUid); const loc = d.driverLocation; const profile = profileMap.get(uid) ?? {};
    return { rideId: doc.id, driverUid: uid, driverName: String(profile.driverName ?? "Driver"),
      vehicleNumber: String(profile.vehicleNumber ?? ""), category: String(profile.category ?? d.category ?? ""),
      latitude: loc.latitude, longitude: loc.longitude, accuracy: typeof loc.accuracy === "number" ? loc.accuracy : null,
      updatedAt: asMillis(loc.updatedAt), rideStatus: String(d.status ?? "unknown"), online: online.has(uid) };
  }) };
});

export const getAdminLiveDashboard = onCall(async (request) => {
  requireAdmin(request);
  const now = new Date();
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [todayRidesSnap, onlineDriversSnap, activeRidesSnap, customerCountSnap, todayEarningsSnap] = await Promise.all([
    db.collection("rides").where("createdAt", ">=", dayStart).limit(5000).get(),
    db.collection("driverPresence").where("online", "==", true).limit(5000).get(),
    db.collection("rides").where("status", "in", ["searching", "driver_assigned", "driver_accepted", "in_progress", "started"]).limit(5000).get(),
    db.collection("users").where("role", "==", "customer").count().get(),
    db.collection("driverEarnings").where("createdAt", ">=", dayStart).limit(5000).get()
  ]);
  const todayRides = todayRidesSnap.docs;
  const completedToday = todayRides.filter(doc => doc.get("status") === "completed").length;
  const earningsToday = todayEarningsSnap.docs.reduce((sum, doc) => sum + (typeof doc.get("platformFee") === "number" ? doc.get("platformFee") : 0), 0);
  return {
    generatedAt: now.getTime(),
    counts: { ridesToday: todayRides.length, onlineDrivers: onlineDriversSnap.size,
      customers: customerCountSnap.data().count, activeRides: activeRidesSnap.size,
      completedToday, platformFeesToday: Math.round(earningsToday * 100) / 100 },
    recentRides: todayRides.sort((a,b) => asMillis(b.get("createdAt")) - asMillis(a.get("createdAt"))).slice(0, 10).map(doc => {
      const d = doc.data(); const point = (v: unknown) => {
        if (!v || typeof v !== "object") return null;
        const p = v as Record<string, unknown>;
        return typeof p.placeName === "string" ? p.placeName : null;
      };
      return { id: doc.id, pickup: point(d.pickup), drop: point(d.drop), category: String(d.category ?? ""),
        status: String(d.status ?? "unknown"), createdAt: asMillis(d.createdAt),
        fare: typeof d.fareSnapshot?.quotedFare === "number" ? d.fareSnapshot.quotedFare : null };
    })
  };
});

export const listCustomerManagement = onCall(async (request) => {
  requireAdmin(request);
  const snapshot = await db.collection("users").where("role", "==", "customer").orderBy("updatedAt", "desc").limit(200).get();
  return { customers: snapshot.docs.map(doc => {
    const d = doc.data();
    return { id: doc.id, phone: typeof d.phoneNumber === "string" ? d.phoneNumber : "",
      accountStatus: String(d.accountStatus ?? "active"), createdAt: asMillis(d.createdAt),
      updatedAt: asMillis(d.updatedAt) };
  }) };
});

export const listCustomerRideHistoryAdmin = onCall(async (request) => {
  requireAdmin(request);
  const customerUid = requiredString(request.data?.customerUid, "customerUid");
  const snapshot = await db.collection("rides").where("customerUid", "==", customerUid)
    .orderBy("createdAt", "desc").limit(50).get();
  return { rides: snapshot.docs.map(doc => {
    const d = doc.data();
    return { id: doc.id, category: String(d.category ?? ""), bookingType: String(d.bookingType ?? "now"),
      status: String(d.status ?? "unknown"), createdAt: asMillis(d.createdAt),
      scheduledAt: asMillis(d.scheduledAt), quotedFare: typeof d.fareSnapshot?.quotedFare === "number" ? d.fareSnapshot.quotedFare : null,
      finalFare: typeof d.finalFare === "number" ? d.finalFare : null, paymentStatus: String(d.paymentStatus ?? "pending") };
  }) };
});

export const setCustomerAccountStatus = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const customerUid = requiredString(request.data?.customerUid, "customerUid");
  const status = request.data?.status;
  if (status !== "active" && status !== "suspended") throw new HttpsError("invalid-argument", "Status must be active or suspended.");
  const reasonValue = request.data?.reason;
  if (typeof reasonValue !== "string" || reasonValue.trim().length < 3 || reasonValue.trim().length > 500) {
    throw new HttpsError("invalid-argument", "A reason between 3 and 500 characters is required.");
  }
  const userRef = db.collection("users").doc(customerUid);
  await db.runTransaction(async tx => {
    const user = await tx.get(userRef);
    if (!user.exists || user.get("role") !== "customer") throw new HttpsError("not-found", "Customer account was not found.");
    tx.update(userRef, { accountStatus: status, accountStatusReason: reasonValue.trim(),
      accountStatusChangedBy: adminUid, accountStatusChangedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    tx.create(db.collection("adminAuditLogs").doc(), { actorUid: adminUid,
      action: status === "suspended" ? "customer_suspended" : "customer_reactivated",
      targetUid: customerUid, reason: reasonValue.trim(), createdAt: FieldValue.serverTimestamp() });
  });
  return { ok: true, customerUid, status };
});

export const listMyNotifications = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const snapshot = await db.collection("users").doc(request.auth.uid).collection("notifications")
    .orderBy("createdAt", "desc").limit(100).get();
  return { notifications: snapshot.docs.map(doc => {
    const d = doc.data();
    return { id: doc.id, title: String(d.title ?? "Kokan Rides update"), body: String(d.body ?? ""),
      type: String(d.type ?? "general"), rideId: d.rideId ?? null, isRead: d.isRead === true,
      createdAt: asMillis(d.createdAt) };
  }) };
});

export const markMyNotificationRead = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const notificationId = requiredString(request.data?.notificationId, "notificationId");
  const ref = db.collection("users").doc(request.auth.uid).collection("notifications").doc(notificationId);
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "Notification not found.");
    tx.update(ref, { isRead: true, readAt: FieldValue.serverTimestamp() });
  });
  return { ok: true, notificationId };
});

export const listMyDriverPayoutHistory = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const snapshot = await db.collection("driverEarnings").where("driverUid", "==", request.auth.uid)
    .where("payoutStatus", "==", "paid").orderBy("paidAt", "desc").limit(100).get();
  return { payouts: snapshot.docs.map(doc => {
    const d = doc.data();
    return {
      rideId: String(d.rideId ?? doc.id),
      amount: Number(d.driverGrossEarning ?? 0),
      payoutReference: d.payoutReference ?? null,
      paidAt: asMillis(d.paidAt),
      paymentMethod: String(d.paymentMethod ?? "unknown"),
      approvedBy: d.payoutApprovedBy ?? null
    };
  }) };
});

export const getMyDriverEarningsStatement = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const uid = request.auth.uid;
  const snapshot = await db.collection("driverEarnings").where("driverUid", "==", uid)
    .orderBy("createdAt", "desc").limit(500).get();
  const now = Date.now();
  const weekCutoff = now - 7 * 24 * 60 * 60 * 1000;
  const monthCutoff = now - 30 * 24 * 60 * 60 * 1000;
  const rows = snapshot.docs.map(doc => {
    const d = doc.data();
    return {
      rideId: String(d.rideId ?? doc.id), createdAt: asMillis(d.createdAt),
      grossFare: Number(d.grossFare ?? 0), platformFee: Number(d.platformFee ?? 0),
      driverGrossEarning: Number(d.driverGrossEarning ?? 0),
      paymentMethod: String(d.paymentMethod ?? "unknown"),
      paymentStatus: String(d.paymentStatus ?? "pending_confirmation"),
      payoutStatus: String(d.payoutStatus ?? "not_ready"),
      payoutReference: d.payoutReference ?? null
    };
  });
  const summarize = (items: typeof rows) => ({
    rides: items.length,
    recorded: Math.round(items.reduce((sum, d) => sum + d.driverGrossEarning, 0) * 100) / 100,
    paid: Math.round(items.filter(d => d.payoutStatus === "paid").reduce((sum, d) => sum + d.driverGrossEarning, 0) * 100) / 100,
    pending: Math.round(items.filter(d => d.payoutStatus !== "paid").reduce((sum, d) => sum + d.driverGrossEarning, 0) * 100) / 100
  });
  return {
    generatedAt: now,
    periods: {
      last7Days: summarize(rows.filter(d => d.createdAt >= weekCutoff)),
      last30Days: summarize(rows.filter(d => d.createdAt >= monthCutoff)),
      recordsFetched: rows.length
    },
    earnings: rows
  };
});

export const listDriverEarningsAdmin = onCall(async (request) => {
  requireAdmin(request);
  const snapshot = await db.collection("driverEarnings").orderBy("createdAt", "desc").limit(200).get();
  return { earnings: snapshot.docs.map(doc => { const d = doc.data(); return { rideId: d.rideId, driverUid: d.driverUid, grossFare: d.grossFare, commissionPercent: d.commissionPercent, platformFee: d.platformFee, driverGrossEarning: d.driverGrossEarning, paymentMethod: d.paymentMethod, paymentStatus: d.paymentStatus, payoutStatus: d.payoutStatus, payoutReference: d.payoutReference ?? null, payoutPreparedBy: d.payoutPreparedBy ?? null, payoutApprovedBy: d.payoutApprovedBy ?? null, createdAt: d.createdAt?.toMillis?.() ?? null }; }) };
});

export const getDriverSettlementSummaryAdmin = onCall(async (request) => {
  requireAdmin(request);
  const snapshot = await db.collection("driverEarnings").orderBy("createdAt", "desc").limit(1000).get();
  const byDriver = new Map<string, { driverUid: string; rides: number; grossFare: number; driverEarning: number; paid: number; pending: number; disputed: number }>();
  for (const doc of snapshot.docs) {
    const d = doc.data();
    const uid = String(d.driverUid ?? "");
    if (!uid) continue;
    const row = byDriver.get(uid) ?? { driverUid: uid, rides: 0, grossFare: 0, driverEarning: 0, paid: 0, pending: 0, disputed: 0 };
    const earning = Number(d.driverGrossEarning ?? 0);
    row.rides += 1;
    row.grossFare += Number(d.grossFare ?? 0);
    row.driverEarning += earning;
    if (d.payoutStatus === "paid") row.paid += earning;
    else row.pending += earning;
    if (d.paymentStatus === "disputed") row.disputed += 1;
    byDriver.set(uid, row);
  }
  return {
    recordsScanned: snapshot.size,
    drivers: [...byDriver.values()].map(d => ({
      ...d,
      grossFare: Math.round(d.grossFare * 100) / 100,
      driverEarning: Math.round(d.driverEarning * 100) / 100,
      paid: Math.round(d.paid * 100) / 100,
      pending: Math.round(d.pending * 100) / 100
    })).sort((a, b) => b.pending - a.pending)
  };
});

export const updateDriverEarningAdmin = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const rideId = requiredString(request.data?.rideId, "rideId");
  const paymentStatus = request.data?.paymentStatus;
  const payoutStatus = request.data?.payoutStatus;
  const payoutReference = typeof request.data?.payoutReference === "string" ? request.data.payoutReference.trim() : "";
  const note = requiredString(request.data?.note, "note");
  if (!["pending_confirmation", "confirmed", "disputed"].includes(paymentStatus)) throw new HttpsError("invalid-argument", "Invalid payment status.");
  if (!["not_ready", "ready", "paid", "on_hold"].includes(payoutStatus)) throw new HttpsError("invalid-argument", "Invalid payout status.");
  if (payoutReference.length > 120) throw new HttpsError("invalid-argument", "Payout reference is too long.");
  if (payoutStatus === "paid" && (paymentStatus !== "confirmed" || payoutReference.length < 4)) throw new HttpsError("failed-precondition", "Confirm customer payment and enter a payout reference before marking paid.");
  if (note.length > 1000) throw new HttpsError("invalid-argument", "Note is too long.");
  const earningRef = db.collection("driverEarnings").doc(rideId);
  const rideRef = db.collection("rides").doc(rideId);
  const auditRef = db.collection("adminAuditLogs").doc();

  const referenceKey = payoutReference ? encodeURIComponent(payoutReference.toLowerCase()) : "";
  const referenceRef = referenceKey ? db.collection("payoutReferenceClaims").doc(referenceKey) : null;
  let notifyDriverUid = "";
  await db.runTransaction(async tx => {
    const earningSnap = await tx.get(earningRef);
    if (!earningSnap.exists) throw new HttpsError("not-found", "Earning record not found.");
    const earning = earningSnap.data()!;
    notifyDriverUid = String(earning.driverUid ?? "");
    if (earning.payoutStatus === "paid") throw new HttpsError("failed-precondition", "A paid payout is locked and cannot be paid again or reset.");
    if (payoutStatus === "paid") {
      if (earning.payoutStatus !== "ready") throw new HttpsError("failed-precondition", "Payout must first be prepared as ready by an admin.");
      if (!earning.payoutPreparedBy || earning.payoutPreparedBy === adminUid) throw new HttpsError("permission-denied", "A different admin must approve and record the payout.");
      if (!referenceRef) throw new HttpsError("invalid-argument", "A payout reference is required.");
      const referenceSnap = await tx.get(referenceRef);
      if (referenceSnap.exists && referenceSnap.data()?.rideId !== rideId) throw new HttpsError("already-exists", "This payout reference has already been used.");
      tx.create(referenceRef, { rideId, driverUid: earning.driverUid, createdBy: adminUid, createdAt: FieldValue.serverTimestamp() });
    }
    tx.update(earningRef, {
      paymentStatus, payoutStatus, payoutReference: payoutReference || null, adminNote: note,
      updatedBy: adminUid, updatedAt: FieldValue.serverTimestamp(),
      ...(payoutStatus === "ready" ? { payoutPreparedBy: adminUid, payoutPreparedAt: FieldValue.serverTimestamp() } : {}),
      ...(payoutStatus === "paid" ? { payoutApprovedBy: adminUid, paidAt: FieldValue.serverTimestamp() } : {})
    });
    tx.update(rideRef, { paymentStatus: paymentStatus === "confirmed" ? "paid" : paymentStatus, updatedAt: FieldValue.serverTimestamp() });
    tx.create(auditRef, { actorUid: adminUid, action: "driver_earning_updated", rideId, driverUid: earning.driverUid, paymentStatus, payoutStatus, payoutReference: payoutReference || null, note, createdAt: FieldValue.serverTimestamp() });
    if (payoutStatus === "paid" && notifyDriverUid) {
      const driverNotificationRef = db.collection("users").doc(notifyDriverUid).collection("notifications").doc();
      tx.create(driverNotificationRef, { title: "Payout completed", body: "Your driver payout has been marked paid. Reference: " + payoutReference, type: "driver_payout_paid", rideId, isRead: false, createdAt: FieldValue.serverTimestamp() });
    }
  });
  if (payoutStatus === "paid" && notifyDriverUid) {
    await sendUserPush(notifyDriverUid, "Kokan Rides payout completed", "Your driver payout has been marked paid. Check payout history for the reference.", { type: "driver_payout_paid", rideId });
  }
  return { ok: true, rideId, paymentStatus, payoutStatus };
});
export const updateMyActiveRideLocation = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const driverUid = request.auth.uid;
  const rideId = requiredString(request.data?.rideId, "rideId");
  const latitude = request.data?.latitude;
  const longitude = request.data?.longitude;
  const accuracy = request.data?.accuracy;
  if (typeof latitude !== "number" || !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      typeof longitude !== "number" || !Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
      (accuracy !== undefined && (typeof accuracy !== "number" || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 1000))) {
    throw new HttpsError("invalid-argument", "Invalid location coordinates or accuracy.");
  }
  const rideRef = db.collection("rides").doc(rideId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(rideRef);
    if (!snap.exists) throw new HttpsError("not-found", "Ride was not found.");
    const ride = snap.data()!;
    if (ride.driverUid !== driverUid || ride.bookingType !== "scheduled" ||
        ride.status !== "in_progress") {
      throw new HttpsError("permission-denied", "Location sharing is allowed only for your assigned ride while it is in progress.");
    }
    tx.update(rideRef, {
      driverLocation: { latitude, longitude, accuracy: accuracy ?? null, updatedAt: FieldValue.serverTimestamp() },
      updatedAt: FieldValue.serverTimestamp()
    });
  });
  return { ok: true, rideId };
});

export const getCustomerRideTracking = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const rideId = requiredString(request.data?.rideId, "rideId");
  const snap = await db.collection("rides").doc(rideId).get();
  if (!snap.exists) throw new HttpsError("not-found", "Ride was not found.");
  const ride = snap.data()!;
  if (ride.customerUid !== request.auth.uid) {
    throw new HttpsError("permission-denied", "You can only view your own ride.");
  }
  const status = typeof ride.status === "string" ? ride.status : "unknown";
  // Only expose a driver's GPS point during an active trip. Never return a
  // stale location from a completed, cancelled, rejected, or expired ride.
  const location = ride.driverLocation;
  const validLocation = status === "in_progress" && location &&
    typeof location.latitude === "number" && Number.isFinite(location.latitude) &&
    location.latitude >= -90 && location.latitude <= 90 &&
    typeof location.longitude === "number" && Number.isFinite(location.longitude) &&
    location.longitude >= -180 && location.longitude <= 180 &&
    location.updatedAt;
  return {
    rideId,
    status,
    driverUid: typeof ride.driverUid === "string" ? ride.driverUid : null,
    driverLocation: validLocation ? {
      latitude: location.latitude,
      longitude: location.longitude,
      accuracy: typeof location.accuracy === "number" && Number.isFinite(location.accuracy) ? location.accuracy : null,
      updatedAt: asMillis(location.updatedAt)
    } : null
  };
});

export const submitRideSupportTicket = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const customerUid = request.auth.uid;
  const rideId = requiredString(request.data?.rideId, "rideId");
  const category = request.data?.category;
  const descriptionValue = request.data?.description;
  const allowed = ["driver_behaviour", "fare_or_payment", "lost_item", "safety", "ride_issue", "other"];
  if (typeof category !== "string" || !allowed.includes(category)) {
    throw new HttpsError("invalid-argument", "Choose a valid support category.");
  }
  if (typeof descriptionValue !== "string" || descriptionValue.trim().length < 10 || descriptionValue.trim().length > 1500) {
    throw new HttpsError("invalid-argument", "Describe the issue in 10 to 1500 characters.");
  }
  const rideRef = db.collection("rides").doc(rideId);
  const ticketRef = db.collection("supportTickets").doc();
  const auditRef = db.collection("rideAuditLogs").doc();
  await db.runTransaction(async (tx) => {
    const rideSnap = await tx.get(rideRef);
    if (!rideSnap.exists) throw new HttpsError("not-found", "Ride was not found.");
    const ride = rideSnap.data()!;
    if (ride.customerUid !== customerUid) throw new HttpsError("permission-denied", "You can only report your own ride.");
    tx.create(ticketRef, {
      rideId, customerUid,
      driverUid: typeof ride.driverUid === "string" ? ride.driverUid : null,
      category,
      description: descriptionValue.trim(),
      status: "open",
      refundStatus: "not_requested",
      refundAmount: null,
      adminNote: null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
    tx.create(auditRef, {
      rideId, actorUid: customerUid, actorRole: "customer",
      action: "ride_support_ticket_created", ticketId: ticketRef.id,
      category, createdAt: FieldValue.serverTimestamp()
    });
  });
  return { ok: true, ticketId: ticketRef.id, status: "open" };
});

export const listMySupportTickets = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const snapshot = await db.collection("supportTickets")
    .where("customerUid", "==", request.auth.uid)
    .orderBy("createdAt", "desc").limit(50).get();
  return { tickets: snapshot.docs.map(doc => {
    const data = doc.data();
    return {
      id: doc.id, rideId: data.rideId, category: data.category,
      description: data.description, status: data.status,
      refundStatus: data.refundStatus, refundAmount: data.refundAmount,
      adminNote: data.adminNote,
      createdAt: asMillis(data.createdAt) || null
    };
  }) };
});

export const listSupportTicketsAdmin = onCall(async (request) => {
  requireAdmin(request);
  const snapshot = await db.collection("supportTickets")
    .orderBy("createdAt", "desc").limit(200).get();
  return { tickets: snapshot.docs.map(doc => {
    const data = doc.data();
    return {
      id: doc.id, rideId: data.rideId, customerUid: data.customerUid,
      driverUid: data.driverUid, category: data.category,
      description: data.description, status: data.status,
      refundStatus: data.refundStatus, refundAmount: data.refundAmount,
      adminNote: data.adminNote, createdAt: asMillis(data.createdAt) || null
    };
  }) };
});

export const updateSupportTicketAdmin = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const ticketId = requiredString(request.data?.ticketId, "ticketId");
  const status = request.data?.status;
  const refundStatus = request.data?.refundStatus;
  const adminNoteValue = request.data?.adminNote;
  const refundAmount = request.data?.refundAmount;
  if (!["open", "investigating", "resolved", "rejected"].includes(status)) {
    throw new HttpsError("invalid-argument", "Invalid ticket status.");
  }
  if (!["not_requested", "under_review", "approved", "declined", "processed"].includes(refundStatus)) {
    throw new HttpsError("invalid-argument", "Invalid refund status.");
  }
  if (typeof adminNoteValue !== "string" || adminNoteValue.trim().length < 3 || adminNoteValue.trim().length > 1000) {
    throw new HttpsError("invalid-argument", "Admin note must be 3 to 1000 characters.");
  }
  if (refundAmount !== null && refundAmount !== undefined &&
      (typeof refundAmount !== "number" || !Number.isFinite(refundAmount) || refundAmount < 0 || refundAmount > 100000)) {
    throw new HttpsError("invalid-argument", "Invalid refund amount.");
  }
  const ref = db.collection("supportTickets").doc(ticketId);
  const auditRef = db.collection("adminAuditLogs").doc();
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "Support ticket not found.");
    tx.update(ref, {
      status, refundStatus,
      refundAmount: refundAmount ?? null,
      adminNote: adminNoteValue.trim(),
      updatedBy: adminUid,
      updatedAt: FieldValue.serverTimestamp()
    });
    tx.create(auditRef, {
      actorUid: adminUid, action: "support_ticket_updated",
      ticketId, status, refundStatus, refundAmount: refundAmount ?? null,
      createdAt: FieldValue.serverTimestamp()
    });
  });
  return { ok: true, ticketId, status, refundStatus };
});

export const submitCustomerRideReview = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const customerUid = request.auth.uid;
  const rideId = requiredString(request.data?.rideId, "rideId");
  const rating = request.data?.rating;
  const commentValue = request.data?.comment;
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new HttpsError("invalid-argument", "Choose a rating from 1 to 5 stars.");
  }
  if (typeof commentValue !== "string" || commentValue.trim().length > 500) {
    throw new HttpsError("invalid-argument", "Review must be 500 characters or fewer.");
  }
  const rideRef = db.collection("rides").doc(rideId);
  const reviewRef = db.collection("rideReviews").doc(rideId);
  const auditRef = db.collection("rideAuditLogs").doc();
  let driverUid = "";
  await db.runTransaction(async (tx) => {
    const rideSnap = await tx.get(rideRef);
    if (!rideSnap.exists) throw new HttpsError("not-found", "Ride was not found.");
    const ride = rideSnap.data()!;
    if (ride.customerUid !== customerUid) {
      throw new HttpsError("permission-denied", "You can only review your own ride.");
    }
    if (ride.status !== "completed" || typeof ride.driverUid !== "string") {
      throw new HttpsError("failed-precondition", "You can review only a completed ride with an assigned driver.");
    }
    const existing = await tx.get(reviewRef);
    if (existing.exists) throw new HttpsError("already-exists", "This ride has already been reviewed.");
    driverUid = ride.driverUid;
    const driverRef = db.collection("driverApplications").doc(driverUid);
    const driverSnap = await tx.get(driverRef);
    if (!driverSnap.exists || driverSnap.get("reviewStatus") !== "approved") {
      throw new HttpsError("failed-precondition", "Verified driver profile is unavailable.");
    }
    const driver = driverSnap.data()!;
    const previousCount = Number.isInteger(driver.ratingCount) ? driver.ratingCount : 0;
    const previousTotal = typeof driver.ratingTotal === "number" ? driver.ratingTotal : 0;
    const ratingCount = previousCount + 1;
    const ratingTotal = previousTotal + rating;
    tx.update(driverRef, {
      ratingCount, ratingTotal,
      averageRating: Math.round((ratingTotal / ratingCount) * 100) / 100,
      updatedAt: FieldValue.serverTimestamp()
    });
    tx.create(reviewRef, {
      rideId, customerUid, driverUid, rating, comment: commentValue.trim(),
      createdAt: FieldValue.serverTimestamp()
    });
    tx.update(rideRef, { reviewSubmitted: true, reviewRating: rating, reviewSubmittedAt: FieldValue.serverTimestamp() });
    tx.create(auditRef, {
      rideId, actorUid: customerUid, actorRole: "customer", action: "ride_review_submitted",
      driverUid, rating, createdAt: FieldValue.serverTimestamp()
    });
  });
  return { ok: true, rideId, driverUid };
});

export const getCustomerRideDriverDetails = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const rideId = requiredString(request.data?.rideId, "rideId");
  const rideSnap = await db.collection("rides").doc(rideId).get();
  if (!rideSnap.exists) throw new HttpsError("not-found", "Ride was not found.");
  const ride = rideSnap.data()!;
  if (ride.customerUid !== request.auth.uid) {
    throw new HttpsError("permission-denied", "You can only view your own ride.");
  }
  if (!["driver_assigned", "driver_accepted", "in_progress"].includes(String(ride.status)) ||
      typeof ride.driverUid !== "string") {
    throw new HttpsError("failed-precondition", "Driver details are available after a driver is assigned.");
  }
  const driverSnap = await db.collection("driverApplications").doc(ride.driverUid).get();
  if (!driverSnap.exists || driverSnap.get("reviewStatus") !== "approved") {
    throw new HttpsError("not-found", "Verified driver details are not available.");
  }
  const driver = driverSnap.data()!;
  let profilePhotoUrl: string | null = null;
  const profilePhotoPath = driver.documents?.profilePhoto;
  if (typeof profilePhotoPath === "string" &&
      profilePhotoPath.startsWith(`driverDocuments/${ride.driverUid}/profilePhoto_`) &&
      !profilePhotoPath.includes("..")) {
    try {
      const [url] = await getStorage().bucket().file(profilePhotoPath).getSignedUrl({
        version: "v4", action: "read", expires: Date.now() + 5 * 60 * 1000
      });
      profilePhotoUrl = url;
    } catch {
      profilePhotoUrl = null;
    }
  }
  return {
    name: typeof driver.driverName === "string" ? driver.driverName : "Kokan Rides Driver",
    phone: typeof driver.phoneNumber === "string" ? driver.phoneNumber : null,
    vehicleNumber: typeof driver.vehicleNumber === "string" ? driver.vehicleNumber : null,
    vehicleModel: typeof driver.vehicleModel === "string" ? driver.vehicleModel : null,
    category: typeof driver.category === "string" ? driver.category : null,
    averageRating: typeof driver.averageRating === "number" ? driver.averageRating : null,
    ratingCount: Number.isInteger(driver.ratingCount) ? driver.ratingCount : 0,
    profilePhotoUrl
  };
});

export const listDriverCustomerReviews = onCall(async (request) => {
  requireAdmin(request);
  const driverUid = requiredString(request.data?.driverUid, "driverUid");
  const snapshot = await db.collection("rideReviews")
    .where("driverUid", "==", driverUid)
    .orderBy("createdAt", "desc")
    .limit(50)
    .get();
  return {
    reviews: snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        rideId: typeof data.rideId === "string" ? data.rideId : doc.id,
        rating: typeof data.rating === "number" ? data.rating : 0,
        comment: typeof data.comment === "string" ? data.comment : "",
        createdAt: asMillis(data.createdAt) || null
      };
    })
  };
});

export const listDriverManagement = onCall(async (request) => {
  requireAdmin(request);
  const snapshot = await db.collection("driverApplications")
    .orderBy("updatedAt", "desc")
    .limit(200)
    .get();
  return {
    drivers: snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        name: typeof data.driverName === "string" ? data.driverName : "Unknown driver",
        phone: typeof data.phoneNumber === "string" ? data.phoneNumber : "",
        category: typeof data.category === "string" ? data.category : "",
        vehicleSubtype: typeof data.vehicleSubtype === "string" ? data.vehicleSubtype : null,
        vehicle: typeof data.vehicleNumber === "string" ? data.vehicleNumber : "",
        vehicleModel: typeof data.vehicleModel === "string" ? data.vehicleModel : "",
        reviewStatus: typeof data.reviewStatus === "string" ? data.reviewStatus : "pending",
        accountStatus: typeof data.accountStatus === "string" ? data.accountStatus : "active",
        averageRating: typeof data.averageRating === "number" ? data.averageRating : null,
        ratingCount: Number.isInteger(data.ratingCount) ? data.ratingCount : 0,
        updatedAt: data.updatedAt?.toMillis?.() ?? null
      };
    })
  };
});

export const setDriverAccountStatus = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const driverUid = requiredString(request.data?.driverUid, "driverUid");
  const status = request.data?.status;
  if (status !== "active" && status !== "suspended") {
    throw new HttpsError("invalid-argument", "Account status must be active or suspended.");
  }
  const reasonValue = request.data?.reason;
  if (typeof reasonValue !== "string" || reasonValue.trim().length === 0 || reasonValue.trim().length > 500) {
    throw new HttpsError("invalid-argument", "A reason between 1 and 500 characters is required.");
  }
  const reason = reasonValue.trim();

  const driverRef = db.collection("driverApplications").doc(driverUid);
  const userRef = db.collection("users").doc(driverUid);
  const auditRef = db.collection("adminAuditLogs").doc();
  await db.runTransaction(async (tx) => {
    const driverSnap = await tx.get(driverRef);
    if (!driverSnap.exists) throw new HttpsError("not-found", "Driver application was not found.");
    if (driverSnap.get("reviewStatus") !== "approved") {
      throw new HttpsError("failed-precondition", "Only approved drivers can be activated or suspended.");
    }
    tx.set(driverRef, {
      accountStatus: status,
      accountStatusReason: reason,
      accountStatusChangedBy: adminUid,
      accountStatusChangedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    tx.set(userRef, {
      driverAccountStatus: status,
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    tx.create(auditRef, {
      actorUid: adminUid,
      action: status === "suspended" ? "driver_suspended" : "driver_reactivated",
      targetUid: driverUid,
      reason,
      createdAt: FieldValue.serverTimestamp()
    });
  });
  return { ok: true, driverUid, status };
});

/**
 * Creates a short-lived indicative quote using a server-computed Google route.
 * The client supplies coordinates only; distance, duration and price are
 * calculated here and must never be trusted from the client.
 */

export const searchRidePlaces = onCall({ secrets: [googleMapsServerKey] }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const query = requiredString(request.data?.query, "query");
  if (query.length < 2 || query.length > 120) {
    throw new HttpsError("invalid-argument", "Search must contain 2 to 120 characters.");
  }
  const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": googleMapsServerKey.value(),
      "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location,places.types"
    },
    body: JSON.stringify({
      textQuery: query,
      languageCode: "en",
      regionCode: "IN",
      maxResultCount: 8
    })
  });
  if (!response.ok) {
    throw new HttpsError("unavailable", "Place search is temporarily unavailable.");
  }
  const data = await response.json() as {
    places?: Array<{
      id?: string;
      displayName?: { text?: string };
      formattedAddress?: string;
      location?: { latitude?: number; longitude?: number };
      types?: string[];
    }>
  };
  return {
    places: (data.places ?? []).flatMap((place) => {
      const latitude = place.location?.latitude;
      const longitude = place.location?.longitude;
      if (!place.id || typeof latitude !== "number" || typeof longitude !== "number") return [];
      return [{
        placeId: place.id,
        name: place.displayName?.text ?? "Unnamed place",
        address: place.formattedAddress ?? "",
        latitude,
        longitude,
        isRailwayStation: (place.types ?? []).some((type) => type.includes("train_station") || type.includes("transit_station"))
      }];
    })
  };
});

export const createFareQuote = onCall(
  { secrets: [googleMapsServerKey] },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
    const category = request.data?.category as RideCategory;
    if (!allowedCategories.includes(category)) {
      throw new HttpsError("invalid-argument", "Unsupported ride category.");
    }
    const pickup = request.data?.pickup;
    const drop = request.data?.drop;
    const validPoint = (point: any) => point && typeof point.latitude === "number" &&
      typeof point.longitude === "number" && Number.isFinite(point.latitude) &&
      Number.isFinite(point.longitude) && point.latitude >= -90 && point.latitude <= 90 &&
      point.longitude >= -180 && point.longitude <= 180;
    if (!validPoint(pickup) || !validPoint(drop)) {
      throw new HttpsError("invalid-argument", "Valid pickup and drop coordinates are required.");
    }
    const apiKey = googleMapsServerKey.value();
    if (!apiKey) throw new HttpsError("failed-precondition", "Google Maps server key is not configured.");

    const routeResponse = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "routes.distanceMeters,routes.duration"
      },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude: pickup.latitude, longitude: pickup.longitude } } },
        destination: { location: { latLng: { latitude: drop.latitude, longitude: drop.longitude } } },
        travelMode: "DRIVE",
        routingPreference: "TRAFFIC_AWARE",
        units: "METRIC"
      })
    });
    if (!routeResponse.ok) {
      throw new HttpsError("unavailable", "Route service could not calculate this journey.");
    }
    const routeData = await routeResponse.json() as {
      routes?: Array<{ distanceMeters?: number; duration?: string }>;
    };
    const route = routeData.routes?.[0];
    if (!route || typeof route.distanceMeters !== "number" || typeof route.duration !== "string") {
      throw new HttpsError("not-found", "No drivable route was found for these locations.");
    }
    const durationSeconds = Number.parseFloat(route.duration.replace(/s$/, ""));
    if (!Number.isFinite(durationSeconds) || durationSeconds < 0 ||
        route.distanceMeters <= 0 || route.distanceMeters > 1000000) {
      throw new HttpsError("failed-precondition", "The calculated route is outside supported limits.");
    }

    const fareSnapshot = await db.collection("fareConfigs")
      .where("status", "==", "published")
      .where("category", "==", category)
      .orderBy("createdAt", "desc")
      .limit(1).get();
    if (fareSnapshot.empty) {
      throw new HttpsError("failed-precondition", "Fare has not been configured for this ride category.");
    }
    const config = fareSnapshot.docs[0].data();
    const numbers = ["baseFare", "perKm", "perMinute", "minimumFare"] as const;
    for (const field of numbers) {
      if (typeof config[field] !== "number" || !Number.isFinite(config[field]) || config[field] < 0) {
        throw new HttpsError("failed-precondition", "Published fare configuration is invalid.");
      }
    }
    const distanceKm = route.distanceMeters / 1000;
    const durationMinutes = durationSeconds / 60;
    const calculated = Math.max(
      config.minimumFare as number,
      (config.baseFare as number) + distanceKm * (config.perKm as number) +
        durationMinutes * (config.perMinute as number)
    );
    const fare = Math.ceil(calculated);
    const now = Date.now();
    const quoteRef = db.collection("fareQuotes").doc();
    await quoteRef.set({
      uid: request.auth.uid,
      category,
      pickup: { latitude: pickup.latitude, longitude: pickup.longitude },
      drop: { latitude: drop.latitude, longitude: drop.longitude },
      distanceMeters: route.distanceMeters,
      durationSeconds: Math.ceil(durationSeconds),
      fare,
      currency: "INR",
      fareConfigId: fareSnapshot.docs[0].id,
      commissionPercent: typeof config.commissionPercent === "number" ? config.commissionPercent : 0,
      status: "quoted",
      createdAt: FieldValue.serverTimestamp(),
      expiresAt: new Date(now + 2 * 60 * 1000)
    });
    return {
      quoteId: quoteRef.id,
      category,
      distanceMeters: route.distanceMeters,
      durationSeconds: Math.ceil(durationSeconds),
      fare,
      currency: "INR",
      expiresAt: now + 2 * 60 * 1000
    };
  }
);

/**
 * Turns one unexpired, customer-owned fare quote into a ride request.
 * The client cannot supply or change the fare, distance, duration or ride state.
 */

export const registerMyDeviceToken = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const token = requiredString(request.data?.token, "token");
  const platform = request.data?.platform;
  if (token.length < 30 || token.length > 4096 || (platform !== "android" && platform !== "ios")) {
    throw new HttpsError("invalid-argument", "Invalid device token or platform.");
  }
  const tokenId = createHash("sha256").update(token).digest("hex");
  await db.collection("users").doc(request.auth.uid).collection("deviceTokens").doc(tokenId).set({
    token, platform, updatedAt: FieldValue.serverTimestamp()
  }, { merge: true });
  return { ok: true };
});

export const unregisterMyDeviceToken = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const token = requiredString(request.data?.token, "token");
  const tokenId = createHash("sha256").update(token).digest("hex");
  await db.collection("users").doc(request.auth.uid).collection("deviceTokens").doc(tokenId).delete();
  return { ok: true };
});

export const createRideBooking = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const quoteId = requiredString(request.data?.quoteId, "quoteId");
  const bookingType = request.data?.bookingType === "scheduled" ? "scheduled" : "now";
  let scheduledAt: Date | null = null;
  if (bookingType === "scheduled") {
    const rawScheduledAt = request.data?.scheduledAt;
    if (typeof rawScheduledAt !== "number" || !Number.isFinite(rawScheduledAt)) {
      throw new HttpsError("invalid-argument", "A valid scheduled date and time is required.");
    }
    scheduledAt = new Date(rawScheduledAt);
    const minimum = Date.now() + 30 * 60 * 1000;
    const maximum = Date.now() + 30 * 24 * 60 * 60 * 1000;
    if (scheduledAt.getTime() < minimum || scheduledAt.getTime() > maximum) {
      throw new HttpsError("invalid-argument", "Schedule rides at least 30 minutes and no more than 30 days ahead.");
    }
  }
  if (!/^[A-Za-z0-9_-]{10,150}$/.test(quoteId)) {
    throw new HttpsError("invalid-argument", "Invalid quote reference.");
  }
  const quoteRef = db.collection("fareQuotes").doc(quoteId);
  const rideRef = db.collection("rides").doc();
  const auditRef = db.collection("rideAuditLogs").doc();

  await db.runTransaction(async (tx) => {
    const customerSnap = await tx.get(db.collection("users").doc(request.auth!.uid));
    if (customerSnap.exists && customerSnap.get("accountStatus") === "suspended") {
      throw new HttpsError("permission-denied", "This customer account is suspended. Contact Kokan Rides support.");
    }
    const quoteSnap = await tx.get(quoteRef);
    if (!quoteSnap.exists) throw new HttpsError("not-found", "Fare quote was not found.");
    const quote = quoteSnap.data()!;
    if (quote.uid !== request.auth!.uid) {
      throw new HttpsError("permission-denied", "This fare quote belongs to another account.");
    }
    if (quote.status !== "quoted") {
      throw new HttpsError("failed-precondition", "This fare quote has already been used.");
    }
    const expiry = quote.expiresAt?.toMillis?.() ??
      (quote.expiresAt instanceof Date ? quote.expiresAt.getTime() : 0);
    if (!expiry || expiry <= Date.now()) {
      throw new HttpsError("deadline-exceeded", "Fare quote expired. Please calculate a new estimate.");
    }
    if (!allowedCategories.includes(quote.category as RideCategory) ||
        typeof quote.fare !== "number" || !Number.isFinite(quote.fare) || quote.fare <= 0 ||
        typeof quote.distanceMeters !== "number" || typeof quote.durationSeconds !== "number" ||
        !quote.pickup || !quote.drop || typeof quote.fareConfigId !== "string") {
      throw new HttpsError("failed-precondition", "Fare quote data is incomplete.");
    }

    tx.create(rideRef, {
      customerUid: request.auth!.uid,
      category: quote.category,
      pickup: quote.pickup,
      drop: quote.drop,
      distanceMeters: quote.distanceMeters,
      estimatedDurationSeconds: quote.durationSeconds,
      fareSnapshot: {
        quoteId,
        fareConfigId: quote.fareConfigId,
        commissionPercent: typeof quote.commissionPercent === "number" ? quote.commissionPercent : 0,
        quotedFare: quote.fare,
        currency: quote.currency ?? "INR",
        quotedAt: quote.createdAt ?? FieldValue.serverTimestamp()
      },
      bookingType,
      scheduledAt: scheduledAt ? scheduledAt : null,
      status: bookingType === "scheduled" ? "scheduled" : "searching",
      paymentStatus: "pending",
      paymentMethod: null,
      driverUid: null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
    tx.update(quoteRef, {
      status: "used",
      bookingId: rideRef.id,
      usedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
    const customerNotificationRef = db.collection("users").doc(request.auth!.uid).collection("notifications").doc();
    tx.create(customerNotificationRef, { title: "Ride booking created", body: "Your Kokan Rides booking has been created.", type: "ride_booking_created", rideId: rideRef.id, isRead: false, createdAt: FieldValue.serverTimestamp() });
    tx.create(auditRef, {
      rideId: rideRef.id,
      actorUid: request.auth!.uid,
      actorRole: "customer",
      action: bookingType === "scheduled" ? "ride_scheduled" : "ride_requested",
      bookingType,
      scheduledAt: scheduledAt ? scheduledAt : null,
      fromState: null,
      toState: bookingType === "scheduled" ? "scheduled" : "searching",
      createdAt: FieldValue.serverTimestamp()
    });
  });

  return { ok: true, rideId: rideRef.id, status: bookingType === "scheduled" ? "scheduled" : "searching", bookingType };
});

export const cancelMyRide = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const uid = request.auth.uid;
  const rideId = requiredString(request.data?.rideId, "rideId");
  const reason = requiredString(request.data?.reason, "reason");
  if (reason.length > 500) throw new HttpsError("invalid-argument", "Reason must be 500 characters or fewer.");
  const actorRole = request.data?.actorRole;
  if (actorRole !== "customer" && actorRole !== "driver") throw new HttpsError("invalid-argument", "Invalid cancellation actor.");
  const ref = db.collection("rides").doc(rideId);
  const auditRef = db.collection("rideAuditLogs").doc();
  let result: Record<string, unknown> = {};
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "Ride not found.");
    const ride = snap.data()!;
    const isCustomer = actorRole === "customer" && ride.customerUid === uid;
    const isDriver = actorRole === "driver" && ride.driverUid === uid;
    if (!isCustomer && !isDriver) throw new HttpsError("permission-denied", "You are not allowed to cancel this ride.");
    const status = ride.status;
    const allowed = isCustomer
      ? ["scheduled", "searching", "driver_assigned", "driver_accepted"].includes(status)
      : ["driver_assigned", "driver_accepted"].includes(status);
    if (!allowed) throw new HttpsError("failed-precondition", "This ride can no longer be cancelled in its current status.");
    const fare = typeof ride.fareSnapshot?.quotedFare === "number" ? ride.fareSnapshot.quotedFare : 0;
    const fee = isCustomer && ["driver_assigned", "driver_accepted"].includes(status)
      ? Math.min(100, Math.round(fare * 0.10 * 100) / 100) : 0;
    const fromState = status;
    tx.update(ref, {
      status: "cancelled",
      cancelledBy: actorRole,
      cancellationReason: reason,
      cancelledAt: FieldValue.serverTimestamp(),
      cancellationFeeAmount: fee,
      cancellationFeeStatus: fee > 0 ? "pending_review" : "not_applicable",
      cancellationPolicyVersion: "2026-12-v1",
      updatedAt: FieldValue.serverTimestamp()
    });
    const otherUid = isCustomer ? (typeof ride.driverUid === "string" ? ride.driverUid : "") : (typeof ride.customerUid === "string" ? ride.customerUid : "");
    if (otherUid) {
      const notificationRef = db.collection("users").doc(otherUid).collection("notifications").doc();
      tx.create(notificationRef, { title: "Ride cancelled", body: "A ride you were connected to has been cancelled.", type: "ride_cancelled", rideId, isRead: false, createdAt: FieldValue.serverTimestamp() });
    }
    tx.create(auditRef, {
      rideId, actorUid: uid, actorRole,
      action: "ride_cancelled", fromState, toState: "cancelled",
      reason, cancellationFeeAmount: fee,
      createdAt: FieldValue.serverTimestamp()
    });
    result = { ok: true, rideId, status: "cancelled", cancellationFeeAmount: fee,
      cancellationFeeStatus: fee > 0 ? "pending_review" : "not_applicable" };
  });
  return result;
});

export const listCancellationCasesAdmin = onCall(async (request) => {
  requireAdmin(request);
  const snapshot = await db.collection("rides")
    .where("status", "==", "cancelled")
    .orderBy("cancelledAt", "desc").limit(200).get();
  return { cases: snapshot.docs.map(doc => {
    const data = doc.data();
    return {
      rideId: doc.id, customerUid: data.customerUid,
      driverUid: data.driverUid ?? null, cancelledBy: data.cancelledBy ?? null,
      reason: data.cancellationReason ?? "", feeAmount: data.cancellationFeeAmount ?? 0,
      feeStatus: data.cancellationFeeStatus ?? "not_applicable",
      cancelledAt: data.cancelledAt?.toMillis?.() ?? null
    };
  }) };
});

export const updateCancellationFeeReviewAdmin = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const rideId = requiredString(request.data?.rideId, "rideId");
  const feeStatus = request.data?.feeStatus;
  const note = requiredString(request.data?.note, "note");
  if (!["waived", "upheld", "not_applicable"].includes(feeStatus)) {
    throw new HttpsError("invalid-argument", "Invalid cancellation fee decision.");
  }
  if (note.length > 1000) throw new HttpsError("invalid-argument", "Note is too long.");
  const ref = db.collection("rides").doc(rideId);
  const auditRef = db.collection("adminAuditLogs").doc();
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.data()?.status !== "cancelled") throw new HttpsError("not-found", "Cancelled ride not found.");
    tx.update(ref, {
      cancellationFeeStatus: feeStatus,
      cancellationFeeAdminNote: note,
      cancellationFeeReviewedBy: adminUid,
      cancellationFeeReviewedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
    tx.create(auditRef, {
      actorUid: adminUid, action: "cancellation_fee_reviewed",
      rideId, feeStatus, note, createdAt: FieldValue.serverTimestamp()
    });
  });
  return { ok: true, rideId, feeStatus };
});

export const getPublishedFareConfigs = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const snapshot = await db.collection("fareConfigs")
    .where("status", "==", "published")
    .orderBy("createdAt", "desc")
    .limit(100)
    .get();
  const latest = new Map<string, Record<string, unknown>>();
  for (const doc of snapshot.docs) {
    const data = doc.data();
    const category = data.category;
    if (typeof category !== "string" || !allowedCategories.includes(category as RideCategory) || latest.has(category)) continue;
    latest.set(category, {
      category,
      baseFare: data.baseFare,
      perKm: data.perKm,
      perMinute: data.perMinute,
      minimumFare: data.minimumFare,
      waitingCharge: data.waitingCharge ?? 0,
      commissionPercent: data.commissionPercent,
      currency: "INR"
    });
  }
  return { fares: Array.from(latest.values()) };
});

export const publishFareConfig = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const category = request.data?.category as RideCategory;
  if (!allowedCategories.includes(category)) {
    throw new HttpsError("invalid-argument", "Unsupported ride category.");
  }
  const fields = ["baseFare", "perKm", "perMinute", "minimumFare", "commissionPercent", "waitingCharge"] as const;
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


const ecoSubtypeIdPattern = /^[a-z][a-z0-9_]{2,49}$/;

export const listEcoVehicleSubtypes = onCall(async (request) => {
  requireAdmin(request);
  const snapshot = await db.collection("ecoVehicleSubtypes").orderBy("createdAt", "asc").limit(100).get();
  return {
    subtypes: snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        name: typeof data.name === "string" ? data.name : doc.id,
        seatCapacity: typeof data.seatCapacity === "number" ? data.seatCapacity : null,
        imagePath: typeof data.imagePath === "string" ? data.imagePath : null,
        enabled: data.enabled === true,
        readiness: {
          fareConfigured: data.fareConfigured === true,
          documentProfileApproved: data.documentProfileApproved === true,
          serviceZoneApproved: data.serviceZoneApproved === true,
          legalReviewApproved: data.legalReviewApproved === true
        },
        createdAt: data.createdAt?.toMillis?.() ?? null
      };
    })
  };
});

export const createEcoVehicleSubtype = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const id = requiredString(request.data?.id, "id").toLowerCase();
  if (!ecoSubtypeIdPattern.test(id)) {
    throw new HttpsError("invalid-argument", "Use a lowercase ID with letters, numbers and underscores.");
  }
  const name = requiredString(request.data?.name, "name");
  const seatCapacity = request.data?.seatCapacity;
  if (!Number.isInteger(seatCapacity) || seatCapacity < 1 || seatCapacity > 20) {
    throw new HttpsError("invalid-argument", "Seat capacity must be a whole number from 1 to 20.");
  }
  const imagePath = typeof request.data?.imagePath === "string" ? request.data.imagePath.trim() : "";
  if (imagePath && (!imagePath.startsWith("vehicleCatalog/eco/") || imagePath.includes("..") || imagePath.includes("\\\\"))) {
    throw new HttpsError("invalid-argument", "Vehicle image must use the private vehicleCatalog/eco/ path.");
  }
  const ref = db.collection("ecoVehicleSubtypes").doc(id);
  const auditRef = db.collection("adminAuditLogs").doc();
  await db.runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    if (existing.exists) throw new HttpsError("already-exists", "This vehicle type ID already exists.");
    tx.create(ref, {
      name,
      seatCapacity,
      imagePath: imagePath || null,
      enabled: false,
      fareConfigured: false,
      documentProfileApproved: false,
      serviceZoneApproved: false,
      legalReviewApproved: false,
      createdBy: adminUid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
    tx.create(auditRef, {
      actorUid: adminUid,
      action: "eco_vehicle_subtype_created",
      targetId: id,
      name,
      createdAt: FieldValue.serverTimestamp()
    });
  });
  return { ok: true, id, enabled: false };
});

export const setEcoVehicleSubtypeStatus = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const id = requiredString(request.data?.id, "id").toLowerCase();
  const enabled = request.data?.enabled;
  const reason = requiredString(request.data?.reason, "reason");
  if (typeof enabled !== "boolean") throw new HttpsError("invalid-argument", "Enabled must be true or false.");
  const ref = db.collection("ecoVehicleSubtypes").doc(id);
  const auditRef = db.collection("adminAuditLogs").doc();
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "Vehicle type was not found.");
    if (enabled) {
      const data = snap.data()!;
      if (data.fareConfigured !== true || data.documentProfileApproved !== true ||
          data.serviceZoneApproved !== true || data.legalReviewApproved !== true) {
        throw new HttpsError("failed-precondition", "Cannot activate: fare, document profile, service zone and legal review must all be approved first.");
      }
    }
    tx.update(ref, {
      enabled,
      statusReason: reason,
      updatedBy: adminUid,
      updatedAt: FieldValue.serverTimestamp()
    });
    tx.create(auditRef, {
      actorUid: adminUid,
      action: enabled ? "eco_vehicle_subtype_enabled" : "eco_vehicle_subtype_disabled",
      targetId: id,
      reason,
      createdAt: FieldValue.serverTimestamp()
    });
  });
  return { ok: true, id, enabled };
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

  requireAdmin(request);
  const snapshot = await db.collection("adminAnnouncements").orderBy("createdAt", "desc").limit(100).get();
  return { announcements: snapshot.docs.map(doc => {
    const d = doc.data();
    return { id: doc.id, title: String(d.title ?? ""), body: String(d.body ?? ""), audience: String(d.audience ?? "all"), recipientCount: Number(d.recipientCount ?? 0), createdAt: asMillis(d.createdAt), delivery: String(d.delivery ?? "in_app") };
  }) };
});

export const listMyNotifications = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const snapshot = await db.collection("users").doc(request.auth.uid).collection("notifications")
    .orderBy("createdAt", "desc").limit(100).get();
  return { notifications: snapshot.docs.map(doc => {
    const d = doc.data();
    return { id: doc.id, title: String(d.title ?? "Kokan Rides update"), body: String(d.body ?? ""),
      type: String(d.type ?? "general"), rideId: d.rideId ?? null, isRead: d.isRead === true,
      createdAt: asMillis(d.createdAt) };
  }) };
});

export const markMyNotificationRead = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const notificationId = requiredString(request.data?.notificationId, "notificationId");
  const ref = db.collection("users").doc(request.auth.uid).collection("notifications").doc(notificationId);
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "Notification not found.");
    tx.update(ref, { isRead: true, readAt: FieldValue.serverTimestamp() });
  });
  return { ok: true, notificationId };
});

export const listMyDriverPayoutHistory = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const snapshot = await db.collection("driverEarnings").where("driverUid", "==", request.auth.uid)
    .where("payoutStatus", "==", "paid").orderBy("paidAt", "desc").limit(100).get();
  return { payouts: snapshot.docs.map(doc => {
    const d = doc.data();
    return {
      rideId: String(d.rideId ?? doc.id),
      amount: Number(d.driverGrossEarning ?? 0),
      payoutReference: d.payoutReference ?? null,
      paidAt: asMillis(d.paidAt),
      paymentMethod: String(d.paymentMethod ?? "unknown"),
      approvedBy: d.payoutApprovedBy ?? null
    };
  }) };
});

export const getMyDriverEarningsStatement = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const uid = request.auth.uid;
  const snapshot = await db.collection("driverEarnings").where("driverUid", "==", uid)
    .orderBy("createdAt", "desc").limit(500).get();
  const now = Date.now();
  const weekCutoff = now - 7 * 24 * 60 * 60 * 1000;
  const monthCutoff = now - 30 * 24 * 60 * 60 * 1000;
  const rows = snapshot.docs.map(doc => {
    const d = doc.data();
    return {
      rideId: String(d.rideId ?? doc.id), createdAt: asMillis(d.createdAt),
      grossFare: Number(d.grossFare ?? 0), platformFee: Number(d.platformFee ?? 0),
      driverGrossEarning: Number(d.driverGrossEarning ?? 0),
      paymentMethod: String(d.paymentMethod ?? "unknown"),
      paymentStatus: String(d.paymentStatus ?? "pending_confirmation"),
      payoutStatus: String(d.payoutStatus ?? "not_ready"),
      payoutReference: d.payoutReference ?? null
    };
  });
  const summarize = (items: typeof rows) => ({
    rides: items.length,
    recorded: Math.round(items.reduce((sum, d) => sum + d.driverGrossEarning, 0) * 100) / 100,
    paid: Math.round(items.filter(d => d.payoutStatus === "paid").reduce((sum, d) => sum + d.driverGrossEarning, 0) * 100) / 100,
    pending: Math.round(items.filter(d => d.payoutStatus !== "paid").reduce((sum, d) => sum + d.driverGrossEarning, 0) * 100) / 100
  });
  return {
    generatedAt: now,
    periods: {
      last7Days: summarize(rows.filter(d => d.createdAt >= weekCutoff)),
      last30Days: summarize(rows.filter(d => d.createdAt >= monthCutoff)),
      recordsFetched: rows.length
    },
    earnings: rows
  };
});

export const listDriverEarningsAdmin = onCall(async (request) => {
  requireAdmin(request);
  const snapshot = await db.collection("driverEarnings").orderBy("createdAt", "desc").limit(200).get();
  return { earnings: snapshot.docs.map(doc => { const d = doc.data(); return { rideId: d.rideId, driverUid: d.driverUid, grossFare: d.grossFare, commissionPercent: d.commissionPercent, platformFee: d.platformFee, driverGrossEarning: d.driverGrossEarning, paymentMethod: d.paymentMethod, paymentStatus: d.paymentStatus, payoutStatus: d.payoutStatus, payoutReference: d.payoutReference ?? null, payoutPreparedBy: d.payoutPreparedBy ?? null, payoutApprovedBy: d.payoutApprovedBy ?? null, createdAt: d.createdAt?.toMillis?.() ?? null }; }) };
});

export const getDriverSettlementSummaryAdmin = onCall(async (request) => {
  requireAdmin(request);
  const snapshot = await db.collection("driverEarnings").orderBy("createdAt", "desc").limit(1000).get();
  const byDriver = new Map<string, { driverUid: string; rides: number; grossFare: number; driverEarning: number; paid: number; pending: number; disputed: number }>();
  for (const doc of snapshot.docs) {
    const d = doc.data();
    const uid = String(d.driverUid ?? "");
    if (!uid) continue;
    const row = byDriver.get(uid) ?? { driverUid: uid, rides: 0, grossFare: 0, driverEarning: 0, paid: 0, pending: 0, disputed: 0 };
    const earning = Number(d.driverGrossEarning ?? 0);
    row.rides += 1;
    row.grossFare += Number(d.grossFare ?? 0);
    row.driverEarning += earning;
    if (d.payoutStatus === "paid") row.paid += earning;
    else row.pending += earning;
    if (d.paymentStatus === "disputed") row.disputed += 1;
    byDriver.set(uid, row);
  }
  return {
    recordsScanned: snapshot.size,
    drivers: [...byDriver.values()].map(d => ({
      ...d,
      grossFare: Math.round(d.grossFare * 100) / 100,
      driverEarning: Math.round(d.driverEarning * 100) / 100,
      paid: Math.round(d.paid * 100) / 100,
      pending: Math.round(d.pending * 100) / 100
    })).sort((a, b) => b.pending - a.pending)
  };
});

export const updateDriverEarningAdmin = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const rideId = requiredString(request.data?.rideId, "rideId");
  const paymentStatus = request.data?.paymentStatus;
  const payoutStatus = request.data?.payoutStatus;
  const payoutReference = typeof request.data?.payoutReference === "string" ? request.data.payoutReference.trim() : "";
  const note = requiredString(request.data?.note, "note");
  if (!["pending_confirmation", "confirmed", "disputed"].includes(paymentStatus)) throw new HttpsError("invalid-argument", "Invalid payment status.");
  if (!["not_ready", "ready", "paid", "on_hold"].includes(payoutStatus)) throw new HttpsError("invalid-argument", "Invalid payout status.");
  if (payoutReference.length > 120) throw new HttpsError("invalid-argument", "Payout reference is too long.");
  if (payoutStatus === "paid" && (paymentStatus !== "confirmed" || payoutReference.length < 4)) throw new HttpsError("failed-precondition", "Confirm customer payment and enter a payout reference before marking paid.");
  if (note.length > 1000) throw new HttpsError("invalid-argument", "Note is too long.");
  const earningRef = db.collection("driverEarnings").doc(rideId);
  const rideRef = db.collection("rides").doc(rideId);
  const auditRef = db.collection("adminAuditLogs").doc();

  const referenceKey = payoutReference ? encodeURIComponent(payoutReference.toLowerCase()) : "";
  const referenceRef = referenceKey ? db.collection("payoutReferenceClaims").doc(referenceKey) : null;
  let notifyDriverUid = "";
  await db.runTransaction(async tx => {
    const earningSnap = await tx.get(earningRef);
    if (!earningSnap.exists) throw new HttpsError("not-found", "Earning record not found.");
    const earning = earningSnap.data()!;
    notifyDriverUid = String(earning.driverUid ?? "");
    if (earning.payoutStatus === "paid") throw new HttpsError("failed-precondition", "A paid payout is locked and cannot be paid again or reset.");
    if (payoutStatus === "paid") {
      if (earning.payoutStatus !== "ready") throw new HttpsError("failed-precondition", "Payout must first be prepared as ready by an admin.");
      if (!earning.payoutPreparedBy || earning.payoutPreparedBy === adminUid) throw new HttpsError("permission-denied", "A different admin must approve and record the payout.");
      if (!referenceRef) throw new HttpsError("invalid-argument", "A payout reference is required.");
      const referenceSnap = await tx.get(referenceRef);
      if (referenceSnap.exists && referenceSnap.data()?.rideId !== rideId) throw new HttpsError("already-exists", "This payout reference has already been used.");
      tx.create(referenceRef, { rideId, driverUid: earning.driverUid, createdBy: adminUid, createdAt: FieldValue.serverTimestamp() });
    }
    tx.update(earningRef, {
      paymentStatus, payoutStatus, payoutReference: payoutReference || null, adminNote: note,
      updatedBy: adminUid, updatedAt: FieldValue.serverTimestamp(),
      ...(payoutStatus === "ready" ? { payoutPreparedBy: adminUid, payoutPreparedAt: FieldValue.serverTimestamp() } : {}),
      ...(payoutStatus === "paid" ? { payoutApprovedBy: adminUid, paidAt: FieldValue.serverTimestamp() } : {})
    });
    tx.update(rideRef, { paymentStatus: paymentStatus === "confirmed" ? "paid" : paymentStatus, updatedAt: FieldValue.serverTimestamp() });
    tx.create(auditRef, { actorUid: adminUid, action: "driver_earning_updated", rideId, driverUid: earning.driverUid, paymentStatus, payoutStatus, payoutReference: payoutReference || null, note, createdAt: FieldValue.serverTimestamp() });
    if (payoutStatus === "paid" && notifyDriverUid) {
      const driverNotificationRef = db.collection("users").doc(notifyDriverUid).collection("notifications").doc();
      tx.create(driverNotificationRef, { title: "Payout completed", body: "Your driver payout has been marked paid. Reference: " + payoutReference, type: "driver_payout_paid", rideId, isRead: false, createdAt: FieldValue.serverTimestamp() });
    }
  });
  if (payoutStatus === "paid" && notifyDriverUid) {
    await sendUserPush(notifyDriverUid, "Kokan Rides payout completed", "Your driver payout has been marked paid. Check payout history for the reference.", { type: "driver_payout_paid", rideId });
  }
  return { ok: true, rideId, paymentStatus, payoutStatus };
});
export const updateMyActiveRideLocation = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const driverUid = request.auth.uid;
  const rideId = requiredString(request.data?.rideId, "rideId");
  const latitude = request.data?.latitude;
  const longitude = request.data?.longitude;
  const accuracy = request.data?.accuracy;
  if (typeof latitude !== "number" || !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      typeof longitude !== "number" || !Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
      (accuracy !== undefined && (typeof accuracy !== "number" || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 1000))) {
    throw new HttpsError("invalid-argument", "Invalid location coordinates or accuracy.");
  }
  const rideRef = db.collection("rides").doc(rideId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(rideRef);
    if (!snap.exists) throw new HttpsError("not-found", "Ride was not found.");
    const ride = snap.data()!;
    if (ride.driverUid !== driverUid || ride.bookingType !== "scheduled" ||
        !["driver_accepted", "in_progress"].includes(String(ride.status))) {
      throw new HttpsError("permission-denied", "Only the assigned driver can share location for an accepted active ride.");
    }
    tx.update(rideRef, {
      driverLocation: { latitude, longitude, accuracy: accuracy ?? null, updatedAt: FieldValue.serverTimestamp() },
      updatedAt: FieldValue.serverTimestamp()
    });
  });
  return { ok: true, rideId };
});

export const getCustomerRideTracking = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const rideId = requiredString(request.data?.rideId, "rideId");
  const snap = await db.collection("rides").doc(rideId).get();
  if (!snap.exists) throw new HttpsError("not-found", "Ride was not found.");
  const ride = snap.data()!;
  if (ride.customerUid !== request.auth.uid) {
    throw new HttpsError("permission-denied", "You can only view your own ride.");
  }
  const location = ride.driverLocation;
  const validLocation = location && typeof location.latitude === "number" &&
    typeof location.longitude === "number" && location.updatedAt;
  return {
    rideId,
    status: typeof ride.status === "string" ? ride.status : "unknown",
    driverUid: typeof ride.driverUid === "string" ? ride.driverUid : null,
    driverLocation: validLocation ? {
      latitude: location.latitude,
      longitude: location.longitude,
      accuracy: typeof location.accuracy === "number" ? location.accuracy : null,
      updatedAt: asMillis(location.updatedAt)
    } : null
  };
});

export const submitRideSupportTicket = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const customerUid = request.auth.uid;
  const rideId = requiredString(request.data?.rideId, "rideId");
  const category = request.data?.category;
  const descriptionValue = request.data?.description;
  const allowed = ["driver_behaviour", "fare_or_payment", "lost_item", "safety", "ride_issue", "other"];
  if (typeof category !== "string" || !allowed.includes(category)) {
    throw new HttpsError("invalid-argument", "Choose a valid support category.");
  }
  if (typeof descriptionValue !== "string" || descriptionValue.trim().length < 10 || descriptionValue.trim().length > 1500) {
    throw new HttpsError("invalid-argument", "Describe the issue in 10 to 1500 characters.");
  }
  const rideRef = db.collection("rides").doc(rideId);
  const ticketRef = db.collection("supportTickets").doc();
  const auditRef = db.collection("rideAuditLogs").doc();
  await db.runTransaction(async (tx) => {
    const rideSnap = await tx.get(rideRef);
    if (!rideSnap.exists) throw new HttpsError("not-found", "Ride was not found.");
    const ride = rideSnap.data()!;
    if (ride.customerUid !== customerUid) throw new HttpsError("permission-denied", "You can only report your own ride.");
    tx.create(ticketRef, {
      rideId, customerUid,
      driverUid: typeof ride.driverUid === "string" ? ride.driverUid : null,
      category,
      description: descriptionValue.trim(),
      status: "open",
      refundStatus: "not_requested",
      refundAmount: null,
      adminNote: null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
    tx.create(auditRef, {
      rideId, actorUid: customerUid, actorRole: "customer",
      action: "ride_support_ticket_created", ticketId: ticketRef.id,
      category, createdAt: FieldValue.serverTimestamp()
    });
  });
  return { ok: true, ticketId: ticketRef.id, status: "open" };
});

export const listMySupportTickets = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const snapshot = await db.collection("supportTickets")
    .where("customerUid", "==", request.auth.uid)
    .orderBy("createdAt", "desc").limit(50).get();
  return { tickets: snapshot.docs.map(doc => {
    const data = doc.data();
    return {
      id: doc.id, rideId: data.rideId, category: data.category,
      description: data.description, status: data.status,
      refundStatus: data.refundStatus, refundAmount: data.refundAmount,
      adminNote: data.adminNote,
      createdAt: asMillis(data.createdAt) || null
    };
  }) };
});

export const listSupportTicketsAdmin = onCall(async (request) => {
  requireAdmin(request);
  const snapshot = await db.collection("supportTickets")
    .orderBy("createdAt", "desc").limit(200).get();
  return { tickets: snapshot.docs.map(doc => {
    const data = doc.data();
    return {
      id: doc.id, rideId: data.rideId, customerUid: data.customerUid,
      driverUid: data.driverUid, category: data.category,
      description: data.description, status: data.status,
      refundStatus: data.refundStatus, refundAmount: data.refundAmount,
      adminNote: data.adminNote, createdAt: asMillis(data.createdAt) || null
    };
  }) };
});

export const updateSupportTicketAdmin = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const ticketId = requiredString(request.data?.ticketId, "ticketId");
  const status = request.data?.status;
  const refundStatus = request.data?.refundStatus;
  const adminNoteValue = request.data?.adminNote;
  const refundAmount = request.data?.refundAmount;
  if (!["open", "investigating", "resolved", "rejected"].includes(status)) {
    throw new HttpsError("invalid-argument", "Invalid ticket status.");
  }
  if (!["not_requested", "under_review", "approved", "declined", "processed"].includes(refundStatus)) {
    throw new HttpsError("invalid-argument", "Invalid refund status.");
  }
  if (typeof adminNoteValue !== "string" || adminNoteValue.trim().length < 3 || adminNoteValue.trim().length > 1000) {
    throw new HttpsError("invalid-argument", "Admin note must be 3 to 1000 characters.");
  }
  if (refundAmount !== null && refundAmount !== undefined &&
      (typeof refundAmount !== "number" || !Number.isFinite(refundAmount) || refundAmount < 0 || refundAmount > 100000)) {
    throw new HttpsError("invalid-argument", "Invalid refund amount.");
  }
  const ref = db.collection("supportTickets").doc(ticketId);
  const auditRef = db.collection("adminAuditLogs").doc();
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "Support ticket not found.");
    tx.update(ref, {
      status, refundStatus,
      refundAmount: refundAmount ?? null,
      adminNote: adminNoteValue.trim(),
      updatedBy: adminUid,
      updatedAt: FieldValue.serverTimestamp()
    });
    tx.create(auditRef, {
      actorUid: adminUid, action: "support_ticket_updated",
      ticketId, status, refundStatus, refundAmount: refundAmount ?? null,
      createdAt: FieldValue.serverTimestamp()
    });
  });
  return { ok: true, ticketId, status, refundStatus };
});

export const submitCustomerRideReview = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const customerUid = request.auth.uid;
  const rideId = requiredString(request.data?.rideId, "rideId");
  const rating = request.data?.rating;
  const commentValue = request.data?.comment;
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new HttpsError("invalid-argument", "Choose a rating from 1 to 5 stars.");
  }
  if (typeof commentValue !== "string" || commentValue.trim().length > 500) {
    throw new HttpsError("invalid-argument", "Review must be 500 characters or fewer.");
  }
  const rideRef = db.collection("rides").doc(rideId);
  const reviewRef = db.collection("rideReviews").doc(rideId);
  const auditRef = db.collection("rideAuditLogs").doc();
  let driverUid = "";
  await db.runTransaction(async (tx) => {
    const rideSnap = await tx.get(rideRef);
    if (!rideSnap.exists) throw new HttpsError("not-found", "Ride was not found.");
    const ride = rideSnap.data()!;
    if (ride.customerUid !== customerUid) {
      throw new HttpsError("permission-denied", "You can only review your own ride.");
    }
    if (ride.status !== "completed" || typeof ride.driverUid !== "string") {
      throw new HttpsError("failed-precondition", "You can review only a completed ride with an assigned driver.");
    }
    const existing = await tx.get(reviewRef);
    if (existing.exists) throw new HttpsError("already-exists", "This ride has already been reviewed.");
    driverUid = ride.driverUid;
    const driverRef = db.collection("driverApplications").doc(driverUid);
    const driverSnap = await tx.get(driverRef);
    if (!driverSnap.exists || driverSnap.get("reviewStatus") !== "approved") {
      throw new HttpsError("failed-precondition", "Verified driver profile is unavailable.");
    }
    const driver = driverSnap.data()!;
    const previousCount = Number.isInteger(driver.ratingCount) ? driver.ratingCount : 0;
    const previousTotal = typeof driver.ratingTotal === "number" ? driver.ratingTotal : 0;
    const ratingCount = previousCount + 1;
    const ratingTotal = previousTotal + rating;
    tx.update(driverRef, {
      ratingCount, ratingTotal,
      averageRating: Math.round((ratingTotal / ratingCount) * 100) / 100,
      updatedAt: FieldValue.serverTimestamp()
    });
    tx.create(reviewRef, {
      rideId, customerUid, driverUid, rating, comment: commentValue.trim(),
      createdAt: FieldValue.serverTimestamp()
    });
    tx.update(rideRef, { reviewSubmitted: true, reviewRating: rating, reviewSubmittedAt: FieldValue.serverTimestamp() });
    tx.create(auditRef, {
      rideId, actorUid: customerUid, actorRole: "customer", action: "ride_review_submitted",
      driverUid, rating, createdAt: FieldValue.serverTimestamp()
    });
  });
  return { ok: true, rideId, driverUid };
});

export const getCustomerRideDriverDetails = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const rideId = requiredString(request.data?.rideId, "rideId");
  const rideSnap = await db.collection("rides").doc(rideId).get();
  if (!rideSnap.exists) throw new HttpsError("not-found", "Ride was not found.");
  const ride = rideSnap.data()!;
  if (ride.customerUid !== request.auth.uid) {
    throw new HttpsError("permission-denied", "You can only view your own ride.");
  }
  if (!["driver_assigned", "driver_accepted", "in_progress"].includes(String(ride.status)) ||
      typeof ride.driverUid !== "string") {
    throw new HttpsError("failed-precondition", "Driver details are available after a driver is assigned.");
  }
  const driverSnap = await db.collection("driverApplications").doc(ride.driverUid).get();
  if (!driverSnap.exists || driverSnap.get("reviewStatus") !== "approved") {
    throw new HttpsError("not-found", "Verified driver details are not available.");
  }
  const driver = driverSnap.data()!;
  let profilePhotoUrl: string | null = null;
  const profilePhotoPath = driver.documents?.profilePhoto;
  if (typeof profilePhotoPath === "string" &&
      profilePhotoPath.startsWith(`driverDocuments/${ride.driverUid}/profilePhoto_`) &&
      !profilePhotoPath.includes("..")) {
    try {
      const [url] = await getStorage().bucket().file(profilePhotoPath).getSignedUrl({
        version: "v4", action: "read", expires: Date.now() + 5 * 60 * 1000
      });
      profilePhotoUrl = url;
    } catch {
      profilePhotoUrl = null;
    }
  }
  return {
    name: typeof driver.driverName === "string" ? driver.driverName : "Kokan Rides Driver",
    phone: typeof driver.phoneNumber === "string" ? driver.phoneNumber : null,
    vehicleNumber: typeof driver.vehicleNumber === "string" ? driver.vehicleNumber : null,
    vehicleModel: typeof driver.vehicleModel === "string" ? driver.vehicleModel : null,
    category: typeof driver.category === "string" ? driver.category : null,
    averageRating: typeof driver.averageRating === "number" ? driver.averageRating : null,
    ratingCount: Number.isInteger(driver.ratingCount) ? driver.ratingCount : 0,
    profilePhotoUrl
  };
});

export const listDriverCustomerReviews = onCall(async (request) => {
  requireAdmin(request);
  const driverUid = requiredString(request.data?.driverUid, "driverUid");
  const snapshot = await db.collection("rideReviews")
    .where("driverUid", "==", driverUid)
    .orderBy("createdAt", "desc")
    .limit(50)
    .get();
  return {
    reviews: snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        rideId: typeof data.rideId === "string" ? data.rideId : doc.id,
        rating: typeof data.rating === "number" ? data.rating : 0,
        comment: typeof data.comment === "string" ? data.comment : "",
        createdAt: asMillis(data.createdAt) || null
      };
    })
  };
});

export const listDriverManagement = onCall(async (request) => {
  requireAdmin(request);
  const snapshot = await db.collection("driverApplications")
    .orderBy("updatedAt", "desc")
    .limit(200)
    .get();
  return {
    drivers: snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        name: typeof data.driverName === "string" ? data.driverName : "Unknown driver",
        phone: typeof data.phoneNumber === "string" ? data.phoneNumber : "",
        category: typeof data.category === "string" ? data.category : "",
        vehicleSubtype: typeof data.vehicleSubtype === "string" ? data.vehicleSubtype : null,
        vehicle: typeof data.vehicleNumber === "string" ? data.vehicleNumber : "",
        vehicleModel: typeof data.vehicleModel === "string" ? data.vehicleModel : "",
        reviewStatus: typeof data.reviewStatus === "string" ? data.reviewStatus : "pending",
        accountStatus: typeof data.accountStatus === "string" ? data.accountStatus : "active",
        averageRating: typeof data.averageRating === "number" ? data.averageRating : null,
        ratingCount: Number.isInteger(data.ratingCount) ? data.ratingCount : 0,
        updatedAt: data.updatedAt?.toMillis?.() ?? null
      };
    })
  };
});

export const setDriverAccountStatus = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const driverUid = requiredString(request.data?.driverUid, "driverUid");
  const status = request.data?.status;
  if (status !== "active" && status !== "suspended") {
    throw new HttpsError("invalid-argument", "Account status must be active or suspended.");
  }
  const reasonValue = request.data?.reason;
  if (typeof reasonValue !== "string" || reasonValue.trim().length === 0 || reasonValue.trim().length > 500) {
    throw new HttpsError("invalid-argument", "A reason between 1 and 500 characters is required.");
  }
  const reason = reasonValue.trim();

  const driverRef = db.collection("driverApplications").doc(driverUid);
  const userRef = db.collection("users").doc(driverUid);
  const auditRef = db.collection("adminAuditLogs").doc();
  await db.runTransaction(async (tx) => {
    const driverSnap = await tx.get(driverRef);
    if (!driverSnap.exists) throw new HttpsError("not-found", "Driver application was not found.");
    if (driverSnap.get("reviewStatus") !== "approved") {
      throw new HttpsError("failed-precondition", "Only approved drivers can be activated or suspended.");
    }
    tx.set(driverRef, {
      accountStatus: status,
      accountStatusReason: reason,
      accountStatusChangedBy: adminUid,
      accountStatusChangedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    tx.set(userRef, {
      driverAccountStatus: status,
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    tx.create(auditRef, {
      actorUid: adminUid,
      action: status === "suspended" ? "driver_suspended" : "driver_reactivated",
      targetUid: driverUid,
      reason,
      createdAt: FieldValue.serverTimestamp()
    });
  });
  return { ok: true, driverUid, status };
});

/**
 * Creates a short-lived indicative quote using a server-computed Google route.
 * The client supplies coordinates only; distance, duration and price are
 * calculated here and must never be trusted from the client.
 */

export const searchRidePlaces = onCall({ secrets: [googleMapsServerKey] }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const query = requiredString(request.data?.query, "query");
  if (query.length < 2 || query.length > 120) {
    throw new HttpsError("invalid-argument", "Search must contain 2 to 120 characters.");
  }
  const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": googleMapsServerKey.value(),
      "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location,places.types"
    },
    body: JSON.stringify({
      textQuery: query,
      languageCode: "en",
      regionCode: "IN",
      maxResultCount: 8
    })
  });
  if (!response.ok) {
    throw new HttpsError("unavailable", "Place search is temporarily unavailable.");
  }
  const data = await response.json() as {
    places?: Array<{
      id?: string;
      displayName?: { text?: string };
      formattedAddress?: string;
      location?: { latitude?: number; longitude?: number };
      types?: string[];
    }>
  };
  return {
    places: (data.places ?? []).flatMap((place) => {
      const latitude = place.location?.latitude;
      const longitude = place.location?.longitude;
      if (!place.id || typeof latitude !== "number" || typeof longitude !== "number") return [];
      return [{
        placeId: place.id,
        name: place.displayName?.text ?? "Unnamed place",
        address: place.formattedAddress ?? "",
        latitude,
        longitude,
        isRailwayStation: (place.types ?? []).some((type) => type.includes("train_station") || type.includes("transit_station"))
      }];
    })
  };
});

export const createFareQuote = onCall(
  { secrets: [googleMapsServerKey] },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
    const category = request.data?.category as RideCategory;
    if (!allowedCategories.includes(category)) {
      throw new HttpsError("invalid-argument", "Unsupported ride category.");
    }
    const pickup = request.data?.pickup;
    const drop = request.data?.drop;
    const validPoint = (point: any) => point && typeof point.latitude === "number" &&
      typeof point.longitude === "number" && Number.isFinite(point.latitude) &&
      Number.isFinite(point.longitude) && point.latitude >= -90 && point.latitude <= 90 &&
      point.longitude >= -180 && point.longitude <= 180;
    if (!validPoint(pickup) || !validPoint(drop)) {
      throw new HttpsError("invalid-argument", "Valid pickup and drop coordinates are required.");
    }
    const apiKey = googleMapsServerKey.value();
    if (!apiKey) throw new HttpsError("failed-precondition", "Google Maps server key is not configured.");

    const routeResponse = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "routes.distanceMeters,routes.duration"
      },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude: pickup.latitude, longitude: pickup.longitude } } },
        destination: { location: { latLng: { latitude: drop.latitude, longitude: drop.longitude } } },
        travelMode: "DRIVE",
        routingPreference: "TRAFFIC_AWARE",
        units: "METRIC"
      })
    });
    if (!routeResponse.ok) {
      throw new HttpsError("unavailable", "Route service could not calculate this journey.");
    }
    const routeData = await routeResponse.json() as {
      routes?: Array<{ distanceMeters?: number; duration?: string }>;
    };
    const route = routeData.routes?.[0];
    if (!route || typeof route.distanceMeters !== "number" || typeof route.duration !== "string") {
      throw new HttpsError("not-found", "No drivable route was found for these locations.");
    }
    const durationSeconds = Number.parseFloat(route.duration.replace(/s$/, ""));
    if (!Number.isFinite(durationSeconds) || durationSeconds < 0 ||
        route.distanceMeters <= 0 || route.distanceMeters > 1000000) {
      throw new HttpsError("failed-precondition", "The calculated route is outside supported limits.");
    }

    const fareSnapshot = await db.collection("fareConfigs")
      .where("status", "==", "published")
      .where("category", "==", category)
      .orderBy("createdAt", "desc")
      .limit(1).get();
    if (fareSnapshot.empty) {
      throw new HttpsError("failed-precondition", "Fare has not been configured for this ride category.");
    }
    const config = fareSnapshot.docs[0].data();
    const numbers = ["baseFare", "perKm", "perMinute", "minimumFare"] as const;
    for (const field of numbers) {
      if (typeof config[field] !== "number" || !Number.isFinite(config[field]) || config[field] < 0) {
        throw new HttpsError("failed-precondition", "Published fare configuration is invalid.");
      }
    }
    const distanceKm = route.distanceMeters / 1000;
    const durationMinutes = durationSeconds / 60;
    const calculated = Math.max(
      config.minimumFare as number,
      (config.baseFare as number) + distanceKm * (config.perKm as number) +
        durationMinutes * (config.perMinute as number)
    );
    const fare = Math.ceil(calculated);
    const now = Date.now();
    const quoteRef = db.collection("fareQuotes").doc();
    await quoteRef.set({
      uid: request.auth.uid,
      category,
      pickup: { latitude: pickup.latitude, longitude: pickup.longitude },
      drop: { latitude: drop.latitude, longitude: drop.longitude },
      distanceMeters: route.distanceMeters,
      durationSeconds: Math.ceil(durationSeconds),
      fare,
      currency: "INR",
      fareConfigId: fareSnapshot.docs[0].id,
      commissionPercent: typeof config.commissionPercent === "number" ? config.commissionPercent : 0,
      status: "quoted",
      createdAt: FieldValue.serverTimestamp(),
      expiresAt: new Date(now + 2 * 60 * 1000)
    });
    return {
      quoteId: quoteRef.id,
      category,
      distanceMeters: route.distanceMeters,
      durationSeconds: Math.ceil(durationSeconds),
      fare,
      currency: "INR",
      expiresAt: now + 2 * 60 * 1000
    };
  }
);

/**
 * Turns one unexpired, customer-owned fare quote into a ride request.
 * The client cannot supply or change the fare, distance, duration or ride state.
 */

export const registerMyDeviceToken = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const token = requiredString(request.data?.token, "token");
  const platform = request.data?.platform;
  if (token.length < 30 || token.length > 4096 || (platform !== "android" && platform !== "ios")) {
    throw new HttpsError("invalid-argument", "Invalid device token or platform.");
  }
  const tokenId = createHash("sha256").update(token).digest("hex");
  await db.collection("users").doc(request.auth.uid).collection("deviceTokens").doc(tokenId).set({
    token, platform, updatedAt: FieldValue.serverTimestamp()
  }, { merge: true });
  return { ok: true };
});

export const unregisterMyDeviceToken = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const token = requiredString(request.data?.token, "token");
  const tokenId = createHash("sha256").update(token).digest("hex");
  await db.collection("users").doc(request.auth.uid).collection("deviceTokens").doc(tokenId).delete();
  return { ok: true };
});

export const createRideBooking = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const quoteId = requiredString(request.data?.quoteId, "quoteId");
  const bookingType = request.data?.bookingType === "scheduled" ? "scheduled" : "now";
  let scheduledAt: Date | null = null;
  if (bookingType === "scheduled") {
    const rawScheduledAt = request.data?.scheduledAt;
    if (typeof rawScheduledAt !== "number" || !Number.isFinite(rawScheduledAt)) {
      throw new HttpsError("invalid-argument", "A valid scheduled date and time is required.");
    }
    scheduledAt = new Date(rawScheduledAt);
    const minimum = Date.now() + 30 * 60 * 1000;
    const maximum = Date.now() + 30 * 24 * 60 * 60 * 1000;
    if (scheduledAt.getTime() < minimum || scheduledAt.getTime() > maximum) {
      throw new HttpsError("invalid-argument", "Schedule rides at least 30 minutes and no more than 30 days ahead.");
    }
  }
  if (!/^[A-Za-z0-9_-]{10,150}$/.test(quoteId)) {
    throw new HttpsError("invalid-argument", "Invalid quote reference.");
  }
  const quoteRef = db.collection("fareQuotes").doc(quoteId);
  const rideRef = db.collection("rides").doc();
  const auditRef = db.collection("rideAuditLogs").doc();

  await db.runTransaction(async (tx) => {
    const quoteSnap = await tx.get(quoteRef);
    if (!quoteSnap.exists) throw new HttpsError("not-found", "Fare quote was not found.");
    const quote = quoteSnap.data()!;
    if (quote.uid !== request.auth!.uid) {
      throw new HttpsError("permission-denied", "This fare quote belongs to another account.");
    }
    if (quote.status !== "quoted") {
      throw new HttpsError("failed-precondition", "This fare quote has already been used.");
    }
    const expiry = quote.expiresAt?.toMillis?.() ??
      (quote.expiresAt instanceof Date ? quote.expiresAt.getTime() : 0);
    if (!expiry || expiry <= Date.now()) {
      throw new HttpsError("deadline-exceeded", "Fare quote expired. Please calculate a new estimate.");
    }
    if (!allowedCategories.includes(quote.category as RideCategory) ||
        typeof quote.fare !== "number" || !Number.isFinite(quote.fare) || quote.fare <= 0 ||
        typeof quote.distanceMeters !== "number" || typeof quote.durationSeconds !== "number" ||
        !quote.pickup || !quote.drop || typeof quote.fareConfigId !== "string") {
      throw new HttpsError("failed-precondition", "Fare quote data is incomplete.");
    }

    tx.create(rideRef, {
      customerUid: request.auth!.uid,
      category: quote.category,
      pickup: quote.pickup,
      drop: quote.drop,
      distanceMeters: quote.distanceMeters,
      estimatedDurationSeconds: quote.durationSeconds,
      fareSnapshot: {
        quoteId,
        fareConfigId: quote.fareConfigId,
        commissionPercent: typeof quote.commissionPercent === "number" ? quote.commissionPercent : 0,
        quotedFare: quote.fare,
        currency: quote.currency ?? "INR",
        quotedAt: quote.createdAt ?? FieldValue.serverTimestamp()
      },
      bookingType,
      scheduledAt: scheduledAt ? scheduledAt : null,
      status: bookingType === "scheduled" ? "scheduled" : "searching",
      paymentStatus: "pending",
      paymentMethod: null,
      driverUid: null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
    tx.update(quoteRef, {
      status: "used",
      bookingId: rideRef.id,
      usedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
    const customerNotificationRef = db.collection("users").doc(request.auth!.uid).collection("notifications").doc();
    tx.create(customerNotificationRef, { title: "Ride booking created", body: "Your Kokan Rides booking has been created.", type: "ride_booking_created", rideId: rideRef.id, isRead: false, createdAt: FieldValue.serverTimestamp() });
    tx.create(auditRef, {
      rideId: rideRef.id,
      actorUid: request.auth!.uid,
      actorRole: "customer",
      action: bookingType === "scheduled" ? "ride_scheduled" : "ride_requested",
      bookingType,
      scheduledAt: scheduledAt ? scheduledAt : null,
      fromState: null,
      toState: bookingType === "scheduled" ? "scheduled" : "searching",
      createdAt: FieldValue.serverTimestamp()
    });
  });

  return { ok: true, rideId: rideRef.id, status: bookingType === "scheduled" ? "scheduled" : "searching", bookingType };
});

export const cancelMyRide = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const uid = request.auth.uid;
  const rideId = requiredString(request.data?.rideId, "rideId");
  const reason = requiredString(request.data?.reason, "reason");
  if (reason.length > 500) throw new HttpsError("invalid-argument", "Reason must be 500 characters or fewer.");
  const actorRole = request.data?.actorRole;
  if (actorRole !== "customer" && actorRole !== "driver") throw new HttpsError("invalid-argument", "Invalid cancellation actor.");
  const ref = db.collection("rides").doc(rideId);
  const auditRef = db.collection("rideAuditLogs").doc();
  let result: Record<string, unknown> = {};
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "Ride not found.");
    const ride = snap.data()!;
    const isCustomer = actorRole === "customer" && ride.customerUid === uid;
    const isDriver = actorRole === "driver" && ride.driverUid === uid;
    if (!isCustomer && !isDriver) throw new HttpsError("permission-denied", "You are not allowed to cancel this ride.");
    const status = ride.status;
    const allowed = isCustomer
      ? ["scheduled", "searching", "driver_assigned", "driver_accepted"].includes(status)
      : ["driver_assigned", "driver_accepted"].includes(status);
    if (!allowed) throw new HttpsError("failed-precondition", "This ride can no longer be cancelled in its current status.");
    const fare = typeof ride.fareSnapshot?.quotedFare === "number" ? ride.fareSnapshot.quotedFare : 0;
    const fee = isCustomer && ["driver_assigned", "driver_accepted"].includes(status)
      ? Math.min(100, Math.round(fare * 0.10 * 100) / 100) : 0;
    const fromState = status;
    tx.update(ref, {
      status: "cancelled",
      cancelledBy: actorRole,
      cancellationReason: reason,
      cancelledAt: FieldValue.serverTimestamp(),
      cancellationFeeAmount: fee,
      cancellationFeeStatus: fee > 0 ? "pending_review" : "not_applicable",
      cancellationPolicyVersion: "2026-12-v1",
      updatedAt: FieldValue.serverTimestamp()
    });
    const otherUid = isCustomer ? (typeof ride.driverUid === "string" ? ride.driverUid : "") : (typeof ride.customerUid === "string" ? ride.customerUid : "");
    if (otherUid) {
      const notificationRef = db.collection("users").doc(otherUid).collection("notifications").doc();
      tx.create(notificationRef, { title: "Ride cancelled", body: "A ride you were connected to has been cancelled.", type: "ride_cancelled", rideId, isRead: false, createdAt: FieldValue.serverTimestamp() });
    }
    tx.create(auditRef, {
      rideId, actorUid: uid, actorRole,
      action: "ride_cancelled", fromState, toState: "cancelled",
      reason, cancellationFeeAmount: fee,
      createdAt: FieldValue.serverTimestamp()
    });
    result = { ok: true, rideId, status: "cancelled", cancellationFeeAmount: fee,
      cancellationFeeStatus: fee > 0 ? "pending_review" : "not_applicable" };
  });
  return result;
});

export const listCancellationCasesAdmin = onCall(async (request) => {
  requireAdmin(request);
  const snapshot = await db.collection("rides")
    .where("status", "==", "cancelled")
    .orderBy("cancelledAt", "desc").limit(200).get();
  return { cases: snapshot.docs.map(doc => {
    const data = doc.data();
    return {
      rideId: doc.id, customerUid: data.customerUid,
      driverUid: data.driverUid ?? null, cancelledBy: data.cancelledBy ?? null,
      reason: data.cancellationReason ?? "", feeAmount: data.cancellationFeeAmount ?? 0,
      feeStatus: data.cancellationFeeStatus ?? "not_applicable",
      cancelledAt: data.cancelledAt?.toMillis?.() ?? null
    };
  }) };
});

export const updateCancellationFeeReviewAdmin = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const rideId = requiredString(request.data?.rideId, "rideId");
  const feeStatus = request.data?.feeStatus;
  const note = requiredString(request.data?.note, "note");
  if (!["waived", "upheld", "not_applicable"].includes(feeStatus)) {
    throw new HttpsError("invalid-argument", "Invalid cancellation fee decision.");
  }
  if (note.length > 1000) throw new HttpsError("invalid-argument", "Note is too long.");
  const ref = db.collection("rides").doc(rideId);
  const auditRef = db.collection("adminAuditLogs").doc();
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.data()?.status !== "cancelled") throw new HttpsError("not-found", "Cancelled ride not found.");
    tx.update(ref, {
      cancellationFeeStatus: feeStatus,
      cancellationFeeAdminNote: note,
      cancellationFeeReviewedBy: adminUid,
      cancellationFeeReviewedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
    tx.create(auditRef, {
      actorUid: adminUid, action: "cancellation_fee_reviewed",
      rideId, feeStatus, note, createdAt: FieldValue.serverTimestamp()
    });
  });
  return { ok: true, rideId, feeStatus };
});

export const getPublishedFareConfigs = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  const snapshot = await db.collection("fareConfigs")
    .where("status", "==", "published")
    .orderBy("createdAt", "desc")
    .limit(100)
    .get();
  const latest = new Map<string, Record<string, unknown>>();
  for (const doc of snapshot.docs) {
    const data = doc.data();
    const category = data.category;
    if (typeof category !== "string" || !allowedCategories.includes(category as RideCategory) || latest.has(category)) continue;
    latest.set(category, {
      category,
      baseFare: data.baseFare,
      perKm: data.perKm,
      perMinute: data.perMinute,
      minimumFare: data.minimumFare,
      waitingCharge: data.waitingCharge ?? 0,
      commissionPercent: data.commissionPercent,
      currency: "INR"
    });
  }
  return { fares: Array.from(latest.values()) };
});

export const publishFareConfig = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const category = request.data?.category as RideCategory;
  if (!allowedCategories.includes(category)) {
    throw new HttpsError("invalid-argument", "Unsupported ride category.");
  }
  const fields = ["baseFare", "perKm", "perMinute", "minimumFare", "commissionPercent", "waitingCharge"] as const;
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


const ecoSubtypeIdPattern = /^[a-z][a-z0-9_]{2,49}$/;

export const listEcoVehicleSubtypes = onCall(async (request) => {
  requireAdmin(request);
  const snapshot = await db.collection("ecoVehicleSubtypes").orderBy("createdAt", "asc").limit(100).get();
  return {
    subtypes: snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        name: typeof data.name === "string" ? data.name : doc.id,
        seatCapacity: typeof data.seatCapacity === "number" ? data.seatCapacity : null,
        imagePath: typeof data.imagePath === "string" ? data.imagePath : null,
        enabled: data.enabled === true,
        readiness: {
          fareConfigured: data.fareConfigured === true,
          documentProfileApproved: data.documentProfileApproved === true,
          serviceZoneApproved: data.serviceZoneApproved === true,
          legalReviewApproved: data.legalReviewApproved === true
        },
        createdAt: data.createdAt?.toMillis?.() ?? null
      };
    })
  };
});

export const createEcoVehicleSubtype = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const id = requiredString(request.data?.id, "id").toLowerCase();
  if (!ecoSubtypeIdPattern.test(id)) {
    throw new HttpsError("invalid-argument", "Use a lowercase ID with letters, numbers and underscores.");
  }
  const name = requiredString(request.data?.name, "name");
  const seatCapacity = request.data?.seatCapacity;
  if (!Number.isInteger(seatCapacity) || seatCapacity < 1 || seatCapacity > 20) {
    throw new HttpsError("invalid-argument", "Seat capacity must be a whole number from 1 to 20.");
  }
  const imagePath = typeof request.data?.imagePath === "string" ? request.data.imagePath.trim() : "";
  if (imagePath && (!imagePath.startsWith("vehicleCatalog/eco/") || imagePath.includes("..") || imagePath.includes("\\\\"))) {
    throw new HttpsError("invalid-argument", "Vehicle image must use the private vehicleCatalog/eco/ path.");
  }
  const ref = db.collection("ecoVehicleSubtypes").doc(id);
  const auditRef = db.collection("adminAuditLogs").doc();
  await db.runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    if (existing.exists) throw new HttpsError("already-exists", "This vehicle type ID already exists.");
    tx.create(ref, {
      name,
      seatCapacity,
      imagePath: imagePath || null,
      enabled: false,
      fareConfigured: false,
      documentProfileApproved: false,
      serviceZoneApproved: false,
      legalReviewApproved: false,
      createdBy: adminUid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
    tx.create(auditRef, {
      actorUid: adminUid,
      action: "eco_vehicle_subtype_created",
      targetId: id,
      name,
      createdAt: FieldValue.serverTimestamp()
    });
  });
  return { ok: true, id, enabled: false };
});

export const setEcoVehicleSubtypeStatus = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const id = requiredString(request.data?.id, "id").toLowerCase();
  const enabled = request.data?.enabled;
  const reason = requiredString(request.data?.reason, "reason");
  if (typeof enabled !== "boolean") throw new HttpsError("invalid-argument", "Enabled must be true or false.");
  const ref = db.collection("ecoVehicleSubtypes").doc(id);
  const auditRef = db.collection("adminAuditLogs").doc();
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "Vehicle type was not found.");
    if (enabled) {
      const data = snap.data()!;
      if (data.fareConfigured !== true || data.documentProfileApproved !== true ||
          data.serviceZoneApproved !== true || data.legalReviewApproved !== true) {
        throw new HttpsError("failed-precondition", "Cannot activate: fare, document profile, service zone and legal review must all be approved first.");
      }
    }
    tx.update(ref, {
      enabled,
      statusReason: reason,
      updatedBy: adminUid,
      updatedAt: FieldValue.serverTimestamp()
    });
    tx.create(auditRef, {
      actorUid: adminUid,
      action: enabled ? "eco_vehicle_subtype_enabled" : "eco_vehicle_subtype_disabled",
      targetId: id,
      reason,
      createdAt: FieldValue.serverTimestamp()
    });
  });
  return { ok: true, id, enabled };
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
