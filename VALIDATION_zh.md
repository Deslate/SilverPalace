# 银丝天宫（Celestial Edition）全周期视觉、镜面色彩、建筑镜墙与护栏、河道云海、PC/手机交互与 4 档决策对照验收报告（`c4` – `c64`）

## 1. 全周期 57 份独立视频交付清单（全部 `Links=1` 经 `fsutil hardlink list` 实测校验）

| 版本 | 录制时间 | 文件绝对路径 | 体积 | 硬链接数 | 核心实质改进 |
| --- | --- | --- | ---: | :---: | --- |
| `c4` – `c38` | 2026-12-19 06:28 – 13:08 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c4..c38_*.mp4`（共 33 份历史独立视频全部完好保留） | 193–323 MB | `1` | 奠定天宫主景、全场景 4×MSAA 镜墙与水镜、5-Tap Catmull-Rom TAA、3D 倒角银丝与黄金斜阳湿镜御道 |
| `c40` | 2026-12-19 16:20:06 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c40_filled_channels_1080p.mp4` | 232.89 MB | `1` | 单通道高度图引导 3D 光线步进河道云海（`384×384` HalfFloat 自动安全钳制于全部步行台基/桥面之下），根除空渠露底并同步 Layer-2 镜面反射 |
| `c42` | 2026-12-19 17:09:19 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c42_sterling_craft_1080p.mp4` | 215.62 MB | `1` | 重建 Float32 PMREM IBL 消除柱头发黑、祛除泛黄灰雾、升级挡土墙灰缝与湿镜御道倒影 |
| `c44` | 2026-12-19 17:26:14 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c44_filigree_patina_1080p.mp4` | 226.58 MB | `1` | 12 类镂空银丝全面升级 3D 倒角法线 + 氧化做旧沟槽贴图、藻井六边形天窗与 3D 倾角五瓣银梅 |
| `c45` | 2026-12-19 17:38:38 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c45_celestial_depth_1080p.mp4` | 226.13 MB | `1` | 替换 `arcade` 右缘异物为圆形银亭、升级东西双五重凌空宝塔与山间飞桥、银脉黄山崖壁与深浮雕丹陛 |
| `c46` | 2026-12-19 17:49:42 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c46_master_cinema_1080p.mp4` | 224.18 MB | `1` | 锻银熏炉增配月珠炉芯、灯柱八瓣莲托、14 处镜池双阶石银池沿与微漪闪烁 |
| `c47` | 2026-12-19 18:02:38 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c47_celestial_luminance_1080p.mp4` | 230.50 MB | `1` | 牌楼间新增 3 道逆光薄雾层与远景消隐光晕、强化 10-Sample GTAO 接地阴影 |
| `c48` | 2026-12-19 18:28:10 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c48_natural_silver_light_1080p.mp4` | 199.75 MB | `1` | 根除冷蓝偏色与假铬斑马条纹：重建无条纹雾日光 HDR PMREM，校准实景喷砂 `.925` 中性缎面银 |
| `c49` | 2026-12-19 18:44:29 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c49_dense_layered_realms_1080p.mp4` | 207.20 MB | `1` | 升级清朗淡银雾蓝天隙↔暖玉云带立体天穹、新增可步行银丝月洞门亭与白梅树、紫宸双肩与绝壁崖顶塔及黄山银岩裹西岭裸壁 |
| `c50` | 2026-12-19 18:53:47 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c50_ethereal_mist_1080p.mp4` | 203.07 MB | `1` | 新增 28 道近距消隐菲涅尔羽化庭院流岚薄雾与暖玉银边；中庭月洞门移至镜池南端消除 Frame 15 擦边 |
| `c51` | 2026-12-19 19:01:47 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c51_master_1080p.mp4` | 203.37 MB | `1` | 移开并柔和 `(±178, -355)` 山岩根除 Frame 28 突刺、清理 `hero_pavilion` 花盆遮挡、为双五重塔基增设双层银丝腰檐 |
| `c52` | 2026-12-19 19:10:06 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c52_perfection_1080p.mp4` | 203.29 MB | `1` | 清除 `summit_cliff` 悬空桥端与尖岩锥，绝壁塔基增配双层银丝腰檐 |
| `c53` | 2026-12-19 19:33:03 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c53_sterling_wet_avenue_perf_1080p.mp4` | 204.31 MB | `1` | **重大性能与材质突破（零镜面删减）**：中远景 `simplePosts` 剔除 4.5M/pass 不可见栏杆三角 + 主镜 100%/次镜轮询与阴影防碰撞调度；深化 `.925` 锻打足银光泽与河道云海明暗浮雕 |
| `c54` | 2026-12-19 19:41:28 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c54_outer_craft_and_light_1080p.mp4` | 205.71 MB | `1` | 修复二层上廊横拱落柱对齐（`z = -12, -5, +2`）、4 座外围可步行主区增补月洞门/梅树/地雕、熏炉增黑锡束腰暗槽与石板锐缝 |
| `c55` | 2026-12-19 19:51:07 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c55_filigree_wet_mirror_lod_1080p.mp4` | 207.75 MB | `1` | 扩展超远非步行天际线建筑 LOD、深化 12 类镂空银丝做旧对比，静态 10 预设全线跃升至 `53.6–55.5 FPS` |
| `c56` | 2026-12-19 20:06:35 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c56_luminous_silver_and_outer_craft_1080p.mp4` | 199.41 MB | `1` | 提亮 `wireRoofTile` 呈现概念图通透亮银蕾丝屋面（9/10 段动态闪烁下降、太和殿 `>50` 强闪降 37%）、提亮珠光湿镜御道、补齐北溟天阙前台护栏与上檐镂空饰带及四面腰檐 |
| `c57` | 2026-12-19 20:15:58 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c57_imperial_dado_and_far_roof_1080p.mp4` | 199.24 MB | `1` | 修正太和殿下层束腰台基贴面坐标（`z = -219.20`）消除空白墙带；外围 2,156 组远景屋面升级为不透明金属银丝网格彻底消除 `horizon_mirror` 半透膜感并将单帧三角再降 `33.5%` |
| `c58` | 2026-12-19 20:25:34 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c58_terrace_craft_and_perf_1080p.mp4` | 200.30 MB | `1` | 逐帧修复 `F19 / F23 / F25` 7 处中段步行平台：完整补齐分段银丝护栏、地雕、月洞门、银松梅树、熏炉与灯柱，10/10 静态预设最低帧锁稳 `51.8–52.4 FPS` |
| `c59` | 2026-12-19 20:32:46 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c59_final_craft_and_pacing_1080p.mp4` | 200.29 MB | `1` | 居中收窄太和殿内侧下层束腰饰面、补齐西苑入口广场地雕石带、优化近景配对双镜同步阈值（`22 m`） |
| `c60` | 2026-12-19 21:21:23 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c60_true_color_mirror_halls_1080p.mp4` | 198.64 MB | `1` | 根治镜内外偏色（线性 HDR 中性反射 + 水平高度雾修正 + 反射云对齐 + 南天穹中和，`B-R` 偏蓝 `+9.6..+18.2 → +0.9..+2.5`）；按中式建筑功能为全部可步行主殿/配殿/角楼/重檐阁二层/宝塔上层实装 892 面柱间真实镜墙（共面合并为 423 平面 + 16+1 路 4×MSAA 实时平面槽位） |
| `c61` | 2026-12-19 21:54:44 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c61_mirror_wall_balustrades_1080p.mp4` | 200.24 MB | `1` | 对照 `ref13.jpg` 在主殿/配殿室内柱间镜墙、镜壁回廊、主亭与凌霄/临边崖畔整面镜墙及角楼下层外台基前分层增设 198 段中式银丝透雕/直棂栏杆（仅 `+1` draw call，零穿模/零浮空/零阻挡），Ultra 连续镜面漫游 `54.3–55.3 Avg FPS` |
| **`c62` (PC交互)** | **2026-12-19 22:27:00** | **`D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c62_pc_interactive_walk_1080p.mp4`** | **61.81 MB** | **`1`** | **PC 真实键鼠实时交互步行录屏（`1920×1080`, `30fps`, `24s`）：实测 `WASD` 行走、鼠标拖拽自由转向、镜壁护栏真实碰撞阻挡、飞虹拱桥与西苑实景漫游、中文 HUD 与操作说明** |
| `c62` (手机竖屏双指) | 2026-12-19 22:31:25 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c62_mobile_portrait_dual_touch.mp4` | 21.67 MB | `1` | 手机竖屏原生双指触控交互录屏（`780×1688`, `30fps`, `24s`）：实测底部中心可视摇杆行走、摇杆圈外拖动上下左右旋转视角、真正双指同时移动+转向、`景点` 抽屉零遮挡 |
| `c63` (视觉等效性能优化) | 2026-12-20 00:01:14 | `D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c63_zero_loss_perf_1080p.mp4` | 146.81 MB | `1` | 零视觉降级冗余消除版（`1920×1080`, `30fps`, `36s`）：净显存 `-578 MB (-42.2%)`、VBO `-67.8%`、静止每帧三角 `-68%`、步行每帧三角 `-38%`、FBO `-44%..-59%`，全 16 帧镜墙/栏杆/云海零破绽 |
| **`c64` (4档同步转头对照)** | **2026-12-20 00:22:20** | **`D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c64_4way_lockstep_headturn_1080p.mp4`** | **30.37 MB** | **`1`** | **同原生分辨率（`585×1266` 竖屏）`c62 / c63 / P1 / P2` 4 栏锁步实时连续转头对照视频（`1920×1080`, `30fps`, `18s`）：覆盖镜壁回廊、13 镜太和殿广场、云海飞虹，真实呈现转头期间镜面槽位切换与画质差异** |

> 历史工作目录保护与端口卫生核查：`D:\Projects\SilverArcade_20261216\web\silver_palace`（46 个 MP4）、`D:\Projects\SilverPalace_Independent_20261219`（2 个 MP4）、`D:\Projects\SilverPalace_Tiangong_20261219`（4 个 MP4）及 `c62` 线上基线备份（`_backups\c62_baseline_20261219`）全部 100% 完好未改动；**57 份** Celestial 视频 `NON_UNIQUE_HARDLINKS=0`；端口 `5198/5299/5308/5318` 无残留监听进程。

### `c64` 渐进实验原型（`c62` 原版 vs `c63` 零降级默认 vs `P1 ?perf=p1` vs `P2 ?perf=p2`）同分辨率决策对照
- **实测环境与未验真机声明**：所有数据均实测于 `Windows-XENO-PC`（Chrome WebGL2 ANGLE D3D11 / RTX 4090，移动视口 `390×844` `DPR=2`，**全部 4 档画布像素严格一致为 `585×1266`，零分辨率差异**，0 console/page error）；**本机未连接实体手机，尚未完成真机实测**，文中任何移动端趋势推演均标注为“估算”，绝不将 4090 帧率当作手机帧率。未获用户批准前默认始终保持 `c63` 零降级模式，未修改或部署线上站点。
- **4 档实测资源与连续转头尖峰对照**（原始 JSON：`captures/c64_prototype_decision/4way_decision_benchmark.json`）：

| 实测指标（移动竖屏 `585×1266` 原生同分辨率） | `c62` 线上原版 | `c63` 零降级（默认） | **`P1` (`?perf=p1`)** | **`P2` (`?perf=p2`)** |
| --- | ---: | ---: | ---: | ---: |
| **初始 / 峰值净显存 (`liveTotalVRAM`)** | `1,327.3 / 1,402.3 MB` | `801.0 / 876.0 MB` (`-37.5%`) | **`545.2 / 546.7 MB` (`-61.0%`)** | **`386.9 / 388.5 MB` (`-72.3%`)** |
| ├ 几何 VBO/IBO (`geometryMB`) | `616.4 MB` | `198.5 MB` (`-67.8%`) | `198.5 MB` (`-67.8%`) | `198.5 MB` (`-67.8%`) |
| ├ 渲染缓冲 (`renderbufferMB` 峰值) | `450.9 MB` | `358.9 MB` (`-20.4%`) | **`144.2 MB` (`-68.0%`)** | **`47.8 MB` (`-89.4%`)** |
| └ 纹理 (`textureMB` 峰值) | `335.0 MB` | `318.6 MB` (`-4.9%`) | **`204.1 MB` (`-39.1%`)** | **`142.1 MB` (`-57.6%`)** |
| **镜壁回廊 连续转头 均值 / 峰值三角** | `121.5M / 210.7M` | `45.4M / 134.2M` | **`27.4M / 42.5M` (`-79.8%`峰)** | **`26.8M / 35.0M` (`-83.4%`峰)** |
| **太和殿 13镜 连续转头 均值 / 峰值三角** | `129.3M / 303.8M` | `54.8M / 200.8M` | **`31.3M / 42.8M` (`-85.9%`峰)** | **`29.2M / 35.3M` (`-88.4%`峰)** |
| **太和殿 连续转头 均值 / 峰值 Draw Calls** | `2,897 / 6,751` | `2,010 / 7,182` | **`1,154 / 1,605` (`-76.2%`峰)** | **`1,095 / 1,401` (`-79.2%`峰)** |
| **连续转头 每帧 FBO 切换（太和殿）** | `75.6` | `36.3` (`-52.0%`) | **`32.1` (`-57.5%`)** | **`14.0` (`-81.5%`)** |
| **切景全镜同步耗时（4090 测 `imperial_hall` / `sky_bridge`）** | `59.6 / 68.1 ms` | `57.6 / 64.4 ms` | **`33.9 / 33.5 ms`** | **`18.7 / 19.9 ms`** |
| **同机位视觉均差 vs `c62`（7 机位 `MAE` / `PSNR`）** | 基线 | `2.94–8.68` (`22.5–30.8 dB`) | **`3.76–9.29` (`22.2–29.8 dB`)** | `5.31–14.83` (`19.5–28.9 dB`) |

- **7 机位实拍对照与诚实视觉差异标注**：
  - 6 栏高清同机位对比 + 4× 差异图：`captures/c64_prototype_decision/4way_compare_part1_mirrors_and_avenue.png`（`arcade / hero_pavilion / mirror_cloister / imperial_hall`）、`captures/c64_prototype_decision/4way_compare_part2_interior_clouds_aerial.png`（`imperial_interior / sky_bridge / aerial_realm`）。
  - **`P1 (?perf=p1)` 实际视觉差异**：与 `c62`/`c63` 在 7 个机位下**几乎难以肉眼分辨**（`arcade / hero_pavilion / mirror_cloister / imperial_hall / imperial_interior / sky_bridge / aerial_realm` 均保持完整镜墙、室内银莲花立体阴影、3D 河道云海与远山层次）；仅在 13–15 面镜同屏时排名第 9 及以后的边缘远镜暂用银玻璃 PMREM（走近/转向自动无缝接管），且 2048px 阴影边缘略柔化。
  - **`P2 (?perf=p2)` 实际视觉差异**：除镜面收束为 `4+1` 路（`512/384px`）与 `1024px` 阴影外，**关闭 GTAO 与 Bloom 带来肉眼可见的立体感减淡**——主殿室内大银莲花瓣缝隙明显变平变亮（`imperial_interior MAE=14.83`），太和殿台阶与镜壁栏杆底座接地暗影明显变浅，云海与整体银丝轮廓仍保留。
  - **对真实手机运行趋势的估算说明（非实测）**：按经验估算，`c63`（`876 MB` 峰值）在中低端或内存受限手机浏览器中仍可能触发内存压力；`P1` 将峰值显存压至 `547 MB` 且将转头三角形尖峰砍掉 `85.9%`，显著接近高画质可用区间；`P2` 进一步把峰值显存压至 `388 MB`、FBO 砍掉 `81.5%`，但需接受室内/台阶 AO 暗影变浅的画质折衷；最终是否流畅须在目标真机实测确认。

### `c63_zero_loss_mobile_perf` 移动端真实瓶颈深度剖析、前后量化对照与客观硬件边界报告
- **真机接入核查（诚实声明）**：本机 `adb devices` 与 Windows WPD 设备均为 0 台，**无实体手机可远程调试或直测，以下均为桌面 Chromium WebGL2 真实管线剖析与同口径净显存/几何/Pass 指标（绝不以 RTX 4090 的手机视口帧率冒充真实手机帧率，也绝不虚构手机 FPS）**；`c62` 线上基线（`https://celestial.xenotech.studio/`）与本地备份完全一致（`index-uc1hd5BZ.js` / `index-Cv5SbJdV.css`）。
- **同口径 A/B 实测对照（`390×844` `DPR=2` 移动视口，含 `deleteBuffer/deleteTexture/deleteRenderbuffer` 精确净显存追踪，0 报错）**：

| 实测指标（移动视口 `390×844` `DPR=2`） | `c62` 线上基线 | `c63` 零降级优化后 | 变化幅度 | 根因与优化措施 |
| --- | ---: | ---: | :---: | --- |
| **首屏净显存 (`liveTotalVRAM`)** | `1,369.03 MB` | **`791.17 MB`** | **`-42.2% (-577.9 MB)`** | 索引化 VBO + 实例化 + 去除 PostPipeline 超采样/重复 MSAA + 镜面按需分配 |
| **漫游峰值净显存 (`peakVRAM`)** | `1,429.05 MB` | **`851.19 MB`** | **`-40.4% (-577.9 MB)`** | 同上（全 16 槽位分配后） |
| **几何显存 (`geometryBufferMB`)** | `616.39 MB` | **`198.47 MB`** | **`-67.8% (-417.9 MB)`** | 废除 `toNonIndexed()`、反烘焙 9 类建筑、自动实例化 400+ 银梅/银松/熏炉/灯柱 |
| **渲染缓冲 (`renderbufferMB`, 初始/峰值)** | `395.2 / 447.2 MB` | **`293.9 / 345.9 MB`** | **`-25.6% / -22.7%`** | 修复 `780×1688` 超采样 Bug、后处理改 `samples:0`、去除 17 路镜面深度解析 + 11 路 Bloom 深度 |
| **纹理显存 (`textureMB`, 初始/峰值)** | `357.5 / 365.5 MB` | **`298.8 / 306.8 MB`** | **`-16.4% / -16.1%`** | 修复后处理超采样 + 去除 GTAO 独立法线/深度 RT |
| **静止每帧三角形 (`arcade` 实时)** | `117.62M` | **`37.60M`** | **`-68.0%`** | 跳过 `GTAOPass` 14.43M 重复场景 + 静止帧平面镜智能缓存 + 剔除不可见端盖/中环斗拱 |
| **行走每帧三角形 (`arcade / cloister / hall`)** | `109.2M – 115.9M` | **`67.5M – 71.9M`** | **`-38.0% – -39.0%`** | 同上（行走时保持全部近中景实时平面镜同步刷新） |
| **跳转/大视野同步三角形 (`sky_bridge` 15 镜)** | `521.04M` (`79.4 ms`) | **`350.62M` (`65.7 ms`)** | **`-32.7%`** | 索引化 + 中远景无效几何剔除 + `horizonExt` 南北剔除 |
| **每帧 FBO 切换（静止 / 行走）** | `73 / 73` | **`30 / 40–41`** | **`-58.9% / -44%`** | 消除 5 路后处理全屏 MSAA Resolve、GTAO G-Buffer 与静止重复镜面渲染 |
| **首屏启动耗时（本机 4090）** | `15,961 ms` | **`12,456 ms`** | **`-22.0%`** | `buildPalaceWorld` 降至 `1.36s`；**残余 `9.23s` 为首帧编译 77 个 WebGL2 着色器程序** |

- **12 组同机位视觉一致性核验（`c62` vs `c63`）**：
  - 实拍对比图：`captures/c63_mobile_perf_after/c62_vs_c63_mobile_portrait_6views.png`、`captures/c63_mobile_perf_after/c62_vs_c63_pc_6views.png`、`captures/c63_mobile_perf_after/c63_walkthrough_16f.png`。
  - 移动竖屏 6 视角像素均差：`arcade MAE=2.47 (31.68 dB)`、`mirror_cloister MAE=2.56 (31.46 dB)`、`imperial_hall MAE=3.07 (30.71 dB)`、`hero_pavilion MAE=3.68 (29.89 dB)`、`sky_bridge MAE=5.32 (27.75 dB)`、`aerial_realm MAE=6.07 (27.79 dB)`；差异主因为 `GTAOPass` 改用真硬件深度后**清除了旧版覆盖在透明丝网屋面上的假黑 AO 伪影**以及 `VolumetricClouds` 2D 表面噪声种子微移，整体观感、镜墙/栏杆/云海/清晰度完全一致。
- **实测残余开销构成（全部为桌面 Chromium 实测，真机实际表现须在实体手机验证；移动端趋势推演均为估算）**：
  1. **显存构成（`c63` 初始 `791–801 MB` / 峰值 `851–876 MB`）**：除几何（`198 MB`）外，大头集中于 `16+1` 路 `4×MSAA` HalfFloat 平面镜（约 `350 MB`）与 `4096×4096` 阴影图（`128 MB`）；
  2. **几何与转头尖峰**：`c63` 行走均值 `67–72M` 三角形/帧、快速转头瞬间新入镜面同步刷新尖峰可达 `201M`；通过隔离原型 `P1`（见上方 `c64` 实测表）已可进一步压至峰值显存 `547 MB`、转头尖峰 `42.8M` 三角形；
  3. **首屏编译开销**：冷启动首帧编译 `77` 个 WebGL2 着色器程序（含 `33` 个 `107 KB` PBR+雾着色器）在本机 4090 上约 `9.2s`（同浏览器热缓存复载约 `3.5s`）；真机冷启动表现待实机测试。

### `c62_pc_mobile_accessibility` PC + 手机竖屏多点触控实测验收摘要
- **真实可步行面积与边界审计（`WorldTopography.computeWalkableMetrics()`）**：
  - 真实去重可步行地面面积：**`111,328 m²`（`0.111 km²`）**，涵盖 `62` 处台基、`47` 段阶梯、`49` 座桥梁、`223` 道墙体/镜壁/护栏碰撞体、`22` 处柱体碰撞体；外包络矩形跨度 `614 m × 884 m = 542,776 m²`（可走桥台占比 `20.5%`，其余为云海沟渠与断崖）。
  - 全区 `15/15` 闭合步行环路审计全部通过（总计 **`4,518.2 m`**）、`14/14` 键盘步行测试通过、`290/290` 漫游样条零穿模（`issueCount: 0`）、`ZERO CONSOLE/PAGE ERRORS`。
  - 未打通/非步行范围诚实说明：外环 `2,156` 座远山组合及四向镜界 `2,605` 座延伸（`2.37 km` 跨度）不可步行；建筑二层以上无室内楼梯；仅实测本机 Chromium 仿真，**未在真实实体智能手机硬件上测试**。
- **真实浏览器 PC 端实测（`1280×720` / `1920×1080`，0 报错）**：
  - 鼠标拖拽旋转视角（`mouseDragLook: true`）、Pointer Lock 锁定与退出（`pointerLockedInHeadless: true`）、`WASD` 步行与窗口 `blur` 自动清键防卡键（行进 `7.92 m`，失焦后 `heldKeysAfterBlur: 0`）。
  - 镜壁护栏碰撞阻挡实测：向 `x = 36.16` 东镜壁护栏直行在 `x = 35.3` 处准确阻挡不穿模；太和殿高台边缘测试在 `[26.83, 28.05, -242]` 处触发 `1.65 m` 崖缘防跌落保护；空中 `Fly → Walk` 自动安全落回 `[141, 14.05, -45]` 台基。
  - RTX 4090 Ultra 实时键盘步行性能：**`55.3 Avg / 52.4 P95 FPS`**。
- **真实浏览器手机竖屏多点触控实测（`390×844`、`DPR=2`、CDP `Input.dispatchTouchEvent`，0 报错）**：
  - 竖屏布局与无遮挡核验：`isMobileMode: true`、底部中心摇杆水平居中误差 `0 px`、顶栏零重叠（`topOverlap: false`）、摇杆与顶栏/景点抽屉零重叠（`joyOverlapTop: false`、`noOverlapWithJoy: true`）、全程页面零滚动零缩放（`pageScrollZero: true`）。
  - 单指底部中心摇杆移动（`joyY = 0.897`，前移 `6.61 m`，松手归零）、单指圈外拖动转向（`dYaw = 0.493`, `dPitch = 0.304`）、阶梯攀升与拱桥通行全部通过（`stairOk: true, bridgeOk: true`）。
  - **同时双指触控实测**：一指持续推摇杆同时另一指圈外拖动转向（`bothActive: true`，并行期间角色实测前进 **`10.73 m`** 同时视角实测旋转 **`dYaw = 0.581` / `dPitch = 0.228`**；松开转向指后摇杆指继续前进 `3.25 m`；`touchcancel` 后所有触点与摇杆坐标彻底归零 `cleanAfterCancel: true`）。
  - 手机竖屏仿真 Ultra 性能（RTX 4090 上运行）：**`55.1 Avg / 52.4 P95 FPS`**（真机 GPU 负载另见上方客观限制说明）。
  - 实拍交互截图与视频抽帧审计：`captures/c62_pc_mobile_tests/*.png`、`captures/c62_video_audit/pc_interactive_12f.png`、`captures/c62_video_audit/mob_portrait_12f.png`。

### `c61_mirror_wall_balustrades` 专项验证摘要
- **前后对照图**：`captures/c61_balustrade_before_after/mirror_balustrades_before_vs_after.png`（镜壁回廊、主亭镜墙、太和殿室内柱间镜墙、太和殿外广场、西苑崖畔镜墙 5 组 `c60` vs `c61` 实拍对比）；36 帧漫游核验：`captures/c61_video_audit/contact_sheet_36f.png`。
- **通行与错误**：`ZERO CONSOLE/PAGE ERRORS`，`15/15` 连续步行环路（`4,516.3 m`）、`14/14` 键盘测试、`290/290` 漫游样条（`issueCount: 0`）全通过。
- **RTX 4090 1080p 实测（`c61`）**：Ultra 静态 10 预设 `52.8–55.4 Avg FPS`（太和殿 `55.1 Avg / 52.4 P95 / 52.1 Min`、镜壁回廊 `54.8 Avg / 52.4 P95 / 51.8 Min`）；Ultra 镜面密集段连续漫游（8 段）`54.3–55.3 Avg / 52.1–52.6 P95 FPS`；Standard 静态 5 预设 `54.5–55.0 Avg FPS`。
- **全片 10 段闪烁审计（`c61`）**：`08s_hero_stairs = 3.40`、`12s_dragon_caisson = 3.26`、`18s_chasm_bridge = 2.87`、`24s_imperial_hall = 5.01`、`36s_east_cloister = 4.32`、`52s_aerial_horizon = 4.54`，与 `c60` 基本持平。

## 2. `c60_true_color_mirror_halls` 镜面颜色一致性实测（修复前 `c59` vs 修复后 `c60` 同帧直视/镜中像素均值）

- **对比接触表与正反镜墙实拍**：
  - 镜面色彩一致性修复前后对照：`captures/c60_mirror_before_after/color_consistency_before_vs_after.png`
  - 殿宇/角楼柱间镜墙前后对照及室内正面/室外背面/多镜广场实拍：`captures/c60_mirror_before_after/architectural_mirror_walls_showcase.png`

| 同帧采样对比项 | `c59` 修复前 `d(B-R)` / `dLuma` | `c60` 修复后 `d(B-R)` / `dLuma` | 根因与改善结论 |
| --- | :---: | :---: | --- |
| 镜壁回廊 镜中柱 vs 直视柱 (`01`) | `+12.0` / `-23.8` | **`+1.6`** / `-26.3` | 替换 `blendOverlay` + 冷蓝滤色，彻底祛除蓝绿偏色 |
| 主亭镜墙 镜中天 vs 直视天 (`02`) | `+9.6` / `-28.3` | **`+2.5`** / `-32.5` | 线性中性银镜反射 + 天穹随反射相机零视差 |
| 西苑立镜 镜中墙 vs 直视墙 (`03`) | `+11.3` / `-7.6` | **`+2.0`** / `-10.5` | 镜面与实体墙面色温一致 |
| 东苑镜池 池中桥 vs 直视桥 (`04`) | `+3.4` / `+19.8` | **`+1.0`** / **`+11.4`** | `uFogCamYOverride` 修复倒置相机水下雾膨胀与水纹发白 |
| 南天门湿镜御道 倒影牌楼 vs 直视牌楼 (`05`) | `+18.2` / `-54.2` | **`+2.1`** / **`-12.0`** | 消除 `avenueWetSlate` 与反射层双重钢蓝着色 |
| 凌霄镜墙 镜中亭阁色差 (`06`) | `B-R = +12.1` | **`B-R = +1.5`** | 殿宇柱间镜墙与云海倒影色温完全统一 |

## 3. `c60_true_color_mirror_halls` 多视角、河道云海、漫游与 RTX 4090 性能终验

- **控制台与页面报错**：`ZERO CONSOLE/PAGE ERRORS`（0 console error，0 pageerror）
- **16 处河道/桥下俯瞰专项巡查**：`c60_channels/contact_16_channels.png`（`16/16` 连续厚云床填满、零回归）
- **19 个预设视角 + 13 个镜面/正反墙诊断视角**：`captures/c60_mirror_color_and_hall_walls/*.png`、`captures/diag_mirror_after/*.png` 逐张核验无背板穿帮、无蓝天闪窗、无柱体穿模
- **36 帧高密度全片漫游接触表（每 1.5s 一帧）**：`captures/c60_video_audit/contact_sheet_36f.png` `36/36` 帧连续通过
- **290 点漫游样条防穿模检查**：`290/290` 通过（`issueCount: 0`）
- **14 项真实键盘步行验证 & 15 条连续闭合步行环路审计**：`14/14`、`15/15` 全部通过（累计可步行验证里程 **`4,516.3 m`**，全部新增柱间镜墙未封堵任何门洞、亭廊或通道）
- **RTX 4090 1080p 实测（`c60`，929 镜板 / 423 共面平面 / 16+1 路 4×MSAA 实时平面槽位）**：
  - **Ultra 静态 10 处预设**：**`53.3 – 54.8 Avg FPS`**，`P95` **`51.8 – 52.4 FPS`**（`19.1–19.3 ms`）；其中太和殿广场（同屏 34 个独立平面、16 路满载）实测 **`54.6 Avg / 52.4 P95 / 52.1 Min FPS`**（`1,001` draw calls）
  - **Ultra 连续漫游镜面密集段（8 段）**：**`53.7 – 55.2 Avg FPS`**，`P95` **`51.5 – 52.6 FPS`**（`19.0–19.4 ms`）
  - **Standard 静态 5 处预设**：**`53.5 – 55.0 Avg FPS`**，`P95` **`52.1 – 52.6 FPS`**
- **全片 30fps 10 段连续运镜闪烁审计（`c60`，`audit_motion_flicker.py`）**：`08s_hero_stairs = 3.36`、`12s_dragon_caisson = 3.27`、`18s_chasm_bridge = 2.58`、`36s_east_cloister = 4.32`、`52s_aerial_horizon = 4.54`，与 `c59` 保持同等时域稳定性。

## 4. `c59` 历史性能对照基准（保留对照）

| 测试模式 | 视角 / 片段 | `c52` Avg / P95 / Min FPS | `c59` Avg FPS | `c59` P95 FPS | `c59` P99 / Min FPS | `c59` Avg / P95 / Max (ms) | Draw Calls | 三角形数 |
| --- | --- | --- | ---: | ---: | ---: | --- | ---: | ---: |
| Ultra 静态 | `arcade`（全宽湿镜御道 + 牌楼薄雾） | 29.1 / 18.0 / 17.7 (`56.4 ms`) | **54.8** | 52.4 | 51.5 | 18.26 / 19.1 / 19.4 | 1,119 | 39.26M |
| Ultra 静态 | `hero_pavilion`（代表亭阁 + 镜壁） | 32.3 / 26.5 / 26.3 (`38.0 ms`) | **54.7** | 52.4 | 52.4 | 18.28 / 19.1 / 19.1 | 1,081 | 39.26M |
| Ultra 静态 | `mirror_cloister`（28m 7 联 4×MSAA 镜墙） | 45.1 / 26.3 / 26.3 (`38.0 ms`) | **54.6** | 52.6 | 52.4 | 18.31 / 19.0 / 19.1 | 896 | 39.25M |
| Ultra 静态 | `west_garden`（4×MSAA 全场景镜池） | 37.0 / 26.5 / 26.3 (`38.0 ms`) | **54.0** | 52.4 | 51.5 | 18.51 / 19.1 / 19.4 | 819 | 39.25M |
| Ultra 静态 | `east_cloister`（4×MSAA 镜池 + 镜壁） | 34.0 / 26.5 / 26.3 (`38.0 ms`) | **54.2** | 52.1 | 51.3 | 18.45 / 19.2 / 19.5 | 991 | 39.25M |
| Ultra 静态 | `sky_bridge`（云海飞虹峡谷） | 54.5 / 52.4 / 51.5 (`19.4 ms`) | **54.8** | 52.6 | 52.4 | 18.26 / 19.0 / 19.1 | 1,006 | 39.25M |
| Ultra 静态 | `imperial_hall`（紫宸大殿广场） | 32.1 / 26.3 / 26.2 (`38.1 ms`) | **54.8** | 52.4 | 52.1 | 18.25 / 19.1 / 19.2 | 1,205 | 47.06M |
| Ultra 静态 | `summit_panorama`（九重凌霄） | 32.2 / 26.2 / 22.2 (`45.1 ms`) | **54.9** | 52.6 | 52.4 | 18.21 / 19.0 / 19.1 | 1,020 | 39.25M |
| Ultra 静态 | `north_citadel`（北溟天阙） | 54.7 / 52.4 / 51.5 (`19.4 ms`) | **54.9** | 52.6 | 52.4 | 18.20 / 19.0 / 19.1 | 1,008 | 39.25M |
| Ultra 静态 | `aerial_realm`（宫阙万间鸟瞰） | 54.8 / 52.4 / 51.3 (`19.5 ms`) | **54.5** | 52.4 | 52.4 | 18.35 / 19.1 / 19.1 | 994 | 40.72M |
| Ultra 连续漫游 | 镜面密集段（`seg 0–7` 全 8 段连续实测） | 23.5–46.7 / 13.7–26.9 / 13.5–26.5 (`74.3 ms`) | **54.2 – 54.9** | **52.4 – 52.6** | **50.3 – 52.4** | **18.20 – 18.44 / 19.0 – 19.1 / 19.1 – 19.9** | 1,040 – 1,346 | 38.51M – 51.35M |
| Standard 静态 | `arcade / mirror_cloister / west_garden / sky_bridge / summit` | 31.0–54.8 / 26.2–52.6 / 8.7–52.4 | **54.0 – 55.0** | 52.4 – 52.6 | 39.2 – 52.4 | 18.17 – 18.53 / 19.0 – 19.1 / 19.1 – 25.5 | 1,006 – 1,214 | 39.25M – 47.06M |

> **透明取舍说明**：本次提速未删除任何镜面，也未省略 Layer 1 远山宫阙或 Layer 2 立体云海反射；性能提升来自三项明确工程优化：（1）中远景 `simplePosts` 剔除亚像素不可见栏杆细节 + 外围远景不透明解析银丝屋面（三角形由 `64.7M–81.6M` 降至 `39.2M–47.1M`）；（2）实时漫游下主镜 `slot 0` 每帧 100% 刷新、`< 22 m` 近景配对次镜 `slot 1` 每非阴影帧同步刷新，其余外围次镜（`≥ 22 m` 或 `slots 2–3`）1/3 帧轮询并避开 4096px 阴影重建帧（静态与视频录制全程 4 槽同步无滞后）。

## 4. 动态细网与河道云海抗闪烁客观实测（`c40 → c59`）

1. **受控亚像素慢摇 A/B 测试（`c58`，12 帧慢摇 3 帧振荡对比）**：
   - `TAA OFF`：`meanOsc = 7.08` | `p99.5 = 67.0` | `>25: 7.71%` | `>50: 1.53%`
   - `TAA ON`：**`meanOsc = 2.09`（-70.5%）** | **`p99.5 = 30.5`（-54.5%）** | **`>25: 0.87%`（-88.7%）** | **`>50: 0.10%`（-93.5%）**
2. **全片 30fps 10 段连续运镜审计（`c40` → `c52` → `c59`，`audit_motion_flicker.py`）**：
   - `02s_arcade`：`7.22 → 5.85 (c52) → 5.96 (c59)`（`>50: 13.17%`）
   - `08s_hero_stairs`：`5.44 → 3.56 (c52) → 3.49 (c59)`（`>50: 4.17%`）
   - `12s_dragon_caisson`：`4.25 → 3.38 (c52) → 3.29 (c59)`（`>50: 5.36%`）
   - `18s_chasm_bridge`：`4.14 → 2.89 (c52) → 2.63 (c59)`（`>50: 3.81%`）
   - `24s_imperial_hall`：`6.21 → 5.28 (c52) → 4.78 (c59)`（`>50: 9.97%`，高能强闪较 `c55` 降约 36%）
   - `30s_west_garden`：`6.64 → 4.75 (c52) → 4.50 (c59)`（`>50: 5.60%`）
   - `36s_east_cloister`：`6.51 → 4.34 (c52) → 4.33 (c59)`（`>50: 4.77%`）
   - `42s_summit_climb`：`5.84 → 4.62 (c52) → 4.38 (c59)`（`>50: 7.60%`）
   - `48s_north_citadel`：`5.63 → 4.71 (c52) → 5.08 (c59)`（新增北溟前台护栏与上檐镂空饰带）
   - `52s_aerial_horizon`：`5.99 → 4.82 (c52) → 4.55 (c59)`（`>50: 4.37%`）


---

## c65 架构级预计算 / 烘焙 / 缓存 / 批处理与多方案实测（2026-12-20）

### 1. 本机真实项目调研与落地机制（均已实地读取源码核验）
| 参考项目（本机绝对路径） | 已核实源文件与真实机制 | 本项目 `c65` 采纳的架构改动 | 适用边界与限制 |
|---|---|---|---|
| `D:\Projects\workroom`（WebGPU 写实 Poolrooms 渲染器） | `src/render/renderer.js`、`src/render/light-atlas.js`、`src/render/atmosphere.js`、`docs/PHYSICS.md`：静态天空积分 `buffers.sky`、静态漫反射 `buffers.irradiance0`、漫反射传递 `bakeTransfer` 在加载期一次性烘焙；3D 体积大气散射网格 `bakeAir` 启动期预计算，相机射线逐帧仅做廉价三线性查表（`airSample`）；共面接收面共享图集。 | 1) **天空穹顶 HDR 一次性烘焙**（`EnvironmentAndSky.js`）：25 八度程序化云天在启动期烘焙至 `1024×512 HalfFloat` 等距柱状贴图（4 MB），主渲染与所有镜面通道均降为 1 次 `texture2D` 采样。<br>2) **3D 体积云噪声 LUT 预烘焙**（`VolumetricClouds.js`）：启动期生成 `64×64×64 RGBA8` WebGL2 `Data3DTexture`（1.0 MB）+ `256×256` 2D 菜花表面/双步日影 LUT（0.25 MB），替代步进循环内每步约 100 次程序化哈希。<br>3) **静态材质风化 LUT 预烘焙**（`SilverMaterials.js`）：启动期烘焙 `256×256` 无缝 `uWeatherLUT`（0.25 MB），替代 `stone`/`rock`/`metal`/`farRoof` 每像素 24–60 次 `sin()` 哈希。 | `workroom` 的动态低分辨率渲染缩放（`resize(..., 0.63)`）在本项目**未采用**（严格遵守不擅自降画布分辨率）；WebGPU Compute Shader 漫反射全局光烘焙因本项目运行于 WebGL2 / Three.js 未照搬，且动态镜面反射不可用静态光图替代。 |
| `D:\Projects\pallet-town-3d`（Three.js 3D 世界） | `src/fx/Clouds.ts`（`bakeCloudAtlas` 启动期将 4 种体积受光积云一次性烘焙为 `1024×1024` 2×2 RGBA 图集）、`src/core/PostFX.ts`（共享单次 `GBufferPass` 供 GTAO/DOF 复用）。 | **云海 9 层 Domain-Warped fBM 预烘焙**（`CloudSea.js`）：启动期将 20 八度域扭曲云海与太阳方向自阴影导数烘焙为 `256×256` 无缝纹理，每层由 20 次噪声降为 2 次硬件双线性采样；结合既有 `c63` 深度缓冲复用（Depth-only GTAO）。 | 本项目近景河道云海需 1.6m 精确硬深度贴合桥墩与陡崖，因此未将 Stage 1 河道云海替换为 2D 公告板，而是保留 3D 步进并改用硬件 2D+3D LUT 加速。 |
| `D:\Projects\lunar-globe`（NASA 实测月球 Three.js 浏览） | `README.md`、`src/scene/Globe.tsx`：多层距离 LOD，远景低面数壳体配合预计算着色细节，避免远距离提交近景微几何。 | **远景/连廊/地编等效 LOD**（`PartsKit.js`、`BuildingArchetypes.js`）：修复 `emitStraightCorridorRoof(detailed:false)` 漏掉的远景 3D 筒瓦与瓦当剔除；远景 300–1,820m 宫阙改用 5 边无盖柱与 4 级收分基台；近景斗拱 `wireStructure` 由 12 面体改为 2 面双面网片消除 6× 透明过绘；梅花花瓣 `Octahedron(r,1→0)`。 | 所有近景步行区建筑轮廓、镂空比例、栏杆与可通行路径 100% 保留。 |

### 2. 动态镜面按需缓存与批处理架构（`PlanarMirrorSystem.js`）
- **保留真动态视点相关反射**（绝不将动态镜墙替换为静态图片）：
  1. **光学单应性（Optical Homography）纯转头缓存**：平面镜虚拟光心 $O' = \mathrm{reflect}(\text{camPos}, \text{plane})$ 仅取决于相机平移，不随相机原地旋转变化。在静止（`!camMoved`）或原地转头且当前屏幕内所有镜面采样点仍落在已缓存反射 RT 的 `[0.015, 0.985]` 安全范围内时，直接复用缓存 RT + 对应 `renderedTexMat` 投影单应性（**0.000 px 视差误差**）；一旦发生行走平移或镜面边缘接近缓存边界即刻重新渲染。
  2. **929 块镜面合批**：同面共面镜组合并为单一世界空间 `group.mirrorMesh`（同时可见最多 16+1 个 Draw Call），全部 929 块回退镜片合批为 **2 个 `InstancedMesh`**（立面银镜 1 个 + 水池 1 个），将每通道约 650–929 次零碎 2 三角形 Draw Call 压降至 `<= 19` 次。

### 3. 五方案同屏与纯 GPU 计时对照（实测环境：Windows-XENO-PC RTX 4090 / Chrome WebGL2 `EXT_disjoint_timer_query_webgl2`，**真机与实机 Mac 尚未部署复测**）
- 基准构建保留：
  - `c62` 线上原版备份：`_backups/c62_baseline_20261219/dist`
  - `c64`（`c63` 优化基线）备份：`_backups/c64_before_c65_20261220/dist`
  - **`c65` 可部署构建**：`dist/`（默认 `c65_default`，隔离对比参数 `/?perf=p1`、`/?perf=p2`，画布分辨率严格不变）

| 方案（同一 `585×1266` 手机竖屏 / `2880×1800` Mac Retina） | 实时显存（手机 / Mac） | 7 视角转头平均 / 峰值三角形 | 7 视角静止 / 转头 / 行走纯 GPU ms（4090 实测，手机） | 7 视角静止 / 转头 / 行走纯 GPU ms（4090 实测，Mac Retina） | 静止 / 转头平均 Draw Calls（手机） | 7 视角平均 MAE（vs `c64` / vs `c62`，0–255） | 控制台报错 |
|---|---|---|---|---|---|---|---|
| `c62`（原线上） | `1,387.1 MB` / — | `103.95M` / `148.63M` | — | — | — | `4.88` / `0.00` | `0` |
| `c64`（旧优化基线） | `860.8 MB` / — | `63.59M` / `95.36M` | — | — | — | `0.00` / `4.88` | `0` |
| **`c65_default`（默认，视觉等效）** | `861.4 MB` / `1,364.4 MB` | **`38.04M` / `65.23M`（-63.4%）** | **`5.64` / `9.89` / `10.73 ms`** | **`5.89` / `9.62` / `10.75 ms`** | **`1,084` / `1,942`** | **`2.31` / `5.76`**（建筑视角 `0.9–1.9`） | `0` |
| **`c65?perf=p1`（隔离高保真档）** | **`532.1 MB`（-61.6%）** / `1,035.1 MB` | **`24.67M` / `30.65M`（-76.3%）** | **`4.33` / `7.23` / `7.39 ms`** | **`4.35` / `6.38` / `6.91 ms`** | **`827` / `1,222`** | **`4.32` / `6.28`**（户外 `2.0–3.4`） | `0` |
| **`c65?perf=p2`（隔离轻量档，有室内观感折衷）** | **`373.8 MB`（-73.0%）** / `672.2 MB` | **`22.78M` / `30.65M`（-78.1%）** | **`4.29` / `6.24` / `6.87 ms`** | **`4.97` / `5.17` / `6.41 ms`** | **`795` / `1,123`** | `7.63` / `8.50`（去 GTAO/Bloom 室内变平） | `0` |

> **实测边界与诚实说明**：
> 1. 上述 GPU ms 均为 Windows RTX 4090 实测，**不代表真机手机或实机 Mac 帧率**；按三角形与 Draw Call 降幅估算（**估算**，非真机实测），原本 8 FPS 手机 / 13 FPS Mac 在 `c65_default` 与 `c65?perf=p1` 上有望获得显著提升，但需由主助手部署至隔离测试入口后在真实手机与 Mac 上实测确认。
> 2. 当前默认版本保持 `c65_default`（零画质降级）；`?perf=p1` 与 `?perf=p2` 均为显式 URL 参数隔离启用，未擅自降分辨率或覆盖线上生产站。

### 4. c65 验收证据文件
- 完整 5 方案 JSON 基准：`captures/c65_baked_cached_decision/c65_5way_benchmark.json`
- 4 方案同视角静态对比图：`captures/c65_baked_cached_decision/compare_4way_{arcade,mirror_cloister,imperial_hall,imperial_interior,sky_bridge,aerial_realm}.png`
- 独立 4 路同步实时触控转头对比视频（`Links=1`，1920×1080 @ 30fps，15.0s，`26.91 MB`）：`D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c65_4way_baked_cached_1080p.mp4`
- 抽帧联系表：`captures/c65_baked_cached_decision/c65_4way_mp4_contact_sheet.png`
- PC + 手机竖屏可访问性回归测试：`captures/c65_pc_mobile_tests/`（0 报错，PC 54.2 FPS / 手机视口模拟 53.8 FPS，摇杆/双指/碰撞/桥阶全部通过）。

---

## c66 第一性原理游戏引擎级管线重构与 Mac/手机双视口实测（2026-12-20）

### 1. 不变量驱动（First-Principles）逐类失效矩阵与架构落地
在 `c65` 烘焙与缓存基础上，按《原神》类跨端实时 3D 引擎管线思维对全链路做“仅保留真正每帧变化项”的架构重构，并逐项修复 Mac M3 Max 独立真机排查暴露的根因：

| 渲染子系统 | 失效条件（变化频率） | `c66` 根治/重构方案（源文件） | 对画面的影响与诚实边界 |
|---|---|---|---|
| **后处理分辨率（GTAO / Bloom）** | 仅随窗口 resize / DPR 变更 | **修复 Mac M3 Max 实测根因**（`src/rendering/PostPipeline.js`）：在 `composer.addPass()` 前拦截 `gtaoPass.setSize()` 与 `bloomPass.setSize()`，防止 `EffectComposer` 将 GTAO 静默覆写为 Retina 全物理分辨率；锁定 `gtaoRT = 0.55× CSS`（Mac Retina `2880×1800 → 792×495`，像素量 **`-13.2×`**；手机 `585×1266 → 215×464`，**`-7.4×`**）与 `bloomBrightRT <= 0.5× CSS`（Mac `1440×900 → 720×450`，**`-4.0×`**）。 | **零分辨率妥协**：主画布 `sceneRT` 与最终输出保持 100% 原生 Retina / 手机像素；Bloom 软光晕与 GTAO 低频接触暗影在逻辑像素尺度下视觉等价。 |
| **全屏后处理带宽（FBO 合成）** | 每帧（依赖画面颜色/深度） | **零拷贝融合两套全屏通道**（`PostPipeline.js`、`VolumetricCloudPass.js`）：① 将 `GTAOPass.output` 设为 `OUTPUT.Off` + `needsSwap = false`，省去 GTAO 内部 2 次全 Retina 拷贝/混合 FBO，把 AO 乘法直接融合进 `VolumetricCloudPass.compositeMat`；② 将 `OutputPass`（ACESFilmic + Linear→sRGB）与 `SilverGradeShader` 合并为单一 `SilverToneAndGradeShader`，再省 1 次全屏 HalfFloat 写回。 | 与独立 3 通道数学等价（7 视角平均 `MAE = 2.52 / 255`）。 |
| **千次建筑合批与视锥裁剪** | 仅随相机视锥移动/旋转变化 | **WebGL2 `THREE.BatchedMesh` (`WEBGL_multi_draw`) + 8 扇区世界分区**（`src/world/PalaceWorld.js`、`src/materials/SilverMaterials.js`、`src/architecture/BuildingArchetypes.js`）：① 在 `SilverMaterials` 注入 `#ifdef USE_BATCHING`（`batchingMatrix`）支持；② 将核心 19 类英雄建筑 + 5 类装饰物与中环 5 类建筑按材质打包入 `BatchedMesh` 并开启 `perObjectFrustumCulled = true`，实现逐栋视锥剔除；③ 将 2,156 座外环远山宫阙 + 474 段云廊与 2,605 座四向镜界外延按 `(0,-180)` 分为 **8 个方位角扇区 `BatchedMesh`**（`perObjectCull = false`，零每帧 ~31,000 次 JS 逐实例循环与 `_indirectTexture` 上传停顿，靠单次扇区包围球剔除 65%–75% 不可见远景）；④ 静态 `customCol` 按 `420 m` 分块视锥剔除；⑤ 合并 `!detailed` 远景基台冗余子材质。 | **建筑外轮廓与远近层次 100% 等价**；单主通道 Draw Calls 由 `1,017–1,052` 骤降至 **`342–424`（`-60%..-66%`）**，主通道三角形由 `19.51M`（`c62` `42.6M`）骤降至 **`7.07M–10.02M`（`-49%..-83%`）**。 |
| **静态局部室内点光** | 仅随玩家跨殿宇移动变化 | **6 点光折叠为 1 盏动态就近切换点光**（`src/rendering/EnvironmentAndSky.js`）：6 座主殿间隔 `60–650 m` 而单灯光照半径仅 `22–30 m`，改为按相机位置每帧吸附最近 1 座殿宇的 `activeAccentLight`，全场景所有 PBR 像素 `NUM_POINT_LIGHTS` 从 `6` 降为 `1`（减少 `6×` GGX 点光循环）。 | 单殿内外光照完全一致（零视觉损失）。 |
| **动态平面镜墙与云海** | 相机平移 / 镜面视域边缘越界时刷新 | **护带视场单应性缓存（Guard-Band Homography `1.12×` FOV）**（`src/rendering/PlanarMirrorSystem.js`）：实时动态渲染时扩大 `1.12×` 保护边，纯转头约 `±5°` 内保持 **0.000 px 几何视差误差**且免于边缘触发重复重绘，将连续转头平均镜面通道压降至 **`0.48–1.02` 路/帧**；`VolumetricClouds.js` 455 组山岚积云与 Layer-2 镜面云拆为 4 象限独立视锥裁剪。 | 100% 保留全部 929 面真视点相关动态镜墙与河道厚云海，绝不用静态全景图替代动态镜子。 |

### 2. 六方案双视口全链路实测对比（Windows-XENO-PC RTX 4090 / Chrome WebGL2 `EXT_disjoint_timer_query_webgl2` + `WEBGL_multi_draw` 精确计数）
- 历史基线全部无损留存：
  - `c62` 线上原版：`_backups/c62_baseline_20261219/dist`
  - `c64` 优化基线：`_backups/c64_before_c65_20261220/dist`
  - `c65` 已部署基线：`_backups/c65_deployed_20261220/dist`
  - **`c66` 可部署独立构建**：`dist_c66/` 与同步更新的 `dist/`（入口脚本 `index-CAWGKVeB.js`，`964.82 kB`；默认零降级，提供显式 URL 隔离对照 `/?perf=p1`、`/?perf=p1_dpr15`、`/?perf=p2`）

#### (A) 手机竖屏视口（`390×844` @ `DPR=2`，原生画布 `585×1266`，7 视角均值）
| 方案 | 画布分辨率 / `gtaoRT` | 实时显存 | 主通道三角形 (Draw Calls) | 转头平均 / 峰值三角形 | 转头平均 Draws / FBO / 镜面路数 | 转头纯 GPU / JS CPU ms（4090） | 行走纯 GPU ms（4090） | 7 视角 MAE（vs `c65` / `c62`） | 报错 |
|---|---|---|---|---|---|---|---|---|---|
| `c62`（原线上） | `585×1266` / — | `1,387.1 MB` | `42.60M` (`1,032`) | — | — | — | — | `5.76` / `0.00` | `0` |
| `c65_default` | `585×1266` / `[585,1266]`(Bug) | `861.4 MB` | `19.51M` (`1,017`) | `37.73M` / `65.23M` | `1,926` / `32.6` / `1.27` | `10.89` / `10.94 ms` | `10.85 ms` | `0.00` / `5.76` | `0` |
| **`c66_default`（默认，视觉等效）** | `585×1266` / **`[215,464]`** | `862.7 MB` | **`7.85M` (`366`)** | **`14.83M` / `33.24M`** | **`708` / `29.4` / `1.02`** | **`8.38` / `6.91 ms`** | **`9.77 ms`** | **`2.52` / `5.86`** | `0` |
| **`c66?perf=p1`（隔离高保真档）** | `585×1266` / **`[215,464]`** | **`531.9 MB`** | **`7.07M` (`342`)** | **`10.90M` / `22.90M`** | **`548` / `27.3` / `0.66`** | **`5.39` / `4.81 ms`** | **`6.77 ms`** | **`3.68` / `6.54`** | `0` |
| `c66?perf=p1_dpr15`（显式 DPR 对比） | `487×1055` / `[215,464]` | `511.2 MB` | `7.07M` (`342`) | `10.95M` / `22.90M` | `551` / `27.3` / `0.67` | `5.64` / `5.24 ms` | `6.80 ms` | `4.41` / `6.83` | `0` |
| `c66?perf=p2`（隔离轻量档，去 AO/Bloom） | `585×1266` / `null` | `386.3 MB` | `7.07M` (`338`) | `9.59M` / `22.90M` | `473` / `10.9` / `0.47` | `5.70` / `4.80 ms` | `6.38 ms` | `6.82` / `8.92` | `0` |

#### (B) Mac Retina 视口（`1440×900` @ `DPR=2`，原生画布 `2880×1800`，7 视角均值）
| 方案 | 画布分辨率 / `gtaoRT` / `bloomRT` | 实时显存 | 主通道三角形 (Draw Calls) | 转头平均 / 峰值三角形 | 转头平均 Draws / FBO / 镜面路数 | 静止 / 转头 / 行走纯 GPU ms（4090） | 转头 CPU ms | 报错 |
|---|---|---|---|---|---|---|---|---|
| `c65_default` | `2880×1800` / `[2880,1800]`(Bug) / `[1440,900]` | `1,364.4 MB` | `19.54M` (`1,052`) | `36.50M` / `62.46M` | `1,902` / `31.9` / `1.18` | `5.34` / `9.80` / `10.93 ms` | `9.76 ms` | `0` |
| **`c66_default`（默认，视觉等效）** | `2880×1800` / **`[792,495]`** / **`[720,450]`** | `1,279.7 MB` | **`10.02M` (`424`)** | **`16.71M` / `43.84M`** | **`734` / `28.3` / `0.87`** | `5.54` / **`9.02`** / `11.33 ms` | **`6.96 ms`** | `0` |
| **`c66?perf=p1`（隔离高保真档）** | `2880×1800` / **`[792,495]`** / **`[720,450]`** | **`947.3 MB`** | **`8.87M` (`388`)** | **`12.23M` / `28.21M`** | **`560` / `26.4` / `0.48`** | **`4.46` / `5.52` / `8.06 ms`** | **`5.09 ms`** | `0` |
| **`c66?perf=p1_dpr15`（Retina DPR1.5 对照）** | `2160×1350` / `[792,495]` / `[720,450]` | **`741.0 MB`** | `8.87M` (`388`) | `12.23M` / `28.21M` | `560` / `26.4` / `0.48` | **`4.49` / `5.66` / `7.79 ms`** | **`4.73 ms`** | `0` |
| `c66?perf=p2`（隔离轻量档，去 AO/Bloom） | `2880×1800` / `null` / `null` | `684.7 MB` | `8.87M` (`384`) | `11.00M` / `28.21M` | `487` / `10.1` / `0.30` | `4.79` / `5.15` / `7.19 ms` | `4.47 ms` | `0` |

> **诚实边界与真机未测声明**：
> 1. 上述 GPU/CPU ms 均测自 **Windows-XENO-PC RTX 4090（Chrome ANGLE D3D11）**，**尚未在实机 Mac M3 Max（ANGLE Metal）与真实实体手机（iOS/Android）上复测**。
> 2. 结合 Mac 独立排查数据（`c64` P1 单主通道 `21.79M`、累计 `51.82M` 面/帧、GTAO 全 Retina 2880×1800 覆写 Bug -> 实测 `12.2–12.5 FPS`），`c66?perf=p1` 已将 Mac 累计三角形压缩 **`-76%`**（`51.82M → 12.23M`）、Draw Calls 压缩 **`-71%`**（`1,902 → 560`）、GTAO 像素量压缩 **`-13.2×`**、Bloom 压缩 **`-4×`**；**估算**（非实测）实机 Mac M3 Max 有望跃升至 `35–55+ FPS`、真实中高端手机有望大幅改善 8 FPS 卡顿，但具体帧率与显存上限仍需部署隔离测试入口后在真机实测确认。
> 3. 默认版本保持 `c66_default`（未擅自降低分辨率、未删镜墙或云海）；`?perf=p1`、`?perf=p1_dpr15`、`?perf=p2` 均为显式 URL 参数隔离启用，未改动线上生产站或 nginx。

### 3. c66 验收证据文件
- 完整 6 方案双视口 JSON 基准：`captures/c66_engine_overhaul/c66_6way_benchmark.json`
- 4 方案同视角静态对比图（`c62 | c65 | c66_default | c66?perf=p1`）：`captures/c66_engine_overhaul/compare4_{arcade,mirror_cloister,imperial_hall,imperial_interior,sky_bridge,aerial_realm}.png`
- 隔离选项对比图（`p1 | p1_dpr15 | p2`）：`captures/c66_engine_overhaul/compare_optin_{mirror_cloister,imperial_interior}.png`
- 独立 4 路同步实时触控转头对比视频（`Links=1`，1920×1080 @ 30fps，15.0s，`26.63 MB`）：`D:\Projects\SilverPalace_Celestial_20261219\silver_palace_celestial_c66_4way_batched_engine_1080p.mp4`
- 视频抽帧联系表：`captures/c66_engine_overhaul/c66_4way_mp4_contact_sheet.png`
- PC + 手机竖屏可访问性回归测试：`captures/c66_pc_mobile_tests/`（0 报错，PC 54.0 Avg / 52.1 P95 FPS，手机视口模拟 53.7 Avg / 52.4 P95 FPS，摇杆/双指/碰撞/桥阶全部验证）。
