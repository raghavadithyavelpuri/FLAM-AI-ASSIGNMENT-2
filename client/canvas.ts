import type { Stroke, Point } from '../server/drawing-state';

export class CanvasManager {
    private canvas: HTMLCanvasElement;
    private ctx: CanvasRenderingContext2D;
    private strokes: Stroke[] = [];
    private isDrawing = false;
    private previewStroke: Stroke | null = null;
    
    // Active tool state
    public currentTool: 'brush' | 'eraser' | 'rect' | 'circle' | 'line' | 'text' | 'move' = 'brush';
    public currentColor: string = '#000000';
    public currentWidth: number = 5;
    public currentStrokeId: string | null = null;
    public userId: string = '';

    // Move state
    private selectedStroke: Stroke | null = null;
    private dragStartPos: Point | null = null;
    private originalPoints: Point[] = [];

    // Callbacks
    public onStrokeStart?: (stroke: Stroke) => void;
    public onStrokePoint?: (strokeId: string, point: Point) => void;
    public onStrokeUpdate?: (strokeId: string, points: Point[]) => void;
    public onCursorMove?: (x: number, y: number) => void;

    constructor(canvasId: string) {
        this.canvas = document.getElementById(canvasId) as HTMLCanvasElement;
        this.ctx = this.canvas.getContext('2d', { willReadFrequently: true })!;
        
        this.resize();
        window.addEventListener('resize', () => this.resize());
        this.setupEventListeners();
    }

    private resize() {
        const rect = this.canvas.parentElement!.getBoundingClientRect();
        this.canvas.width = rect.width;
        this.canvas.height = rect.height;
        this.redrawAll();
    }

    private setupEventListeners() {
        this.canvas.addEventListener('mousedown', this.handleStart.bind(this));
        this.canvas.addEventListener('mousemove', this.handleMove.bind(this));
        this.canvas.addEventListener('mouseup', this.handleEnd.bind(this));
        this.canvas.addEventListener('mouseout', this.handleEnd.bind(this));

        this.canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.handleStart(this.getTouchPos(e.touches[0]));
        }, { passive: false });
        
        this.canvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
            this.handleMove(this.getTouchPos(e.touches[0]));
        }, { passive: false });
        
        this.canvas.addEventListener('touchend', (e) => {
            e.preventDefault();
            this.handleEnd();
        });
    }

    private getMousePos(evt: MouseEvent): Point {
        const rect = this.canvas.getBoundingClientRect();
        return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
    }

    private getTouchPos(touch: Touch): Point {
        const rect = this.canvas.getBoundingClientRect();
        return { x: touch.clientX - rect.left, y: touch.clientY - rect.top };
    }

    private uuid(): string {
        return Math.random().toString(36).substring(2) + Date.now().toString(36);
    }

    private hitTest(stroke: Stroke, pos: Point): boolean {
        if (stroke.tool === 'text' && stroke.text) {
            this.ctx.font = `${Math.max(16, stroke.width * 2)}px sans-serif`;
            const metrics = this.ctx.measureText(stroke.text);
            const h = Math.max(16, stroke.width * 2);
            const p = stroke.points[0];
            return pos.x >= p.x && pos.x <= p.x + metrics.width && pos.y >= p.y - h && pos.y <= p.y + h * 0.2;
        } else if (stroke.tool === 'rect') {
            if (stroke.points.length < 2) return false;
            const p1 = stroke.points[0];
            const p2 = stroke.points[1];
            return pos.x >= Math.min(p1.x, p2.x) && pos.x <= Math.max(p1.x, p2.x) && pos.y >= Math.min(p1.y, p2.y) && pos.y <= Math.max(p1.y, p2.y);
        } else if (stroke.tool === 'circle') {
            if (stroke.points.length < 2) return false;
            const p1 = stroke.points[0];
            const p2 = stroke.points[1];
            const r = Math.hypot(p2.x - p1.x, p2.y - p1.y);
            return Math.hypot(pos.x - p1.x, pos.y - p1.y) <= r;
        } else if (stroke.tool === 'brush' || stroke.tool === 'line') {
            for (const p of stroke.points) {
                if (Math.hypot(pos.x - p.x, pos.y - p.y) < stroke.width * 2) return true;
            }
        }
        return false;
    }

    private handleStart(evt: MouseEvent | Point) {
        const pos = evt instanceof MouseEvent ? this.getMousePos(evt) : evt;
        
        if (this.currentTool === 'move') {
            for (let i = this.strokes.length - 1; i >= 0; i--) {
                const stroke = this.strokes[i];
                if (this.hitTest(stroke, pos)) {
                    this.selectedStroke = stroke;
                    this.dragStartPos = pos;
                    this.originalPoints = stroke.points.map(p => ({ ...p }));
                    this.isDrawing = true;
                    return;
                }
            }
            return;
        }

        if (this.currentTool === 'text') {
            const input = document.createElement('input');
            input.type = 'text';
            input.style.position = 'absolute';
            input.style.left = `${pos.x}px`;
            input.style.top = `${pos.y - this.currentWidth}px`;
            input.style.font = `${Math.max(16, this.currentWidth * 2)}px sans-serif`;
            input.style.color = this.currentColor;
            input.style.background = 'white';
            input.style.border = '2px dashed #1890ff';
            input.style.outline = 'none';
            input.style.padding = '4px 8px';
            input.style.borderRadius = '4px';
            input.style.zIndex = '1000';
            input.style.minWidth = '100px';
            input.placeholder = 'Type here...';
            
            this.canvas.parentElement!.appendChild(input);
            // Delay focus slightly to ensure the browser doesn't immediately blur it from the ongoing click event
            setTimeout(() => input.focus(), 50);

            let isFinished = false;
            const finishText = () => {
                if (isFinished) return;
                isFinished = true;
                if (input.value.trim()) {
                    const newStroke: Stroke = {
                        id: this.uuid(),
                        userId: this.userId,
                        tool: 'text',
                        color: this.currentColor,
                        width: this.currentWidth,
                        points: [pos],
                        text: input.value
                    };
                    this.strokes.push(newStroke);
                    this.redrawAll();
                    if (this.onStrokeStart) this.onStrokeStart(newStroke);
                }
                input.remove();
            };

            input.addEventListener('blur', finishText);
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    finishText();
                }
            });
            return;
        }

        this.isDrawing = true;
        this.currentStrokeId = this.uuid();
        
        const newStroke: Stroke = {
            id: this.currentStrokeId,
            userId: this.userId,
            tool: this.currentTool,
            color: this.currentTool === 'eraser' ? '#ffffff' : this.currentColor,
            width: this.currentWidth,
            points: [pos]
        };

        if (this.currentTool === 'brush' || this.currentTool === 'eraser') {
            this.strokes.push(newStroke);
            this.drawPoint(pos.x, pos.y, newStroke.width, newStroke.color);
            if (this.onStrokeStart) this.onStrokeStart(newStroke);
        } else {
            // It's a shape tool, use preview mode
            newStroke.points.push({...pos}); // Add end point
            this.previewStroke = newStroke;
        }
    }

    private handleMove(evt: MouseEvent | Point) {
        const pos = evt instanceof MouseEvent ? this.getMousePos(evt) : evt;
        
        if (this.onCursorMove) {
            this.onCursorMove(pos.x / this.canvas.width, pos.y / this.canvas.height);
        }

        if (!this.isDrawing) return;

        if (this.currentTool === 'move' && this.selectedStroke && this.dragStartPos) {
            const dx = pos.x - this.dragStartPos.x;
            const dy = pos.y - this.dragStartPos.y;
            this.selectedStroke.points = this.originalPoints.map(p => ({
                x: p.x + dx,
                y: p.y + dy
            }));
            this.redrawAll();
            
            // Throttle emitStrokeUpdate in production, but we'll just emit it here
            if (this.onStrokeUpdate) {
                this.onStrokeUpdate(this.selectedStroke.id, this.selectedStroke.points);
            }
            return;
        }

        if (!this.currentStrokeId) return;

        if (this.currentTool === 'brush' || this.currentTool === 'eraser') {
            const currentStroke = this.strokes.find(s => s.id === this.currentStrokeId);
            if (!currentStroke) return;

            currentStroke.points.push(pos);
            const prevPos = currentStroke.points[currentStroke.points.length - 2];
            this.drawSegment(prevPos, pos, currentStroke.color, currentStroke.width);

            if (this.onStrokePoint) this.onStrokePoint(this.currentStrokeId, pos);
        } else if (this.previewStroke) {
            // Update preview end point
            this.previewStroke.points[1] = pos;
            this.redrawAll();
        }
    }

    private handleEnd() {
        if (!this.isDrawing) return;
        this.isDrawing = false;

        if (this.currentTool === 'move') {
            this.selectedStroke = null;
            this.dragStartPos = null;
            this.originalPoints = [];
            return;
        }

        if (this.previewStroke && (this.currentTool === 'rect' || this.currentTool === 'circle' || this.currentTool === 'line')) {
            this.strokes.push(this.previewStroke);
            if (this.onStrokeStart) this.onStrokeStart(this.previewStroke);
            this.previewStroke = null;
            this.redrawAll();
        }
        this.currentStrokeId = null;
    }

    private drawPoint(x: number, y: number, width: number, color: string) {
        this.ctx.beginPath();
        this.ctx.fillStyle = color;
        this.ctx.arc(x, y, width / 2, 0, Math.PI * 2);
        this.ctx.fill();
        this.ctx.closePath();
    }

    private drawSegment(p1: Point, p2: Point, color: string, width: number) {
        this.ctx.beginPath();
        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = width;
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';
        this.ctx.moveTo(p1.x, p1.y);
        this.ctx.lineTo(p2.x, p2.y);
        this.ctx.stroke();
        this.ctx.closePath();
    }

    private drawStroke(stroke: Stroke) {
        if (stroke.points.length === 0) return;
        
        this.ctx.strokeStyle = stroke.color;
        this.ctx.fillStyle = stroke.color;
        this.ctx.lineWidth = stroke.width;
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';

        if (stroke.tool === 'brush' || stroke.tool === 'eraser') {
            if (stroke.points.length === 1) {
                this.drawPoint(stroke.points[0].x, stroke.points[0].y, stroke.width, stroke.color);
                return;
            }
            this.ctx.beginPath();
            this.ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
            for (let i = 1; i < stroke.points.length; i++) {
                this.ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
            }
            this.ctx.stroke();
            this.ctx.closePath();
        } else if (stroke.tool === 'line') {
            if (stroke.points.length >= 2) {
                this.ctx.beginPath();
                this.ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
                this.ctx.lineTo(stroke.points[1].x, stroke.points[1].y);
                this.ctx.stroke();
                this.ctx.closePath();
            }
        } else if (stroke.tool === 'rect') {
            if (stroke.points.length >= 2) {
                const p1 = stroke.points[0];
                const p2 = stroke.points[1];
                this.ctx.strokeRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
            }
        } else if (stroke.tool === 'circle') {
            if (stroke.points.length >= 2) {
                const p1 = stroke.points[0];
                const p2 = stroke.points[1];
                const radius = Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2));
                this.ctx.beginPath();
                this.ctx.arc(p1.x, p1.y, radius, 0, Math.PI * 2);
                this.ctx.stroke();
                this.ctx.closePath();
            }
        } else if (stroke.tool === 'text') {
            if (stroke.text) {
                this.ctx.font = `${Math.max(16, stroke.width * 2)}px sans-serif`;
                this.ctx.fillText(stroke.text, stroke.points[0].x, stroke.points[0].y);
            }
        }
    }

    public redrawAll() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        for (const stroke of this.strokes) {
            this.drawStroke(stroke);
        }
        if (this.previewStroke) {
            this.drawStroke(this.previewStroke);
        }
    }

    public setState(strokes: Stroke[]) {
        this.strokes = strokes;
        this.redrawAll();
    }

    public addExternalStroke(stroke: Stroke) {
        this.strokes.push(stroke);
        // Only draw the new stroke if we aren't currently previewing
        if (this.previewStroke) {
            this.redrawAll();
        } else {
            this.drawStroke(stroke);
        }
    }

    public addExternalPoint(strokeId: string, point: Point) {
        const stroke = this.strokes.find(s => s.id === strokeId);
        if (stroke) {
            const lastPoint = stroke.points[stroke.points.length - 1];
            stroke.points.push(point);
            if (!this.previewStroke) {
                if (lastPoint) {
                    this.drawSegment(lastPoint, point, stroke.color, stroke.width);
                } else {
                    this.drawPoint(point.x, point.y, stroke.width, stroke.color);
                }
            } else {
                this.redrawAll();
            }
        }
    }

    public updateExternalStroke(strokeId: string, points: Point[]) {
        const stroke = this.strokes.find(s => s.id === strokeId);
        if (stroke) {
            stroke.points = points;
            this.redrawAll();
        }
    }

    public getDataURL() {
        // Create a temporary canvas to draw the white background (since our actual canvas is transparent)
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = this.canvas.width;
        tempCanvas.height = this.canvas.height;
        const tCtx = tempCanvas.getContext('2d')!;
        
        tCtx.fillStyle = '#ffffff';
        tCtx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);
        tCtx.drawImage(this.canvas, 0, 0);
        
        return tempCanvas.toDataURL('image/png');
    }
}
