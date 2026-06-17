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

// Food types - offerings gathered along the Gower coast
const FOOD_TYPES = {
    COCKLE: { emoji: '🐚', points: 1, name: 'Penclawdd Cockle' },
    SAMPHIRE: { emoji: '🌱', points: 2, name: 'Marsh Samphire' },
    GULL_EGG: { emoji: '🥚', points: 3, name: "Gull's Egg" }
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
    drawGrid();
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

// Render the game
function render() {
    // Clear canvas - the exposed limestone causeway at low tide
    ctx.fillStyle = '#15252b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw grid pattern (subtle)
    drawGrid();

    // Draw the rising sea
    drawTide();

    // Draw the Blow Hole
    if (blowhole) {
        drawBlowhole(blowhole);
    }

    // Draw food
    if (food) {
        drawFood(food);
    }

    // Draw wyrm
    drawWyrm();
}

// Draw the rising tide as the sea creeping up the causeway from the bottom
function drawTide() {
    if (tideLevel <= 0) return;

    const seaHeight = tideLevel * canvas.height;
    const seaTop = canvas.height - seaHeight;

    const gradient = ctx.createLinearGradient(0, seaTop, 0, canvas.height);
    gradient.addColorStop(0, 'rgba(64, 164, 196, 0.25)');
    gradient.addColorStop(1, 'rgba(20, 70, 110, 0.55)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, seaTop, canvas.width, seaHeight);

    // Foamy waterline
    ctx.strokeStyle = tideLevel >= 0.7 ? 'rgba(255, 220, 180, 0.7)' : 'rgba(220, 240, 255, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, seaTop);
    ctx.lineTo(canvas.width, seaTop);
    ctx.stroke();
}

// Draw the Blow Hole - reaching it pushes the tide back
function drawBlowhole(bh) {
    const x = bh.x * GRID_SIZE;
    const y = bh.y * GRID_SIZE;

    // Glow intensifies as the tide rises, drawing the eye toward safety
    const urgency = 0.3 + tideLevel * 0.5;
    const glow = ctx.createRadialGradient(
        x + GRID_SIZE / 2, y + GRID_SIZE / 2, 0,
        x + GRID_SIZE / 2, y + GRID_SIZE / 2, GRID_SIZE
    );
    glow.addColorStop(0, `rgba(120, 200, 230, ${urgency})`);
    glow.addColorStop(1, 'rgba(120, 200, 230, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - GRID_SIZE / 2, y - GRID_SIZE / 2, GRID_SIZE * 2, GRID_SIZE * 2);

    ctx.font = `${GRID_SIZE - 2}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🌀', x + GRID_SIZE / 2, y + GRID_SIZE / 2 + 1);
}

// Draw subtle grid pattern
function drawGrid() {
    ctx.strokeStyle = 'rgba(90, 140, 150, 0.18)';
    ctx.lineWidth = 1;
    
    const gridWidth = canvas.width / GRID_SIZE;
    const gridHeight = canvas.height / GRID_SIZE;
    
    for (let x = 0; x <= gridWidth; x++) {
        ctx.beginPath();
        ctx.moveTo(x * GRID_SIZE, 0);
        ctx.lineTo(x * GRID_SIZE, canvas.height);
        ctx.stroke();
    }
    
    for (let y = 0; y <= gridHeight; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * GRID_SIZE);
        ctx.lineTo(canvas.width, y * GRID_SIZE);
        ctx.stroke();
    }
}

// Draw the wyrm with Celtic styling
function drawWyrm() {
    wyrm.forEach((segment, index) => {
        const x = segment.x * GRID_SIZE;
        const y = segment.y * GRID_SIZE;
        const isHead = index === 0;
        
        // Create gradient for each segment
        const gradient = ctx.createRadialGradient(
            x + GRID_SIZE / 2, y + GRID_SIZE / 2, 0,
            x + GRID_SIZE / 2, y + GRID_SIZE / 2, GRID_SIZE / 2
        );
        
        if (isHead) {
            // Golden head
            gradient.addColorStop(0, '#ffd700');
            gradient.addColorStop(0.5, '#d4af37');
            gradient.addColorStop(1, '#8b6914');
        } else {
            // Green body with gold tint
            const colorIntensity = 1 - (index / wyrm.length) * 0.4;
            gradient.addColorStop(0, `rgba(74, 130, 52, ${colorIntensity})`);
            gradient.addColorStop(0.7, `rgba(45, 90, 39, ${colorIntensity})`);
            gradient.addColorStop(1, `rgba(30, 61, 26, ${colorIntensity})`);
        }
        
        // Draw segment with rounded appearance
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.roundRect(x + 1, y + 1, GRID_SIZE - 2, GRID_SIZE - 2, 4);
        ctx.fill();
        
        // Add scale-like pattern
        ctx.strokeStyle = isHead ? 'rgba(255, 215, 0, 0.5)' : 'rgba(212, 175, 55, 0.3)';
        ctx.lineWidth = 1;
        ctx.stroke();
        
        // Draw eyes on head
        if (isHead) {
            drawEyes(x, y);
        }
    });
}

// Draw wyrm eyes
function drawEyes(x, y) {
    const eyeSize = 3;
    const eyeOffsetX = 5;
    const eyeOffsetY = 6;
    
    // Position eyes based on direction
    let leftEyeX, leftEyeY, rightEyeX, rightEyeY;
    
    if (direction.x === 1) { // Moving right
        leftEyeX = x + GRID_SIZE - eyeOffsetX;
        leftEyeY = y + eyeOffsetY;
        rightEyeX = x + GRID_SIZE - eyeOffsetX;
        rightEyeY = y + GRID_SIZE - eyeOffsetY;
    } else if (direction.x === -1) { // Moving left
        leftEyeX = x + eyeOffsetX;
        leftEyeY = y + eyeOffsetY;
        rightEyeX = x + eyeOffsetX;
        rightEyeY = y + GRID_SIZE - eyeOffsetY;
    } else if (direction.y === -1) { // Moving up
        leftEyeX = x + eyeOffsetY;
        leftEyeY = y + eyeOffsetX;
        rightEyeX = x + GRID_SIZE - eyeOffsetY;
        rightEyeY = y + eyeOffsetX;
    } else { // Moving down
        leftEyeX = x + eyeOffsetY;
        leftEyeY = y + GRID_SIZE - eyeOffsetX;
        rightEyeX = x + GRID_SIZE - eyeOffsetY;
        rightEyeY = y + GRID_SIZE - eyeOffsetX;
    }
    
    // Draw eyes
    ctx.fillStyle = '#8b0000';
    ctx.beginPath();
    ctx.arc(leftEyeX, leftEyeY, eyeSize, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(rightEyeX, rightEyeY, eyeSize, 0, Math.PI * 2);
    ctx.fill();
    
    // Eye shine
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.beginPath();
    ctx.arc(leftEyeX - 1, leftEyeY - 1, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(rightEyeX - 1, rightEyeY - 1, 1, 0, Math.PI * 2);
    ctx.fill();
}

// Draw food with emoji
function drawFood(food) {
    const x = food.x * GRID_SIZE;
    const y = food.y * GRID_SIZE;
    
    // Draw glow effect
    const glowGradient = ctx.createRadialGradient(
        x + GRID_SIZE / 2, y + GRID_SIZE / 2, 0,
        x + GRID_SIZE / 2, y + GRID_SIZE / 2, GRID_SIZE
    );
    glowGradient.addColorStop(0, 'rgba(212, 175, 55, 0.4)');
    glowGradient.addColorStop(1, 'rgba(212, 175, 55, 0)');
    ctx.fillStyle = glowGradient;
    ctx.fillRect(x - GRID_SIZE / 2, y - GRID_SIZE / 2, GRID_SIZE * 2, GRID_SIZE * 2);
    
    // Draw emoji
    ctx.font = `${GRID_SIZE - 4}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(food.type.emoji, x + GRID_SIZE / 2, y + GRID_SIZE / 2 + 1);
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
