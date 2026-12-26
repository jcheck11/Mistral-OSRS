const canvas = document.querySelector('#game');
const context = canvas.getContext('2d');
const status = document.querySelector('#status');
const keys = new Set();
const player = { x: 120, y: 240 };
const dummy = { x: 520, y: 240, hits: 0 };

window.addEventListener('keydown', (event) => {
  keys.add(event.key.toLowerCase());
  if (event.code === 'Space') {
    event.preventDefault();
    if (Math.hypot(player.x - dummy.x, player.y - dummy.y) < 150) {
      dummy.hits += 1;
      status.textContent = `Hits: ${dummy.hits}`;
    }
  }
});

window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));

function update() {
  const speed = 4;
  if (keys.has('w') || keys.has('arrowup')) player.y -= speed;
  if (keys.has('s') || keys.has('arrowdown')) player.y += speed;
  if (keys.has('a') || keys.has('arrowleft')) player.x -= speed;
  if (keys.has('d') || keys.has('arrowright')) player.x += speed;
  player.x = Math.max(20, Math.min(canvas.width - 20, player.x));
  player.y = Math.max(20, Math.min(canvas.height - 20, player.y));
}

function draw() {
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#d8c27a';
  context.beginPath();
  context.arc(player.x, player.y, 16, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#a65f45';
  context.fillRect(dummy.x - 18, dummy.y - 30, 36, 60);
  context.fillStyle = '#f4e7c3';
  context.font = '18px system-ui';
  context.fillText(`Training dummy — ${dummy.hits} hits`, 390, 60);
}

function frame() {
  update();
  draw();
  requestAnimationFrame(frame);
}

frame();
