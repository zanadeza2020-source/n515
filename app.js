// ============================================================
//  MedTerm App – app.js
//  Full SPA logic: navigation, AI explanations, TTS, favorites,
//  quiz, body explorer, sidebar, session persistence
// ============================================================

// ── State ──────────────────────────────────────────────────
const STATE = {
  currentPage: 'home',
  currentChapter: null,
  currentMode: null,      // 'explain' | 'translate'
  currentSource: 'doctor',
  translateLang: 'ar',
  favorites: JSON.parse(localStorage.getItem('medterm_favs') || '[]'),
  apiKey: localStorage.getItem('medterm_apikey') || '',
  ttsLang: 'ar',
  currentUtterance: null,
  quizState: null,
  organFilter: 'all',
  completedChapters: JSON.parse(localStorage.getItem('medterm_done') || '[]'),
  aiCache: JSON.parse(sessionStorage.getItem('medterm_aicache') || '{}'),
};

// ── Router ─────────────────────────────────────────────────
function navigate(page, params = {}) {
  // Hide all pages
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));

  const pageEl = document.getElementById('page-' + page);
  if (!pageEl) return;
  pageEl.classList.add('active');

  // Update bottom nav
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  const nb = document.querySelector(`.nav-btn[data-page="${page}"]`);
  if (nb) nb.classList.add('active');

  STATE.currentPage = page;

  // Update URL hash for deep-linking
  const hash = params.chapter ? `#${page}/${params.chapter}` : `#${page}`;
  history.pushState({ page, params }, '', hash);

  // Page init
  switch (page) {
    case 'home': initHome(); break;
    case 'chapters': initChapters(); break;
    case 'chapter-detail': initChapterDetail(params.chapter); break;
    case 'favorites': initFavorites(); break;
    case 'quiz': initQuiz(); break;
    case 'overview': initOverview(); break;
    case 'body3d': initBody3D(); break;
  }

  window.scrollTo(0, 0);
}

// ── HOME ───────────────────────────────────────────────────
function initHome() {
  updateStats();
  const grid = document.getElementById('homeChaptersGrid');
  if (!grid) return;
  grid.innerHTML = '';
  CHAPTERS.slice(0, 6).forEach(ch => {
    grid.appendChild(buildChapterCard(ch));
  });
}

function updateStats() {
  const favEl = document.getElementById('statFav');
  const doneEl = document.getElementById('statDone');
  const badge = document.getElementById('favBadge');
  if (favEl) favEl.textContent = STATE.favorites.length;
  if (doneEl) doneEl.textContent = STATE.completedChapters.length;
  if (badge) {
    badge.textContent = STATE.favorites.length;
    badge.style.display = STATE.favorites.length > 0 ? 'flex' : 'none';
  }
}

// ── CHAPTERS ───────────────────────────────────────────────
function initChapters() {
  const grid = document.getElementById('allChaptersGrid');
  if (!grid) return;
  grid.innerHTML = '';
  CHAPTERS.forEach(ch => grid.appendChild(buildChapterCard(ch)));
}

function buildChapterCard(ch) {
  const isFav = STATE.favorites.includes(ch.id);
  const isDone = STATE.completedChapters.includes(ch.id);
  const div = document.createElement('div');
  div.className = 'chapter-card' + (isFav ? ' favorited' : '');
  div.style.setProperty('--card-accent', ch.color);
  div.innerHTML = `
    <span class="card-fav">⭐</span>
    <div class="card-icon">${ch.icon}</div>
    <div>
      <div class="card-num">الفصل ${ch.id} · ص ${ch.pages}</div>
      <div class="card-title">${ch.title}</div>
      <div class="card-pages">${ch.titleEn}</div>
    </div>
    ${isDone ? '<div style="font-size:0.7rem;color:var(--green);font-weight:700;">✓ مكتمل</div>' : ''}
  `;
  div.onclick = () => navigate('chapter-detail', { chapter: ch.id });
  return div;
}

// ── CHAPTER DETAIL ─────────────────────────────────────────
function initChapterDetail(chId) {
  const ch = CHAPTERS.find(c => c.id === chId);
  if (!ch) return;
  STATE.currentChapter = ch;
  STATE.currentMode = null;

  // Fill hero
  document.getElementById('chIcon').textContent = ch.icon;
  document.getElementById('chTag').textContent = `الفصل ${ch.id} · ص ${ch.pages}`;
  document.getElementById('chTitle').textContent = ch.title;
  document.getElementById('chDesc').textContent = ch.desc;
  document.getElementById('chapterHero').style.setProperty('border-right', `4px solid ${ch.color}`);

  // Progress
  const idx = CHAPTERS.findIndex(c => c.id === chId);
  const pct = Math.round(((idx + 1) / CHAPTERS.length) * 100);
  document.getElementById('chProgressFill').style.width = pct + '%';

  // Fav button
  updateFavButton();

  // Hide content panels
  document.getElementById('chTabsWrap').style.display = 'none';
  document.getElementById('chTranslateWrap').style.display = 'none';
  document.getElementById('chSourceContent').innerHTML = '';
  document.getElementById('chTranslateContent').innerHTML = '';
}

function showChapterMode(mode) {
  STATE.currentMode = mode;
  const ch = STATE.currentChapter;

  if (mode === 'explain') {
    document.getElementById('chTabsWrap').style.display = 'block';
    document.getElementById('chTranslateWrap').style.display = 'none';
    switchSource('doctor');
    markDone(ch.id);
  } else {
    document.getElementById('chTabsWrap').style.display = 'none';
    document.getElementById('chTranslateWrap').style.display = 'block';
    renderTranslation('ar');
    markDone(ch.id);
  }
}

function markDone(chId) {
  if (!STATE.completedChapters.includes(chId)) {
    STATE.completedChapters.push(chId);
    localStorage.setItem('medterm_done', JSON.stringify(STATE.completedChapters));
    updateStats();
  }
}

// ── SOURCE TABS ────────────────────────────────────────────
function switchSource(source) {
  STATE.currentSource = source;

  document.querySelectorAll('.ch-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.source === source);
  });

  const ch = STATE.currentChapter;
  const container = document.getElementById('chSourceContent');

  if (source === 'doctor') {
    renderDoctorExplain(ch, container);
  } else {
    renderAIExplain(ch, source, container);
  }
}

function renderDoctorExplain(ch, container) {
  const termsHTML = ch.terms.map(t => `
    <div class="term-row">
      <div class="term-icon">🔵</div>
      <div class="term-content">
        <div class="term-en">
          ${t.en}
          <button class="speak-btn" onclick="speakText('${t.en.replace(/'/g, "\\'")}', 'en-US')">🔊 EN</button>
          <button class="speak-btn" onclick="speakText('${t.ar.replace(/'/g, "\\'")}', 'ar-SA')">🔊 AR</button>
        </div>
        <div class="term-ar">${t.ar}</div>
        <div class="term-desc">${t.desc}</div>
      </div>
    </div>
  `).join('');

  container.innerHTML = `
    <div class="source-header">
      <h3>👨‍⚕️ شرح الدكتور – الفصل ${ch.id}</h3>
      <span class="source-meta">${ch.terms.length} مصطلح</span>
    </div>
    <div class="source-body">
      <div class="section-block">
        <h4>📌 نظرة عامة</h4>
        <p>${ch.overview}</p>
      </div>
      <div class="section-block">
        <h4>📚 المصطلحات الأساسية</h4>
        ${termsHTML}
      </div>
      <div class="highlight-box">
        <strong>💡 تذكر:</strong> هذا الفصل يشمل الصفحات ${ch.pages} · احفظ المصطلحات باللغتين للامتحانات.
      </div>
    </div>
  `;
}

async function renderAIExplain(ch, source, container) {
  const labels = {
    chatgpt: { name: '🤖 ChatGPT', color: '#10b981' },
    gemini: { name: '✨ Gemini', color: '#f59e0b' },
    notebook: { name: '📓 NotebookLM', color: '#8b5cf6' }
  };
  const lbl = labels[source];
  const cacheKey = `${ch.id}_${source}`;

  // Check cache
  if (STATE.aiCache[cacheKey]) {
    renderAIContent(container, lbl, STATE.aiCache[cacheKey], ch);
    return;
  }

  container.innerHTML = `
    <div class="source-loading">
      <div class="spinner"></div>
      <p>جاري توليد شرح ${lbl.name}...</p>
    </div>
  `;

  if (!STATE.apiKey) {
    // Show demo content + prompt for API key
    const demo = buildDemoAIContent(ch, source);
    STATE.aiCache[cacheKey] = demo;
    sessionStorage.setItem('medterm_aicache', JSON.stringify(STATE.aiCache));
    renderAIContent(container, lbl, demo, ch);
    showToast('💡 أضف API Key لتفعيل الذكاء الاصطناعي الكامل');
    return;
  }

  try {
    const prompt = buildAIPrompt(ch, source);
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': STATE.apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1000,
        messages: [{ role: 'user', content: prompt }]
      })
    });

    if (!response.ok) throw new Error('API Error');
    const data = await response.json();
    const text = data.content?.[0]?.text || '';

    STATE.aiCache[cacheKey] = text;
    sessionStorage.setItem('medterm_aicache', JSON.stringify(STATE.aiCache));
    renderAIContent(container, lbl, text, ch);
  } catch (err) {
    const demo = buildDemoAIContent(ch, source);
    renderAIContent(container, lbl, demo, ch);
    showToast('⚠️ خطأ في الاتصال – تم عرض محتوى تجريبي');
  }
}

function buildAIPrompt(ch, source) {
  const styles = {
    chatgpt: 'أسلوب ChatGPT: شرح واضح ومنظم بنقاط، سهل للطالب المبتدئ، مع أمثلة عملية',
    gemini: 'أسلوب Gemini: شرح تحليلي مع ربط المعلومات ببعضها وذكر السياق العلمي والتطبيقي',
    notebook: 'أسلوب NotebookLM: ملخص منظم أكاديمي كما لو كان ملاحظات دراسية مفصلة للمراجعة'
  };
  return `أنت مساعد تعليمي متخصص في علم تشريح الإنسان لطلاب التمريض.
اشرح الفصل التالي من كتاب التشريح بـ${styles[source]}.

الفصل: ${ch.title} (${ch.titleEn})
الصفحات: ${ch.pages}
الموضوع: ${ch.overview}
المصطلحات الرئيسية: ${ch.terms.map(t => `${t.en} (${t.ar})`).join(', ')}

المطلوب:
1. مقدمة مبسطة عن الفصل (3-4 جمل)
2. أهم 5 نقاط يجب حفظها
3. كيفية ربط هذا الفصل بالعمل التمريضي
4. نصيحة للمراجعة

الرد باللغة العربية فقط، بأسلوب سهل ومفهوم لطالب تمريض.`;
}

function buildDemoAIContent(ch, source) {
  const styles = {
    chatgpt: `📌 **مقدمة:**\n${ch.overview}\n\n✅ **أهم 5 نقاط:**\n${ch.terms.slice(0,5).map((t,i) => `${i+1}. **${t.en}** (${t.ar}): ${t.desc}`).join('\n')}\n\n🏥 **التطبيق التمريضي:**\nفهم هذا الفصل أساسي لأي ممرض للتعامل مع المرضى وفهم التشخيصات الطبية.\n\n💡 **نصيحة:**\nاكتب المصطلحات يومياً حتى تحفظها.`,
    gemini: `🔬 **التحليل العلمي:**\n${ch.overview}\n\nهذا الفصل يرتبط بشكل وثيق بمفاهيم أساسية في الطب. المصطلحات الرئيسية:\n${ch.terms.slice(0,5).map(t => `• **${t.en}**: ${t.desc}`).join('\n')}\n\n🔗 **الترابط المعرفي:**\nفهم هذه المفاهيم يساعدك في الربط بين الفصول الأخرى وتطبيقها سريرياً.`,
    notebook: `📓 **ملاحظات الدراسة – الفصل ${ch.id}:**\n\n**العنوان:** ${ch.title}\n**الصفحات:** ${ch.pages}\n\n**الملخص:**\n${ch.overview}\n\n**جدول المصطلحات:**\n${ch.terms.slice(0,6).map(t => `| ${t.en} | ${t.ar} | ${t.desc} |`).join('\n')}\n\n**نقاط المراجعة:**\n- راجع المصطلحات مرتين يومياً\n- اربط كل مصطلح بوظيفته\n- استخدم بطاقات الذاكرة Flash Cards`
  };
  return styles[source] || styles.chatgpt;
}

function renderAIContent(container, lbl, content, ch) {
  const htmlContent = content
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br>')
    .replace(/• /g, '&bull; ');

  container.innerHTML = `
    <div class="source-header">
      <h3>${lbl.name} – الفصل ${ch.id}</h3>
      <span class="source-meta">ذكاء اصطناعي</span>
    </div>
    <div class="source-body">
      <div class="section-block">
        <p style="line-height:1.9">${htmlContent}</p>
      </div>
      <div class="highlight-box">
        <strong>📣 ملاحظة:</strong> هذا الشرح مولّد بالذكاء الاصطناعي – قارنه دائماً بالكتاب المقرر.
      </div>
    </div>
  `;
}

// ── TRANSLATION ─────────────────────────────────────────────
function setTranslateLang(lang) {
  STATE.translateLang = lang;
  document.querySelectorAll('.trl-lang').forEach(b => {
    b.classList.toggle('active', b.textContent.includes(lang === 'ar' ? 'العربية' : 'English'));
  });
  renderTranslation(lang);
}

function renderTranslation(lang) {
  const ch = STATE.currentChapter;
  const container = document.getElementById('chTranslateContent');

  const rows = ch.terms.map(t => {
    const primary = lang === 'ar' ? t.ar : t.en;
    const secondary = lang === 'ar' ? t.en : t.ar;
    const speakLang = lang === 'ar' ? 'ar-SA' : 'en-US';
    return `
      <div class="term-row">
        <div class="term-icon">🌐</div>
        <div class="term-content">
          <div class="term-en">
            ${primary}
            <button class="speak-btn" onclick="speakText('${primary.replace(/'/g,"\\'")}', '${speakLang}')">🔊</button>
          </div>
          <div class="term-ar">${secondary}</div>
          <div class="term-desc">${t.desc}</div>
        </div>
      </div>
    `;
  }).join('');

  container.innerHTML = `
    <div class="source-header">
      <h3>🌐 ترجمة الفصل ${ch.id} – ${lang === 'ar' ? 'عربي' : 'English'}</h3>
      <span class="source-meta">${ch.terms.length} مصطلح</span>
    </div>
    <div class="source-body">${rows}</div>
  `;
}

// ── FAVORITES ──────────────────────────────────────────────
function toggleChapterFav() {
  const ch = STATE.currentChapter;
  if (!ch) return;
  const idx = STATE.favorites.indexOf(ch.id);
  if (idx > -1) {
    STATE.favorites.splice(idx, 1);
    showToast('🗑️ تمت الإزالة من المفضلة');
  } else {
    STATE.favorites.push(ch.id);
    showToast('⭐ تمت الإضافة إلى المفضلة!');
  }
  localStorage.setItem('medterm_favs', JSON.stringify(STATE.favorites));
  updateFavButton();
  updateStats();
}

function updateFavButton() {
  const btn = document.getElementById('chFavBtn');
  if (!btn || !STATE.currentChapter) return;
  const isFav = STATE.favorites.includes(STATE.currentChapter.id);
  btn.classList.toggle('active', isFav);
}

function initFavorites() {
  const container = document.getElementById('favoritesContainer');
  if (!container) return;

  if (STATE.favorites.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="em-icon">⭐</div>
        <h3>لا يوجد مفضلة بعد</h3>
        <p>اضغط على النجمة ⭐ في أي فصل<br>لحفظه هنا للمراجعة السريعة</p>
      </div>`;
    return;
  }

  const favChapters = CHAPTERS.filter(ch => STATE.favorites.includes(ch.id));
  const listHTML = favChapters.map(ch => `
    <div class="fav-item" onclick="navigate('chapter-detail', {chapter: ${ch.id}})">
      <div class="fav-item-icon">${ch.icon}</div>
      <div class="fav-item-info">
        <h4>${ch.title}</h4>
        <p>الفصل ${ch.id} · ص ${ch.pages}</p>
      </div>
      <button class="fav-remove" onclick="event.stopPropagation(); removeFav(${ch.id})" title="إزالة">
        <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a1 1 0 011-1h4a1 1 0 011 1v2" stroke-width="2"/></svg>
      </button>
    </div>
  `).join('');

  container.innerHTML = `<div class="favorites-list">${listHTML}</div>`;
}

function removeFav(chId) {
  const idx = STATE.favorites.indexOf(chId);
  if (idx > -1) STATE.favorites.splice(idx, 1);
  localStorage.setItem('medterm_favs', JSON.stringify(STATE.favorites));
  updateStats();
  initFavorites();
  showToast('🗑️ تمت الإزالة من المفضلة');
}

// ── QUIZ ───────────────────────────────────────────────────
function initQuiz() {
  const container = document.getElementById('quizContainer');
  if (!container) return;

  if (STATE.quizState) {
    renderQuizGame(container);
    return;
  }

  const btns = CHAPTERS.map(ch => `
    <button class="quiz-chapter-btn" onclick="startQuiz(${ch.id})">
      <div class="q-icon">${ch.icon}</div>
      <div class="q-info">
        <h4>${ch.title}</h4>
        <p>${ch.quiz.length} سؤال · الفصل ${ch.id}</p>
      </div>
      <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M9 18l6-6-6-6" stroke-width="2" stroke-linecap="round"/></svg>
    </button>
  `).join('');

  container.innerHTML = `<div class="quiz-selector">${btns}</div>`;
}

function startQuiz(chId) {
  const ch = CHAPTERS.find(c => c.id === chId);
  if (!ch) return;
  STATE.quizState = {
    chapter: ch,
    questions: [...ch.quiz],
    current: 0,
    score: 0,
    answered: false,
    done: false
  };
  renderQuizGame(document.getElementById('quizContainer'));
}

function renderQuizGame(container) {
  const qs = STATE.quizState;
  if (!qs) return;

  if (qs.done) {
    const pct = Math.round((qs.score / qs.questions.length) * 100);
    const emoji = pct >= 80 ? '🏆' : pct >= 50 ? '✅' : '📚';
    container.innerHTML = `
      <div class="quiz-result">
        <div class="result-icon">${emoji}</div>
        <div class="result-score">${qs.score}/${qs.questions.length}</div>
        <div class="result-msg">
          ${pct >= 80 ? 'ممتاز! أداء رائع 🎉' : pct >= 50 ? 'جيد! استمر في المراجعة 💪' : 'راجع الفصل مرة أخرى 📖'}
        </div>
        <button class="retry-btn" onclick="STATE.quizState=null; initQuiz()">اختر فصلاً آخر</button>
        &nbsp;
        <button class="retry-btn" onclick="startQuiz(${qs.chapter.id})">إعادة الاختبار</button>
      </div>`;
    return;
  }

  const q = qs.questions[qs.current];
  const optsHTML = q.opts.map((opt, i) => `
    <button class="answer-btn" id="ans_${i}" onclick="answerQuiz(${i})">${opt}</button>
  `).join('');

  container.innerHTML = `
    <div class="quiz-game">
      <div class="quiz-header">
        <h3>${qs.chapter.icon} ${qs.chapter.title}</h3>
        <span class="quiz-score">✅ ${qs.score} نقطة</span>
      </div>
      <div class="quiz-progress">
        <div class="quiz-progress-fill" style="width:${((qs.current) / qs.questions.length) * 100}%"></div>
      </div>
      <div class="question-card">
        <div class="question-num">سؤال ${qs.current + 1} من ${qs.questions.length}</div>
        <div class="question-text">${q.q}</div>
      </div>
      <div class="answers-grid">${optsHTML}</div>
    </div>`;
}

function answerQuiz(idx) {
  const qs = STATE.quizState;
  if (!qs || qs.answered) return;
  qs.answered = true;

  const q = qs.questions[qs.current];
  const btns = document.querySelectorAll('.answer-btn');
  btns.forEach(b => b.disabled = true);

  if (idx === q.ans) {
    btns[idx].classList.add('correct');
    qs.score++;
    showToast('✅ إجابة صحيحة!');
  } else {
    btns[idx].classList.add('wrong');
    if (btns[q.ans]) btns[q.ans].classList.add('correct');
    showToast('❌ إجابة خاطئة');
  }

  setTimeout(() => {
    qs.current++;
    qs.answered = false;
    if (qs.current >= qs.questions.length) qs.done = true;
    renderQuizGame(document.getElementById('quizContainer'));
  }, 1200);
}

// ── OVERVIEW ───────────────────────────────────────────────
function initOverview() {
  const grid = document.getElementById('overviewGrid');
  if (!grid) return;
  grid.innerHTML = '';
  CHAPTERS.forEach(ch => {
    const card = document.createElement('div');
    card.className = 'overview-card';
    card.innerHTML = `
      <div class="overview-card-header" onclick="toggleOverview(this.parentElement)">
        <span class="ov-icon">${ch.icon}</span>
        <span class="ov-title">الفصل ${ch.id}: ${ch.title}</span>
        <svg class="ov-arrow" width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M9 18l6-6-6-6" stroke-width="2"/></svg>
      </div>
      <div class="overview-card-body">
        <p><strong>الصفحات:</strong> ${ch.pages}</p>
        <p><strong>الموضوع:</strong> ${ch.titleEn}</p>
        <p style="margin-top:8px">${ch.overview}</p>
        <button onclick="navigate('chapter-detail', {chapter: ${ch.id}})" style="margin-top:10px;padding:7px 16px;background:var(--accent-soft);color:var(--accent);border:1px solid var(--accent);border-radius:99px;font-size:0.82rem;font-weight:700">
          فتح الفصل →
        </button>
      </div>`;
    grid.appendChild(card);
  });
}

function toggleOverview(card) {
  card.classList.toggle('expanded');
}

// ── BODY 3D ────────────────────────────────────────────────
function initBody3D() {
  const container = document.getElementById('bodyExplorer');
  if (!container) return;

  const categories = ['all', 'nervous', 'cardiovascular', 'respiratory', 'digestive', 'urinary', 'lymphatic'];
  const catLabels = { all: 'الكل', nervous: 'عصبي', cardiovascular: 'دوري', respiratory: 'تنفسي', digestive: 'هضمي', urinary: 'بولي', lymphatic: 'ليمفاوي' };

  const filterHTML = categories.map(c => `
    <button class="filter-btn${STATE.organFilter === c ? ' active' : ''}" onclick="filterOrgans('${c}')">${catLabels[c]}</button>
  `).join('');

  const filtered = STATE.organFilter === 'all' ? ORGANS : ORGANS.filter(o => o.category === STATE.organFilter);

  const organsHTML = filtered.map(o => `
    <div class="organ-card" onclick="openOrganModal(${o.id})">
      <div class="organ-emoji">${o.emoji}</div>
      <div class="organ-name-ar">${o.nameAr}</div>
      <div class="organ-name-en">${o.nameEn}</div>
    </div>
  `).join('');

  container.innerHTML = `
    <div class="organs-filter">${filterHTML}</div>
    <div class="organs-grid">${organsHTML}</div>
    <div class="organ-modal-overlay" id="organModalOverlay" onclick="handleOrganModalClick(event)">
      <div class="organ-modal" id="organModalContent">
        <div class="modal-handle"></div>
      </div>
    </div>`;
}

function filterOrgans(cat) {
  STATE.organFilter = cat;
  initBody3D();
}

function openOrganModal(organId) {
  const organ = ORGANS.find(o => o.id === organId);
  if (!organ) return;

  const factsHTML = organ.facts.map(f => `
    <div class="organ-fact">
      <span class="fact-icon">💡</span>
      <span class="fact-text">${f}</span>
    </div>
  `).join('');

  document.getElementById('organModalContent').innerHTML = `
    <div class="modal-handle"></div>
    <button class="close-organ-modal" onclick="closeOrganModal()">✕ إغلاق</button>
    <h3>${organ.emoji} ${organ.nameAr}</h3>
    <p class="em-sub">${organ.nameEn} · انقر للاستماع &nbsp;
      <button class="speak-btn" onclick="speakText('${organ.nameEn}', 'en-US')">🔊 EN</button>
      <button class="speak-btn" onclick="speakText('${organ.nameAr}', 'ar-SA')">🔊 AR</button>
    </p>
    <div class="organ-3d-view">
      <div class="organ-3d-anim">${organ.emoji}</div>
      <span class="organ-3d-label">🔄 محاكاة ثلاثية الأبعاد</span>
    </div>
    <div class="organ-facts">${factsHTML}</div>
  `;

  document.getElementById('organModalOverlay').classList.add('visible');
}

function closeOrganModal() {
  const overlay = document.getElementById('organModalOverlay');
  if (overlay) overlay.classList.remove('visible');
}

function handleOrganModalClick(e) {
  if (e.target === document.getElementById('organModalOverlay')) closeOrganModal();
}

// ── TTS (Text-to-Speech) ───────────────────────────────────
function speakText(text, lang) {
  if (!('speechSynthesis' in window)) {
    showToast('⚠️ المتصفح لا يدعم النطق');
    return;
  }

  window.speechSynthesis.cancel();

  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = lang || (STATE.ttsLang === 'ar' ? 'ar-SA' : 'en-US');
  utter.rate = 0.85;
  utter.pitch = 1;

  const audioBar = document.getElementById('audioBar');
  const audioTitle = document.getElementById('audioTitle');
  const audioLangEl = document.getElementById('audioLang');

  audioTitle.textContent = text.slice(0, 40) + (text.length > 40 ? '...' : '');
  audioLangEl.textContent = utter.lang.startsWith('ar') ? 'AR' : 'EN';
  audioBar.style.display = 'flex';

  let startTime = Date.now();
  const duration = Math.max(2000, text.length * 60);

  const progressInterval = setInterval(() => {
    const elapsed = Date.now() - startTime;
    const pct = Math.min(100, (elapsed / duration) * 100);
    document.getElementById('audioProgressFill').style.width = pct + '%';
  }, 100);

  utter.onend = () => {
    clearInterval(progressInterval);
    document.getElementById('audioProgressFill').style.width = '100%';
    setTimeout(() => { audioBar.style.display = 'none'; }, 1000);
  };

  utter.onerror = () => {
    clearInterval(progressInterval);
    audioBar.style.display = 'none';
    showToast('⚠️ خطأ في النطق');
  };

  STATE.currentUtterance = utter;
  window.speechSynthesis.speak(utter);
}

function stopAudio() {
  window.speechSynthesis.cancel();
  document.getElementById('audioBar').style.display = 'none';
}

function toggleAudioLang() {
  STATE.ttsLang = STATE.ttsLang === 'ar' ? 'en' : 'ar';
  document.getElementById('langSwitch').textContent = STATE.ttsLang.toUpperCase();
}

// ── SIDEBAR ────────────────────────────────────────────────
function openSidebar() {
  document.getElementById('sideDrawer').classList.add('open');
  document.getElementById('sidebarOverlay').classList.add('visible');
  document.body.style.overflow = 'hidden';
}

function closeSidebar() {
  document.getElementById('sideDrawer').classList.remove('open');
  document.getElementById('sidebarOverlay').classList.remove('visible');
  document.body.style.overflow = '';
}

// ── TOAST ──────────────────────────────────────────────────
let toastTimer;
function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2500);
}

// ── API KEY MODAL ──────────────────────────────────────────
function openApiModal() {
  const modal = document.getElementById('apiModal');
  if (modal) {
    modal.classList.add('visible');
    const input = document.getElementById('apiKeyInput');
    if (input && STATE.apiKey) input.value = STATE.apiKey;
  }
}

function closeApiModal() {
  const modal = document.getElementById('apiModal');
  if (modal) modal.classList.remove('visible');
}

function saveApiKey() {
  const input = document.getElementById('apiKeyInput');
  if (!input) return;
  const key = input.value.trim();
  if (key) {
    STATE.apiKey = key;
    localStorage.setItem('medterm_apikey', key);
    closeApiModal();
    showToast('✅ تم حفظ API Key بنجاح!');
  } else {
    showToast('⚠️ أدخل المفتاح أولاً');
  }
}

// ── ROUTER – Handle hash ────────────────────────────────────
function handleHash() {
  const hash = location.hash.replace('#', '');
  if (!hash) return;
  const parts = hash.split('/');
  const page = parts[0];
  const chId = parts[1] ? parseInt(parts[1]) : null;
  if (page) navigate(page, chId ? { chapter: chId } : {});
}

// ── INIT ───────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  handleHash();
  if (!location.hash) navigate('home');

  // Keyboard: Esc to close sidebar/modal
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeSidebar(); closeApiModal(); closeOrganModal(); }
  });

  // Add API key button in header actions if no key set
  if (!STATE.apiKey) {
    setTimeout(() => {
      showToast('🔑 أضف API Key لتفعيل الذكاء الاصطناعي');
    }, 2000);
  }
});

window.addEventListener('popstate', handleHash);

// Expose openApiModal globally for optional use
window.openApiModal = openApiModal;
