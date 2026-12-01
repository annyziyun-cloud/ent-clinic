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
const DB_KEY = 'ent_clinic_db_v1';
const DEFAULT_CAPITAL = 300000;
const DEFAULT_NHI_POINTS = 500;
const INITIAL_FATIGUE = 15;
const INITIAL_MOOD = 100;
const DEFAULT_COUPON_COST = 5000;

const DIFFICULTY_LEVELS = {
  hard: { key: 'hard', label: '困難模式', capital: 300000 },
  normal: { key: 'normal', label: '普通模式', capital: 500000 },
  easy: { key: 'easy', label: '簡單模式', capital: 1000000 }
};

function createEmptyRewards() {
  return {
    performanceBonus: false, // 表現獎金（薪資 * 0.05，心情 +10%）
    fiveDayLeave: false,     // 連續五日特休／長假（僅月薪制，心情 +10%、疲勞 -20%）
    specialCoupon: false     // 特殊優惠券（餐食、美容，心情 +10%、疲勞 -15%）
  };
}

function normalizeStaffMember(s) {
  const basePay = Number(s.basePay) || 0;
  const initExp = typeof s.initialExpectedPay === 'number' && s.initialExpectedPay > 0
    ? s.initialExpectedPay
    : (basePay > 0 ? basePay : (s.payType === '時薪' ? 200 : 36000));

  return {
    ...s,
    basePay,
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
      }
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
        }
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
      id: 'bk_' + Date.now(),
      name: bookingData.name.trim(),
      phone: bookingData.phone.trim(),
      date: bookingData.date,
      session: bookingData.session,
      note: bookingData.note ? bookingData.note.trim() : '',
      status: 'booked',
      visitType: null,
      cardNumber: '',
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

  if (r.performanceBonus) {
    rawMoodGain += 10;
  }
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

const MEDICINES = [
  {
    id: 'm1', category: '退燒止痛消炎', name: '退燒止痛錠（Acetaminophen）',
    purpose: '發燒、頭痛、輕微喉嚨痛',
    hint: '最溫和的基礎退燒止痛藥，不傷胃，幾乎所有感冒都適用。',
    defaultTiming: '三餐飯後', note: '退燒止痛用，兩次服用需間隔 4-6 小時。', selfPayPrice: 0
  },
  {
    id: 'm2', category: '退燒止痛消炎', name: '消炎止痛錠（Ibuprofen）',
    purpose: '喉嚨劇烈腫痛、發炎、高燒、痠痛',
    hint: '消炎效果較強；若病患腸胃較弱，建議順便搭配「胃藥」一起開。',
    defaultTiming: '三餐飯後', note: '具消炎效果，請於飯後服用以減少腸胃不適。', selfPayPrice: 0
  },
  {
    id: 'm3', category: '退燒止痛消炎', name: '消腫酵素（Lysozyme）',
    purpose: '喉嚨紅腫、聲音沙啞、輔助化痰',
    hint: '溫和幫助喉嚨黏膜消腫，常用於感冒喉嚨發炎或講話燒聲。',
    defaultTiming: '三餐飯後', note: '幫助黏膜消腫，對蛋類過敏者請留意。', selfPayPrice: 0
  },
  {
    id: 'm4', category: '鼻水與鼻過敏', name: '抗組織胺－速效型（Chlorpheniramine）',
    purpose: '嚴重流鼻水、狂打噴嚏',
    hint: '止鼻水效果很快，但「容易嗜睡」，適合在家休息的病患。',
    defaultTiming: '三餐飯後', note: '可能引起嗜睡，服藥後請避免開車或操作機械。', selfPayPrice: 0
  },
  {
    id: 'm5', category: '鼻水與鼻過敏', name: '抗組織胺－長效型（Cetirizine）',
    purpose: '過敏性鼻炎、流鼻水、鼻子癢',
    hint: '較不易嗜睡且一天吃一次即可，適合白天要上班上課的人。',
    defaultTiming: '睡前一次', note: '長效抗過敏藥，每日一次即可。', selfPayPrice: 0
  },
  {
    id: 'm6', category: '鼻水與鼻過敏', name: '鼻塞緩解錠（Pseudoephedrine）',
    purpose: '嚴重鼻塞、鼻涕倒流',
    hint: '專門通鼻子；少數人吃了會輕微心悸或睡不著。',
    defaultTiming: '三餐飯後', note: '緩解鼻塞，若感到心悸或失眠請告知醫師。', selfPayPrice: 0
  },
  {
    id: 'm7', category: '鼻水與鼻過敏', name: '類固醇鼻噴劑（Fluticasone）',
    purpose: '長期過敏性鼻炎、慢性鼻塞',
    hint: '局部保養用噴劑，需每天規律噴幾天才會明顯見效。',
    defaultTiming: '每日一次', note: '局部保養用，請朝鼻翼外側噴，切勿直噴鼻中膈。', selfPayPrice: 0
  },
  {
    id: 'm8', category: '鼻水與鼻過敏', name: '抗過敏調理錠（Montelukast）',
    purpose: '過敏性鼻炎、氣喘體質、夜間鼻塞',
    hint: '非類固醇的過敏保養藥，常在睡前搭配抗組織胺一起控制過敏。',
    defaultTiming: '睡前一次', note: '非類固醇過敏調理藥，建議睡前固定服用。', selfPayPrice: 0
  },
  {
    id: 'm9', category: '咳嗽與化痰', name: '止咳錠（Dextromethorphan）',
    purpose: '乾咳、喉嚨癢咳、夜咳',
    hint: '專門針對「沒有痰的乾咳」，半夜咳不停時很實用。',
    defaultTiming: '三餐飯後', note: '抑制咳嗽中樞，緩解無痰乾咳。', selfPayPrice: 0
  },
  {
    id: 'm10', category: '咳嗽與化痰', name: '化痰錠（Ambroxol）',
    purpose: '咳嗽有濃痰、喉嚨卡痰',
    hint: '只要病患說「有痰、咳不出來」就可以開這顆。',
    defaultTiming: '三餐飯後', note: '請搭配多喝溫開水，化痰效果更佳。', selfPayPrice: 0
  },
  {
    id: 'm11', category: '咳嗽與化痰', name: '甘草止咳藥水（Brown Mixture）',
    purpose: '綜合止咳、化痰',
    hint: '台灣診所經典黑藥水，同時具備止咳與化痰效果。',
    defaultTiming: '三餐飯後', note: '服用前請先搖勻，每次依刻度倒取。', selfPayPrice: 0
  },
  {
    id: 'm12', category: '耳朵發炎專用', name: '抗生素耳滴劑（Ofloxacin）',
    purpose: '外耳道發炎、耳道流膿、中耳炎',
    hint: '細菌感染引起的耳朵痛或流湯時開立。',
    defaultTiming: '早晚各一次', note: '滴入前先用手心溫熱藥瓶，側躺滴入靜置 5 分鐘。', selfPayPrice: 0
  },
  {
    id: 'm13', category: '耳朵發炎專用', name: '消炎止癢耳滴劑（Dexamethasone）',
    purpose: '耳朵紅腫發癢、輕微外耳炎',
    hint: '耳朵癢到受不了或掏耳朵發炎時使用。',
    defaultTiming: '早晚各一次', note: '治療期間請避免掏耳朵與耳道進水。', selfPayPrice: 0
  },
  {
    id: 'm14', category: '腸胃型感冒', name: '止吐胃腸藥（Domperidone）',
    purpose: '噁心想吐、胃脹氣、消化不良',
    hint: '注意：這顆要在「飯前」吃，壓制想吐感的效果最好。',
    defaultTiming: '三餐飯前', note: '請於飯前 15-30 分鐘服用，緩解噁心感。', selfPayPrice: 0
  },
  {
    id: 'm15', category: '腸胃型感冒', name: '止瀉藥粉（Smecta 舒腹達）',
    purpose: '水瀉、拉肚子、保護腸道黏膜',
    hint: '腸胃炎拉肚子必備，像泥巴一樣吸附腸道病菌。',
    defaultTiming: '必要時服用', note: '泡溫開水攪拌飲用，需與其他藥品間隔 1 小時。', selfPayPrice: 0
  },
  {
    id: 'm16', category: '腸胃型感冒', name: '腸胃止痛錠（Buscopan 補斯可伴）',
    purpose: '肚子絞痛、腸胃痙攣',
    hint: '針對「一陣一陣的肚子絞痛」，一般止痛藥對肚子痛沒效，要開這顆。',
    defaultTiming: '三餐飯後', note: '緩解腹部絞痛，服藥後可能會有輕微口乾。', selfPayPrice: 0
  },
  {
    id: 'm17', category: '抗生素與胃藥', name: '抗生素（Amoxicillin）',
    purpose: '急性扁桃腺炎、中耳炎、細菌性鼻竇炎',
    hint: '確認有「細菌感染（如化膿、黃綠濃涕）」時才開，一般病毒感冒不用開。',
    defaultTiming: '三餐飯後', note: '務必按時將整個療程服完，不可自行停藥。', selfPayPrice: 0
  },
  {
    id: 'm18', category: '抗生素與胃藥', name: '胃藥／制酸劑（Strocain）',
    purpose: '保護胃壁、胃部不適',
    hint: '當處方裡有開「消炎止痛錠」或病患容易胃痛時，順手加開一顆保護胃。',
    defaultTiming: '三餐飯後', note: '保護胃部黏膜，減少消炎藥對胃的刺激。', selfPayPrice: 0
  },
  {
    id: 's1', category: '自費項目', name: '舒緩消炎喉嚨噴劑（自費）',
    purpose: '嚴重喉嚨痛、口腔破皮、局部殺菌',
    hint: '自費 NT$ 250。喉嚨痛到吞口水都困難時推薦加購。',
    defaultTiming: '每日 3-4 次', note: '直接噴於喉嚨不適處，噴完 15 分鐘內先不喝水。', selfPayPrice: 250
  },
  {
    id: 's2', category: '自費項目', name: '通鼻噴劑（自費）',
    purpose: '嚴重鼻塞、晚上睡不著',
    hint: '自費 NT$ 200。噴了立刻通鼻，但提醒病患不可連噴超過 5 天。',
    defaultTiming: '必要時服用', note: '迅速通鼻，不可連續使用超過 5 天以免反彈性鼻塞。', selfPayPrice: 200
  },
  {
    id: 's3', category: '自費項目', name: '洗鼻器組含洗鼻鹽（自費）',
    purpose: '鼻竇炎、鼻涕倒流、過敏日常清潔',
    hint: '自費 NT$ 350。適合長期鼻過敏或濃鼻涕很多的病患。',
    defaultTiming: '早晚各一次', note: '請使用煮沸過的溫開水調配，切勿使用自來水。', selfPayPrice: 350
  },
  {
    id: 's4', category: '自費項目', name: '耳垢軟化滴劑（自費）',
    purpose: '耳垢栓塞、耳朵悶塞感',
    hint: '自費 NT$ 200。耳垢太硬清不出來時，先帶回家滴軟再回診。',
    defaultTiming: '睡前一次', note: '側躺滴入耳道靜置 5 分鐘，數日後回診清耳垢。', selfPayPrice: 200
  },
  {
    id: 's5', category: '自費項目', name: '高劑量維他命 C 發泡錠（自費）',
    purpose: '感冒初期保養、加速體力恢復',
    hint: '自費 NT$ 150。適合想快點好起來的感冒病患。',
    defaultTiming: '每日一次', note: '溶於冷開水或常溫水飲用，切勿直接吞服。', selfPayPrice: 150
  },
  {
    id: 's6', category: '自費項目', name: '醫用電解質補充粉（自費）',
    purpose: '頻繁嘔吐或腹瀉後的脫水預防',
    hint: '自費 NT$ 120。腸胃型感冒拉肚子或嘔吐時，比運動飲料更適合補水。',
    defaultTiming: '必要時服用', note: '溶於冷開水小口慢飲，補充水分與電解質。', selfPayPrice: 120
  }
];

const CANDIDATE_POOL = [
  {
    role: '櫃台', name: '林郁婷', phone: '0922-418-730', payType: '月薪', expectedPay: 36000,
    avail: '早午晚皆可／週三晚不克', note: '曾任診所櫃檯 2 年，熟悉健保報到與批價收費',
    score: 88, comment: '應對沉穩有禮貌，但每週三晚診無法排班。'
  },
  {
    role: '櫃台', name: '陳思妤', phone: '0935-612-849', payType: '月薪', expectedPay: 35000,
    avail: '早午晚皆可', note: '服務業背景，擅長安撫等候中的病患情緒',
    score: 84, comment: '親和力高且晚診可配合，排班彈性佳。'
  },
  {
    role: '櫃台', name: '黃冠霖', phone: '0961-209-415', payType: '時薪', expectedPay: 205,
    avail: '僅限晚診與週末', note: '目前就讀醫務管理相關系所，打字與行政速度快',
    score: 79, comment: '晚診戰力不錯，適合補晚班或尖峰時段。'
  },
  {
    role: '櫃台', name: '周佩璇', phone: '0919-834-502', payType: '月薪', expectedPay: 41000,
    avail: '僅限早午診', note: '有 4 年行政櫃檯經驗，重視流程規矩',
    score: 91, comment: '分數最高但薪資較高且不上晚診，需評估班表需求。'
  },
  {
    role: '櫃台', name: '鄭家豪', phone: '0978-520-196', payType: '時薪', expectedPay: 195,
    avail: '早午皆可／週五晚可', note: '曾於社區藥局打工，對常見藥名有基本認識',
    score: 75, comment: '態度誠懇踏實，適合先從支援班次開始觀察。'
  },
  {
    role: '櫃台', name: '蔡宜蓁', phone: '0953-917-284', payType: '月薪', expectedPay: 36500,
    avail: '早午晚皆可', note: '細心度高，帳目核對不容易出錯',
    score: 86, comment: '細心可靠且全時段可排，是穩健的櫃台人選。'
  },
  {
    role: '櫃台', name: '洪偉誠', phone: '0982-146-903', payType: '月薪', expectedPay: 34000,
    avail: '早午晚皆可', note: '轉職投入醫療行政，學習意願強',
    score: 72, comment: '反應不錯但缺乏診所實務，需多一點帶班時間。'
  },
  {
    role: '櫃台', name: '謝雅筑', phone: '0928-773-618', payType: '時薪', expectedPay: 200,
    avail: '午診與晚診可', note: '曾任補習班行政，擅長與家長及小朋友溝通',
    score: 82, comment: '很會跟家長溝通，午晚診銜接順暢。'
  },
  {
    role: '護理師', name: '李佳蓉', phone: '0912-654-309', payType: '月薪', expectedPay: 45000,
    avail: '早午晚皆可', note: '具護理師執照，曾任耳鼻喉科跟診 3 年，熟悉吸鼻涕與蒸氣操作',
    score: 92, comment: '耳鼻喉科跟診經驗豐富，動作俐落且能配合晚診。'
  },
  {
    role: '護理師', name: '王姿婷', phone: '0938-401-775', payType: '月薪', expectedPay: 43000,
    avail: '早午皆可／週四晚不克', note: '具護理師執照，擅長安撫怕看醫生的幼童',
    score: 87, comment: '對小朋友很有耐心，僅週四晚診需避開。'
  },
  {
    role: '護理師', name: '張惠美', phone: '0965-890-124', payType: '時薪', expectedPay: 280,
    avail: '僅限早診', note: '資深護理師，晨間時段穩定度高',
    score: 85, comment: '早診表現穩定，但無法支援午診與晚診。'
  },
  {
    role: '護理師', name: '劉怡君', phone: '0921-339-861', payType: '月薪', expectedPay: 44000,
    avail: '早午晚皆可', note: '具護理師執照，曾任家醫科與小兒科門診',
    score: 83, comment: '臨床判斷細膩，能快速掌握病患過敏與用藥狀況。'
  },
  {
    role: '護理師', name: '吳宛諭', phone: '0971-582-437', payType: '時薪', expectedPay: 270,
    avail: '午診與晚診可', note: '具護理師執照，配合度高、樂於支援',
    score: 80, comment: '適合補午晚診人力缺口，溝通態度佳。'
  },
  {
    role: '護理師', name: '許雅芬', phone: '0958-214-690', payType: '月薪', expectedPay: 48000,
    avail: '早午皆可', note: '具護理師執照與病房經驗，薪資期望較高',
    score: 89, comment: '專業度高但期望薪資偏高，需考量診所預算。'
  },
  {
    role: '護理師', name: '陳怡伶', phone: '0986-702-511', payType: '月薪', expectedPay: 42000,
    avail: '早午晚皆可', note: '應屆考取護理師執照，積極細心',
    score: 77, comment: '新人潛力不錯，建議搭配資深人員一起排班。'
  },
  {
    role: '護理師', name: '蘇美玲', phone: '0933-948-120', payType: '時薪', expectedPay: 260,
    avail: '晚診可', note: '曾任診所兼職護理師，熟悉基本衛教',
    score: 78, comment: '晚診可支援，能減輕晚間跟診壓力。'
  },
  {
    role: '藥劑師', name: '葉俊宏', phone: '0915-781-204', payType: '月薪', expectedPay: 68000,
    avail: '早午晚皆可', note: '具藥師執照，熟悉基層診所處方核對與用藥叮嚀',
    score: 90, comment: '核藥仔細且叮嚀清楚，全時段皆可配合。'
  },
  {
    role: '藥劑師', name: '簡詩涵', phone: '0962-493-817', payType: '時薪', expectedPay: 450,
    avail: '午診與晚診可', note: '具藥師執照，曾於健保藥局與診所支援',
    score: 86, comment: '支援彈性高，特別適合午晚診時段。'
  },
  {
    role: '藥劑師', name: '趙柏宇', phone: '0929-115-672', payType: '月薪', expectedPay: 72000,
    avail: '僅限早午診', note: '具藥師執照，擅長慢性病與過敏用藥說明',
    score: 88, comment: '專業度高，但晚診無法排班，需留意晚間人力。'
  },
  {
    role: '藥劑師', name: '盧怡潔', phone: '0975-604-338', payType: '時薪', expectedPay: 430,
    avail: '早診可', note: '具藥師執照，細心謹慎、準時可靠',
    score: 81, comment: '早診表現穩健，適合固定早班支援。'
  },
  {
    role: '藥劑師', name: '邱建銘', phone: '0951-827-946', payType: '月薪', expectedPay: 66000,
    avail: '早午晚皆可／週二晚不克', note: '具藥師執照，溝通溫和、樂於解答病患疑問',
    score: 85, comment: '衛教說明清晰，僅週二晚診需避開。'
  },
  {
    role: '藥劑師', name: '鍾佳樺', phone: '0989-306-412', payType: '時薪', expectedPay: 420,
    avail: '早午晚皆可', note: '具藥師執照，近期希望增加兼職班次',
    score: 79, comment: '時間彈性大，適合用來填補零星班次空缺。'
  },
  {
    role: '藥劑師', name: '曾馨儀', phone: '0936-579-185', payType: '月薪', expectedPay: 67000,
    avail: '早午晚皆可', note: '具藥師執照，條理分明、藥品盤點確實',
    score: 84, comment: '做事有條理，能把藥局秩序維持得很好。'
  },
  {
    role: '醫師', name: '沈明軒', phone: '0911-238-904', payType: '月薪', expectedPay: 140000,
    avail: '早午晚皆可', note: '耳鼻喉科專科醫師，擅長鼻過敏、鼻竇炎與耳部診療',
    score: 94, comment: '看診節奏明快且問診仔細，全時段皆可支援。'
  },
  {
    role: '醫師', name: '何婉甄', phone: '0968-741-259', payType: '時薪', expectedPay: 1800,
    avail: '午診與晚診可', note: '具耳鼻喉科臨床經驗，對兒童看診與安撫有心得',
    score: 89, comment: '兒童看診親和力強，午晚診表現亮眼。'
  },
  {
    role: '醫師', name: '廖志偉', phone: '0926-508-731', payType: '月薪', expectedPay: 150000,
    avail: '僅限早午診', note: '資深門診醫師，診斷精準但晚間另有安排',
    score: 91, comment: '經驗豐富但晚診無法排班，適合搭早午診。'
  },
  {
    role: '醫師', name: '傅雅琪', phone: '0973-892-614', payType: '時薪', expectedPay: 1750,
    avail: '早診與晚診可', note: '細心傾聽病患主訴，衛教說明清楚',
    score: 86, comment: '病患回饋佳，可支援早診與晚診時段。'
  },
  {
    role: '醫師', name: '江承翰', phone: '0956-419-827', payType: '月薪', expectedPay: 135000,
    avail: '早午晚皆可／週六午不克', note: '處方開立严谨，重視過敏史與用藥安全',
    score: 87, comment: '用藥安全意識高，僅週六午診需避開。'
  },
  {
    role: '醫師', name: '彭佳雯', phone: '0984-627-350', payType: '時薪', expectedPay: 1700,
    avail: '晚診可', note: '擅長急性呼吸道感染與喉嚨發炎處置',
    score: 83, comment: '晚診支援度高，能分擔下班後看診人潮。'
  },
  {
    role: '醫師', name: '羅國豪', phone: '0931-952-408', payType: '月薪', expectedPay: 138000,
    avail: '早午晚皆可', note: '沉穩親切，擅長與各年齡層病患溝通',
    score: 85, comment: '態度溫和穩重，排班配合度良好。'
  }
];
