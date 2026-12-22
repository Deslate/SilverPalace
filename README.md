# 银阙万重境 · Silver Palace

一个纯前端、纯程序化生成的 Three.js 银丝古建云海漫游场景。

## 缘起与初衷

这个小项目的念头很简单：逛景点时被银丝镂空古建、镜面反射和云雾交织的氛围打动，回来后很想把脑海里的那份印象具像化，做成一个真的可以走进去、飞起来四处看看的三维场景。

在实现的过程中，也顺手把它当成一次面向这种轻透银丝美术风格的 Three.js 工程实践——从全程序化建筑构件与镂空着色，到动态平面反射、硬件深度体积云、合批与显存/帧率调优，前前后后踩了不少坑。在 AI 辅助开发越来越顺手的当下，大家用完全不同的代码也能很快做出各自心里的类似画面；把这份项目和工程整理放出来，主要是想和大家交流、学习，希望能给未来想要 vibe coding 自己 dream scene 的朋友留一份可直接参考的实战样本，少走一些让 AI 从零造轮子、反复摸索渲染与性能优化方法的弯路。

## 视觉灵感参考

下面几张图是搭建场景时主要的氛围与建筑细节参考（原图已做高压缩 WebP 处理并清除拍摄元数据）：

| 整体氛围与构图概念参考 | 多层镂空银丝飞檐 |
| :---: | :---: |
| ![整体概念参考](insperations/concept_celestial_palace.webp) | ![多层银丝飞檐](insperations/ref_wire_eaves.webp) |

| 八角银丝盘龙藻井 | 银丝斗拱与檐铃 | 镂空瓦当与脊兽 | 银丝栏杆与镜面回廊 |
| :---: | :---: | :---: | :---: |
| ![盘龙藻井](insperations/ref_dragon_caisson.webp) | ![银丝斗拱](insperations/ref_dougong_bracket.webp) | ![瓦当与脊兽](insperations/ref_roof_finials.webp) | ![栏杆与镜壁](insperations/ref_mirror_balustrade.webp) |

> **说明**：以上概念图与实景照片**仅用于视觉灵感展示**，未作为 3D 运行时贴图或模型素材使用。相关图片权利仍归原作者 / 原拍摄者所有，不包含在项目代码的 MIT 许可范围内。

## 可供参考的 Three.js 工程实践

如果准备用 Three.js + AI 搭建自己的大规模风格化场景，以下几部分实现或许可以直接拿去参考或拆解：

- **全程序化架构与零外部资产包**：所有古建原型、镂空纹样贴图、银白 HDR 天空 IBL 与地形碰撞均由代码生成（`src/architecture/`、`src/materials/`、`src/world/`），便于迭代参数与控制包体。
- **高密度场景的合批与显存管理**：采用流式索引化几何收集（`src/geometry/GeometryCollector.js`）、`InstancedMesh` / `BatchedMesh` 分区视锥剔除与引导阶段 GPU 上传后释放 CPU TypedArray，大幅压降 Draw Calls 与峰值堆内存。
- **大规模共面合并平面反射**：`src/rendering/PlanarMirrorSystem.js` 将同平面镜墙/水池合并为共享槽位，结合单应性缓存与逐帧同步主地面反射，兼顾倒影观感与流畅帧率。
- **零拷贝融合后处理与体积云**：`src/rendering/PostPipeline.js`、`src/rendering/VolumetricCloudPass.js` 将深度裁剪 3D 体积云、CSS 缩放 GTAO、TAA 与半分辨率 Bloom 融合调度，减少全屏 FBO 带宽浪费。
- **桌面与手机双端第一人称体验**：`src/controls/ExplorerController.js` 实现了桌面 Pointer Lock 自由视角、步行零 Roll 步态与 Shift 洋流滑翔、双击空格防误触飞行切换，以及手机竖屏双指独立触控（底部摇杆 + 圈外转向）。

更详尽的迭代测试与性能实测记录保留在 [`README_zh.md`](./README_zh.md) 与 [`VALIDATION_zh.md`](./VALIDATION_zh.md) 中。

## 本地运行与操作

```bash
npm ci
npm run dev      # 开发模式 (http://127.0.0.1:5318/)
npm run build    # 构建静态产物到 dist/
npm run preview  # 本地预览构建产物
```

- **桌面端**：点击画布进入自由视角后直接移动鼠标环顾（无需按住按键，`ESC` 释放光标操作界面）；`WASD` / 方向键漫游，`Shift` 洋流滑翔加速，双击 `Space`（或 `F`）切换自由飞行（飞行中长按 `Space` / `E` 上升，`Q` / `C` 下降），`G` 切换光影画质，`V` 隐藏/恢复 UI，`R` 返回安全地面，`?` 查看操作指南。
- **手机竖屏**：底部虚拟摇杆 360° 移动，摇杆圈外拖动旋转视角，支持双指同时操作；顶部 `Places` 跳转地标，`Menu` 调整漫游/雾效/光影，`About` 查看本中文项目说明。

## 开源与交流

本项目原创代码采用 **MIT** 协议（见 [`LICENSE`](./LICENSE)），欢迎交流、学习、参考或按自己的想法重构；第三方开源依赖及灵感图片的权利说明请见 [`LICENSES.md`](./LICENSES.md)。
