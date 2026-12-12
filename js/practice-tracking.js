import { auth, db } from './firebase.js';
import { collection, addDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { getSignedInUser, readPlan } from './plan-access.js';

const skills = new Set(['speaking', 'reading', 'listening', 'writing']);
const modules = new Set(['jumble', 'repeat', 'conversation', 'dictation', 'blanks', 'passage']);

export async function recordPracticeAttempt(attempt) {
  try {
    const user = auth.currentUser || await getSignedInUser();
    if (!user) return false;
    const access = await readPlan(user);
    if (!access.active) return false;
    const skill = String(attempt.skill || '').toLowerCase();
    const module = String(attempt.module || '').toLowerCase();
    const score = Math.max(0, Math.min(100, Math.round(Number(attempt.score))));
    if (!skills.has(skill) || !modules.has(module) || !Number.isFinite(score)) return false;
    const mistakes = Array.isArray(attempt.mistakes)
      ? [...new Set(attempt.mistakes.map(value => String(value).trim().slice(0, 120)).filter(Boolean))].slice(0, 30)
      : [];
    const suggestion = String(attempt.suggestion || '').trim().slice(0, 500);
    await addDoc(collection(db, 'premiumPractice', user.uid, 'attempts'), {
      uid: user.uid, skill, module, score, maxScore: 100, mistakes, suggestion, createdAt: serverTimestamp()
    });
    return true;
  } catch (error) {
    // Tracking must never interrupt a learner's exercise. Firestore rules also
    // re-check active entitlement and request.time before accepting each write.
    console.warn('Plus practice history was not saved', error?.code || error);
    return false;
  }
}
