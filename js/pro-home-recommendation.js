import { auth, db } from './firebase.js';
import { collection, getDocs, limit, orderBy, query } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { getSignedInUser, readPlan } from './plan-access.js';

const moduleNames = { jumble:'Jumble Words', repeat:'Repeat', conversation:'Conversation', dictation:'Dictation', blanks:'Fill in the Blanks', passage:'Passage' };
const moduleLinks = { jumble:'jumble-words.html', repeat:'repeat.html', conversation:'conversation.html', dictation:'dictation.html', blanks:'fill-in-the-blanks.html', passage:'passage.html' };
const banner = document.getElementById('proSuggestion');
let verifiedPro = false;

async function showSuggestion() {
  if (!banner) return;
  try {
    const user = auth.currentUser || await getSignedInUser();
    if (!user) return;
    const access = await readPlan(user);
    if (access.plan !== 'pro' || !access.active) return;
    verifiedPro = true;
    banner.hidden = false;
    const recentMocks = await getDocs(query(collection(db, 'premiumPractice', user.uid, 'mockTests'), orderBy('createdAt', 'desc'), limit(1)));
    if (recentMocks.empty) {
      document.getElementById('proSuggestionTitle').textContent = 'Your Pro practice suggestion';
      document.getElementById('proSuggestionText').textContent = 'Start with the 60-question mock test, with 10 questions in each section. Your review will suggest what to practise next.';
      document.getElementById('proSuggestionLink').href = 'pro-mock-test.html';
      document.getElementById('proSuggestionLink').textContent = 'Start the Pro mock →';
      return;
    }
    const result = recentMocks.docs[0].data();
    const section = result.weakestSection || 'dictation';
    const score = Math.max(0, Math.min(100, Number(result.sectionScores?.[section]) || 0));
    document.getElementById('proSuggestionTitle').textContent = `Suggested next: ${moduleNames[section] || 'focused practice'}`;
    document.getElementById('proSuggestionText').textContent = `Your latest mock showed ${score}% in this section. ${result.recommendation || `Practise ${moduleNames[section] || 'this section'} before your next mock.`}`;
    document.getElementById('proSuggestionLink').href = moduleLinks[section] || 'pro-mock-test.html';
    document.getElementById('proSuggestionLink').textContent = `Practise ${moduleNames[section] || 'this section'} →`;
  } catch (error) {
    console.warn('Could not load the Pro recommendation', error?.code || error);
    if (verifiedPro) {
      document.getElementById('proSuggestionTitle').textContent = 'Your Pro practice suggestion';
      document.getElementById('proSuggestionText').textContent = 'Take the 60-question mock to see which of your six practice sections needs the most attention.';
      document.getElementById('proSuggestionLink').href = 'pro-mock-test.html';
      document.getElementById('proSuggestionLink').textContent = 'Start the Pro mock →';
    }
  }
}
showSuggestion();
