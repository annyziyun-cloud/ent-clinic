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

const DB = {
  createEmptyData() {
    return {
      cards: [],
      bookings: [],
      patients: [],
      finance: {
        initialCapital: DEFAULT_CAPITAL,
        cashBalance: DEFAULT_CAPITAL,
        nhiPointsPerVisit: DEFAULT_NHI_POINTS,
        payrollHistory: []
      },
      hiring: {
        jobs: [],
        applicants: [],
        staff: [],
        leaves: [],
        schedules: {} // 格式: { '2026-12': { confirmed: false, confirmedAt: null, days: { '2026-12-01': { 早診: { 櫃台: [], 護理師: [], 藥劑師: [], 醫師: [] } } } } }
      }
    };
  },

  load() {
    const raw = localStorage.getItem(DB_KEY);
    const empty = this.createEmptyData();
    if (!raw) return empty;

    try {
      const data = JSON.parse(raw);
      return {
        cards: Array.isArray(data.cards) ? data.cards : [],
        bookings: Array.isArray(data.bookings) ? data.bookings : [],
        patients: Array.isArray(data.patients) ? data.patients : [],
        finance: {
          initialCapital: typeof (data.finance && data.finance.initialCapital) === 'number'
            ? data.finance.initialCapital : DEFAULT_CAPITAL,
          cashBalance: typeof (data.finance && data.finance.cashBalance) === 'number'
            ? data.finance.cashBalance : DEFAULT_CAPITAL,
          nhiPointsPerVisit: typeof (data.finance && data.finance.nhiPointsPerVisit) === 'number'
            ? data.finance.nhiPointsPerVisit : DEFAULT_NHI_POINTS,
          payrollHistory: Array.isArray(data.finance && data.finance.payrollHistory)
            ? data.finance.payrollHistory : []
        },
        hiring: {
          jobs: Array.isArray(data.hiring && data.hiring.jobs) ? data.hiring.jobs : [],
          applicants: Array.isArray(data.hiring && data.hiring.applicants) ? data.hiring.applicants : [],
          staff: Array.isArray(data.hiring && data.hiring.staff) ? data.hiring.staff : [],
          leaves: Array.isArray(data.hiring && data.hiring.leaves) ? data.hiring.leaves : [],
          schedules: (data.hiring && typeof data.hiring.schedules === 'object' && data.hiring.schedules !== null)
            ? data.hiring.schedules : {}
        }
      };
    } catch {
      return empty;
    }
  },

  save(data) {
    localStorage.setItem(DB_KEY, JSON.stringify(data));
  },

  // 重置診所（清空看診紀錄、雇用人員、應徵、假單、排班與發薪，並還原起始資金）
  resetClinic(newInitialCapital) {
    const cap = Number(newInitialCapital) > 0 ? Number(newInitialCapital) : DEFAULT_CAPITAL;
    const fresh = this.createEmptyData();
    fresh.finance.initialCapital = cap;
    fresh.finance.cashBalance = cap;
    this.save(fresh);
    return fresh;
  },

  // --- 營運財務 ---
  getFinance() {
    return this.load().finance;
  },

  updateFinance(updates) {
    const data = this.load();
    data.finance = { ...data.finance, ...updates };
    this.save(data);
    return data.finance;
  },

  // --- 數位健保卡 ---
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

  // --- 病患初診檔案 ---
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

  // --- 診所掛號／預約 ---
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
