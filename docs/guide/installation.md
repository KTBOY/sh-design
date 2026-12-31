# 安装

## 环境要求

- [Vue](https://vuejs.org/) `>= 3.2`
- 现代浏览器或 SSR 环境

服务端可以渲染直接传入地址的原生图片和关闭虚拟化后的卡片内容。容器实际大小和卡片定位在浏览器挂载时测量。默认的虚拟列表只在客户端生成可视项，`loader` 和 `lazy="observer"` 也会等客户端激活后再加载。

## 使用包管理器安装

::: code-group

```bash [npm]
npm install sh-design
```

```bash [pnpm]
pnpm add sh-design
```

```bash [yarn]
yarn add sh-design
```

:::

## 引入样式

无论采用哪种使用方式，都需要引入一次样式文件：

```ts
import 'sh-design/dist/style.css'
```

下一步：前往 [快速上手](/guide/quickstart)。
