import { io, Socket } from 'socket.io-client';
import type { Stroke, Point, User } from '../server/drawing-state';

export class WebsocketManager {
    private socket: Socket;
    private roomId: string;
    
    // Callbacks to UI and Canvas
    public onInitialState?: (strokes: Stroke[], users: User[]) => void;
    public onStrokeStart?: (stroke: Stroke) => void;
    public onStrokePoint?: (strokeId: string, point: Point) => void;
    public onStrokeUpdate?: (strokeId: string, points: Point[]) => void;
    public onUndoPerformed?: (strokeId: string, state: Stroke[]) => void;
    public onRedoPerformed?: (stroke: Stroke, state: Stroke[]) => void;
    public onUserJoined?: (users: User[]) => void;
    public onUserLeft?: (userId: string, users: User[]) => void;
    public onCursorMoved?: (userId: string, x: number, y: number) => void;
    public onPong?: (timestamp: number) => void;

    constructor(roomId: string, userName: string, color: string) {
        this.roomId = roomId;
        this.socket = io(); 

        this.setupListeners();
        
        this.socket.on('connect', () => {
            this.socket.emit('join_room', { roomId, userName, color });
        });
    }

    public getSocketId(): string {
        return this.socket.id || '';
    }

    private setupListeners() {
        this.socket.on('server_pong', (timestamp: number) => {
            if (this.onPong) this.onPong(timestamp);
        });

        this.socket.on('initial_state', ({ strokes, users }) => {
            if (this.onInitialState) this.onInitialState(strokes, users);
        });

        this.socket.on('user_joined', (users) => {
            if (this.onUserJoined) this.onUserJoined(users);
        });

        this.socket.on('user_left', ({ userId, users }) => {
            if (this.onUserLeft) this.onUserLeft(userId, users);
        });

        this.socket.on('stroke_start', (stroke: Stroke) => {
            if (this.onStrokeStart) this.onStrokeStart(stroke);
        });

        this.socket.on('stroke_point', ({ strokeId, point }) => {
            if (this.onStrokePoint) this.onStrokePoint(strokeId, point);
        });

        this.socket.on('stroke_update', ({ strokeId, points }) => {
            if (this.onStrokeUpdate) this.onStrokeUpdate(strokeId, points);
        });

        this.socket.on('undo_performed', ({ strokeId, state }) => {
            if (this.onUndoPerformed) this.onUndoPerformed(strokeId, state);
        });

        this.socket.on('redo_performed', ({ stroke, state }) => {
            if (this.onRedoPerformed) this.onRedoPerformed(stroke, state);
        });

        this.socket.on('cursor_moved', ({ userId, x, y }) => {
            if (this.onCursorMoved) this.onCursorMoved(userId, x, y);
        });
    }

    public emitStrokeStart(stroke: Stroke) {
        this.socket.emit('stroke_start', { roomId: this.roomId, stroke });
    }

    public emitStrokePoint(strokeId: string, point: Point) {
        this.socket.emit('stroke_point', { roomId: this.roomId, strokeId, point });
    }

    public emitStrokeUpdate(strokeId: string, points: Point[]) {
        this.socket.emit('stroke_update', { roomId: this.roomId, strokeId, points });
    }

    public emitUndo() {
        this.socket.emit('undo', { roomId: this.roomId });
    }

    public emitRedo() {
        this.socket.emit('redo', { roomId: this.roomId });
    }

    public emitCursorMove(x: number, y: number) {
        this.socket.emit('cursor_move', { roomId: this.roomId, x, y });
    }

    public emitPing(timestamp: number) {
        this.socket.emit('client_ping', timestamp);
    }
}
