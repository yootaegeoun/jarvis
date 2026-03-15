/**
 * JARVIS Sync Engine — 로컬 → G드라이브 백그라운드 자동 동기화
 * 
 * 동작 원리:
 * 1. storage.ts에서 파일 저장 시 싱크 큐에 등록
 * 2. 30초 주기로 네트워크 연결 확인
 * 3. 연결 시 pending 파일들을 G드라이브로 복사
 * 4. 성공 시 로컬 파일 삭제 (D드라이브 경량 유지)
 */
import fs from 'fs';
import path from 'path';
import dns from 'dns';

// ======= 설정 =======
const LOCAL_DATA_ROOT = 'D:\\My_project\\jarvis\\data';
const REMOTE_DATA_ROOT = 'G:\\내 드라이브\\My_project\\jarvis\\data';
const SYNC_QUEUE_PATH = path.join(LOCAL_DATA_ROOT, 'syncQueue.json');
const SYNC_INTERVAL_MS = 30_000;  // 30초
const MAX_RETRY = 5;

// ======= 타입 =======
export interface SyncItem {
    id: string;             // 고유 ID (timestamp 기반)
    localPath: string;      // D:\...\data\chats\2026-03-12\session_xxx.jsonl
    remotePath: string;     // G:\내 드라이브\...\chats\2026-03-12\session_xxx.jsonl
    type: 'chat' | 'snapshot' | 'analysis' | 'video';
    fileSize: number;       // bytes
    createdAt: string;      // ISO timestamp
    retryCount: number;
    status: 'pending' | 'syncing' | 'synced' | 'failed';
    lastError?: string;
}

export interface SyncStatus {
    isRunning: boolean;
    isOnline: boolean;
    gDriveMounted: boolean;
    pendingCount: number;
    syncedCount: number;
    failedCount: number;
    lastSyncAt: string | null;
    totalPendingBytes: number;
}

// ======= 싱크 큐 관리 =======

let syncQueue: SyncItem[] = [];
let syncTimer: ReturnType<typeof setInterval> | null = null;
let isCurrentlySyncing = false;
let lastSyncAt: string | null = null;
let totalSynced = 0;

/** 싱크 큐를 디스크에서 로드 */
function loadQueue(): void {
    try {
        if (fs.existsSync(SYNC_QUEUE_PATH)) {
            const data = fs.readFileSync(SYNC_QUEUE_PATH, 'utf-8');
            syncQueue = JSON.parse(data);
            // 서버 재시작 시 syncing → pending으로 복원
            syncQueue.forEach(item => {
                if (item.status === 'syncing') item.status = 'pending';
            });
            console.log(`[SyncEngine] 큐 로드: ${syncQueue.length}건 (pending: ${syncQueue.filter(i => i.status === 'pending').length})`);
        }
    } catch (err) {
        console.warn('[SyncEngine] 큐 로드 실패, 새 큐 생성:', err);
        syncQueue = [];
    }
}

/** 싱크 큐를 디스크에 저장 */
function saveQueue(): void {
    try {
        const dir = path.dirname(SYNC_QUEUE_PATH);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(SYNC_QUEUE_PATH, JSON.stringify(syncQueue, null, 2), 'utf-8');
    } catch (err) {
        console.warn('[SyncEngine] 큐 저장 실패:', err);
    }
}

/** 로컬 경로 → 리모트 경로 변환 */
function toRemotePath(localPath: string): string {
    // D:\My_project\jarvis\data\chats\... → G:\내 드라이브\My_project\jarvis\data\chats\...
    const relativePath = localPath.replace(LOCAL_DATA_ROOT, '');
    return path.join(REMOTE_DATA_ROOT, relativePath);
}

/** 싱크 큐에 파일 등록 */
export function enqueue(localPath: string, type: SyncItem['type']): void {
    // 이미 등록된 파일이면 무시
    const existing = syncQueue.find(i => i.localPath === localPath && i.status !== 'synced');
    if (existing) return;

    let fileSize = 0;
    try {
        fileSize = fs.statSync(localPath).size;
    } catch { /* 파일 없으면 0 */ }

    const item: SyncItem = {
        id: `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        localPath,
        remotePath: toRemotePath(localPath),
        type,
        fileSize,
        createdAt: new Date().toISOString(),
        retryCount: 0,
        status: 'pending',
    };

    syncQueue.push(item);
    saveQueue();
    console.log(`[SyncEngine] 큐 등록: ${type} → ${path.basename(localPath)} (${(fileSize / 1024).toFixed(1)}KB)`);
}

// ======= 네트워크 감지 =======

/** 인터넷 연결 확인 (DNS lookup) */
function checkOnline(): Promise<boolean> {
    return new Promise((resolve) => {
        dns.resolve('google.com', (err) => {
            resolve(!err);
        });
    });
}

/** G드라이브 마운트 확인 */
function checkGDriveMounted(): boolean {
    return fs.existsSync('G:\\내 드라이브');
}

// ======= 싱크 실행 =======

/** 단일 파일 싱크 */
async function syncFile(item: SyncItem): Promise<boolean> {
    try {
        // 로컬 파일 존재 확인
        if (!fs.existsSync(item.localPath)) {
            console.warn(`[SyncEngine] 로컬 파일 없음 (이미 삭제?): ${item.localPath}`);
            item.status = 'synced'; // 이미 없으면 완료 처리
            return true;
        }

        // 리모트 디렉토리 생성
        const remoteDir = path.dirname(item.remotePath);
        if (!fs.existsSync(remoteDir)) {
            fs.mkdirSync(remoteDir, { recursive: true });
        }

        // JSONL (채팅) 파일은 append 방식 — 매번 덮어쓰기
        // 바이너리 (스냅샷/동영상) 파일은 일반 복사
        fs.copyFileSync(item.localPath, item.remotePath);

        // 복사 검증: 파일 크기 비교
        const localSize = fs.statSync(item.localPath).size;
        const remoteSize = fs.statSync(item.remotePath).size;

        if (localSize !== remoteSize) {
            throw new Error(`파일 크기 불일치: local=${localSize} remote=${remoteSize}`);
        }

        // 성공: 로컬 파일 삭제 (D드라이브 경량 유지)
        // 단, chat 파일은 append 방식이므로 마지막 싱크 이후 추가된 내용이 있을 수 있음
        // → chat은 세션 종료 후에만 삭제, 나머지는 즉시 삭제
        if (item.type !== 'chat') {
            fs.unlinkSync(item.localPath);
            console.log(`[SyncEngine] ✅ 싱크 + 로컬 삭제: ${path.basename(item.localPath)}`);
        } else {
            console.log(`[SyncEngine] ✅ 싱크 완료 (chat 보존): ${path.basename(item.localPath)}`);
        }

        item.status = 'synced';
        totalSynced++;
        return true;

    } catch (err: any) {
        item.retryCount++;
        item.lastError = err.message;

        if (item.retryCount >= MAX_RETRY) {
            item.status = 'failed';
            console.error(`[SyncEngine] ❌ 싱크 실패 (최대 재시도 초과): ${path.basename(item.localPath)} — ${err.message}`);
        } else {
            item.status = 'pending';
            console.warn(`[SyncEngine] ⚠️ 재시도 ${item.retryCount}/${MAX_RETRY}: ${path.basename(item.localPath)} — ${err.message}`);
        }
        return false;
    }
}

/** 전체 싱크 사이클 실행 */
async function runSyncCycle(): Promise<void> {
    if (isCurrentlySyncing) return;
    isCurrentlySyncing = true;

    try {
        // 1. 네트워크 확인
        const isOnline = await checkOnline();
        if (!isOnline) {
            return; // 조용히 종료 (로그 스팸 방지)
        }

        // 2. G드라이브 마운트 확인
        if (!checkGDriveMounted()) {
            return; // G드라이브 미마운트 시 조용히 종료
        }

        // 3. pending 아이템 처리
        const pendingItems = syncQueue.filter(i => i.status === 'pending');
        if (pendingItems.length === 0) return;

        console.log(`[SyncEngine] 🔄 싱크 시작: ${pendingItems.length}건`);

        let successCount = 0;
        for (const item of pendingItems) {
            item.status = 'syncing';
            const ok = await syncFile(item);
            if (ok) successCount++;
        }

        // 4. 완료된 항목 큐에서 제거
        syncQueue = syncQueue.filter(i => i.status !== 'synced');
        saveQueue();

        lastSyncAt = new Date().toISOString();
        if (successCount > 0) {
            console.log(`[SyncEngine] ✅ 싱크 완료: ${successCount}/${pendingItems.length}건 성공`);
        }

    } catch (err) {
        console.error('[SyncEngine] 싱크 사이클 에러:', err);
    } finally {
        isCurrentlySyncing = false;
    }
}

// ======= 공개 API =======

/** 싱크 엔진 시작 */
export function start(): void {
    console.log('[SyncEngine] 🚀 백그라운드 싱크 엔진 시작');
    console.log(`[SyncEngine] 로컬: ${LOCAL_DATA_ROOT}`);
    console.log(`[SyncEngine] 리모트: ${REMOTE_DATA_ROOT}`);
    console.log(`[SyncEngine] 주기: ${SYNC_INTERVAL_MS / 1000}초`);

    loadQueue();

    // 즉시 1회 실행
    setTimeout(() => runSyncCycle(), 3000);

    // 주기 실행
    syncTimer = setInterval(() => runSyncCycle(), SYNC_INTERVAL_MS);
}

/** 싱크 엔진 정지 */
export function stop(): void {
    if (syncTimer) {
        clearInterval(syncTimer);
        syncTimer = null;
    }
    saveQueue();
    console.log('[SyncEngine] 싱크 엔진 정지');
}

/** 수동 싱크 트리거 */
export async function triggerSync(): Promise<{ triggered: boolean; pending: number }> {
    const pending = syncQueue.filter(i => i.status === 'pending').length;
    if (pending === 0) return { triggered: false, pending: 0 };

    // 비동기로 실행 (API 응답은 즉시)
    runSyncCycle().catch(err => console.error('[SyncEngine] 수동 트리거 에러:', err));
    return { triggered: true, pending };
}

/** 현재 싱크 상태 반환 */
export async function getStatus(): Promise<SyncStatus> {
    const isOnline = await checkOnline();
    const gDriveMounted = checkGDriveMounted();

    const pending = syncQueue.filter(i => i.status === 'pending');
    const failed = syncQueue.filter(i => i.status === 'failed');

    return {
        isRunning: syncTimer !== null,
        isOnline,
        gDriveMounted,
        pendingCount: pending.length,
        syncedCount: totalSynced,
        failedCount: failed.length,
        lastSyncAt,
        totalPendingBytes: pending.reduce((sum, i) => sum + i.fileSize, 0),
    };
}

/** 실패한 항목 재시도 초기화 */
export function retryFailed(): number {
    let count = 0;
    syncQueue.forEach(item => {
        if (item.status === 'failed') {
            item.status = 'pending';
            item.retryCount = 0;
            item.lastError = undefined;
            count++;
        }
    });
    if (count > 0) saveQueue();
    return count;
}
