# Real-Time Collaborative Drawing Canvas

A vanilla JavaScript/TypeScript real-time collaborative drawing application powered by Node.js and Socket.io.

## Features
- **Real-Time Synchronization**: Instant drawing synchronization across all connected clients.
- **Global Undo/Redo**: Undo and redo states are maintained globally, ensuring consistent state across all users.
- **Conflict Resolution**: Path-based event sourcing inherently handles conflicts (latest stroke wins).
- **User Indicators**: Live remote cursors showing where other users are currently drawing.
- **Drawing Tools**: Brush and Eraser, with customizable width and color.

## Stack
- **Frontend**: Vanilla TypeScript + HTML5 Canvas (Vite for dev server/build)
- **Backend**: Node.js, Express, Socket.io (TypeScript)

## Setup Instructions

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the application:
   ```bash
   npm start
   ```
4. Open your browser and navigate to `http://localhost:3001` (or whichever port is shown).
5. Open a second window (incognito recommended) to the same URL to test multiplayer.

## Development

For hot-reloading development (Vite frontend + tsx backend):
```bash
npm run dev
```

## Known Limitations/Bugs
- **Eraser Implementation**: Currently, the eraser tool is implemented by drawing strokes in white (`#ffffff`). If the canvas background were changed, this approach would need to use `globalCompositeOperation = 'destination-out'` instead.
- **Touch Support**: Implemented but untested on all mobile browsers.
- **Undo Strategy**: Global Undo undoes the very last stroke drawn by *anyone*. This is what the assignment requested ("Works globally across all users"), but can lead to a confusing UX if a user clicks undo while another is drawing.

## Time Spent
Approximately 4 hours.
