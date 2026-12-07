// 00. 최소한의 표현 — 밀려오고, 끌려가는 선
// 파도를 선 하나로 줄였다. 선은 밀려 올라왔다가 머물고, 다시 끌려 내려간다.
// 밀어내는 힘(파도)과 끌어당기는 힘(빠지는 물)이 번갈아 이긴다.
// 선은 목표 위치를 스프링처럼 따라가서 관성이 있다.
// 마우스를 누르고 있으면 손이 선을 막는다.

let ys = [], vs = [], phase = 0, cycleLen = 480, n = 0;
const STEP = 8;

function setup() {
  createCanvas(windowWidth, windowHeight);
  for (let x = 0; x <= width + STEP; x += STEP) { ys.push(height * 0.75); vs.push(0); }
}

function surge(u) {
  if (u < 0.4) return 0.5 - 0.5 * cos(PI * u / 0.4);
  if (u < 0.5) return 1;
  return 1 - (0.5 - 0.5 * cos(PI * (u - 0.5) / 0.5));
}

function draw() {
  background(20);
  phase++;
  if (phase > cycleLen) { phase = 0; n++; }
  let s = surge(phase / cycleLen);
  stroke(235); strokeWeight(1.5); noFill();
  beginShape();
  for (let i = 0; i < ys.length; i++) {
    let x = i * STEP;
    let reach = height * 0.4 * (0.6 + noise(i * 0.02, n * 0.7) * 0.6);
    let target = height * 0.75 - reach * s;
    if (mouseIsPressed) {
      let dx = abs(x - mouseX);
      if (dx < 100) target = max(target, lerp(target, mouseY, 0.5 + 0.5 * cos(PI * dx / 100)));
    }
    vs[i] += (target - ys[i]) * 0.02;
    vs[i] *= 0.86;
    ys[i] += vs[i];
    vertex(x, ys[i]);
  }
  endShape();
}

function windowResized() { resizeCanvas(windowWidth, windowHeight); }
