import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds
} from '@firebase/rules-unit-testing';
import {
  doc,
  getDoc,
  setDoc,
  Timestamp
} from 'firebase/firestore';

const projectId = 'demo-nakshatra-location-rules';
const rules = await readFile(new URL('../firebase/firestore.rules', import.meta.url), 'utf8');
let env;

const future = () => Timestamp.fromMillis(Date.now() + 60 * 60 * 1000);
const past = () => Timestamp.fromMillis(Date.now() - 60 * 1000);

async function seed(data) {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    for (const [path, value] of Object.entries(data)) {
      await setDoc(doc(db, path), value);
    }
  });
}

function ownerDb() {
  return env.authenticatedContext('owner-1', { owner: true }).firestore();
}
function driverDb(uid) {
  return env.authenticatedContext(uid, { role: 'driver' }).firestore();
}

test.before(async () => {
  env = await initializeTestEnvironment({ projectId, firestore: { rules } });
});

test.beforeEach(async () => {
  await env.clearFirestore();
  await seed({
    'drivers/driver-a': { uid: 'driver-a', status: 'active' },
    'drivers/driver-b': { uid: 'driver-b', status: 'active' },
    'gpsLocations/driver-a': { driverUid: 'driver-a', latitude: 14.4, longitude: 79.9 }
  });
});

test.after(async () => {
  await env.cleanup();
});

test('only Owner and the active Driver can read the Driver own GPS by default', async () => {
  await assertSucceeds(getDoc(doc(ownerDb(), 'gpsLocations/driver-a')));
  await assertSucceeds(getDoc(doc(driverDb('driver-a'), 'gpsLocations/driver-a')));
  await assertFails(getDoc(doc(driverDb('driver-b'), 'gpsLocations/driver-a')));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'gpsLocations/driver-a')));
});

test('a current-location snapshot grant does not expose ongoing GPS reads', async () => {
  await seed({
    'locationShareGrants/driver-a_driver-b': {
      driverUid: 'driver-a',
      recipientUid: 'driver-b',
      shareType: 'current',
      status: 'approved',
      expiresAt: future(),
      locationSnapshot: { latitude: 14.4, longitude: 79.9 }
    }
  });
  await assertSucceeds(getDoc(doc(driverDb('driver-b'), 'locationShareGrants/driver-a_driver-b')));
  await assertFails(getDoc(doc(driverDb('driver-b'), 'gpsLocations/driver-a')));
});

test('an active approved live grant permits recipient GPS reads only before expiry', async () => {
  await seed({
    'locationShareGrants/driver-a_driver-b': {
      driverUid: 'driver-a',
      recipientUid: 'driver-b',
      shareType: 'live',
      status: 'approved',
      expiresAt: future()
    }
  });
  await assertSucceeds(getDoc(doc(driverDb('driver-b'), 'gpsLocations/driver-a')));

  await seed({
    'locationShareGrants/driver-a_driver-b': {
      driverUid: 'driver-a',
      recipientUid: 'driver-b',
      shareType: 'live',
      status: 'approved',
      expiresAt: past()
    }
  });
  await assertFails(getDoc(doc(driverDb('driver-b'), 'gpsLocations/driver-a')));
});

test('revoked grants and inactive source Drivers cannot share GPS', async () => {
  await seed({
    'locationShareGrants/driver-a_driver-b': {
      driverUid: 'driver-a',
      recipientUid: 'driver-b',
      shareType: 'live',
      status: 'revoked',
      expiresAt: future()
    }
  });
  await assertFails(getDoc(doc(driverDb('driver-b'), 'gpsLocations/driver-a')));

  await seed({
    'locationShareGrants/driver-a_driver-b': {
      driverUid: 'driver-a',
      recipientUid: 'driver-b',
      shareType: 'live',
      status: 'approved',
      expiresAt: future()
    },
    'drivers/driver-a': { uid: 'driver-a', status: 'disabled' }
  });
  await assertFails(getDoc(doc(driverDb('driver-b'), 'gpsLocations/driver-a')));
});

test('Drivers cannot write GPS locations or create sharing grants directly', async () => {
  const db = driverDb('driver-a');
  await assertFails(setDoc(doc(db, 'gpsLocations/driver-a'), {
    driverUid: 'driver-a', latitude: 0, longitude: 0
  }));
  await assertFails(setDoc(doc(db, 'locationShareGrants/driver-a_driver-b'), {
    driverUid: 'driver-a', recipientUid: 'driver-b',
    shareType: 'live', status: 'approved', expiresAt: future()
  }));
});

test('Owner can still inspect expired grants for audit', async () => {
  await seed({
    'locationShareGrants/driver-a_driver-b': {
      driverUid: 'driver-a',
      recipientUid: 'driver-b',
      shareType: 'live',
      status: 'approved',
      expiresAt: past()
    }
  });
  await assertSucceeds(getDoc(doc(ownerDb(), 'locationShareGrants/driver-a_driver-b')));
  await assertFails(getDoc(doc(driverDb('driver-b'), 'locationShareGrants/driver-a_driver-b')));
});
