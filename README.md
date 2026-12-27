# 赤门会日语学习

给同学们做课堂复习和预习用的随身教辅。内容全部来自学校教材，按「教材（Book）→ 课（Lesson）→ 模块 → 条目 → 题目」组织：一课可以有汉字、单词、文章、对话、口语模板、文法六种模块，页签由模块推导，题目挂在它练的条目下面。可以朗读、收藏、记录进度。

- 纯前端：React 19 + TypeScript + Vite，没有后端，除 React 外没有运行时依赖。
- 内容在构建时编译成静态 JSON；学习记录存在本地（localStorage），可导出、导入。
- 网站发布在 GitHub Pages；另有一个 Android WebView 壳（系统 TTS 朗读、应用内检查更新）。

## 教材

| 分组 | 教材（id） | 课数 |
| --- | --- | ---: |
| 初级（N5～N3） | 1日15分の漢字練習 `ichinichi-jugofun-no-kanji-renshu` | 18 |
| | カタカナ練習帳 `katakana-renshucho` | 35 |
| | みんなの日本語 初級Ⅰ・Ⅱ `minna-no-nihongo-shokyu` | 51 |
| | Topic1-6 `topic-1-6` | 14 |
| 中级（N2） | 新完全マスター文法 日本語能力試験N2 `shin-kanzen-master-bunpo-n2` | 41 |
| 新中级（N2） | 留学生のための漢字の教科書 中級700 `kanji-no-kyokasho-chukyu-700` | 15 |
| | 中級を学ぼう 中級前期 `chukyu-o-manabo-chukyu-zenki` | 8 |
| | TRY! 日本語能力試験 N2 文法から伸ばす日本語 `try-nihongo-noryoku-shiken-n2` | 9 |
| | 総合日本語 N2 語彙 `sogo-nihongo-n2-goi` | 18 |
| | 日本語生中継 初中級1 `nihongo-namachukei` | 10 |
| | 日本語生中継 初中級2 `nihongo-namachukei-2` | 1 |
| JLPT 文法总结 | 日本語能力試験 N2 文法・類似表現 `nihongo-noryoku-shiken-n2-bunpo` | 15 |
| | JLPT N5 動詞の活用 `jlpt-n5-doshi-no-katsuyo` | 1 |
| JLPT 真题 | N2 真题 `jlpt-n2-shiken`（10 场真题、1,011 题） | — |

共 14 本教材、236 课、3,878 道固定题、7,516 条词汇（词表模块 + 汉字例词）；另有 10 场 JLPT 真题（1,011 题），按独立模型存放，不计入上面的固定题数。汉字书按固定字数分课（30 字 / 20 字一课），中級を学ぼう 的漢字練習并入各课的汉字模块，不再是单独的课。177 课带「单词测验」：打开测验页时由 `AssessmentService` 现场生成单词选择题并打乱选项（见下「单词测验」），不落盘，所以不计入上面的固定题数。另有跨教材全文检索（`?page=search`）：文法条目、例句、本文、台词、单词、汉字都能搜。

## 上手

需要 Node 26（见 `.nvmrc`，24 也能跑）和 pnpm 12。

```bash
pnpm install --frozen-lockfile
pnpm dev
```

打开 http://127.0.0.1:4173 。改了 `data/content/` 之后重跑 `pnpm dev`：页面读的是编译产物，不会热加载源数据。

页面地址都写在 `#` 后面（`src/presentation/router.ts`）：`#/` 线路图、`#/line/<教材>/<课>`、`#/learn/<课>/<步骤>/<第几个>`、`#/game/<课>`、`#/exam/<考试>/<第几题>`、`#/notebook`、`#/find?q=`、`#/settings`。改版前的 `?unit=`、`?book=`、`?exam=`、`?page=` 等地址会自动跳到对应的新地址。

| 命令 | 作用 |
| --- | --- |
| `pnpm dev` | 编译内容，启动开发服务器 |
| `pnpm lint` | oxlint，0 warning |
| `pnpm check` | 全量校验；`--only=关键字` 只跑部分，`--shuffle` 打乱顺序 |
| `pnpm e2e` | 真浏览器检查（跑前先 `pnpm dev`，用本机 Chrome 的调试协议；CI 会对 `dist/` 再跑一遍） |
| `pnpm build` | 校验 → 编译内容 → 类型检查 → 打包到 `dist/` |
| `pnpm preview` | 预览 `dist/` |
| `pnpm audio:compress` | 听力音频瘦身（立体声 128/192 kbps → 单声道 64 kbps），产物写 `work/audio/`，不动原文件；需要 ffmpeg |
| `pnpm android:ship` | 打 APK → 写进 `public/downloads/` → 暂存 APK 与 `version.json` |
| `pnpm android:ship --verify` | 核对仓库里的 APK：sha256、签名证书、是不是当前源码打的 |
| `pnpm android:test` | Android 侧脚本的单元测试 |

## 目录

```text
src/
  modules/<模块>/        assessment curriculum exam grammar learning-progress localization
                         reading search speech vocabulary word-game
    domain/              纯逻辑
    application/         用例、contracts、ports
    infrastructure/      浏览器 / HTTP 适配器
    presentation/        页面（对外只经 public.ts）
  application/           跨模块编排
  bootstrap/             依赖装配（唯一的组装点）
  presentation/          外壳、上下文、通用组件、样式
data/content/            内容源：catalog.json、units/<教材 id>/<课号>.json、localization/
data/exams/              真题源数据：<教材 id>/<年-月>.json（独立模型，见 docs/exam-model.md）
scripts/                 内容编译、校验套件、APK 构建与核对
android/                 WebView 壳、原生 TTS、检查更新
public/art/              首页风景与教材图（scripts/build-art.mjs 生成，随源码提交）
public/downloads/        已发布的 APK 与 version.json（随源码提交）
```

分层由 `scripts/suites/architecture.mjs` 用 AST 扫 import 强制：presentation 不直连本模块的 domain，`src/application` 与 `src/shared` 只能经 `<模块>/public` 访问模块；动态 `import()` 由 `arch:no-dynamic-import` 断言禁止（它不产生静态 import 边，会绕过边界检查），循环依赖另由 `arch:cycle` 禁止。

四个子目录是分层口径，不要求每个模块都齐：`assessment` / `curriculum` / `exam` / `search` 四层齐；`grammar` / `reading` / `vocabulary` 没有 `infrastructure`（数据由 curriculum 的 `content-decoder` 解码后传入）；`learning-progress` / `localization` / `speech` 没有 `presentation`（没有独立页面，由外壳或别的模块调用）；`word-game` 只有 `domain` 与 `presentation`（规则是纯函数，不碰存储，成绩经 learning-progress 读写）。

生成目录 `public/content/`、`dist/`、`android/app/src/main/assets/public/`、`android/app/build/` 都不进仓库，随时可以删，下次构建会重建。

## 内容数据

- 每课一个 `data/content/units/<教材 id>/<课号>.json`，顶层是 `{kind:"lesson", id, bookId, title, modules}`。目录名必须等于教材 id，文件名去掉 `.json` 就是课号。
- `modules` 里六种模块都可选（至少一个）：`articles` / `dialogues` / `patterns` / `grammar` / `words` / `kanji`，每个模块是 `{kind, items}`。条目、段落、台词、句子、题目都是结构化对象，数据模型（约定、编号、类定义）见 `docs/content-model.md`，本项目的教材分课和类型文件位置见 `docs/design.md` 第 4 节。
- 所有 id 是路径：`教材.课号.类型.序号`，只用小写英文、数字、`-`，点号只用来分层；汉字例外，最后一段用教材原编号。译文 id 是「所属对象 id + 字段名」，存 `data/content/localization/learning.json`（id → {zh, en}），只有中英；日语只出现在 `text` / `word` / `title` / `character` / `japanese` 这类字段里。
- 页签由模块推导：有哪个模块就有哪个，有题目时最后加 `quiz`。页面把它们排成一步一步来学：单词 → 汉字 → 会话 → 课文 → 说法 → 文法 → 测验（`lesson-steps.ts`），每一步一屏一条内容；有会话的课，本文并进会话那一步。测验按模块顺序分块，十题左右一组。`catalog.json` 只写 `{schemaVersion, siteTitle, books, lessonGroups}`，不写 `views`、`units`、`kanjiGroupSize`。
- 本文的正文由 `Article.paragraphs[].sentences[].text` 顺序拼成，不再另存 `bodyJa`；会话用 `Dialogue.lines`，角色标签已从原文里拆出来。
- 日本語生中継 的会话按教材书页／CD 轨号重排，不按网站原顺序：每课 `4 + N` 篇，前 4 篇是「聞き取り練習 ①〜④」独立对话，之后每条【重要表現】录音**各自成一篇**，标题「重要表現 ①〜③」；L5、L8 各有 3 条重要表現轨（每课 7 篇），其余 8 课各 2 条（每课 6 篇），全 10 课共 62 篇。中间「ディクテーション」「ポイントリスニング」两类无角色轨不录入。`DialogueLine.section` / `group` 是「从这里开始」的起始标记：每篇首条台词同时带 `section`（该轨的 ■ 小标题，不带 ■）和 `group`（①），之后每个 ①②③④ 组的第一条台词只带 `group`；不是每条台词重复的分类字段。
- 它的「本文」是为挂 MP3 跟读准备的镜像，与「会話」模块并存、共用台词原文，篇数与会话一一对应（同为 62 篇）。`Paragraph.role` 存说话人，一段 = 该角色连续说的话，角色名只在段落头显示一次，折行不另起段；镜像段落同步带 `section` / `group`，遇到起始标记必须另起段，否则组与组的边界会丢。这类文章不带译文，也不进 `search.json`，避免同一句在搜索里出现两次；译文仍由会話模块引用。
- 同一批【重要表現】书页另建 `patterns` 模块（页面上叫「说法」）：一个场面一条 `SpokenPattern`，只收页面上的小节标题和两栏固定句型（白衬衫＝生活表达、领带＝商务表达），例 (1)〜(5) 与練習不收——例文已由「重要表現 ①〜③」的对话承载，两者互补。生中继1 的 10 课共 22 条；`色や形状を説明する`、`自分の行動について伝える` 两节书上没有语体两栏，句全归 `casual`，`business` 留空（页面不渲染空栏）。
- `中級を学ぼう 中級前期` 8 课的本文各挂一条整篇录音：`Article.audio` 写 `media/manabo/<课 id>.mp3`，文件在 `public/media/manabo/`，课文那一屏显示原生播放器。教材与真题音频都用 `siteMediaUrl()`，App 内从 Pages 加载（音频不进 APK），没有录音的文章朗读仍由 TTS 兜底。
- `日本語生中継 初中級1` 的 62 篇本文镜像**一篇文章挂一条本轨录音**：`Article.audio` 写 `media/namachukei/<课 id>-<CD 轨号>.mp3`（如 `nihongo-namachukei.5-7.mp3`），文件在 `public/media/namachukei/`。课内第 k 条轨对应课内第 k 篇文章，即「聞き取り練習 ①②③④ → 重要表現 ①〜③」的教材顺序；原始录音本身已是 64 kbps 单声道，`pnpm audio:compress` 对它省 0%，直接入库即可，不必再转一次。初中級2 的录音在同构的 `生中继音频2/`（文件名 `<课>-<轨>.mp3`），挂载时沿用同一套命名。
- 题目统一用 `answer`（选择题是正确选项下标数组、填空题是可接受答案数组，由 `kind` 判别）加 `requiredScript` 判分；教材与真题共用一套 `Question`、`Segment` 和 `isCorrect`，不打乱题目和选项。编译器把每课引用的译文收进 `texts` 字段，源数据里不写。
- **JLPT 真题的顶层容器与教材不同，但题目是同一套**：整卷一份 `data/exams/<教材 id>/<年-月>.json`，`knowledge` / `reading` / `listening` 三块固定顺序（言語知識 → 読解 → 聴解），已收录的题一律四选一，読解的题挂在文章下、聴解的题挂在整块音频下；页面一屏一题，文章在旁边，下面是答题卡（`#/exam/<id>`）。卷面源数据在编译期归一成统一 `Question`；模型、解码器的硬约束、加新考试的步骤见 `docs/exam-model.md`。
- **单词测验（wordQuiz）**：带 `wordQuiz` 标记的课，词表里有词义的词会在打开测验页时由 `AssessmentService.vocabulary()` 现场生成一道词义选择题，选项和干扰项按随机源打乱，可复现；这一块不存进源数据，也不计入上面的固定题数。固定选择题的选项顺序已固化，打开页时不再打乱。生成题按词来自词表模块还是汉字例词，并进对应的「単語」或「漢字」分块。
- **单词游戏（word-game）**：从单词那一步进入，地址 `#/game/<课 id>`，后面加 `/<关卡号>` 直接进某一关。一课的词按教材顺序均分成每关最多 20 词；泡泡上浮对应词义牌，连击加倍加速、失误扣心并暂停讲解，按失误数给星。规则是纯函数（随机源可注入，参数在 `word-game/domain/config.ts`），成绩经 `learning-progress` 的 `gameRecordId(课 id, 关卡号)` 记进进度 `game` 字段，随学习记录导出导入、参与代数和时间戳合并。
- UI 文案的 key 是联合类型 `UiTextId`：新增 key 要同时改 `localization/ui.json` 和 `src/modules/localization/domain/ui-text-ids.ts`。
- 检索索引 `search.json` 在构建期由 `scripts/search-index.mjs` 产出；改字段要同时改 `src/modules/search/domain/search-index.ts` 的解码器，对不上会整份拒收。
- 学习记录按时间戳合并（多标签页、导入都走合并）。「清空学习记录」把代数 `generation` 加一：代数高的一方整体胜出，
  旧记录不会从内存或别的标签页合并回来；导入清空前的备份时，会先移植到当前代数，所以仍能恢复。
- 内容 JSON 的请求带内容指纹（`?v=…`，由 `vite.config.ts` 计算），内容一变就绕开 Pages 的 10 分钟缓存。

## 改内容的规矩

1. **不改教材原文**（例句、正文）。只有能证明是转写错误才改，拿不准就标「待母语者确认」。全角数字混用（`２杯` / `10本`）是原文，不统一。
2. 批量修改用脚本做精确字符串替换，每处断言命中次数，对不上就整体退出；写回后立刻 `JSON.parse` 自检。不要 `JSON.parse → stringify` 重排没改的部分。结构性迁移按 `docs/content-model.md` 第 10 节的方法做。
3. 新增页签不用改目录：给课加对应模块，页签、词数、题数、检索入口都由 `scripts/content-compiler.mjs` 派生。
4. 字符串里需要引号时用「」，或在 JS 里写 `\\"`——写成 `\"` 会产出裸 `"`，把 JSON 弄坏。
5. 改完跑 `pnpm build`，再到 `public/content/` 里 grep，确认改动进了产物；`git diff` 只应有目标行。
6. 不要为了让校验变绿去删测试；需要放宽就改成下限断言（`>=`）。删一个 suite 要同时删 `scripts/scenarios.mjs` 里对应的场景，否则覆盖率不到 100%，构建会失败。
7. 换行：仓库存 LF，工作区 CRLF，由 `.gitattributes` 统一，不依赖本机配置。

## 朗读

只用设备自带的语音：浏览器走 Web Speech API，App 走系统 TTS（`android/native-bridge.js` 把 `speechSynthesis` 换成原生实现）。

- 停顿完全交给引擎：标点原样送进去，不要自己按标点切段、补静音——那套做法在手机上会让句号不停。
- 一次一句、交替渲染：振假名换成假名，按角色和教材把行拼起来（原文的折行不是句子边界），再在 `。！？` 处切成单句（引号括号里的句号不切，太长的句子按 100 字切）。第 N 句一开口就把后面两句排进引擎，读这一句的同时合成后面的句子，句间只剩引擎自己的停顿。
- App 里由 `synthesizeToFile` 合成成文件，再由 `MediaPlayer` 顺序播放（`NativeSpeech.java`）：`tts.speak` 直读时下一句合成太晚，句间空白长。日志里有每句的合成耗时和句间停顿（`gap=`）。
- 句间停顿可在朗读设置里调（0–5000 ms，50 一格，默认 0）：App 里由原生播放器在上一句播完后等够再播，提前合成照旧；浏览器里设了停顿就不提前排队，读完等够再送下一句。
- 空闲时调用 `play()` 不要先 `cancel()`：Chrome for Android 和原生 TTS 都会吞掉紧跟在 cancel 后面的那次 speak。
- 整个页面同一时刻只响一条声音：教材录音、真题听力和 TTS 共用一套仲裁（`src/presentation/single-audio.ts`，`App` 里挂一次）。任何 `<audio>` 起播都会停掉朗读和别的正在响的播放器，朗读起播前也会同步暂停在响的音轨；被抢占的音轨只暂停、保留进度，切回去还能接着听。分页阅读把每一页都留在 DOM 里，这条策略就是防「翻了页上一段录音还在响、再点新的一段两条一起放」。
- 纯空白文本不能送进原生引擎：VOICEVOX 收到后既不开始也不结束，队列会卡死。`native-bridge.js` 把它当作读完处理，有测试守着。
- 换引擎要重建实例：`TextToSpeech` 绑在创建时的首选引擎上，装了新引擎、或去系统设置里改了首选，手里这个实例还指着旧的。`NativeSpeech` 记着「是被我们送去语音设置的」，回到前台就重建一次并重新报声音（`resumeAfterSettings`），网页点「重新检测声音」才看得到新引擎。
- 真机排查朗读：`adb logcat -s AkamonkaiSpeech`，能看到引擎初始化、声音数，以及每次 speak 的声音、结果和开始/结束/错误码（不记课文内容）。

## 发布

**网站**：push 到 `main`，GitHub Actions 依次跑 lint → build（含全量校验）→ 端到端浏览器检查（对 `dist/` 起 preview 跑 `pnpm e2e`）→ Android 脚本测试 → APK 核对，然后部署 Pages。生产环境的 base 是 `/Akamonkai-learning/`。

**App**：APK 随源码提交，从 Pages 的 `downloads/Akamonkai-learning.apk` 分发。

> **发布顺序**：真题听力与教材本文录音都不在 APK 内，App 运行时从 Pages（`https://lijinze-0715.github.io/Akamonkai-learning/`）按需拉取。因此**先 push 并等 GitHub Pages 部署成功（连同 `dist/media/` 里的 mp3），再跑 `pnpm android:ship`**。若先打包再部署，真机上音频会播放失败。

```text
第一次 push：改源码 / 换音频 → git commit → git push → 等 Pages 部署成功（mp3 已可访问）
第二次 push：pnpm android:ship → git commit → git push（APK 上线）
```

不要合成一次 push：APK 里的页面会指向 Pages 上的音频，音频还没部署时真机播放会 404。

- 需要 JDK（`JAVA_HOME`）和 Android SDK（`ANDROID_HOME`，platform 35），打包要 5–10 分钟。
- 打包需要能建立本地回环连接的终端（如 PowerShell）；受限沙箱里 Gradle 会报
  `Unable to establish loopback connection`。
- 壳里的提示文字在 `android/app/src/main/res/values/strings.xml`（英文，默认）和 `values-zh/`（中文），
  跟系统语言切换；Java 里不写字面量，两边的键必须一致，`pnpm check` 会查。
- 发的是 release 包：不可调试，Java 层经 R8 压缩。JS 桥接方法靠 `android/app/proguard-rules.pro` 保留，新增 `@JavascriptInterface` 方法时不需要改它。
- 版本号固定为 `versionCode 1` / `1.0`，不靠版本号区分新旧：App 检查更新时，比较的是已安装包的 sha256 和 `version.json` 里的 sha256。
- **更新在应用内完成，不跳浏览器**：`ApkInstaller` 开一个 `PackageInstaller` 会话，边下载边算 sha256，字节数与哈希都对上才 `commit` 拉起系统安装界面；任何一步不对就 `abandon`，设备上不会留下残包。进度在通知栏（Android 13+ 要通知授权，拒绝也能继续下载，只是没有进度）。
- **手机端 TTS 引擎也走同一条路**：设置页和教程页的「下载手机端 TTS」在壳里是个按钮，点下去由 `ApkInstaller` 下载并交给系统安装器，装完直接打开系统语音设置去选首选引擎。地址写在 `build.gradle` 的 `ENGINE_APK_URL`，网页只能请求「装引擎」，递不进任意 URL；浏览器用的同一个地址在 `speech-engine-link.ts`，两边不一致 `pnpm check` 会报。引擎包的 sha256 固定在同一处的 `ENGINE_APK_SHA256`，对不上就不安装；换引擎包时要同时改这个值并重新打包 App，否则 App 内安装会失败。
- 两个包共用同一个安装器实例：装引擎和装更新不会同时进行，`busy()` 一挡就退回去。
- 普通应用**没有静默安装权限**：能自动的只有「下载 + 拉起安装器」，系统安装确认界面上那一次点击跳不过去，零点击需要设备管理器或系统签名。
- 首次安装（更新或引擎）要一次性放开「安装未知应用」（系统设置里允许本应用安装）：App 检测到未授权会先弹说明并跳设置页，返回后自动接着下载。下载失败时仍保留「用浏览器下载」这条退路。
- 下载全程不落盘，所以没有「装完再删安装包」这一步：字节直接进安装会话，`abandon` 掉也不留残包，`Downloads` 里不会多出文件。
- CI 会核对仓库里的 APK：sha256 对不上 `version.json`、签名证书不对，都直接失败；APK 比网页旧（改了网页没重新打包）只出警告，网站照常发布，但 App 用户看不到这些改动。

### 签名钥匙

`android/signing/debug.keystore` **随仓库提交**，口令与别名在同目录的 `keystore.properties`（Gradle 从这里读，不再依赖内置的 `android` / `androiddebugkey`）。它同时是发版证书，丢了就再也签不出能覆盖安装的包——统一放在代码里，删仓库、换电脑都跟着走，不需要另存备份。证书指纹登记在 `android/release-signing.json`。

代价是仓库公开就等于钥匙公开：这把钥匙只能做自签名分发，别用它上架任何商店。换了钥匙，已经装了 App 的设备就无法覆盖安装，只能先卸载，而卸载会清掉学习记录。所以：

- 钥匙不见了（误删、clone 时被清理），`android:build` 直接报错，不会自动生成新钥匙，先用 `git checkout -- android/signing/debug.keystore android/signing/keystore.properties` 取回来；
- 打出来的包证书对不上登记值时，删包并报错；
- 确实要换钥匙，才用 `node scripts/build-android.mjs --new-signing-key`。它会删掉旧钥匙、生成项目独有的别名与随机口令（不再是人人可复现的 AOSP debug 模板），同时重写 `keystore.properties`；生成后必须把新指纹写进 `android/release-signing.json`，否则 `verify-apk` 会拒绝这个包。

### 构建日志

`build-content`、`build-android`、`publish-android`、`android:ship`、`verify-apk` 都按步骤记日志（`scripts/build-log.mjs`），写在 `logs/`（不进仓库，留最近 20 份）。一次 ship 调起的几个脚本写同一份，Gradle、`pnpm build` 的输出也抄在里面。

失败时终端最后会打出「哪一步失败、原因、日志在哪」，日志里有完整的调用栈。内容 JSON 写坏了，报错会带上文件名。

### 真机调试

release 包关掉了 WebView 调试。要用 DevTools 调网页，可以在电脑上跑 `pnpm preview`，再用 `adb reverse tcp:4173 tcp:4173` 让手机 Chrome 打开它；或者临时用 `gradlew assembleDebug` 打一个 debug 包来装。

## 校验

`pnpm check` 是自研的校验套件（`scripts/harness.mjs`），不依赖测试框架：用 TypeScript 6 的 `transpileModule` 把源码直接载入 Node 执行（类型检查用的是 TypeScript 7）。用例之间不共享状态，夹具都是冻结的；场景清单从源码里的枚举推导，覆盖率必须 100%。覆盖范围包括：内容结构与译文完整性、题目可作答与评分、模块边界、页面渲染（中英两遍）、语音流程与朗读设置、进度存储与单词游戏成绩、单词游戏规则、画面与键盘交互、全文检索、真题（解码器约束、小节摊平、媒体文件存在性、目录登记一致）、Android 产物（应用名、版本信息、APK 哈希与签名证书）。
