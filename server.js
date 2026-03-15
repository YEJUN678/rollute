const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const DATA_FILE = path.join(__dirname, 'data.json');
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'changeme123';

// 초기 데이터 생성
if (!fs.existsSync(DATA_FILE)) {
  const init = {
    slots: ["A","B","C","D","E","F","G","H"],
    forcedResult: null,
    lastUpdated: Date.now()
  };
  fs.writeFileSync(DATA_FILE, JSON.stringify(init, null, 2));
}

function readData() {
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}
function writeData(d) {
  d.lastUpdated = Date.now();
  fs.writeFileSync(DATA_FILE, JSON.stringify(d, null, 2));
}

// 슬롯 목록 조회
app.get('/api/slots', (req, res) => {
  const d = readData();
  res.json({ slots: d.slots, forcedResult: d.forcedResult });
});

// 슬롯 전체 교체 (관리자)
app.post('/api/slots', (req, res) => {
  const token = req.headers['x-admin-token'];
  if (token !== ADMIN_TOKEN) return res.status(401).json({ error: 'Unauthorized' });
  const { slots } = req.body;
  if (!Array.isArray(slots) || slots.length < 2) return res.status(400).json({ error: 'slots must be array length >=2' });
  const d = readData();
  d.slots = slots;
  writeData(d);
  res.json({ ok: true });
});

// 슬롯 업데이트 편의 API (관리자)
app.post('/api/slots/update', (req, res) => {
  const token = req.headers['x-admin-token'];
  if (token !== ADMIN_TOKEN) return res.status(401).json({ error: 'Unauthorized' });
  const { slots } = req.body;
  const d = readData();
  d.slots = slots;
  writeData(d);
  res.json({ ok: true, slots: d.slots });
});

// **공개용**: 사용자도 슬롯을 변경할 수 있는 엔드포인트 (데모 전용, 보안 주의)
app.post('/api/slots/public', (req, res) => {
  const { slots } = req.body;
  if (!Array.isArray(slots) || slots.length < 2) return res.status(400).json({ error: 'slots must be array length >=2' });
  const d = readData();
  d.slots = slots;
  writeData(d);
  res.json({ ok: true, slots: d.slots });
});

// 강제 결과 지정 (관리자)
app.post('/api/force', (req, res) => {
  const token = req.headers['x-admin-token'];
  if (token !== ADMIN_TOKEN) return res.status(401).json({ error: 'Unauthorized' });
  const { index } = req.body;
  const d = readData();
  if (index === null || index === undefined) {
    d.forcedResult = null;
  } else {
    if (typeof index !== 'number' || index < 0 || index >= d.slots.length) {
      return res.status(400).json({ error: 'invalid index' });
    }
    d.forcedResult = { index, setAt: Date.now() };
  }
  writeData(d);
  res.json({ ok: true, forcedResult: d.forcedResult });
});

// 룰렛이 결과 요청할 때
app.get('/api/result', (req, res) => {
  const d = readData();
  if (d.forcedResult && typeof d.forcedResult.index === 'number') {
    return res.json({ forced: true, index: d.forcedResult.index, label: d.slots[d.forcedResult.index] });
  }
  const idx = Math.floor(Math.random() * d.slots.length);
  res.json({ forced: false, index: idx, label: d.slots[idx] });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server listening on port ${PORT}`));