export interface Point {
    x: number;
    y: number;
}

export interface Stroke {
    id: string;
    userId: string;
    tool: 'brush' | 'eraser' | 'rect' | 'circle' | 'line' | 'text';
    color: string;
    width: number;
    points: Point[];
    text?: string;
}

export interface User {
    id: string;
    color: string;
    name: string;
    x: number;
    y: number;
}

export class DrawingState {
    private strokes: Stroke[] = [];
    private undoneStrokes: Stroke[] = []; // Stack of undone strokes
    private users: Map<string, User> = new Map();

    addStroke(stroke: Stroke) {
        this.strokes.push(stroke);
        // Clear redo stack on new action
        this.undoneStrokes = [];
    }

    addPointToStroke(strokeId: string, point: Point) {
        const stroke = this.strokes.find(s => s.id === strokeId);
        if (stroke) {
            stroke.points.push(point);
        }
    }

    updateStrokePoints(strokeId: string, points: Point[]) {
        const stroke = this.strokes.find(s => s.id === strokeId);
        if (stroke) {
            stroke.points = points;
        }
    }

    undo(): string | null {
        if (this.strokes.length > 0) {
            const stroke = this.strokes.pop()!;
            this.undoneStrokes.push(stroke);
            return stroke.id;
        }
        return null;
    }

    redo(): Stroke | null {
        if (this.undoneStrokes.length > 0) {
            const stroke = this.undoneStrokes.pop()!;
            this.strokes.push(stroke);
            return stroke;
        }
        return null;
    }

    getStrokes(): Stroke[] {
        return this.strokes;
    }

    addUser(user: User) {
        this.users.set(user.id, user);
    }

    removeUser(userId: string) {
        this.users.delete(userId);
    }

    updateUserCursor(userId: string, x: number, y: number) {
        const user = this.users.get(userId);
        if (user) {
            user.x = x;
            user.y = y;
        }
    }

    getUsers(): User[] {
        return Array.from(this.users.values());
    }
}
