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
| 漫蛙 | `sources/manwaba_fixed.js` | `1.0.10` | 修复 `settings` 递归卡死 Bug、移除失效 525 图床 `tu.mhttu.cc` 并默认切换 `mwtusi.cc`、新增 `onLoadFailed` 多图床容灾与最新直连线路 |
| 包子漫画 | `sources/baozi.js` | `1.2.0` | 多镜像自动容灾、发现/详情页新 DOM 适配、清理失效 CDN、章节多页回退拉取 |
| 禁漫天堂 | `sources/jm.js` | `1.4.1` | 详情/章节/评论接口自动重试与分流容灾、空章节保护、域名列表刷新兼容 |
| 拷贝漫画 | `sources/copy_manga.js` | `1.4.5` | 章节分页修复、官方客户端请求头更新、修复 `refreshAppApi` 覆盖配置对象与静态默认值读取 Bug |
| 拷贝漫画(多账号) | `sources/copy_manga_multi_accounts.js` | `1.4.5` | 同步拷贝漫画 `1.4.5` 分页/请求头/域名发现修复并统一源名称 |
| 少年ジャンプ＋ | `sources/shonen_jump_plus.js` | `1.1.2` | 改用 iTunes Lookup 获取版本号、修复 User-Agent 触发 403 问题 |
| カドコミ | `sources/comic_walker.js` | `1.0.2` | 修复 iTunes 版本号字段读取与非 JSON/403 错误提示 |
| 紳士漫畫 | `sources/wnacg.js` | `1.0.7` | 发现页广告区块容错、过滤无效分区与域名刷新兼容 |
| 漫画人 | `sources/manhuaren.js` | `1.0.1` | 修复章节链接多余斜杠、空脚本空指针与版权屏蔽友好提示 |
| 漫画柜 | `sources/manhuagui.js` | `1.2.2` | 动态定位章节加密脚本（修复脚本下标偏移）与榜单 `parseComic` 报错 |
| 优酷漫画 | `sources/ykmh.js` | `1.0.1` | 新增自动重试、PC/移动端双端回退、可配置域名与修复请求头传参 |
| 漫画1234 | `sources/mh1234.js` | `1.1.0` | 迁移至有效官方域名 `m.wmh1234.com`（自动迁移旧停放域名），重写发现/分类/搜索/详情/章节阅读器跳转与图片解析 |
| 18漫画 | `sources/mh18.js` | `1.1.0` | 移除冲突 UA，新增 WebView / Cookie Cloudflare 验证登录流程、统一状态校验与 DOM 空指针防护 |
| 爱看漫 | `sources/ikmmh.js` | `1.0.7` | 统一全接口校验与中英文 403 地区限制友好提示，新增主站/移动 App 双官方线路实时切换与新版章节接口回退 |
| 香香腐宅 | `sources/boylove.js` | `1.0.0` | 章节解析与图片拼图还原 |

其余漫画源均位于 `sources/` 目录并在 `index.json` 中按字母序收录。

## 来源与致谢

- [包子漫画：venera-app/venera-configs/baozi.js](https://github.com/venera-app/venera-configs/blob/main/baozi.js)
- [禁漫天堂：venera-app/venera-configs/jm.js](https://github.com/venera-app/venera-configs/blob/main/jm.js)
- [拷贝漫画：venera-app/venera-configs/copy_manga.js](https://github.com/venera-app/venera-configs/blob/main/copy_manga.js)
- [漫蛙：venera-app/venera-configs/manwaba.js](https://github.com/venera-app/venera-configs/blob/main/manwaba.js)
- [漫蛙图片解密参考：AXmishell / PR #314](https://github.com/venera-app/venera-configs/pull/314)
- [香香腐宅：boylove.cc](https://boylove.cc/)
- [香香腐宅接口与图片还原参考：Keiyoushi](https://github.com/keiyoushi/extensions-source/tree/main/src/zh/boylove)
- [香香腐宅页面与接口参考：Aidoku Community](https://github.com/Aidoku-Community/sources/tree/main/sources/zh.boylove)
- [其余漫画源：venera-app/venera-configs](https://github.com/venera-app/venera-configs)
