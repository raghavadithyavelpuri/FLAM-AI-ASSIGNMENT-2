import express from 'express';
import { createServer } from 'http';
import { Server, Socket } from 'socket.io';
import path from 'path';
import { roomManager } from './rooms';
import { Stroke, Point } from './drawing-state';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
    cors: {
        origin: '*', // Allow all for simplicity in this exercise
    }
});

// Serve frontend build if in production, or let Vite proxy handle it in dev
app.use(express.static(path.join(__dirname, '../../dist/client')));

io.on('connection', (socket: Socket) => {
    console.log(`User connected: ${socket.id}`);

    // Join a default room or a specific room
    socket.on('join_room', ({ roomId, userName, color }) => {
        socket.join(roomId);
        const room = roomManager.getRoom(roomId);
        
        room.addUser({
            id: socket.id,
            name: userName,
            color,
            x: 0,
            y: 0
        });

        // Send current state to the newly joined user
        socket.emit('initial_state', {
            strokes: room.getStrokes(),
            users: room.getUsers()
        });

        // Broadcast to others that a user joined
        socket.to(roomId).emit('user_joined', room.getUsers());
    });

    socket.on('stroke_start', ({ roomId, stroke }: { roomId: string, stroke: Stroke }) => {
        const room = roomManager.getRoom(roomId);
        room.addStroke(stroke);
        socket.to(roomId).emit('stroke_start', stroke);
    });

    socket.on('stroke_point', ({ roomId, strokeId, point }: { roomId: string, strokeId: string, point: Point }) => {
        const room = roomManager.getRoom(roomId);
        room.addPointToStroke(strokeId, point);
        socket.to(roomId).emit('stroke_point', { strokeId, point });
    });

    socket.on('stroke_update', ({ roomId, strokeId, points }: { roomId: string, strokeId: string, points: Point[] }) => {
        const room = roomManager.getRoom(roomId);
        room.updateStrokePoints(strokeId, points);
        socket.to(roomId).emit('stroke_update', { strokeId, points });
    });

    socket.on('undo', ({ roomId }) => {
        const room = roomManager.getRoom(roomId);
        const undoneStrokeId = room.undo();
        if (undoneStrokeId) {
            io.to(roomId).emit('undo_performed', { strokeId: undoneStrokeId, state: room.getStrokes() });
        }
    });

    socket.on('redo', ({ roomId }) => {
        const room = roomManager.getRoom(roomId);
        const redoneStroke = room.redo();
        if (redoneStroke) {
            io.to(roomId).emit('redo_performed', { stroke: redoneStroke, state: room.getStrokes() });
        }
    });

    socket.on('cursor_move', ({ roomId, x, y }) => {
        const room = roomManager.getRoom(roomId);
        room.updateUserCursor(socket.id, x, y);
        socket.to(roomId).emit('cursor_moved', { userId: socket.id, x, y });
    });

    socket.on('client_ping', (timestamp) => {
        socket.emit('server_pong', timestamp);
    });

    socket.on('disconnecting', () => {
        for (const roomId of socket.rooms) {
            if (roomId !== socket.id) {
                const room = roomManager.getRoom(roomId);
                room.removeUser(socket.id);
                socket.to(roomId).emit('user_left', { userId: socket.id, users: room.getUsers() });
            }
        }
    });

    socket.on('disconnect', () => {
        console.log(`User disconnected: ${socket.id}`);
    });
});

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
});
