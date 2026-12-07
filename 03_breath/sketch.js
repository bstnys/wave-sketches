// 03. 같은 구조, 다른 주제 : "파도는 숨이다"
// 밀려왔다 빠지는 반복은 숨과 같다. 파도가 빠질 때 들이쉬고, 밀려올 때 내쉰다.
// 가만히 있으면 바다가 혼자 숨 쉰다. 마우스를 누르고 있으면(들숨) 물이 빠지고,
// 떼면(날숨) 물이 밀려온다. 내 숨에 바다가 맞춰지고, 바다의 숨에 내가 맞춰진다.
// 소리: 걸러낸 노이즈로 만든 파도 소리. 물이 빠르게 움직일수록 크고 밝아진다.
// 처음 클릭 시 소리 켜짐

const STEP = 6;
let ys = [], vs = [], t = 0, started = false;
let noiseSrc, filt, lastInput = -99999, level = 0;

function setup() {
  createCanvas(windowWidth, windowHeight);
  for (let x = 0; x <= width + STEP; x += STEP) { ys.push(height * 0.7); vs.push(0); }
  filt = new p5.LowPass();
  noiseSrc = new p5.Noise('pink');
  noiseSrc.disconnect(); noiseSrc.connect(filt);
  noiseSrc.amp(0);
}

function draw() {
  // 사람이 숨을 쉬는 중이면 사람의 숨, 아니면 바다의 숨 (약 7초 주기)
  let human = millis() - lastInput < 4000;
  let target;
  if (mouseIsPressed) { target = 0; lastInput = millis(); }         // 들숨: 물이 빠짐
  else if (human) target = 1;                                        // 날숨: 물이 밀려옴
  else { t += deltaTime / 1000; target = 0.5 - 0.5 * cos(TWO_PI * t / 7); }
  level = lerp(level, target, mouseIsPressed || human ? 0.02 : 0.08);

  background(14, 26, 34);
  let speed = 0;
  for (let i = 0; i < ys.length; i++) {
    let reach = height * 0.45 * (0.7 + noise(i * 0.01, frameCount * 0.002) * 0.5);
    let tgt = height * 0.85 - reach * level;
    vs[i] += (tgt - ys[i]) * 0.02;
    vs[i] *= 0.87;
    ys[i] += vs[i];
    if (i > 0) ys[i] = lerp(ys[i], ys[i - 1], 0.1);
    speed += abs(vs[i]);
  }
  speed /= ys.length;

  // 물 (여러 겹)
  noStroke();
  for (let k = 0; k < 5; k++) {
    fill(40 + k * 6, 110 + k * 10, 140 + k * 8, 60 + k * 30);
    beginShape(); vertex(0, height);
    for (let i = 0; i < ys.length; i++) vertex(i * STEP, ys[i] + k * 22 + sin(i * 0.05 + frameCount * 0.02 + k) * 4);
    vertex(width, height); endShape(CLOSE);
  }
  stroke(235, 245, 250, 200); strokeWeight(1 + speed * 0.8); noFill();
  beginShape();
  for (let i = 0; i < ys.length; i++) vertex(i * STEP, ys[i] + noise(i * 0.2, frameCount * 0.04) * 4);
  endShape();

  // 숨 표시
  let inhale = vs[floor(ys.length / 2)] > 0;
  noStroke(); fill(220, 235, 240, 170); textSize(15); textAlign(CENTER);
  text(inhale ? "들이쉬고" : "내쉬고", width / 2, height * 0.2);
  textSize(12); fill(220, 235, 240, 110);
  text(!started ? "클릭해서 소리 켜기" : (human ? "당신의 숨" : "바다의 숨 · 누르고 있으면 들숨, 떼면 날숨"), width / 2, height * 0.2 + 24);
  textAlign(LEFT);

  // 소리: 물이 빨리 움직일수록 크고 밝게
  if (started) {
    noiseSrc.amp(constrain(0.05 + speed * 0.35, 0, 0.6), 0.1);
    filt.freq(map(constrain(speed, 0, 2), 0, 2, 300, 2400));
  }
}

function mousePressed() {
  if (!started) { userStartAudio(); noiseSrc.start(); started = true; }
  lastInput = millis();
}
function windowResized() { resizeCanvas(windowWidth, windowHeight); }
