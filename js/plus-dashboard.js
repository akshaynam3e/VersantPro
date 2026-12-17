import { db } from './firebase.js';
import { collection, getDocs, limit, orderBy, query } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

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

    const proLatest = document.getElementById('proLatestResult');
    if (proLatest && document.body.classList.contains('is-pro')) {
      try {
        const mockSnapshot = await getDocs(query(collection(db, 'premiumPractice', user.uid, 'mockTests'), orderBy('createdAt', 'desc'), limit(2)));
        if (!mockSnapshot.empty) {
          const latest = mockSnapshot.docs[0].data();
          const names = { jumble:'Jumble Words', repeat:'Repeat', conversation:'Conversation', dictation:'Dictation', blanks:'Fill in the Blanks', passage:'Passage' };
          const target = latest.weakestSection || 'dictation';
          const links = { jumble:'jumble-words.html', repeat:'repeat.html', conversation:'conversation.html', dictation:'dictation.html', blanks:'fill-in-the-blanks.html', passage:'passage.html' };
          const latestCount = Number(latest.questionCount) || 0;
          let trend = 'This is your first recorded mock; take another later to compare progress.';
          if (mockSnapshot.docs.length > 1) {
            const previousMock = mockSnapshot.docs[1].data();
            const previousCount = Number(previousMock.questionCount) || 0;
            if (latestCount && latestCount === previousCount) {
              const change = Math.round((Number(latest.totalScore) || 0) - (Number(previousMock.totalScore) || 0));
              trend = change > 0 ? `Up ${change} points from your previous mock.` : change < 0 ? `Down ${Math.abs(change)} points from your previous mock.` : 'Same overall score as your previous mock.';
            } else {
              trend = `The mock now has ${latestCount || 'a different number of'} questions; take another one of this length for a fair comparison.`;
            }
          }
          proLatest.innerHTML = `Your latest ${latestCount || 'practice'}-question mock readiness: <b>${Math.max(0,Math.min(100,Number(latest.totalScore)||0))}%</b>. ${esc(trend)} Your focus area is <b>${esc(names[target] || target)}</b>. ${esc(latest.recommendation || 'Try one focused practice session, then take another mock.')} <a href="${links[target] || 'pro-mock-test.html'}">Practice this section →</a>`;
        }
      } catch (mockError) {
        console.warn('Could not load the latest Pro mock result', mockError?.code || mockError);
        proLatest.textContent = 'Complete a Pro mock test to get a personal section recommendation here.';
      }
    }
  } catch (caught) {
    console.error('Could not load Plus practice data', caught);
    error.hidden = false;
    error.textContent = 'We could not load your practice data. Check your connection and deployed Firestore rules, then refresh.';
    for (const id of ['skillScores','savedMistakes','practiceHistory']) document.getElementById(id).textContent = 'Data could not be loaded.';
  }
}
