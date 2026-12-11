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
  updateDoc,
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
    'drivers/driver-c': { uid: 'driver-c', status: 'active' },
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


test('location-sharing requests are readable only by the Owner and their two Drivers', async () => {
  await seed({
    'locationShareRequests/request-1': {
      requesterUid: 'driver-a',
      recipientUid: 'driver-b',
      shareType: 'live',
      durationMinutes: 60,
      status: 'pending'
    }
  });
  await assertSucceeds(getDoc(doc(driverDb('driver-a'), 'locationShareRequests/request-1')));
  await assertSucceeds(getDoc(doc(driverDb('driver-b'), 'locationShareRequests/request-1')));
  await assertSucceeds(getDoc(doc(ownerDb(), 'locationShareRequests/request-1')));
  await assertFails(getDoc(doc(driverDb('driver-c'), 'locationShareRequests/request-1')));
});

test('clients cannot create or modify location-sharing requests or grants directly', async () => {
  const request = {
    requesterUid: 'driver-a', recipientUid: 'driver-b',
    shareType: 'live', durationMinutes: 60, status: 'pending'
  };
  await assertFails(setDoc(doc(driverDb('driver-a'), 'locationShareRequests/forged'), request));
  await assertFails(setDoc(doc(ownerDb(), 'locationShareRequests/owner-forged'), request));
  await seed({
    'locationShareRequests/pending': request,
    'locationShareGrants/driver-a_driver-b': {
      driverUid: 'driver-a', recipientUid: 'driver-b',
      shareType: 'live', status: 'approved', expiresAt: future()
    }
  });
  await assertFails(updateDoc(doc(ownerDb(), 'locationShareRequests/pending'), { status: 'approved' }));
  await assertFails(setDoc(doc(ownerDb(), 'locationShareGrants/driver-b_driver-c'), {
    driverUid: 'driver-b', recipientUid: 'driver-c',
    shareType: 'live', status: 'approved', expiresAt: future()
  }));
  await assertFails(updateDoc(doc(ownerDb(), 'locationShareGrants/driver-a_driver-b'), { status: 'revoked' }));
});

test('Drivers cannot submit sharing requests on behalf of another Driver or with invalid limits', async () => {
  const db = driverDb('driver-a');
  const base = {
    requesterUid: 'driver-a',
    recipientUid: 'driver-b',
    shareType: 'live',
    durationMinutes: 60,
    status: 'pending'
  };
  await assertFails(setDoc(doc(db, 'locationShareRequests/wrong-requester'), {
    ...base, requesterUid: 'driver-b'
  }));
  await assertFails(setDoc(doc(db, 'locationShareRequests/self-share'), {
    ...base, recipientUid: 'driver-a'
  }));
  await assertFails(setDoc(doc(db, 'locationShareRequests/invalid-type'), {
    ...base, shareType: 'continuous'
  }));
  await assertFails(setDoc(doc(db, 'locationShareRequests/too-long'), {
    ...base, durationMinutes: 1441
  }));
});

test('notifications are private to their recipient and Drivers can only mark them read', async () => {
  await seed({
    'userNotifications/notice-a': {
      userUid: 'driver-a', title: 'For A', body: 'Private A notice', read: false
    },
    'userNotifications/notice-b': {
      userUid: 'driver-b', title: 'For B', body: 'Private B notice', read: false
    }
  });
  const aDb = driverDb('driver-a');
  await assertSucceeds(getDoc(doc(aDb, 'userNotifications/notice-a')));
  await assertFails(getDoc(doc(aDb, 'userNotifications/notice-b')));
  await assertSucceeds(updateDoc(doc(aDb, 'userNotifications/notice-a'), { read: true }));
  await assertFails(updateDoc(doc(aDb, 'userNotifications/notice-a'), { body: 'Changed notice' }));
  await assertFails(updateDoc(doc(aDb, 'userNotifications/notice-a'), { read: 'yes' }));
  await assertFails(setDoc(doc(aDb, 'userNotifications/forged'), {
    userUid: 'driver-a', title: 'Fake', body: 'Forged', read: false
  }));
});
