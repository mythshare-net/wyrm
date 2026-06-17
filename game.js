// Wyrm - A Celtic Serpent Game

// Polyfill for roundRect (for older browser compatibility)
if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function(x, y, width, height, radius) {
        if (typeof radius === 'number') {
            radius = { tl: radius, tr: radius, br: radius, bl: radius };
        }
        this.moveTo(x + radius.tl, y);
        this.lineTo(x + width - radius.tr, y);
        this.quadraticCurveTo(x + width, y, x + width, y + radius.tr);
        this.lineTo(x + width, y + height - radius.br);
        this.quadraticCurveTo(x + width, y + height, x + width - radius.br, y + height);
        this.lineTo(x + radius.bl, y + height);
        this.quadraticCurveTo(x, y + height, x, y + height - radius.bl);
        this.lineTo(x, y + radius.tl);
        this.quadraticCurveTo(x, y, x + radius.tl, y);
        this.closePath();
    };
}

// Game constants
const GRID_SIZE = 20;
const GAME_SPEED = 150; // milliseconds between moves

// Food types - offerings gathered along the Gower coast (drawn procedurally)
const FOOD_TYPES = {
    COCKLE: { id: 'cockle', points: 1, name: 'Penclawdd Cockle' },
    SAMPHIRE: { id: 'samphire', points: 2, name: 'Marsh Samphire' },
    GULL_EGG: { id: 'egg', points: 3, name: "Gull's Egg" }
};

// Tide mechanic - the causeway to Worms Head floods as the tide rises
const TIDE_RISE_PER_STEP = 0.0045; // tide fills in ~33s of play at GAME_SPEED
const TIDE_RELIEF = 0.6;           // how much reaching the Blow Hole pushes the tide back
const BLOWHOLE_BONUS = 5;          // bonus offerings for reaching the Blow Hole

// Game state
let canvas, ctx;
let wyrm = [];
let direction = { x: 1, y: 0 };
let nextDirection = { x: 1, y: 0 };
let food = null;
let blowhole = null;
let tideLevel = 0;        // 0 (low tide, safe) .. 1 (cut off by the tide)
let score = 0;
let gameLoop = null;
let isGameRunning = false;

// Touch control state
let touchStartX = 0;
let touchStartY = 0;
const SWIPE_THRESHOLD = 30; // minimum distance for swipe

// Initialize the game
function init() {
    canvas = document.getElementById('gameCanvas');
    ctx = canvas.getContext('2d');
    
    // Set up event listeners
    document.getElementById('startBtn').addEventListener('click', startGame);
    document.getElementById('restartBtn').addEventListener('click', restartGame);
    document.addEventListener('keydown', handleKeyPress);
    
    // Touch controls for swipe gestures
    canvas.addEventListener('touchstart', handleTouchStart, { passive: false });
    canvas.addEventListener('touchmove', handleTouchMove, { passive: false });
    canvas.addEventListener('touchend', handleTouchEnd, { passive: false });
    
    // On-screen button controls
    setupOnScreenControls();
    
    // Draw initial state
    drawBoard();
}

// Start the game
function startGame() {
    document.getElementById('startScreen').classList.add('hidden');
    resetGame();
    isGameRunning = true;
    gameLoop = setInterval(gameStep, GAME_SPEED);
}

// Restart the game
function restartGame() {
    document.getElementById('gameOverScreen').classList.add('hidden');
    resetGame();
    isGameRunning = true;
    gameLoop = setInterval(gameStep, GAME_SPEED);
}

// Reset game state
function resetGame() {
    // Initialize wyrm slightly left of center to give more room
    const startX = Math.floor(canvas.width / GRID_SIZE / 4);
    const centerY = Math.floor(canvas.height / GRID_SIZE / 2);
    
    wyrm = [
        { x: startX, y: centerY },
        { x: startX - 1, y: centerY },
        { x: startX - 2, y: centerY }
    ];
    
    direction = { x: 1, y: 0 };
    nextDirection = { x: 1, y: 0 };
    score = 0;
    tideLevel = 0;
    updateScore();
    updateTide();
    spawnFood();
    spawnBlowhole();
}

// Handle keyboard input
function handleKeyPress(event) {
    if (!isGameRunning) return;
    
    const key = event.key.toLowerCase();
    
    // Prevent reversing direction
    switch (key) {
        case 'arrowup':
        case 'w':
            if (direction.y !== 1) {
                nextDirection = { x: 0, y: -1 };
            }
            event.preventDefault();
            break;
        case 'arrowdown':
        case 's':
            if (direction.y !== -1) {
                nextDirection = { x: 0, y: 1 };
            }
            event.preventDefault();
            break;
        case 'arrowleft':
        case 'a':
            if (direction.x !== 1) {
                nextDirection = { x: -1, y: 0 };
            }
            event.preventDefault();
            break;
        case 'arrowright':
        case 'd':
            if (direction.x !== -1) {
                nextDirection = { x: 1, y: 0 };
            }
            event.preventDefault();
            break;
    }
}

// Main game loop step
function gameStep() {
    direction = { ...nextDirection };

    // The tide rises with every step - reach the Blow Hole to push it back
    tideLevel += TIDE_RISE_PER_STEP;
    if (tideLevel >= 1) {
        tideLevel = 1;
        updateTide();
        gameOver('tide');
        return;
    }
    updateTide();

    // Calculate new head position
    const head = wyrm[0];
    const newHead = {
        x: head.x + direction.x,
        y: head.y + direction.y
    };

    // Check for collisions
    if (checkCollision(newHead)) {
        gameOver('rocks');
        return;
    }

    // Add new head
    wyrm.unshift(newHead);

    // Check if an offering is gathered (the wyrm grows)
    let grew = false;
    if (food && newHead.x === food.x && newHead.y === food.y) {
        score += food.type.points;
        updateScore();
        spawnFood();
        grew = true; // Wyrm grows by not removing the tail
    }

    // Check if the Blow Hole is reached (pushes the tide back, no growth)
    if (blowhole && newHead.x === blowhole.x && newHead.y === blowhole.y) {
        tideLevel = Math.max(0, tideLevel - TIDE_RELIEF);
        score += BLOWHOLE_BONUS;
        updateScore();
        updateTide();
        spawnBlowhole();
    }

    if (!grew) {
        // Remove tail
        wyrm.pop();
    }

    // Render
    render();
}

// Check for collisions with walls or self
function checkCollision(position) {
    const gridWidth = canvas.width / GRID_SIZE;
    const gridHeight = canvas.height / GRID_SIZE;
    
    // Wall collision
    if (position.x < 0 || position.x >= gridWidth ||
        position.y < 0 || position.y >= gridHeight) {
        return true;
    }
    
    // Self collision
    for (const segment of wyrm) {
        if (position.x === segment.x && position.y === segment.y) {
            return true;
        }
    }
    
    return false;
}

// Spawn food at random position
function spawnFood() {
    const gridWidth = canvas.width / GRID_SIZE;
    const gridHeight = canvas.height / GRID_SIZE;
    
    // Choose random offering with weighted probability
    const rand = Math.random();
    let foodType;
    if (rand < 0.6) {
        foodType = FOOD_TYPES.COCKLE;
    } else if (rand < 0.85) {
        foodType = FOOD_TYPES.SAMPHIRE;
    } else {
        foodType = FOOD_TYPES.GULL_EGG;
    }
    
    // Find empty position
    let newFood;
    let attempts = 0;
    do {
        newFood = {
            x: Math.floor(Math.random() * gridWidth),
            y: Math.floor(Math.random() * gridHeight),
            type: foodType
        };
        attempts++;
    } while (isPositionOccupied(newFood, { ignoreFood: true }) && attempts < 100);

    food = newFood;
}

// Spawn the Blow Hole at a random position (the wyrm's relief from the tide)
function spawnBlowhole() {
    const gridWidth = canvas.width / GRID_SIZE;
    const gridHeight = canvas.height / GRID_SIZE;

    let newBlowhole;
    let attempts = 0;
    do {
        newBlowhole = {
            x: Math.floor(Math.random() * gridWidth),
            y: Math.floor(Math.random() * gridHeight)
        };
        attempts++;
    } while (isPositionOccupied(newBlowhole, { ignoreBlowhole: true }) && attempts < 100);

    blowhole = newBlowhole;
}

// Check if position is occupied by the wyrm, an offering, or the Blow Hole
function isPositionOccupied(position, { ignoreFood = false, ignoreBlowhole = false } = {}) {
    for (const segment of wyrm) {
        if (position.x === segment.x && position.y === segment.y) {
            return true;
        }
    }
    if (!ignoreFood && food && position.x === food.x && position.y === food.y) {
        return true;
    }
    if (!ignoreBlowhole && blowhole && position.x === blowhole.x && position.y === blowhole.y) {
        return true;
    }
    return false;
}

// Update score display
function updateScore() {
    document.getElementById('score').textContent = score;
}

// Update the tide meter display
function updateTide() {
    const fill = document.getElementById('tideFill');
    if (!fill) return;
    fill.style.width = `${Math.round(tideLevel * 100)}%`;
    // Warn the player as the causeway floods
    fill.classList.toggle('tide-warning', tideLevel >= 0.7);
}

// Game over - reason is 'tide' (flooded causeway) or 'rocks' (collision)
function gameOver(reason) {
    isGameRunning = false;
    clearInterval(gameLoop);

    const title = document.getElementById('gameOverTitle');
    const message = document.getElementById('gameOverMessage');
    if (reason === 'tide') {
        title.textContent = 'Caught by the Tide';
        message.textContent = 'The causeway has flooded and the sea has claimed the wyrm. Many a wanderer has been stranded out on the Worm — even the poet Dylan Thomas.';
    } else {
        title.textContent = 'The Wyrm Rests';
        message.textContent = 'Dashed upon the limestone rocks, the sleeping sea-dragon settles once more into the headland.';
    }

    document.getElementById('finalScore').textContent = score;
    document.getElementById('gameOverScreen').classList.remove('hidden');
}

// ---- Weathered stone & sea palette ----
const PAL = {
    boardTop: '#2c3941',
    boardBottom: '#18222a',
    striation: 'rgba(120, 140, 140, 0.05)',
    grid: 'rgba(120, 150, 150, 0.07)',
    watermark: 'rgba(150, 170, 168, 0.07)',
    scaleLight: '#6f8c6e',
    scaleMid: '#42604d',
    scaleDark: '#1f3328',
    bronze: '#9c7a3c',
    bronzeLt: '#c8a85c',
    sand: '#c9b48a',
    sandDk: '#8f7c52',
    ember: '#cf5a2c'
};

// Render the game
function render() {
    drawBoard();

    // The rising sea
    drawTide();

    // The Blow Hole
    if (blowhole) {
        drawBlowhole(blowhole);
    }

    // Offerings of the coast
    if (food) {
        drawFood(food);
    }

    // The wyrm itself
    drawWyrm();
}

// Draw the rising tide as the sea creeping up the causeway from the bottom,
// with a restless, wavy waterline.
function drawTide() {
    if (tideLevel <= 0) return;

    const W = canvas.width;
    const H = canvas.height;
    const phase = Date.now() / 700;
    const seaTop = H - tideLevel * H;
    const amp = 3 + tideLevel * 2;

    // Wavy waterline as a path
    const waterline = (x) => seaTop + Math.sin(x / 34 + phase) * amp
                                  + Math.sin(x / 13 - phase * 1.6) * (amp * 0.4);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, waterline(0));
    for (let x = 0; x <= W; x += 6) ctx.lineTo(x, waterline(x));
    ctx.lineTo(W, H);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, seaTop - 8, 0, H);
    const high = tideLevel >= 0.7;
    grad.addColorStop(0, high ? 'rgba(96, 116, 120, 0.42)' : 'rgba(74, 110, 110, 0.34)');
    grad.addColorStop(1, high ? 'rgba(28, 44, 52, 0.74)' : 'rgba(20, 48, 60, 0.62)');
    ctx.fillStyle = grad;
    ctx.fill();

    // Foam crest
    ctx.beginPath();
    ctx.moveTo(0, waterline(0));
    for (let x = 0; x <= W; x += 6) ctx.lineTo(x, waterline(x));
    ctx.lineWidth = 2;
    ctx.strokeStyle = high ? 'rgba(225, 205, 180, 0.8)' : 'rgba(210, 226, 224, 0.7)';
    ctx.stroke();

    // A fainter swell line just below
    ctx.beginPath();
    for (let x = 0; x <= W; x += 6) ctx.lineTo(x, waterline(x) + 9 + Math.sin(x / 20 + phase) * 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(200, 218, 216, 0.18)';
    ctx.stroke();
    ctx.restore();
}

// Draw the Blow Hole - a churning foam vortex in the rock. Reaching it
// pushes the tide back, so its glow grows more urgent as the sea rises.
function drawBlowhole(bh) {
    const cx = bh.x * GRID_SIZE + GRID_SIZE / 2;
    const cy = bh.y * GRID_SIZE + GRID_SIZE / 2;
    const spin = Date.now() / 320;

    // Urgent glow
    const urgency = 0.28 + tideLevel * 0.55;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, GRID_SIZE);
    glow.addColorStop(0, `rgba(150, 205, 220, ${urgency})`);
    glow.addColorStop(1, 'rgba(150, 205, 220, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - GRID_SIZE, cy - GRID_SIZE, GRID_SIZE * 2, GRID_SIZE * 2);

    // Dark rocky mouth
    ctx.beginPath();
    ctx.arc(cx, cy, GRID_SIZE * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(12, 22, 26, 0.9)';
    ctx.fill();

    // Two foam spiral arms
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(spin);
    ctx.lineWidth = 1.6;
    for (let arm = 0; arm < 2; arm++) {
        ctx.beginPath();
        for (let a = 0; a <= Math.PI * 2.4; a += 0.25) {
            const r = 1.5 + a * 1.4;
            const px = Math.cos(a + arm * Math.PI) * r;
            const py = Math.sin(a + arm * Math.PI) * r;
            if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = arm === 0 ? 'rgba(226, 238, 240, 0.85)' : 'rgba(150, 190, 200, 0.6)';
        ctx.stroke();
    }
    ctx.restore();
}

// Draw the board: weathered limestone causeway with the Worms Head
// silhouette etched faintly across it, like an old chart of the place.
function drawBoard() {
    const W = canvas.width;
    const H = canvas.height;

    // Stone base
    const base = ctx.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, PAL.boardTop);
    base.addColorStop(1, PAL.boardBottom);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, W, H);

    // Faint diagonal striations in the rock
    ctx.strokeStyle = PAL.striation;
    ctx.lineWidth = 1;
    for (let i = -H; i < W; i += 26) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + H, H);
        ctx.stroke();
    }

    // Etched headland silhouette - the sleeping sea-dragon on the horizon
    ctx.save();
    ctx.fillStyle = PAL.watermark;
    headlandProfile(W * 0.06, H * 0.46, W * 0.88, H * 0.30);
    ctx.fill();
    ctx.strokeStyle = 'rgba(160, 178, 176, 0.10)';
    ctx.lineWidth = 1.5;
    headlandProfile(W * 0.06, H * 0.46, W * 0.88, H * 0.30);
    ctx.stroke();
    ctx.restore();

    // Subtle engraved grid
    ctx.strokeStyle = PAL.grid;
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += GRID_SIZE) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
    }
    for (let y = 0; y <= H; y += GRID_SIZE) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
    }
}

// Trace the profile of Worms Head: the humped back of a sleeping serpent -
// Inner Head, the dip of Devil's Bridge, rising to the higher Outer Head.
function headlandProfile(x0, baseY, w, h) {
    ctx.beginPath();
    ctx.moveTo(x0, baseY);
    // Inner Head (low, broad hump)
    ctx.quadraticCurveTo(x0 + w * 0.10, baseY - h * 0.62, x0 + w * 0.20, baseY - h * 0.30);
    // dip to Lower Neck
    ctx.quadraticCurveTo(x0 + w * 0.28, baseY - h * 0.04, x0 + w * 0.36, baseY - h * 0.34);
    // Middle Head
    ctx.quadraticCurveTo(x0 + w * 0.46, baseY - h * 0.72, x0 + w * 0.54, baseY - h * 0.40);
    // Devil's Bridge notch (deeper dip)
    ctx.quadraticCurveTo(x0 + w * 0.62, baseY + h * 0.02, x0 + w * 0.70, baseY - h * 0.30);
    // rise to the Outer Head (highest summit)
    ctx.quadraticCurveTo(x0 + w * 0.84, baseY - h * 1.02, x0 + w * 0.92, baseY - h * 0.46);
    // fall to the sea
    ctx.quadraticCurveTo(x0 + w * 0.97, baseY - h * 0.16, x0 + w, baseY);
    ctx.closePath();
}

// Draw the wyrm as a tapering, scaled stone serpent that flows through its turns.
function drawWyrm() {
    const len = wyrm.length;
    const pts = wyrm.map(s => ({
        x: s.x * GRID_SIZE + GRID_SIZE / 2,
        y: s.y * GRID_SIZE + GRID_SIZE / 2
    }));

    const headW = GRID_SIZE * 1.02;
    const tailW = GRID_SIZE * 0.42;
    const widthAt = (i) => {
        const t = len <= 1 ? 0 : i / (len - 1);
        return tailW + (headW - tailW) * (1 - t);
    };

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Dark underbody outline for definition
    strokeBody(pts, (i) => widthAt(i) + 3, PAL.scaleDark);

    // Main body, shaded along its length
    const bodyGrad = ctx.createLinearGradient(
        pts[0].x, pts[0].y, pts[len - 1].x, pts[len - 1].y);
    bodyGrad.addColorStop(0, PAL.scaleMid);
    bodyGrad.addColorStop(1, '#2c4636');
    strokeBody(pts, widthAt, bodyGrad);

    // Spine sheen
    strokeBody(pts, (i) => widthAt(i) * 0.30, 'rgba(150, 180, 150, 0.32)');

    // Etched scale rows
    drawScales(pts, widthAt);

    // The sculpted head
    if (len > 0) drawHead(pts[0]);
}

// Stroke the body as tapered, round-capped segments so joints blend on turns.
function strokeBody(pts, widthFn, style) {
    if (pts.length === 1) {
        ctx.beginPath();
        ctx.arc(pts[0].x, pts[0].y, widthFn(0) / 2, 0, Math.PI * 2);
        ctx.fillStyle = style;
        ctx.fill();
        return;
    }
    ctx.strokeStyle = style;
    for (let i = 0; i < pts.length - 1; i++) {
        ctx.lineWidth = (widthFn(i) + widthFn(i + 1)) / 2;
        ctx.beginPath();
        ctx.moveTo(pts[i].x, pts[i].y);
        ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
        ctx.stroke();
    }
}

// Etch faint scale rims down the body, each curving toward the head.
function drawScales(pts, widthFn) {
    ctx.strokeStyle = 'rgba(18, 38, 28, 0.32)';
    ctx.lineWidth = 1;
    for (let i = 2; i < pts.length; i++) {
        const p = pts[i];
        const prev = pts[i - 1];
        const fa = Math.atan2(prev.y - p.y, prev.x - p.x); // toward the head
        const r = widthFn(i) * 0.40;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, fa - 1.05, fa + 1.05);
        ctx.stroke();
    }
}

// Draw the serpent's head: a snouted, weathered-bronze wyrm head with
// swept-back horns, a scowling brow and narrow ember eyes.
function drawHead(head) {
    const ang = Math.atan2(direction.y, direction.x);
    const R = GRID_SIZE;
    const rx = R * 0.86; // long snout
    const ry = R * 0.50; // narrow

    ctx.save();
    ctx.translate(head.x, head.y);
    ctx.rotate(ang);

    // Sharp horns swept back behind the jaw
    ctx.fillStyle = PAL.bronze;
    for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(-rx * 0.05, s * ry * 0.5);
        ctx.quadraticCurveTo(-rx * 1.05, s * ry * 1.15, -rx * 1.55, s * ry * 0.72);
        ctx.quadraticCurveTo(-rx * 0.8, s * ry * 0.55, -rx * 0.05, s * ry * 0.12);
        ctx.closePath();
        ctx.fill();
    }

    // Tapered teardrop head, point forward (the snout)
    function headPath() {
        ctx.beginPath();
        ctx.moveTo(rx, 0);
        ctx.quadraticCurveTo(rx * 0.3, -ry, -rx * 0.6, -ry * 0.78);
        ctx.quadraticCurveTo(-rx, -ry * 0.5, -rx, 0);
        ctx.quadraticCurveTo(-rx, ry * 0.5, -rx * 0.6, ry * 0.78);
        ctx.quadraticCurveTo(rx * 0.3, ry, rx, 0);
        ctx.closePath();
    }
    const hg = ctx.createLinearGradient(-rx, 0, rx, 0);
    hg.addColorStop(0, PAL.scaleMid);
    hg.addColorStop(1, PAL.bronze);
    headPath();
    ctx.fillStyle = hg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = PAL.scaleDark;
    ctx.stroke();

    // Jaw seam down the centre
    ctx.strokeStyle = 'rgba(16, 28, 22, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rx * 0.95, 0);
    ctx.lineTo(-rx * 0.2, 0);
    ctx.stroke();

    // Scowling brow ridge
    ctx.strokeStyle = 'rgba(16, 28, 22, 0.6)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(rx * 0.5, -ry * 0.34);
    ctx.lineTo(rx * 0.12, 0);
    ctx.lineTo(rx * 0.5, ry * 0.34);
    ctx.stroke();

    // Nostrils near the snout tip
    ctx.fillStyle = 'rgba(15, 25, 20, 0.8)';
    for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(rx * 0.78, s * ry * 0.16, 1.1, 1.7, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    // Narrow ember eyes, set under the brow, gently smouldering
    const pulse = 0.55 + 0.35 * Math.abs(Math.sin(Date.now() / 520));
    for (const s of [-1, 1]) {
        const ex = rx * 0.30, ey = s * ry * 0.55;
        const eg = ctx.createRadialGradient(ex, ey, 0, ex, ey, 4);
        eg.addColorStop(0, `rgba(224, 116, 52, ${0.6 * pulse})`);
        eg.addColorStop(1, 'rgba(224, 116, 52, 0)');
        ctx.fillStyle = eg;
        ctx.fillRect(ex - 4, ey - 4, 8, 8);

        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(s * 0.5); // angle the almond toward the snout
        ctx.beginPath();
        ctx.ellipse(0, 0, 2.7, 1.4, 0, 0, Math.PI * 2);
        ctx.fillStyle = PAL.ember;
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(0, 0, 2.2, 0.5, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#190b05';
        ctx.fill();
        ctx.restore();
    }

    ctx.restore();
}

// Draw an offering of the coast, drawn by hand rather than as an emoji.
function drawFood(food) {
    const cx = food.x * GRID_SIZE + GRID_SIZE / 2;
    const cy = food.y * GRID_SIZE + GRID_SIZE / 2;

    // Soft contact shadow grounds the object on the stone
    ctx.beginPath();
    ctx.ellipse(cx, cy + GRID_SIZE * 0.34, GRID_SIZE * 0.32, GRID_SIZE * 0.11, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fill();

    switch (food.type.id) {
        case 'cockle': drawCockle(cx, cy); break;
        case 'samphire': drawSamphire(cx, cy); break;
        case 'egg': drawEgg(cx, cy); break;
    }
}

// A ribbed Penclawdd cockle shell
function drawCockle(cx, cy) {
    const r = GRID_SIZE * 0.44;
    ctx.save();
    ctx.translate(cx, cy + r * 0.35);

    const grad = ctx.createLinearGradient(0, -r, 0, 0);
    grad.addColorStop(0, PAL.sand);
    grad.addColorStop(1, PAL.sandDk);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, Math.PI * 1.15, Math.PI * 1.85);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(70, 55, 30, 0.7)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(90, 72, 40, 0.5)';
    for (let k = -3; k <= 3; k++) {
        const a = -Math.PI / 2 + k * 0.23;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.stroke();
    }
    ctx.restore();
}

// A sprig of marsh samphire
function drawSamphire(cx, cy) {
    ctx.save();
    ctx.translate(cx, cy + GRID_SIZE * 0.34);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#5f7d3f';

    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -GRID_SIZE * 0.72);
    ctx.stroke();

    ctx.lineWidth = 1.6;
    const branch = (y, dir, len) => {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(dir * len, y - len * 0.95);
        ctx.stroke();
    };
    branch(-GRID_SIZE * 0.16, -1, GRID_SIZE * 0.26);
    branch(-GRID_SIZE * 0.16, 1, GRID_SIZE * 0.26);
    branch(-GRID_SIZE * 0.40, -1, GRID_SIZE * 0.22);
    branch(-GRID_SIZE * 0.40, 1, GRID_SIZE * 0.22);

    ctx.strokeStyle = 'rgba(150, 190, 110, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -GRID_SIZE * 0.2);
    ctx.lineTo(0, -GRID_SIZE * 0.7);
    ctx.stroke();
    ctx.restore();
}

// A speckled gull's egg
function drawEgg(cx, cy) {
    const rx = GRID_SIZE * 0.27, ry = GRID_SIZE * 0.37;
    const grad = ctx.createRadialGradient(cx - rx * 0.3, cy - ry * 0.4, 1, cx, cy, ry);
    grad.addColorStop(0, '#efe6cf');
    grad.addColorStop(1, '#b8a87f');
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(80, 65, 40, 0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = 'rgba(70, 52, 30, 0.6)';
    const speckles = [[-0.3, -0.2, 1.2], [0.25, -0.4, 1.0], [0.1, 0.2, 1.4],
                      [-0.18, 0.42, 1.0], [0.34, 0.12, 0.9]];
    for (const [dx, dy, r] of speckles) {
        ctx.beginPath();
        ctx.arc(cx + dx * rx, cy + dy * ry, r, 0, Math.PI * 2);
        ctx.fill();
    }
}

// Touch event handlers for swipe gestures
function handleTouchStart(event) {
    event.preventDefault();
    const touch = event.touches[0];
    touchStartX = touch.clientX;
    touchStartY = touch.clientY;
}

function handleTouchMove(event) {
    event.preventDefault(); // Prevent scrolling
}

function handleTouchEnd(event) {
    event.preventDefault();
    if (!isGameRunning) return;
    
    const touch = event.changedTouches[0];
    const deltaX = touch.clientX - touchStartX;
    const deltaY = touch.clientY - touchStartY;
    
    // Determine swipe direction
    if (Math.abs(deltaX) > Math.abs(deltaY)) {
        // Horizontal swipe
        if (Math.abs(deltaX) > SWIPE_THRESHOLD) {
            if (deltaX > 0 && direction.x !== -1) {
                // Swipe right
                nextDirection = { x: 1, y: 0 };
            } else if (deltaX < 0 && direction.x !== 1) {
                // Swipe left
                nextDirection = { x: -1, y: 0 };
            }
        }
    } else {
        // Vertical swipe
        if (Math.abs(deltaY) > SWIPE_THRESHOLD) {
            if (deltaY > 0 && direction.y !== -1) {
                // Swipe down
                nextDirection = { x: 0, y: 1 };
            } else if (deltaY < 0 && direction.y !== 1) {
                // Swipe up
                nextDirection = { x: 0, y: -1 };
            }
        }
    }
}

// Set up on-screen control buttons
function setupOnScreenControls() {
    const controls = document.querySelectorAll('.control-btn');
    controls.forEach(button => {
        const handleControl = (e) => {
            e.preventDefault();
            if (!isGameRunning) return;
            
            const dir = button.dataset.direction;
            switch(dir) {
                case 'up':
                    if (direction.y !== 1) nextDirection = { x: 0, y: -1 };
                    break;
                case 'down':
                    if (direction.y !== -1) nextDirection = { x: 0, y: 1 };
                    break;
                case 'left':
                    if (direction.x !== 1) nextDirection = { x: -1, y: 0 };
                    break;
                case 'right':
                    if (direction.x !== -1) nextDirection = { x: 1, y: 0 };
                    break;
            }
        };
        
        button.addEventListener('click', handleControl);
        button.addEventListener('touchstart', handleControl);
    });
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', init);
