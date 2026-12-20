import { auth, db } from './firebase.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const rank = { free: 0, plus: 1, pro: 2 };
const PLAN_CHECK_TIMEOUT_MS = 12000;

function withPlanCheckTimeout(promise, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${PLAN_CHECK_TIMEOUT_MS} ms`)), PLAN_CHECK_TIMEOUT_MS);
    Promise.resolve(promise).then(value => {
      clearTimeout(timer);
      resolve(value);
    }, error => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

export function getSignedInUser() {
  return new Promise((resolve, reject) => {
    let unsubscribe = null;
    let settled = false;
    let cleanupRequested = false;
    const timer = setTimeout(() => finish(reject, new Error(`Firebase Auth check timed out after ${PLAN_CHECK_TIMEOUT_MS} ms`)), PLAN_CHECK_TIMEOUT_MS);
    const cleanup = () => {
      if (unsubscribe) unsubscribe();
      else cleanupRequested = true;
    };
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      callback(value);
    };
    unsubscribe = onAuthStateChanged(auth, user => {
      finish(resolve, user);
    }, error => {
      finish(reject, error);
    });
    if (cleanupRequested) unsubscribe();
  });
}

export async function readPlan(user) {
  if (!user) return { plan: 'free', active: false, expiresAt: null, user: null };
  const snapshot = await withPlanCheckTimeout(getDoc(doc(db, 'premiumEntitlements', user.uid)), 'Firestore entitlement read');
  if (!snapshot.exists()) return { plan: 'free', active: false, expiresAt: null, user };
  const data = snapshot.data();
  const expiresAt = data.expiresAt?.toDate ? data.expiresAt.toDate() : new Date(data.expiresAt);
  const active = ['plus', 'pro'].includes(data.plan) && Number.isFinite(expiresAt.getTime()) && expiresAt.getTime() > Date.now();
  return { plan: active ? data.plan : 'free', recordedPlan: data.plan || null, active, expiresAt: Number.isFinite(expiresAt.getTime()) ? expiresAt : null, user };
}

export function hasPlan(access, required = 'plus') {
  return Boolean(access?.active && (rank[access.plan] || 0) >= (rank[required] || 0));
}

export async function guardPaidPage(required = 'plus') {
  document.documentElement.classList.add('plan-checking');
  const loading = document.getElementById('accessLoading');
  if (loading) loading.hidden = false;
  const error = document.getElementById('accessError');
  if (error) error.hidden = true;
  const showError = message => {
    document.documentElement.classList.remove('plan-checking');
    const loading = document.getElementById('accessLoading');
    if (loading) loading.hidden = true;
    if (error) {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = 'Try again';
      retry.addEventListener('click', () => guardPaidPage(required));
      const plans = document.createElement('a');
      plans.href = 'premium.html';
      plans.textContent = ' View plans';
      error.replaceChildren(document.createTextNode(`${message} `), retry, plans);
      error.hidden = false;
    }
    return null;
  };
  let user;
  try { user = await getSignedInUser(); }
  catch (error) {
    console.error('Could not resolve signed-in account for plan check', error?.code || error);
    return showError('We could not verify your sign-in right now. Check your connection and try again. Your paid content remains protected.');
  }
  if (!user) {
    location.replace('login.html');
    return null;
  }
  let access;
  try { access = await readPlan(user); }
  catch (error) {
    console.error('Could not check plan entitlement', error?.code || error);
    return showError('We could not verify your plan right now. Check your connection and try again. Your paid content remains protected.');
  }
  if (!hasPlan(access, required)) {
    location.replace(access.recordedPlan ? 'home.html?reason=expired' : 'home.html?reason=plan-required');
    return null;
  }
  document.documentElement.classList.remove('plan-checking');
  const loading = document.getElementById('accessLoading');
  if (loading) loading.hidden = true;
  const planName = document.getElementById('activePlanName');
  if (planName) planName.textContent = access.plan.toUpperCase();
  const expires = document.getElementById('activePlanExpiry');
  if (expires) expires.textContent = access.expiresAt ? access.expiresAt.toLocaleDateString(undefined, { dateStyle: 'long' }) : '—';
  const proOnly = document.querySelectorAll('[data-pro-only]');
  proOnly.forEach(element => { element.hidden = access.plan !== 'pro'; });
  const tierMessage = document.getElementById('tierMessage');
  if (tierMessage) tierMessage.textContent = access.plan === 'pro' ? 'Your Pro plan includes every Plus benefit.' : 'Your Plus plan is active.';
  const expiryWatch = window.setInterval(() => {
    if (!access.expiresAt || access.expiresAt.getTime() <= Date.now()) {
      window.clearInterval(expiryWatch);
      location.replace('home.html?reason=expired');
    }
  }, 30000);
  return access;
}

export async function updatePlanEntry() {
  const labels = [...document.querySelectorAll('[data-plan-label]')];
  const links = [...document.querySelectorAll('[data-plan-link]')];
  labels.forEach(el => { el.textContent = 'Checking your plan…'; });
  try {
    const access = await readPlan(await getSignedInUser());
    labels.forEach(el => { el.textContent = access.active ? `${access.plan.toUpperCase()} active` : 'Free plan'; });
    links.forEach(el => {
      const mode = el.dataset.planLink || 'practice';
      el.href = access.active ? 'plan-home.html' : (mode === 'plans' ? 'premium.html' : 'home.html');
      el.textContent = access.active ? `Open ${access.plan.toUpperCase()} workspace` : (mode === 'plans' ? 'Explore Plus and Pro' : 'Start free practice');
      el.setAttribute('aria-label', access.active ? `Open your ${access.plan} workspace` : (mode === 'plans' ? 'Explore Plus and Pro plans' : 'Start free practice'));
    });
    return access;
  } catch (error) {
    console.error('Could not check plan for entry page', error?.code || error);
    labels.forEach(el => { el.textContent = 'Plan status needs a retry'; });
    links.forEach(el => {
      el.href = '#';
      el.textContent = 'Retry plan check';
      el.setAttribute('aria-label', 'Retry checking your plan');
      el.onclick = event => { event.preventDefault(); updatePlanEntry(); };
    });
    return null;
  }
}
