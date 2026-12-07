// 01. 추상 → 구체 : "모래사장 — 밀려오고, 끌고 간다"
// 선 하나였던 파도에 모래, 물의 깊이, 물거품, 모래알과 조개를 입혔다. 파도가 밀고, 빠지는 물이 당긴다.
// 위에서 내려다본 모래사장. 물가선은 목표 위치를 '스프링'처럼 따라가서
// 갑자기 튀지 않고 부드럽게 밀려왔다가 서서히 빠진다.
//
// 나도 밀당에 참여한다:
//  · 모래 위에서 드래그 → 모래에 선/글씨를 그린다. 파도가 닿으면 천천히 지워진다.
//  · 물 위에서 누르고 있기 → 손으로 파도를 막는다. 손 주변 물가선이 밀려난다.
//  · 더블클릭 → 조개껍데기를 놓는다. 파도가 끌고 간다.
//  · 마우스 휠 → 밀물 / 썰물 (해안선 높이)
//  · 스페이스바 → 다음 파도를 크게

const STEP = 6;
let cols, edge = [], edgeV = [], prevEdge = [], wet = [], grains = [];
let phase = 0, cycleLen = 600, big = 1, nextBig = 1, waveCount = 0;
let tide = 0, tideTarget = 0, shoreBase;
let marks, drawing = false, blocking = false, lastMouse;

class Grain {
  constructor(x, y, shell) {
    this.pos = createVector(x ?? random(width), y ?? random(height * 0.15, height * 0.85));
    this.vel = createVector(0, 0);
    this.shell = !!shell;
    this.c = this.shell ? color(250, 245, 235) : (random() < 0.15 ? color(245, 240, 230) : color(150, 120, 85));
    this.s = this.shell ? random(7, 11) : random(1.5, 3.5);
    this.rot = random(TWO_PI);
  }
  update() {
    let i = constrain(floor(this.pos.x / STEP), 0, cols - 1);
    if (this.pos.y > edge[i]) {
      // 물 속: 물가선이 움직이는 방향으로 끌려간다 (무거운 조개는 덜 끌려감)
      let flow = edge[i] - prevEdge[i];
      let k = this.shell ? 0.06 : 0.14;
      this.vel.y += flow * k;
      this.vel.x += (noise(this.pos.x * 0.01, frameCount * 0.01) - 0.5) * 0.12;
      this.rot += flow * 0.02;
    }
    this.vel.mult(0.88);
    this.pos.add(this.vel);
    this.pos.y = constrain(this.pos.y, height * 0.05, height + 20);
    if (this.pos.y > height + 10) {
      if (this.shell) this.dead = true;
      else this.pos = createVector(random(width), shoreY() + random(-40, 60));
    }
  }
  show() {
    noStroke(); fill(this.c);
    if (!this.shell) { circle(this.pos.x, this.pos.y, this.s); return; }
    push(); translate(this.pos.x, this.pos.y); rotate(this.rot);
    stroke(200, 180, 160); strokeWeight(0.8);
    arc(0, 0, this.s * 1.4, this.s * 1.6, PI, TWO_PI, PIE);
    for (let a = -2; a <= 2; a++) line(0, 0, a * this.s * 0.17, -this.s * 0.7);
    pop();
  }
}

function setup() {
  createCanvas(windowWidth, windowHeight);
  init();
}

function init() {
  cols = ceil(width / STEP) + 1;
  shoreBase = height * 0.78;
  edge = []; edgeV = []; prevEdge = []; wet = [];
  for (let i = 0; i < cols; i++) { edge.push(shoreBase); edgeV.push(0); prevEdge.push(shoreBase); wet.push(height); }
  grains = [];
  for (let i = 0; i < 700; i++) grains.push(new Grain());
  marks = createGraphics(width, height);
  marks.clear();
}

function shoreY() { return shoreBase + tide; }

// 한 번의 파도: 천천히 차오르고(밀기) → 잠깐 머물고 → 더 천천히 빠진다(당기기)
function surge(u) {
  if (u < 0.4) return 0.5 - 0.5 * cos(PI * (u / 0.4));            // 부드럽게 차오름
  if (u < 0.5) return 1;                                           // 머묾
  let k = (u - 0.5) / 0.5;
  return 1 - 1.12 * (0.5 - 0.5 * cos(PI * k));                     // 해안선 살짝 아래까지 빠짐
}

function draw() {
  tide = lerp(tide, tideTarget, 0.03);
  phase++;
  if (phase >= cycleLen) {
    phase = 0; waveCount++; big = nextBig; nextBig = 1;
    cycleLen = floor(random(520, 700));
  }
  let u = phase / cycleLen;
  let s = surge(u);

  for (let i = 0; i < cols; i++) {
    prevEdge[i] = edge[i];
    // 파도마다, 위치마다 조금씩 다른 도달 거리
    let reach = (height * 0.3) * big * (0.55 + noise(i * 0.02, waveCount * 0.7) * 0.75);
    // 파도 앞부분이 한 번에 오지 않고 옆으로 번지듯 살짝 시차를 둠
    let lag = (noise(i * 0.01, waveCount) - 0.5) * 0.08;
    let target = shoreY() - reach * surge(constrain(u - lag, 0, 0.999)) + sin(i * 0.12 + frameCount * 0.03) * 3;
    // 손으로 막기: 손 주변 물가선을 손보다 아래로 밀어냄
    if (blocking) {
      let dx = abs(i * STEP - mouseX);
      if (dx < 90) {
        let f = 0.5 + 0.5 * cos(PI * dx / 90);
        target = max(target, lerp(target, mouseY + 10, f));
      }
    }
    // 스프링: 목표를 관성 있게 따라감 → 훅 튀지 않음
    edgeV[i] += (target - edge[i]) * 0.02;
    edgeV[i] *= 0.86;
    edge[i] += edgeV[i];
    // 이웃과 살짝 섞어 물가선을 매끄럽게
    if (i > 0) edge[i] = lerp(edge[i], edge[i - 1], 0.15);
    if (edge[i] < wet[i]) wet[i] = edge[i];
    else wet[i] = min(wet[i] + 0.1, height);
  }

  // 파도가 닿은 곳의 모래 그림은 조금씩 지워짐
  marks.erase(14, 14);
  marks.noStroke();
  for (let i = 0; i < cols; i++) marks.rect(i * STEP, edge[i], STEP + 1, height - edge[i]);
  marks.noErase();

  // 마른 모래
  background(222, 204, 168);
  // 젖은 모래
  noStroke(); fill(170, 145, 110, 170);
  beginShape(); vertex(0, height);
  for (let i = 0; i < cols; i++) vertex(i * STEP, wet[i]);
  vertex(width, height); endShape(CLOSE);
  image(marks, 0, 0);

  grains = grains.filter(g => !g.dead);
  for (let g of grains) { g.update(); g.show(); }

  // 얕은 물
  for (let k = 0; k < 4; k++) {
    fill(40 + k * 5, 125 + k * 8, 150 + k * 5, 80 + k * 45);
    beginShape(); vertex(0, height);
    for (let i = 0; i < cols; i++) vertex(i * STEP, edge[i] + k * 18 + k * k * 6);
    vertex(width, height); endShape(CLOSE);
  }
  // 깊은 바다
  fill(30, 95, 125);
  beginShape(); vertex(0, height);
  for (let i = 0; i < cols; i++) vertex(i * STEP, max(edge[i] + 120, shoreY() + height * 0.12) + sin(i * 0.05 + frameCount * 0.02) * 6);
  vertex(width, height); endShape(CLOSE);
  // 물거품 선: 밀려올 때 두껍고, 빠질 때 가늘게
  let pushing = u < 0.45;
  stroke(255, 230); strokeWeight(pushing ? 3 : 1.6); noFill();
  beginShape();
  for (let i = 0; i < cols; i++) vertex(i * STEP, edge[i] + noise(i * 0.3, frameCount * 0.04) * 4);
  endShape();
  stroke(255, 120); strokeWeight(1);
  for (let i = 0; i < cols; i += 2) point(i * STEP + random(-2, 2), edge[i] + 6 + noise(i * 0.2, frameCount * 0.03) * 12);

  // 손
  if (blocking) {
    noFill(); stroke(255, 200); strokeWeight(1.5);
    circle(mouseX, mouseY, 26 + sin(frameCount * 0.2) * 3);
    stroke(255, 90); circle(mouseX, mouseY, 44);
  }

  noStroke(); fill(60, 45, 30, 160); textSize(12);
  text(u < 0.4 ? "밀려온다" : (u < 0.5 ? "머문다" : "끌고 간다"), 18, 26);
  text("모래 위 드래그: 그리기 · 물 위 누르기: 막기 · 더블클릭: 조개 · 휠: 밀물/썰물 · 스페이스: 큰 파도", 18, 44);
}

function inWater(x, y) {
  let i = constrain(floor(x / STEP), 0, cols - 1);
  return y > edge[i];
}

function mousePressed() {
  lastMouse = createVector(mouseX, mouseY);
  if (inWater(mouseX, mouseY)) blocking = true;
  else drawing = true;
}

function mouseDragged() {
  if (drawing) {
    // 모래에 손가락으로 긋는 선: 파인 곳(어두움) + 밀려난 모래(밝음)
    marks.stroke(120, 95, 65, 200); marks.strokeWeight(5);
    marks.line(lastMouse.x, lastMouse.y, mouseX, mouseY);
    marks.stroke(240, 225, 195, 160); marks.strokeWeight(1.5);
    marks.line(lastMouse.x + 3, lastMouse.y - 3, mouseX + 3, mouseY - 3);
  }
  lastMouse.set(mouseX, mouseY);
}

function mouseReleased() { drawing = false; blocking = false; }

function doubleClicked() {
  for (let k = 0; k < 3; k++) grains.push(new Grain(mouseX + random(-15, 15), mouseY + random(-15, 15), true));
}

function mouseWheel(e) {
  tideTarget = constrain(tideTarget + e.delta * 0.3, -height * 0.15, height * 0.12);
  return false;
}

function keyPressed() { if (key === ' ') nextBig = 1.6; }
function windowResized() { resizeCanvas(windowWidth, windowHeight); init(); }
