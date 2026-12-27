# jvlook

中文大全镜像的纯静态前端，无构建、无 npm 依赖；`index.html` 可直接用 `file://`、`localhost` 或局域网 HTTP 打开，不要求 HTTPS。

## 数据源

- 内容：中文大全（jvlook 镜像网络），全部实时请求，无本地数据文件。
- API：主 `https://zdap.gkquu.cn:4438/zd/`，备 `https://zdapi.421573.top/zd/`。
- 分区：`SUPPORTED_PLATES` 为 22 `/plate7` 成人视频、4 `/plate1` 短视频、5 `/plate2` 长视频。上游另有 23 `/plate8` AI剧情、19 `/plate6` 成人天堂、8 `/plate5` 短剧合集、9 `/dynamic1` 网红专区、16 `/dynamic2` 绅士专区，接口下发但前端丢弃。路由号不等于 plateId。
- `url` 请求头是租户选择器：必须是 API 认可的 jvlook 域名。跳转域名或发布页“最新地址”落到占位租户：返回 rv 1，`plateList` 为“类型1-4”扁平分组加一个嵌套 `/dynamic2`（plateId 17），`videoList` 为空，`publishPage` 指向无关站点。域名验证要求“含 `SUPPORTED_PLATES` 分区 + 至少一个分区视频列表非空”；仅凭嵌套 `plateVOList` 不能区分租户。

## 接口协议

- 请求头：`token`（guid）、`sign`、`timestamp`、`nonce`、`url`。
- GET：`sign = MD5(timestamp + guid + nonce + SALT).toUpperCase()`，`SALT = @1243asd31**21#`。
- POST：`sign = MD5(signParams(body) + timestamp + guid + nonce + SALT)`。
  - `signParams`：键排序；对象序列化去引号；中文 `encodeURIComponent`；其他含非字母数字的值保持原样。
- 设备注册：`POST user/userLogin`，body `{ deviceCode, source }`，每天一次；rv 998/1000 时重登后重试。
- 响应：rv 1 成功；`returnData` 为 AES-128-CBC(Base64) 时解密，key `mh_aes=19@#$@%@#`，iv `5e1y6w452uqw9jq8`。优先 WebCrypto，非安全上下文回退内置 AES-CBC。
- 接口：

| 接口 | 参数 | 说明 |
|---|---|---|
| `sp/getNewTabList` | 无 | 分区 `plateList[].plateVOList`、`publishPage` |
| `sp/getPlateLabelList` | `plateId` | 分类 |
| `sp/getLabelVideoList` | `plateId, labelId, page, size` | 视频列表 |
| `sp/getSearchList` | `plateId, searchName, page, size` | `videoList/pageSize/total` |
| `sp/getVideoDetail` | `plateId, videoId` | 详情与播放地址 |
| `sp/getSearchWord` | 无 | `hotSearchList` |

## 接口行为

- 分页/总数：成人视频忽略 `size`，每页 24 条；`total` 1200 不是实际条数上限，翻过 1200 条也返回内容。`/plate1`、`/plate2` 按 `size` 返回（前端传 25），第 40 页有内容、第 41 页起为空（约 1000 条），`total` 报 1250。搜索每页 30 条、`total` 偏大。`total` 仅供参考；列表按 `plateId + videoId` 去重，空页或整页重复即停止。
- `sp/getLabelVideoList` 对 `/plate1`（4）、`/plate2`（5）返回 200 和正常列表，可直接浏览。
- 搜索：只作用于所选分区；匹配偏宽（`total` 大于分区总数），`total` 仅供参考；空关键词返回空列表。
- 稳定性：高峰期约 10–20% 请求会挂起数十秒；列表按页独立提交，失败页可由滚动或“重新加载”补取。
- 字段：`isAd`、`videoLink` 等可能缺失，按可选字段处理；部分封面可能 404，卡片用 `onerror` 占位。
- 播放地址：`videoUrlOne` 全球 HLS/MP4，`videoUrlTwo` 站方缓存 HLS/MP4，`videoUrlThree` 站方缓存高清 MP4；成人视频通常只有 One/Two，短视频/长视频三条都有。地址需现取现用，个别 MP4 会 403，部分站方缓存 HLS 也会整组（所有清晰度与音频）在初始化分片或首个分片 403；播放器按顺序降级，One 在无代理网络常连接失败，最终提示“播放失败”。CDN 返回 `Access-Control-Allow-Origin: *`。成人视频的 One/Two 会把查询分隔符 HTML 转义（`?tag=29&amp;tp=1`），`Core.videoLines` 选源前解码一次；原样请求缓存线路会 404。
- 错误/布局：rv 3 可能是 `url` 缺失、参数错误或分区下线（缺少 `url` 时返回“请求头参数遗漏”）；占位租户为“扁平分组 + 一个嵌套 `/dynamic2`”，发布页更新只认包含 `SUPPORTED_PLATES` 分区的租户。

## 域名与自愈

- 发布页默认 `https://jvlook.top/`，由 `getNewTabList.publishPage` 更新。
- 发布页 `js/aes.js` 为 CryptoJS 格式（`Salted__` + salt + 密文，EVP_BytesToKey(MD5) 派生 key/iv，AES-256-CBC），密钥 `zdzd#@%@#`；跨域脚本加载后只取名称含“中文大全”的条目。条目包括永久地址 `jvlook.com` 和最新地址 `xdifxzkm.mmjvlook.top`；后者是跳转域名，租户验证不通过，不直接加入候选（前端域无 CORS 头，读不到跳转目标）。它当前 301 到 `wgoqlthj.jvlooked06.cn`，该目标通过租户验证，已同步进静态候选；最新地址会轮换，跳转目标变化后需人工再同步。
- 前端域名候选：`jvlook.com`、`ifbbgjob.jvlookdp05.cn`、`wgoqlthj.jvlooked06.cn`（发布页最新地址当前跳转目标）。
- API 主机按序探测 `zdap`、`zdapi`；轮换后若备用主机也以 5xx 失败同一条查询，则回滚到原主机，避免把会话固定到备用 API。
- 配置缓存 `localStorage.zdplayer_config_v3`（TTL 24 小时）；网络/5xx 重试 3 次（单次 12 秒超时），rv 3 轮换域名一次，失败切备用 API；登录、域名恢复各最多一次，并发失败共享任务。

## 播放

- 自动选源：按 `videoUrlThree` → `videoUrlTwo` → `videoUrlOne`（画质由高到低）依次尝试；正在播放的源加载失败自动降级到下一条，全部失败才提示“播放失败”。相同地址只尝试一次。
- HLS 固定最高档：`hls.js 1.7.5`（固定版本号，jsDelivr/unpkg 按需加载）；`autoStartLoad:false`，`MANIFEST_PARSED` 后锁定最高分辨率 `currentLevel`，并启用 `preserveManualLevelOnError`、关闭 `capLevelToPlayerSize`，首个分片即最高档。MP4 直接设置 `video.src`。
- 不支持 MSE 的浏览器（Safari）走原生 HLS，ABR 由系统控制；有声自动播放被拦截时静音重试。
- 播放器不显示线路或分辨率标签；详情为全屏遮罩，无关闭按钮，点击遮罩空白处或按 Esc 关闭。

## 路由与界面

- 详情：`#/detail?plateId=<id>&videoId=<id>`；`plateId` 为正整数，`videoId` 为 `[A-Za-z0-9_-]+`。
- 卡片点击写 hash，前进/后退可关闭/重开；关闭时用 `history.replaceState` 清除详情 hash；无效深链清除并回列表。
- 顶部分区按钮一行（3 个）；分类在按钮下拉菜单中按分区加载并缓存，启动后后台预取其余分区，首次访问即可展开。分类数：短视频 4 个（最新/热门/得分/精选），成人视频和长视频各 1 个，只有短视频显示下拉。搜索展开时按需加载热搜，最多 10 条去重，接口失败静默隐藏。

## 维护

- Node.js 22+：`node --test tests/core.test.cjs`。覆盖认证/恢复上限、占位租户拒绝、分区过滤、选源顺序、HLS 最高档与配置缓存。
- 上游核对：`node tools/probe-upstream.cjs`，实时检查分区、分类、列表、详情、搜索、热搜和发布页解密；失败时以非 0 退出。
