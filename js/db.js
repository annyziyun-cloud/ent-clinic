// 共用分頁切換功能
function switchTab(tabId, clickedBtn) {
  // 隱藏所有分頁內容
  document.querySelectorAll('.tab-panel').forEach(panel => {
    panel.classList.remove('active');
  });
  // 移除所有按鈕的選取狀態
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.classList.remove('active');
  });

  // 顯示指定分頁並標記按鈕
  const target = document.getElementById(tabId);
  if (target) target.classList.add('active');
  if (clickedBtn) clickedBtn.classList.add('active');
}

// 之後我們會在這裡加入 localStorage 資料庫讀寫與耳鼻喉科藥品庫
