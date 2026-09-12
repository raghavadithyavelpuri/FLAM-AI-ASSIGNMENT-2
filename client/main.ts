import { CanvasManager } from './canvas';
import { WebsocketManager } from './websocket';

// Simple random name generator
function generateRandomName() {
    const adjs = ['Happy', 'Sneaky', 'Fast', 'Clever', 'Brave'];
    const animals = ['Fox', 'Panda', 'Tiger', 'Penguin', 'Koala'];
    return `${adjs[Math.floor(Math.random() * adjs.length)]} ${animals[Math.floor(Math.random() * animals.length)]}`;
}

function generateRandomColor() {
    return '#' + Math.floor(Math.random()*16777215).toString(16).padStart(6, '0');
}

let wsManager: WebsocketManager;
const canvasManager = new CanvasManager('drawing-canvas');

// DOM Elements
const tools = {
    move: document.getElementById('tool-move') as HTMLButtonElement,
    brush: document.getElementById('tool-brush') as HTMLButtonElement,
    eraser: document.getElementById('tool-eraser') as HTMLButtonElement,
    rect: document.getElementById('tool-rect') as HTMLButtonElement,
    circle: document.getElementById('tool-circle') as HTMLButtonElement,
    line: document.getElementById('tool-line') as HTMLButtonElement,
    text: document.getElementById('tool-text') as HTMLButtonElement,
};

const colorPicker = document.getElementById('color-picker') as HTMLInputElement;
const widthPicker = document.getElementById('width-picker') as HTMLInputElement;
const widthDisplay = document.getElementById('width-display') as HTMLSpanElement;
const btnUndo = document.getElementById('btn-undo') as HTMLButtonElement;
const btnRedo = document.getElementById('btn-redo') as HTMLButtonElement;
const btnClear = document.getElementById('btn-clear') as HTMLButtonElement;
const btnSave = document.getElementById('btn-save') as HTMLButtonElement;
const userList = document.getElementById('user-list') as HTMLDivElement;
const cursorsContainer = document.getElementById('cursors-container') as HTMLDivElement;

const fpsDisplay = document.getElementById('fps-display') as HTMLSpanElement;
const pingDisplay = document.getElementById('ping-display') as HTMLSpanElement;


// Tool selection logic
function setActiveTool(toolName: keyof typeof tools) {
    Object.values(tools).forEach(btn => btn.classList.remove('active'));
    tools[toolName].classList.add('active');
    canvasManager.currentTool = toolName;
}

Object.keys(tools).forEach((key) => {
    const toolName = key as keyof typeof tools;
    tools[toolName].addEventListener('click', () => setActiveTool(toolName));
});

colorPicker.addEventListener('input', (e) => {
    canvasManager.currentColor = (e.target as HTMLInputElement).value;
});

widthPicker.addEventListener('input', (e) => {
    const width = parseInt((e.target as HTMLInputElement).value);
    canvasManager.currentWidth = width;
    widthDisplay.textContent = `${width}px`;
});

btnSave.addEventListener('click', () => {
    const dataUrl = canvasManager.getDataURL();
    const link = document.createElement('a');
    link.download = 'canvas.png';
    link.href = dataUrl;
    link.click();
});

btnClear.addEventListener('click', () => {
    canvasManager.setState([]); // Dev local clear
});

// FPS Logic
let lastFrameTime = performance.now();
let frameCount = 0;
function renderLoop() {
    const now = performance.now();
    frameCount++;
    if (now - lastFrameTime >= 1000) {
        fpsDisplay.textContent = frameCount.toString();
        frameCount = 0;
        lastFrameTime = now;
    }
    requestAnimationFrame(renderLoop);
}
requestAnimationFrame(renderLoop);


// Initialization
const ROOM_ID = 'default-room';
const USER_NAME = generateRandomName();
const USER_COLOR = generateRandomColor();
initWebsocket(ROOM_ID, USER_NAME, USER_COLOR);

function initWebsocket(roomId: string, userName: string, userColor: string) {
    wsManager = new WebsocketManager(roomId, userName, userColor);

    btnUndo.addEventListener('click', () => wsManager.emitUndo());
    btnRedo.addEventListener('click', () => wsManager.emitRedo());

    canvasManager.onStrokeStart = (stroke) => wsManager.emitStrokeStart(stroke);
    canvasManager.onStrokePoint = (strokeId, point) => wsManager.emitStrokePoint(strokeId, point);
    canvasManager.onCursorMove = (x, y) => wsManager.emitCursorMove(x, y);

    canvasManager.onStrokeUpdate = (strokeId, points) => wsManager.emitStrokeUpdate(strokeId, points);

    setTimeout(() => {
        canvasManager.userId = wsManager.getSocketId();
    }, 1000);

    wsManager.onInitialState = (strokes, users) => {
        canvasManager.setState(strokes);
        canvasManager.userId = wsManager.getSocketId();
        updateUserList(users);
    };

    wsManager.onStrokeStart = (stroke) => canvasManager.addExternalStroke(stroke);
    wsManager.onStrokePoint = (strokeId, point) => canvasManager.addExternalPoint(strokeId, point);
    wsManager.onStrokeUpdate = (strokeId, points) => canvasManager.updateExternalStroke(strokeId, points);
    wsManager.onUndoPerformed = (strokeId, state) => canvasManager.setState(state);
    wsManager.onRedoPerformed = (stroke, state) => canvasManager.setState(state);

    const activeCursors = new Map<string, HTMLDivElement>();
    wsManager.onCursorMoved = (userId, nx, ny) => {
        let cursor = activeCursors.get(userId);
        if (!cursor) {
            cursor = document.createElement('div');
            cursor.className = 'remote-cursor';
            cursor.style.backgroundColor = '#ccc'; 
            
            const label = document.createElement('div');
            label.className = 'remote-cursor-label';
            label.textContent = 'User'; 
            cursor.appendChild(label);
            
            cursorsContainer.appendChild(cursor);
            activeCursors.set(userId, cursor);
        }
        
        const canvasRect = document.getElementById('drawing-canvas')!.getBoundingClientRect();
        cursor.style.transform = `translate(${nx * canvasRect.width}px, ${ny * canvasRect.height}px)`;
    };

    wsManager.onUserJoined = updateUserList;
    wsManager.onUserLeft = (userId, users) => {
        const cursor = activeCursors.get(userId);
        if (cursor) {
            cursor.remove();
            activeCursors.delete(userId);
        }
        updateUserList(users);
    };

    function updateUserList(users: any[]) {
        userList.innerHTML = '';
        users.forEach(u => {
            const badge = document.createElement('div');
            badge.className = 'user-badge';
            badge.style.backgroundColor = u.color;
            badge.title = u.name;
            badge.textContent = u.name.charAt(0);
            userList.appendChild(badge);
            
            // Also try to update cursor labels if they exist
            const cursor = activeCursors.get(u.id);
            if (cursor && cursor.firstChild) {
                cursor.style.backgroundColor = u.color;
                cursor.firstChild.textContent = u.name;
            }
        });
    }

    // Ping loop
    setInterval(() => {
        wsManager.emitPing(Date.now());
    }, 2000);

    wsManager.onPong = (timestamp) => {
        const latency = Date.now() - timestamp;
        pingDisplay.textContent = latency.toString();
    };
}
