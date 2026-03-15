// public/assets/app.js

// 공용 유틸
async function api(path, opts = {}) {
  const base = '/api' + path;
  const res = await fetch(base, opts);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || res.statusText);
  }
  return res.json();
}

/////////////////////
// 룰렛 페이지 로직 //
/////////////////////
if (location.pathname.endsWith('index.html') || location.pathname === '/' ) {
  const wheel = document.getElementById('wheel');
  const spinBtn = document.getElementById('spinBtn');
  const resultBox = document.getElementById('resultBox');

  const openEditorBtn = document.getElementById('openEditor');
  const editor = document.getElementById('editor');
  const slotListEl = document.getElementById('slotList');
  const addSlotBtn = document.getElementById('addSlot');
  const closeEditorBtn = document.getElementById('closeEditor');
  const savePublicBtn = document.getElementById('savePublic');

  let slots = [];
  let currentRotation = 0; // 누적 회전 각도(도)

  // 디바운스 유틸 (함수 호출을 지연)
  function debounce(fn, wait) {
    let t;
    return function(...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), wait);
    };
  }

  // 자동 저장 상태 표시
  function showSaveStatus(text, isError = false) {
    resultBox.textContent = text;
    if (isError) resultBox.style.color = '#c00';
    else resultBox.style.color = '#111';
  }

  // 서버에 공개 저장 호출
  async function saveSlotsToServer() {
    try {
      showSaveStatus('저장 중...');
      await fetch('/api/slots/public', {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({ slots })
      });
      showSaveStatus('저장 완료');
      setTimeout(() => { resultBox.textContent = ''; resultBox.style.color = '#111'; }, 1200);
    } catch (e) {
      showSaveStatus('저장 실패: ' + (e.message || e), true);
    }
  }

  // 디바운스된 자동 저장 (입력 중 과도한 요청 방지)
  const autoSaveDebounced = debounce(saveSlotsToServer, 500);

  async function loadSlotsAndRender() {
    const data = await api('/slots');
    slots = data.slots;
    renderWheelConic();
    renderEditorList();
  }

  function renderWheelConic() {
    const n = slots.length;
    if (n < 2) {
      wheel.innerHTML = '<div style="padding:20px">칸을 2개 이상 설정하세요.</div>';
      return;
    }
    const colors = [];
    for (let i=0;i<n;i++){
      colors.push(`hsl(${Math.round(i*360/n)},65%,50%)`);
    }
    const stops = colors.map((c,i)=>`${c} ${Math.round(i*100/n)}% ${Math.round((i+1)*100/n)}%`).join(', ');
    wheel.style.background = `conic-gradient(${stops})`;
    wheel.style.position = 'relative';
    wheel.innerHTML = '';

    const sectorAngle = 360 / n;
    for (let i=0;i<n;i++){
      const angle = i * sectorAngle + sectorAngle/2;
      const label = document.createElement('div');
      label.className = 'wheel-label';
      label.textContent = slots[i];
      label.style.position = 'absolute';
      label.style.left = '50%';
      label.style.top = '50%';
      label.style.transform = `rotate(${angle}deg) translate(0, -170px) rotate(${-angle}deg)`;
      label.style.transformOrigin = 'center';
      wheel.appendChild(label);
    }

    wheel.style.transition = 'none';
    wheel.style.transform = `rotate(${currentRotation}deg)`;
  }

  // spin: 항상 앞으로(증가하는 각도)만 사용하도록 currentRotation 누적
  function spinToIndex(targetIndex) {
    const n = slots.length;
    const sectorAngle = 360 / n;

    // 많이 빠르게 도는 설정: extraRotations 12~30 (빠르게 많이 돔)
    const extraRotations = Math.floor(Math.random() * 19) + 12; // 12..30
    // 작은 jitter로 자연스러움
    const jitter = (Math.random() - 0.5) * (sectorAngle * 0.25);
    const targetCenterAngle = targetIndex * sectorAngle + sectorAngle/2;

    const currentMod = ((currentRotation % 360) + 360) % 360;
    let alignDelta = (360 - targetCenterAngle) - currentMod;
    if (alignDelta <= 0) alignDelta += 360;
    const finalAngle = currentRotation + extraRotations * 360 + alignDelta + jitter;

    // duration을 회전수에 비례시켜 빠르게 많이 도는 느낌 유지
    const duration = Math.max(900, 900 + Math.floor(extraRotations * 120));
    wheel.style.transition = `transform ${duration}ms cubic-bezier(.08,.82,.17,1)`;
    wheel.style.transform = `rotate(${finalAngle}deg)`;

    currentRotation = finalAngle;

    return new Promise(resolve => setTimeout(resolve, duration + 60));
  }

  spinBtn.addEventListener('click', async () => {
    spinBtn.disabled = true;
    resultBox.textContent = '돌리는 중...';
    try {
      const res = await api('/result');
      const idx = res.index;
      await spinToIndex(idx);
      resultBox.textContent = `결과: ${slots[idx]} (인덱스 ${idx})`;
    } catch (e) {
      resultBox.textContent = '오류: ' + e.message;
    } finally {
      spinBtn.disabled = false;
    }
  });

  // ---------------- 사용자 편집 UI ----------------
  function renderEditorList() {
    slotListEl.innerHTML = '';
    slots.forEach((s, i) => {
      const row = document.createElement('div');
      row.className = 'slot-row';
      row.innerHTML = `
        <div style="width:40px">[${i}]</div>
        <input data-i="${i}" value="${escapeHtml(s)}">
        <button data-action="del" data-i="${i}">삭제</button>
      `;
      slotListEl.appendChild(row);
    });

    // 입력 변경 시 자동 저장 (디바운스)
    slotListEl.querySelectorAll('input').forEach(inp => {
      inp.addEventListener('input', (e) => {
        const i = Number(e.target.dataset.i);
        slots[i] = e.target.value;
        renderWheelConic();
        autoSaveDebounced(); // 자동 저장 호출
      });
    });

    // 삭제 시 즉시 저장
    slotListEl.querySelectorAll('button[data-action="del"]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const i = Number(e.target.dataset.i);
        slots.splice(i,1);
        renderEditorList();
        renderWheelConic();
        // 삭제는 즉시 서버 저장
        saveSlotsToServer();
      });
    });
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function(m){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[m]; });
  }

  openEditorBtn.addEventListener('click', () => {
    editor.style.display = 'block';
  });
  closeEditorBtn.addEventListener('click', () => {
    editor.style.display = 'none';
  });
  addSlotBtn.addEventListener('click', () => {
    slots.push('새 칸');
    renderEditorList();
    renderWheelConic();
    // 추가 시 즉시 저장
    saveSlotsToServer();
  });

  // 기존의 수동 저장 버튼은 유지하되, 자동 저장이 기본 동작이므로 보조용
  savePublicBtn.addEventListener('click', async () => {
    try {
      await saveSlotsToServer();
      alert('서버에 저장되었습니다 (공개 변경).');
    } catch (e) {
      alert('저장 실패: ' + e.message);
    }
  });

  // 초기 로드
  loadSlotsAndRender();
}

/* ---------- 관리자 페이지 로직 (변경 없음) ---------- */
if (location.pathname.endsWith('admin.html')) {
  const slotList = document.getElementById('slotList');
  const loadBtn = document.getElementById('loadBtn');
  const saveBtn = document.getElementById('saveBtn');
  const addBtn = document.getElementById('addBtn');
  const tokenInput = document.getElementById('token');
  const forceIndexInput = document.getElementById('forceIndex');
  const setForceBtn = document.getElementById('setForce');
  const clearForceBtn = document.getElementById('clearForce');
  const msgEl = document.getElementById('msg');
  const errEl = document.getElementById('err');

  let slots = [];

  function renderSlots() {
    slotList.innerHTML = '';
    slots.forEach((s, i) => {
      const row = document.createElement('div');
      row.className = 'slot-row';
      row.innerHTML = `
        <div style="width:48px">[${i}]</div>
        <input data-i="${i}" value="${escapeHtml(s)}">
        <button data-action="del" data-i="${i}">삭제</button>
      `;
      slotList.appendChild(row);
    });
    slotList.querySelectorAll('input').forEach(inp => {
      inp.addEventListener('input', (e) => {
        const i = Number(e.target.dataset.i);
        slots[i] = e.target.value;
      });
    });
    slotList.querySelectorAll('button[data-action="del"]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const i = Number(e.target.dataset.i);
        slots.splice(i,1);
        renderSlots();
      });
    });
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function(m){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[m]; });
  }

  async function load() {
    clearMessages();
    try {
      const data = await api('/slots');
      slots = data.slots.slice();
      renderSlots();
      if (data.forcedResult) {
        forceIndexInput.value = data.forcedResult.index;
      } else {
        forceIndexInput.value = '';
      }
      showMsg('불러오기 완료');
    } catch (e) {
      showErr('불러오기 실패: ' + e.message);
    }
  }

  addBtn.addEventListener('click', () => {
    slots.push('새 칸');
    renderSlots();
  });

  saveBtn.addEventListener('click', async () => {
    clearMessages();
    const token = tokenInput.value.trim() || localStorage.getItem('adminToken') || '';
    if (!token) return showErr('토큰 입력하세요');
    try {
      const res = await fetch('/api/slots', {
        method: 'POST',
        headers: {'Content-Type':'application/json','x-admin-token': token},
        body: JSON.stringify({ slots })
      });
      if (!res.ok) throw new Error(await res.text());
      localStorage.setItem('adminToken', token);
      showMsg('저장 완료');
    } catch (e) {
      showErr('저장 실패: ' + e.message);
    }
  });

  setForceBtn.addEventListener('click', async () => {
    clearMessages();
    const token = tokenInput.value.trim() || localStorage.getItem('adminToken') || '';
    if (!token) return showErr('토큰 입력하세요');
    const raw = forceIndexInput.value;
    const idx = raw === '' ? null : Number(raw);
    if (idx !== null && (isNaN(idx) || idx < 0 || idx >= slots.length)) return showErr('인덱스 범위 오류');
    try {
      const res = await fetch('/api/force', {
        method: 'POST',
        headers: {'Content-Type':'application/json','x-admin-token': token},
        body: JSON.stringify({ index: idx })
      });
      if (!res.ok) throw new Error(await res.text());
      showMsg('강제 지정 완료');
    } catch (e) {
      showErr('강제 지정 실패: ' + e.message);
    }
  });

  clearForceBtn.addEventListener('click', async () => {
    clearMessages();
    const token = tokenInput.value.trim() || localStorage.getItem('adminToken') || '';
    if (!token) return showErr('토큰 입력하세요');
    try {
      const res = await fetch('/api/force', {
        method: 'POST',
        headers: {'Content-Type':'application/json','x-admin-token': token},
        body: JSON.stringify({ index: null })
      });
      if (!res.ok) throw new Error(await res.text());
      forceIndexInput.value = '';
      showMsg('해제 완료');
    } catch (e) {
      showErr('해제 실패: ' + e.message);
    }
  });

  document.getElementById('saveToken').addEventListener('click', () => {
    const t = tokenInput.value.trim();
    if (!t) return showErr('토큰을 입력하세요');
    localStorage.setItem('adminToken', t);
    showMsg('토큰 저장 완료 (로컬)');
  });

  function showMsg(s){ msgEl.textContent = s; errEl.textContent = ''; }
  function showErr(s){ errEl.textContent = s; msgEl.textContent = ''; }
  function clearMessages(){ msgEl.textContent = ''; errEl.textContent = ''; }

  loadBtn.addEventListener('click', load);
  load();
}