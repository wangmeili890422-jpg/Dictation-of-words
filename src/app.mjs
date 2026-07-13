import {
  CONTENT_TYPES,
  DEFAULT_LIMITS,
  TYPE_LABELS,
  SUBJECT_GROUPS,
  advanceReview,
  appendTodayDone,
  buildDailyTaskCard,
  buildChoiceOptions,
  buildEnglishWrapUpCopy,
  buildPlannedItemsForType,
  buildPlannedTodayItems,
  buildStudyBuckets,
  buildTodayDoneFromLogs,
  buildTodoSummaryFromBuckets,
  checkAnswer,
  clearAllContent,
  clearLearningProgress,
  createItem,
  deleteItem,
  filterItemsByType,
  getLibraryRows,
  hasUsefulMeaning,
  hasUsefulPinyin,
  parseUploadText,
  parseBackupCsv,
  splitChineseCharacterItem,
  summarizeByType,
  todayKey,
} from './core.mjs';

const STORAGE_KEY = 'dictation-tool-v1';
const app = document.querySelector('#app');

const QUESTION_TYPES = {
  ENGLISH_WORD_CHOICE: 'english_word_choice',
  ENGLISH_WRITE: 'english_write',
  ENGLISH_MEANING_CHOICE: 'english_meaning_choice',
  ENGLISH_STORY: 'english_story',
  CHINESE_PINYIN_CHOICE: 'chinese_pinyin_choice',
  CHINESE_AUDIO_CHOICE: 'chinese_audio_choice',
  CHINESE_WRITE: 'chinese_write',
  CHINESE_MEANING_CHOICE: 'chinese_meaning_choice',
};

const seedItems = [
  createItem({ type: CONTENT_TYPES.SCHOOL_ENGLISH, content: 'apple', meaning: '苹果' }),
  createItem({ type: CONTENT_TYPES.SCHOOL_ENGLISH, content: 'book', meaning: '书' }),
  createItem({ type: CONTENT_TYPES.SCHOOL_ENGLISH, content: 'cat', meaning: '猫' }),
  createItem({ type: CONTENT_TYPES.KET_ENGLISH, content: 'hello', meaning: '你好' }),
  createItem({ type: CONTENT_TYPES.KET_ENGLISH, content: 'family', meaning: '家庭' }),
  createItem({ type: CONTENT_TYPES.CHINESE_WRITE, content: '人', pinyin: 'ren', meaning: '人类' }),
  createItem({ type: CONTENT_TYPES.CHINESE_WRITE, content: '口', pinyin: 'kou', meaning: '嘴' }),
  createItem({ type: CONTENT_TYPES.CHINESE_READ, content: '们', pinyin: 'men', meaning: '多个' }),
  createItem({ type: CONTENT_TYPES.CHINESE_READ, content: '他', pinyin: 'ta', meaning: '别人' }),
  createItem({ type: CONTENT_TYPES.CHINESE_READ, content: '地', pinyin: 'de', meaning: '土地' }),
  createItem({ type: CONTENT_TYPES.CHINESE_READ, content: '你', pinyin: 'ni', meaning: '对方' }),
];

let state = loadState();
let activeView = 'dashboard';
let uploadType = CONTENT_TYPES.SCHOOL_ENGLISH;
let libraryType = CONTENT_TYPES.SCHOOL_ENGLISH;
let showTodoModal = null;
let studySession = null;
let autoAdvanceTimer = null;

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  const today = todayKey();
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      // 强制同步 limits 和 reviewLimit，避免旧数据覆盖新默认值
      const nextSettings = {
        ...parsed.settings,
        limits: { ...DEFAULT_LIMITS },
        reviewLimit: 10,
      };
      // 修复旧 seed 数据中把组词误存为 meaning 的问题
      const meaningMap = {
        '人': '人类',
        '口': '嘴',
        '们': '多个',
        '他': '别人',
        '地': '土地',
        '你': '对方',
      };
      const items = (parsed.items || seedItems).map((item) => {
        const fixed = meaningMap[item.content];
        if (fixed && item.meaning !== fixed) {
          return { ...item, meaning: fixed };
        }
        return item;
      });
      // 今天已练的内容（从已保存的数据或今天日志推断）
      let todayDone = [];
      if (parsed.todayDoneDate === today) {
        todayDone = parsed.todayDone || [];
      } else {
        todayDone = buildTodayDoneFromLogs(parsed.logs || [], today);
      }
      return { ...parsed, items, settings: nextSettings, todayDone, todayDoneDate: today };
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
  }
  return {
    items: seedItems,
    states: {},
    logs: [],
    settings: { limits: DEFAULT_LIMITS, reviewLimit: 10 },
    stars: 0,
    todayDone: [],
    todayDoneDate: today,
  };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function setView(view) {
  activeView = view;
  showTodoModal = null;
  render();
}

function getStudyBuckets() {
  return buildStudyBuckets({
    items: state.items,
    states: state.states,
    today: todayKey(),
    newLimits: state.settings.limits,
    reviewLimit: state.settings.reviewLimit,
  });
}

function render() {
  app.innerHTML = `
    <div class="app">
      ${renderHero()}
      ${renderTabs()}
      ${renderActiveView()}
      ${renderTodoModal()}
    </div>
  `;
  bindEvents();
}

function renderHero() {
  const buckets = getStudyBuckets();
  const todayItems = getTodayItems(buckets);
  const englishCount = todayItems.filter((item) => isEnglishType(item.type)).length;
  const chineseCount = todayItems.filter((item) => SUBJECT_GROUPS.chinese.includes(item.type)).length;

  return `
    <section class="hero">
      <div>
        <p class="brand-kicker">小听写</p>
        <h1>今天的小任务，轻松练一练</h1>
        <p class="hero-copy">按你设定的每日数量来安排。英语、语文各自有自己的学习任务，每次只练一个词或字。</p>
        <div class="hero-badges">
          <span class="pill">英语 ${englishCount}</span>
          <span class="pill">语文 ${chineseCount}</span>
          <span class="pill">复习按 1 / 2 / 4 / 7 / 15 / 30 天</span>
        </div>
      </div>
      <aside class="mascot-card" aria-label="今日奖励">
        <div class="stamp">${state.stars}</div>
        <strong>星星奖励</strong>
        <span>答对和完成复习都会增加</span>
      </aside>
    </section>
  `;
}

function renderTabs() {
  const tabs = [
    ['dashboard', '今日任务'],
    ['practice', '开始练习'],
    ['upload', '内容上传'],
    ['library', '内容库'],
    ['wrong', '复习本'],
    ['records', '学习记录'],
  ];

  return `
    <nav class="tabs" aria-label="主导航">
      ${tabs.map(([view, label]) => `
        <button class="tab ${activeView === view ? 'active' : ''}" data-view="${view}">${label}</button>
      `).join('')}
    </nav>
  `;
}

function renderActiveView() {
  if (activeView === 'practice') return renderPractice();
  if (activeView === 'summary') return renderStudySummary();
  if (activeView === 'upload') return renderUpload();
  if (activeView === 'library') return renderLibrary();
  if (activeView === 'wrong') return renderWrongBook();
  if (activeView === 'records') return renderRecords();
  return renderDashboard();
}

function renderDashboard() {
  const buckets = getStudyBuckets();
  const summary = summarizeByType(state.items, state.states, todayKey());
  const totalWrong = summary.reduce((sum, item) => sum + item.wrong, 0);
  const doneCounts = Object.fromEntries(Object.values(CONTENT_TYPES).map((type) => [type, 0]));
  (state.todayDone || []).forEach((id) => {
    const item = state.items.find((i) => i.id === id);
    if (item && doneCounts[item.type] !== undefined) doneCounts[item.type]++;
  });

  const libraryCounts = Object.fromEntries(Object.values(CONTENT_TYPES).map((type) => [
    type,
    state.items.filter((item) => item.type === type).length,
  ]));
  const taskCards = Object.values(CONTENT_TYPES).map((type) => {
    const group = buckets.byType[type];
    return buildDailyTaskCard({
      type,
      label: TYPE_LABELS[type],
      libraryCount: libraryCounts[type] || 0,
      newCount: group?.new?.length || 0,
      reviewCount: group?.review?.length || 0,
      doneCount: doneCounts[type] || 0,
      limit: state.settings.limits[type] ?? 0,
    });
  });
  const cardsByType = Object.fromEntries(taskCards.map((card) => [card.type, card]));
  const hasAnyContent = taskCards.some((card) => card.libraryCount > 0);
  const hasActiveTask = taskCards.some((card) => card.canPractice);
  const hasPlannedTask = taskCards.some((card) => card.totalCount > 0);
  const allPlannedDone = hasPlannedTask && taskCards
    .filter((card) => card.totalCount > 0)
    .every((card) => card.isDone);
  const topAction = !hasAnyContent
    ? { label: '先上传内容', attrs: 'data-view="upload"', disabled: false }
    : hasActiveTask
      ? { label: '开始/继续今天学习', attrs: 'data-start-today', disabled: false }
      : allPlannedDone
        ? { label: '今日已完成', attrs: '', disabled: true }
        : { label: '今天暂无任务', attrs: '', disabled: true };

  const makeGroupCard = (title, types, actionAttrs) => {
    const cards = types.map((type) => cardsByType[type]);
    const total = cards.reduce((sum, card) => sum + card.totalCount, 0);
    const done = cards.reduce((sum, card) => sum + card.doneCount, 0);
    const content = cards.reduce((sum, card) => sum + card.libraryCount, 0);
    const active = cards.some((card) => card.canPractice);
    const completed = total > 0 && done >= total;
    const label = content === 0 ? '待上传' : completed ? '已完成' : active ? '看 Todo' : '暂无任务';
    const attrs = content === 0 ? 'data-view="upload"' : active ? actionAttrs : '';
    return `
      <article class="task-row subject-card ${completed ? 'completed' : ''}">
        <div>
          <div class="task-name">${title}</div>
          <div class="task-meta">今日 ${done} / ${total} · 内容库 ${content} 个</div>
        </div>
        <button class="secondary" ${attrs} ${!attrs ? 'disabled' : ''}>${label}</button>
      </article>
    `;
  };

  return `
    <section class="grid">
      <div class="panel">
        <div class="section-head">
          <div>
            <h2>今日任务总览</h2>
            <p class="hint">按每一类的每日数量来安排。新学内容和待复习内容混合安排，一个词或字一道题。</p>
          </div>
          <button class="primary" ${topAction.attrs} ${topAction.disabled ? 'disabled' : ''}>${topAction.label}</button>
        </div>

        <div class="subject-grid">
          ${makeGroupCard('英语阶段', SUBJECT_GROUPS.english, 'data-open-todo="english"')}
          ${makeGroupCard('语文阶段', SUBJECT_GROUPS.chinese, 'data-open-todo="chinese"')}
        </div>

        <div class="task-list">
          ${summary.map((row) => {
            const card = cardsByType[row.type];
            const buttonAttrs = card.needsUpload ? 'data-view="upload"' : card.canPractice ? `data-start-type="${row.type}"` : '';
            return `
              <article class="task-row ${card.isDone ? 'completed' : ''}">
                <div>
                  <div class="task-name">${row.label}</div>
                  <div class="task-meta">库 ${card.libraryCount} 个 · 新学 ${card.newCount} · 复习 ${card.reviewCount}</div>
                </div>
                <div style="display: flex; gap: 8px; align-items: center;">
                  <span class="pill">进度 ${card.progressText}</span>
                  <span class="pill ${card.isDone ? 'pill-green' : card.needsUpload ? 'warn' : ''}">${card.statusLabel}</span>
                </div>
                <button class="secondary" ${buttonAttrs} ${buttonAttrs ? '' : 'disabled'}>${card.actionLabel}</button>
              </article>
            `;
          }).join('')}
        </div>

        <div class="actions" style="margin-top: 18px">
          <button class="ghost" data-export-excel>📊 导出Excel</button>
          <button class="ghost" data-export>💾 备份数据</button>
          <label class="ghost" style="display:inline-flex;align-items:center;cursor:pointer;padding:0 18px;min-height:46px;border-radius:8px;font-weight:900;background:#eef4f1;color:#27343a">
              📂 导入备份
              <input type="file" data-import-file accept=".txt,.csv,.text" style="display:none">
            </label>
          </span>
        </div>
        <p class="hint" style="margin-top: 10px">
          📂 <strong>导入备份</strong>：选「📊 导出Excel」生成的 .csv，会自动按 4 类（学校英语 / KET 英语 / 语文一类字 / 识字表二类字）归位。分类列写成「语文二类字」「二类字」也能识别。
        </p>
      </div>

      <aside class="panel">
        <h2>数据总览</h2>
        <div class="stats">
          <div class="stat"><strong>${buckets.all.reduce((sum, group) => sum + group.new.length, 0)}</strong><span>今日新学</span></div>
          <div class="stat"><strong>${buckets.all.reduce((sum, group) => sum + group.review.length, 0)}</strong><span>今日复习</span></div>
          <div class="stat"><strong>${totalWrong}</strong><span>复习本</span></div>
          <div class="stat"><strong>${state.items.length}</strong><span>内容库</span></div>
        </div>
      </aside>
    </section>
  `;
}

function renderTodoModal() {
  if (!showTodoModal) return '';
  const todo = buildTodoSummaryFromBuckets(getStudyBuckets());
  const allowedTypes = showTodoModal === 'english'
    ? SUBJECT_GROUPS.english
    : showTodoModal === 'chinese'
      ? SUBJECT_GROUPS.chinese
      : null;
  const learn = allowedTypes
    ? todo.learn.filter((entry) => allowedTypes.includes(entry.type))
    : todo.learn;
  const review = allowedTypes
    ? todo.review.filter((entry) => allowedTypes.includes(entry.type))
    : todo.review;
  const learnTotal = learn.reduce((sum, entry) => sum + entry.count, 0);
  const reviewTotal = review.reduce((sum, entry) => sum + entry.count, 0);
  const totalItems = learnTotal + reviewTotal;
  const title = showTodoModal === 'english'
    ? '英语阶段 · 今天要完成'
    : showTodoModal === 'chinese'
      ? '语文阶段 · 今天要完成'
      : '今天要完成';

  return `
    <div class="modal-backdrop" data-close-todo>
      <section class="todo-modal" role="dialog" aria-modal="true" aria-labelledby="todo-title">
        <div class="todo-head">
          <div>
            <h2 id="todo-title">${title}</h2>
            <p class="hint">先看一眼今天的安排。今天共 ${learnTotal} 个新内容，${reviewTotal} 个巩固内容，一共 ${totalItems} 项。</p>
          </div>
          <button class="ghost small-button" data-close-todo>关闭</button>
        </div>
        <div class="todo-grid">
          <section class="todo-section">
            <h3>今天新学</h3>
            ${learn.length ? learn.map((entry) => `
              <div class="todo-row">
                <span>${entry.label}</span>
                <strong>${entry.count}</strong>
              </div>
            `).join('') : '<p class="hint">今天没有新的学习内容。</p>'}
          </section>
          <section class="todo-section todo-review">
            <h3>今天巩固</h3>
            ${review.length ? review.map((entry) => `
              <div class="todo-row">
                <span>${entry.label}</span>
                <strong>${entry.count}</strong>
              </div>
            `).join('') : '<p class="hint">今天没有需要巩固的内容。</p>'}
          </section>
        </div>
        <div class="actions" style="margin-top: 18px; justify-content: flex-end">
          <button class="ghost" data-close-todo>先关闭</button>
          <button class="primary" data-start-from-todo>开始今天学习</button>
        </div>
      </section>
    </div>
  `;
}

function renderPractice() {
  const question = getCurrentQuestion();
  if (!studySession || !question) {
    return `
      <section class="panel empty">
        <p>该分类下暂无可练习的内容。</p>
        <div class="actions" style="justify-content: center; margin-top: 16px">
          <button class="primary" data-view="dashboard">返回首页</button>
        </div>
      </section>
    `;
  }

  const feedback = getQuestionFeedback(question);
  const feedbackClass = feedback.includes('正确') || feedback.includes('通过') ? 'good' : feedback ? 'bad' : '';
  return `
    <section class="practice">
      <div class="panel practice-card">
        <div class="practice-header">
          <div class="prompt-label">${question.sectionLabel}</div>
          <div class="task-meta">进度 ${studySession.index + 1} / ${studySession.questions.length}</div>
        </div>
        ${renderQuestion(question)}
        <div class="feedback ${feedbackClass}">${feedback}</div>
        <div class="actions" style="justify-content: center">
          <button class="ghost" data-prev ${studySession.index === 0 ? 'disabled' : ''}>上一个</button>
          <button class="ghost" data-speak ${question.speakText ? '' : 'disabled'}>播放读音</button>
          ${renderAnswerControls(question)}
          <button class="ghost" data-skip>下一个</button>
        </div>
      </div>
    </section>
  `;
}

function renderQuestion(question) {
  if (isChoiceQuestion(question.kind)) {
    return `
      <div class="big-word">${question.display}</div>
      <p class="meaning">${question.prompt}</p>
      ${question.story ? `<div class="story-card">${question.story}</div>` : ''}
      <div class="choice-grid">
        ${question.choices.map((choice) => `<button class="choice" data-choice="${escapeAttribute(choice)}">${choice}</button>`).join('')}
      </div>
    `;
  }

  return `
    <div class="big-word">${question.display}</div>
    <p class="meaning">${question.prompt}</p>
    ${question.story ? `<div class="story-card">${question.story}</div>` : ''}
    <input class="answer-input" data-answer autocomplete="off" placeholder="${question.placeholder || '输入答案'}">
  `;
}

function renderAnswerControls(question) {
  if (isQuestionAnswered(question)) {
    return `<span class="pill">这题已作答</span>`;
  }
  if (isChoiceQuestion(question.kind)) return '';
  return `<button class="primary" data-submit-answer>提交</button>`;
}

function renderUpload() {
  return `
    <section class="panel">
      <h2>内容上传</h2>
      <p class="hint">
        <strong>格式说明：</strong><br>
        英语：每行一个单词，或一行多个单词用<strong>空格</strong>分开。带中文释义的格式：<code>apple 苹果</code><br>
        一类字（写）：<code>人 ren 人们</code>（字 拼音 组词，用空格分隔）<br>
        二类字（认读）：每行一个字，或直接粘贴整串生字<br>
        <strong>💡 提示：</strong>首页"导出数据"可备份全部词库，换电脑后用下方的"导入备份文件"一键恢复。
      </p>
      <div class="upload-grid">
        <div class="type-list">
          ${Object.values(CONTENT_TYPES).map((type) => `
            <button class="type-button ${uploadType === type ? 'active' : ''}" data-upload-type="${type}">
              ${TYPE_LABELS[type]}
            </button>
          `).join('')}
        </div>
        <div>
          <textarea data-upload-text placeholder="英语示例（空格分开多个单词）：&#10;glad boys girls Miss like&#10;apple 苹果  book 书  cat 猫&#10;&#10;语文一类字：人 ren 人们&#10;&#10;二类字：山田火云"></textarea>
          <div class="actions" style="margin-top: 12px">
            <button class="primary" data-import>导入到 ${TYPE_LABELS[uploadType]}</button>
            <button class="ghost" data-view="library">查看已上传内容</button>
          </div>
        </div>
      </div>
      <h2 style="margin-top: 28px">每日数量</h2>
      <div class="settings-grid">
        ${Object.values(CONTENT_TYPES).map((type) => `
          <label class="setting">
            ${TYPE_LABELS[type]}
            <input type="number" min="0" max="30" value="${state.settings.limits[type] ?? 0}" data-limit="${type}">
          </label>
        `).join('')}
      </div>
    </section>
  `;
}

function renderLibrary() {
  const summary = summarizeByType(state.items, state.states, todayKey());
  const rows = getLibraryRows(state.items, state.states, libraryType);
  const activeSummary = summary.find((item) => item.type === libraryType);
  const learnedCount = rows.filter((row) => ['已练过', '已掌握', '已认读', '已认识'].includes(row.status)).length;

  return `
    <section class="panel">
      <div class="section-head">
        <div>
          <h2>内容库</h2>
          <p class="hint">这里能看到你上传过的具体单词和生字，还能查看状态、下次复习时间和删除单条内容。</p>
        </div>
        <div class="actions">
          <button class="danger" data-reset-library>清空内容库</button>
          <button class="primary" data-view="upload">继续上传</button>
        </div>
      </div>

      <div class="library-summary">
        ${summary.map((row) => `
          <button class="library-card ${libraryType === row.type ? 'active' : ''}" data-library-type="${row.type}">
            <span>${row.label}</span>
            <strong>${row.total}</strong>
            <small>${row.type === CONTENT_TYPES.CHINESE_READ ? '待认读' : '待复习'} ${row.due} · ${row.type === CONTENT_TYPES.CHINESE_READ ? '不熟' : '小难点'} ${row.wrong}</small>
          </button>
        `).join('')}
      </div>

      <div class="library-toolbar">
        <div>
          <h3>${TYPE_LABELS[libraryType]} 明细</h3>
          <p class="hint">${formatLibraryMeta(activeSummary, learnedCount)}</p>
        </div>
        <div class="actions">
          ${hasSplittableChineseRows(rows) ? '<button class="ghost" data-split-long-rows>拆分长串生字</button>' : ''}
          <button class="secondary" data-practice-library="${libraryType}">练这一类</button>
        </div>
      </div>

      ${rows.length ? `
        <div class="library-table">
          <div class="library-row library-header">
            <span>内容</span>
            <span>拼音/释义</span>
            <span>状态</span>
            <span>复习</span>
            <span>操作</span>
          </div>
          ${rows.map((row) => `
            <article class="library-row">
              <div>
                <div class="word-title">${row.content}</div>
                <div class="subtle">${row.label}</div>
              </div>
              <div class="subtle">
                ${row.pinyin ? `<strong>${row.pinyin}</strong><br>` : ''}
                ${row.meaning || '未填写释义'}
              </div>
              <div>
                <span class="pill ${row.status === '待复习' || row.status === '待认读' ? 'warn' : ''}">${row.status}</span>
                <div class="subtle">${row.type === CONTENT_TYPES.CHINESE_READ ? '不熟' : '错'} ${row.wrongCount} 次 · 对 ${row.passCount} 次</div>
              </div>
              <div class="subtle">
                阶段 ${row.stageText}<br>
                下次 ${row.nextReviewDate}
              </div>
              <div>
                <button class="danger small-button" data-delete-item="${row.id}">删除</button>
              </div>
            </article>
          `).join('')}
        </div>
      ` : `<div class="empty">${TYPE_LABELS[libraryType]} 还没有内容。先去上传几条，就会在这里显示。</div>`}
    </section>
  `;
}

function renderWrongBook() {
  const wrongItems = state.items.filter((item) => state.states[item.id]?.isWrong);
  if (!wrongItems.length) {
    return `<section class="panel empty">现在没有待复习内容。答错或还不熟的内容会自动进入这里，系统会按艾宾浩斯节奏安排下一次复习。</section>`;
  }

  const today = todayKey();
  const dueToday = wrongItems.filter((item) => state.states[item.id]?.nextReviewDate <= today);
  const highWrong = wrongItems.filter((item) => (state.states[item.id]?.wrongCount ?? 0) >= 2);
  const upcoming = wrongItems.filter((item) => state.states[item.id]?.nextReviewDate > today);

  return `
    <section class="panel">
      <div class="section-head">
        <div>
          <h2>复习本</h2>
          <p class="hint">这里会优先显示今天到期的内容，再往下是高错误内容和近期安排。</p>
        </div>
        <button class="primary" data-start-review>开始复习</button>
      </div>

      ${renderWrongSection('今天到期', dueToday)}
      ${renderWrongSection('高错误内容', highWrong)}
      ${renderWrongSection('近期待复习', upcoming)}
    </section>
  `;
}

function renderWrongSection(title, items) {
  if (!items.length) return '';
  return `
    <div class="wrong-section">
      <h3>${title}</h3>
      <div class="wrong-list">
        ${items.map((item) => {
          const review = state.states[item.id];
          return `
            <article class="wrong-row">
              <div>
                <div class="word-title">${item.content}</div>
                <div class="subtle">${TYPE_LABELS[item.type]} · 阶段 ${review.stage}/6 · 下次 ${review.nextReviewDate || '已掌握'} · ${item.type === CONTENT_TYPES.CHINESE_READ ? '不熟' : '错'} ${review.wrongCount} 次</div>
              </div>
              <button class="secondary" data-practice-one="${item.id}">再练一次</button>
            </article>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function renderRecords() {
  const recent = state.logs.slice(-30).reverse();
  const sevenDays = state.logs.filter((log) => {
    const logDate = log.dateKey || todayKey();
    return addDayDistance(logDate, todayKey()) <= 6;
  });

  return `
    <section class="panel">
      <div class="section-head">
        <div>
          <h2>学习记录</h2>
          <p class="hint">这里记录最近学习情况。如果想重新开始学习，可以清空进度，但保留已上传内容。</p>
        </div>
        <button class="danger" data-reset-progress>清空学习进度</button>
      </div>
      <div class="stats" style="margin-bottom: 24px">
        <div class="stat"><strong>${sevenDays.filter((log) => log.passed).length}</strong><span>最近 7 天答对</span></div>
        <div class="stat"><strong>${sevenDays.length}</strong><span>最近 7 天练习</span></div>
        <div class="stat"><strong>${state.logs.length}</strong><span>累计记录</span></div>
        <div class="stat"><strong>${findWeakTypeLabel()}</strong><span>当前薄弱项</span></div>
      </div>
      ${recent.length ? recent.map((log) => `
        <article class="log-row">
          <div>
            <div class="word-title">${log.content}</div>
            <div class="subtle">${TYPE_LABELS[log.type]} · ${log.sectionLabel || log.mode} · ${log.date}</div>
          </div>
          <span class="pill ${log.passed ? '' : 'warn'}">${log.passed ? '通过' : '待复习'}</span>
        </article>
      `).join('') : '<div class="empty">还没有练习记录。</div>'}
    </section>
  `;
}

function renderStudySummary() {
  if (!studySession?.summary) {
    return `<section class="panel empty">还没有今天的学习总结。</section>`;
  }

  const { summary } = studySession;
  return `
    <section class="panel">
      <div class="section-head">
        <div>
          <h2>今日总结</h2>
          <p class="hint">英语和语文都完成了。系统已经把还不稳的内容送进复习本，下次会按计划再来。</p>
        </div>
        <button class="primary" data-view="dashboard">回首页</button>
      </div>

      <div class="stats">
        <div class="stat"><strong>${summary.total}</strong><span>今日总题数</span></div>
        <div class="stat"><strong>${summary.correct}</strong><span>答对</span></div>
        <div class="stat"><strong>${summary.wrong}</strong><span>待复习</span></div>
        <div class="stat"><strong>${summary.starsEarned}</strong><span>本轮获得星星</span></div>
      </div>

      <div class="subject-grid" style="margin-top: 18px">
        ${summary.subjects.map((subject) => `
          <article class="panel summary-card">
            <h3>${subject.label}</h3>
            <p class="task-meta">完成 ${subject.total} 题 · 答对 ${subject.correct} 题 · 待复习 ${subject.wrong} 题</p>
          </article>
        `).join('')}
      </div>

      <div class="actions" style="margin-top: 18px">
        <button class="primary" data-view="wrong">去看复习本</button>
        <button class="ghost" data-start-today>再练一轮</button>
      </div>
    </section>
  `;
}

function bindEvents() {
  app.querySelectorAll('[data-view]').forEach((button) => {
    button.addEventListener('click', () => setView(button.dataset.view));
  });

  app.querySelectorAll('[data-open-todo]').forEach((button) => {
    button.addEventListener('click', () => {
      showTodoModal = button.dataset.openTodo || 'all';
      render();
    });
  });

  app.querySelector('[data-start-today]')?.addEventListener('click', startTodayStudy);
  app.querySelector('[data-start-from-todo]')?.addEventListener('click', () => {
    const subject = showTodoModal === 'all' ? '' : showTodoModal;
    showTodoModal = null;
    startTodayStudy(subject);
  });

  app.querySelectorAll('[data-close-todo]').forEach((button) => {
    button.addEventListener('click', () => {
      showTodoModal = null;
      render();
    });
  });

  app.querySelectorAll('[data-start-type]').forEach((button) => {
    button.addEventListener('click', () => {
      const buckets = getStudyBuckets();
      const items = getPlannedItemsForType(buckets, button.dataset.startType);
      startQuickPractice(items, TYPE_LABELS[button.dataset.startType], button.dataset.startType);
    });
  });

  app.querySelectorAll('[data-upload-type]').forEach((button) => {
    button.addEventListener('click', () => {
      uploadType = button.dataset.uploadType;
      render();
    });
  });

  app.querySelectorAll('[data-library-type]').forEach((button) => {
    button.addEventListener('click', () => {
      libraryType = button.dataset.libraryType;
      render();
    });
  });
  app.querySelector('[data-reset-progress]')?.addEventListener('click', resetLearningProgress);
  app.querySelector('[data-reset-library]')?.addEventListener('click', resetLibrary);
  app.querySelector('[data-export]')?.addEventListener('click', exportData);
  app.querySelector('[data-export-excel]')?.addEventListener('click', exportExcel);

  // 导入备份（首页）
  app.querySelectorAll('[data-import-file]').forEach((input) => {
    input.addEventListener('change', (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        importData(reader.result, uploadType);
        event.target.value = '';
      };
      reader.readAsText(file);
    });
  });

  app.querySelectorAll('[data-practice-library]').forEach((button) => {
    button.addEventListener('click', () => {
      const items = state.items.filter((item) => item.type === button.dataset.practiceLibrary);
      startQuickPractice(items, TYPE_LABELS[button.dataset.practiceLibrary], button.dataset.practiceLibrary);
    });
  });

  app.querySelector('[data-start-review]')?.addEventListener('click', () => {
    const items = state.items.filter((item) => state.states[item.id]?.isWrong);
    startQuickPractice(items, '复习本');
  });

  app.querySelector('[data-split-long-rows]')?.addEventListener('click', splitLongChineseRows);

  app.querySelectorAll('[data-delete-item]').forEach((button) => {
    button.addEventListener('click', () => {
      const item = state.items.find((entry) => entry.id === button.dataset.deleteItem);
      if (!item) return;
      if (!window.confirm(`确定删除「${item.content}」吗？`)) return;
      state = deleteItem(state, item.id);
      saveState();
      render();
    });
  });

  app.querySelector('[data-import]')?.addEventListener('click', importItems);

  app.querySelectorAll('[data-limit]').forEach((input) => {
    input.addEventListener('change', () => {
      state.settings.limits[input.dataset.limit] = Math.max(0, Number(input.value) || 0);
      saveState();
      render();
    });
  });

  app.querySelector('[data-submit-answer]')?.addEventListener('click', submitTypedAnswer);
  app.querySelector('[data-answer]')?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') submitTypedAnswer();
  });
  app.querySelectorAll('[data-choice]').forEach((button) => {
    button.addEventListener('click', () => completeQuestion(button.dataset.choice === getCurrentQuestion()?.answer));
  });
  app.querySelector('[data-prev]')?.addEventListener('click', previousQuestion);
  app.querySelector('[data-speak]')?.addEventListener('click', speakCurrent);
  app.querySelector('[data-skip]')?.addEventListener('click', nextQuestion);
  app.querySelectorAll('[data-practice-one]').forEach((button) => {
    button.addEventListener('click', () => {
      const item = state.items.find((entry) => entry.id === button.dataset.practiceOne);
      startQuickPractice(item ? [item] : [], '单项复习');
    });
  });
}

function splitLongChineseRows() {
  const splittable = state.items.filter((item) => {
    const sameType = item.type === libraryType;
    return sameType && splitChineseCharacterItem(item).length > 0;
  });

  if (!splittable.length) return;
  if (!window.confirm(`将 ${splittable.length} 条长串内容拆成单个生字，并删除原长串，确定吗？`)) return;

  splittable.forEach((item) => {
    const created = splitChineseCharacterItem(item);
    state.items.push(...created);
    state = deleteItem(state, item.id);
  });
  saveState();
  render();
}

function startTodayStudy(subject = '') {
  const buckets = getStudyBuckets();
  const allowedTypes = subject === 'english'
    ? SUBJECT_GROUPS.english
    : subject === 'chinese'
      ? SUBJECT_GROUPS.chinese
      : null;
  const allItems = getTodayItems(buckets);
  const items = allowedTypes
    ? allItems.filter((item) => allowedTypes.includes(item.type))
    : allItems;
  const questions = buildTodayQuestions(items);
  if (!questions.length) {
    activeView = 'practice';
    studySession = null;
    render();
    return;
  }

  const title = subject === 'english'
    ? '英语阶段学习'
    : subject === 'chinese'
      ? '语文阶段学习'
      : '今天学习';

  studySession = {
    mode: 'today',
    title,
    questions,
    index: 0,
    feedback: '',
    answers: {},
    bossAdded: true,
    wrongItemIds: [],
    starsBefore: state.stars,
    summary: null,
    stats: createEmptyStats(),
  };
  activeView = 'practice';
  render();
}

function startQuickPractice(items, title, scopedType = '') {
  // 练这一类时：直接从内容库原始数据取该类型，不走 buckets
  let scopedItems = scopedType ? filterItemsByType(state.items, scopedType) : items;
  const wordLimit = scopedType ? (state.settings.limits[scopedType] ?? 5) : 10;
  const MAX_QUESTIONS = 10;
  // 取限额数量的词，每个词可能出1-2题
  let capped = scopedItems.slice(0, wordLimit);
  if (!capped.length) {
    studySession = null;
    activeView = 'practice';
    render();
    return;
  }
  let questions = buildQuickQuestions(capped).filter(Boolean);
  // 补够题目数：如果词不够或部分题被过滤，从更多词中补
  if (questions.length < MAX_QUESTIONS && scopedItems.length > capped.length) {
    const extra = scopedItems.slice(capped.length, capped.length + (MAX_QUESTIONS - questions.length) * 2);
    questions = [...questions, ...buildQuickQuestions(extra).filter(Boolean)].slice(0, MAX_QUESTIONS);
  }
  // 总数封顶10题
  questions = questions.slice(0, MAX_QUESTIONS);
  studySession = {
    mode: 'quick',
    title,
    questions,
    index: 0,
    feedback: '',
    answers: {},
    bossAdded: true,
    wrongItemIds: [],
    starsBefore: state.stars,
    summary: null,
    stats: createEmptyStats(),
  };
  activeView = 'practice';
  render();
}

function createEmptyStats() {
  return {
    total: 0,
    correct: 0,
    wrong: 0,
    byType: Object.fromEntries(Object.values(CONTENT_TYPES).map((type) => [type, { total: 0, correct: 0, wrong: 0 }])),
  };
}

function getCurrentQuestion() {
  if (!studySession?.questions?.length) return null;
  return studySession.questions[studySession.index] ?? null;
}

function getQuestionKey(question) {
  return `${question.item.id}:${question.sectionLabel}:${question.kind}`;
}

function isQuestionAnswered(question) {
  if (!question || !studySession?.answers) return false;
  return Boolean(studySession.answers[getQuestionKey(question)]);
}

function getQuestionFeedback(question) {
  if (!question) return '';
  if (isQuestionAnswered(question)) {
    return studySession.answers[getQuestionKey(question)].feedback;
  }
  return studySession.feedback;
}

function getTodayItems(buckets) {
  const doneIds = new Set(state.todayDone || []);
  return buildPlannedTodayItems({
    buckets,
    doneIds,
    limits: state.settings.limits,
  });
}

function getPlannedItemsForType(buckets, type, excludeDone = true) {
  const doneIds = excludeDone ? new Set(state.todayDone || []) : new Set();
  return buildPlannedItemsForType({
    buckets,
    type,
    doneIds,
    limit: state.settings.limits[type] ?? 0,
  });
}

function buildTodayQuestions(items) {
  return items.map((item, globalIndex) => {
    if (isEnglishType(item.type)) {
      const hasMeaning = hasUsefulMeaning(item);
      const makers = [
        () => makeEnglishWordChoiceQuestion(item, TYPE_LABELS[item.type]),
        () => makeEnglishWriteQuestion(item, TYPE_LABELS[item.type]),
        ...(hasMeaning ? [() => makeEnglishMeaningChoiceQuestion(item, TYPE_LABELS[item.type])] : []),
      ];
      // 轮换时只用有效的题目类型
      const idx = globalIndex % makers.length;
      return makers[idx]();
    }
    if (item.type === CONTENT_TYPES.CHINESE_WRITE) {
      const hasPinyin = hasUsefulPinyin(item);
      const hasMeaning = hasUsefulMeaning(item);
      const makers = [
        ...(hasPinyin ? [() => makeChinesePinyinChoiceQuestion(item, '语文一类字')] : []),
        () => makeChineseWriteQuestion(item, '语文一类字'),
        ...(hasMeaning ? [() => makeChineseMeaningChoiceQuestion(item, '语文一类字')] : []),
      ];
      const result = makers[globalIndex % Math.max(makers.length, 1)]?.();
      return result || makeChineseWriteQuestion(item, '语文一类字');
    }
    // CHINESE_READ
    const hasPinyin = hasUsefulPinyin(item);
    const hasMeaning = hasUsefulMeaning(item);
    const makers = [
      ...(hasPinyin ? [() => makeChinesePinyinChoiceQuestion(item, '识字表（二类字）')] : []),
      () => makeChineseAudioChoiceQuestion(item, '识字表（二类字）'),
      ...(hasMeaning ? [() => makeChineseMeaningChoiceQuestion(item, '识字表（二类字）')] : []),
    ];
    const result = makers[globalIndex % Math.max(makers.length, 1)]?.();
    return result || makeChineseAudioChoiceQuestion(item, '识字表（二类字）');
  }).filter(Boolean);
}

function buildQuickQuestions(items) {
  return items.flatMap((item) => {
    if (isEnglishType(item.type)) {
      // 英语：没有释义只出拼写，有释义出拼写+选义
      const q = makeEnglishWriteQuestion(item, `${TYPE_LABELS[item.type]} · 快速练习`);
      if (hasUsefulMeaning(item)) {
        return [q, makeEnglishMeaningChoiceQuestion(item, `${TYPE_LABELS[item.type]} · 快速练习`)].filter(Boolean);
      }
      return [q].filter(Boolean);
    }
    if (item.type === CONTENT_TYPES.CHINESE_WRITE) {
      // 一类字：出2题（拼写+选义），没有释义的只出拼写
      const q = makeChineseWriteQuestion(item, '语文一类字 · 快速练习');
      if (hasUsefulMeaning(item)) {
        return [q, makeChineseMeaningChoiceQuestion(item, '语文一类字 · 快速练习')].filter(Boolean);
      }
      return [q].filter(Boolean);
    }
    // 二类字：出1题
    return [
      makeChinesePinyinChoiceQuestion(item, '识字表（二类字） · 快速练习'),
      makeChineseAudioChoiceQuestion(item, '识字表（二类字） · 快速练习'),
    ].filter(Boolean).slice(0, 1);
  });
}

function buildEnglishCategoryQuestions(group) {
  if (!group?.all.length) return [];
  return [
    ...group.all.map((item) => makeEnglishWordChoiceQuestion(item, `${group.label} · 第1关 认一认`)),
    ...group.all.map((item) => makeEnglishWriteQuestion(item, `${group.label} · 第2关 写一写`)),
    ...group.all.map((item) => makeEnglishMeaningChoiceQuestion(item, `${group.label} · 第3关 用一用`)),
    makeEnglishStoryQuestion(group),
  ].filter(Boolean);
}

function buildChineseWriteQuestions(group) {
  if (!group?.all.length) return [];
  return [
    ...group.all.map((item) => makeChinesePinyinChoiceQuestion(item, '语文一类字 · 第1步 认识读音')).filter(Boolean),
    ...group.all.map((item) => makeChineseWriteQuestion(item, '语文一类字 · 第2步 听写')).filter(Boolean),
    ...group.all.map((item) => makeChineseMeaningChoiceQuestion(item, '语文一类字 · 第3步 词语运用')).filter(Boolean),
  ];
}

function buildChineseReadQuestions(group) {
  if (!group?.all.length) return [];
  return [
    ...group.all.map((item) => makeChinesePinyinChoiceQuestion(item, '识字表（二类字） · 第1步 看字认读')).filter(Boolean),
    ...group.all.map((item) => makeChineseAudioChoiceQuestion(item, '识字表（二类字） · 第2步 听音选字')),
    ...group.all.map((item) => makeChineseMeaningChoiceQuestion(item, '识字表（二类字） · 第3步 组选词义')).filter(Boolean),
  ];
}

function buildChineseReviewQuestions(writeGroup, readGroup) {
  const mixed = [...(writeGroup?.all ?? []), ...(readGroup?.all ?? [])];
  if (!mixed.length) return [];

  const reviewSet = mixed.slice(0, 4);
  const writeSet = reviewSet.filter((item) => item.type === CONTENT_TYPES.CHINESE_WRITE).slice(0, 2);

  return [
    ...reviewSet.slice(0, 2).map((item) => makeChinesePinyinChoiceQuestion(item, '语文总闯关 · 第1关 认一认')).filter(Boolean),
    ...reviewSet.slice(0, 2).map((item) => makeChineseAudioChoiceQuestion(item, '语文总闯关 · 第2关 听一听')),
    ...writeSet.map((item) => makeChineseWriteQuestion(item, '语文总闯关 · 第3关 写一写')).filter(Boolean),
    ...reviewSet.slice(0, 2).map((item) => makeChineseMeaningChoiceQuestion(item, '语文总闯关 · 第4关 用一用')).filter(Boolean),
  ];
}

function buildChineseBossQuestions() {
  const wrongIds = [...new Set(studySession?.wrongItemIds ?? [])];
  const bossItems = wrongIds
    .map((itemId) => state.items.find((item) => item.id === itemId))
    .filter((item) => item && SUBJECT_GROUPS.chinese.includes(item.type))
    .slice(0, 6);

  return bossItems.map((item) => (
    item.type === CONTENT_TYPES.CHINESE_WRITE
      ? makeChineseWriteQuestion(item, '语文总闯关 · 第5关 Boss 回放')
      : makeChineseMeaningChoiceQuestion(item, '语文总闯关 · 第5关 Boss 回放')
  )).filter(Boolean);
}

function makeEnglishWordChoiceQuestion(item, sectionLabel) {
  if (!hasUsefulMeaning(item)) return null;
  return {
    item,
    kind: QUESTION_TYPES.ENGLISH_WORD_CHOICE,
    sectionLabel,
    display: item.meaning || '看中文选英文',
    prompt: '根据中文意思，选出正确英文单词。',
    answer: item.content,
    choices: pickChoices(item.content, getEnglishPool('content', item.type)),
    speakText: item.content,
  };
}

function makeEnglishWriteQuestion(item, sectionLabel) {
  const hasMeaning = hasUsefulMeaning(item);
  return {
    item,
    kind: QUESTION_TYPES.ENGLISH_WRITE,
    sectionLabel,
    display: hasMeaning ? item.meaning : '🔊 听读音',
    prompt: hasMeaning ? '看中文，把英文单词写出来。' : '听读音，把英文单词写出来。',
    answer: item.content,
    placeholder: '输入英文单词',
    speakText: item.content,
  };
}

function makeEnglishMeaningChoiceQuestion(item, sectionLabel) {
  return {
    item,
    kind: QUESTION_TYPES.ENGLISH_MEANING_CHOICE,
    sectionLabel,
    display: item.content,
    prompt: '选出这个英文单词最常见的中文意思。',
    answer: item.meaning || item.content,
    choices: pickChoices(item.meaning || item.content, getEnglishPool('meaning', item.type)),
    speakText: item.content,
  };
}

function makeEnglishStoryQuestion(group) {
  const answerItem = group.all[0];
  if (!answerItem) return null;
  const wrapUpCopy = buildEnglishWrapUpCopy(answerItem);
  return {
    item: answerItem,
    kind: QUESTION_TYPES.ENGLISH_STORY,
    sectionLabel: `${group.label} · ${wrapUpCopy.sectionLabel}`,
    display: wrapUpCopy.display,
    prompt: wrapUpCopy.prompt,
    story: wrapUpCopy.story,
    answer: answerItem.content,
    choices: pickChoices(answerItem.content, getEnglishPool('content', group.type)),
    speakText: answerItem.content,
  };
}

function makeChinesePinyinChoiceQuestion(item, sectionLabel) {
  if (!hasUsefulPinyin(item)) return null;
  return {
    item,
    kind: QUESTION_TYPES.CHINESE_PINYIN_CHOICE,
    sectionLabel,
    display: item.content,
    prompt: '选择正确拼音。',
    answer: item.pinyin,
    choices: buildChoiceOptions(item.pinyin, getChinesePinyinPool(item.type, item.id)),
    speakText: item.content,
  };
}

function makeChineseAudioChoiceQuestion(item, sectionLabel) {
  return {
    item,
    kind: QUESTION_TYPES.CHINESE_AUDIO_CHOICE,
    sectionLabel,
    display: '听音选字',
    prompt: '先点播放，再从下面选出听到的字。',
    answer: item.content,
    choices: pickChoices(item.content, getChinesePool('content', item.type)),
    speakText: item.content,
  };
}

function makeChineseWriteQuestion(item, sectionLabel) {
  const hasPinyin = hasUsefulPinyin(item);
  return {
    item,
    kind: QUESTION_TYPES.CHINESE_WRITE,
    sectionLabel,
    display: hasPinyin ? item.pinyin : '🔊 听读音写汉字',
    prompt: hasPinyin ? '根据拼音，把汉字写出来。' : '听读音，把汉字写出来。',
    answer: item.content,
    placeholder: '输入汉字',
    speakText: item.content,
  };
}

function makeChineseMeaningChoiceQuestion(item, sectionLabel) {
  if (!hasUsefulMeaning(item)) return null;
  return {
    item,
    kind: QUESTION_TYPES.CHINESE_MEANING_CHOICE,
    sectionLabel,
    display: item.content,
    prompt: '选择最合适的词语或意思。',
    answer: item.meaning || item.content,
    choices: buildChoiceOptions(item.meaning || item.content, getChineseMeaningPool(item.type, item.id)),
    speakText: item.content,
  };
}

function getEnglishPool(field, type) {
  return state.items
    .filter((candidate) => isEnglishType(candidate.type) && candidate[field] && candidate.id)
    .map((candidate) => candidate[field]);
}

function getChinesePool(field, type) {
  return state.items
    .filter((candidate) => candidate.type === type && candidate[field] && candidate.id)
    .map((candidate) => candidate[field]);
}

function getChinesePinyinPool(type, itemId) {
  return state.items
    .filter((candidate) => candidate.type === type && candidate.id !== itemId && hasUsefulPinyin(candidate))
    .map((candidate) => candidate.pinyin);
}

function getChineseMeaningPool(type, itemId) {
  return state.items
    .filter((candidate) => candidate.type === type && candidate.id !== itemId && hasUsefulMeaning(candidate))
    .map((candidate) => candidate.meaning);
}

function pickChoices(answer, pool, size = 4) {
  return buildChoiceOptions(answer, shuffle(pool), size);
}

function shuffle(values) {
  return [...values].sort(() => Math.random() - 0.5);
}

function isChoiceQuestion(kind) {
  return kind !== QUESTION_TYPES.ENGLISH_WRITE && kind !== QUESTION_TYPES.CHINESE_WRITE;
}

function isEnglishType(type) {
  return type === CONTENT_TYPES.SCHOOL_ENGLISH || type === CONTENT_TYPES.KET_ENGLISH;
}

function importItems() {
  const textarea = app.querySelector('[data-upload-text]');
  const items = parseUploadText(textarea.value, uploadType);
  if (!items.length) {
    textarea.focus();
    return;
  }
  state.items.push(...items);
  saveState();
  textarea.value = '';
  libraryType = uploadType;
  activeView = 'library';
  render();
}

function submitTypedAnswer() {
  const input = app.querySelector('[data-answer]');
  const question = getCurrentQuestion();
  if (!input || !question) return;
  if (isQuestionAnswered(question)) return;
  completeQuestion(checkAnswer(question.answer, input.value));
}

function completeQuestion(passed) {
  const question = getCurrentQuestion();
  if (!question) return;
  if (isQuestionAnswered(question)) return;
  const item = question.item;
  const previous = state.states[item.id];

  if (previous?.isWrong || !passed) {
    state.states[item.id] = advanceReview(previous, passed, todayKey(), item.id);
  }

  if (!state.todayDone) {
    state.todayDone = [];
    state.todayDoneDate = todayKey();
  }
  state.todayDone = appendTodayDone(state.todayDone, item.id);

  if (passed) {
    item.learned = true;
    state.stars += 1;
  } else if (!studySession.wrongItemIds.includes(item.id)) {
    studySession.wrongItemIds.push(item.id);
  }

  studySession.stats.total += 1;
  studySession.stats.byType[item.type].total += 1;
  if (passed) {
    studySession.stats.correct += 1;
    studySession.stats.byType[item.type].correct += 1;
  } else {
    studySession.stats.wrong += 1;
    studySession.stats.byType[item.type].wrong += 1;
  }

  state.logs.push({
    itemId: item.id,
    content: item.content,
    type: item.type,
    mode: question.kind,
    sectionLabel: question.sectionLabel,
    passed,
    date: new Date().toLocaleString('zh-CN', { hour12: false }),
    dateKey: todayKey(),
  });

  saveState();
  const feedback = passed
    ? '正确，通过！'
    : `${item.type === CONTENT_TYPES.CHINESE_READ ? '这一题还不熟，已经加入识字复习。' : '这一题还不稳，已经加入复习本。'} 正确答案：${question.answer}`;
  studySession.feedback = feedback;
  studySession.answers[getQuestionKey(question)] = { passed, feedback };
  render();
  window.clearTimeout(autoAdvanceTimer);
  autoAdvanceTimer = window.setTimeout(nextQuestion, 700);
}

function nextQuestion() {
  window.clearTimeout(autoAdvanceTimer);
  if (!studySession?.questions?.length) return;
  studySession.index += 1;

  if (studySession.index >= studySession.questions.length) {
    if (studySession.mode === 'today' && !studySession.bossAdded) {
      const bossQuestions = buildChineseBossQuestions();
      if (bossQuestions.length) {
        studySession.questions.push(...bossQuestions);
        studySession.bossAdded = true;
        studySession.feedback = '';
        render();
        return;
      }
      studySession.bossAdded = true;
    }
    finishStudySession();
    return;
  }

  studySession.feedback = '';
  render();
}

function previousQuestion() {
  window.clearTimeout(autoAdvanceTimer);
  if (!studySession?.questions?.length || studySession.index === 0) return;
  studySession.index -= 1;
  studySession.feedback = '';
  render();
}

function finishStudySession() {
  if (!studySession) return;
  studySession.summary = buildSessionSummary();
  activeView = 'summary';
  render();
}

function buildSessionSummary() {
  const englishTypes = SUBJECT_GROUPS.english;
  const chineseTypes = SUBJECT_GROUPS.chinese;
  const english = buildSubjectSummary('英语阶段', englishTypes);
  const chinese = buildSubjectSummary('语文阶段', chineseTypes);
  return {
    total: studySession.stats.total,
    correct: studySession.stats.correct,
    wrong: studySession.stats.wrong,
    starsEarned: state.stars - studySession.starsBefore,
    subjects: [english, chinese].filter((entry) => entry.total > 0),
  };
}

function buildSubjectSummary(label, types) {
  return types.reduce((acc, type) => {
    const row = studySession.stats.byType[type];
    acc.total += row.total;
    acc.correct += row.correct;
    acc.wrong += row.wrong;
    return acc;
  }, { label, total: 0, correct: 0, wrong: 0 });
}

function speakCurrent() {
  const question = getCurrentQuestion();
  if (!question?.speakText || !window.speechSynthesis) return;
  const utterance = new SpeechSynthesisUtterance(question.speakText);
  utterance.lang = isEnglishType(question.item.type) ? 'en-US' : 'zh-CN';
  utterance.rate = isEnglishType(question.item.type) ? 0.8 : 0.9;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

function formatLibraryMeta(summary, learnedCount) {
  if (!summary) return '总量 0';
  if (summary.type === CONTENT_TYPES.CHINESE_READ) {
    return `总量 ${summary.total} · 已认读 ${learnedCount} · 不熟 ${summary.wrong} · 今日认读 ${summary.due}`;
  }
  return `总量 ${summary.total} · 已练 ${learnedCount} · 小难点 ${summary.wrong} · 今日复习 ${summary.due}`;
}

function hasSplittableChineseRows(rows) {
  const chineseCharacterType = libraryType === CONTENT_TYPES.CHINESE_WRITE || libraryType === CONTENT_TYPES.CHINESE_READ;
  return chineseCharacterType && rows.some((row) => {
    const text = [row.content, row.pinyin, row.meaning].filter(Boolean).join('').replace(/\s+/g, '');
    return /^[\u4e00-\u9fff]{2,}$/.test(text);
  });
}

function findWeakTypeLabel() {
  const summary = summarizeByType(state.items, state.states, todayKey());
  const top = [...summary].sort((a, b) => b.wrong - a.wrong)[0];
  return top?.wrong ? top.label : '暂无';
}

function resetLearningProgress() {
  if (!window.confirm('确定重新开始学习吗？这会清空练习记录、复习状态、星星和已学进度，但会保留你上传的所有内容。')) {
    return;
  }
  window.clearTimeout(autoAdvanceTimer);
  state = clearLearningProgress(state);
  studySession = null;
  activeView = 'dashboard';
  saveState();
  render();
}

function resetLibrary() {
  if (!window.confirm('确定清空内容库吗？这会删除所有单词、生字、复习状态、学习记录和星星，不能撤销。每日数量设置会保留。')) {
    return;
  }
  window.clearTimeout(autoAdvanceTimer);
  state = clearAllContent(state, todayKey());
  studySession = null;
  activeView = 'library';
  saveState();
  render();
}

function exportData() {
  const lines = [];
  const now = new Date().toLocaleString('zh-CN', { hour12: false });

  lines.push(`小听写 - 词库导出`);
  lines.push(`导出时间：${now}`);
  lines.push('');

  Object.values(CONTENT_TYPES).forEach((type) => {
    const items = state.items.filter((item) => item.type === type && item.source !== 'seed');
    if (!items.length) return;

    lines.push(`【${TYPE_LABELS[type]}】共 ${items.length} 条`);
    lines.push('---');

    if (isEnglishType(type)) {
      items.forEach((item) => {
        const extra = [item.meaning].filter(Boolean).join(' ');
        lines.push(extra ? `${item.content}  ${extra}` : item.content);
      });
    } else if (type === CONTENT_TYPES.CHINESE_WRITE) {
      items.forEach((item) => {
        const parts = [item.content];
        if (item.pinyin) parts.push(item.pinyin);
        if (item.meaning) parts.push(item.meaning);
        lines.push(parts.join('  '));
      });
    } else {
      // CHINESE_READ
      items.map((i) => i.content).forEach((c, idx) => {
        // 每20个字一行，方便粘贴
        if (idx % 20 === 0) lines.push('');
        lines.push(c);
      });
    }
    lines.push('');
  });

  const text = lines.join('\n');
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = `小听写词库_${todayKey()}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function exportExcel() {
  const rows = [];
  // BOM + UTF-8 for Excel to open Chinese correctly
  rows.push('\uFEFF分类,内容,拼音/音标,释义,状态');

  Object.values(CONTENT_TYPES).forEach((type) => {
    const items = state.items.filter((item) => item.type === type);
    items.forEach((item) => {
      const st = state.states[item.id];
      let status = '未练习';
      if (st?.masteredAt) status = item.type === CONTENT_TYPES.CHINESE_READ ? '已认识' : '已掌握';
      else if (st?.isWrong) status = item.type === CONTENT_TYPES.CHINESE_READ ? '待认读' : '待复习';
      else if (item.learned || st?.passCount > 0) status = item.type === CONTENT_TYPES.CHINESE_READ ? '已认读' : '已练过';

      const escaped = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
      rows.push([
        escaped(TYPE_LABELS[type]),
        escaped(item.content),
        escaped(item.pinyin),
        escaped(item.meaning),
        escaped(status),
      ].join(','));
    });
  });

  const csv = rows.join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `小听写词库_${todayKey()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function importData(text, targetType) {
  // 备份 CSV 自带「分类」列时，按每一行分类自动分发到对应类目；
  // 否则回退到手动粘贴的单一类目导入。
  const backupItems = parseBackupCsv(text);
  const items = backupItems.length
    ? backupItems
    : parseUploadText(text, targetType || CONTENT_TYPES.SCHOOL_ENGLISH);
  if (!items.length) {
    alert('没有识别到有效内容，请检查格式。');
    return false;
  }

  const existingIds = new Set(state.items.map((i) => i.id));
  let added = 0;
  const perType = {};
  items.forEach((item) => {
    if (!existingIds.has(item.id)) {
      state.items.push(item);
      existingIds.add(item.id);
      added += 1;
      perType[item.type] = (perType[item.type] ?? 0) + 1;
    }
  });
  saveState();
  libraryType = items[0]?.type || targetType;
  activeView = 'library';
  render();

  if (backupItems.length && Object.keys(perType).length > 1) {
    const detail = Object.entries(perType)
      .map(([type, count]) => `${TYPE_LABELS[type]} ${count} 条`)
      .join('、');
    alert(`成功导入 ${added} 条内容（重复的已跳过）：${detail}`);
  } else {
    const type = items[0]?.type || targetType;
    alert(`成功导入 ${added} 条${TYPE_LABELS[type] ?? ''}内容（重复的已跳过）`);
  }
  return true;
}

function addDayDistance(start, end) {
  const startDate = new Date(`${start}T00:00:00`);
  const endDate = new Date(`${end}T00:00:00`);
  return Math.round((endDate - startDate) / (24 * 60 * 60 * 1000));
}

function escapeAttribute(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

render();
