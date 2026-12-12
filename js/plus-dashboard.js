import { db } from './firebase.js';
import { collection, getDocs, orderBy, query } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const skills = ['speaking', 'reading', 'listening', 'writing'];
const nextPractice = { speaking: ['conversation.html', 'Conversation'], reading: ['passage.html', 'Passage'], listening: ['dictation.html', 'Dictation'], writing: ['fill-in-the-blanks.html', 'Fill in the blanks'] };
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
const asDate = value => value?.toDate ? value.toDate() : (value ? new Date(value) : null);

export async function loadPlusDashboard(user) {
  const error = document.getElementById('accessError');
  try {
    const snapshot = await getDocs(query(collection(db, 'premiumPractice', user.uid, 'attempts'), orderBy('createdAt', 'desc')));
    const attempts = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
    document.getElementById('attemptTotal').textContent = String(attempts.length);
    document.getElementById('overallAverage').textContent = attempts.length ? `${Math.round(attempts.reduce((sum, attempt) => sum + Number(attempt.score || 0), 0) / attempts.length)}%` : '—';

    const summaries = skills.map(skill => {
      const records = attempts.filter(attempt => attempt.skill === skill && Number.isFinite(Number(attempt.score)));
      const average = records.length ? Math.round(records.reduce((sum, attempt) => sum + Number(attempt.score), 0) / records.length) : null;
      return { skill, records, average };
    });
    const scoreBox = document.getElementById('skillScores');
    const populated = summaries.filter(item => item.average !== null);
    scoreBox.className = populated.length ? '' : 'empty';
    scoreBox.innerHTML = populated.length ? populated.map(item => `<div class="skill-row"><span>${esc(item.skill)}</span><div class="bar"><i style="width:${Math.max(0, Math.min(100, item.average))}%"></i></div><strong>${item.average}%</strong></div>`).join('') : 'No Plus practice attempts are recorded yet. Complete a practice module while signed in to start your history.';

    const mistakeCounts = new Map();
    attempts.forEach(attempt => (Array.isArray(attempt.mistakes) ? attempt.mistakes : []).forEach(mistake => {
      const clean = String(mistake).trim(); if (clean) mistakeCounts.set(clean, (mistakeCounts.get(clean) || 0) + 1);
    }));
    const mistakes = [...mistakeCounts.entries()].sort((a,b) => b[1] - a[1]).slice(0, 18);
    document.getElementById('mistakeTotal').textContent = String(mistakes.length);
    const mistakeBox = document.getElementById('savedMistakes');
    mistakeBox.className = mistakes.length ? '' : 'empty';
    mistakeBox.innerHTML = mistakes.length ? mistakes.map(([mistake,count]) => `<span class="mistake" title="Recorded ${count} time${count===1?'':'s'}">${esc(mistake)}</span>`).join('') : 'No missed words or ideas have been recorded yet.';

    const focus = [...populated].sort((a,b) => a.average - b.average)[0];
    const revision = document.getElementById('revisionHint');
    revision.innerHTML = focus ? `Your lowest recorded average is <b>${esc(focus.skill)}</b> at ${focus.average}%. Try a focused session: <a href="${nextPractice[focus.skill][0]}">${nextPractice[focus.skill][1]} →</a>` : 'Complete a few practice sessions to get a useful next-step suggestion.';

    const history = document.getElementById('practiceHistory');
    history.className = attempts.length ? 'list' : 'empty';
    history.innerHTML = attempts.length ? attempts.slice(0, 20).map(attempt => {
      const date = asDate(attempt.createdAt);
      const when = date && Number.isFinite(date.getTime()) ? date.toLocaleString() : 'Just recorded';
      return `<div class="entry"><b>${esc(attempt.module)} · ${esc(attempt.skill)}</b><small>${Math.max(0,Math.min(100,Number(attempt.score)||0))}%<br>${esc(when)}</small></div>`;
    }).join('') : 'Your member history begins with the first completed practice attempt after this update.';
  } catch (caught) {
    console.error('Could not load Plus practice data', caught);
    error.hidden = false;
    error.textContent = 'We could not load your practice data. Check your connection and deployed Firestore rules, then refresh.';
    for (const id of ['skillScores','savedMistakes','practiceHistory']) document.getElementById(id).textContent = 'Data could not be loaded.';
  }
}
