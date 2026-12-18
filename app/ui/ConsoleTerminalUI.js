/** Engine Telemetry Console & Backend Shell Terminal UI */


export class ConsoleTerminalUIExtension {
  log(msg, type = "info") {
    const box = document.getElementById('console-logs');
    if (!box) return;
    const d = new Date();
    const timeStr = d.toTimeString().split(' ')[0] + '.' + String(d.getMilliseconds()).padStart(3, '0');
    const div = document.createElement('div');
    div.className = `log-entry ${type}`;
    div.textContent = `[${timeStr}] ${msg}`;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }


  initBackendInterconnection() {
    // 1. Setup Console Mode Switcher (Engine Stream vs Backend Shell Terminal)
    const engineTabBtn = document.getElementById('tab-btn-engine');
    const termTabBtn = document.getElementById('tab-btn-terminal');
    const engineBody = document.getElementById('console-logs');
    const termBody = document.getElementById('terminal-body');

    if (engineTabBtn && termTabBtn) {
      engineTabBtn.addEventListener('click', () => {
        engineTabBtn.classList.add('active');
        termTabBtn.classList.remove('active');
        if (engineBody) engineBody.style.display = 'block';
        if (termBody) termBody.style.display = 'none';
      });

      termTabBtn.addEventListener('click', () => {
        termTabBtn.classList.add('active');
        engineTabBtn.classList.remove('active');
        if (termBody) termBody.style.display = 'flex';
        if (engineBody) engineBody.style.display = 'none';
        const input = document.getElementById('terminal-cmd-input');
        if (input) input.focus();
      });
    }

    // 2. Terminal Input & Run Button
    const cmdInput = document.getElementById('terminal-cmd-input');
    const btnExec = document.getElementById('btn-terminal-exec');

    if (cmdInput && btnExec) {
      const handleRun = () => {
        const cmd = cmdInput.value.trim();
        if (!cmd) return;
        this.executeBackendCmd(cmd);
        this.cmdHistory.unshift(cmd);
        this.cmdHistoryIndex = -1;
        cmdInput.value = '';
      };

      btnExec.addEventListener('click', handleRun);

      cmdInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          handleRun();
        } else if (e.key === 'ArrowUp') {
          if (this.cmdHistory.length > 0) {
            this.cmdHistoryIndex = Math.min(this.cmdHistory.length - 1, this.cmdHistoryIndex + 1);
            cmdInput.value = this.cmdHistory[this.cmdHistoryIndex] || '';
          }
        } else if (e.key === 'ArrowDown') {
          if (this.cmdHistoryIndex > 0) {
            this.cmdHistoryIndex--;
            cmdInput.value = this.cmdHistory[this.cmdHistoryIndex] || '';
          } else if (this.cmdHistoryIndex === 0) {
            this.cmdHistoryIndex = -1;
            cmdInput.value = '';
          }
        }
      });
    }

    // 3. Quick Command Chips
    document.querySelectorAll('.chip-cmd').forEach((chip) => {
      chip.addEventListener('click', (e) => {
        const cmd = e.currentTarget.dataset.cmd;
        if (cmd) {
          this.switchConsoleMode('terminal');
          this.executeBackendCmd(cmd);
        }
      });
    });

    // 4. Host Info & Inspect Environment Buttons
    const btnSysInfo = document.getElementById('btn-refresh-sysinfo');
    if (btnSysInfo) {
      btnSysInfo.addEventListener('click', () => {
        this.switchConsoleMode('terminal');
        this.fetchSystemInfo(true);
      });
    }

    const btnInspectToolchain = document.getElementById('btn-inspect-toolchain');
    if (btnInspectToolchain) {
      btnInspectToolchain.addEventListener('click', () => {
        this.switchConsoleMode('terminal');
        this.fetchSystemInfo(true);
      });
    }

    // Initial system detection
    this.fetchSystemInfo(false);
  }

  switchConsoleMode(mode) {
    const engineTabBtn = document.getElementById('tab-btn-engine');
    const termTabBtn = document.getElementById('tab-btn-terminal');
    const engineBody = document.getElementById('console-logs');
    const termBody = document.getElementById('terminal-body');

    if (mode === 'terminal') {
      if (termTabBtn) termTabBtn.classList.add('active');
      if (engineTabBtn) engineTabBtn.classList.remove('active');
      if (termBody) termBody.style.display = 'flex';
      if (engineBody) engineBody.style.display = 'none';
    } else {
      if (engineTabBtn) engineTabBtn.classList.add('active');
      if (termTabBtn) termTabBtn.classList.remove('active');
      if (engineBody) engineBody.style.display = 'block';
      if (termBody) termBody.style.display = 'none';
    }
  }

  appendTerminalLine(content, type = 'stdout', banner = null) {
    const out = document.getElementById('terminal-output');
    if (!out) return;

    const div = document.createElement('div');
    div.className = `term-line ${type} font-mono`;
    div.textContent = content;

    if (banner) {
      const b = document.createElement('span');
      b.className = `term-line banner ${banner.type}`;
      b.textContent = banner.text;
      div.appendChild(document.createElement('br'));
      div.appendChild(b);
    }

    out.appendChild(div);
    out.scrollTop = out.scrollHeight;
  }

  async fetchSystemInfo(verbose = false) {
    const statusPill = document.getElementById('backend-status-pill');
    const statusText = document.getElementById('backend-status-text');

    try {
      const res = await fetch('/api/system-info');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      if (statusPill && statusText) {
        statusPill.classList.remove('offline');
        statusText.textContent = `Backend: Online (${data.platform} ${data.arch})`;
      }

      // Update Runtime Environment Table in Status/Logs
      if (data.toolchain) {
        const nodeVal = document.getElementById('tool-node');
        const platformVal = document.getElementById('tool-platform');

        if (nodeVal) nodeVal.textContent = `${data.nodeVersion} (${data.cpus} CPUs, ${data.totalMemoryMb} MB RAM)`;
        if (platformVal) platformVal.textContent = `${data.platform} ${data.arch} (${data.release})`;
      }

      if (verbose) {
        this.appendTerminalLine(`[HOST SYSTEM TELEMETRY]`, 'info');
        this.appendTerminalLine(`  OS: ${data.platform} (${data.release}) [${data.arch}]`, 'stdout');
        this.appendTerminalLine(`  CPU: ${data.cpus} Logical Cores | Memory: ${data.freeMemoryMb} MB free / ${data.totalMemoryMb} MB total`, 'stdout');
        this.appendTerminalLine(`  Node: ${data.nodeVersion} | Working Dir: ${data.cwd}`, 'stdout');
        this.appendTerminalLine(`  Toolchain Detection:`, 'info');
        for (const [k, v] of Object.entries(data.toolchain || {})) {
          this.appendTerminalLine(`    - ${k.padEnd(10, ' ')} : ${v ? v : 'Not found in environment'}`, v ? 'stdout' : 'muted');
        }
      }
    } catch (err) {
      if (statusPill && statusText) {
        statusPill.classList.add('offline');
        statusText.textContent = 'Backend: Disconnected';
      }
      if (verbose) {
        this.appendTerminalLine(`[ERROR] Unable to reach backend API: ${err.message}`, 'stderr');
      }
    }
  }

  async executeBackendCmd(cmd) {
    if (this.isExecutingCmd) {
      this.appendTerminalLine(`[BUSY] Another command is currently executing. Please wait...`, 'stderr');
      return;
    }

    this.isExecutingCmd = true;
    const btnExec = document.getElementById('btn-terminal-exec');
    if (btnExec) btnExec.disabled = true;

    this.appendTerminalLine(`$ ${cmd}`, 'cmd');
    this.log(`CLI: Executing backend command: "${cmd}"`, 'cpp');

    try {
      const startTime = performance.now();
      const res = await fetch('/api/exec', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: cmd }),
      });

      if (!res.ok) {
        throw new Error(`Server returned HTTP ${res.status}`);
      }

      const result = await res.json();
      const duration = result.durationMs || Math.round(performance.now() - startTime);

      if (result.stdout) {
        this.appendTerminalLine(result.stdout, 'stdout');
      }
      if (result.stderr) {
        this.appendTerminalLine(result.stderr, result.success ? 'muted' : 'stderr');
      }

      if (result.success) {
        this.appendTerminalLine(
          `Command finished successfully (took ${duration}ms)`,
          'success',
          { type: 'ok', text: `✔ Exit code 0 [${duration}ms]` }
        );
        this.log(`CLI: Command "${cmd}" finished (Exit 0, ${duration}ms)`, 'success');
      } else {
        this.appendTerminalLine(
          `Command failed with exit code ${result.exitCode} (took ${duration}ms)`,
          'stderr',
          { type: 'err', text: `✖ Exit code ${result.exitCode} [${duration}ms]` }
        );
        this.log(`CLI: Command "${cmd}" failed (Exit ${result.exitCode})`, 'info');
      }
    } catch (err) {
      this.appendTerminalLine(`Failed to execute command: ${err.message}`, 'stderr');
      this.log(`CLI: Backend execution network error: ${err.message}`, 'info');
    } finally {
      this.isExecutingCmd = false;
      if (btnExec) btnExec.disabled = false;
    }
  }

}

export function registerConsoleTerminalUI(EngineApp) {
  for (const key of Object.getOwnPropertyNames(ConsoleTerminalUIExtension.prototype)) {
    if (key !== "constructor") {
      Object.defineProperty(
        EngineApp.prototype,
        key,
        Object.getOwnPropertyDescriptor(ConsoleTerminalUIExtension.prototype, key)
      );
    }
  }
}
