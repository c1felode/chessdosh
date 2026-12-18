export type EngineSearch = {
  bestMove: string | null;
  score: number | null;
};

const enginePath = "/stockfish/engine.js#/stockfish/runtime/stockfish-19-lite-single.wasm";

export class StockfishEngine {
  private readonly worker: Worker;
  private readonly waiters = new Set<{
    matches: (line: string) => boolean;
    onLine?: (line: string) => void;
    resolve: (line: string) => void;
    reject: (error: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }>();
  private failure: Error | null = null;
  private initialized = false;

  constructor() {
    this.worker = new Worker(enginePath);
    this.worker.addEventListener("message", this.handleMessage);
    this.worker.addEventListener("error", this.handleError);
  }

  private handleMessage = (event: MessageEvent<string>) => {
    const line = String(event.data);
    for (const waiter of this.waiters) {
      waiter.onLine?.(line);
      if (!waiter.matches(line)) continue;
      clearTimeout(waiter.timer);
      this.waiters.delete(waiter);
      waiter.resolve(line);
    }
  };

  private handleError = (event: ErrorEvent) => {
    console.error("Stockfish worker", event.message, event.filename, event.lineno);
    this.fail(new Error("Stockfish dvigatelini yuklab bo‘lmadi."));
  };

  private fail(error: Error) {
    this.failure = error;
    for (const waiter of this.waiters) {
      clearTimeout(waiter.timer);
      waiter.reject(error);
    }
    this.waiters.clear();
  }

  private waitFor(
    matches: (line: string) => boolean,
    command: string,
    timeoutMs = 20_000,
    onLine?: (line: string) => void,
  ): Promise<string> {
    if (this.failure) return Promise.reject(this.failure);
    return new Promise((resolve, reject) => {
      const waiter = {
        matches,
        onLine,
        resolve,
        reject,
        timer: setTimeout(() => {
          this.waiters.delete(waiter);
          reject(new Error("Stockfish javob bermadi. Qayta urinib ko‘ring."));
        }, timeoutMs),
      };
      this.waiters.add(waiter);
      try {
        this.worker.postMessage(command);
      } catch (error) {
        clearTimeout(waiter.timer);
        this.waiters.delete(waiter);
        reject(error instanceof Error ? error : new Error("Stockfish buyrug‘i yuborilmadi."));
      }
    });
  }

  async initialize(skillLevel?: number) {
    if (this.initialized) return;
    await this.waitFor((line) => line === "uciok", "uci");
    await this.waitFor((line) => line === "readyok", "isready");
    if (skillLevel !== undefined) {
      this.worker.postMessage(`setoption name Skill Level value ${skillLevel}`);
      await this.waitFor((line) => line === "readyok", "isready");
    }
    this.initialized = true;
  }

  async search(fen: string, command: string): Promise<EngineSearch> {
    if (!this.initialized) throw new Error("Stockfish hali tayyor emas.");
    this.worker.postMessage(`position fen ${fen}`);
    let score: number | null = null;
    const line = await this.waitFor(
      (message) => message.startsWith("bestmove "),
      command,
      45_000,
      (message) => {
        const match = message.match(/\bscore (cp|mate) (-?\d+)/);
        if (!match) return;
        const value = Number(match[2]);
        score = match[1] === "cp"
          ? value
          : Math.sign(value) * (100_000 - Math.abs(value) * 100);
      },
    );
    const bestMove = line.split(/\s+/)[1];
    return { bestMove: bestMove && bestMove !== "(none)" ? bestMove : null, score };
  }

  terminate() {
    this.worker.removeEventListener("message", this.handleMessage);
    this.worker.removeEventListener("error", this.handleError);
    this.worker.terminate();
    this.fail(new Error("Stockfish tahlili to‘xtatildi."));
  }
}
