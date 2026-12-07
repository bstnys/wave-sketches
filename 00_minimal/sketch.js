// 00. 최소한의 표현 — 밀려오고, 끌려가는 선
// 파도를 선 하나로 줄였다. 선은 밀려 올라왔다가 머물고, 다시 끌려 내려간다.
// 밀어내는 힘(파도)과 끌어당기는 힘(빠지는 물)이 번갈아 이긴다.
// 선은 목표 위치를 스프링처럼 따라가서 관성이 있다.
//
// 인터랙션 (앞선 스케치들의 기능을 모두 이 선 위로 모았다)
//  · 선 위(마른 곳) 드래그 : 모래에 그리기 → 선이 닿으면 지워짐
//  · 선 아래(물) 누르기    : 손으로 막기 → 손 주변 선이 밀려남
//  · 더블클릭              : 점(조개)을 놓기 → 선이 끌고 감
//  · 스페이스 누르고 있기  : 파도가 빠지던 힘 그대로 조금 더 물러나며 힘을 모은다
//                            떼는 순간 누른 시간에 비례해 큰 파도가 친다
//  · B 키                  : 숨 모드 — 누르면 들숨(빠짐), 떼면 날숨(밀려옴)
//  · 화면에는 파도가 가장 멀리 닿았던 선이 옅게 쌓인다

const STEP = 6;
let ys = [], vs = [], prevY = [], maxY = [];
let phase = 0, cycleLen = 540, n = 0, big = 1, nextBig = 1;
let base, spaceStart = null, holdStart = null;
let sCur = 0, sVel = 0; // 파도의 진행 상태도 관성을 가진다
let nSmooth = 0; // 파도마다 바뀌는 물가선 모양도 서서히 바뀌게
let holdFrom = 0, holdTau = 1500, holdTarget = 0, releaseFrom = 0;
let traces, marks, shells = [];
let drawing = false, blocking = false, last;
let breathMode = false, breathLevel = 0;

function setup() {
  createCanvas(windowWidth, windowHeight);
  init();
}

function init() {
  base = height * 0.75;
  ys = []; vs = []; prevY = []; maxY = [];
  for (let x = 0; x <= width + STEP; x += STEP) { ys.push(base); vs.push(0); prevY.push(base); maxY.push(height); }
  traces = createGraphics(width, height); traces.clear();
  marks = createGraphics(width, height); marks.clear();
  shells = [];
}

// ease 그래프: 멈추는 구간 없이 밀려오고(45%) 바로 이어서 끌려간다(55%)
// easeInOutSine을 두 번 이어 붙여, 꼭대기와 바닥에서도 방향만 바뀔 뿐 멈추지 않는다
function easeInOutSine(t) { return 0.5 - 0.5 * cos(PI * t); }
function surge(u) {
  const PUSH = 0.45;
  if (u < PUSH) return easeInOutSine(u / PUSH);
  return 1 - easeInOutSine((u - PUSH) / (1 - PUSH));
}

// 파도 한 번이 끝나면 가장 멀리 닿은 선을 흔적으로 남기고 다음 파도를 시작
function newWave() {
  traces.noFill(); traces.stroke(255, 28); traces.strokeWeight(1);
  traces.beginShape();
  for (let i = 0; i < maxY.length; i++) traces.vertex(i * STEP, maxY[i]);
  traces.endShape();
  for (let i = 0; i < maxY.length; i++) maxY[i] = height;
  phase = 0; n++; big = nextBig; nextBig = 1; cycleLen = floor(random(460, 620));
}

function lineYAt(x) { return ys[constrain(floor(x / STEP), 0, ys.length - 1)]; }

function draw() {
  background(20);
  let shore = base;

  // ── 파도의 진행 ──
  // 스페이스를 누르고 있으면, 파도가 빠지는 후반부(빠지는 속도가 아직 살아 있을 때)부터
  // '붙잡기'로 넘어간다. 그 순간의 위치와 속도를 그대로 이어받아 지수 곡선으로
  // 천천히 더 물러나다 멎는다 → 끊김·재가속 없이 한 흐름으로 이어진다.
  const PUSH = 0.45, HOLD_FROM = PUSH + 0.7 * (1 - PUSH), DEPTH = -0.28;
  let u = phase / cycleLen;
  let wantHold = spaceStart !== null && u >= HOLD_FROM && !breathMode;
  if (wantHold && holdStart === null) {
    holdStart = millis();
    holdFrom = surge(u);
    // 지금 빠지는 속도(단위: s/ms)와 같은 기울기로 시작하도록 시간상수를 맞춘다
    let r = (u - PUSH) / (1 - PUSH);
    let slope = 0.5 * PI * sin(PI * r) / ((1 - PUSH) * cycleLen * 1000 / 60);
    holdTau = constrain((holdFrom - DEPTH) / max(slope, 1e-5), 600, 4000);
  }
  let holding = holdStart !== null;

  if (holding && spaceStart === null) {
    // 손을 뗐다 → 붙잡혀 있던 자리에서 바로 다음 파도가 출발
    let oldBig = big;
    holdStart = null; holding = false;
    newWave();
    // 파도 크기가 바뀌어도 화면 위 위치는 그대로 이어지도록 깊이를 환산
    releaseFrom = holdTarget * oldBig / big;
    sCur *= oldBig / big; sVel *= oldBig / big;
  } else if (!holding) {
    if (phase < cycleLen) phase++;
    else { releaseFrom = 0; newWave(); }
  }

  let s;
  if (breathMode) {
    breathLevel = lerp(breathLevel, mouseIsPressed ? 0 : 1, 0.02);
    s = breathLevel;
  } else {
    let sTarget;
    if (holding) {
      holdTarget = DEPTH + (holdFrom - DEPTH) * exp(-(millis() - holdStart) / holdTau);
      sTarget = holdTarget;
    } else {
      u = phase / cycleLen;
      // 붙잡혀 있던 깊이에서 출발할 때도 부드럽게 이어지도록 그 깊이를 밀려오는 동안 서서히 지운다
      let fade = 1 - easeInOutSine(min(u / PUSH, 1));
      sTarget = surge(u) + releaseFrom * fade;
    }
    // 가벼운 관성으로 마지막 결을 다듬는다
    sVel += (sTarget - sCur) * 0.08;
    sVel *= 0.75;
    sCur += sVel;
    s = sCur;
  }

  nSmooth = lerp(nSmooth, n, 0.03);
  let speed = 0;
  for (let i = 0; i < ys.length; i++) {
    let x = i * STEP;
    prevY[i] = ys[i];
    let reach = height * 0.4 * big * (0.6 + noise(i * 0.02, nSmooth * 0.7) * 0.6);
    let target = max(shore - reach * s, height * 0.04); // 화면 위 끝을 넘지 않게
    if (blocking) {
      let dx = abs(x - mouseX);
      if (dx < 100) target = max(target, lerp(target, mouseY, 0.5 + 0.5 * cos(PI * dx / 100)));
    }
    vs[i] += (target - ys[i]) * 0.02;
    vs[i] *= 0.86;
    ys[i] += vs[i];
    if (i > 0) ys[i] = lerp(ys[i], ys[i - 1], 0.1);
    maxY[i] = min(maxY[i], ys[i]);
    speed += abs(vs[i]);
  }
  speed /= ys.length;

  // 선 아래(물이 덮은 곳)의 그림은 천천히 지워짐
  marks.erase(16, 16); marks.noStroke();
  for (let i = 0; i < ys.length; i++) marks.rect(i * STEP, ys[i], STEP + 1, height - ys[i]);
  marks.noErase();

  image(traces, 0, 0);
  image(marks, 0, 0);

  // 조개(점): 선 아래에 있으면 선이 움직이는 방향으로 끌려감
  for (let sh of shells) {
    let i = constrain(floor(sh.x / STEP), 0, ys.length - 1);
    if (sh.y > ys[i]) sh.vy += (ys[i] - prevY[i]) * 0.08;
    sh.vy *= 0.88; sh.y += sh.vy;
    noStroke(); fill(235); circle(sh.x, sh.y, 6);
  }
  shells = shells.filter(sh => sh.y < height + 10);

  // 선
  stroke(235); strokeWeight(1.5); noFill();
  beginShape();
  for (let i = 0; i < ys.length; i++) vertex(i * STEP, ys[i]);
  endShape();

  if (blocking) { noFill(); stroke(255, 150); circle(mouseX, mouseY, 24); }

  noStroke(); fill(255, 90); textSize(11);
  text((breathMode ? "숨 모드: 누르면 들숨 · 떼면 날숨 (B로 끄기)" : "선 위 드래그: 그리기 · 선 아래 누르기: 막기 · 더블클릭: 점 · 스페이스 누르고 있기: 힘 모으기 · B: 숨 모드")
, 16, height - 18);

  if (spaceStart !== null) {
    let sec = (millis() - spaceStart) / 1000;
    fill(255, 160); textSize(13);
    text((holding ? "힘을 모으는 중 " : "파도가 빠지길 기다리는 중 ") + sec.toFixed(1) + "초 → 파도 크기 ×" + chargeToBig(sec).toFixed(2), 16, 28);
  }

}

function mousePressed() {
  if (breathMode) return;
  last = createVector(mouseX, mouseY);
  if (mouseY > lineYAt(mouseX)) blocking = true; else drawing = true;
}

function mouseDragged() {
  if (drawing) {
    marks.stroke(200); marks.strokeWeight(2);
    marks.line(last.x, last.y, mouseX, mouseY);
  }
  if (last) last.set(mouseX, mouseY);
}

function mouseReleased() { drawing = false; blocking = false; }
function doubleClicked() { shells.push({ x: mouseX, y: mouseY, vy: 0 }); }
// 누른 시간(초)에 비례해 파도 크기 증가 (1초당 +0.3배, 최대 2배)
function chargeToBig(sec) { return 1 + min(sec * 0.3, 1.0); }
function keyPressed() {
  if (key === ' ') { if (spaceStart === null) spaceStart = millis(); return false; }
  if (key === 'b' || key === 'B') { breathMode = !breathMode; breathLevel = 0.5; }
}
function keyReleased() {
  if (key === ' ' && spaceStart !== null) {
    nextBig = chargeToBig((millis() - spaceStart) / 1000);
    spaceStart = null;
    return false;
  }
}
function windowResized() { resizeCanvas(windowWidth, windowHeight); init(); }
