const {onCall, HttpsError} = require('firebase-functions/v2/https');
const {initializeApp} = require('firebase-admin/app');
const {getFirestore, FieldValue} = require('firebase-admin/firestore');

initializeApp();
const db = getFirestore();

exports.updatePublicProfile = onCall({region: 'us-central1'}, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in required');
  const v = req.data || {};
  const username = String(v.username || '').toLowerCase();
  const displayName = String(v.displayName || '').trim().slice(0, 60);
  const bio = String(v.bio || '').replace(/[<>]/g, '').trim().slice(0, 150);
  const photoURL = String(v.photoURL || '').slice(0, 500);
  const socialLinks = Array.isArray(v.socialLinks)
    ? v.socialLinks.slice(0, 6).map((x) => ({label: String(x.label || 'Website').slice(0, 24), url: String(x.url || '')}))
    : [];
  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    throw new HttpsError('invalid-argument', 'Username must be 3–20 letters, numbers or underscores.');
  }
  for (const link of socialLinks) {
    if (!/^https?:\/\//i.test(link.url) || link.url.length > 500) {
      throw new HttpsError('invalid-argument', 'Social links must be valid HTTP(S) URLs.');
    }
  }
  const uid = req.auth.uid;
  const profileRef = db.doc(`publicProfiles/${uid}`);
  const usernameRef = db.doc(`usernames/${username}`);
  return db.runTransaction(async (transaction) => {
    const [existingProfile, existingUsername] = await Promise.all([
      transaction.get(profileRef), transaction.get(usernameRef),
    ]);
    if (existingUsername.exists && existingUsername.data().uid !== uid) {
      throw new HttpsError('already-exists', 'That username is taken.');
    }
    transaction.set(usernameRef, {uid}, {merge: true});
    // Merge only profile-editable fields; legacy account/result data is not deleted or rewritten.
    transaction.set(profileRef, {
      uid, username, displayName: displayName || username, bio, photoURL, socialLinks,
      updatedAt: FieldValue.serverTimestamp(),
    }, {merge: true});
    return {ok: true};
  });
});

Object.assign(exports, require('./phonepe'));
