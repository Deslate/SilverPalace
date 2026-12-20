# 资源与许可说明（LICENSES）

本项目位于独立目录 `D:\Projects\SilverArcade_20261216\web\silver_palace`，所有运行时资源与开源依赖清单如下：

1. **环境光照 HDRI（`public/assets/sky.hdr`）**
   - 资产名称：Kloofendal 38d Partly Cloudy (Pure Sky)
   - 来源：Poly Haven — https://polyhaven.com/a/kloofendal_38d_partly_cloudy_puresky
   - 作者：Greg Zaal、Jarod Guest
   - 许可：**CC0 1.0 Universal（公有领域）**
   - 说明：运行时在内存中执行去饱和与银白影调校正用于 IBL 反射照明。

2. **开源软件依赖**
   - **Three.js (`0.185.1`)**：MIT License — https://github.com/mrdoob/three.js/blob/dev/LICENSE
   - **Vite (`7.3.6`)**：MIT License — https://github.com/vitejs/vite/blob/main/LICENSE
   - 完整依赖锁定见本目录 `package.json` 与 `package-lock.json`，各依赖原始 LICENSE 文件保留在 `node_modules/` 内。

3. **原创程序化资产**
   - 本目录 `src/` 下的全部三维建筑几何、程序化拉丝金属/银石板贴图、瓦当/滴水/悬鱼/回纹栏板/雀替花牙/鸱吻/宫灯矢量镂空贴图、解析抗锯齿银丝网着色器、流动云海着色器及场景编排代码均为本项目全新原创代码生成，不依赖任何第三方商业 3D 模型或贴图包。

4. **参考图使用边界**
   - 原项目 `D:\Projects\SilverArcade_20261216\references\ref1..ref22` 及需求文档内照片、`web\world_study\visual_references\` 商业概念图仅用于本地视觉对比与建筑形制研究，**未作为网页运行时贴图、未复制进本目录、未再分发**。其版权归原拍摄者/权利人所有。
