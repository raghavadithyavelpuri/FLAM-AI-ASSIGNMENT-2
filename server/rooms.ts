import { DrawingState } from './drawing-state';

export class RoomManager {
    private rooms: Map<string, DrawingState> = new Map();

    getRoom(roomId: string): DrawingState {
        if (!this.rooms.has(roomId)) {
            this.rooms.set(roomId, new DrawingState());
        }
        return this.rooms.get(roomId)!;
    }

    deleteRoom(roomId: string) {
        this.rooms.delete(roomId);
    }
}

export const roomManager = new RoomManager();
