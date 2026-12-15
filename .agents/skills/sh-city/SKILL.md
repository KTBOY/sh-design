---
name: sh-city
description: 用于 sh-design 产品城市、Three.js 地标、拾取、动画、移动端渲染及资源释放问题。仅处理场景子任务。
---

# 产品城市

1. 从 docs/.vitepress/theme 下 products/meta.ts 的 ALL_TOOLS → VISIBLE_TOOLS（排除 hidden）→ DISTRICT_TOOLS（再排除 catalogOnly）核对 HomeProducts.vue 实际传参，再跟到 components/toolcity 的 HomeToolCity.vue、ToolCityStage.vue。按需查 scene/landmarks.ts、district.ts、links.ts、city.ts。先复现，区分标识映射、相机、拾取、渲染和导航。区分全量目录、地标定义和实际入城集合，先核对测试使用的集合。只读请求不写文件、不构建。
2. 用同一产品标识对照卡片、地标和落地页。覆盖重排、子集、未知标识、快速 A→B→A、拖动松手误触、离开重进。检查内部链接的站点 base 和外链。保留无 WebGL 时的产品入口。
3. 动画确认取消、归位、后台暂停和减少动态效果。跟踪 RAF、观察器、事件、纹理、材质、几何体和 renderer 的所有者。共享资源由最后一个持有者释放，避免重复销毁。
4. 实施后跑 node scripts/test-product-city.mjs 和 pnpm docs:build。性能任务固定设备、视口、DPR、相机路径，记录预热、采样时长、帧间隔中位数与 P95、draw calls 和重进前后资源数。区分软件渲染与真机，不能测量时列缺口。
