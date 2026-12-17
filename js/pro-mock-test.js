import { db } from './firebase.js';
import { addDoc, collection, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { guardPaidPage } from './plan-access.js';

const sections = [
  { id: 'jumble', title: 'Jumble Words', label: 'Sentence building', count: 10, practice: 'jumble-words.html' },
  { id: 'repeat', title: 'Repeat', label: 'Listening and repetition', count: 10, practice: 'repeat.html' },
  { id: 'conversation', title: 'Conversation', label: 'Speaking and response', count: 10, practice: 'conversation.html' },
  { id: 'dictation', title: 'Dictation', label: 'Listening and writing', count: 10, practice: 'dictation.html' },
  { id: 'blanks', title: 'Fill in the Blanks', label: 'Word choice and grammar', count: 10, practice: 'fill-in-the-blanks.html' },
  { id: 'passage', title: 'Passage', label: 'Reading and meaning recall', count: 10, practice: 'passage.html' }
];

const bank = {
  jumble: [
    ['The manager approved the revised project schedule.', 'The revised project schedule the manager approved.'],
    ['Our team will review the customer feedback tomorrow.', 'Our team will review customer feedback tomorrow.'],
    ['Please send the final report before the meeting.', 'Please send the final report before the meeting.'],
    ['The new training course begins next Monday.', 'The new training course begins next Monday.'],
    ['She explained the results clearly to her colleagues.', 'She explained the results clearly to her colleagues.'],
    ['The company opened a second office near the station.', 'The company opened a second office near the station.'],
    ['We should confirm the delivery date with the supplier.', 'We should confirm the delivery date with the supplier.'],
    ['He completed the online application during his lunch break.', 'He completed the online application during his lunch break.'],
    ['The presentation includes three practical examples.', 'The presentation includes three practical examples.'],
    ['They moved the interview to Thursday afternoon.', 'They moved the interview to Thursday afternoon.']
  ].map(([answer, scrambled]) => ({ kind: 'jumble', answer, scrambled: scrambled.split(' ') })),
  repeat: [
    'The library closes at six o’clock on weekdays.',
    'Please leave your visitor badge at the front desk.',
    'The new schedule gives everyone more time to prepare.',
    'Our customer service team responds within one business day.',
    'The train was delayed because of heavy rain.',
    'You can find the meeting notes in the shared folder.',
    'She plans to present the proposal after lunch.',
    'Remember to check the address before sending the package.',
    'The safety instructions are posted beside the entrance.',
    'A short break can help you concentrate again.'
  ].map(answer => ({ kind: 'repeat', answer })),
  conversation: [
    { prompt: 'How would you organize your work if two important tasks were due on the same day?', ideas: [['deadline', 'due'], ['priority', 'prioritize', 'important'], ['plan', 'schedule', 'time'], ['communicate', 'manager', 'team']] },
    { prompt: 'What would you do if a customer said that their order had arrived late?', ideas: [['apologize', 'sorry', 'regret'], ['listen', 'understand', 'details'], ['solution', 'resolve', 'replace', 'refund'], ['update', 'inform', 'follow up']] },
    { prompt: 'Why can clear communication help a team complete a project?', ideas: [['share', 'information', 'understand'], ['roles', 'responsibilities', 'expectations'], ['avoid', 'mistakes', 'confusion'], ['coordinate', 'progress', 'team']] },
    { prompt: 'How do you prepare for an interview or an important presentation?', ideas: [['research', 'learn', 'audience'], ['practice', 'rehearse'], ['organize', 'notes', 'structure'], ['confidence', 'questions', 'feedback']] },
    { prompt: 'What are some advantages of learning a new skill at work?', ideas: [['knowledge', 'skill', 'learn'], ['opportunity', 'career', 'growth'], ['confidence', 'independent'], ['adapt', 'change', 'useful']] },
    { prompt: 'How could a team reduce unnecessary delays in its daily work?', ideas: [['plan', 'schedule', 'organize'], ['communicate', 'update'], ['resources', 'materials', 'tools'], ['identify', 'problem', 'solve']] },
    { prompt: 'What should you consider before choosing between two job offers?', ideas: [['salary', 'benefits', 'pay'], ['responsibility', 'role', 'work'], ['location', 'travel', 'commute'], ['growth', 'values', 'future']] },
    { prompt: 'Describe a useful way to respond when you receive constructive feedback.', ideas: [['listen', 'carefully', 'understand'], ['ask', 'clarify', 'example'], ['reflect', 'consider', 'review'], ['improve', 'apply', 'practice']] },
    { prompt: 'How can people make a meeting more productive?', ideas: [['agenda', 'purpose', 'goal'], ['prepare', 'information', 'materials'], ['participate', 'focused', 'time'], ['actions', 'decisions', 'follow up']] },
    { prompt: 'What could you do to help a new colleague feel welcome?', ideas: [['introduce', 'team', 'people'], ['explain', 'process', 'tools'], ['offer', 'help', 'support'], ['include', 'invite', 'questions']] },
  ].map(item => ({ kind: 'conversation', ...item })),
  dictation: [
    'The conference room is available after three o’clock.',
    'We received the updated documents this morning.',
    'Please remember to attach the receipt to your expense form.',
    'Her manager offered to help with the presentation.',
    'The delivery should arrive before the end of the week.',
    'Our office will be closed on the public holiday.',
    'They discussed several ways to improve the service.',
    'I will call you as soon as I have the results.',
    'The training session includes a short written exercise.',
    'Everyone needs to register before entering the building.'
  ].map(answer => ({ kind: 'dictation', answer })),
  blanks: [
    { prompt: 'The team will ___ the results at tomorrow’s meeting.', answer: 'discuss' },
    { prompt: 'Please arrive ___ ten minutes before your interview.', answer: 'at least' },
    { prompt: 'She has worked at this company ___ 2022.', answer: 'since' },
    { prompt: 'The manager asked us to ___ the report by Friday.', answer: 'complete' },
    { prompt: 'We postponed the event ___ the weather was unsafe.', answer: 'because' },
    { prompt: 'He is responsible ___ preparing the monthly schedule.', answer: 'for' },
    { prompt: 'If you need help, please ___ your supervisor.', answer: 'contact' },
    { prompt: 'They have not received the package ___ .', answer: 'yet' },
    { prompt: 'The new software is easier to use ___ the old version.', answer: 'than' },
    { prompt: 'After reading the instructions, she ___ the form carefully.', answer: 'completed' }
  ].map(item => ({ kind: 'blanks', ...item })),
  passage: [
    { text: 'A small clinic noticed that many patients arrived late for appointments. The staff began sending text reminders one day in advance. They also changed the schedule to leave short breaks between visits. After two months, fewer appointments were missed and patients spent less time waiting.', ideas: [['clinic', 'patients'], ['text', 'reminders', 'message'], ['breaks', 'schedule'], ['fewer', 'missed', 'waiting']] },
    { text: 'A local shop wanted to reduce the amount of packaging it used. It began offering customers reusable bags and asked suppliers to deliver products in larger containers. The changes lowered waste and helped the shop save money on packaging.', ideas: [['shop', 'business'], ['reusable', 'bags'], ['suppliers', 'containers'], ['waste', 'save', 'money']] },
    { text: 'When a storm damaged the community garden, volunteers met to plan repairs. Some replaced broken fences, while others cleared branches and checked the plants. Neighbors donated tools and seeds, allowing the garden to reopen the following weekend.', ideas: [['storm', 'damaged'], ['volunteers', 'neighbors'], ['fence', 'branches', 'repairs'], ['tools', 'seeds', 'reopen']] },
    { text: 'A company introduced a quiet hour each morning so employees could finish tasks that required concentration. During that hour, meetings were not scheduled and messages were answered later. Staff reported fewer interruptions and completed complex work more efficiently.', ideas: [['company', 'employees'], ['quiet', 'morning', 'hour'], ['meetings', 'messages', 'interruptions'], ['completed', 'efficiently', 'concentration']] },
    { text: 'A student wanted to improve her English listening skills. She listened to a short news story each evening, wrote down unfamiliar words, and summarized the main idea aloud. Over time, she understood more details and spoke with greater confidence.', ideas: [['student', 'English'], ['listened', 'news', 'story'], ['words', 'summarized', 'main idea'], ['details', 'confidence', 'improve']] },
    { text: 'The city added protected bicycle lanes on several busy streets. Officials also installed signs showing drivers where to expect cyclists. After the changes, more residents rode to work and reported feeling safer on their journeys.', ideas: [['city', 'streets'], ['bicycle', 'lanes', 'cyclists'], ['signs', 'drivers'], ['residents', 'safer', 'work']] },
    { text: 'A family planned a trip but discovered that their train had been cancelled. They checked the travel website, chose a later service, and informed the hotel about their new arrival time. The quick changes helped them continue the trip without losing their reservation.', ideas: [['family', 'trip'], ['train', 'cancelled'], ['later', 'service', 'website'], ['hotel', 'arrival', 'reservation']] },
    { text: 'A library started a weekly reading group for adults who wanted to practise speaking. Each meeting began with a short story, followed by a discussion of its characters and ideas. Members said the friendly setting made it easier to share opinions.', ideas: [['library', 'reading group'], ['weekly', 'meeting'], ['story', 'characters', 'ideas'], ['friendly', 'share', 'opinions']] },
    { text: 'A restaurant reviewed customer comments and found that the lunch queue moved slowly. It added a second payment counter and displayed the menu near the entrance. Customers could decide what to order sooner, and waiting times became shorter.', ideas: [['restaurant', 'customers'], ['comments', 'queue', 'slowly'], ['counter', 'menu', 'entrance'], ['order', 'waiting', 'shorter']] },
    { text: 'A research team compared two methods for teaching new employees. One group watched demonstrations, while another completed guided tasks with a mentor. The team found that combining both methods helped new staff remember the process more accurately.', ideas: [['research', 'team'], ['methods', 'teaching', 'employees'], ['demonstrations', 'guided tasks', 'mentor'], ['combining', 'remember', 'accurately']] },
  ].map(item => ({ kind: 'passage', ...item }))
};

const expectedCount = sections.reduce((sum, section) => sum + section.count, 0);
if (expectedCount !== 60 || sections.some(section => !bank[section.id] || bank[section.id].length !== section.count)) {
  throw new Error('The Pro mock must contain exactly 10 questions in each of its six sections.');
}

const $ = id => document.getElementById(id);
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
const wordTokens = value => String(value || '').toLowerCase().replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean);
let access = null, questions = [], answers = [], index = 0, timer = null, transitionTimer = null, startTime = 0, remaining = 45 * 60, busy = false, activeRecognition = null;

function buildQuestionList() {
  questions = sections.flatMap(section => bank[section.id].map((item, localIndex) => ({ ...item, sectionId: section.id, sectionTitle: section.title, sectionIndex: localIndex + 1 })));
}
function shuffledTokens(text) {
  const original = String(text).match(/\S+/g) || [];
  const tokens = [...original];
  for (let i = tokens.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [tokens[i], tokens[j]] = [tokens[j], tokens[i]];
  }
  if (tokens.length > 1 && tokens.join(' ') === original.join(' ')) [tokens[0], tokens[1]] = [tokens[1], tokens[0]];
  return tokens;
}
function playText(text) {
  if (!('speechSynthesis' in window)) { $('testStatus').textContent = 'Audio playback is unavailable on this browser. You can still use the written response option.'; return; }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US'; utterance.rate = 0.92;
  window.speechSynthesis.speak(utterance);
}
function startSpeechInput() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) { $('testStatus').textContent = 'Speech-to-text is not available here. Type your response instead.'; return; }
  if (activeRecognition) activeRecognition.stop();
  const recognition = new Recognition();
  const questionIndex = index;
  activeRecognition = recognition;
  recognition.lang = 'en-US'; recognition.interimResults = false; recognition.maxAlternatives = 1;
  $('speakAnswer').disabled = true;
  $('testStatus').textContent = 'Listening… speak now.';
  recognition.onresult = event => { if (index !== questionIndex || busy || $('testPanel').hidden) return; $('answerInput').value = event.results[0][0].transcript; $('testStatus').textContent = 'Transcript captured. You may edit it before submitting.'; };
  recognition.onerror = () => { if (index === questionIndex) $('testStatus').textContent = 'Microphone input was unavailable. Type your answer instead.'; };
  recognition.onend = () => {
    if (activeRecognition === recognition) activeRecognition = null;
    if (index === questionIndex && !busy) { $('speakAnswer').disabled = false; if ($('testStatus').textContent === 'Listening… speak now.') $('testStatus').textContent = 'Listening ended. You may edit the transcript or type your answer.'; }
  };
  recognition.start();
}
function showQuestion() {
  if (transitionTimer) { clearTimeout(transitionTimer); transitionTimer = null; }
  if (activeRecognition) { activeRecognition.stop(); activeRecognition = null; }
  window.speechSynthesis?.cancel();
  $('sectionTransition').hidden = true;
  $('testPanel').hidden = false;
  const q = questions[index], total = questions.length;
  $('questionNumber').textContent = `Question ${index + 1} of ${total}`;
  $('sectionLabel').textContent = `${q.sectionTitle} · ${q.sectionIndex} of ${sections.find(s => s.id === q.sectionId).count}`;
  $('progressFill').style.width = `${Math.round(index / total * 100)}%`;
  $('promptTitle').textContent = q.sectionTitle;
  $('testStatus').textContent = 'Your response is not saved until you finish this mock test.';
  $('answerInput').value = '';
  const media = $('questionMedia'), prompt = $('questionPrompt'), audio = $('playAudio'), mic = $('speakAnswer');
  media.innerHTML = ''; audio.hidden = true; mic.hidden = true; mic.disabled = false;
  $('answerInput').placeholder = 'Type your response here…';
  if (q.kind === 'jumble') {
    prompt.textContent = 'Arrange the words into a clear sentence:';
    media.innerHTML = `<div class="word-pool">${shuffledTokens(q.answer).map(word => `<span>${escapeHTML(word)}</span>`).join('')}</div>`;
    $('answerInput').placeholder = 'Write the complete sentence in the correct order';
  } else if (q.kind === 'repeat') {
    prompt.textContent = 'Listen to the sentence, then repeat it aloud. You may speak or type a transcript.';
    audio.hidden = false; audio.textContent = '▶ Play sentence'; audio.dataset.text = q.answer;
    mic.hidden = false; $('answerInput').placeholder = 'Speak, or type the sentence you heard';
  } else if (q.kind === 'conversation') {
    prompt.textContent = q.prompt;
    mic.hidden = false; $('answerInput').placeholder = 'Give a complete answer with reasons or examples';
  } else if (q.kind === 'dictation') {
    prompt.textContent = 'Listen to the sentence and type what you hear. The reference text appears after the test.';
    audio.hidden = false; audio.textContent = '▶ Play dictation'; audio.dataset.text = q.answer;
    $('answerInput').placeholder = 'Type the sentence you heard';
  } else if (q.kind === 'blanks') {
    prompt.textContent = q.prompt;
    $('answerInput').placeholder = 'Type the missing word or phrase';
  } else {
    prompt.textContent = 'Read the passage, then summarize its main ideas in your own words.';
    media.innerHTML = `<div class="passage-box" id="passageText">${escapeHTML(q.text)}</div><button class="text-button" type="button" id="hidePassage">Hide passage before writing</button>`;
    $('answerInput').placeholder = 'Summarize the passage in your own words';
    $('hidePassage').addEventListener('click', () => { $('passageText').textContent = 'Passage hidden. Write the main ideas you remember.'; $('hidePassage').disabled = true; });
  }
  if (window.matchMedia('(min-width: 701px)').matches) $('answerInput').focus({ preventScroll: true });
}
function normalized(value) { return wordTokens(value).join(' '); }
function editDistance(a, b) {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = prev[0]; prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const old = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = old;
    }
  }
  return prev[b.length];
}
function textAccuracy(expected, actual) {
  const a = wordTokens(expected), b = wordTokens(actual);
  if (!a.length) return 0;
  return Math.max(0, Math.round(100 * (1 - editDistance(a, b) / Math.max(a.length, b.length, 1))));
}
function ideasScore(ideas, response) {
  const text = normalized(response);
  const found = ideas.filter(group => group.some(term => text.includes(normalized(term))));
  const coverage = ideas.length ? found.length / ideas.length : 0;
  const length = Math.min(1, wordTokens(response).length / 28);
  return { score: Math.round((coverage * 80 + length * 20)), found: found.length, total: ideas.length, missing: ideas.filter(group => !group.some(term => text.includes(normalized(term)))).map(group => group[0]) };
}
function scoreQuestion(q, response) {
  const answer = String(response || '').trim();
  if (!answer) return { score: 0, missing: ['No response submitted.'], expected: q.answer || q.ideas?.map(group => group[0]).join(', ') || '' };
  if (q.kind === 'conversation' || q.kind === 'passage') {
    const result = ideasScore(q.ideas, answer);
    return { ...result, expected: q.answer || q.ideas.map(group => group[0]).join(', ') };
  }
  const score = textAccuracy(q.answer, answer);
  return { score, missing: score < 90 ? [q.answer] : [], expected: q.answer };
}
function remainingLabel() {
  const m = Math.floor(remaining / 60), s = remaining % 60;
  $('timer').textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  if (remaining <= 300) $('timer').classList.add('urgent');
}
function startTest() {
  buildQuestionList(); answers = Array(questions.length).fill(''); index = 0; remaining = 45 * 60; startTime = Date.now();
  $('intro').hidden = true; $('testPanel').hidden = false; remainingLabel(); showQuestion();
  timer = setInterval(() => { remaining--; remainingLabel(); if (remaining <= 0) finishTest(true); }, 1000);
  window.addEventListener('beforeunload', warnExit);
}
function warnExit(event) { event.preventDefault(); event.returnValue = ''; }
function submitQuestion() {
  if (busy) return;
  if (activeRecognition) { activeRecognition.stop(); activeRecognition = null; }
  answers[index] = $('answerInput').value.trim();
  if (index === questions.length - 1) finishTest(false);
  else {
    const completed = questions[index];
    index++;
    const next = questions[index];
    if (completed.sectionId !== next.sectionId) showSectionTransition(completed, next);
    else showQuestion();
  }
}
function showSectionTransition(completed, next) {
  if (activeRecognition) { activeRecognition.stop(); activeRecognition = null; }
  window.speechSynthesis?.cancel();
  const nextSection = sections.find(section => section.id === next.sectionId);
  $('testPanel').hidden = true;
  $('sectionTransition').hidden = false;
  $('progressFill').style.width = `${Math.round(index / questions.length * 100)}%`;
  $('completedSectionLabel').textContent = `${completed.sectionTitle} complete`;
  $('nextSectionTitle').textContent = `Next: ${next.sectionTitle}`;
  $('nextSectionDescription').textContent = `You’ve finished ${completed.sectionIndex} questions. Next is ${nextSection.label}, with ${nextSection.count} questions.`;
  transitionTimer = setTimeout(showQuestion, 2500);
}
function buildAnalysis(results, elapsed) {
  const scores = Object.fromEntries(sections.map(section => {
    const items = results.filter(result => result.question.sectionId === section.id);
    return [section.id, Math.round(items.reduce((sum, item) => sum + item.score, 0) / items.length)];
  }));
  const errors = Object.fromEntries(sections.map(section => [section.id, results.filter(result => result.question.sectionId === section.id && result.score < 70).length]));
  const ranked = [...sections].sort((a, b) => scores[a.id] - scores[b.id]);
  const weak = ranked[0], strong = ranked[ranked.length - 1];
  const total = Math.round(results.reduce((sum, item) => sum + item.score, 0) / results.length);
  const band = total >= 80 ? 'Strong practice readiness' : total >= 60 ? 'Developing practice readiness' : 'Early practice stage';
  const advice = scores[weak.id] < 60
    ? `Focus next on ${weak.title}. Review the missed responses, then complete a short ${weak.title.toLowerCase()} practice session.`
    : `Keep building consistency in ${weak.title}, your lowest section. Repeat a focused session and compare your next mock.`;
  return { scores, errors, weak, strong, total, band, advice, elapsed };
}
async function finishTest(timedOut) {
  if (busy) return; busy = true; clearInterval(timer); timer = null; if (transitionTimer) { clearTimeout(transitionTimer); transitionTimer = null; } window.removeEventListener('beforeunload', warnExit);
  if (activeRecognition) { activeRecognition.stop(); activeRecognition = null; }
  window.speechSynthesis?.cancel();
  if (timedOut) $('testStatus').textContent = 'Time ended. Unanswered questions are scored as unanswered.';
  const results = questions.map((question, i) => ({ question, response: answers[i] || '', ...scoreQuestion(question, answers[i]) }));
  const analysis = buildAnalysis(results, Math.max(0, Math.round((Date.now() - startTime) / 1000)));
  showResults(results, analysis);
  try {
    await addDoc(collection(db, 'premiumPractice', access.user.uid, 'mockTests'), {
      uid: access.user.uid, questionCount: questions.length, answeredCount: answers.filter(answer => answer.trim()).length,
      totalScore: analysis.total, sectionScores: analysis.scores, sectionErrors: analysis.errors,
      weakestSection: analysis.weak.id, strongestSection: analysis.strong.id,
      readinessBand: analysis.band, recommendation: analysis.advice,
      elapsedSeconds: analysis.elapsed, createdAt: serverTimestamp()
    });
    $('saveNote').textContent = 'Your Pro mock result is saved to your private account.';
  } catch (error) {
    console.error('Could not save Pro mock result', error);
    $('saveNote').textContent = 'Your result is shown here, but could not be saved. Confirm that the latest Pro Firestore rules are deployed and try again next time.';
  }
  busy = false;
}
function showResults(results, analysis) {
  $('testPanel').hidden = true; $('resultPanel').hidden = false; $('progressFill').style.width = '100%';
  $('resultScore').textContent = `${analysis.total}%`;
  $('readinessBand').textContent = analysis.band;
  $('readinessNote').textContent = 'This is a practice-readiness indicator based on this mock, not a verified probability of passing the official test.';
  $('recommendation').innerHTML = `<strong>Next practice:</strong> ${escapeHTML(analysis.advice)} <a href="${escapeHTML(analysis.weak.practice)}">Open ${escapeHTML(analysis.weak.title)} →</a>`;
  $('sectionResults').innerHTML = sections.map(section => `<div class="result-row"><div><strong>${escapeHTML(section.title)}</strong><small>${analysis.errors[section.id]} responses below 70%</small></div><div class="result-bar"><i style="width:${analysis.scores[section.id]}%"></i></div><b>${analysis.scores[section.id]}%</b></div>`).join('');
  $('strengthSummary').textContent = `Strongest: ${analysis.strong.title} (${analysis.scores[analysis.strong.id]}%). Focus area: ${analysis.weak.title} (${analysis.scores[analysis.weak.id]}%).`;
  $('timeSummary').textContent = `Completed in ${Math.floor(analysis.elapsed / 60)} min ${analysis.elapsed % 60} sec · ${results.length} questions · ${sections.length} sections.`;
  $('reviewList').innerHTML = results.filter(item => item.score < 90).map(item => `<details class="review-item"><summary>${escapeHTML(item.question.sectionTitle)} · Q${item.question.sectionIndex} — ${item.score}%</summary><p><strong>Your response:</strong> ${escapeHTML(item.response || 'No response')}</p><p><strong>Reference / key ideas:</strong> ${escapeHTML(item.expected)}</p>${item.missing?.length ? `<p><strong>Review:</strong> ${escapeHTML(item.missing.join(', '))}</p>` : ''}</details>`).join('') || '<p>Excellent work — no major response gaps were identified by this practice rubric.</p>';
  $('resultsTop').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
$('startMock').addEventListener('click', startTest);
$('continueSection').addEventListener('click', showQuestion);
$('submitAnswer').addEventListener('click', submitQuestion);
$('playAudio').addEventListener('click', () => playText($('playAudio').dataset.text));
$('speakAnswer').addEventListener('click', startSpeechInput);
$('answerInput').addEventListener('keydown', event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') submitQuestion(); });
$('exitMock').addEventListener('click', () => { if (confirm('Leave this mock test? Your in-progress responses will not be saved.')) location.href = 'plan-home.html'; });
$('returnWorkspace').addEventListener('click', () => location.href = 'plan-home.html');

guardPaidPage('pro').then(result => {
  if (!result) return;
  access = result;
  $('accessStatus').textContent = `Pro active · expires ${result.expiresAt?.toLocaleDateString() || '—'}`;
  $('pageShell').hidden = false;
});
