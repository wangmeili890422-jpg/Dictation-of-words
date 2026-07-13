export const CONTENT_TYPES = {
  SCHOOL_ENGLISH: 'school_english',
  KET_ENGLISH: 'ket_english',
  CHINESE_WRITE: 'chinese_write',
  CHINESE_READ: 'chinese_read',
};

export const REVIEW_INTERVALS = [1, 2, 4, 7, 15, 30];

export const TYPE_LABELS = {
  [CONTENT_TYPES.SCHOOL_ENGLISH]: '学校英语',
  [CONTENT_TYPES.KET_ENGLISH]: 'KET 英语',
  [CONTENT_TYPES.CHINESE_WRITE]: '语文一类字',
  [CONTENT_TYPES.CHINESE_READ]: '识字表（二类字）',
};

export const TYPE_BY_LABEL = {
  ...Object.fromEntries(Object.values(CONTENT_TYPES).map((type) => [TYPE_LABELS[type], type])),
  // 常见别名兼容（手写分类名时不易出错）
  'KET': CONTENT_TYPES.KET_ENGLISH,
  'ket': CONTENT_TYPES.KET_ENGLISH,
  '一类字': CONTENT_TYPES.CHINESE_WRITE,
  '识字表': CONTENT_TYPES.CHINESE_READ,
  '二类字': CONTENT_TYPES.CHINESE_READ,
  '语文二类字': CONTENT_TYPES.CHINESE_READ,
};

// 归一化分类名：去空格、全角括号转半角，提升手写容错
export function normalizeCategoryLabel(raw) {
  return String(raw ?? '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/（/g, '(')
    .replace(/）/g, ')');
}

// 归一化后的快速查表（键已归一化）
export const TYPE_BY_LABEL_NORMALIZED = Object.fromEntries(
  Object.entries(TYPE_BY_LABEL).map(([label, type]) => [normalizeCategoryLabel(label), type]),
);

export const DEFAULT_LIMITS = {
  [CONTENT_TYPES.SCHOOL_ENGLISH]: 6,
  [CONTENT_TYPES.KET_ENGLISH]: 3,
  [CONTENT_TYPES.CHINESE_WRITE]: 5,
  [CONTENT_TYPES.CHINESE_READ]: 10,
};

export const SUBJECT_GROUPS = {
  english: [CONTENT_TYPES.SCHOOL_ENGLISH, CONTENT_TYPES.KET_ENGLISH],
  chinese: [CONTENT_TYPES.CHINESE_WRITE, CONTENT_TYPES.CHINESE_READ],
};

export function todayKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDays(dateKey, days) {
  const date = new Date(`${dateKey}T00:00:00`);
  date.setDate(date.getDate() + days);
  return todayKey(date);
}

export function createItem({ type, content, meaning = '', pinyin = '', example = '', source = 'custom' }) {
  return {
    id: `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    type,
    source,
    content: content.trim(),
    meaning: meaning.trim(),
    pinyin: pinyin.trim(),
    example: example.trim(),
    createdAt: new Date().toISOString(),
    learned: false,
  };
}

export function parseUploadText(text, type) {
  const isChineseCharacterType = type === CONTENT_TYPES.CHINESE_WRITE || type === CONTENT_TYPES.CHINESE_READ;
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .flatMap((line) => {
      const isChinese = type === CONTENT_TYPES.CHINESE_WRITE
        || type === CONTENT_TYPES.CHINESE_READ;
      const commaSeparated = line.includes(',');
      const parts = commaSeparated
        ? line.split(',').map((part) => part.trim())
        : line.split(/\s+/).map((part) => part.trim());

      if (isChineseCharacterType && !commaSeparated && shouldSplitChineseCharacters(parts)) {
        return parts.join('').split('').map((content) => createItem({ type, content }));
      }

      // 英语类型：如果一行里全是纯英文单词（无中文含义），每个单词独立成一条
      if (!isChinese && !commaSeparated && parts.every((p) => /^[\w'-]+$/.test(p)) && parts.length > 1) {
        return parts.map((content) => createItem({ type, content }));
      }

      // 有含义的格式：第一个词是内容，后面是释义
      const [content = '', second = '', ...rest] = parts;
      const chinesePinyin = commaSeparated ? second : [second, ...rest.slice(0, -1)].filter(Boolean).join(' ');
      const chineseMeaning = commaSeparated ? rest.join(' ') : rest.slice(-1).join(' ');
      return createItem({
        type,
        content,
        pinyin: isChinese ? chinesePinyin : '',
        meaning: isChinese ? chineseMeaning : [second, ...rest].join(' '),
      });
    })
    .filter((item) => item.content);
}

function shouldSplitChineseCharacters(parts) {
  const joined = parts.join('');
  return /^[\u4e00-\u9fff]+$/.test(joined) && joined.length > 1;
}

export function normalizeAnswer(value) {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function checkAnswer(expected, actual) {
  return normalizeAnswer(expected) === normalizeAnswer(actual);
}

export function hasUsefulMeaning(item) {
  const meaning = String(item?.meaning ?? '').trim();
  const content = String(item?.content ?? '').trim();
  if (!meaning) return false;
  if (!content) return meaning.length > 1;
  return meaning !== content && meaning.length > 1;
}

export function hasUsefulPinyin(item) {
  const pinyin = String(item?.pinyin ?? '').trim();
  const content = String(item?.content ?? '').trim();
  if (!pinyin) return false;
  return pinyin !== content;
}

export function buildChoiceOptions(answer, pool, size = 4) {
  const unique = [...new Set([answer, ...pool.filter(Boolean)])];
  const distractors = unique.filter((entry) => entry !== answer).slice(0, Math.max(0, size - 1));
  return shuffleOptions([answer, ...distractors]);
}

export function buildEnglishWrapUpCopy(item) {
  const meaning = String(item?.meaning ?? '').trim();
  return {
    sectionLabel: '第4关 短文填空',
    display: '短文填空',
    prompt: '读一读这一小段话，选出最合适的单词填空。',
    story: meaning
      ? `Today I learn a new word. In Chinese, it means "${meaning}". The word is ___.`
      : 'Today I learn a new word. I can read it and spell it. The word is ___.',
  };
}

function shuffleOptions(values) {
  return [...values].sort(() => Math.random() - 0.5);
}

export function buildTodayTasks({
  items,
  states,
  today = todayKey(),
  newLimits = DEFAULT_LIMITS,
  reviewLimit = 20,
}) {
  const dueReview = items.filter((item) => {
    const state = states[item.id];
    return state?.isWrong && state.nextReviewDate <= today;
  }).slice(0, reviewLimit);

  const dueIds = new Set(dueReview.map((item) => item.id));
  const newItems = [];
  Object.values(CONTENT_TYPES).forEach((type) => {
    const limit = newLimits[type] ?? 0;
    const candidates = items.filter((item) => {
      const state = states[item.id];
      return item.type === type && !item.learned && !state?.isWrong && !dueIds.has(item.id);
    });
    newItems.push(...candidates.slice(0, limit));
  });

  return {
    review: dueReview,
    new: newItems,
    all: [...dueReview, ...newItems],
  };
}

export function buildStudyBuckets({
  items,
  states,
  today = todayKey(),
  newLimits = DEFAULT_LIMITS,
  reviewLimit = 20,
}) {
  const reviewItems = items.filter((item) => {
    const state = states[item.id];
    return state?.isWrong && state.nextReviewDate <= today;
  });

  const cappedReview = reviewItems.slice(0, reviewLimit);
  const reviewIds = new Set(cappedReview.map((item) => item.id));

  const byType = Object.fromEntries(Object.values(CONTENT_TYPES).map((type) => {
    const review = cappedReview.filter((item) => item.type === type);
    const candidates = items.filter((item) => {
      const state = states[item.id];
      return item.type === type && !item.learned && !state?.isWrong && !reviewIds.has(item.id);
    });
    const fresh = candidates.slice(0, newLimits[type] ?? 0);
    return [
      type,
      {
        type,
        label: TYPE_LABELS[type],
        review,
        new: fresh,
        all: [...review, ...fresh],
      },
    ];
  }));

  return {
    byType,
    english: SUBJECT_GROUPS.english.map((type) => byType[type]),
    chinese: SUBJECT_GROUPS.chinese.map((type) => byType[type]),
    all: Object.values(byType),
  };
}

export function buildPlannedTodayItems({
  buckets,
  doneIds = new Set(),
  limits = DEFAULT_LIMITS,
}) {
  return Object.values(CONTENT_TYPES).flatMap((type) => {
    const group = buckets?.byType?.[type];
    if (!group?.all?.length) return [];
    const limit = limits[type] ?? 0;
    return group.all
      .filter((item) => !doneIds.has(item.id))
      .slice(0, limit);
  });
}

export function buildPlannedItemsForType({
  buckets,
  type,
  doneIds = new Set(),
  limit = DEFAULT_LIMITS[type] ?? 0,
}) {
  const group = buckets?.byType?.[type];
  if (!group?.all?.length) return [];
  return group.all
    .filter((item) => item.type === type && !doneIds.has(item.id))
    .slice(0, limit);
}

export function filterItemsByType(items = [], type) {
  return items.filter((item) => item?.type === type);
}

export function getDailyTaskState({
  libraryCount = 0,
  plannedCount = 0,
  doneCount = 0,
  limit = 0,
}) {
  if (libraryCount <= 0) return 'empty';
  if (limit <= 0) return 'off';
  if (plannedCount <= 0) return 'none';
  return doneCount >= plannedCount ? 'done' : 'active';
}

export function buildDailyTaskCard({
  type,
  label = TYPE_LABELS[type] ?? '',
  libraryCount = 0,
  newCount = 0,
  reviewCount = 0,
  doneCount = 0,
  limit = 0,
}) {
  const totalCount = newCount + reviewCount;
  const cappedDone = Math.min(doneCount, totalCount);
  const taskState = getDailyTaskState({
    libraryCount,
    plannedCount: totalCount,
    doneCount: cappedDone,
    limit,
  });
  const stateCopy = {
    empty: ['待上传', '上传内容'],
    off: ['暂无任务', '暂无任务'],
    none: ['暂无任务', '暂无任务'],
    active: [cappedDone > 0 ? '进行中' : '待开始', cappedDone > 0 ? '继续练' : '开始练'],
    done: ['已完成', '已完成'],
  };
  const [statusLabel, actionLabel] = stateCopy[taskState] ?? stateCopy.none;

  return {
    type,
    label,
    libraryCount,
    newCount,
    reviewCount,
    doneCount: cappedDone,
    totalCount,
    progressText: `${cappedDone} / ${totalCount}`,
    status: taskState,
    statusLabel,
    actionLabel,
    canPractice: taskState === 'active',
    isDone: taskState === 'done',
    needsUpload: taskState === 'empty',
  };
}

export function appendTodayDone(todayDone = [], itemId) {
  return todayDone.includes(itemId) ? todayDone : [...todayDone, itemId];
}

export function buildTodayDoneFromLogs(logs = [], dateKey) {
  return [...new Set(
    logs
      .filter((log) => log.dateKey === dateKey && log.itemId)
      .map((log) => log.itemId),
  )];
}

export function clearLearningProgress(state) {
  return {
    ...state,
    items: state.items.map((item) => ({
      ...item,
      learned: false,
    })),
    states: {},
    logs: [],
    stars: 0,
  };
}

export function clearAllContent(state, dateKey = todayKey()) {
  return {
    ...state,
    items: [],
    states: {},
    logs: [],
    stars: 0,
    todayDone: [],
    todayDoneDate: dateKey,
    settings: state.settings,
  };
}

export function advanceReview(previousState, passed, today = todayKey(), itemId = previousState?.itemId ?? '') {
  if (!passed) {
    return {
      itemId,
      isWrong: true,
      stage: 1,
      nextReviewDate: addDays(today, REVIEW_INTERVALS[0]),
      wrongCount: (previousState?.wrongCount ?? 0) + 1,
      passCount: 0,
      masteredAt: '',
    };
  }

  const nextStage = Math.min((previousState?.stage ?? 0) + 1, REVIEW_INTERVALS.length + 1);
  const mastered = nextStage > REVIEW_INTERVALS.length;
  return {
    itemId,
    isWrong: !mastered,
    stage: mastered ? REVIEW_INTERVALS.length : nextStage,
    nextReviewDate: mastered ? '' : addDays(today, REVIEW_INTERVALS[nextStage - 1]),
    wrongCount: previousState?.wrongCount ?? 0,
    passCount: (previousState?.passCount ?? 0) + 1,
    masteredAt: mastered ? today : '',
  };
}

export function summarizeByType(items, states, today = todayKey()) {
  return Object.values(CONTENT_TYPES).map((type) => {
    const typedItems = items.filter((item) => item.type === type);
    const due = typedItems.filter((item) => {
      const state = states[item.id];
      return state?.isWrong && state.nextReviewDate <= today;
    }).length;
    const wrong = typedItems.filter((item) => states[item.id]?.isWrong).length;
    const learned = typedItems.filter((item) => item.learned || states[item.id]?.passCount > 0).length;
    return {
      type,
      label: TYPE_LABELS[type],
      total: typedItems.length,
      due,
      wrong,
      learned,
    };
  });
}

export function buildTodoSummary(summary, limits) {
  const learn = summary
    .map((row) => ({
      type: row.type,
      label: row.label,
      count: limits[row.type] ?? 0,
    }))
    .filter((row) => row.count > 0);

  const review = summary
    .filter((row) => row.due > 0)
    .map((row) => ({
      type: row.type,
      label: row.type === CONTENT_TYPES.CHINESE_READ ? '识字表认读复习' : `${row.label}复习`,
      count: row.due,
    }));

  return {
    learn,
    review,
    learnTotal: learn.reduce((sum, row) => sum + row.count, 0),
    reviewTotal: review.reduce((sum, row) => sum + row.count, 0),
  };
}

export function buildTodoSummaryFromBuckets(buckets) {
  const learn = buckets.all
    .map((group) => ({
      type: group.type,
      label: group.label,
      count: group.new.length,
    }))
    .filter((row) => row.count > 0);

  const review = buckets.all
    .map((group) => ({
      type: group.type,
      label: group.type === CONTENT_TYPES.CHINESE_READ ? '识字表认读复习' : `${group.label}复习`,
      count: group.review.length,
    }))
    .filter((row) => row.count > 0);

  return {
    learn,
    review,
    learnTotal: learn.reduce((sum, row) => sum + row.count, 0),
    reviewTotal: review.reduce((sum, row) => sum + row.count, 0),
  };
}

export function getLibraryRows(items, states, type = '') {
  return items
    .filter((item) => !type || item.type === type)
    .map((item) => {
      const state = states[item.id];
      const isWrong = Boolean(state?.isWrong);
      const mastered = Boolean(state?.masteredAt);
      const status = item.type === CONTENT_TYPES.CHINESE_READ
        ? getRecognitionStatus({ isWrong, mastered, learned: item.learned })
        : getPracticeStatus({ isWrong, mastered, learned: item.learned });
      return {
        id: item.id,
        type: item.type,
        label: TYPE_LABELS[item.type],
        content: item.content,
        pinyin: item.pinyin,
        meaning: item.meaning,
        example: item.example,
        learned: Boolean(item.learned),
        status,
        stageText: isWrong ? `${state.stage}/6` : '-',
        nextReviewDate: isWrong ? state.nextReviewDate : '-',
        wrongCount: state?.wrongCount ?? 0,
        passCount: state?.passCount ?? 0,
      };
    });
}

function getPracticeStatus({ isWrong, mastered, learned }) {
  if (isWrong) return '待复习';
  if (mastered) return '已掌握';
  return learned ? '已练过' : '未练习';
}

function getRecognitionStatus({ isWrong, mastered, learned }) {
  if (isWrong) return '待认读';
  if (mastered) return '已认识';
  return learned ? '已认读' : '未认读';
}

export function deleteItem(state, itemId) {
  const nextStates = { ...state.states };
  delete nextStates[itemId];
  return {
    ...state,
    items: state.items.filter((item) => item.id !== itemId),
    states: nextStates,
    logs: state.logs.filter((log) => log.itemId !== itemId),
  };
}

export function splitChineseCharacterItem(item) {
  const text = [item.content, item.pinyin, item.meaning]
    .filter(Boolean)
    .join('')
    .replace(/\s+/g, '');
  if (!/^[\u4e00-\u9fff]{2,}$/.test(text)) {
    return [];
  }
  return [...text].map((content) => createItem({
    type: item.type,
    content,
    source: item.source,
  }));
}

export function parseCsvText(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      field += ch;
      i += 1;
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      i += 1;
      continue;
    }
    if (ch === ',') {
      row.push(field);
      field = '';
      i += 1;
      continue;
    }
    if (ch === '\r') {
      i += 1;
      continue;
    }
    if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
      continue;
    }
    field += ch;
    i += 1;
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export function parseBackupCsv(text) {
  const rows = parseCsvText(text);
  if (rows.length === 0) return [];
  const header = rows[0].map((cell) => cell.trim());
  const categoryIndex = header.indexOf('分类');
  const contentIndex = header.indexOf('内容');
  if (categoryIndex === -1 || contentIndex === -1) return [];
  const pinyinIndex = header.indexOf('拼音/音标');
  const meaningIndex = header.indexOf('释义');

  const items = [];
  for (let r = 1; r < rows.length; r += 1) {
    const cols = rows[r];
    const type = TYPE_BY_LABEL_NORMALIZED[normalizeCategoryLabel(cols[categoryIndex])];
    if (!type) continue;
    const content = (cols[contentIndex] ?? '').trim();
    if (!content) continue;
    items.push(createItem({
      type,
      content,
      meaning: meaningIndex >= 0 ? (cols[meaningIndex] ?? '').trim() : '',
      pinyin: pinyinIndex >= 0 ? (cols[pinyinIndex] ?? '').trim() : '',
      source: 'backup',
    }));
  }
  return items;
}
