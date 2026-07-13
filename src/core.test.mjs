import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUBJECT_GROUPS,
  CONTENT_TYPES,
  DEFAULT_LIMITS,
  REVIEW_INTERVALS,
  TYPE_LABELS,
  advanceReview,
  appendTodayDone,
  buildEnglishWrapUpCopy,
  buildDailyTaskCard,
  buildPlannedItemsForType,
  buildChoiceOptions,
  buildStudyBuckets,
  buildTodayDoneFromLogs,
  buildPlannedTodayItems,
  buildTodayTasks,
  buildTodoSummaryFromBuckets,
  buildTodoSummary,
  checkAnswer,
  clearAllContent,
  clearLearningProgress,
  createItem,
  deleteItem,
  filterItemsByType,
  getDailyTaskState,
  getLibraryRows,
  hasUsefulMeaning,
  hasUsefulPinyin,
  normalizeAnswer,
  parseUploadText,
  parseBackupCsv,
  parseCsvText,
  splitChineseCharacterItem,
} from './core.mjs';

test('DEFAULT_LIMITS match the current daily study plan', () => {
  assert.deepEqual(DEFAULT_LIMITS, {
    [CONTENT_TYPES.SCHOOL_ENGLISH]: 6,
    [CONTENT_TYPES.KET_ENGLISH]: 3,
    [CONTENT_TYPES.CHINESE_WRITE]: 5,
    [CONTENT_TYPES.CHINESE_READ]: 10,
  });
});

test('parseUploadText creates typed items from plain lines', () => {
  const items = parseUploadText('apple 苹果\nbook,书\n\ncat 猫', CONTENT_TYPES.SCHOOL_ENGLISH);

  assert.equal(items.length, 3);
  assert.equal(items[0].content, 'apple');
  assert.equal(items[0].meaning, '苹果');
  assert.equal(items[1].content, 'book');
  assert.equal(items[1].type, CONTENT_TYPES.SCHOOL_ENGLISH);
});

test('parseUploadText handles Chinese pinyin and meaning fields', () => {
  const items = parseUploadText('人 ren 人类\n口 kou 口子', CONTENT_TYPES.CHINESE_WRITE);

  assert.equal(items[0].content, '人');
  assert.equal(items[0].pinyin, 'ren');
  assert.equal(items[0].meaning, '人类');
  assert.equal(items[1].content, '口');
  assert.equal(items[1].pinyin, 'kou');
  assert.equal(items[1].meaning, '口子');
});

test('parseUploadText splits continuous Chinese write characters into separate items', () => {
  const items = parseUploadText('一二三上口', CONTENT_TYPES.CHINESE_WRITE);

  assert.deepEqual(items.map((item) => item.content), ['一', '二', '三', '上', '口']);
  assert.equal(items.every((item) => item.type === CONTENT_TYPES.CHINESE_WRITE), true);
});

test('parseUploadText splits whitespace separated Chinese read characters into separate items', () => {
  const items = parseUploadText('山 田 火 云', CONTENT_TYPES.CHINESE_READ);

  assert.deepEqual(items.map((item) => item.content), ['山', '田', '火', '云']);
});

test('normalizeAnswer ignores English case and extra spaces', () => {
  assert.equal(normalizeAnswer(' Apple  Pie '), 'apple pie');
});

test('checkAnswer compares normalized answers', () => {
  assert.equal(checkAnswer('Apple', ' apple '), true);
  assert.equal(checkAnswer('apple', 'aple'), false);
});

test('buildTodayTasks returns new and due review items by type', () => {
  const today = '2026-07-01';
  const items = [
    createItem({ type: CONTENT_TYPES.SCHOOL_ENGLISH, content: 'apple', meaning: '苹果' }),
    createItem({ type: CONTENT_TYPES.SCHOOL_ENGLISH, content: 'book', meaning: '书' }),
    createItem({ type: CONTENT_TYPES.KET_ENGLISH, content: 'hello', meaning: '你好' }),
  ];
  const states = {
    [items[0].id]: {
      itemId: items[0].id,
      isWrong: true,
      stage: 1,
      nextReviewDate: today,
      wrongCount: 1,
      passCount: 0,
    },
  };

  const tasks = buildTodayTasks({
    items,
    states,
    today,
    newLimits: { [CONTENT_TYPES.SCHOOL_ENGLISH]: 1, [CONTENT_TYPES.KET_ENGLISH]: 1 },
    reviewLimit: 5,
  });

  assert.equal(tasks.review.length, 1);
  assert.equal(tasks.new.length, 2);
  assert.equal(tasks.review[0].content, 'apple');
  assert.equal(tasks.new.some((item) => item.content === 'book'), true);
});

test('advanceReview moves failed items to stage 1 and passed items forward', () => {
  const today = '2026-07-01';
  const failed = advanceReview(undefined, false, today);
  assert.equal(failed.isWrong, true);
  assert.equal(failed.stage, 1);
  assert.equal(failed.nextReviewDate, '2026-07-02');

  const passed = advanceReview({
    itemId: 'x',
    isWrong: true,
    stage: 1,
    nextReviewDate: today,
    wrongCount: 1,
    passCount: 0,
  }, true, today);

  assert.equal(passed.stage, 2);
  assert.equal(passed.nextReviewDate, '2026-07-03');
  assert.equal(REVIEW_INTERVALS[passed.stage - 1], 2);
});

test('getLibraryRows exposes item details with review state', () => {
  const items = [
    createItem({ type: CONTENT_TYPES.SCHOOL_ENGLISH, content: 'apple', meaning: '苹果' }),
    createItem({ type: CONTENT_TYPES.CHINESE_WRITE, content: '人', pinyin: 'ren', meaning: '人们' }),
  ];
  const states = {
    [items[0].id]: {
      itemId: items[0].id,
      isWrong: true,
      stage: 2,
      nextReviewDate: '2026-07-03',
      wrongCount: 1,
      passCount: 1,
    },
  };

  const rows = getLibraryRows(items, states, CONTENT_TYPES.SCHOOL_ENGLISH);

  assert.equal(rows.length, 1);
  assert.equal(rows[0].content, 'apple');
  assert.equal(rows[0].meaning, '苹果');
  assert.equal(rows[0].status, '待复习');
  assert.equal(rows[0].stageText, '2/6');
  assert.equal(rows[0].nextReviewDate, '2026-07-03');
});

test('deleteItem removes the item and its review state', () => {
  const item = createItem({ type: CONTENT_TYPES.CHINESE_WRITE, content: '口', pinyin: 'kou' });
  const state = {
    items: [item],
    states: {
      [item.id]: {
        itemId: item.id,
        isWrong: true,
        stage: 1,
        nextReviewDate: '2026-07-02',
        wrongCount: 1,
        passCount: 0,
      },
    },
    logs: [{ itemId: item.id, content: '口' }],
  };

  const next = deleteItem(state, item.id);

  assert.equal(next.items.length, 0);
  assert.equal(next.states[item.id], undefined);
  assert.equal(next.logs.length, 0);
});

test('splitChineseCharacterItem repairs old malformed rows with characters in pinyin', () => {
  const item = createItem({
    type: CONTENT_TYPES.CHINESE_WRITE,
    content: '一',
    pinyin: '二 三 上 口',
    meaning: '',
  });

  const items = splitChineseCharacterItem(item);

  assert.deepEqual(items.map((entry) => entry.content), ['一', '二', '三', '上', '口']);
});

test('Chinese read type is labeled and reported as recognition practice', () => {
  const item = createItem({ type: CONTENT_TYPES.CHINESE_READ, content: '们', pinyin: 'men', meaning: '我们' });
  const rows = getLibraryRows([item], {
    [item.id]: {
      itemId: item.id,
      isWrong: true,
      stage: 1,
      nextReviewDate: '2026-07-02',
      wrongCount: 1,
      passCount: 0,
    },
  }, CONTENT_TYPES.CHINESE_READ);

  assert.equal(TYPE_LABELS[CONTENT_TYPES.CHINESE_READ], '识字表（二类字）');
  assert.equal(rows[0].label, '识字表（二类字）');
  assert.equal(rows[0].status, '待认读');
});

test('buildTodoSummary splits daily tasks into learn and review sections', () => {
  const summary = [
    { type: CONTENT_TYPES.SCHOOL_ENGLISH, label: '学校英语', total: 10, due: 3, wrong: 3, learned: 2 },
    { type: CONTENT_TYPES.KET_ENGLISH, label: 'KET 英语', total: 8, due: 0, wrong: 0, learned: 1 },
    { type: CONTENT_TYPES.CHINESE_READ, label: '识字表（二类字）', total: 20, due: 2, wrong: 4, learned: 5 },
  ];
  const limits = {
    [CONTENT_TYPES.SCHOOL_ENGLISH]: 5,
    [CONTENT_TYPES.KET_ENGLISH]: 3,
    [CONTENT_TYPES.CHINESE_READ]: 6,
  };

  const todo = buildTodoSummary(summary, limits);

  assert.equal(todo.learnTotal, 14);
  assert.equal(todo.reviewTotal, 5);
  assert.deepEqual(todo.learn.map((entry) => entry.label), ['学校英语', 'KET 英语', '识字表（二类字）']);
  assert.deepEqual(todo.review.map((entry) => entry.label), ['学校英语复习', '识字表认读复习']);
});

test('buildStudyBuckets groups today items into english and chinese categories', () => {
  const today = '2026-07-01';
  const items = [
    createItem({ type: CONTENT_TYPES.SCHOOL_ENGLISH, content: 'apple', meaning: '苹果' }),
    createItem({ type: CONTENT_TYPES.SCHOOL_ENGLISH, content: 'book', meaning: '书' }),
    createItem({ type: CONTENT_TYPES.KET_ENGLISH, content: 'hello', meaning: '你好' }),
    createItem({ type: CONTENT_TYPES.CHINESE_WRITE, content: '人', pinyin: 'ren', meaning: '人们' }),
    createItem({ type: CONTENT_TYPES.CHINESE_READ, content: '们', pinyin: 'men', meaning: '我们' }),
  ];
  const states = {
    [items[0].id]: {
      itemId: items[0].id,
      isWrong: true,
      stage: 1,
      nextReviewDate: today,
      wrongCount: 1,
      passCount: 0,
    },
    [items[4].id]: {
      itemId: items[4].id,
      isWrong: true,
      stage: 1,
      nextReviewDate: today,
      wrongCount: 1,
      passCount: 0,
    },
  };

  const buckets = buildStudyBuckets({
    items,
    states,
    today,
    newLimits: {
      [CONTENT_TYPES.SCHOOL_ENGLISH]: 1,
      [CONTENT_TYPES.KET_ENGLISH]: 1,
      [CONTENT_TYPES.CHINESE_WRITE]: 1,
      [CONTENT_TYPES.CHINESE_READ]: 1,
    },
  });

  assert.deepEqual(SUBJECT_GROUPS.english, [CONTENT_TYPES.SCHOOL_ENGLISH, CONTENT_TYPES.KET_ENGLISH]);
  assert.equal(buckets.byType[CONTENT_TYPES.SCHOOL_ENGLISH].review.length, 1);
  assert.equal(buckets.byType[CONTENT_TYPES.SCHOOL_ENGLISH].new.length, 1);
  assert.equal(buckets.byType[CONTENT_TYPES.KET_ENGLISH].all.length, 1);
  assert.equal(buckets.byType[CONTENT_TYPES.CHINESE_WRITE].all.length, 1);
  assert.equal(buckets.byType[CONTENT_TYPES.CHINESE_READ].review.length, 1);
});

test('buildPlannedTodayItems keeps each type within its own daily limit', () => {
  const school1 = createItem({ type: CONTENT_TYPES.SCHOOL_ENGLISH, content: 'apple', meaning: '苹果' });
  const school2 = createItem({ type: CONTENT_TYPES.SCHOOL_ENGLISH, content: 'book', meaning: '书' });
  const ket1 = createItem({ type: CONTENT_TYPES.KET_ENGLISH, content: 'hello', meaning: '你好' });
  const write1 = createItem({ type: CONTENT_TYPES.CHINESE_WRITE, content: '人', pinyin: 'ren', meaning: '人类' });
  const write2 = createItem({ type: CONTENT_TYPES.CHINESE_WRITE, content: '口', pinyin: 'kou', meaning: '嘴' });
  const write3 = createItem({ type: CONTENT_TYPES.CHINESE_WRITE, content: '手', pinyin: 'shou', meaning: '小手' });
  const read1 = createItem({ type: CONTENT_TYPES.CHINESE_READ, content: '们', pinyin: 'men', meaning: '多个' });

  const buckets = {
    byType: {
      [CONTENT_TYPES.SCHOOL_ENGLISH]: { all: [school1, school2] },
      [CONTENT_TYPES.KET_ENGLISH]: { all: [ket1] },
      [CONTENT_TYPES.CHINESE_WRITE]: { all: [write1, write2, write3] },
      [CONTENT_TYPES.CHINESE_READ]: { all: [read1] },
    },
  };

  const planned = buildPlannedTodayItems({
    buckets,
    doneIds: new Set([write1.id]),
    limits: {
      [CONTENT_TYPES.SCHOOL_ENGLISH]: 1,
      [CONTENT_TYPES.KET_ENGLISH]: 1,
      [CONTENT_TYPES.CHINESE_WRITE]: 2,
      [CONTENT_TYPES.CHINESE_READ]: 1,
    },
  });

  assert.deepEqual(planned.map((item) => item.id), [school1.id, ket1.id, write2.id, write3.id, read1.id]);
});

test('buildPlannedItemsForType returns only requested type items', () => {
  const school1 = createItem({ type: CONTENT_TYPES.SCHOOL_ENGLISH, content: 'apple', meaning: '苹果' });
  const write1 = createItem({ type: CONTENT_TYPES.CHINESE_WRITE, content: '人', pinyin: 'ren', meaning: '人类' });
  const write2 = createItem({ type: CONTENT_TYPES.CHINESE_WRITE, content: '口', pinyin: 'kou', meaning: '嘴' });

  const buckets = {
    byType: {
      [CONTENT_TYPES.SCHOOL_ENGLISH]: { all: [school1] },
      [CONTENT_TYPES.CHINESE_WRITE]: { all: [write1, write2] },
    },
  };

  const planned = buildPlannedItemsForType({
    buckets,
    type: CONTENT_TYPES.CHINESE_WRITE,
    doneIds: new Set([write1.id]),
    limit: 5,
  });

  assert.deepEqual(planned.map((item) => item.id), [write2.id]);
  assert.equal(planned.every((item) => item.type === CONTENT_TYPES.CHINESE_WRITE), true);
});

test('filterItemsByType removes items from other categories', () => {
  const school1 = createItem({ type: CONTENT_TYPES.SCHOOL_ENGLISH, content: 'apple', meaning: '苹果' });
  const write1 = createItem({ type: CONTENT_TYPES.CHINESE_WRITE, content: '人', pinyin: 'ren', meaning: '人类' });
  const read1 = createItem({ type: CONTENT_TYPES.CHINESE_READ, content: '们', pinyin: 'men', meaning: '多个' });

  const filtered = filterItemsByType([school1, write1, read1], CONTENT_TYPES.CHINESE_WRITE);

  assert.deepEqual(filtered.map((item) => item.id), [write1.id]);
});

test('getDailyTaskState keeps empty libraries separate from completed tasks', () => {
  assert.equal(getDailyTaskState({
    libraryCount: 0,
    plannedCount: 0,
    doneCount: 0,
    limit: 6,
  }), 'empty');
});

test('getDailyTaskState completes by actual planned count instead of daily limit', () => {
  assert.equal(getDailyTaskState({
    libraryCount: 4,
    plannedCount: 4,
    doneCount: 4,
    limit: 6,
  }), 'done');
});

test('buildDailyTaskCard describes empty, active, progress, and completed states consistently', () => {
  const empty = buildDailyTaskCard({
    type: CONTENT_TYPES.SCHOOL_ENGLISH,
    label: '学校英语',
    libraryCount: 0,
    newCount: 0,
    reviewCount: 0,
    doneCount: 0,
    limit: 6,
  });
  const pending = buildDailyTaskCard({
    type: CONTENT_TYPES.SCHOOL_ENGLISH,
    label: '学校英语',
    libraryCount: 8,
    newCount: 6,
    reviewCount: 1,
    doneCount: 0,
    limit: 6,
  });
  const progress = buildDailyTaskCard({
    type: CONTENT_TYPES.SCHOOL_ENGLISH,
    label: '学校英语',
    libraryCount: 8,
    newCount: 6,
    reviewCount: 1,
    doneCount: 3,
    limit: 6,
  });
  const done = buildDailyTaskCard({
    type: CONTENT_TYPES.SCHOOL_ENGLISH,
    label: '学校英语',
    libraryCount: 4,
    newCount: 4,
    reviewCount: 0,
    doneCount: 4,
    limit: 6,
  });

  assert.deepEqual(
    [empty.statusLabel, empty.actionLabel, empty.progressText],
    ['待上传', '上传内容', '0 / 0'],
  );
  assert.deepEqual(
    [pending.statusLabel, pending.actionLabel, pending.progressText],
    ['待开始', '开始练', '0 / 7'],
  );
  assert.deepEqual(
    [progress.statusLabel, progress.actionLabel, progress.progressText],
    ['进行中', '继续练', '3 / 7'],
  );
  assert.deepEqual(
    [done.statusLabel, done.actionLabel, done.progressText],
    ['已完成', '已完成', '4 / 4'],
  );
});

test('appendTodayDone adds a new item once and keeps existing ids', () => {
  const next = appendTodayDone(['a', 'b'], 'c');
  const unchanged = appendTodayDone(next, 'b');

  assert.deepEqual(next, ['a', 'b', 'c']);
  assert.deepEqual(unchanged, ['a', 'b', 'c']);
});

test('buildTodayDoneFromLogs counts any attempted item once for the same day', () => {
  const today = '2026-07-07';
  const logs = [
    { itemId: 'school-1', dateKey: today, passed: false },
    { itemId: 'school-1', dateKey: today, passed: true },
    { itemId: 'school-2', dateKey: today, passed: false },
    { itemId: 'old-1', dateKey: '2026-07-06', passed: true },
  ];

  assert.deepEqual(buildTodayDoneFromLogs(logs, today), ['school-1', 'school-2']);
});

test('buildTodoSummaryFromBuckets uses actual selected counts for today', () => {
  const buckets = {
    all: [
      { type: CONTENT_TYPES.SCHOOL_ENGLISH, label: '学校英语', new: [{ id: '1' }, { id: '2' }], review: [{ id: '3' }] },
      { type: CONTENT_TYPES.KET_ENGLISH, label: 'KET 英语', new: [{ id: '4' }], review: [] },
      { type: CONTENT_TYPES.CHINESE_READ, label: '识字表（二类字）', new: [], review: [{ id: '5' }, { id: '6' }] },
    ],
  };

  const todo = buildTodoSummaryFromBuckets(buckets);

  assert.equal(todo.learnTotal, 3);
  assert.equal(todo.reviewTotal, 3);
  assert.deepEqual(todo.learn.map((entry) => entry.label), ['学校英语', 'KET 英语']);
  assert.deepEqual(todo.review.map((entry) => entry.label), ['学校英语复习', '识字表认读复习']);
});

test('hasUsefulMeaning rejects empty or single-character fallback meanings', () => {
  assert.equal(hasUsefulMeaning({ content: '耳', meaning: '' }), false);
  assert.equal(hasUsefulMeaning({ content: '耳', meaning: '耳' }), false);
  assert.equal(hasUsefulMeaning({ content: '耳', meaning: '耳朵' }), true);
});

test('hasUsefulPinyin requires real pinyin instead of showing the character itself', () => {
  assert.equal(hasUsefulPinyin({ content: '一', pinyin: '' }), false);
  assert.equal(hasUsefulPinyin({ content: '一', pinyin: '一' }), false);
  assert.equal(hasUsefulPinyin({ content: '一', pinyin: 'yi' }), true);
});

test('buildChoiceOptions keeps the answer and caps total choices', () => {
  const choices = buildChoiceOptions('耳朵', ['人口', '人们', '耳朵', '朋友'], 4);

  assert.equal(choices.includes('耳朵'), true);
  assert.equal(choices.length, 4);
  assert.equal(new Set(choices).size, 4);
});

test('buildEnglishWrapUpCopy uses compliant title and clue copy', () => {
  const copy = buildEnglishWrapUpCopy({ content: 'together', meaning: '一起' });

  assert.equal(copy.sectionLabel, '第4关 短文填空');
  assert.equal(copy.display, '短文填空');
  assert.equal(copy.prompt, '读一读这一小段话，选出最合适的单词填空。');
  assert.equal(copy.story, 'Today I learn a new word. In Chinese, it means "一起". The word is ___.');
});

test('clearLearningProgress keeps uploaded items but resets progress data', () => {
  const item = createItem({ type: CONTENT_TYPES.CHINESE_READ, content: '花', pinyin: 'hua', meaning: '花朵' });
  const state = {
    items: [{ ...item, learned: true }],
    states: { [item.id]: { itemId: item.id, isWrong: true, stage: 1, nextReviewDate: '2026-07-04', wrongCount: 1, passCount: 0 } },
    logs: [{ itemId: item.id, content: '花' }],
    stars: 9,
    settings: { keep: true },
  };

  const next = clearLearningProgress(state);

  assert.equal(next.items.length, 1);
  assert.equal(next.items[0].content, '花');
  assert.equal(next.items[0].learned, false);
  assert.deepEqual(next.states, {});
  assert.deepEqual(next.logs, []);
  assert.equal(next.stars, 0);
  assert.deepEqual(next.settings, { keep: true });
});

test('clearAllContent removes all library and study data but keeps settings', () => {
  const item = createItem({ type: CONTENT_TYPES.SCHOOL_ENGLISH, content: 'apple', meaning: '苹果' });
  const settings = {
    limits: {
      [CONTENT_TYPES.SCHOOL_ENGLISH]: 6,
      [CONTENT_TYPES.KET_ENGLISH]: 3,
      [CONTENT_TYPES.CHINESE_WRITE]: 5,
      [CONTENT_TYPES.CHINESE_READ]: 10,
    },
    reviewLimit: 10,
  };

  const next = clearAllContent({
    items: [item],
    states: { [item.id]: { itemId: item.id, isWrong: true } },
    logs: [{ itemId: item.id, content: 'apple' }],
    stars: 9,
    todayDone: [item.id],
    todayDoneDate: '2026-07-12',
    settings,
  }, '2026-07-13');

  assert.deepEqual(next.items, []);
  assert.deepEqual(next.states, {});
  assert.deepEqual(next.logs, []);
  assert.deepEqual(next.todayDone, []);
  assert.equal(next.todayDoneDate, '2026-07-13');
  assert.equal(next.stars, 0);
  assert.equal(next.settings, settings);
});

test('parseBackupCsv dispatches rows into their own category by the 分类 column', () => {
  const csv = [
    '分类,内容,拼音/音标,释义,状态',
    '"学校英语","apple","","苹果","未练习"',
    '"KET 英语","hello","","你好","未练习"',
    '"语文一类字","人","ren","人们","未练习"',
    '"识字表（二类字）","们","men","我们","未练习"',
  ].join('\r\n');

  const items = parseBackupCsv(csv);

  assert.equal(items.length, 4);
  assert.deepEqual(items.map((entry) => entry.type), [
    CONTENT_TYPES.SCHOOL_ENGLISH,
    CONTENT_TYPES.KET_ENGLISH,
    CONTENT_TYPES.CHINESE_WRITE,
    CONTENT_TYPES.CHINESE_READ,
  ]);
  assert.equal(items[0].content, 'apple');
  assert.equal(items[0].meaning, '苹果');
  assert.equal(items[2].pinyin, 'ren');
  assert.equal(items[3].meaning, '我们');
});

test('parseBackupCsv ignores unrecognised categories and empty content', () => {
  const csv = [
    '分类,内容,拼音/音标,释义,状态',
    '"未知分类","x","","","未练习"',
    '"语文一类字","","ren","","未练习"',
    '"KET 英语","hello","","你好","未练习"',
  ].join('\r\n');

  const items = parseBackupCsv(csv);

  assert.equal(items.length, 1);
  assert.equal(items[0].type, CONTENT_TYPES.KET_ENGLISH);
});

test('parseBackupCsv returns empty for plain text without a 分类 header', () => {
  const text = 'apple 苹果\nbook 书';
  assert.deepEqual(parseBackupCsv(text), []);
});

test('parseBackupCsv recognises category aliases like 语文二类字 / 二类字 / KET', () => {
  const csv = [
    '分类,内容,拼音/音标,释义,状态',
    '"语文二类字","们","men","我们","未练习"',
    '"二类字","口","kou","门口","未练习"',
    '"识字表（二类字）","山","","","未练习"',
    '"KET","happy","","开心","未练习"',
    '"一类字","人","ren","人们","未练习"',
  ].join('\r\n');

  const items = parseBackupCsv(csv);

  assert.equal(items.length, 5);
  assert.deepEqual(items.map((entry) => entry.type), [
    CONTENT_TYPES.CHINESE_READ,
    CONTENT_TYPES.CHINESE_READ,
    CONTENT_TYPES.CHINESE_READ,
    CONTENT_TYPES.KET_ENGLISH,
    CONTENT_TYPES.CHINESE_WRITE,
  ]);
});

test('parseBackupCsv tolerates spaces and full-width brackets in category labels', () => {
  const csv = [
    '分类,内容,拼音/音标,释义,状态',
    '"语文 二类字","们","","","未练习"',
    '"识字表(二类字)","山","","","未练习"',
  ].join('\r\n');

  const items = parseBackupCsv(csv);

  assert.equal(items.length, 2);
  assert.deepEqual(items.map((entry) => entry.type), [
    CONTENT_TYPES.CHINESE_READ,
    CONTENT_TYPES.CHINESE_READ,
  ]);
});

test('parseCsvText handles quoted fields with embedded commas and escaped quotes', () => {
  const rows = parseCsvText('a,"b,c","he said ""hi""",d');
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], ['a', 'b,c', 'he said "hi"', 'd']);
});
