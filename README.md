# Wyrm - The Sleeping Sea-Dragon of Gower 🐉

A snake game inspired by **Worms Head** (Welsh: *Pen Pyrod*), the mile-long tidal headland at the far west tip of the Gower Peninsula, by Rhossili Bay in South Wales.

## 🐉 The Legend

Worms Head takes its name from the Old English / Old Norse word **wyrm**, meaning *dragon* or *sea-serpent*. Viking sailors who passed the carboniferous-limestone headland thought it looked like a giant sea-serpent asleep upon the waves — and the booming, hissing **Blow Hole** on the Outer Head only convinced them the dragon was breathing.

The Worm is made of three islands in a line — the **Inner Head**, the **Middle Head** (with the collapsed sea-cave arch known as the **Devil's Bridge**), and the **Outer Head** — reached by a rocky causeway that is only safe to cross for about 2.5 hours either side of low tide. Cross too late and the rising sea cuts you off; the poet Dylan Thomas was once famously stranded out on the Worm.

In this game, *you are the wyrm* — the headland come to life.

## 🎮 How to Play

1. Open `index.html` in your web browser
2. Click "Cross the Causeway" to start
3. Control the wyrm using:
   - **Desktop**: Arrow Keys or WASD
   - **Mobile**: Swipe gestures or on-screen directional buttons
4. Gather offerings of the coast to grow and earn points
5. **Watch the tide** — reach the Blow Hole 🌀 to turn it back before it floods the causeway
6. Avoid hitting the walls or yourself!

## 🌊 The Tide

A tide meter rises continuously as you play — the sea creeping up the causeway from the bottom of the board. If it fills completely, the wyrm is **caught by the tide** and the game ends. Reaching the **Blow Hole 🌀** drives the sea back and earns a bonus, so plan your route between feeding and escaping the water.

## 🐚 Offerings of the Coast

| Item | Symbol | Points | Description |
|------|--------|--------|-------------|
| Penclawdd Cockle | 🐚 | +1 | Cockles raked from the Gower estuary sands |
| Marsh Samphire | 🌱 | +2 | Salty sea vegetable of the saltmarsh |
| Gull's Egg | 🥚 | +3 | A rare find among the cliffs |
| Blow Hole | 🌀 | +5 | Turns the tide back — your relief from the rising sea |

## 🎨 Art & Theme

A "weathered stone & sea" art direction rooted in the place and its past:
- The wyrm is drawn as a **tapering, scaled stone serpent** that flows through its
  turns, with a sculpted bronze head, swept horns and ember eyes — no cartoon snake.
- The board is a **weathered limestone causeway** with the silhouette of Worms Head
  (Inner Head, Devil's Bridge, Outer Head) etched faintly across it like an old chart.
- Offerings and the churning Blow Hole vortex are **hand-drawn on the canvas** rather
  than emoji.
- A muted palette of slate, sea-green, sandstone and aged bronze, with a cast-bronze
  frame and Roman-inscription titling (Cinzel) over a serif body (EB Garamond).
- The sea rises with a restless, foam-crested waterline as the tide turns.

## 🚀 Running the Game

Simply open `index.html` in any modern web browser. No server or installation required!

```bash
# Or use a local server for development
python -m http.server 8000
# Then visit http://localhost:8000
```

## 📁 Project Structure

```
wyrm/
├── index.html    # Main HTML file
├── styles.css    # Celtic-themed styling
├── game.js       # Game logic and rendering
└── README.md     # This file
```

## 🛠️ Technologies

- Pure HTML5, CSS3, and JavaScript
- HTML5 Canvas for game rendering
- Touch and swipe controls for mobile devices
- Responsive design with on-screen buttons
- No external dependencies

## 📱 Mobile Support

The game is fully optimized for mobile devices with:
- Touch/swipe gesture controls
- On-screen directional buttons
- Responsive canvas sizing
- Touch-optimized UI elements

## 📜 License

Open source - feel free to modify and share!
