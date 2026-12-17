import { guardPaidPage } from './plan-access.js';
import { loadPlusDashboard } from './plus-dashboard.js';

guardPaidPage('plus').then(access => {
  if (!access) return;
  const workspace = document.getElementById('pageShell');
  if (workspace) workspace.hidden = false;
  document.body.classList.toggle('is-pro', access.plan === 'pro');
  loadPlusDashboard(access.user);
});
