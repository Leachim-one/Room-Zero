/**
 * stockfishWorker.js
 * A thin Web Worker wrapper that loads stockfish.js from /stockfish/stockfish.js
 * and relays UCI messages between the main thread and the engine.
 *
 * Usage from main thread:
 *   const worker = new Worker('/stockfishWorker.js');
 *   worker.postMessage({ cmd: 'uci' });
 *   worker.postMessage({ cmd: 'isready' });
 *   worker.postMessage({ cmd: 'setoption name Skill Level value 10' });
 *   worker.postMessage({ cmd: 'position startpos moves e2e4' });
 *   worker.postMessage({ cmd: 'go movetime 1000' });
 *   worker.postMessage({ cmd: 'quit' });
 *   worker.onmessage = (e) => { /* e.data = raw UCI line */ }
 */

// Import stockfish as a sub-worker using importScripts.
// /stockfish/stockfish.js handles its own onmessage / postMessage internally —
// so we proxy between our outer worker and the inner engine.

let engine = null;
let ready = false;
const queue = [];

function init() {
  // Stockfish.js is designed to run inside a Web Worker itself.
  // We load it via importScripts so it takes over this worker's onmessage.
  // After importScripts, stockfish.js replaces `onmessage` — so we must
  // store our proxy before calling importScripts.

  // Patch postMessage so we can intercept stockfish output
  const originalPostMessage = postMessage;

  // Patch: stockfish calls postMessage(line) for every UCI output line.
  // We forward those to the main thread as { type: 'uci', line }.
  self.postMessage = function (data) {
    originalPostMessage({ type: 'uci', line: data });
  };

  // Load stockfish engine (replaces self.onmessage)
  try {
    importScripts('/stockfish/stockfish.js');
    ready = true;
    // Flush queued commands
    for (const cmd of queue) {
      self.postMessage = originalPostMessage; // temporarily restore to avoid infinite loop
      // stockfish's onmessage is now in place — call it directly
      // by dispatching a message event to this worker's scope
      // (not possible directly, so we use the Module.ccall path via stockfish's own queue drain)
      _sendToEngine(cmd);
      self.postMessage = function (data) {
        originalPostMessage({ type: 'uci', line: data });
      };
    }
    queue.length = 0;
  } catch (e) {
    originalPostMessage({ type: 'error', line: 'Failed to load stockfish: ' + e.message });
  }
}

function _sendToEngine(cmd) {
  // After importScripts, stockfish.js replaced self.onmessage.
  // We can trigger it by dispatching a message to ourselves.
  // The safest approach: use the internal Module.ccall if available,
  // or rely on stockfish's own message queue mechanism.
  // Since stockfish.js captures `onmessage` and reads e.data,
  // we simulate a MessageEvent via dispatchEvent.
  const event = new MessageEvent('message', { data: cmd });
  dispatchEvent(event);
}

// Our worker's message handler (set BEFORE importScripts so stockfish doesn't override it,
// but stockfish WILL override onmessage after importScripts).
// Solution: We intercept via addEventListener which stockfish cannot remove.
self.addEventListener('message', function (e) {
  const cmd = e.data && e.data.cmd ? e.data.cmd : e.data;
  if (cmd === 'quit') {
    close();
    return;
  }
  if (!ready) {
    queue.push(cmd);
  }
  // When ready, stockfish's own onmessage handler processes the event automatically
  // since it replaced self.onmessage (dispatchEvent above feeds it).
});

// Boot the engine
init();
