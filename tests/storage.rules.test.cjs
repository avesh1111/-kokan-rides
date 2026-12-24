const { after, before, test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { ref, uploadBytes, getBytes, listAll, deleteObject } = require("firebase/storage");

const projectId = "kokan-rides";
let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId,
    storage: {
      rules: fs.readFileSync(path.resolve(__dirname, "../backend/storage.rules"), "utf8"),
    },
  });
});

after(async () => {
  if (env) await env.cleanup();
});

function driverStorage(uid) {
  return env.authenticatedContext(uid).storage();
}
function adminStorage(uid = "admin-user") {
  return env.authenticatedContext(uid, { admin: true }).storage();
}
function object(storage, uid, name) {
  return ref(storage, `driverDocuments/${uid}/${name}`);
}
async function upload(storage, uid, name, contentType = "application/pdf", bytes = new Uint8Array([1, 2, 3])) {
  return uploadBytes(object(storage, uid, name), bytes, { contentType });
}

test("driver can create all four allowed document object types", async () => {
  const storage = driverStorage("driver-a");
  await assertSucceeds(upload(storage, "driver-a", "aadhaar_100_a.pdf"));
  await assertSucceeds(upload(storage, "driver-a", "drivingLicense_101_dl.png", "image/png"));
  await assertSucceeds(upload(storage, "driver-a", "vehicleRc_102_rc.jpg", "image/jpeg"));
  await assertSucceeds(upload(storage, "driver-a", "vehiclePhoto_103_photo.jpg", "image/jpeg"));
  await assertSucceeds(upload(storage, "driver-a", "profilePhoto_104_profile.jpg", "image/jpeg"));
});

test("driver cannot upload into another driver's folder", async () => {
  await assertFails(upload(driverStorage("driver-a"), "driver-b", "aadhaar_100_a.pdf"));
});

test("anonymous users cannot upload documents", async () => {
  await assertFails(upload(env.unauthenticatedContext().storage(), "driver-a", "aadhaar_100_a.pdf"));
});

test("invalid names, unsupported MIME types and PDF vehicle photos are rejected", async () => {
  const storage = driverStorage("driver-a");
  await assertFails(upload(storage, "driver-a", "passport_100_file.pdf"));
  await assertFails(upload(storage, "driver-a", "aadhaar_no_timestamp.pdf"));
  await assertFails(upload(storage, "driver-a", "aadhaar_100_file.exe", "application/octet-stream"));
  await assertFails(upload(storage, "driver-a", "vehiclePhoto_100_photo.pdf", "application/pdf"));
  await assertFails(upload(storage, "driver-a", "profilePhoto_101_profile.pdf", "application/pdf"));
});

test("empty and over-8-MiB objects are rejected", async () => {
  const storage = driverStorage("driver-a");
  await assertFails(upload(storage, "driver-a", "aadhaar_100_empty.pdf", "application/pdf", new Uint8Array([])));
  await assertFails(upload(storage, "driver-a", "aadhaar_101_large.pdf", "application/pdf", new Uint8Array(8 * 1024 * 1024 + 1)));
});

test("owner and admin can get exact objects; other drivers cannot", async () => {
  const pathName = "aadhaar_100_owner.pdf";
  await upload(driverStorage("driver-a"), "driver-a", pathName);
  await assertSucceeds(getBytes(object(driverStorage("driver-a"), "driver-a", pathName)));
  await assertSucceeds(getBytes(object(adminStorage(), "driver-a", pathName)));
  await assertFails(getBytes(object(driverStorage("driver-b"), "driver-a", pathName)));
});

test("client list and delete are denied", async () => {
  const storage = driverStorage("driver-a");
  await upload(storage, "driver-a", "aadhaar_100_private.pdf");
  await assertFails(listAll(ref(storage, "driverDocuments/driver-a")));
  await assertFails(deleteObject(object(storage, "driver-a", "aadhaar_100_private.pdf")));
});

test("all unrelated Storage paths remain closed", async () => {
  await assertFails(upload(driverStorage("driver-a"), "driver-a", "misc_100_file.pdf"));
});
