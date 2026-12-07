// 02. 구체 → 추상 : "파도가 닿았던 자리"
// 물과 모래를 지우고, 파도가 가장 멀리 닿았던 선만 남긴다.
// 한 번 밀려올 때마다 그 높이의 선이 하나씩 종이에 새겨지고, 화면은 지워지지 않는다.
// 쌓인 선들은 등고선이나 나이테처럼 보인다 — 밀고 당김이 '시간'의 기록이 된다.
// 마우스 높이 = 밀물/썰물 (선이 새겨지는 기준 높이가 움직인다)
// 클릭: 그 자리에 돌을 놓는다 — 이후 파도는 돌을 피해 휘어진다
// 아무 키: 새 종이

const STEP = 5;
let paper, ys = [], vs = [], maxY = [], phase = 0, cycleLen = 300, n = 0, base;
let stones = [];

function setup() {
  createCanvas(windowWidth, windowHeight);
  paper = createGraphics(width, height);
  reset();
}

function reset() {
  paper.background(241, 236, 226);
  ys = []; vs = []; maxY = []; stones = []; n = 0; phase = 0;
  base = height * 0.85;
  for (let x = 0; x <= width + STEP; x += STEP) { ys.push(base); vs.push(0); maxY.push(base); }
}

function surge(u) {
  if (u < 0.4) return 0.5 - 0.5 * cos(PI * u / 0.4);
  if (u < 0.5) return 1;
  return 1 - (0.5 - 0.5 * cos(PI * (u - 0.5) / 0.5));
}

function draw() {
  // 마우스 높이로 밀물/썰물
  let tideTarget = (mouseX === 0 && mouseY === 0) ? height * 0.85 : map(mouseY, 0, height, height * 0.55, height * 0.95);
  base = lerp(base, tideTarget, 0.01);
  phase++;
  if (phase > cycleLen) {
    // 한 번의 파도가 끝나면 가장 멀리 닿은 선을 종이에 새긴다
    let c = color(20, 40, 60, map(n % 12, 0, 11, 60, 140));
    paper.noFill(); paper.stroke(c); paper.strokeWeight(n % 6 === 0 ? 1.4 : 0.7);
    paper.beginShape();
    for (let i = 0; i < maxY.length; i++) paper.vertex(i * STEP, maxY[i]);
    paper.endShape();
    for (let i = 0; i < maxY.length; i++) maxY[i] = height;
    phase = 0; n++; cycleLen = floor(random(260, 360));
  }
  let s = surge(phase / cycleLen);
  for (let i = 0; i < ys.length; i++) {
    let x = i * STEP;
    let reach = height * 0.35 * (0.5 + noise(i * 0.015, n * 0.5) * 0.8);
    let target = base - reach * s;
    // 돌: 물이 돌 위로 못 올라가고 돌 옆으로 갈라진다
    for (let st of stones) {
      let dx = abs(x - st.x);
      if (dx < st.r && target < st.y) target = lerp(target, st.y + st.r * 0.3, 1 - dx / st.r);
    }
    vs[i] += (target - ys[i]) * 0.025;
    vs[i] *= 0.85;
    ys[i] += vs[i];
    if (i > 0) ys[i] = lerp(ys[i], ys[i - 1], 0.12);
    maxY[i] = min(maxY[i], ys[i]);
  }
  image(paper, 0, 0);
  // 지금 움직이는 선 (아직 새겨지지 않음)
  noFill(); stroke(30, 90, 120, 140); strokeWeight(1);
  beginShape();
  for (let i = 0; i < ys.length; i++) vertex(i * STEP, ys[i]);
  endShape();
  noStroke(); fill(40, 40, 40);
  for (let st of stones) circle(st.x, st.y, 10);
  fill(40, 140); textSize(12);
  text(n + "번째 파도 · 마우스 높이: 밀물/썰물 · 클릭: 돌 놓기 · 아무 키: 새 종이", 18, 26);
}

function mousePressed() { stones.push({ x: mouseX, y: mouseY, r: 60 }); }
function keyPressed() { reset(); }
function windowResized() { resizeCanvas(windowWidth, windowHeight); paper = createGraphics(width, height); reset(); }
