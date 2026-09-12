# Architecture Document

## Data Flow Diagram

```mermaid
sequenceDiagram
    participant User A
    participant Server
    participant User B

    User A->>Server: join_room { userName, color }
    Server->>User A: initial_state { strokes[], users[] }
    Server->>User B: user_joined { users[] }

    User A->>Server: cursor_move { x, y }
    Server->>User B: cursor_moved { userId, x, y }

    Note over User A: Mousedown
    User A->>User A: draw local dot
    User A->>Server: stroke_start { stroke data }
    Server->>User B: stroke_start { stroke data }

    Note over User A: Mousemove
    User A->>User A: draw local segment
    User A->>Server: stroke_point { strokeId, point }
    Server->>User B: stroke_point { strokeId, point }
```

## WebSocket Protocol

We use `socket.io` for reliable pub/sub real-time events.
- `join_room`: Client requests to join a canvas. Returns `initial_state` and broadcasts `user_joined`.
- `stroke_start`: Client starts a new path. Includes `id, userId, tool, color, width, points`.
- `stroke_point`: Client continues drawing. Includes `strokeId` and `point: {x,y}`.
- `undo` / `redo`: Client requests history mutation. Returns `undo_performed` / `redo_performed` with the updated state array.
- `cursor_move`: Emits normalized (0-1) coordinates. Broadcasts `cursor_moved`.

## Undo/Redo Strategy & Conflict Resolution

### Event Sourcing
Instead of synchronizing pixel data or relying on `getImageData` (which is heavy and prone to conflicts), we synchronize **actions (strokes)**.
The state of the canvas is purely a function of an array of `Stroke` objects.

### Global Undo/Redo
The server maintains:
1. `strokes`: An array of currently active strokes.
2. `undoneStrokes`: A stack (array) of undone strokes.

When an `undo` event is received, the server pops the last stroke from `strokes` and pushes it to `undoneStrokes`. It then broadcasts the new `strokes` array to all clients, who clear their canvas and redraw all remaining strokes.
When a `redo` event is received, the server pops from `undoneStrokes`, pushes to `strokes`, and broadcasts.
When a *new* stroke is started, the `undoneStrokes` stack is cleared, breaking the redo chain (standard behavior in most apps).

### Conflict Resolution
By using Event Sourcing, conflict resolution is inherently solved:
- If User A and User B draw at the exact same time, the server will receive `stroke_start` and `stroke_point` events concurrently.
- Since a Stroke is self-contained with its own unique `id`, interleaving points between two different strokes causes no visual issues.
- The server appends them in the order received. "Latest stroke wins" overlapping pixels.

## Performance Decisions

1. **Local Drawing First (Zero Latency)**: When a user draws, the segment is immediately rendered to the canvas *before* the socket event is sent or acknowledged. This guarantees a smooth 60fps local drawing experience unaffected by network latency.
2. **Differential Redrawing**: When actively receiving a `stroke_point` from a remote user, we do *not* clear and redraw the entire canvas. We simply draw the new line segment from the last known point to the new point.
3. **Normalized Cursors**: Instead of broadcasting absolute pixel coordinates for cursors (which break if users have different screen sizes), we broadcast normalized coordinates (`x / width`, `y / height`).
4. **Debouncing (Future Improvement)**: For production, `cursor_move` events should be throttled/debounced to e.g. 30Hz to save bandwidth.

## Why Socket.io over Native WebSockets?
While native WebSockets (`ws`) are great, `socket.io` was chosen because:
1. **Rooms**: It provides built-in isolated pub/sub channels (`rooms`), making it trivial to support multiple isolated canvases.
2. **Reconnection**: Automatic reconnects and buffering during brief network blips.
3. **Broadcasting**: Built-in `.to(roomId).emit()` simplifies sending events to everyone except the sender.
