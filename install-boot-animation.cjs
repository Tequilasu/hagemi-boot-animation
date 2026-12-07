'use strict';

// Ensure Electron's fs module treats .asar files as raw binary files when invoked via ELECTRON_RUN_AS_NODE=1.
process.noAsar = true;

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const BLOCK_SIZE = 4 * 1024 * 1024;
const LOADING_START = '/* --- HAGEMI BOOT ANIMATION START --- */';
const LOADING_END = '/* --- HAGEMI BOOT ANIMATION END --- */';
const LOADING_VERSION = '/* HAGEMI_BOOT_V1 */';
const BACKUP_SUFFIX = '.bak-before-hagemi-boot';

function printHelp() {
  console.log([
    'Hagemi Antigravity 启动动画安装工具',
    '',
    '用法:',
    '  node install-boot-animation.cjs [选项]',
    '',
    '选项:',
    '  --wallpaper <图片路径>        可选，指定手势框内展示的自定义背景图（不填则使用官方暗色星雾底 + 呼吸 Logo）',
    '  --asar <app.asar路径>        可选，手动指定 Antigravity 的 app.asar 路径',
    '  --uninstall                  卸载启动动画补丁，恢复 Antigravity 原始加载界面',
    '  --force-skip-running-check   跳过运行中进程检查（仅用于离线测试）',
    '  -h, --help                   显示本帮助信息',
  ].join('\n'));
}

function parseArgs(argv) {
  const opts = {
    wallpaper: '',
    asar: '',
    uninstall: false,
    forceSkipRunningCheck: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      opts.help = true;
    } else if (arg === '--uninstall') {
      opts.uninstall = true;
    } else if (arg === '--force-skip-running-check') {
      opts.forceSkipRunningCheck = true;
    } else if (arg === '--wallpaper' && argv[i + 1]) {
      opts.wallpaper = argv[++i];
    } else if (arg.startsWith('--wallpaper=')) {
      opts.wallpaper = arg.slice('--wallpaper='.length);
    } else if (arg === '--asar' && argv[i + 1]) {
      opts.asar = argv[++i];
    } else if (arg.startsWith('--asar=')) {
      opts.asar = arg.slice('--asar='.length);
    } else {
      throw new Error(`未知参数: ${arg}（使用 --help 查看说明）`);
    }
  }
  return opts;
}

function getDefaultAsarPaths() {
  if (process.platform === 'win32') {
    const localApp = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    return [
      path.join(localApp, 'Programs', 'antigravity', 'resources', 'app.asar'),
      path.join(localApp, 'Programs', 'Antigravity', 'resources', 'app.asar'),
    ];
  }
  if (process.platform === 'darwin') {
    return ['/Applications/Antigravity.app/Contents/Resources/app.asar'];
  }
  return [
    '/opt/Antigravity/resources/app.asar',
    '/usr/lib/antigravity/resources/app.asar',
    path.join(os.homedir(), '.local', 'share', 'antigravity', 'resources', 'app.asar'),
  ];
}

function resolveAsarPath(explicitPath) {
  if (explicitPath) {
    const resolved = path.resolve(explicitPath);
    if (!fs.existsSync(resolved)) {
      throw new Error(`找不到指定的 app.asar: ${resolved}`);
    }
    return { asarPath: resolved, isCustomPath: true };
  }
  const candidates = getDefaultAsarPaths();
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return { asarPath: p, isCustomPath: false };
    }
  }
  throw new Error(
    `未在默认路径找到 app.asar，请使用 --asar <路径> 手动指定。\n尝试过的路径:\n  ${candidates.join('\n  ')}`
  );
}

function isAntigravityRunning() {
  if (process.platform === 'win32') {
    const selfPid = process.pid;
    const script =
      "$ErrorActionPreference = 'Stop'; " +
      "[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false); " +
      `$items = @(Get-CimInstance Win32_Process -Filter "Name = 'Antigravity.exe'" -ErrorAction Stop | Where-Object { $_.ProcessId -ne ${selfPid} } | Select-Object ProcessId,Name); ` +
      'ConvertTo-Json -InputObject $items -Compress';
    const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const out = execFileSync(ps, ['-NoProfile', '-NonInteractive', '-Command', script], {
      encoding: 'utf8',
      timeout: 10000,
      windowsHide: true,
    });
    const trimmed = out.replace(/^\uFEFF/, '').trim();
    if (!trimmed || trimmed === 'null') return false;
    const parsed = JSON.parse(trimmed);
    const items = Array.isArray(parsed) ? parsed : [parsed];
    return items.some(p => p && String(p.Name || '').toLowerCase() === 'antigravity.exe');
  }
  if (process.platform === 'darwin' || process.platform === 'linux') {
    try {
      execFileSync('pgrep', ['-f', 'Antigravity'], { stdio: 'ignore' });
      return true;
    } catch (_) {
      return false;
    }
  }
  return false;
}

function computeIntegrity(buf) {
  const hash = crypto.createHash('sha256').update(buf).digest('hex');
  const blocks = [];
  if (buf.length === 0) {
    blocks.push(crypto.createHash('sha256').update(Buffer.alloc(0)).digest('hex'));
  } else {
    for (let i = 0; i < buf.length; i += BLOCK_SIZE) {
      blocks.push(crypto.createHash('sha256').update(buf.subarray(i, i + BLOCK_SIZE)).digest('hex'));
    }
  }
  return { algorithm: 'SHA256', hash, blockSize: BLOCK_SIZE, blocks };
}

function patchAsarFile(sourceAsarPath, destAsarPath, targetRelPath, transformFn) {
  const data = fs.readFileSync(sourceAsarPath);
  if (data.length < 16 || data.readUInt32LE(0) !== 4) {
    throw new Error('无效的 ASAR 文件头');
  }
  const headerSize = data.readUInt32LE(4);
  const jsonSize = data.readUInt32LE(12);
  if (headerSize < 8 || jsonSize > headerSize - 8 || 8 + headerSize > data.length) {
    throw new Error('ASAR 文件头已损坏或截断');
  }
  const payloadStart = 8 + headerSize;
  const header = JSON.parse(data.subarray(16, 16 + jsonSize).toString('utf8'));

  const bodyChunks = [];
  let currentOffset = 0;
  let foundTarget = false;

  function processNode(node, prefix, inheritedUnpacked) {
    if (!node.files || typeof node.files !== 'object') {
      throw new Error('无效的 ASAR 目录结构');
    }
    for (const [name, entry] of Object.entries(node.files)) {
      if (!name || name === '.' || name === '..' || /[\\/]/.test(name)) {
        throw new Error(`不安全的 ASAR 路径: ${name}`);
      }
      const relPath = prefix ? `${prefix}/${name}` : name;
      const unpacked = Boolean(inheritedUnpacked || entry.unpacked);
      if (entry.files) {
        processNode(entry, relPath, unpacked);
      } else if (entry.link !== undefined || unpacked) {
        continue;
      } else {
        if (!Number.isSafeInteger(entry.size) || entry.size < 0) {
          throw new Error(`无效的文件大小: ${relPath}`);
        }
        const origOffset = Number(entry.offset);
        if (!/^\d+$/.test(String(entry.offset)) || !Number.isSafeInteger(origOffset) || origOffset + entry.size > data.length - payloadStart) {
          throw new Error(`无效的文件偏移: ${relPath}`);
        }
        let fileBuf = data.subarray(payloadStart + origOffset, payloadStart + origOffset + entry.size);
        if (relPath === targetRelPath) {
          foundTarget = true;
          const nextText = transformFn(fileBuf.toString('utf8'));
          new Function(nextText);
          fileBuf = Buffer.from(nextText, 'utf8');
          entry.size = fileBuf.length;
          entry.integrity = computeIntegrity(fileBuf);
        }
        entry.offset = String(currentOffset);
        bodyChunks.push(fileBuf);
        currentOffset += fileBuf.length;
      }
    }
  }

  processNode(header, '', false);
  if (!foundTarget) {
    throw new Error(`ASAR 中未找到目标文件: ${targetRelPath}`);
  }

  const newJsonBuf = Buffer.from(JSON.stringify(header), 'utf8');
  const newJsonSize = newJsonBuf.length;
  const alignedJsonSize = Math.ceil(newJsonSize / 4) * 4;
  const newHeaderSize2 = 4 + alignedJsonSize;
  const newHeaderSize = 4 + newHeaderSize2;

  const headerPre = Buffer.alloc(16 + alignedJsonSize);
  headerPre.writeUInt32LE(4, 0);
  headerPre.writeUInt32LE(newHeaderSize, 4);
  headerPre.writeUInt32LE(newHeaderSize2, 8);
  headerPre.writeUInt32LE(newJsonSize, 12);
  newJsonBuf.copy(headerPre, 16);

  fs.writeFileSync(destAsarPath, Buffer.concat([headerPre, ...bodyChunks]));
}

function stripExistingPatch(code) {
  const hagemiRe = /\r?\n?\/\* --- HAGEMI BOOT ANIMATION START --- \*\/[\s\S]*?\/\* --- HAGEMI BOOT ANIMATION END --- \*\/\s*/g;
  const legacyRe = /\r?\n?\/\* --- ANTIGRAVITY LOADING TRANSITION START --- \*\/[\s\S]*?\/\* --- ANTIGRAVITY LOADING TRANSITION END --- \*\/\s*/g;
  return code.replace(hagemiRe, '').replace(legacyRe, '').trimEnd();
}

function buildLoadingPatchSnippet({ pluginDir, htmlPath, videoPath, firstRunMarker, wallpaperPath }) {
  return `
${LOADING_START}
${LOADING_VERSION}
const __hgBootFs = require('node:fs');
const __hgBootOs = require('node:os');
const __hgBootPath = require('node:path');
const __hgBootDir = ${JSON.stringify(pluginDir)};
const __hgBootHtml = ${JSON.stringify(htmlPath)};
const __hgBootVideo = ${JSON.stringify(videoPath)};
const __hgFirstRunMarker = ${JSON.stringify(firstRunMarker)};
const __hgBootWallpaper = ${JSON.stringify(wallpaperPath || '')};
let __hgBootVideoPlayed = false;
const __hgOrigAttachLoadingOverlay = attachLoadingOverlay;

function __hgIsPluginEnabled() {
  try {
    const dirName = __hgBootPath.basename(__hgBootDir);
    const geminiDir = process.env.ANTIGRAVITY_GEMINI_DIR || __hgBootPath.join(__hgBootOs.homedir(), '.gemini');
    const cfgPath = __hgBootPath.join(geminiDir, 'config', 'config.json');
    if (__hgBootFs.existsSync(cfgPath)) {
      const cfg = JSON.parse(__hgBootFs.readFileSync(cfgPath, 'utf8'));
      const entry = cfg && cfg.plugins && cfg.plugins[dirName];
      if (entry && entry.enabled === false) return false;
      if (entry && entry.enabled === true) return true;
    }
    const manifestPath = __hgBootPath.join(__hgBootDir, 'plugin.json');
    if (__hgBootFs.existsSync(manifestPath)) {
      const manifest = JSON.parse(__hgBootFs.readFileSync(manifestPath, 'utf8'));
      if (manifest && manifest.disabled === true) return false;
    }
  } catch (_) {}
  return true;
}

function __hgAttachBootVideoOverlay(win, foregroundColor, backgroundColor) {
  // First launch after installation: show maximized once; subsequent launches
  // automatically follow Antigravity's saved main window size while keeping 16:9 video aspect.
  try {
    if (__hgBootFs.existsSync(__hgFirstRunMarker)) {
      __hgBootFs.unlinkSync(__hgFirstRunMarker);
      if (!win.isDestroyed?.() && !win.isMaximized?.()) {
        win.maximize?.();
      }
    }
  } catch (_) {}

  const view = new electron_1.WebContentsView({
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      backgroundThrottling: false,
      transparent: true,
    },
  });
  try { view.setBackgroundColor('#00000000'); } catch (_) {}
  win.contentView.addChildView(view);
  const updateBounds = () => {
    if (win.isDestroyed?.() || view.webContents?.isDestroyed?.()) return;
    const [width, height] = win.getContentSize();
    view.setBounds({ x: 0, y: 0, width, height });
  };
  updateBounds();
  win.on('resize', updateBounds);

  const hubContents = (0, utils_1.getHubWebContents)(win) ?? win.webContents;
  let cleanedUp = false;
  let hubLoaded = Boolean(
    hubContents &&
    typeof hubContents.isLoadingMainFrame === 'function' &&
    !hubContents.isLoadingMainFrame() &&
    typeof hubContents.getURL === 'function' &&
    hubContents.getURL()
  );
  let videoDone = false;
  let hardTimer = null;

  const notifyHubReady = () => {
    if (cleanedUp || !hubLoaded || view.webContents?.isDestroyed?.()) return;
    try {
      view.webContents.executeJavaScript('window.__agHubReady && window.__agHubReady()')?.catch?.(() => {});
    } catch (_) {}
  };

  const cleanupOverlay = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    if (hardTimer) {
      clearTimeout(hardTimer);
      hardTimer = null;
    }
    try {
      hubContents?.off?.('did-finish-load', onHubFinishLoad);
      view.webContents?.off?.('did-finish-load', notifyHubReady);
      view.webContents?.off?.('page-title-updated', onTitleUpdated);
      view.webContents?.off?.('did-fail-load', onDidFailLoad);
    } catch (_) {}
    try {
      if (!win.isDestroyed?.()) {
        win.off?.('resize', updateBounds);
        win.contentView.removeChildView(view);
      }
    } catch (_) {}
    try {
      if (!view.webContents?.isDestroyed?.()) {
        view.webContents.close?.();
      }
    } catch (_) {}
  };

  const fallbackToOriginal = () => {
    if (cleanedUp) return;
    const shouldFallback = !hubLoaded && !win.isDestroyed?.();
    cleanupOverlay();
    if (shouldFallback) {
      try {
        __hgOrigAttachLoadingOverlay(win, foregroundColor, backgroundColor);
      } catch (_) {}
    }
  };

  const onHubFinishLoad = () => {
    hubLoaded = true;
    notifyHubReady();
    if (videoDone) cleanupOverlay();
  };

  const onDidFailLoad = (_event, _code, _desc, _url, isMainFrame) => {
    if (isMainFrame === false) return;
    if (hubLoaded) cleanupOverlay();
    else fallbackToOriginal();
  };

  const onTitleUpdated = (_event, title) => {
    if (title === '__AG_BOOT_SKIP__' || title === '__AG_BOOT_FAIL__') {
      if (hubLoaded) cleanupOverlay();
      else fallbackToOriginal();
    } else if (title === '__AG_BOOT_DONE__') {
      videoDone = true;
      if (hubLoaded) cleanupOverlay();
    }
  };

  hardTimer = setTimeout(() => {
    if (hubLoaded) cleanupOverlay();
    else fallbackToOriginal();
  }, 10000);
  if (!hubLoaded) {
    hubContents?.once?.('did-finish-load', onHubFinishLoad);
  }
  try {
    view.webContents.on('did-finish-load', notifyHubReady);
    view.webContents.on('page-title-updated', onTitleUpdated);
    view.webContents.on('did-fail-load', onDidFailLoad);
  } catch (_) {}

  win.once?.('closed', cleanupOverlay);

  try {
    const query = {};
    if (__hgBootWallpaper) query.wp = __hgBootWallpaper;
    const loadPromise = view.webContents.loadFile(__hgBootHtml, { query });
    if (loadPromise && typeof loadPromise.catch === 'function') {
      loadPromise.catch(() => {
        if (cleanedUp) return;
        if (hubLoaded) cleanupOverlay();
        else fallbackToOriginal();
      });
    }
  } catch (_) {
    fallbackToOriginal();
  }
}

function __hgPatchedAttachLoadingOverlay(win, foregroundColor, backgroundColor) {
  try {
    if (
      !__hgBootVideoPlayed &&
      __hgBootFs.existsSync(__hgBootHtml) &&
      __hgBootFs.existsSync(__hgBootVideo) &&
      __hgIsPluginEnabled()
    ) {
      __hgBootVideoPlayed = true;
      return __hgAttachBootVideoOverlay(win, foregroundColor, backgroundColor);
    }
  } catch (_) {}
  return __hgOrigAttachLoadingOverlay(win, foregroundColor, backgroundColor);
}

exports.attachLoadingOverlay = __hgPatchedAttachLoadingOverlay;
${LOADING_END}
`;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  const htmlPath = path.resolve(__dirname, 'boot-overlay.html');
  const videoPath = path.resolve(__dirname, 'assets', 'hagemi_boot.mp4');
  const firstRunMarker = path.resolve(__dirname, '.first-run');

  if (!opts.uninstall) {
    if (!fs.existsSync(htmlPath)) throw new Error(`缺少文件: ${htmlPath}`);
    if (!fs.existsSync(videoPath)) throw new Error(`缺少视频文件: ${videoPath}`);
    if (opts.wallpaper) {
      const resolvedWp = path.resolve(opts.wallpaper);
      if (!fs.existsSync(resolvedWp)) {
        throw new Error(`找不到指定的壁纸文件: ${resolvedWp}`);
      }
      opts.wallpaper = resolvedWp;
    }
  }

  const { asarPath, isCustomPath } = resolveAsarPath(opts.asar);
  if (!isCustomPath && !opts.forceSkipRunningCheck && isAntigravityRunning()) {
    throw new Error('检测到 Antigravity 正在运行，请先彻底退出软件（Ctrl+Q）后再执行安装或卸载。');
  }

  const backupPath = `${asarPath}${BACKUP_SUFFIX}`;
  if (!fs.existsSync(backupPath)) {
    fs.copyFileSync(asarPath, backupPath);
    console.log(`已创建原始备份: ${backupPath}`);
  }

  const tempPath = `${asarPath}.tmp-${process.pid}-${Date.now()}`;
  try {
    patchAsarFile(asarPath, tempPath, 'dist/loadingOverlay.js', rawText => {
      const cleaned = stripExistingPatch(rawText);
      if (opts.uninstall) {
        return cleaned + '\n';
      }
      if (!cleaned.includes('attachLoadingOverlay')) {
        throw new Error('dist/loadingOverlay.js 中未找到 attachLoadingOverlay，当前客户端版本可能不兼容');
      }
      return cleaned + buildLoadingPatchSnippet({
        pluginDir: __dirname,
        htmlPath,
        videoPath,
        firstRunMarker,
        wallpaperPath: opts.wallpaper,
      });
    });
    fs.renameSync(tempPath, asarPath);
  } finally {
    if (fs.existsSync(tempPath)) {
      try { fs.unlinkSync(tempPath); } catch (_) {}
    }
  }

  if (opts.uninstall) {
    try { fs.unlinkSync(firstRunMarker); } catch (_) {}
    console.log('已成功卸载 Hagemi 启动动画补丁，下次启动 Antigravity 将恢复原始加载界面。');
  } else {
    try { fs.writeFileSync(firstRunMarker, '1', 'utf8'); } catch (_) {}
    console.log('安装成功！Hagemi 启动动画已写入 Antigravity。');
    console.log(`关联文件目录: ${__dirname}`);
    console.log('下次直接点击 Antigravity.exe 即可看到效果（首次大窗展示，后续自动跟随上次窗口尺寸并保持 16:9）。');
  }
}

try {
  main();
} catch (err) {
  console.error(`[错误] ${err.message}`);
  process.exitCode = 1;
}
