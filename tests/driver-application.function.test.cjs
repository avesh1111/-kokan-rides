const { after, before, test } = require("node:test");
const assert = require("node:assert/strict");
const { initializeApp, getApps } = require("firebase-admin/app");
const { getFirestore, connectFirestoreEmulator, FieldValue } = require("firebase-admin/firestore");

const PROJECT_ID = process.env.GCLOUD_PROJECT || "kokan-rides";
const AUTH_URL = "http://127.0.0.1:9099";
const STORAGE_URL = "http://127.0.0.1:9199";
const FUNCTIONS_URL = `http://127.0.0.1:5001/${PROJECT_ID}/us-central1/submitDriverApplication`;
const BUCKET = "kokan-rides.firebasestorage.app";
let db;
let adminApp;

async function createUser(email) {
  const response = await fetch(`${AUTH_URL}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: "test-password-123", returnSecureToken: true }),
  });
  const body = await response.json();
  assert.equal(response.ok, true, JSON.stringify(body));
  return { uid: body.localId, token: body.idToken };
}

async function uploadObject(token, uid, key, index, contentType = "application/pdf") {
  const extension = contentType === "image/png" ? "png" : contentType === "image/jpeg" ? "jpg" : "pdf";
  const name = `driverDocuments/${uid}/${key}_${index}_test.${extension}`;
  const response = await fetch(`${STORAGE_URL}/v0/b/${BUCKET}/o?uploadType=media&name=${encodeURIComponent(name)}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": contentType },
    body: Buffer.from("test-document-content"),
  });
  const body = await response.json();
  assert.equal(response.ok, true, JSON.stringify(body));
  return name;
}

async function uploadRequiredSet(user, suffix) {
  const docs = {};
  docs.aadhaar = await uploadObject(user.token, user.uid, "aadhaar", `${suffix}1`);
  docs.drivingLicense = await uploadObject(user.token, user.uid, "drivingLicense", `${suffix}2`, "image/jpeg");
  docs.vehicleRc = await uploadObject(user.token, user.uid, "vehicleRc", `${suffix}3`, "image/png");
  docs.vehiclePhoto = await uploadObject(user.token, user.uid, "vehiclePhoto", `${suffix}4`, "image/jpeg");
  docs.profilePhoto = await uploadObject(user.token, user.uid, "profilePhoto", `${suffix}5`, "image/jpeg");
  return docs;
}

async function callSubmit(user, documents) {
  const response = await fetch(FUNCTIONS_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${user.token}`, "content-type": "application/json" },
    body: JSON.stringify({ data: {
      driverName: "Test Driver",
      vehicleNumber: "MH 04 AB 1234",
      vehicleModel: "Test Vehicle",
      category: "bike",
      documents,
    } }),
  });
  return { status: response.status, body: await response.json() };
}

before(async () => {
  adminApp = getApps().length ? getApps()[0] : initializeApp({ projectId: PROJECT_ID, storageBucket: BUCKET });
  db = getFirestore(adminApp);
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
});

after(async () => {
  if (adminApp) await adminApp.delete();
});

test("valid four uploaded objects create a pending driver application", async () => {
  const user = await createUser(`valid-${Date.now()}@example.test`);
  const documents = await uploadRequiredSet(user, Date.now());
  const result = await callSubmit(user, documents);
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.equal(result.body.result.reviewStatus, "pending");
  const application = await db.collection("driverApplications").doc(user.uid).get();
  assert.equal(application.exists, true);
  assert.equal(application.get("reviewStatus"), "pending");
  assert.equal(application.get("documentsUploadedAndMetadataChecked"), true);
});

test("missing required Storage object rejects application and writes no pending record", async () => {
  const user = await createUser(`missing-${Date.now()}@example.test`);
  const documents = await uploadRequiredSet(user, Date.now());
  documents.vehicleRc = `driverDocuments/${user.uid}/vehicleRc_999_missing.pdf`;
  const result = await callSubmit(user, documents);
  assert.notEqual(result.status, 200);
  const application = await db.collection("driverApplications").doc(user.uid).get();
  assert.equal(application.exists, false);
});

test("a document path belonging to another UID is rejected", async () => {
  const user = await createUser(`foreign-${Date.now()}@example.test`);
  const other = await createUser(`other-${Date.now()}@example.test`);
  const documents = await uploadRequiredSet(user, Date.now());
  documents.aadhaar = `driverDocuments/${other.uid}/aadhaar_1_foreign.pdf`;
  const result = await callSubmit(user, documents);
  assert.notEqual(result.status, 200);
  const application = await db.collection("driverApplications").doc(user.uid).get();
  assert.equal(application.exists, false);
});

test("approved application cannot be resubmitted", async () => {
  const user = await createUser(`approved-${Date.now()}@example.test`);
  const documents = await uploadRequiredSet(user, Date.now());
  await db.collection("driverApplications").doc(user.uid).set({ reviewStatus: "approved" });
  const result = await callSubmit(user, documents);
  assert.notEqual(result.status, 200);
  const application = await db.collection("driverApplications").doc(user.uid).get();
  assert.equal(application.get("reviewStatus"), "approved");
});

test("unsupported vehicle category is rejected", async () => {
  const user = await createUser(`category-${Date.now()}@example.test`);
  const documents = await uploadRequiredSet(user, Date.now());
  const response = await fetch(FUNCTIONS_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${user.token}`, "content-type": "application/json" },
    body: JSON.stringify({ data: {
      driverName: "Test Driver", vehicleNumber: "MH 04 AB 1234",
      vehicleModel: "Test Vehicle", category: "parcel", documents,
    } }),
  });
  assert.notEqual(response.status, 200);
});
