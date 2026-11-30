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

const DB = {
  load() {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) {
      return { cards: [], bookings: [] };
    }
    try {
      const data = JSON.parse(raw);
      return {
        cards: Array.isArray(data.cards) ? data.cards : [],
        bookings: Array.isArray(data.bookings) ? data.bookings : []
      };
    } catch {
      return { cards: [], bookings: [] };
    }
  },

  save(data) {
    localStorage.setItem(DB_KEY, JSON.stringify(data));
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
      status: 'booked', // booked(已預約) | waiting(候診中) | consulting(看診中) | pharmacy(待領藥) | done(已完成) | cancelled(已取消)
      queueNumber: null,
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
  }
};

// 自動生成 12 碼模擬健保卡流水號 (格式：0000 1234 5678)
function generateSerialNumber() {
  let digits = '';
  for (let i = 0; i < 12; i++) {
    digits += Math.floor(Math.random() * 10);
  }
  return digits.replace(/(\d{4})(\d{4})(\d{4})/, '$1 $2 $3');
}

// 狀態中文轉換對照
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
