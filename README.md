# V-configs

面向 [Venera](https://github.com/venera-app/venera) 的个人维护漫画源配置仓库。

## 使用方法

在 Venera 中打开 **漫画源管理 -> 漫画源列表设置**，将列表地址设为：

```text
https://raw.githubusercontent.com/YongkeDet/V-configs/main/index.json
```

保存并刷新后，即可按需添加或更新仓库内的全部漫画源。

> **迁移提示**：本仓库已整理目录结构，所有漫画源脚本已统一移至 `sources/` 目录，更新地址同步切换为 `YongkeDet/V-configs`。此前通过旧根目录链接安装过的漫画源，请通过上方 `index.json` 重新添加一次以恢复自动更新。

## 目录结构

```text
.
├── README.md        # 仓库说明与来源致谢
├── index.json       # Venera 漫画源索引列表（共 34 个源）
└── sources/         # 全部漫画源脚本（*.js）
```

## 重点维护与修复源

| 漫画源 | 文件 | 当前版本 | 维护说明 |
| --- | --- | --- | --- |
| 漫蛙吧（图片修复版） | `sources/manwaba_fixed.js` | `1.0.8` | AES-256-CBC 图片解密、动态线路发现与多线路容灾、失效裸 IP 图床自动重写、分类与搜索优化 |
| 包子漫画 | `sources/baozi.js` | `1.2.0` | 多镜像自动容灾、发现/详情页新 DOM 适配、清理失效 CDN、章节多页回退拉取 |
| 禁漫天堂 | `sources/jm.js` | `1.4.1` | 详情/章节/评论接口自动重试与分流容灾、空章节保护、域名列表刷新兼容 |
| 拷贝漫画 | `sources/copy_manga.js` | `1.4.4` | 章节分页修复与官方客户端请求头更新 |
| 香香腐宅 | `sources/boylove.js` | `1.0.0` | 章节解析与图片拼图还原 |

其余漫画源均位于 `sources/` 目录并在 `index.json` 中按字母序收录。

## 来源与致谢

- [包子漫画：venera-app/venera-configs/baozi.js](https://github.com/venera-app/venera-configs/blob/main/baozi.js)
- [禁漫天堂：venera-app/venera-configs/jm.js](https://github.com/venera-app/venera-configs/blob/main/jm.js)
- [拷贝漫画：venera-app/venera-configs/copy_manga.js](https://github.com/venera-app/venera-configs/blob/main/copy_manga.js)
- [漫蛙吧：venera-app/venera-configs/manwaba.js](https://github.com/venera-app/venera-configs/blob/main/manwaba.js)
- [漫蛙图片解密参考：AXmishell / PR #314](https://github.com/venera-app/venera-configs/pull/314)
- [香香腐宅：boylove.cc](https://boylove.cc/)
- [香香腐宅接口与图片还原参考：Keiyoushi](https://github.com/keiyoushi/extensions-source/tree/main/src/zh/boylove)
- [香香腐宅页面与接口参考：Aidoku Community](https://github.com/Aidoku-Community/sources/tree/main/sources/zh.boylove)
- [其余漫画源：venera-app/venera-configs](https://github.com/venera-app/venera-configs)
