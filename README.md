# Hagemi Boot Animation for Antigravity

一款清爽可爱风的 **Antigravity 桌面端启动动画插件**：哈基米（紫发异色瞳猫娘）先压动双猫拳打招呼，再比出拍照矩形手势并俏皮单眼 Wink，双手将矩形拉开后无缝展开官方 Antigravity 视觉层并丝滑进入主界面。

## 特性
- **可爱系 1080P 一镜到底动画**：浅紫白柔和画风，告别中二暗黑风。
- **动态手势窗口衔接**：虚拟 Antigravity 门户层精准跟随她的双手拉开轨迹放大，再丝滑铺满窗口并透明淡出进入真实主界面（支持 `--wallpaper` 自定义框内背景图）。
- **原生插件列表管理（开关 + 一键删除联动）**：出现在 Antigravity「设置 → 插件」列表中——关闭插件开关后下次启动自动跳过动画、重新打开即恢复；直接点击垃圾桶卸载删除插件目录后，下次启动自动安全回退原版加载界面。
- **直接点击 `Antigravity.exe` 即可触发**：参考 [antigravity-boot-animation](https://github.com/haoranyuan73-cell/antigravity-boot-animation) 的 `WebContentsView` 内嵌方案，无须单独点击外部启动器。
- **智能窗口尺寸记忆 + 严格 16:9 比例**：安装后首次启动以大窗/最大化展示，后续自动沿用 Antigravity 上次关闭时的主窗口大小，同时始终保持 16:9 原比例不拉伸变形。
- **右下角持久化音效开关**：默认关闭，点击切换后自动记住下次启动的偏好；随时按 `Esc` 可跳过。
- **安全可逆**：首次安装自动创建 `app.asar.bak-before-hagemi-boot` 原始备份，随时可一键卸载还原。

---

## 快速预览（无需安装）

直接用浏览器打开仓库根目录的 `boot-overlay.html?demo=1` 即可预览完整效果与右下角音效开关。

---

## 安装方式

### 方式一：作为 Antigravity 插件安装（推荐）

```bash
agy plugin install https://github.com/Tequilasu/hagemi-boot-animation
```

插件安装完成后，**彻底退出 Antigravity（按 `Ctrl+Q`）**，然后进入插件目录（`~/.gemini/config/plugins/hagemi-boot-animation`）运行一次启动页注入：

- **Windows（无需提前装 Node.js）**：直接双击 `install.bat`
- **macOS / Linux / 命令行**：
  ```bash
  node install-boot-animation.cjs
  ```

### 方式二：直接克隆安装

```bash
git clone https://github.com/Tequilasu/hagemi-boot-animation.git
cd hagemi-boot-animation
# 彻底退出 Antigravity（Ctrl+Q）后执行：
node install-boot-animation.cjs
```

### 常用参数

```bash
# 自定义手势框内展示的壁纸图片
node install-boot-animation.cjs --wallpaper "D:\Pictures\my-bg.png"

# 手动指定 app.asar 路径
node install-boot-animation.cjs --asar "C:\Your\Path\Antigravity\resources\app.asar"

# 一键卸载并恢复 Antigravity 原始加载界面
node install-boot-animation.cjs --uninstall
```

> **Windows 音效自动播放提示**：由于 Chromium/Electron 默认限制无交互时的有声自动播放，如果你把右下角音效开关设为“开”后希望每次启动直接有声，可以在 Antigravity 桌面快捷方式「属性 → 目标」末尾加一个空格和 `--autoplay-policy=no-user-gesture-required`。

---

## 常见问题
- **Antigravity 更新后启动动画没了？** 客户端升级会覆盖 `app.asar`，彻底退出后重新双击一次 `install.bat`（或运行 `node install-boot-animation.cjs`）即可恢复。
- **如何彻底卸载？** 彻底退出 Antigravity 后双击 `uninstall.bat`（或运行 `node install-boot-animation.cjs --uninstall`），再在 Antigravity 插件页卸载插件即可。

## 致谢与许可
- 内嵌 `WebContentsView` 与 `app.asar` 无第三方依赖补丁思路参考 [haoranyuan73-cell/antigravity-boot-animation](https://github.com/haoranyuan73-cell/antigravity-boot-animation)。
- 代码采用 [MIT License](LICENSE)。
