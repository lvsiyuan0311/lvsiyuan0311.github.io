// public/bp-worker.js
importScripts('wasm_exec.js'); // 确保 wasm_exec.js 也在 public 下

const go = new Go();
let wasmInstance = null;
let isReady = false;

// 加载 Wasm
WebAssembly.instantiateStreaming(fetch('main.wasm'), go.importObject).then((result) => {
    wasmInstance = result.instance;
    go.run(wasmInstance); // 启动 Go Runtime
    
    // 通知主线程：我准备好了
    isReady = true;
    postMessage({ type: 'ready' });
});

// 监听主线程指令
self.onmessage = async (e) => {
    if (!isReady) return;

    const { cmd, data, msgId } = e.data;

    // 日志回调
    const logCallback = (jsonStr) => {
        postMessage({ type: 'log', msgId, payload: jsonStr });
    };

    // [关键] 成功/完成回调
    // 无论是编译成功，还是运行结束，都调用这个
    const successCallback = (resultData) => {
        postMessage({ type: 'success', msgId, payload: resultData });
    };

    const errorCallback = (errStr) => {
        postMessage({ type: 'error', msgId, payload: errStr });
    };

    try {
        switch (cmd) {
            case 'run_interpreter':
                // [修改] 传入 successCallback 作为第三个参数
                // Go 跑完后会调用它，Worker 收到后发 'success' 给主线程，主线程把 isRunning 设为 false
                self.bpRunInterpreter(data.json, logCallback, successCallback);
                break;

            case 'compile':
                // 编译本来就有 successCallback，不用改
                self.bpCompile(data.json, successCallback, errorCallback);
                break;

            case 'run_compiled':
                // [修改] 传入 successCallback 作为第三个参数
                self.bpRunCompiled(data.binary, logCallback, successCallback);
                break;
                
            default:
                console.error("Unknown command:", cmd);
        }
    } catch (err) {
        postMessage({ type: 'error', msgId, payload: err.message });
    }
};