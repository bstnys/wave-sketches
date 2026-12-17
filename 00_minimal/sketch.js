// 00. 최소한의 표현 — 밀려오고, 끌려가는 선
// 파도를 선 하나로 줄였다. 선은 밀려 올라왔다가 멈춤 없이 다시 끌려 내려간다.
// 밀어내는 힘(파도)과 끌어당기는 힘(빠지는 물)이 번갈아 이긴다.
// 선은 목표 위치를 스프링처럼 따라가서 관성이 있다.
//
// 인터랙션 (앞선 스케치들의 기능을 모두 이 선 위로 모았다)
//  · 선 위(마른 곳) 드래그 : 모래에 그리기 → 선이 닿으면 지워짐
//  · 더블클릭              : 장난감 배 띄우기 → 파도에 휩쓸려 밀려오고 끌려감, 모래에 얹히기도 함
//  · 스페이스 누르고 있기  : 파도가 빠지던 힘 그대로 조금 더 물러나며 힘을 모은다
//                            떼는 순간 누른 시간에 비례해 큰 파도가 친다
//  · 화면에는 파도가 가장 멀리 닿았던 선이 옅게 쌓인다
//  · 물이 빠지면 모래에 쓸려간 결이 남고, 다음 파도가 덮으면 씻겨 나간다

const STEP = 6;
let ys = [], vs = [], prevY = [], maxY = [];
let phase = 0, cycleLen = 540, n = 0, big = 1, nextBig = 1;
let base, spaceStart = null, holdStart = null;
let sCur = 0, sVel = 0; // 파도의 진행 상태도 관성을 가진다
let nSmooth = 0; // 파도마다 바뀌는 물가선 모양도 서서히 바뀌게
let holdFrom = 0, holdTau = 1500, holdTarget = 0, releaseFrom = 0;
let skipTrace = false;
let traces, marks, swept, boats = [];

// 장난감 배: 물 위에선 선(물가)의 움직임에 휩쓸리고, 모래 위에 얹히면 다음 파도를 기다린다
class Boat {
  constructor(x, y) {
    this.x = x; this.y = y; this.vx = 0; this.vy = 0;
    this.a = random(TWO_PI); this.va = 0;
    this.size = random(18, 26);
  }
  update() {
    let i = constrain(floor(this.x / STEP), 0, ys.length - 1);
    let edge = ys[i], flow = vs[i];
    let slope = (ys[min(i + 1, ys.length - 1)] - ys[max(i - 1, 0)]) / (2 * STEP);
    if (this.y > edge - 2) {
      // 물 위: 물가선에 가까울수록 파도의 움직임을 강하게 받는다
      let depth = this.y - edge;
      let k = exp(-depth / 160);
      this.vy += flow * 0.16 * k;
      this.vx += -slope * 0.25 * k + (noise(this.x * 0.01, frameCount * 0.01) - 0.5) * 0.12;
      this.va += flow * 0.004 * k + (noise(this.a, frameCount * 0.02) - 0.5) * 0.004;
      // 밀려오는 물가선 앞부분에 걸리면 함께 실려 올라감
      if (flow < -0.5 && depth < 10) this.y = max(this.y, edge + 4), this.vy = min(this.vy, flow * 0.9);
      this.vx *= 0.94; this.vy *= 0.93; this.va *= 0.94;
    } else {
      // 모래 위에 얹힘: 마찰로 금방 멈춘다
      this.vx *= 0.6; this.vy *= 0.6; this.va *= 0.6;
    }
    this.x += this.vx; this.y += this.vy; this.a += this.va;
    this.x = constrain(this.x, 10, width - 10);
    this.stranded = this.y < edge - 2;
  }
  show() {
    push(); translate(this.x, this.y); rotate(this.a);
    let L = this.size;
    // 위에서 본 종이배: 뾰족한 선체 + 가운데 접힌 선
    stroke(240); strokeWeight(1.3); fill(20);
    beginShape();
    vertex(-L, 0); vertex(-L * 0.45, -L * 0.42); vertex(L * 0.45, -L * 0.42);
    vertex(L, 0); vertex(L * 0.45, L * 0.42); vertex(-L * 0.45, L * 0.42);
    endShape(CLOSE);
    line(-L * 0.45, 0, L * 0.45, 0);
    line(0, -L * 0.42, 0, L * 0.42);
    pop();
  }
}
let drawing = false, last;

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
  swept = createGraphics(width, height); swept.clear();
}

// ease 그래프: 멈추는 구간 없이 밀려오고(45%) 바로 이어서 끌려간다(55%)
// easeInOutSine을 두 번 이어 붙여, 꼭대기와 바닥에서도 방향만 바뀔 뿐 멈추지 않는다
function easeInOutSine(t) { return 0.5 - 0.5 * cos(PI * t); }
function surge(u) {
  const PUSH = 0.45;
  if (u < PUSH) return easeInOutSine(u / PUSH);
  return 1 - easeInOutSine((u - PUSH) / (1 - PUSH));
}

// 다음 파도를 시작
function newWave() {
  phase = 0; n++; big = nextBig; nextBig = 1; cycleLen = floor(random(460, 620));
}

// 파도가 갈 수 있는 제일 위까지 올라간 순간(올라가던 선이 내려가기 시작할 때) 자국을 찍는다
let rising = false;
function stampPeak() {
  // 거의 올라가지 않은 흔들림은 파도로 치지 않는다
  if (min(...maxY) > base - 40) return;
  if (skipTrace) { skipTrace = false; }
  else {
    traces.noFill(); traces.stroke(255, 28); traces.strokeWeight(1);
    traces.beginShape();
    for (let i = 0; i < maxY.length; i++) traces.vertex(i * STEP, maxY[i]);
    traces.endShape();
  }
  for (let i = 0; i < maxY.length; i++) maxY[i] = height;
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
  let wantHold = spaceStart !== null && u >= HOLD_FROM;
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
  {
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
    vs[i] += (target - ys[i]) * 0.02;
    vs[i] *= 0.86;
    ys[i] += vs[i];
    if (i > 0) ys[i] = lerp(ys[i], ys[i - 1], 0.1);
    maxY[i] = min(maxY[i], ys[i]);
    speed += abs(vs[i]);
  }
  speed /= ys.length;

  // 꼭대기 감지: 선 전체의 평균 속도가 위(-)에서 아래(+)로 바뀌는 순간
  let meanV = 0;
  for (let i = 0; i < ys.length; i++) meanV += vs[i];
  meanV /= ys.length;
  if (meanV < -0.05) rising = true;
  else if (rising && meanV > 0.05) {
    rising = false;
    stampPeak();
  }

  // 선 아래(물이 덮은 곳)의 그림은 천천히 지워짐
  marks.erase(16, 16); marks.noStroke();
  for (let i = 0; i < ys.length; i++) marks.rect(i * STEP, ys[i], STEP + 1, height - ys[i]);
  marks.noErase();

  // 모래가 쓸려간 결: 물이 빠지며 새로 드러난 모래 위에, 물이 끌려 내려간 방향으로 가는 결이 남는다.
  // 다음 파도가 다시 덮으면 그 결은 천천히 씻겨 나간다.
  swept.erase(10, 10); swept.noStroke();
  for (let i = 0; i < ys.length; i++) swept.rect(i * STEP, ys[i] + 3, STEP + 1, height - ys[i]);
  swept.noErase();
  // 모래가 마르면서 결이 아주 천천히 옅어진다
  if (frameCount % 6 === 0) { swept.erase(3, 3); swept.rect(0, 0, width, height); swept.noErase(); }
  for (let i = 0; i < ys.length; i += 2) {
    let dy = ys[i] - prevY[i];                       // + 이면 물이 빠지는 중
    if (dy <= 0.12) continue;
    // 물줄기가 지나가는 자리: 듬성듬성, 파도마다 다른 곳
    let n1 = noise(i * 0.37, n * 3.1);
    if (n1 < 0.6) continue;
    // 내려가며 구불구불 흐르는 물줄기 (y에 따라 좌우로 흔들림)
    let xAt = (y) => i * STEP + (noise(i * 0.37 + 40, y * 0.012) - 0.5) * 22;
    let k = map(n1, 0.6, 1, 0, 1);
    swept.stroke(255, (6 + k * 18) * min(dy, 2.5));
    swept.strokeWeight(0.5 + k * 0.9);
    swept.line(xAt(prevY[i]), prevY[i], xAt(ys[i]), ys[i]);
  }

  image(traces, 0, 0);
  image(swept, 0, 0);
  image(marks, 0, 0);

  for (let b of boats) { b.update(); b.show(); }
  boats = boats.filter(b => b.y < height + 40);

  // 선
  stroke(235); strokeWeight(1.5); noFill();
  beginShape();
  for (let i = 0; i < ys.length; i++) vertex(i * STEP, ys[i]);
  endShape();


  noStroke();

  if (spaceStart !== null) {
    let sec = (millis() - spaceStart) / 1000;
    fill(255, 160); textSize(13);
    text((holding ? "힘을 모으는 중 " : "파도가 빠지길 기다리는 중 ") + sec.toFixed(1) + "초 → 파도 크기 ×" + chargeToBig(sec).toFixed(2), 16, 28);
  }

}

function mousePressed() {
  last = createVector(mouseX, mouseY);
  if (mouseY < lineYAt(mouseX)) drawing = true;
}

function mouseDragged() {
  if (drawing) {
    marks.stroke(200); marks.strokeWeight(2);
    marks.line(last.x, last.y, mouseX, mouseY);
  }
  if (last) last.set(mouseX, mouseY);
}

function mouseReleased() { drawing = false; }
function doubleClicked() {
  boats.push(new Boat(mouseX, mouseY));
  if (boats.length > 25) boats.shift();
}
// 누른 시간(초)에 비례해 파도 크기 증가 (1초당 +0.3배, 최대 2배)
function chargeToBig(sec) { return 1 + min(sec * 0.3, 1.0); }
function keyPressed() {
  if (key === ' ') { if (spaceStart === null) spaceStart = millis(); return false; }
}
function keyReleased() {
  if (key === ' ' && spaceStart !== null) {
    nextBig = chargeToBig((millis() - spaceStart) / 1000);
    spaceStart = null;
    return false;
  }
}
// 전체화면 전환 등으로 창 크기가 바뀌어도 파도를 처음부터 다시 시작하지 않고,
// 지금 상태(선 위치·속도·쌓인 자국·그림)를 새 크기에 맞춰 이어간다
function windowResized() {
  let ow = width, oh = height;
  resizeCanvas(windowWidth, windowHeight);
  if (ow === width && oh === height) return;
  let ky = height / oh;
  base = height * 0.75;
  let resample = (arr, scale) => {
    let out = [];
    for (let x = 0; x <= width + STEP; x += STEP) {
      let src = constrain(round((x / width) * ow / STEP), 0, arr.length - 1);
      out.push(arr[src] * scale);
    }
    return out;
  };
  ys = resample(ys, ky); vs = resample(vs, ky); prevY = resample(prevY, ky);
  maxY = ys.map(() => height);
  skipTrace = true;
  let rescale = (g) => { let ng = createGraphics(width, height); ng.clear(); ng.image(g, 0, 0, width, height); g.remove(); return ng; };
  traces = rescale(traces);
  marks = rescale(marks);
  swept = rescale(swept);
}
