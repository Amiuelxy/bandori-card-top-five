# 心动卡面 Top 5

BanG Dream! 同人卡面榜。榜单、勾选的角色和填表人都在访问者的浏览器里处理。

## 发布到 GitHub Pages

1. 把本文件所在目录中的全部文件提交到仓库的 `main` 分支。
2. 在仓库的 **Settings → Pages** 中，把发布来源设为 **GitHub Actions**。
3. 在 **Actions** 中打开 **Deploy Bandori to Pages**。如果第一次提交时 Pages 尚未启用，设置好之后点 **Run workflow**。发布地址会出现在运行结果中。

第一次构建会从 Bestdori 准备海报用的 WebP 卡图，后续构建会复用缓存。因为不同网址各自使用本地存储，原站点的榜单会在原网址继续可见。

卡片数据、卡面和角色素材来自 [Bestdori!](https://bestdori.com/)。
