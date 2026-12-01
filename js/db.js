// 共用分頁切換功能
function switchTab(tabId, clickedBtn) {
  document.querySelectorAll('.tab-panel').forEach(panel => {
    panel.classList.remove('active');
  });
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.classList.remove('active');
  });

  const target = document.getElementById(tabId);
  if (target) target.classList.add('active');
  if (clickedBtn) clickedBtn.classList.add('active');
}

// 資料庫核心 (使用 localStorage 儲存)
const DB_KEY = 'ent_clinic_db_v2';
const DEFAULT_CAPITAL = 300000;
const DEFAULT_NHI_POINTS = 500;
const INITIAL_FATIGUE = 15;
const INITIAL_MOOD = 100;
const DEFAULT_COUPON_COST = 5000;
const MAX_PATIENTS_PER_SLOT = 15;
const MAX_EXPERIENCE_PATIENTS_PER_MONTH = 20;
const MIN_MANUAL_PATIENTS_BEFORE_SKIP = 8;
const FULL_DELEGATION_MONTHS_THRESHOLD = 4;

const DIFFICULTY_LEVELS = {
  hard: {
    key: 'hard',
    label: '困難模式',
    capital: 300000,
    weeklyPatients: 270,
    weeklyMin: 200,
    weeklyMax: 270,
    minRestSlots: 18
  },
  normal: {
    key: 'normal',
    label: '普通模式',
    capital: 500000,
    weeklyPatients: 150,
    weeklyMin: 100,
    weeklyMax: 150,
    minRestSlots: 10
  },
  easy: {
    key: 'easy',
    label: '簡單模式',
    capital: 1000000,
    weeklyPatients: 80,
    weeklyMin: 50,
    weeklyMax: 80,
    minRestSlots: 6
  }
};

function createEmptyRewards() {
  return {
    performanceBonus: false, // 表現獎金（薪資 * 0.05，心情 +10%）
    fiveDayLeave: false,     // 連續五日特休／長假（僅月薪制，需特休券，心情 +10%、疲勞 -20%）
    specialCoupon: false     // 特殊優惠券（餐食、美容，心情 +10%、疲勞 -15%）
  };
}

function normalizeStaffMember(s) {
  const basePay = Number(s.basePay) || 0;
  const initExp = typeof s.initialExpectedPay === 'number' && s.initialExpectedPay > 0
    ? s.initialExpectedPay
    : (basePay > 0 ? basePay : (s.payType === '時薪' ? 200 : 36000));

  const blockedDays = Array.isArray(s.blockedDays) ? s.blockedDays.map(Number) : [];
  const blockedSessions = Array.isArray(s.blockedSessions) ? s.blockedSessions : [];

  return {
    ...s,
    basePay,
    blockedDays,
    blockedSessions,
    leaveVouchers: typeof s.leaveVouchers === 'number' ? s.leaveVouchers : 1,
    tenureMonths: typeof s.tenureMonths === 'number' ? s.tenureMonths : 0,
    initialExpectedPay: initExp,
    fatigue: typeof s.fatigue === 'number' ? Math.min(100, Math.max(0, s.fatigue)) : INITIAL_FATIGUE,
    mood: typeof s.mood === 'number' ? Math.min(100, Math.max(0, s.mood)) : INITIAL_MOOD,
    rewards: {
      ...createEmptyRewards(),
      ...(s.rewards && typeof s.rewards === 'object' ? s.rewards : {})
    }
  };
}

const DB = {
  createEmptyData() {
    return {
      cards: [],
      bookings: [],
      patients: [],
      director: {
        nickname: '',
        payType: '月薪',
        basePay: 0,
        tenureMonths: 0,
        initialExpectedPay: 0,
        fatigue: INITIAL_FATIGUE,
        mood: INITIAL_MOOD,
        rewards: createEmptyRewards()
      },
      finance: {
        initialCapital: DEFAULT_CAPITAL,
        cashBalance: DEFAULT_CAPITAL,
        difficulty: 'hard',
        nhiPointsPerVisit: DEFAULT_NHI_POINTS,
        couponCost: DEFAULT_COUPON_COST,
        payrollHistory: []
      },
      hiring: {
        jobs: [],
        applicants: [],
        staff: [],
        leaves: [],
        schedules: {},
        resignations: []
      },
      monthSimulations: {} // 依月份儲存快速跳過或模擬看診人數／營收
    };
  },

  load() {
    const raw = localStorage.getItem(DB_KEY);
    const empty = this.createEmptyData();
    if (!raw) return empty;

    try {
      const data = JSON.parse(raw);
      const rawDir = (data.director && typeof data.director === 'object') ? data.director : {};
      const rawStaff = Array.isArray(data.hiring && data.hiring.staff) ? data.hiring.staff : [];

      return {
        cards: Array.isArray(data.cards) ? data.cards : [],
        bookings: Array.isArray(data.bookings) ? data.bookings : [],
        patients: Array.isArray(data.patients) ? data.patients : [],
        director: {
          nickname: typeof rawDir.nickname === 'string' ? rawDir.nickname : '',
          payType: rawDir.payType || '月薪',
          basePay: typeof rawDir.basePay === 'number' ? rawDir.basePay : 0,
          tenureMonths: typeof rawDir.tenureMonths === 'number' ? rawDir.tenureMonths : 0,
          initialExpectedPay: typeof rawDir.initialExpectedPay === 'number' ? rawDir.initialExpectedPay : 0,
          fatigue: typeof rawDir.fatigue === 'number' ? Math.min(100, Math.max(0, rawDir.fatigue)) : INITIAL_FATIGUE,
          mood: typeof rawDir.mood === 'number' ? Math.min(100, Math.max(0, rawDir.mood)) : INITIAL_MOOD,
          rewards: {
            ...createEmptyRewards(),
            ...(rawDir.rewards && typeof rawDir.rewards === 'object' ? rawDir.rewards : {})
          }
        },
        finance: {
          initialCapital: typeof (data.finance && data.finance.initialCapital) === 'number'
            ? data.finance.initialCapital : DEFAULT_CAPITAL,
          cashBalance: typeof (data.finance && data.finance.cashBalance) === 'number'
            ? data.finance.cashBalance : DEFAULT_CAPITAL,
          difficulty: (data.finance && data.finance.difficulty) || 'hard',
          nhiPointsPerVisit: typeof (data.finance && data.finance.nhiPointsPerVisit) === 'number'
            ? data.finance.nhiPointsPerVisit : DEFAULT_NHI_POINTS,
          couponCost: typeof (data.finance && data.finance.couponCost) === 'number'
            ? data.finance.couponCost : DEFAULT_COUPON_COST,
          payrollHistory: Array.isArray(data.finance && data.finance.payrollHistory)
            ? data.finance.payrollHistory : []
        },
        hiring: {
          jobs: Array.isArray(data.hiring && data.hiring.jobs) ? data.hiring.jobs : [],
          applicants: Array.isArray(data.hiring && data.hiring.applicants) ? data.hiring.applicants : [],
          staff: rawStaff.map(normalizeStaffMember),
          leaves: Array.isArray(data.hiring && data.hiring.leaves) ? data.hiring.leaves : [],
          schedules: (data.hiring && typeof data.hiring.schedules === 'object' && data.hiring.schedules !== null)
            ? data.hiring.schedules : {},
          resignations: Array.isArray(data.hiring && data.hiring.resignations) ? data.hiring.resignations : []
        },
        monthSimulations: (data.monthSimulations && typeof data.monthSimulations === 'object')
          ? data.monthSimulations : {}
      };
    } catch {
      return empty;
    }
  },

  save(data) {
    localStorage.setItem(DB_KEY, JSON.stringify(data));
  },

  getDirector() {
    return this.load().director;
  },

  updateDirector(updates) {
    const data = this.load();
    data.director = {
      ...data.director,
      ...updates,
      rewards: {
        ...createEmptyRewards(),
        ...(data.director.rewards || {}),
        ...((updates && updates.rewards) || {})
      }
    };
    this.save(data);
    return data.director;
  },

  resetClinic(newInitialCapital, difficultyKey) {
    const cap = Number(newInitialCapital) > 0 ? Number(newInitialCapital) : DEFAULT_CAPITAL;
    const prevDirector = this.getDirector();
    const fresh = this.createEmptyData();
    fresh.director = {
      nickname: prevDirector.nickname || '',
      payType: prevDirector.payType || '月薪',
      basePay: Number(prevDirector.basePay) || 0,
      tenureMonths: 0,
      initialExpectedPay: Number(prevDirector.basePay) || 0,
      fatigue: INITIAL_FATIGUE,
      mood: INITIAL_MOOD,
      rewards: createEmptyRewards()
    };
    fresh.finance.initialCapital = cap;
    fresh.finance.cashBalance = cap;
    fresh.finance.difficulty = difficultyKey || (cap >= 1000000 ? 'easy' : cap >= 500000 ? 'normal' : 'hard');
    this.save(fresh);
    return fresh;
  },

  getFinance() {
    return this.load().finance;
  },

  updateFinance(updates) {
    const data = this.load();
    data.finance = { ...data.finance, ...updates };
    this.save(data);
    return data.finance;
  },

  getCards() {
    return this.load().cards;
  },

  addCard(cardData) {
    const data = this.load();
    const newCard = {
      id: 'card_' + Date.now(),
      name: cardData.name.trim(),
      gender: cardData.gender,
      dob: cardData.dob,
      serialNumber: generateSerialNumber(),
      createdAt: new Date().toISOString()
    };
    data.cards.unshift(newCard);
    this.save(data);
    return newCard;
  },

  deleteCard(cardId) {
    const data = this.load();
    data.cards = data.cards.filter(c => c.id !== cardId);
    this.save(data);
  },

  getPatients() {
    return this.load().patients;
  },

  findPatient(cardNumber, name, phone) {
    const patients = this.getPatients();
    if (cardNumber) {
      const byCard = patients.find(p => p.cardNumber === cardNumber.trim());
      if (byCard) return byCard;
    }
    if (name && phone) {
      return patients.find(p => p.name === name.trim() && p.phone === phone.trim()) || null;
    }
    return null;
  },

  savePatient(patientData) {
    const data = this.load();
    const cleanCard = patientData.cardNumber.trim();
    const existingIdx = data.patients.findIndex(
      p => p.cardNumber === cleanCard || (p.name === patientData.name.trim() && p.phone === patientData.phone.trim())
    );

    const record = {
      id: existingIdx !== -1 ? data.patients[existingIdx].id : 'pt_' + Date.now(),
      name: patientData.name.trim(),
      dob: patientData.dob,
      gender: patientData.gender,
      phone: patientData.phone.trim(),
      bloodType: patientData.bloodType,
      allergies: patientData.allergies.trim() || '無',
      height: patientData.height,
      weight: patientData.weight,
      cardNumber: cleanCard,
      updatedAt: new Date().toISOString()
    };

    if (existingIdx !== -1) {
      data.patients[existingIdx] = record;
    } else {
      data.patients.unshift(record);
    }
    this.save(data);
    return record;
  },

  getBookings() {
    return this.load().bookings;
  },

  addBooking(bookingData) {
    const data = this.load();
    const newBooking = {
      id: 'bk_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      name: bookingData.name.trim(),
      phone: bookingData.phone.trim(),
      date: bookingData.date,
      session: bookingData.session,
      note: bookingData.note ? bookingData.note.trim() : '',
      status: 'booked',
      visitType: bookingData.visitType || null,
      cardNumber: bookingData.cardNumber || '',
      queueNumber: null,
      diagnosis: null,
      prescription: [],
      payment: null,
      createdAt: new Date().toISOString()
    };
    data.bookings.unshift(newBooking);
    this.save(data);
    return newBooking;
  },

  updateBooking(bookingId, updates) {
    const data = this.load();
    const idx = data.bookings.findIndex(b => b.id === bookingId);
    if (idx !== -1) {
      data.bookings[idx] = { ...data.bookings[idx], ...updates };
      this.save(data);
      return data.bookings[idx];
    }
    return null;
  },

  deleteBooking(bookingId) {
    const data = this.load();
    data.bookings = data.bookings.filter(b => b.id !== bookingId);
    this.save(data);
  },

  assignQueueNumber(date, session) {
    const bookings = this.getBookings().filter(
      b => b.date === date && b.session === session && b.queueNumber !== null
    );
    if (bookings.length === 0) return 1;
    const maxNum = Math.max(...bookings.map(b => Number(b.queueNumber) || 0));
    return maxNum + 1;
  }
};

// 依難度隨機產生每週看診人數（簡單 50-80／普通 100-150／困難 200-270）
function rollWeeklyPatientsByDifficulty(difficultyKey) {
  const rule = DIFFICULTY_LEVELS[difficultyKey] || DIFFICULTY_LEVELS.hard;
  const min = rule.weeklyMin;
  const max = rule.weeklyMax;
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// 計算薪水期待值（每滿 4 個月 *1.1 倍，上限 1.7 倍）
function getExpectedPayMultiplier(tenureMonths) {
  const months = Math.max(0, Number(tenureMonths) || 0);
  const steps = Math.floor(months / 4);
  return Math.min(1.7, Number(Math.pow(1.1, steps).toFixed(4)));
}

function getExpectedPayAmount(member) {
  const baseInit = Number((member && member.initialExpectedPay) || (member && member.basePay) || 0);
  const mult = getExpectedPayMultiplier(member && member.tenureMonths);
  return Math.round(baseInit * mult);
}

// 計算當月已勾選獎勵的總心情增益（上限 +30%）與總疲勞減免（上限 -35%）
function getRewardEffects(rewards, payType) {
  const r = { ...createEmptyRewards(), ...(rewards || {}) };
  let rawMoodGain = 0;
  let rawFatigueRelief = 0;

  if (r.performanceBonus) rawMoodGain += 10;
  if (r.fiveDayLeave && payType !== '時薪') {
    rawMoodGain += 10;
    rawFatigueRelief += 20;
  }
  if (r.specialCoupon) {
    rawMoodGain += 10;
    rawFatigueRelief += 15;
  }

  return {
    moodGain: Math.min(30, rawMoodGain),
    fatigueRelief: Math.min(35, rawFatigueRelief),
    rawMoodGain,
    rawFatigueRelief
  };
}

function generateSerialNumber() {
  let digits = '';
  for (let i = 0; i < 12; i++) {
    digits += Math.floor(Math.random() * 10);
  }
  return digits.replace(/(\d{4})(\d{4})(\d{4})/, '$1 $2 $3');
}

function getStatusLabel(status) {
  const map = {
    booked: '已預約',
    waiting: '候診中',
    consulting: '看診中',
    pharmacy: '待領藥',
    done: '已完成',
    cancelled: '已取消'
  };
  return map[status] || status;
}

function calculateAge(dob) {
  if (!dob) return '未知';
  const birth = new Date(dob);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age >= 0 ? `${age} 歲` : '未知';
}

// 15 個無名請假範本（供自動匯入 4～8 筆待審批假單）
const LEAVE_TEMPLATES = [
  { type: '事假', session: '全天', reason: '家中有私人事務需外出處理' },
  { type: '病假', session: '全天', reason: '身體微恙、感冒頭暈需休息' },
  { type: '事假', session: '全天', reason: '辦理證件與銀行手續' },
  { type: '病假', session: '全天', reason: '腸胃不適，需就醫休養一天' },
  { type: '特休', session: '全天', reason: '安排連續五日特休假期充電' },
  { type: '事假', session: '全天', reason: '親友婚禮或重要家庭聚會' },
  { type: '病假', session: '全天', reason: '偏頭痛發作，需靜養恢復' },
  { type: '特休', session: '全天', reason: '申請特休調整身心節奏' },
  { type: '事假', session: '全天', reason: '房屋修繕／水電師傅到府' },
  { type: '病假', session: '全天', reason: '牙科治療後需休息一天' },
  { type: '事假', session: '全天', reason: '陪同家人前往醫院檢查' },
  { type: '特休', session: '全天', reason: '安排連續五日長假放鬆' },
  { type: '病假', session: '全天', reason: '喉嚨沙啞與輕微發燒需休養' },
  { type: '事假', session: '全天', reason: '個人行程安排需請假一日' },
  { type: '特休', session: '全天', reason: '申請特休假外出散心' }
];

// 30 筆固定病患基本資料池（供病患端手動／自動匯入與預約模擬）
const PATIENT_POOL = [
  { name: '陳宥廷', gender: '男', dob: '1995-04-12', phone: '0911-302-441', bloodType: 'A型', allergies: '無', height: '174', weight: '68', note: '流鼻水、打噴嚏與鼻塞兩天' },
  { name: '林芷萱', gender: '女', dob: '2001-08-23', phone: '0922-519-882', bloodType: 'O型', allergies: '阿斯匹靈', height: '162', weight: '51', note: '喉嚨痛、吞口水微痛' },
  { name: '張家瑋', gender: '男', dob: '1988-11-05', phone: '0933-741-209', bloodType: 'B型', allergies: '無', height: '178', weight: '79', note: '鼻涕倒流、早上起床容易咳嗽' },
  { name: '王筱涵', gender: '女', dob: '1999-02-19', phone: '0955-682-310', bloodType: 'AB型', allergies: '海鮮過敏', height: '165', weight: '54', note: '換季鼻過敏發作、眼睛與鼻子癢' },
  { name: '李柏諺', gender: '男', dob: '2017-06-14', phone: '0966-190-552', bloodType: 'O型', allergies: '蛋類過敏', height: '124', weight: '25', note: '小朋友耳痛、晚上睡覺哭鬧' },
  { name: '蔡依玲', gender: '女', dob: '1992-09-30', phone: '0977-843-129', bloodType: 'A型', allergies: '無', height: '160', weight: '49', note: '乾咳兩週、講話多容易喉嚨乾癢' },
  { name: '黃建智', gender: '男', dob: '1984-01-27', phone: '0988-402-763', bloodType: 'B型', allergies: '無', height: '171', weight: '74', note: '耳朵悶塞感、聽聲音覺得隔一層' },
  { name: '吳佩珊', gender: '女', dob: '1997-12-08', phone: '0918-639-204', bloodType: 'O型', allergies: '磺胺類藥物', height: '166', weight: '55', note: '發燒 38.2 度、全身痠痛與喉嚨紅腫' },
  { name: '許哲豪', gender: '男', dob: '2004-05-16', phone: '0925-918-470', bloodType: 'A型', allergies: '無', height: '176', weight: '66', note: '鼻子完全塞住、晚上睡不好' },
  { name: '鄭雅婷', gender: '女', dob: '1990-07-03', phone: '0936-274-815', bloodType: 'AB型', allergies: '無', height: '163', weight: '53', note: '咳嗽有黃痰、額頭脹痛' },
  { name: '劉冠宇', gender: '男', dob: '2016-10-21', phone: '0952-130-698', bloodType: 'O型', allergies: '無', height: '128', weight: '28', note: '流清涕與打噴嚏，怕吸鼻涕' },
  { name: '謝佳穎', gender: '女', dob: '1994-03-11', phone: '0963-509-182', bloodType: 'A型', allergies: '布洛芬', height: '168', weight: '57', note: '喉嚨腫痛加上輕微噁心想吐' },
  { name: '洪明達', gender: '男', dob: '1979-12-25', phone: '0971-862-340', bloodType: 'B型', allergies: '無', height: '169', weight: '72', note: '長期鼻竇炎不適、濃鼻涕多' },
  { name: '曾柔安', gender: '女', dob: '2002-08-17', phone: '0981-349-907', bloodType: 'O型', allergies: '無', height: '159', weight: '48', note: '聲音沙啞、昨天唱太多歌' },
  { name: '邱子翔', gender: '男', dob: '1996-01-09', phone: '0914-720-581', bloodType: 'A型', allergies: '無', height: '175', weight: '70', note: '腸胃型感冒、肚子絞痛與拉肚子' },
  { name: '郭怡妏', gender: '女', dob: '1991-05-29', phone: '0927-481-633', bloodType: 'AB型', allergies: '盤尼西林', height: '164', weight: '52', note: '耳朵外耳道發癢、昨天有掏耳' },
  { name: '簡志豪', gender: '男', dob: '1986-07-18', phone: '0939-605-219', bloodType: 'O型', allergies: '無', height: '172', weight: '76', note: '白天上班流鼻水，需要不嗜睡的藥' },
  { name: '盧品妤', gender: '女', dob: '2018-03-04', phone: '0958-912-476', bloodType: 'A型', allergies: '無', height: '116', weight: '21', note: '幼兒流鼻涕與輕微咳嗽' },
  { name: '江俊傑', gender: '男', dob: '1993-11-13', phone: '0969-238-804', bloodType: 'B型', allergies: '無', height: '177', weight: '73', note: '喉嚨痛、想開診斷證明書請假一天' },
  { name: '彭詩婷', gender: '女', dob: '2000-06-26', phone: '0974-517-392', bloodType: 'O型', allergies: '無', height: '161', weight: '50', note: '感冒後夜咳、躺平就想咳' },
  { name: '羅宇軒', gender: '男', dob: '1989-09-02', phone: '0985-764-118', bloodType: 'A型', allergies: '無', height: '173', weight: '69', note: '鼻塞與頭痛，懷疑過敏或感冒' },
  { name: '蘇郁晴', gender: '女', dob: '1998-02-14', phone: '0916-890-455', bloodType: 'O型', allergies: '無', height: '167', weight: '56', note: '耳垢堵塞感，想請醫師檢查清理' },
  { name: '趙偉廷', gender: '男', dob: '1982-04-30', phone: '0924-316-789', bloodType: 'AB型', allergies: '無', height: '170', weight: '75', note: '急性扁桃腺發炎、吞嚥疼痛' },
  { name: '鍾欣怡', gender: '女', dob: '1995-12-19', phone: '0937-652-901', bloodType: 'A型', allergies: '無', height: '162', weight: '51', note: '噁心想吐、胃脹氣吃不下東西' },
  { name: '傅凱文', gender: '男', dob: '2003-07-07', phone: '0951-408-267', bloodType: 'O型', allergies: '無', height: '179', weight: '71', note: '鼻過敏打噴嚏連連，想買洗鼻器' },
  { name: '何姿穎', gender: '女', dob: '1987-10-11', phone: '0962-773-514', bloodType: 'B型', allergies: '無', height: '165', weight: '58', note: '回診追蹤鼻竇炎與耳部狀況' },
  { name: '廖彥鈞', gender: '男', dob: '1991-01-22', phone: '0979-125-836', bloodType: 'O型', allergies: '無', height: '174', weight: '67', note: '喉嚨乾痛、咳嗽有痰' },
  { name: '沈佳恩', gender: '女', dob: '2005-05-09', phone: '0987-540-629', bloodType: 'A型', allergies: '無', height: '163', weight: '49', note: '最近晚睡加上流鼻水與微燒' },
  { name: '葉冠廷', gender: '男', dob: '1985-08-28', phone: '0913-984-271', bloodType: 'O型', allergies: '無', height: '172', weight: '74', note: '耳朵偶爾刺痛、需耳部檢查' },
  { name: '周韻茹', gender: '女', dob: '1996-11-30', phone: '0928-601-548', bloodType: 'AB型', allergies: '無', height: '166', weight: '54', note: '季節交替鼻塞與輕微喉嚨不適' }
];

const CANDIDATE_POOL = [
  {
    role: '櫃台', name: '林郁婷', phone: '0922-418-730', payType: '月薪', expectedPay: 36000,
    avail: '早午晚皆可／週三晚不克', blockedDays: [3], blockedSessions: [],
    note: '曾任診所櫃檯 2 年，熟悉健保報到與批價收費',
    score: 88, comment: '應對沉穩有禮貌，但每週三無法排班。'
  },
  {
    role: '櫃台', name: '陳思妤', phone: '0935-612-849', payType: '月薪', expectedPay: 35000,
    avail: '早午晚皆可', blockedDays: [], blockedSessions: [],
    note: '服務業背景，擅長安撫等候中的病患情緒',
    score: 84, comment: '親和力高且晚診可配合，排班彈性佳。'
  },
  {
    role: '櫃台', name: '黃冠霖', phone: '0961-209-415', payType: '時薪', expectedPay: 205,
    avail: '晚診可', blockedDays: [], blockedSessions: ['早診', '午診'],
    note: '目前就讀醫務管理相關系所，打字與行政速度快',
    score: 79, comment: '晚診戰力不錯，適合補晚班或尖峰時段。'
  },
  {
    role: '櫃台', name: '周佩璇', phone: '0919-834-502', payType: '月薪', expectedPay: 41000,
    avail: '僅限早午診', blockedDays: [], blockedSessions: ['晚診'],
    note: '有 4 年行政櫃檯經驗，重視流程規矩',
    score: 91, comment: '分數最高但薪資較高且不上晚診，需評估班表需求。'
  },
  {
    role: '櫃台', name: '鄭家豪', phone: '0978-520-196', payType: '時薪', expectedPay: 195,
    avail: '早午皆可', blockedDays: [], blockedSessions: ['晚診'],
    note: '曾於社區藥局打工，對常見藥名有基本認識',
    score: 75, comment: '態度誠懇踏實，適合先從支援班次開始觀察。'
  },
  {
    role: '櫃台', name: '蔡宜蓁', phone: '0953-917-284', payType: '月薪', expectedPay: 36500,
    avail: '早午晚皆可', blockedDays: [], blockedSessions: [],
    note: '細心度高，帳目核對不容易出錯',
    score: 86, comment: '細心可靠且全時段可排，是穩健的櫃台人選。'
  },
  {
    role: '櫃台', name: '洪偉誠', phone: '0982-146-903', payType: '月薪', expectedPay: 34000,
    avail: '早午晚皆可', blockedDays: [], blockedSessions: [],
    note: '轉職投入醫療行政，學習意願強',
    score: 72, comment: '反應不錯但缺乏診所實務，需多一點帶班時間。'
  },
  {
    role: '櫃台', name: '謝雅筑', phone: '0928-773-618', payType: '時薪', expectedPay: 200,
    avail: '午診與晚診可', blockedDays: [], blockedSessions: ['早診'],
    note: '曾任補習班行政，擅長與家長及小朋友溝通',
    score: 82, comment: '很會跟家長溝通，午晚診銜接順暢。'
  },
  {
    role: '護理師', name: '李佳蓉', phone: '0912-654-309', payType: '月薪', expectedPay: 45000,
    avail: '早午晚皆可', blockedDays: [], blockedSessions: [],
    note: '具護理師執照，曾任耳鼻喉科跟診 3 年，熟悉吸鼻涕與蒸氣操作',
    score: 92, comment: '耳鼻喉科跟診經驗豐富，動作俐落且能配合晚診。'
  },
  {
    role: '護理師', name: '王姿婷', phone: '0938-401-775', payType: '月薪', expectedPay: 43000,
    avail: '週四不克', blockedDays: [4], blockedSessions: [],
    note: '具護理師執照，擅長安撫怕看醫生的幼童',
    score: 87, comment: '對小朋友很有耐心，僅週四需避開。'
  },
  {
    role: '護理師', name: '張惠美', phone: '0965-890-124', payType: '時薪', expectedPay: 280,
    avail: '僅限早診', blockedDays: [], blockedSessions: ['午診', '晚診'],
    note: '資深護理師，晨間時段穩定度高',
    score: 85, comment: '早診表現穩定，但無法支援午診與晚診。'
  },
  {
    role: '護理師', name: '劉怡君', phone: '0921-339-861', payType: '月薪', expectedPay: 44000,
    avail: '早午晚皆可', blockedDays: [], blockedSessions: [],
    note: '具護理師執照，曾任家醫科與小兒科門診',
    score: 83, comment: '臨床判斷細膩，能快速掌握病患過敏與用藥狀況。'
  },
  {
    role: '護理師', name: '吳宛諭', phone: '0971-582-437', payType: '時薪', expectedPay: 270,
    avail: '午診與晚診可', blockedDays: [], blockedSessions: ['早診'],
    note: '具護理師執照，配合度高、樂於支援',
    score: 80, comment: '適合補午晚診人力缺口，溝通態度佳。'
  },
  {
    role: '護理師', name: '許雅芬', phone: '0958-214-690', payType: '月薪', expectedPay: 48000,
    avail: '早午晚皆可', blockedDays: [], blockedSessions: [],
    note: '具護理師執照與病房經驗，薪資期望較高',
    score: 89, comment: '專業度高但期望薪資偏高，需考量診所預算。'
  },
  {
    role: '護理師', name: '陳怡伶', phone: '0986-702-511', payType: '月薪', expectedPay: 42000,
    avail: '早午晚皆可', blockedDays: [], blockedSessions: [],
    note: '應屆考取護理師執照，積極細心',
    score: 77, comment: '新人潛力不錯，建議搭配資深人員一起排班。'
  },
  {
    role: '護理師', name: '蘇美玲', phone: '0933-948-120', payType: '時薪', expectedPay: 260,
    avail: '晚診可', blockedDays: [], blockedSessions: ['早診', '午診'],
    note: '曾任診所兼職護理師，熟悉基本衛教',
    score: 78, comment: '晚診可支援，能減輕晚間跟診壓力。'
  },
  {
    role: '藥劑師', name: '葉俊宏', phone: '0915-781-204', payType: '月薪', expectedPay: 68000,
    avail: '早午晚皆可', blockedDays: [], blockedSessions: [],
    note: '具藥師執照，熟悉基層診所處方核對與用藥叮嚀',
    score: 90, comment: '核藥仔細且叮嚀清楚，全時段皆可配合。'
  },
  {
    role: '藥劑師', name: '簡詩涵', phone: '0962-493-817', payType: '時薪', expectedPay: 450,
    avail: '午診與晚診可', blockedDays: [], blockedSessions: ['早診'],
    note: '具藥師執照，曾於健保藥局與診所支援',
    score: 86, comment: '支援彈性高，特別適合午晚診時段。'
  },
  {
    role: '藥劑師', name: '趙柏宇', phone: '0929-115-672', payType: '月薪', expectedPay: 72000,
    avail: '僅限早午診', blockedDays: [], blockedSessions: ['晚診'],
    note: '具藥師執照，擅長慢性病與過敏用藥說明',
    score: 88, comment: '專業度高，但晚診無法排班，需留意晚間人力。'
  },
  {
    role: '藥劑師', name: '盧怡潔', phone: '0975-604-338', payType: '時薪', expectedPay: 430,
    avail: '早診可', blockedDays: [], blockedSessions: ['午診', '晚診'],
    note: '具藥師執照，細心謹慎、準時可靠',
    score: 81, comment: '早診表現穩健，適合固定早班支援。'
  },
  {
    role: '藥劑師', name: '邱建銘', phone: '0951-827-946', payType: '月薪', expectedPay: 66000,
    avail: '週二不克', blockedDays: [2], blockedSessions: [],
    note: '具藥師執照，溝通溫和、樂於解答病患疑問',
    score: 85, comment: '衛教說明清晰，僅週二需避開。'
  },
  {
    role: '藥劑師', name: '鍾佳樺', phone: '0989-306-412', payType: '時薪', expectedPay: 420,
    avail: '早午晚皆可', blockedDays: [], blockedSessions: [],
    note: '具藥師執照，近期希望增加兼職班次',
    score: 79, comment: '時間彈性大，適合用來填補零星班次空缺。'
  },
  {
    role: '藥劑師', name: '曾馨儀', phone: '0936-579-185', payType: '月薪', expectedPay: 67000,
    avail: '早午晚皆可', blockedDays: [], blockedSessions: [],
    note: '具藥師執照，條理分明、藥品盤點確實',
    score: 84, comment: '做事有條理，能把藥局秩序維持得很好。'
  },
  {
    role: '醫師', name: '沈明軒', phone: '0911-238-904', payType: '月薪', expectedPay: 140000,
    avail: '早午晚皆可', blockedDays: [], blockedSessions: [],
    note: '耳鼻喉科專科醫師，擅長鼻過敏、鼻竇炎與耳部診療',
    score: 94, comment: '看診節奏明快且問診仔細，全時段皆可支援。'
  },
  {
    role: '醫師', name: '何婉甄', phone: '0968-741-259', payType: '時薪', expectedPay: 1800,
    avail: '午診與晚診可', blockedDays: [], blockedSessions: ['早診'],
    note: '具耳鼻喉科臨床經驗，對兒童看診與安撫有心得',
    score: 89, comment: '兒童看診親和力強，午晚診表現亮眼。'
  },
  {
    role: '醫師', name: '廖志偉', phone: '0926-508-731', payType: '月薪', expectedPay: 150000,
    avail: '僅限早午診', blockedDays: [], blockedSessions: ['晚診'],
    note: '資深門診醫師，診斷精準但晚間另有安排',
    score: 91, comment: '經驗豐富但晚診無法排班，適合搭早午診。'
  },
  {
    role: '醫師', name: '傅雅琪', phone: '0973-892-614', payType: '時薪', expectedPay: 1750,
    avail: '早診與晚診可', blockedDays: [], blockedSessions: ['午診'],
    note: '細心傾聽病患主訴，衛教說明清楚',
    score: 86, comment: '病患回饋佳，可支援早診與晚診時段。'
  },
  {
    role: '醫師', name: '江承翰', phone: '0956-419-827', payType: '月薪', expectedPay: 135000,
    avail: '週六不克', blockedDays: [6], blockedSessions: [],
    note: '處方開立严谨，重視過敏史與用藥安全',
    score: 87, comment: '用藥安全意識高，僅週六需避開。'
  },
  {
    role: '醫師', name: '彭佳雯', phone: '0984-627-350', payType: '時薪', expectedPay: 1700,
    avail: '晚診可', blockedDays: [], blockedSessions: ['早診', '午診'],
    note: '擅長急性呼吸道感染與喉嚨發炎處置',
    score: 83, comment: '晚診支援度高，能分擔下班後看診人潮。'
  },
  {
    role: '醫師', name: '羅國豪', phone: '0931-952-408', payType: '月薪', expectedPay: 138000,
    avail: '早午晚皆可', blockedDays: [], blockedSessions: [],
    note: '沉穩親切，擅長與各年齡層病患溝通',
    score: 85, comment: '態度溫和穩重，排班配合度良好。'
  }
];
