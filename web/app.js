(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const root = $('app');
  // Keep a clean copy of the original dashboard markup. Returning home should
  // restore this view in-place; reloading the whole WebView can strand the user
  // on the same page or interrupt the native navigation-depth update.
  const homeMarkup = root ? root.innerHTML : '';
  const state = { view:'home', theme:null, wordIndex:0, question:0, correct:0, roundDone:false, viewer:null, depth:0, quizSet:[], quizReturnView:'theme' };
  const native = window.AphyAndroid || null;
  const themes = window.APHY_VOCABULARY || [];
  const modelFiles = { dog:'dog.glb', cat:'cat.glb', cow:'cow.glb', lion:'lion.glb', elephant:'elephant.glb' };

  function student() {
    const name = native && native.studentName ? native.studentName() : 'Little Learner';
    const avatar = native && native.avatar ? native.avatar() : '🦁';
    const stars = native && native.stars ? native.stars() : 0;
    const streak = native && native.streak ? native.streak() : 0;
    return {name:name || 'friend', avatar:avatar || '🦁', stars:Number(stars)||0, streak:Number(streak)||0};
  }
  function updateStudent() {
    const s = student();
    $('studentName').textContent = s.name;
    $('heroName').textContent = s.name.split(' ')[0];
    $('avatar').textContent = s.avatar;
    $('starCount').textContent = s.stars;
    $('streakCount').textContent = s.streak;
  }
  function navDepth() {
    if (native && native.setNavigationDepth) native.setNavigationDepth(state.depth);
  }
  function setView(view) {
    state.view = view;
    state.depth = view === 'home' ? 0 : 1;
    navDepth();
    if (state.viewer) { state.viewer.dispose(); state.viewer = null; }
    if (view === 'home') renderHome();
    else if (view === 'vocabulary') renderVocabulary();
    else if (view === 'reading') renderReading();
    else if (view === 'phonics') renderPhonics();
    else if (view === 'grammar') renderGrammar();
    else if (view === 'writing') renderWriting();
    else if (view === 'speaking') renderSpeaking();
    else if (view === 'practice') { state.theme = themes.find(t => t.id === 'animals') || themes[0]; startQuiz(true); }
  }
  function pageHead(title, subtitle) {
    return `<div class="page-head"><button class="back-button" data-action="back" aria-label="Back">‹</button><div><h1 class="page-title">${title}</h1><p class="page-subtitle">${subtitle}</p></div></div>`;
  }
  function renderHome() {
    disposeViewer();
    // Restore the dashboard without reloading the document. This keeps the
    // delegated click handlers alive and works the same for downloaded HTML
    // content and the bundled APK version.
    if (!root.querySelector('.hero')) root.innerHTML = homeMarkup;
    updateStudent();
  }
  function disposeViewer() {
    if (state.viewer) { state.viewer.dispose(); state.viewer = null; }
  }
  function modelForWord(word) {
    return modelFiles[String(word || '').toLowerCase()] || null;
  }
  function renderVocabulary() {
    disposeViewer();
    root.innerHTML = `${pageHead('Vocabulary','Choose a theme and explore new words.')}<div class="panel vocab-intro"><div class="pill">20 LEARNING THEMES</div><h2 style="margin:11px 0 5px">Words come alive! 🌈</h2><p class="page-subtitle">Explore pictures, meanings and friendly 3D animals. Tap any theme to begin.</p></div><div class="theme-grid">${themes.map(t=>`<button class="theme-card" data-theme-id="${t.id}" style="--theme-color:${t.color||'#a28af7'}"><span class="theme-emoji">${t.emoji||'📘'}</span><span class="theme-name">${t.title}</span><span class="theme-count">${(t.words||[]).length} words</span></button>`).join('')}</div>`;
  }
  function openTheme(id) {
    const selected = themes.find(t => t.id === id);
    if (!selected) return;
    disposeViewer(); state.theme = selected; state.wordIndex = 0; state.view = 'theme'; state.depth = 2; navDepth(); renderTheme();
  }
  function renderTheme() {
    disposeViewer();
    const t = state.theme || themes[0];
    if (!t) return renderVocabulary();
    root.innerHTML = `${pageHead(t.title,`${(t.words||[]).length} words to explore and practise.`)}<div class="panel"><div class="theme-overview"><span class="theme-emoji large">${t.emoji||'📘'}</span><div><div class="pill">WORD LIBRARY</div><h2 style="margin:7px 0 2px">${t.title}</h2><p class="page-subtitle">${(t.rhymes||[]).length ? `${t.rhymes.length} rhyme activities included` : 'Learn each word and say it aloud.'}</p></div></div><button class="primary-button wide-button" data-action="start-theme-quiz">Start practice ⭐</button></div><div class="section-heading compact-heading"><div><span class="eyebrow">WORD COLLECTION</span><h2>Tap a word to learn</h2></div></div><div class="word-grid">${(t.words||[]).map((w,i)=>`<button class="word-card" data-word-index="${i}"><span class="word-emoji">${w.e||'🔤'}</span><strong>${w.w}</strong></button>`).join('')}</div>`;
  }
  function openWord(index) {
    const words = state.theme && state.theme.words || [];
    if (!words.length) return;
    state.wordIndex = (index + words.length) % words.length;
    state.view = 'word'; state.depth = 3; navDepth(); renderWordDetail();
  }
  function renderWordDetail() {
    disposeViewer();
    const t = state.theme; const word = t.words[state.wordIndex];
    const model = modelForWord(word.w);
    const visual = model
      ? `<div class="animal-stage detail-stage"><canvas id="detailModel" class="animal-canvas"></canvas><span class="model-hint">Drag to rotate</span></div>`
      : `<div class="emoji-stage">${word.e||'🔤'}</div>`;
    root.innerHTML = `${pageHead(t.title,'Look, listen and learn this word.')}<div class="panel word-detail"><div class="pill">WORD ${state.wordIndex+1} OF ${t.words.length}</div>${visual}<h2>${word.w}</h2><p class="page-subtitle">${word.e||''} ${word.w}</p><button class="secondary-button wide-button" data-action="speak-word">🔊 Listen to the word</button><div class="detail-nav"><button class="secondary-button" data-action="previous-word">‹ Previous</button><button class="secondary-button" data-action="next-word">Next ›</button></div><button class="primary-button wide-button" data-action="start-theme-quiz">Practice this theme ⭐</button></div>`;
    if (model) mountModel('detailModel', model, word.e || '🔤');
  }
  function mountModel(canvasId, fileName, fallbackEmoji) {
    const canvas = $(canvasId); if (!canvas) return;
    try {
      state.viewer = AphyGLB.mount(canvas, `assets/models/${fileName}`);
      state.viewer.ready.catch(() => {
        const stage = canvas.parentElement;
        stage.innerHTML = `<div style="position:relative;z-index:2;text-align:center"><div style="font-size:92px">${fallbackEmoji}</div><div class="viewer-error">3D model unavailable. Showing picture fallback.</div></div>`;
      });
    } catch (error) {
      canvas.parentElement.innerHTML = `<div style="position:relative;z-index:2;text-align:center"><div style="font-size:92px">${fallbackEmoji}</div><div class="viewer-error">3D viewing is not supported. Showing picture fallback.</div></div>`;
    }
  }
  function shuffled(items) { return [...items].sort(() => Math.random() - 0.5); }
  function startQuiz(practice) {
    if (!state.theme) state.theme = themes.find(t => t.id === 'animals') || themes[0];
    state.question = 0; state.correct = 0; state.roundDone = false; state.answered = false;
    state.quizReturnView = practice ? 'home' : 'theme';
    const total = Math.min(8, state.theme.words.length);
    state.quizSet = shuffled(state.theme.words.map((_,i)=>i)).slice(0,total);
    state.view = 'quiz'; state.depth = practice ? 1 : 3; navDepth(); renderQuestion();
  }
  function letterOptions(answer) {
    const alphabet = 'abcdefghijklmnopqrstuvwxyz'.split('').filter(x=>x!==answer);
    return shuffled([answer, ...shuffled(alphabet).slice(0,3)]);
  }
  function renderQuestion() {
    state.answered = false; disposeViewer();
    if (state.question >= state.quizSet.length) return renderResult();
    const word = state.theme.words[state.quizSet[state.question]];
    const wordText = String(word.w || '').toLowerCase();
    const model = modelForWord(wordText);
    const mode = wordText.length > 2 ? state.question % 3 : state.question % 2;
    let prompt, answer, options, extra = '';
    if (mode === 0) {
      prompt = 'Which word matches the picture?'; answer = wordText;
      const pool = state.theme.words.filter(w=>w.w.toLowerCase()!==wordText).map(w=>w.w);
      options = shuffled([word.w, ...shuffled(pool).slice(0,3)]);
    } else if (mode === 1) {
      prompt = `Which letter does “${wordText}” start with?`; answer = wordText[0];
      options = letterOptions(answer);
      extra = `<div class="letter-focus">${word.e||'🔤'} <strong>${wordText}</strong></div>`;
    } else {
      const index = Math.max(1, Math.floor(wordText.length/2));
      answer = wordText[index]; prompt = 'Choose the missing letter.';
      const pattern = wordText.split('').map((ch,i)=>i===index?'_':ch).join(' ');
      extra = `<div class="missing-focus">${pattern}</div>`;
      options = letterOptions(answer);
    }
    state.currentAnswer = answer;
    const visual = mode===0
      ? (model ? `<div class="animal-stage quiz-stage"><canvas id="questionModel" class="animal-canvas"></canvas><span class="model-hint">Drag to rotate</span></div>` : `<div class="emoji-stage quiz-emoji">${word.e||'🔤'}</div>`)
      : (model ? `<div class="animal-stage quiz-stage compact-stage"><canvas id="questionModel" class="animal-canvas"></canvas></div>` : `<div class="emoji-stage quiz-emoji compact-emoji">${word.e||'🔤'}</div>`);
    root.innerHTML = `${pageHead(`${state.theme.title} Practice`,'Look carefully, think and choose an answer.')}<div class="panel"><div style="display:flex;justify-content:space-between;align-items:center"><span class="pill">QUESTION ${state.question+1} OF ${state.quizSet.length}</span><strong style="font-size:12px;color:#a68be5">⭐ ${state.correct} correct</strong></div><div class="progress-track"><div class="progress-fill" style="width:${state.question/state.quizSet.length*100}%"></div></div>${visual}${extra}<div class="question-label">LOOK & THINK</div><h2 class="question-title">${prompt}</h2><div class="answer-grid">${options.map(o=>`<button class="answer-option" data-answer="${o}">${o}</button>`).join('')}</div><p class="feedback" id="feedback"></p><button class="primary-button wide-button" id="nextQuestion" disabled>Next question →</button></div>`;
    if (model) mountModel('questionModel', model, word.e||'🔤');
    root.querySelectorAll('[data-answer]').forEach(button => button.addEventListener('click', () => chooseAnswer(button)));
    $('nextQuestion').addEventListener('click', () => { state.question++; renderQuestion(); });
  }
  function chooseAnswer(button) {
    if (state.answered) return;
    state.answered = true;
    const correct = button.dataset.answer.toLowerCase() === state.currentAnswer.toLowerCase();
    if (correct) state.correct++;
    root.querySelectorAll('[data-answer]').forEach(b => {
      b.disabled = true;
      if (b.dataset.answer.toLowerCase() === state.currentAnswer.toLowerCase()) b.classList.add('correct');
    });
    if (!correct) button.classList.add('wrong');
    $('feedback').textContent = correct ? '🌟 Excellent! You got it right!' : `Good try! The correct answer is ${state.currentAnswer}.`;
    $('feedback').style.color = correct ? '#3a9a68' : '#c07855';
    $('nextQuestion').disabled = false;
    $('nextQuestion').textContent = state.question === state.quizSet.length-1 ? 'See my score →' : 'Next question →';
    if (native && native.speak) native.speak(correct ? 'Excellent! Correct answer.' : `The correct answer is ${state.currentAnswer}.`);
  }
  function renderResult() {
    disposeViewer();
    const stars = state.correct >= Math.ceil(state.quizSet.length*.8) ? 3 : state.correct >= Math.ceil(state.quizSet.length*.5) ? 2 : 1;
    if (!state.roundDone) {
      state.roundDone = true;
      if (native && native.recordRound) native.recordRound(stars);
      window.setTimeout(updateStudent, 250);
    }
    root.innerHTML = `<div class="panel result-card"><div class="result-emoji">${stars===3?'🏆':stars===2?'🌟':'💛'}</div><h2>Well done!</h2><p>You answered ${state.correct} out of ${state.quizSet.length} questions correctly in ${state.theme.title}.</p><div style="font-size:30px;color:#f5b94e;margin:14px">${'★'.repeat(stars)}${'☆'.repeat(3-stars)}</div><button class="primary-button wide-button" data-action="retry">Play again</button><button class="secondary-button wide-button" data-action="back-to-theme">Back to words</button><button class="secondary-button wide-button" data-action="home">Back to dashboard</button></div>`;
  }
  function appBack() {
    // Practice Zone starts its quiz from the dashboard, so Back must return
    // there. A quiz launched from a theme returns to that theme instead.
    if (state.view === 'quiz') {
      if (state.quizReturnView === 'home') { setView('home'); return true; }
      if (state.theme) { disposeViewer(); state.view = 'theme'; state.depth = 2; navDepth(); renderTheme(); return true; }
      setView('home');
      return true;
    }
    if (state.view === 'word') {
      if (state.theme) { disposeViewer(); state.view = 'theme'; state.depth = 2; navDepth(); renderTheme(); return true; }
      setView('vocabulary');
      return true;
    }
    if (state.view === 'theme') { setView('vocabulary'); return true; }
    // Every top-level learning section (Vocabulary, Reading, Phonics,
    // Grammar, Writing, Speaking and Practice) returns to the dashboard.
    if (state.view !== 'home') { setView('home'); return true; }
    return false;
  }
  function renderReading() {
    root.innerHTML = `${pageHead('Reading','Read a little story and answer a question.')}<div class="panel"><div class="pill">SHORT STORY</div><h2 style="margin:12px 0">My Little Dog 🐶</h2><div class="story-text">I have a little dog. His name is Bruno. He is brown and white. Bruno likes to play with a ball. He runs fast and wags his tail. I love my little dog.</div><button class="secondary-button wide-button" data-action="read-story">🔊 Listen to the story</button><div class="question-label" style="margin-top:22px">CHECK YOUR UNDERSTANDING</div><h3 style="text-align:center">What is the dog's name?</h3><div class="answer-grid"><button class="answer-option" data-reading-answer="Bruno">Bruno</button><button class="answer-option" data-reading-answer="Tommy">Tommy</button></div><p class="feedback" id="readingFeedback"></p></div>`;
    root.querySelectorAll('[data-reading-answer]').forEach(b=>b.addEventListener('click',()=>{const ok=b.dataset.readingAnswer==='Bruno';$('readingFeedback').textContent=ok?'Correct! The dog is Bruno.':'Try again. Read the story once more.';b.classList.add(ok?'correct':'wrong');if(native&&native.speak)native.speak(ok?'Correct! The dog is Bruno.':'Try again.');}));
  }
  function renderPhonics() {
    root.innerHTML = `${pageHead('Phonics','Listen to a sound and find the first letter.')}<div class="panel" style="text-align:center"><div class="pill">LETTER SOUND</div><div style="font-size:92px;font-weight:1000;color:#9984ed;margin:18px">C</div><h2> C says /k/</h2><div class="animal-stage" style="min-height:160px;margin:14px 0"><div style="font-size:90px">🐱</div></div><h3>Which letter does <em>cat</em> start with?</h3><div class="choice-row" style="justify-content:center"><button class="choice-chip" data-phonics="B">B</button><button class="choice-chip" data-phonics="C">C</button><button class="choice-chip" data-phonics="D">D</button></div><p class="feedback" id="phonicsFeedback"></p><button class="secondary-button wide-button" data-action="say-cat">🔊 Hear the word “cat”</button></div>`;
    root.querySelectorAll('[data-phonics]').forEach(b=>b.addEventListener('click',()=>{$('phonicsFeedback').textContent=b.dataset.phonics==='C'?'Amazing! Cat starts with C.':'Try again. Listen to the first sound.';b.classList.add(b.dataset.phonics==='C'?'correct':'wrong');}));
  }
  function renderGrammar() {
    root.innerHTML = `${pageHead('Grammar','Learn about naming words.')}<div class="panel"><div class="pill">NOUNS</div><h2>Find the naming word.</h2><p class="story-text">A <strong>dog</strong> runs in the park.</p><p class="page-subtitle">Which word names an animal?</p><div class="choice-row" style="margin-top:15px"><button class="choice-chip" data-noun="dog">dog</button><button class="choice-chip" data-noun="runs">runs</button><button class="choice-chip" data-noun="in">in</button></div><p class="feedback" id="grammarFeedback"></p></div>`;
    root.querySelectorAll('[data-noun]').forEach(b=>b.addEventListener('click',()=>{$('grammarFeedback').textContent=b.dataset.noun==='dog'?'Correct! Dog is a naming word (noun).':'Look for the word that names an animal.';b.classList.add(b.dataset.noun==='dog'?'correct':'wrong');}));
  }
  function renderWriting() {
    root.innerHTML = `${pageHead('Writing','Write one simple sentence.')}<div class="panel"><div class="pill">GUIDED WRITING</div><h2>Write about your pet.</h2><p class="page-subtitle">You can write: My pet is a dog.</p><textarea id="writingAnswer" class="simple-answer" rows="3" placeholder="My pet is a ..." style="margin-top:14px;resize:vertical"></textarea><button class="primary-button wide-button" data-action="check-writing">Check my sentence</button><p class="feedback" id="writingFeedback"></p></div>`;
  }
  function renderSpeaking() {
    root.innerHTML = `${pageHead('Speaking & Listening','Listen and repeat the sentence.')}<div class="panel" style="text-align:center"><div style="font-size:65px;margin:8px">🎤</div><div class="pill">SPEAKING PRACTICE</div><h2 style="line-height:1.45">I can see a little dog.</h2><p class="page-subtitle">Listen first. Then say the sentence aloud.</p><button class="primary-button wide-button" data-action="speak-sentence">🔊 Listen</button><button class="secondary-button wide-button" data-action="speak-sentence">🎙️ Repeat the sentence</button><p class="small-note">Microphone-based speech checking can be added in a later stage.</p></div>`;
  }
  function bindActions() {
    root.addEventListener('click', e => {
      const actionElement = e.target.closest('[data-action]');
      const action = actionElement ? actionElement.dataset.action : null;
      if (!action) return;
      if (action==='back') { e.preventDefault(); e.stopPropagation(); appBack(); return; }
      if (action==='home') setView('home');
      if (action==='back-to-theme') { state.view='theme'; state.depth=2; navDepth(); renderTheme(); }
      if (action==='start-theme-quiz') startQuiz(false);
      if (action==='retry') startQuiz(state.quizReturnView === 'home');
      if (action==='previous-word') openWord(state.wordIndex-1);
      if (action==='next-word') openWord(state.wordIndex+1);
      if (action==='speak-word' && state.theme) say(state.theme.words[state.wordIndex].w);
      if (action==='read-story') say('I have a little dog. His name is Bruno. He is brown and white. Bruno likes to play with a ball. He runs fast and wags his tail. I love my little dog.');
      if (action==='say-cat') say('Cat. C says kuh. Cat.');
      if (action==='speak-sentence') say('I can see a little dog.');
      if (action==='check-writing') {
        const writingInput = $('writingAnswer');
        const value = (writingInput ? writingInput.value : '').trim();
        $('writingFeedback').textContent = value.length >= 5 ? 'Lovely writing! Keep practising your sentences.' : 'Write a little more to complete your sentence.';
      }
    });
    root.addEventListener('click', e => {
      const themeElement = e.target.closest('[data-theme-id]');
      const themeId = themeElement ? themeElement.dataset.themeId : null;
      if (themeId) openTheme(themeId);
      const wordElement = e.target.closest('[data-word-index]');
      const wordIndex = wordElement ? wordElement.dataset.wordIndex : undefined;
      if (wordIndex !== undefined) openWord(Number(wordIndex));
      const areaElement = e.target.closest('[data-area]');
      const area = areaElement ? areaElement.dataset.area : null;
      if (area) setView(area);
    });
  }
  function say(text) { if (native && native.speak) native.speak(text); else if ('speechSynthesis' in window) speechSynthesis.speak(new SpeechSynthesisUtterance(text)); }

  $('homeButton').addEventListener('click', () => setView('home'));
  $('parentButton').addEventListener('click', () => { if (native && native.openParentArea) native.openParentArea(); });
  bindActions();
  updateStudent();
  window.AphyApp = { back: appBack, goHome() { setView('home'); }, refreshStudent() { updateStudent(); } };
})();
