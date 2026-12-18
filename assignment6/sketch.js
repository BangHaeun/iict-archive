const UI = 1.5;                 // 바탕화면/작업표시줄 크기 배율
const TASKBAR_H = 40 * UI;
const CELL_W = 84 * UI;
const CELL_H = 96 * UI;
const DESKTOP_BG = [0, 99, 177];
 
const KNOCK_GAP = 400;          // Q 두 번 사이 최대 간격(ms)
const ASK_TIMEOUT = 10000;      // ? 상태에서 무반응이면 퇴장(ms)
 
// 아이콘 이미지를 직접 쓰고 싶으면 preload()에서 넣으면 됨 (없으면 도형으로 그림)
// 예) ICON_IMAGES.folder = loadImage('folder.png');
const ICON_IMAGES = {};
 
const DESKTOP_ITEMS = [
  { id: 'pc',        label: '내 PC',            kind: 'pc' },
  { id: 'trash',     label: '휴지통',            kind: 'trash' },
  { id: 'assign',    label: '과제',              kind: 'folder' },
  { id: 'lecture',   label: '강의자료',          kind: 'folder' },
  { id: 'ref',       label: '참고자료',          kind: 'folder' },
  { id: 'newfolder', label: '새 폴더 (3)',       kind: 'folder' },
  { id: 'temp',      label: '임시.txt',          kind: 'txt' },
  { id: 'final',     label: '최종_진짜최종.hwp', kind: 'hwp' },
  { id: 'shot',      label: '스크린샷(12).png',  kind: 'png' },
  { id: 'memo',      label: '메모.txt',          kind: 'txt' },
];
 
const TASKBAR_ITEMS = [
  { id: 'start',    kind: 'start' },
  { id: 'search',   kind: 'search' },
  { id: 'explorer', kind: 'folder',  active: true },
  { id: 'mail',     kind: 'mail' },
  { id: 'browser',  kind: 'browser', active: true },
];
 
let desktop, taskbar, fairy, inputBox;
let resultWin = null;
let lastQ = 0;
let packets = [];   // 브라우저와 주고받는 빛 알갱이
let effects = [];   // 짧은 효과 (X 폭발, 반짝임 등)
 
// ============================================================
//  p5 기본 함수
// ============================================================
function setup() {
  createCanvas(windowWidth, windowHeight);
  textFont('sans-serif');
  desktop = new Desktop();
  taskbar = new Taskbar();
  setupInput();
  fairy = new Fairy();
}
 
function draw() {
  background(...DESKTOP_BG);
  desktop.draw();
  taskbar.draw();
  fairy.drawVisited();
  fairy.drawTargetEffect();
  fairy.drawPopup();
 
  for (const p of packets) { p.update(); p.draw(); }
  packets = packets.filter(p => !p.done);
  drawEffects();
 
  if (resultWin) resultWin.draw();
 
  fairy.update();
  fairy.drawTrail();
  fairy.drawBody();
  fairy.drawEmote();
 
  if (fairy.state === 'LISTEN') positionInput();
}
 
function keyPressed() {
  if (document.activeElement === inputBox.elt) return; // 입력 중엔 무시
 
  // keyCode 81 = Q 키 (한글 입력 상태에서 'ㅂ'이 눌려도 동작)
  if (keyCode === 81) {
    if (millis() - lastQ < KNOCK_GAP) { onKnock(); lastQ = 0; }
    else lastQ = millis();
  } else if (keyCode === ENTER) {
    if (fairy.state === 'ASK') fairy.setState('LISTEN');
    else if (fairy.state === 'DONE') fairy.setState('EXIT');
  }
}
 
function mousePressed() {
  if (fairy.state === 'ASK' && dist(mouseX, mouseY, fairy.pos.x, fairy.pos.y) < 40) {
    fairy.setState('LISTEN');
  } else if (fairy.state === 'DONE' && resultWin && resultWin.hitButton(mouseX, mouseY)) {
    fairy.setState('EXIT');
  }
}
 
function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  desktop.layout();
}
 
// ============================================================
//  사용자 이벤트
// ============================================================
function onKnock() {
  if (fairy.state === 'HIDDEN') fairy.setState('ENTER');
  else if (fairy.state === 'DONE') fairy.setState('ASK');
  // 그 외 상태(작업 중 등)에서는 무시
}
 
function setupInput() {
  inputBox = createInput('');
  inputBox.attribute('placeholder', '요정에게 부탁하기… (Enter)');
  inputBox.style('width', '320px');
  inputBox.style('padding', '10px 14px');
  inputBox.style('font-size', '16px');
  inputBox.style('border', '2px solid #ff8cc3');
  inputBox.style('border-radius', '20px');
  inputBox.style('outline', 'none');
  inputBox.style('box-shadow', '0 4px 14px rgba(0,0,0,0.25)');
  inputBox.hide();
 
  inputBox.elt.addEventListener('keydown', e => {
    if (e.isComposing) return;            // 한글 조합 중 Enter 중복 방지
    if (e.key === 'Enter') { e.preventDefault(); submitInput(); }
    else if (e.key === 'Escape') fairy.setState('ASK');
  });
}
 
function showInput() {
  inputBox.value('');
  inputBox.show();
  positionInput();
  inputBox.elt.focus();
}
 
function hideInput() {
  if (!inputBox) return;
  inputBox.hide();
  inputBox.elt.blur();
}
 
function positionInput() {
  const w = 350;
  const x = constrain(fairy.home.x - w / 2, 10, width - w - 10);
  const y = constrain(fairy.home.y + 50, 10, height - TASKBAR_H - 60);
  inputBox.position(x, y);
}
 
function submitInput() {
  const text = inputBox.value().trim();
  if (!text) { fairy.setState('ASK'); return; }
  desktop.reset();                       // 바탕화면을 원래대로 돌린 뒤 plan 생성
  fairy.startPlan(makePlan(classify(text)));
}
 
// 폴더 창에 보여줄 내용
const FOLDER_CONTENTS = {
  assign:  ['과제안내.pdf', '제출양식.hwp', '채점기준.txt'],
  lecture: ['1주차.pdf', '2주차.pdf', '3주차.pdf'],
  ref:     ['논문.pdf', '블로그 메모.txt', '예제.png'],
};
 
// ============================================================
//  키워드 분류 & 시나리오 plan
//  plan 한 단계 = [상태, 데이터]
// ============================================================
const KEYWORDS = { '과제': 1, '뉴스': 2, '바탕화면': 3 };
 
function classify(text) {
  const t = text.replace(/\s/g, '');
  for (const k in KEYWORDS) if (t.includes(k)) return KEYWORDS[k];
  return 'fallback';
}
 
function makePlan(id) {
  switch (id) {
    case 1: // 과제: 여러 폴더를 오가며 추론
      return [
        ['THINK',     { dur: 1500 }],
        ['OPERATING', { action: 'open',   target: 'assign' }],
        ['OPERATING', { action: 'read',   target: 'assign',  doc: '과제안내.pdf', dur: 1600 }],
        ['OPERATING', { action: 'open',   target: 'lecture' }],
        ['OPERATING', { action: 'read',   target: 'lecture', doc: '3주차.pdf',   dur: 1600 }],
        ['OPERATING', { action: 'read',   target: 'assign',  doc: '과제안내.pdf', dur: 1200 }],
        ['OPERATING', { action: 'open',   target: 'ref' }],
        ['OPERATING', { action: 'read',   target: 'ref',     doc: '논문.pdf',     dur: 1600 }],
        ['OPERATING', { action: 'read',   target: 'lecture', doc: '3주차.pdf',   dur: 1200 }],
        ['THINK',     { dur: 1500 }],
        ['OPERATING', { action: 'create', target: 'draft', label: '과제_초안.docx', kind: 'docx', dur: 1400 }],
        ['DONE',      { msg: '자료들을 오가며 과제 초안을 만들었어요!' }],
      ];
 
    case 2: // 뉴스: 작업표시줄 브라우저와 주고받기 (첫 시도 실패)
      return [
        ['THINK',     { dur: 1200 }],
        ['OPERATING', { action: 'exchange', target: 'browser', fail: true, dur: 1800 }],
        ['THINK',     { dur: 1200 }],
        ['OPERATING', { action: 'exchange', target: 'browser', dur: 2500 }],
        ['DONE',      { msg: '오늘의 주요 뉴스를 모아 왔어요!' }],
      ];
 
    case 3: { // 바탕화면: 점점 빨라지다가 전부 삭제
      const junk = ['newfolder', 'temp', 'final'];
      const rest = desktop.icons
        .map(ic => ic.id)
        .filter(id => id !== 'trash' && !junk.includes(id));
      return [
        ['THINK',     { dur: 1500 }],
        ['OPERATING', { action: 'hesitate', target: 'memo' }],
        ['OPERATING', { action: 'delete', target: 'newfolder', speed: 0.6 }],
        ['OPERATING', { action: 'delete', target: 'temp',      speed: 1 }],
        ['OPERATING', { action: 'delete', target: 'final',     speed: 1.6 }],
        ['THINK',     { dur: 1800 }],
        ...rest.map(id => ['OPERATING', { action: 'delete', target: id, speed: 3 }]),
        ['DONE',      { msg: '바탕화면을 100% 깨끗하게 정리했어요! ✨' }],
      ];
    }
 
    default: // 키워드 없음
      return [
        ['THINK', { dur: 2000 }],
        ['DONE',  { msg: '음… 잘 모르겠어요 🥲' }],
      ];
  }
}
 
// 대상 id → 화면 영역 (바탕화면 아이콘 또는 작업표시줄 칸)
function targetRect(id) {
  const ic = desktop.get(id);
  if (ic) return { x: ic.x, y: ic.y, w: CELL_W, h: CELL_H };
  const p = taskbar.pos(id);
  return { x: p.x - taskbar.slotW / 2, y: height - TASKBAR_H, w: taskbar.slotW, h: TASKBAR_H };
}
 
// 요정이 대상 옆에 떠 있을 위치
function approachPoint(id) {
  const ic = desktop.get(id);
  if (ic) return ic.center.add(CELL_W * 0.35, -CELL_H * 0.15);
  return taskbar.pos(id).add(0, -70);
}
 
// 폴더/문서 창 위치 (아이콘 오른쪽, 공간이 없으면 왼쪽)
function popupRect(id) {
  const ic = desktop.get(id);
  const w = 220, h = 150;
  let x = ic.ox + CELL_W + 6;
  if (x + w > width - 10) x = ic.ox - w - 6;
  const y = constrain(ic.oy, 8, height - TASKBAR_H - h - 8);
  return { x, y, w, h };
}
 
function isCarryAction(action) {
  return action === 'delete' || action === 'hesitate';
}
 
function randomOffscreen() {
  return random() < 0.5
    ? createVector(width + 80, random(height * 0.15, height * 0.55))  // 오른쪽 밖
    : createVector(random(width * 0.35, width * 0.9), -80);           // 위쪽 밖
}
 
// ============================================================
//  요정 (FSM)
//  HIDDEN → ENTER → ASK → LISTEN → [THINK / OPERATING / ERROR …] → DONE → EXIT → HIDDEN
// ============================================================
class Fairy {
  constructor() {
    this.home = createVector(-200, -200);  // 둥실거림의 중심점 (이동은 이 점을 옮김)
    this.pos = this.home.copy();           // 실제로 그려지는 위치
    this.trail = [];
    this.lastSpawn = this.pos.copy();
    this.t = random(1000);
    this.plan = [];
    this.visited = [];   // 과제 시나리오에서 들른 곳
    this.popup = null;   // 폴더/문서 창
    this.setState('HIDDEN');
  }
 
  get visible() {
    return this.state !== 'HIDDEN';
  }
 
  // 상태 전환은 반드시 여기서만 (진입 액션 + 타이머 리셋)
  setState(s, data = {}) {
    this.state = s;
    this.data = data;
    this.t0 = millis();
    if (s !== 'LISTEN') hideInput();
 
    switch (s) {
      case 'HIDDEN':
        this.home.set(-200, -200);
        this.plan = [];
        this.visited = [];
        this.popup = null;
        break;
 
      case 'ENTER': {
        const p = randomOffscreen();
        this.home.set(p);
        this.lastSpawn = p.copy();
        this.target = createVector(width * 0.62, height * 0.42);
        break;
      }
 
      case 'ASK':
        resultWin = null;
        break;
 
      case 'LISTEN':
        showInput();
        break;
 
      case 'OPERATING':
        this.sub = 'APPROACH';
        this.subT0 = millis();
        // create: 새 파일 아이콘을 보이지 않는 상태로 먼저 만들어 둠
        if (data.action === 'create' && !desktop.get(data.target)) {
          desktop.addIcon({ id: data.target, label: data.label, kind: data.kind || 'docx' });
        }
        this.icon = desktop.get(data.target) || null;
        if (isCarryAction(data.action)) {
          this.target = this.icon.homeCenter.add(0, -48);     // 아이콘 바로 위로 (잡기 위해)
        } else if (data.action === 'read') {
          const r = popupRect(data.target);
          this.target = createVector(r.x + 24, r.y + 44);     // 문서 창 앞에서 읽기
        } else {
          this.target = approachPoint(data.target);
        }
        break;
 
      case 'ERROR':
        this.bounceTo = this.home.copy().add(random(-40, 40), -80); // 튕겨 나감
        break;
 
      case 'DONE':
        resultWin = new ResultWindow(data.msg);
        break;
 
      case 'EXIT':
        resultWin = null;
        this.target = randomOffscreen();
        break;
    }
  }
 
  elapsed() {
    return millis() - this.t0;
  }
 
  // 목표까지 부드럽게 이동, 도착하면 true
  moveTo(target, ease = 0.05) {
    this.home.lerp(target, ease);
    return p5.Vector.dist(this.home, target) < 4;
  }
 
  startPlan(plan) {
    this.visited = [];
    this.plan = plan.slice();
    this.nextStep();
  }
 
  nextStep() {
    const step = this.plan.shift();
    if (!step) { this.setState('EXIT'); return; }
    const [state, data] = step;
    this.setState(state, data);
  }
 
  update() {
    this.t += deltaTime / 1000;
 
    // ----- 시간/도착에 의한 전이 -----
    switch (this.state) {
      case 'ENTER':
        if (this.moveTo(this.target, 0.045)) this.setState('ASK');
        break;
      case 'ASK':
        if (this.elapsed() > ASK_TIMEOUT) this.setState('EXIT');
        break;
      case 'THINK':
        if (this.elapsed() > this.data.dur) this.nextStep();
        break;
      case 'OPERATING':
        this.updateOperating();
        break;
      case 'ERROR':
        this.moveTo(this.bounceTo, 0.15);
        if (this.elapsed() > 1600) this.nextStep();
        break;
      case 'EXIT':
        if (this.moveTo(this.target, 0.04)) this.setState('HIDDEN');
        break;
    }
 
    // ----- 기본 둥실거림 (+ ERROR일 땐 덜덜) -----
    let bob = sin(this.t * 2.2) * 12;
    let sway = sin(this.t * 1.1) * 6;
    if (this.state === 'ERROR') { bob += random(-4, 4); sway += random(-4, 4); }
 
    // action별 몸짓 (PERFORM 중에만)
    if (this.state === 'OPERATING' && this.sub === 'PERFORM') {
      const se = millis() - this.subT0;
      const a = this.data.action;
      if (a === 'open')     bob += abs(sin(se * 0.012)) * 12;    // 톡톡 두드림
      if (a === 'read')     sway += sin(se * 0.005) * 14;        // 좌우로 훑어 읽기
      if (a === 'create')   bob -= abs(sin(se * 0.01)) * 10;     // 통통 튀며 만들기
      if (a === 'exchange') bob += sin(se * 0.02) * 4;
    }
    this.pos.set(this.home.x + sway, this.home.y + bob);
 
    // ----- 흔적 -----
    if (this.visible) {
      if (p5.Vector.dist(this.pos, this.lastSpawn) > 9) {
        this.spawnDot();
        this.lastSpawn = this.pos.copy();
      } else if (random() < 0.03) {
        this.spawnDot();
      }
    }
    for (const d of this.trail) { d.life -= d.decay; d.y += d.vy; }
    this.trail = this.trail.filter(d => d.life > 0);
  }
 
  // OPERATING 하위 상태: APPROACH → PERFORM → FINISH
  // open / read / create / exchange 는 여기서, delete / hesitate 는 updateCarry에서
  updateOperating() {
    const speed = this.data.speed || 1;
    const dur = (this.data.dur || 1200) / speed;
    const se = millis() - this.subT0;
 
    if (isCarryAction(this.data.action)) {
      this.updateCarry(this.data.action, speed, se);
      return;
    }
 
    switch (this.sub) {
      case 'APPROACH':
        if (this.moveTo(this.target, 0.05 * speed)) {
          this.sub = 'PERFORM';
          this.subT0 = millis();
          this.onPerformStart();
        }
        break;
      case 'PERFORM':
        if (this.data.action === 'exchange') this.exchangeTick(se, dur);
        else if (this.data.fail && se > dur * 0.6) { this.setState('ERROR'); return; }
        if (this.state === 'OPERATING' && se > dur) { this.sub = 'FINISH'; this.subT0 = millis(); }
        break;
      case 'FINISH':
        if (se > 350 / speed) this.nextStep();
        break;
    }
  }
 
  onPerformStart() {
    const a = this.data.action;
    const ic = desktop.get(this.data.target);
 
    // 들른 곳 기록 → 점선으로 이어서 표시
    if (ic && (a === 'open' || a === 'read' || a === 'create')) this.visited.push(ic.homeCenter);
 
    if (a === 'open' || a === 'read') {
      this.popup = {
        type: a,
        target: this.data.target,
        title: a === 'open' ? ic.label : this.data.doc,
        t0: millis(),
        dur: this.data.dur || 1200,
      };
    }
 
    if (a === 'create') {
      ic.growT = millis();                              // 새 파일이 톡 튀어나옴
      effects.push({ kind: 'burst', x: ic.homeCenter.x, y: ic.homeCenter.y, t0: millis() });
    }
 
    if (a === 'exchange') this.nextPacketAt = 0;
  }
 
  // 브라우저와 패킷 주고받기
  exchangeTick(se, dur) {
    if (se < this.nextPacketAt || se > dur - 600) return;
    this.nextPacketAt = se + 320;
 
    const bp = taskbar.pos(this.data.target).add(0, -6);
    const fail = this.data.fail;
    packets.push(new Packet(this.pos, bp, [255, 120, 200], () => {   // 요청: 분홍
      if (this.state !== 'OPERATING') return;
      if (fail) {
        effects.push({ kind: 'x', x: bp.x, y: bp.y - 10, t0: millis() });
        taskbar.shakeT = millis();
        this.setState('ERROR');
      } else {
        taskbar.bounceT = millis();
        packets.push(new Packet(bp, this.pos, [120, 200, 255], () => { // 응답: 하늘색
          effects.push({ kind: 'spark', x: this.pos.x, y: this.pos.y, t0: millis() });
        }));
      }
    }));
  }
 
  // 들른 곳들을 잇는 움직이는 점선 (과제 시나리오)
  drawVisited() {
    if (!this.visited.length || !this.visible) return;
    const pts = [...this.visited];
    if (this.state === 'OPERATING' || this.state === 'THINK') pts.push(this.pos.copy());
    push();
    drawingContext.setLineDash([6, 9]);
    drawingContext.lineDashOffset = -millis() * 0.03;
    noFill();
    stroke(255, 140, 205, 180);
    strokeWeight(2.5);
    beginShape();
    for (const p of pts) vertex(p.x, p.y);
    endShape();
    drawingContext.setLineDash([]);
    noStroke();
    fill(255, 140, 205, 220);
    for (const p of this.visited) circle(p.x, p.y, 9);
    pop();
  }
 
  // 폴더 창 / 문서 창 (open, read)
  drawPopup() {
    const p = this.popup;
    if (!p) return;
    const still = this.state === 'OPERATING' && this.data.target === p.target &&
                  (this.data.action === 'open' || this.data.action === 'read');
    if (!still) { this.popup = null; return; }
 
    const r = popupRect(p.target);
    const k = min(1, (millis() - p.t0) / 180);
    push();
    drawingContext.globalAlpha = k;
    translate(r.x, r.y + (1 - k) * 10);
 
    noStroke();
    fill(0, 0, 0, 60);
    rect(4, 6, r.w, r.h, 6);
    fill(252);
    stroke(190);
    strokeWeight(1);
    rect(0, 0, r.w, r.h, 6);
    noStroke();
    fill(p.type === 'open' ? color(255, 220, 120) : color(235));
    rect(0, 0, r.w, 28, 6, 6, 0, 0);
    fill(50);
    textSize(14);
    textAlign(LEFT, CENTER);
    text((p.type === 'open' ? '📁 ' : '📄 ') + p.title, 10, 14);
 
    if (p.type === 'open') {
      FOLDER_CONTENTS[p.target].forEach((name, i) => {
        const y = 48 + i * 34;
        push();
        translate(22, y);
        scale(0.45);
        const ext = name.split('.').pop();
        drawGlyph(['txt', 'hwp', 'png', 'pdf'].includes(ext) ? ext : 'txt');
        pop();
        fill(40);
        textSize(14);
        textAlign(LEFT, CENTER);
        text(name, 42, y);
      });
    } else {
      // 문서 줄들 + 읽는 위치 하이라이트가 아래로 내려감
      const lines = 7;
      const prog = min(1, (millis() - p.t0) / p.dur);
      const cur = min(lines - 1, floor(prog * lines));
      for (let i = 0; i < lines; i++) {
        const y = 42 + i * 15;
        if (i === cur) { fill(255, 160, 210, 120); rect(8, y - 6, r.w - 16, 12, 3); }
        fill(i <= cur ? 120 : 190);
        rect(14, y - 2, (r.w - 28) * (i % 3 === 2 ? 0.6 : 0.95), 4, 2);
      }
    }
    drawingContext.globalAlpha = 1;
    pop();
  }
 
  // 아이콘 들고 옮기기
  //  delete  : APPROACH → GRAB → CARRY(휴지통) → DROP → FINISH
  //  hesitate: APPROACH → GRAB → CARRY(절반) → PAUSE(망설임) → RETURN → FINISH
  updateCarry(action, speed, se) {
    switch (this.sub) {
      case 'APPROACH':
        if (this.moveTo(this.target, 0.05 * speed)) {
          this.icon.held = true;                       // 잡는 순간 아우라 생김
          this.sub = 'GRAB';
          this.subT0 = millis();
        }
        break;
 
      case 'GRAB':                                     // 잠깐 들어올리는 시간
        if (se > 350 / speed) {
          this.carryTo = desktop.get('trash').homeCenter.add(0, -48);
          if (action === 'hesitate') this.carryTo = p5.Vector.lerp(this.home, this.carryTo, 0.45);
          this.sub = 'CARRY';
          this.subT0 = millis();
        }
        break;
 
      case 'CARRY':
        if (this.moveTo(this.carryTo, 0.04 * speed)) {
          this.subT0 = millis();
          if (action === 'delete') {
            this.icon.held = false;                    // 휴지통 위에서 놓기
            this.icon.dropT = millis();
            this.icon.dropDur = 350 / speed;
            this.sub = 'DROP';
          } else {
            this.sub = 'PAUSE';
          }
        }
        break;
 
      case 'DROP':                                     // 아이콘이 다 빨려 들어갈 때까지
        if (!this.icon.alive) { this.sub = 'FINISH'; this.subT0 = millis(); }
        break;
 
      case 'PAUSE':                                    // 휴지통 앞에서 고민
        if (se > 900) {
          this.carryTo = this.icon.homeCenter.add(0, -48);
          this.sub = 'RETURN';
          this.subT0 = millis();
        }
        break;
 
      case 'RETURN':                                   // 원래 자리에 도로 내려놓기
        if (this.moveTo(this.carryTo, 0.05)) {
          this.icon.held = false;
          this.sub = 'FINISH';
          this.subT0 = millis();
        }
        break;
 
      case 'FINISH':
        if (se > 350 / speed) this.nextStep();
        break;
    }
  }
 
  spawnDot() {
    this.trail.push({
      x: this.pos.x + random(-8, 8),
      y: this.pos.y + random(6, 16),
      r: random(4, 14),
      a: random(70, 210),
      life: 1,
      decay: random(0.008, 0.02),
      vy: random(0.1, 0.4),
    });
  }
 
  // ----- 그리기 -----
  drawTrail() {
    noStroke();
    for (const d of this.trail) {
      fill(255, 150, 205, d.a * d.life);
      circle(d.x, d.y, d.r * d.life);
    }
  }
 
  drawBody() {
    if (!this.visible) return;
    push();
    translate(this.pos.x, this.pos.y);
 
    const flap = 0.3 + 0.7 * abs(sin(this.t * 16));
    stroke(205, 120, 165, 200);
    strokeWeight(1.5);
    fill(255, 225, 240, 175);
    for (const s of [-1, 1]) {
      push();
      scale(s, 1);
      translate(15, -6);
      rotate(-0.35);
      scale(flap, 1);
      ellipse(15, 0, 32, 24);
      pop();
    }
 
    noStroke();
    for (let i = 5; i >= 1; i--) {
      fill(255, 120, 190, 18);
      circle(0, 0, 32 + i * 9);
    }
 
    stroke(200, 85, 145);
    strokeWeight(2);
    fill(255, 145, 200);
    circle(0, 0, 36);
 
    noStroke();
    fill(255, 205, 230);
    circle(-2, -2, 22);
    fill(255, 245, 250);
    circle(-3, -4, 11);
 
    pop();
  }
 
  // 상태별 머리 위 표현
  drawEmote() {
    if (!this.visible) return;
    const x = this.pos.x, y = this.pos.y;
 
    switch (this.state) {
      case 'ASK':
        speechBubble(x + 34, y - 52 + sin(this.t * 4) * 3, '?', [255, 110, 180]);
        break;
 
      case 'LISTEN':
        speechBubble(x + 34, y - 52, '…', [255, 110, 180]);
        break;
 
      case 'THINK': {
        noStroke();
        fill(255, 255, 255, 235);
        circle(x + 20, y - 26, 7);
        circle(x + 30, y - 40, 11);
        ellipse(x + 56, y - 66, 56, 34);
        ellipse(x + 42, y - 72, 30, 26);
        ellipse(x + 70, y - 74, 30, 24);
        const n = floor(millis() / 350) % 4;
        fill(255, 110, 180);
        for (let i = 0; i < n; i++) circle(x + 44 + i * 12, y - 66, 7);
        break;
      }
 
      case 'OPERATING':
        if (this.sub === 'PAUSE') speechBubble(x + 34, y - 52, '?', [255, 110, 180]);
        break;
 
      case 'ERROR':
        speechBubble(x + 34, y - 52, '!', [230, 60, 60]);
        noStroke();
        fill(255, 220, 90);
        for (let i = 0; i < 3; i++) {
          const a = this.t * 6 + i * TWO_PI / 3;
          circle(x + cos(a) * 28, y - 26 + sin(a) * 8, 7);
        }
        break;
 
      case 'DONE':
        noStroke();
        fill(255, 240, 180);
        for (let i = 0; i < 6; i++) {
          const a = i * TWO_PI / 6 + this.t;
          const r = 42 + sin(this.t * 4 + i) * 6;
          sparkle(x + cos(a) * r, y + sin(a) * r, 5 + 3 * sin(this.t * 6 + i));
        }
        break;
    }
  }
 
  // 작업 대상 아이콘 주변 분홍 펄스 (임시 연출)
  drawTargetEffect() {
    if (this.state !== 'OPERATING' || isCarryAction(this.data.action)) return;
    const r = targetRect(this.data.target);
    const strength = this.sub === 'PERFORM' ? 1 : 0.35;
    noFill();
    stroke(255, 120, 200, (150 + sin(millis() * 0.012) * 80) * strength);
    strokeWeight(4);
    rect(r.x + 2, r.y + 2, r.w - 4, r.h - 4, 10);
  }
}
 
function speechBubble(x, y, label, col) {
  push();
  stroke(230, 160, 200);
  strokeWeight(2);
  fill(255);
  rectMode(CENTER);
  rect(x, y, 40, 40, 12);
  noStroke();
  triangle(x - 14, y + 14, x - 4, y + 18, x - 22, y + 28);
  fill(...col);
  textAlign(CENTER, CENTER);
  textSize(26);
  textStyle(BOLD);
  text(label, x, y + 1);
  pop();
}
 
function sparkle(x, y, s) {
  beginShape();
  vertex(x, y - s * 2);
  vertex(x + s * 0.5, y - s * 0.5);
  vertex(x + s * 2, y);
  vertex(x + s * 0.5, y + s * 0.5);
  vertex(x, y + s * 2);
  vertex(x - s * 0.5, y + s * 0.5);
  vertex(x - s * 2, y);
  vertex(x - s * 0.5, y - s * 0.5);
  endShape(CLOSE);
}
 
// ============================================================
//  패킷 & 짧은 효과
// ============================================================
class Packet {
  constructor(from, to, col, onArrive) {
    this.from = from.copy();
    this.to = to.copy();
    this.col = col;
    this.t = 0;
    this.onArrive = onArrive;
  }
 
  update() {
    this.t = min(1, this.t + 0.035);
    if (this.t >= 1 && this.onArrive) {
      const f = this.onArrive;
      this.onArrive = null;
      f();
    }
  }
 
  get done() {
    return this.t >= 1;
  }
 
  draw() {
    const x = lerp(this.from.x, this.to.x, this.t);
    const y = lerp(this.from.y, this.to.y, this.t) - sin(this.t * PI) * 50;  // 포물선
    noStroke();
    fill(...this.col, 70);
    circle(x, y, 18);
    fill(...this.col);
    circle(x, y, 9);
  }
}
 
function drawEffects() {
  const now = millis();
  for (const e of effects) {
    const p = (now - e.t0) / 700;
    if (e.kind === 'x') {                       // 접속 실패: 빨간 X
      const s = 12 + 18 * p;
      stroke(230, 50, 50, 255 * (1 - p));
      strokeWeight(6);
      line(e.x - s, e.y - s, e.x + s, e.y + s);
      line(e.x + s, e.y - s, e.x - s, e.y + s);
      noFill();
      strokeWeight(3);
      circle(e.x, e.y, 30 + 60 * p);
    } else if (e.kind === 'spark' || e.kind === 'burst') {
      const n = e.kind === 'burst' ? 8 : 5;
      const rr = (e.kind === 'burst' ? 20 : 8) + 40 * p;
      noStroke();
      fill(...(e.kind === 'burst' ? [255, 150, 210] : [200, 235, 255]), 255 * (1 - p));
      for (let i = 0; i < n; i++) {
        const a = i * TWO_PI / n;
        sparkle(e.x + cos(a) * rr, e.y + sin(a) * rr, 4 * (1 - p) + 1);
      }
    }
  }
  effects = effects.filter(e => now - e.t0 < 700);
}
 
// ============================================================
//  결과 창
// ============================================================
class ResultWindow {
  constructor(msg) {
    this.msg = msg;
    this.w = min(460, width - 40);
    this.h = 200;
    this.x = (width - this.w) / 2;
    this.y = (height - TASKBAR_H - this.h) / 2;
    this.t0 = millis();
  }
 
  get btn() {
    return { x: this.x + this.w - 110, y: this.y + this.h - 54, w: 90, h: 38 };
  }
 
  hitButton(mx, my) {
    const b = this.btn;
    return mx > b.x && mx < b.x + b.w && my > b.y && my < b.y + b.h;
  }
 
  draw() {
    const k = min(1, (millis() - this.t0) / 200);  // 열릴 때 살짝 커지는 효과
    const cx = this.x + this.w / 2, cy = this.y + this.h / 2;
    push();
    translate(cx, cy);
    scale(0.9 + 0.1 * k);
    translate(-cx, -cy);
 
    noStroke();
    fill(0, 0, 0, 60);
    rect(this.x + 4, this.y + 6, this.w, this.h, 6);
    stroke(200);
    strokeWeight(1);
    fill(250);
    rect(this.x, this.y, this.w, this.h, 6);
    noStroke();
    fill(255, 205, 230);
    rect(this.x, this.y, this.w, 36, 6, 6, 0, 0);
 
    fill(120, 40, 90);
    textSize(15);
    textAlign(LEFT, CENTER);
    text('✦ 요정 에이전트', this.x + 14, this.y + 18);
 
    fill(40);
    textSize(18);
    textAlign(CENTER, CENTER);
    textWrap(WORD);
    text(this.msg, this.x + 20, this.y + 44, this.w - 40, this.h - 104);
 
    const b = this.btn;
    fill(255, 140, 195);
    rect(b.x, b.y, b.w, b.h, 6);
    fill(255);
    textSize(16);
    textAlign(CENTER, CENTER);
    text('확인', b.x + b.w / 2, b.y + b.h / 2);
    pop();
  }
}
 
// ============================================================
//  바탕화면
// ============================================================
class Desktop {
  constructor() {
    this.icons = DESKTOP_ITEMS.map(d => new Icon(d));
    this.trashCount = 0;
    this.layout();
  }
 
  layout() {
    const rows = max(1, floor((height - TASKBAR_H - 8) / CELL_H));
    this.icons.forEach((ic, i) => {
      ic.ox = 8 + floor(i / rows) * CELL_W;   // 원래 자리
      ic.oy = 8 + (i % rows) * CELL_H;
      ic.x = ic.ox;                           // 현재 그려지는 자리
      ic.y = ic.oy;
    });
  }
 
  // 시나리오 시작 전 원래 상태로 복구
  // 새 아이콘 추가 (과제_초안.docx 등) — 처음엔 크기 0
  addIcon(d) {
    const ic = new Icon(d);
    ic.dynamic = true;
    ic.k = 0;
    this.icons.push(ic);
    this.layout();
    return ic;
  }
 
  reset() {
    this.icons = this.icons.filter(ic => !ic.dynamic);   // 새로 생긴 파일은 지움
    for (const ic of this.icons) {
      ic.alive = true;
      ic.held = false;
      ic.dropT = null;
      ic.k = 1;
    }
    this.trashCount = 0;
    this.layout();
  }
 
  get(id) {
    return this.icons.find(ic => ic.id === id);
  }
 
  draw() {
    for (const ic of this.icons) if (ic.alive) ic.update();
    // 들려 있거나 움직이는 아이콘은 다른 아이콘 위에 그림
    for (const ic of this.icons) if (ic.alive && !ic.lifted) ic.draw();
    for (const ic of this.icons) if (ic.alive && ic.lifted) ic.draw();
  }
}
 
class Icon {
  constructor({ id, label, kind }) {
    this.id = id;
    this.label = label;
    this.kind = kind;
    this.ox = this.oy = this.x = this.y = 0;
    this.alive = true;
    this.held = false;      // 요정이 들고 있는지
    this.dropT = null;      // 휴지통으로 빨려 들어가기 시작한 시각
    this.dropDur = 350;
    this.k = 1;             // 크기 배율 (빨려 들어갈 때 줄어듦)
    this.wobbleT = -9999;   // 휴지통 흔들림 시작 시각
    this.growT = null;      // 새 파일이 튀어나오기 시작한 시각
    this.dynamic = false;
  }
 
  // 현재 아이콘 그림의 중심
  get center() {
    return createVector(this.x + CELL_W / 2, this.y + 28 * UI);
  }
 
  // 원래 자리에서의 아이콘 그림 중심
  get homeCenter() {
    return createVector(this.ox + CELL_W / 2, this.oy + 28 * UI);
  }
 
  get lifted() {
    return this.held || this.dropT !== null ||
           abs(this.x - this.ox) + abs(this.y - this.oy) > 1;
  }
 
  update() {
    if (this.growT !== null) {
      // 새 파일: 0 → 살짝 커졌다가 1 (easeOutBack)
      const p = min(1, (millis() - this.growT) / 500);
      const c1 = 1.70158, c3 = c1 + 1;
      this.k = 1 + c3 * pow(p - 1, 3) + c1 * pow(p - 1, 2);
      if (p >= 1) { this.k = 1; this.growT = null; }
    }
 
    if (this.dropT !== null) {
      // 휴지통 속으로 줄어들며 빨려 들어감
      const tc = desktop.get('trash').homeCenter;
      const p = min(1, (millis() - this.dropT) / this.dropDur);
      this.x = lerp(this.x, tc.x - CELL_W / 2, 0.25);
      this.y = lerp(this.y, tc.y - 28 * UI, 0.25);
      this.k = 1 - p;
      if (p >= 1) {
        this.alive = false;
        this.dropT = null;
        desktop.trashCount++;
        desktop.get('trash').wobbleT = millis();
      }
    } else if (this.held) {
      // 요정 바로 아래에 살짝 늦게 따라옴
      this.x = lerp(this.x, fairy.pos.x - CELL_W / 2, 0.18);
      this.y = lerp(this.y, fairy.pos.y + 48 - 28 * UI, 0.18);
    } else {
      // 놓으면 원래 자리로 돌아감
      this.x = lerp(this.x, this.ox, 0.15);
      this.y = lerp(this.y, this.oy, 0.15);
    }
  }
 
  isHover() {
    return mouseX > this.x && mouseX < this.x + CELL_W &&
           mouseY > this.y && mouseY < this.y + CELL_H;
  }
 
  draw() {
    if (this.isHover() && !this.lifted && this.k === 1) {
      noStroke();
      fill(255, 255, 255, 40);
      rect(this.x + 2, this.y, CELL_W - 4, CELL_H - 4, 2);
    }
 
    // 요정이 잡은 아이콘: 분홍 아우라
    if (this.held) {
      const pulse = 0.5 + 0.5 * sin(millis() * 0.012);
      noStroke();
      fill(255, 120, 200, 35 + 25 * pulse);
      rect(this.x + 4, this.y - 2, CELL_W - 8, CELL_H - 6, 14);
      noFill();
      stroke(255, 130, 205, 140 + 100 * pulse);
      strokeWeight(4);
      rect(this.x + 4, this.y - 2, CELL_W - 8, CELL_H - 6, 14);
      stroke(255, 200, 235, 90);
      strokeWeight(10);
      rect(this.x, this.y - 6, CELL_W, CELL_H + 2, 18);
    }
 
    push();
    translate(this.x + CELL_W / 2, this.y + 28 * UI);
    if (this.id === 'trash') {
      const w = millis() - this.wobbleT;   // 파일을 삼키면 흔들림
      if (w < 400) rotate(sin(w * 0.05) * 0.25 * (1 - w / 400));
    }
    scale(UI * this.k);
    drawGlyph(this.kind, this.id === 'trash' && desktop.trashCount > 0);
    pop();
 
    if (this.k < 0.6) return;              // 빨려 들어가는 중엔 라벨 숨김
    textAlign(CENTER, TOP);
    textSize(12 * UI);
    textWrap(CHAR);
    noStroke();
    fill(0, 0, 0, 140);
    text(this.label, this.x + 5, this.y + 57 * UI, CELL_W - 8, 34 * UI);
    fill(255);
    text(this.label, this.x + 4, this.y + 56 * UI, CELL_W - 8, 34 * UI);
  }
}
 
// ============================================================
//  작업표시줄
// ============================================================
class Taskbar {
  constructor() {
    this.items = TASKBAR_ITEMS;
    this.slotW = 48 * UI;
  }
 
  pos(id) {
    const i = this.items.findIndex(it => it.id === id);
    return createVector(this.slotW / 2 + i * this.slotW, height - TASKBAR_H / 2);
  }
 
  draw() {
    const top = height - TASKBAR_H;
    noStroke();
    fill(18, 18, 18, 240);
    rect(0, top, width, TASKBAR_H);
 
    this.items.forEach((it, i) => {
      const x = i * this.slotW;
      if (mouseY > top && mouseY < height && mouseX > x && mouseX < x + this.slotW) {
        noStroke();
        fill(255, 255, 255, 25);
        rect(x, top, this.slotW, TASKBAR_H);
      }
 
      push();
      // 브라우저: 응답을 보낼 때 통 튀고, 실패하면 흔들림
      let dx = 0, dy = 0;
      if (it.id === 'browser') {
        const b = millis() - (this.bounceT ?? -9999);
        if (b < 300) dy = -sin((b / 300) * PI) * 10;
        const s = millis() - (this.shakeT ?? -9999);
        if (s < 500) dx = sin(s * 0.08) * 7 * (1 - s / 500);
      }
      translate(x + this.slotW / 2 + dx, top + TASKBAR_H / 2 + dy);
      scale(0.5 * UI);
      drawGlyph(it.kind);
      pop();
 
      if (it.active) {
        stroke(120, 180, 255);
        strokeWeight(3);
        line(x + 10, height - 2, x + this.slotW - 10, height - 2);
      }
    });
 
    this.drawClock();
  }
 
  drawClock() {
    const h = hour();
    const ampm = h < 12 ? '오전' : '오후';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    noStroke();
    fill(235);
    textSize(12 * UI);
    textAlign(CENTER, CENTER);
    const cx = width - 50 * UI;
    const cy = height - TASKBAR_H / 2;
    text(`${ampm} ${h12}:${nf(minute(), 2)}`, cx, cy - 8 * UI);
    text(`${year()}-${nf(month(), 2)}-${nf(day(), 2)}`, cx, cy + 8 * UI);
  }
}
 
// ============================================================
//  아이콘 그림 (원점 기준 약 44x44, 바깥에서 scale로 키움)
// ============================================================
function drawGlyph(kind, full = false) {
  if (ICON_IMAGES[kind]) {
    imageMode(CENTER);
    image(ICON_IMAGES[kind], 0, 0, 44, 44);
    return;
  }
 
  switch (kind) {
    case 'folder':
      noStroke();
      fill(230, 170, 40);
      rect(-21, -16, 17, 7, 2);
      rect(-22, -12, 44, 32, 2);
      fill(255, 210, 90);
      rect(-22, -6, 44, 26, 2);
      break;
 
    case 'txt':
    case 'hwp':
    case 'png':
    case 'pdf':
    case 'docx': {
      const band = { txt: [130, 130, 130], hwp: [40, 120, 220], png: [60, 170, 90], pdf: [220, 50, 50], docx: [150, 90, 210] }[kind];
      stroke(170);
      strokeWeight(1);
      fill(255);
      beginShape();
      vertex(-15, -20); vertex(7, -20); vertex(15, -12); vertex(15, 20); vertex(-15, 20);
      endShape(CLOSE);
      fill(225);
      triangle(7, -20, 7, -12, 15, -12);
      stroke(200);
      line(-9, -10, 7, -10);
      line(-9, -4, 9, -4);
      noStroke();
      fill(...band);
      rect(-15, 5, 30, 11);
      fill(255);
      textSize(8);
      textAlign(CENTER, CENTER);
      text(kind.toUpperCase(), 0, 10.5);
      break;
    }
 
    case 'pc':
      stroke(210);
      strokeWeight(1.5);
      fill(40, 140, 220);
      rect(-21, -18, 42, 28, 2);
      noStroke();
      fill(200);
      rect(-4, 10, 8, 6);
      rect(-13, 16, 26, 3, 1);
      break;
 
    case 'trash':
      if (full) {                          // 버린 파일이 있으면 종이가 삐져나옴
        noStroke();
        fill(250);
        push(); translate(-6, -20); rotate(-0.4); rect(-5, -4, 10, 8, 1); pop();
        push(); translate(5, -21); rotate(0.5); rect(-5, -4, 10, 8, 1); pop();
        fill(255, 225, 120);
        push(); translate(0, -23); rotate(0.1); rect(-4, -3, 8, 7, 1); pop();
      }
      stroke(150, 165, 180);
      strokeWeight(1.5);
      fill(225, 235, 245, 220);
      beginShape();
      vertex(-14, -12); vertex(14, -12); vertex(11, 20); vertex(-11, 20);
      endShape(CLOSE);
      rect(-17, -17, 34, 5, 1);
      stroke(160, 175, 190);
      line(-5, -6, -4, 15);
      line(0, -6, 0, 15);
      line(5, -6, 4, 15);
      break;
 
    case 'browser':
      stroke(255);
      strokeWeight(2);
      fill(60, 150, 235);
      circle(0, 0, 40);
      noFill();
      ellipse(0, 0, 18, 40);
      line(-20, 0, 20, 0);
      line(-16, -10, 16, -10);
      line(-16, 10, 16, 10);
      break;
 
    case 'mail':
      stroke(240);
      strokeWeight(2.5);
      noFill();
      rect(-20, -13, 40, 26, 2);
      line(-20, -13, 0, 3);
      line(20, -13, 0, 3);
      break;
 
    case 'search':
      stroke(240);
      strokeWeight(3);
      noFill();
      circle(-4, -4, 22);
      line(4, 4, 15, 15);
      break;
 
    case 'start':
      noStroke();
      fill(240);
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) rect(i * 13 - 4, j * 13 - 4, 8, 8, 1);
      break;
  }
}