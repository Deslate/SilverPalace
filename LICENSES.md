# 资源与许可说明（LICENSES）

本文件说明本仓库中项目代码、第三方开源依赖及灵感展示图片各自的授权边界。

1. **本项目原创代码（MIT License）**
   - 本仓库中原创编写的程序代码、着色器、程序化几何/贴图生成逻辑与网页前端界面（`src/`、`index.html`、`vite.config.mjs`、`scripts/` 等）采用 **MIT 协议** 开源，全文见仓库根目录 [`LICENSE`](./LICENSE)。
   - 场景中的三维建筑几何、程序化银丝/金属/石材贴图、天空环境光照（程序化 Float32 HDR IBL）、体积云与后处理管线均为代码程序化生成，未使用第三方商业模型或外部贴图包。

2. **第三方开源软件依赖（各自保留原许可证）**
   - **Three.js (`0.185.1`)**：MIT License — https://github.com/mrdoob/three.js/blob/dev/LICENSE
   - **Vite (`7.3.6`)**：MIT License — https://github.com/vitejs/vite/blob/main/LICENSE
   - 完整依赖版本锁定见 `package.json` 与 `package-lock.json`，各依赖原始许可文本保留于 `node_modules/` 内，不由本项目代为重新授权。

3. **视觉灵感参考图（`insperations/`，仅用于灵感展示）**
   - `insperations/` 目录下的高压缩 WebP 概念图与建筑细节照片（均已清除 EXIF/GPS 元数据）**仅用于在仓库 README 与网站说明页中展示视觉灵感来源**，未作为 3D 场景运行时贴图、材质或背景投影使用。
   - **上述灵感参考图不包含在 MIT 代码许可授权范围内**，其权利仍归原作者 / 原拍摄者所有；原图未改动并保留于本地工作区。
   - 其他来源不明、含路人隐私或第三方商业版权的本地研究参考图（如历史实验目录中的第三方网络图与含人物/商铺照片）均未收录、未打包、未公开。
