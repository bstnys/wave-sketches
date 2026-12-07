// 00. 최소한의 표현 — 밀려오고, 끌려가는 선
// 파도를 선 하나로 줄였다. 선은 밀려 올라왔다가 머물고, 다시 끌려 내려간다.
// 밀어내는 힘(파도)과 끌어당기는 힘(빠지는 물)이 번갈아 이긴다.
// 선은 목표 위치를 스프링처럼 따라가서 관성이 있다.
//
// 인터랙션 (앞선 스케치들의 기능을 모두 이 선 위로 모았다)
//  · 선 위(마른 곳) 드래그 : 모래에 그리기 → 선이 닿으면 지워짐
//  · 선 아래(물) 누르기    : 손으로 막기 → 손 주변 선이 밀려남
//  · 더블클릭              : 점(조개)을 놓기 → 선이 끌고 감
//  · 스페이스 누르고 있기  : 파도가 빠진 상태에서 멈춰 힘을 모은다 (물이 조금 더 뒤로 물러남)
//                            떼는 순간 누른 시간에 비례해 큰 파도가 친다
//  · B 키                  : 숨 모드 — 누르면 들숨(빠짐), 떼면 날숨(밀려옴)
//  · 화면에는 파도가 가장 멀리 닿았던 선이 옅게 쌓인다
//  · 첫 클릭부터 파도 소리 (선이 빨리 움직일수록 크고 밝게)

const STEP = 6;
let ys = [], vs = [], prevY = [], maxY = [];
let phase = 0, cycleLen = 540, n = 0, big = 1, nextBig = 1;
let base, spaceStart = null, holdPull = 0;
let traces, marks, shells = [];
let drawing = false, blocking = false, last;
let breathMode = false, breathLevel = 0;
let started = false, noiseSrc, filt;

function setup() {
  createCanvas(windowWidth, windowHeight);
  init();
  filt = new p5.LowPass();
  noiseSrc = new p5.Noise('pink');
  noiseSrc.disconnect(); noiseSrc.connect(filt); noiseSrc.amp(0);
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

function lineYAt(x) { return ys[constrain(floor(x / STEP), 0, ys.length - 1)]; }

function draw() {
  background(20);
  let shore = base;

  // 스페이스를 누르고 있으면: 파도가 다 빠진 순간(주기 끝)에서 다음 파도를 붙잡아 둔다
  let holding = phase >= cycleLen && spaceStart !== null;
  // 붙잡고 있는 동안 물이 조금씩 더 뒤로 물러나며 힘을 모은다
  holdPull = lerp(holdPull, holding ? min((millis() - spaceStart) / 1000 * 25, 90) : 0, 0.05);

  // 파도 한 번이 끝나면 가장 멀리 닿은 선을 흔적으로 남긴다
  if (phase < cycleLen) phase++;
  else if (!holding) {
    traces.noFill(); traces.stroke(255, 28); traces.strokeWeight(1);
    traces.beginShape();
    for (let i = 0; i < maxY.length; i++) traces.vertex(i * STEP, maxY[i]);
    traces.endShape();
    for (let i = 0; i < maxY.length; i++) maxY[i] = height;
    phase = 0; n++; big = nextBig; nextBig = 1; cycleLen = floor(random(460, 620));
  }

  let s;
  if (breathMode) {
    breathLevel = lerp(breathLevel, mouseIsPressed ? 0 : 1, 0.02);
    s = breathLevel;
  } else s = surge(phase / cycleLen);

  let speed = 0;
  for (let i = 0; i < ys.length; i++) {
    let x = i * STEP;
    prevY[i] = ys[i];
    let reach = height * 0.4 * big * (0.6 + noise(i * 0.02, n * 0.7) * 0.6);
    let target = max(shore + holdPull - reach * s, height * 0.04); // 화면 위 끝을 넘지 않게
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
       + (started ? "" : " · 클릭하면 소리"), 16, height - 18);

  if (spaceStart !== null) {
    let sec = (millis() - spaceStart) / 1000;
    fill(255, 160); textSize(13);
    text((holding ? "힘을 모으는 중 " : "파도가 빠지길 기다리는 중 ") + sec.toFixed(1) + "초 → 파도 크기 ×" + chargeToBig(sec).toFixed(2), 16, 28);
  }

  if (started) {
    noiseSrc.amp(constrain(0.04 + speed * 0.3, 0, 0.5), 0.1);
    filt.freq(map(constrain(speed, 0, 2), 0, 2, 300, 2400));
  }
}

function mousePressed() {
  if (!started) { userStartAudio(); noiseSrc.start(); started = true; }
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
