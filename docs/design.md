# 赤门会日语学习 · 设计文档

> **用途**：给人和 AI 看的设计依据。实现与本文不一致时，以本文为准并同步修正实现。
> **读法**：第 1–3 节是目标与架构；第 4 节是本项目的数据模型取值，通用的数据模型见 `docs/content-model.md`；**JLPT 真题是独立于教材的另一套模型，见 `docs/exam-model.md`**；第 5–10 节是各子系统；第 11 节是内容维护；第 12 节是关键设计取舍。操作步骤看 `README.md`，真题数字化的执行基线见 `docs/jlpt-n2-shiken-transcription-prompt.md`。

## 1. 背景与目标

给孩子做课堂复习和预习用的随身教辅。内容全部来自学校教材，在手机和电脑上都能用，可以朗读、收藏、记录进度。

**目标**

- 把多本教材的汉字、单词、文章、对话、文法、练习题，按统一的数据模型组织，可浏览、可测验、可检索。
- 朗读：只用设备自带语音，在手机上做到句间无多余停顿。
- 零运维：没有后端，静态托管即可；App 是网页的 WebView 壳，跟网页同源发布。
- 内容可信：教材原文不改；任何内容变更都能被自动校验兜住。

**非目标**

- 账号、云同步、多人共享：学习记录只在本地，靠导出 / 导入迁移。
- 自研语音合成或在线 TTS 服务。
- 自适应出题、错题本算法：测验题按教材原样出题（单词测验除外，见 6.3）。

## 2. 总体架构

```text
data/content/*.json ──(构建期编译 + 校验)──▶ public/content/*.json（静态 JSON）
                                                    │
                     ┌──────────────────────────────┤
                     ▼                              ▼
          GitHub Pages 上的网站               Android WebView 壳
       React 19 + TypeScript + Vite        （内置同一份网页产物，
       学习记录存 localStorage               系统 TTS、检查更新）
```

| 方面 | 选择 | 理由 |
| --- | --- | --- |
| 运行时 | 纯前端，React 19 + TS + Vite；除 React 外无运行时依赖 | 静态托管、离线友好、依赖面小 |
| 内容 | 构建时编译成静态 JSON，每课一个文件 | 按需加载；编译期即可做完整性校验和派生 |
| 存储 | localStorage，按时间戳合并，可导出 / 导入 | 没有后端；多标签页、导入走同一套合并逻辑 |
| 发布 | push `main` → GitHub Actions → Pages | 无服务器，CI 即发布流水线 |
| App | Android WebView 壳 + 原生 TTS + 应用内更新 | 弥补浏览器 TTS 在手机上的缺陷，免应用商店 |

## 3. 代码结构与分层

```text
src/
  modules/<模块>/      assessment curriculum exam grammar learning-progress localization
                       reading search speech vocabulary word-game
    domain/            纯逻辑，无副作用
    application/       用例、contracts、ports
    infrastructure/    浏览器 / HTTP 适配器（实现 ports）
    presentation/      页面，对外只经 public.ts 暴露
  application/         跨模块编排
  bootstrap/           依赖装配（唯一的组装点）
  presentation/        外壳、上下文、通用组件、样式
  shared/kernel/       跨模块共享的基础类型（Segment、Sentence、Dialogue 等）
```

**业务模块职责**

| 模块 | 职责 |
| --- | --- |
| curriculum | 教材、课、模块、汉字；目录索引；页签与步骤 |
| exam | JLPT 真题：整卷三块、小节摊平、作答与判分（独立模型，见 `docs/exam-model.md`） |
| vocabulary | 单词 |
| reading | 文章、段落；整篇正文拼接 `articleText` |
| grammar | 文法条目、口语模板（教材重要表現的固定句型） |
| assessment | 题目、判分、单词测验现场生成（`AssessmentService`） |
| learning-progress | 成绩、答题草稿、收藏的存储与合并 |
| localization | 界面文案（`UiTextId`）与学习内容译文 |
| search | 全文检索（索引在构建期生成） |
| speech | 朗读：分句、排队、角色音色 |
| word-game | 单词游戏：关卡切分、泡泡配对玩法、成绩星级（见 6.7） |

四个子目录是**分层口径**，不要求每个模块都齐。`assessment`、`curriculum`、`exam`、`search` 四层齐，其余模块的省略分两种情形：

- 没有 `infrastructure`：`grammar`、`reading`、`vocabulary`——数据由 curriculum 的 `content-decoder` 统一解码后传入，模块自己不碰 HTTP / 浏览器。
- 没有 `presentation`：`learning-progress`、`localization`、`speech`——没有独立页面，由外壳（`StudyContext`、`Shell`）或各模块页面直接调用。
- 只有 `domain` 与 `presentation`：`word-game`——规则是纯函数（随机源注入），不碰存储，成绩经 `learning-progress` 的 `gameRecordId` 读写。

**分层规则**（`scripts/suites/architecture.mjs` 用 AST 扫 import 强制执行）

- presentation 不直连本模块的 domain。
- `src/application` 与 `src/shared` 只能经 `<模块>/public` 访问模块。
- 依赖只在 `bootstrap/` 装配。
- 禁止动态 `import()`：由 `arch:no-dynamic-import` 断言禁止（它不产生静态 import 边，会绕过边界检查）。

## 4. 内容数据模型

本项目的数据模型完全按 `docs/content-model.md`（通用数据模型）实现：术语、约定、编号规则、类定义、派生与判分规则都以它为准，这里不重复。下面只记本项目特有的部分。

### 4.1 本项目的取值

| 事项 | 取值 |
| --- | --- |
| 目标语言 | 日语；启用日语扩展（汉字模块、`any-kana` / `katakana` 判分、振假名标记） |
| 界面语言 | `zh`、`en` |
| 模块 | 汉字、单词、文章、对话、重要表現（patterns）、文法，6 种全用 |
| 书架分级 `LibraryLevel` | `beginner`、`mid-intermediate`、`intermediate`、`jlpt-grammar`、`jlpt-shiken` |
| 页面地址 | `#/learn/<课 id>/<页签>/<第几个>`（全部地址见 `src/presentation/router.ts`；改版前的 `?unit=` 等由 `legacyHash` 转过来） |
| 课内分组 | `catalog.json` 的 `lessonGroups`，比如 カタカナ練習帳 的「発音の基礎」；页面在书名、课名旁显示，课选择器按它分 `<optgroup>` |

### 4.2 教材与分课

| 教材 | 教材 id | 一课是什么 | 课号 | 课的标题 | 模块 |
| --- | --- | --- | --- | --- | --- |
| 1日15分の漢字練習 | `ichinichi-jugofun-no-kanji-renshu` | 30 个字一课（教材本身没有课），共 18 课 | `1`–`18` | 汉字区间，如「1~30」 | 汉字 |
| 留学生のための漢字の教科書 中級700 | `kanji-no-kyokasho-chukyu-700` | 20 个字一课（不按教材自己的课），共 15 课 | `1`–`15` | 汉字区间，如「301~320」 | 汉字 |
| カタカナ練習帳 | `katakana-renshucho` | 教材的一课，共 35 课 | `1`–`35` | 教材标题 | 单词（拼写题挂在单词下） |
| 総合日本語 N2 語彙 | `sogo-nihongo-n2-goi` | 教材的一天，共 12 课 | `1-1`–`2-6`（周-天） | 「第1週 1日目 アパートを探しています」 | 单词，无题目 |
| みんなの日本語 初級Ⅰ・Ⅱ | `minna-no-nihongo-shokyu` | 教材的一课，共 50 课，另有「カタカナ」课收两册全部片假名词 | `1`–`50`、`katakana` | 教材标题 | 普通课按实际；カタカナ课只有单词 |
| 中級を学ぼう 中級前期 | `chukyu-o-manabo-chukyu-zenki` | 教材的一课，共 8 课；漢字練習并入本课汉字模块 | `1`–`8` | 教材标题 | 按实际 |
| TRY! 日本語能力試験 N2 | `try-nihongo-noryoku-shiken-n2` | 5-1、5-2 这样各算一课，共 9 课 | `5-1`、`5-2`、`6-1`、`6-2`、`8-1`、`9-1`、`9-2`、`12-1`、`12-2` | 教材标题 | 按实际 |
| 日本語生中継 初中級1 | `nihongo-namachukei` | 教材的一课，共 10 课 | `1`–`10` | 教材标题（如「LESSON 1 貸してもらう」） | 对话 + 本文；每课 4 + N 篇，L5、L8 为 7 篇，其余 6 篇，共 62 篇 |
| 日本語生中継 初中級2 | `nihongo-namachukei-2` | 教材的一课，目前只有第 1 课占位 | `1` | 「第1課（未収録）」 | 本文（占位 1 篇） |
| Topic1-6（没有正式书名） | `topic-1-6` | 每个小节一课；第 3–6 课的読解各单独一课，排在本课各小节后；共 14 课 | `1-1`、`2-1`…`3-reading`…`6-reading` | 读解课如「Topic 3 読解：地震」 | 按实际 |
| 新完全マスター文法 N2 | `shin-kanzen-master-bunpo-n2` | 41 课 | `1-01`–`1-26`、`2-01`–`2-03`、`3-01`–`3-12`（部-课） | 教材标题 | 文法 |
| 日本語能力試験 N2 文法・類似表現 | `nihongo-noryoku-shiken-n2-bunpo` | 15 课 | `1-mono` … `15-scope`（Day 序号-话题名） | 教材标题 | 文法 |
| JLPT N5 動詞の活用 | `jlpt-n5-doshi-no-katsuyo` | 一页参考资料，1 课 | `verbs` | 教材标题 | 文法 |

- 中級700 的教材 id 去掉了「留学生のための」。
- 汉字 id 的最后一段用教材原编号：1日15分 是 1–540，中級700 是 301–600。
- 共用答题要求的例子：整本カタカナ練習帳共用 `katakana-renshucho.instruction`。

### 4.3 类型定义所在文件

| 类型 | 文件 |
| --- | --- |
| `Segment`、`Translation`、`TranslationCatalog`、`TextId`、`Locale` | `src/shared/kernel/text-types.ts` |
| `Sentence`、`Dialogue`、`DialogueLine`、`Example` | `src/shared/kernel/sentence.ts` |
| `Kanji`、`SpecialReading` | `src/modules/curriculum/domain/kanji.ts` |
| `Word` | `src/modules/vocabulary/domain/word.ts` |
| `Article`、`Paragraph`、`articleText` | `src/modules/reading/domain/article.ts` |
| `Grammar` | `src/modules/grammar/domain/grammar.ts` |
| `SpokenPattern`、`PatternModule` | `src/modules/grammar/domain/spoken-pattern.ts` |
| `Question`、`ChoiceQuestion`、`FillInQuestion`、`RequiredScript`、`Answers`、判分 | `src/modules/assessment/domain/question.ts` |
| `LessonModules` 及 6 种模块、页签与出题收集 | `src/modules/curriculum/domain/lesson-modules.ts` |
| `Lesson` | `src/modules/curriculum/application/contracts.ts` |
| `Book`、`LessonSummary`、`LibraryLevel`、`View`、`Catalog` | `src/modules/curriculum/domain/catalog.ts` |

## 5. 内容构建流水线

```text
data/content/
  catalog.json            {schemaVersion, siteTitle, books, lessonGroups}
  units/<教材 id>/<课号>.json
  localization/learning.json、ui.json
        │
        ▼  scripts/content-compiler.mjs（compileLessons + buildCatalog）
  · 校验结构与 id（目录名 = 教材 id，文件名 = 课号）
  · 把每课引用到的译文收进 Lesson.texts
  · 派生目录索引 LessonSummary：页签、词数、固定题数、分组

data/exams/<教材 id>/<年-月>.json
        │
        ▼  scripts/exam-compiler.mjs（compileExams，由 build-content.mjs 依次调用）
  · 校验真题结构，逐场产出 public/content/exams/<id>.json

两条链在 build-content.mjs 汇合：buildCatalog(lessons, exams) 派生 catalog.exams[]，
并核对每本书 examIds 登记的场次与 data/exams 下的文件一一对应
        │
        ▼  scripts/search-index.mjs
  · 生成 search.json（文法、例句、本文、台词、单词、汉字）
        │
        ▼
public/content/   （生成目录，不进仓库；真题在 exams/<id>.json）
```

**设计要点**

- **派生优先于手写**：页签、词数、题数、检索入口都从模块推导。新增一类内容只需给课加模块，不改目录。
- **前后端契约**：运行时由 `content-decoder.ts`（白名单解码）和 `search-index.ts` 解码器读取产物；字段对不上时整份拒收，而不是半信半疑地渲染。
- **缓存**：内容 JSON 请求带内容指纹 `?v=…`（`vite.config.ts` 计算），内容一变就绕开 Pages 的 10 分钟缓存。
- **开发体验**：页面读的是编译产物，改 `data/content/` 后需重跑 `pnpm dev`。

## 6. 运行时行为

### 6.1 页签与步骤

- 页签由模块推导，规则见 `content-model.md` 6.1。实现：`lesson-modules.ts` 的 `lessonViews`；编译期由 `content-compiler.mjs` 写进 `LessonSummary.views`。
- 页面把页签排成一步一步：单词 → 汉字 → 会话 → 课文 → 说法 → 文法 → 测验（`lesson-steps.ts`）。先认词再读，读过再讲文法。
- 有会话的课，本文是同一篇会话的跟读稿（逐字相同，只多一条录音），并进「会话」一步；这条前提由 `suites/steps.mjs` 对着全部内容核对。
- 走完一步记进 `Progress.steps`，线路图上据此打勾；改版前没有步骤记录，交过的测验就算走完。

### 6.2 测验

出题与判分规则见 `content-model.md` 6.2、7.1、8.2。本项目的固定题共 3,878 道，选项顺序固化。

一屏一题，答完马上对答案；十题左右一组，一组里只有同一块的题。答错的在组末再来一次，但成绩只看每题第一次的答案；全部做完才记进学习记录，做到一半的留在草稿里。

### 6.3 单词测验（wordQuiz）

规则见 `content-model.md` 6.4。本项目有 177 课开启，由 `AssessmentService.vocabulary()` 生成。其中 28 课没有一条固定题，测验页签完全靠这些现场生成的词题撑起来——所以推导页签时必须把 `wordQuiz` 一起算进去（见 `lesson-modules.ts` 的 `lessonViews`）。

### 6.4 全文检索

- 入口是顶栏的「查找」，地址 `#/find?q=`，跨教材检索文法条目、例句、本文、台词、单词、汉字。
- 索引在构建期生成，运行时只加载和匹配，不做分词服务。
- 索引只从教材课生成，**真题不进检索**（见 `docs/exam-model.md` 第 9 节）。

### 6.5 学习记录

- 存 localStorage，内容包括成绩、答题草稿、收藏。
- **合并**：按时间戳合并；多标签页同步与导入走同一套逻辑。
- **清空**：把代数 `generation` 加一，代数高的一方整体胜出，旧记录不会从内存或其他标签页合并回来。
- **恢复**：导入清空前的备份时先移植到当前代数，因此仍可恢复。

### 6.6 界面多语言

- 界面语言 `Locale = "zh" | "en"`，学习内容译文也只有中英。
- 界面文案 key 是联合类型 `UiTextId`，新增 key 必须同时改 `localization/ui.json` 和 `ui-text-ids.ts`，由类型检查保证不漏。

### 6.7 单词游戏（word-game）

- 入口：单词那一步进入游戏大厅，地址 `#/game/<课 id>`，后面加 `/<关卡号>` 直接进某一关。
- 规则：一课的词按教材顺序均分成若干关（每关最多 20 词），泡泡上浮对应词义牌；点对得分并累计连击，连击加倍加速，点错或漏掉扣心并暂停讲解、该词稍后重来；心掉光失败，全部干净爆过通关，按失误数给星。参数集中在 `word-game/domain/config.ts`，规则是纯函数，随机源可注入。
- 成绩：经 `learning-progress` 的 `gameRecordId(课 id, 关卡号)` 写入进度 `game` 字段，最高分与星级只升不降，随导出 / 导入与清空代数合并。
- 分层：`word-game` 只有 `domain` 与 `presentation`，不直接碰存储，成绩读写走外壳上下文里的进度动作。

### 6.8 页面结构与风格：日暮里

- **线路图就是首页**：一本教材一条线、一课一站，小电车停在当前这一站，站牌上直接选步骤或出发；选课不再经过教材库、教材页两层。换教材是一张弹窗（`BookPicker`），线路颜色在 `presentation/line-color.ts`。
- **学习画面**（`Stage`）：一屏一条内容，左边深色面板是「它」（词、字、文法、会话），右边是讲解或作答，下面是下一步；手机上自上而下排，下一步贴着屏幕底部。学习、考试、游戏时收起顶栏，只留离开和进度。
- **生词本**：学单词时「没记住」的词自动收进来，复习时「记住了」就移出。
- **查找**：`Ctrl K` 或 `/` 随时叫出，不离开正在学的地方；结果落到写着它的那一屏（`CurriculumService.locate`）。
- **键盘**：`useKeys`。←→ 换屏，空格翻卡，数字键作答；打字、开着弹窗、焦点在播放器上时不接管。
- **风景**：日暮里的街景按当地时间换成清晨、白天、傍晚、夜里四幅（`timeOfDay()`），夜间模式一律用夜景；问候语始终按实际时间。宽幅给桌面和平板，竖幅给手机。走到线路的哪里，就看到街的哪里。
- **教材图**：每本教材一张，换教材时用。加新教材时在 `scripts/build-art.mjs` 里画一张、跑一遍脚本，再把 id 加进 `home-art.ts`；没画之前用通用的那张。
- **赤牛**（`Akabeko`）：只在三种场合出现——答对一题、成绩合格或游戏通关、空白页（没有内容、没有搜索结果、找不到课）。加载中、出错、答错都不用它。正确率六成算合格，只影响这只牛，不写进学习记录；真题按换算分判定，页面算不出来，所以只写「この調子！」，不写「合格」。
- **样式文件**：颜色、字体变量在 `theme.css`，夜间模式只换变量；重置、按钮、弹窗在 `base.css`，其余一类画面一个文件。尺寸全部用 `rem`，`html` 的字号按 `--font-scale` 算，所以设置里的放大倍率能缩放整站。朱红只表示可交互和答错。
- **标题字体**：日文标题用 Kaisei Tokumin（OFL 许可，全文在 `src/presentation/fonts/OFL.txt`），由 `scripts/build-title-font.mjs` 裁成两份，靠 `unicode-range` 按需下载：标题用字约 230 KB，单词用字约 310 KB、打开单词页才下载。新内容里没裁进去的字由系统明朝体显示，需要时重跑脚本。

## 7. 朗读

**原则**：只用设备自带语音——浏览器走 Web Speech API，App 走系统 TTS（`android/native-bridge.js` 把 `speechSynthesis` 替换为原生实现）。停顿完全交给引擎，标点原样送入，不自行切段补静音。

**分句与排队**

1. 振假名换成假名；按角色和教材把行拼起来（原文折行不是句子边界）。
2. 在 `。！？` 处切成单句，引号括号内的句号不切，过长句按 100 字切。
3. 第 N 句开口时把后两句排进引擎，边读边合成，句间只剩引擎自身的停顿。
4. 对话按 `DialogueLine.role` 分配音色；「我／私／わたし／僕／me」共用一个声音。

**App 侧**：由 `synthesizeToFile` 合成成文件，再由 `MediaPlayer` 顺序播放（`NativeSpeech.java`）。`tts.speak` 直读时框架只让合成领先约半秒，句间空白长。日志记录合成耗时与句间停顿。

**句间停顿设置**：0–5000 ms，步长 50，默认 0。App 中由原生播放器在上一句播完后等待，提前合成照旧；浏览器中设了停顿就不提前排队。

**声音互斥**：整个页面同一时刻只响一条声音——教材录音、真题听力和 TTS 共用外壳里的仲裁（`useSingleAudio`，`src/presentation/single-audio.ts`）。任何 `<audio>` 起播都会暂停其余播放器并停掉朗读；朗读起播前同步暂停在响的音轨。被抢占的音轨只暂停、保留进度，切回去还能接着听。分页阅读把每一页都留在 DOM 里，没有这一层就是上一页的录音与新一段叠着响。

**引擎差异与对策**

| 现象 | 原因 | 对策 |
| --- | --- | --- |
| 点了不读 | Chrome for Android 与原生 TTS 会吞掉紧跟在 `cancel()` 之后的 speak | 空闲时调用 `play()` 不先 `cancel()` |
| 首次播放秒退／不发声 | 纯空白静音样本排进队列后，真实引擎吞掉空白文本，队列卡死 | 浏览器路径不预热引擎；只在声音列表为空时催引擎枚举，壳里由 `native-bridge.js` 兜底 |
| 点朗读后整个浏览器窗口消失 | 系统里的第三方 SAPI 引擎（本机为 VOICEVOX）在 Chrome **浏览器进程**内初始化模型时 `0xC0000409` fail-fast，浏览器进程直接退出，页面侧拦不住也救不回；引擎预热过之后不再复现 | 应用侧只能减少触发面：不在读者点击前唤醒引擎、引擎空闲时不发 `cancel()`（见 `cancelPlayback`）。根治要换系统声音（装微软日语语音包）或修引擎。排查看 `%LOCALAPPDATA%\Google\Chrome\User Data\Crashpad\reports`（转储里的崩溃地址与 `ptype`）和 `C:\ProgramData\VoicevoxSapi\logs\voicevox-sapi.log`（`init: core dll loaded / dictionary` 之后没有 `init: ready`） |
| 队列永久卡住 | VOICEVOX 收到纯空白文本既不开始也不结束 | `native-bridge.js` 把纯空白当作已读完，有测试守着 |
| 手机上句号不停顿 | 自行按标点切段补静音 | 停顿交给引擎 |
| 调了语速却听不出变化 | 网页只能把 `rate` 交给 `SpeechSynthesisUtterance`，部分本地日语声音几乎不响应；`synthesizeToFile()` 也常被引擎忽略 `setSpeechRate()` | 网页端提示「少数系统声音不支持变速，换一个声音试试」；Android 由 `MediaPlayer.setPlaybackParams()` 在播放阶段变速，与引擎无关。E2E 断言每条 utterance 都带着设置的语速 |

排查：`adb logcat -s AkamonkaiSpeech`（记录引擎、声音、每次 speak 的结果，不记课文内容）。

## 8. Android 壳

- WebView 加载随包的网页产物；原生桥接提供 TTS、检查更新和语音引擎安装。
- 发 release 包：不可调试，R8 压缩；JS 桥接方法靠 `proguard-rules.pro` 保留。
- 壳内文案在 `values/strings.xml`（英文默认）和 `values-zh/`，跟系统语言；Java 不写字面量，两边键一致由 `pnpm check` 校验。
- **版本识别**：版本号固定 `1` / `1.0`，不靠版本号判断新旧；App 比较已安装包与 `version.json` 中的 sha256。
- **应用内安装**（`ApkInstaller`）：开 `PackageInstaller` 会话，下载字节直接写进会话并同时累计 sha256，长度与哈希都对上才 `commit` 拉起系统安装界面，否则 `abandon`。不落文件，因此不要存储权限、不引 FileProvider、失败也不留残包，装完也不需要再删安装包。进度走通知栏（Android 13+ 要 `POST_NOTIFICATIONS`）。
- **同一条路装两个包**：更新包与手机端日语 TTS 引擎都走 `ApkInstaller`，差别只在下载地址、会话要不要声明本应用包名（`Job.self`）、文案。引擎地址写死在 `ENGINE_APK_URL`，网页只能请求「装引擎」（`AndroidApp.installEngine()`），递不进任意 URL；引擎包的 sha256 固定在 `ENGINE_APK_SHA256`，对不上就丢弃安装会话，换引擎包时要同时改这个值并重新打包 App。装完引擎自动打开系统语音设置，回前台时 `NativeSpeech` 重建 `TextToSpeech`，否则声音列表还是旧引擎的。
- **静默安装做不到**：普通应用必须经过系统安装确认界面，且首次要用户在设置里放开「安装未知应用」（`canRequestPackageInstalls()` 为假时先引导授权，回 `onResume` 接着下载）。零点击安装需要设备管理器或系统签名，个人项目不适用。下载失败时回退到浏览器下载。
- **分发**：APK 随源码提交到 `public/downloads/`，从 Pages 下载。
- **音频不进 APK**（真题听力、教材本文录音）：音频只在 Pages 的 `public/media/` 下，壳内由 `siteMediaUrl()`（`src/presentation/site-media.ts`）把数据里的相对路径拼成 `SITE_MEDIA_BASE` 的绝对地址；`examMediaUrl()` 是真题侧的别名。CSP 的 `media-src` 放行该站点（`scripts/android-html.mjs`），打包时跳过 `*.mp3`，APK 文件比对也不把它们算作缺文件。因此**先部署 Pages（含 `dist/media/` 里的 mp3）再 `pnpm android:ship`**，否则真机上音频播放失败。

**签名钥匙**：`android/signing/debug.keystore` 随仓库提交，密码 `android`，证书指纹登记于 `android/release-signing.json`。它同时是发版证书，丢了就签不出能覆盖安装的包——放进仓库正是为了让它跟源码一起走，删仓库、换电脑都不会丢；代价是仓库公开即钥匙公开，因此只用于自签名分发。换钥匙会导致无法覆盖安装、卸载即丢学习记录，所以：

- 已发版却找不到钥匙时直接报错，不自动生成；
- 产物证书与登记值不符时删包并报错；
- 只有显式 `--new-signing-key` 才换钥匙。

## 9. 构建、发布与 CI

| 命令 | 作用 |
| --- | --- |
| `pnpm dev` | 编译内容并启动开发服务器（127.0.0.1:4173） |
| `pnpm lint` | oxlint，0 warning |
| `pnpm check` | 全量校验，支持 `--only=`、`--shuffle` |
| `pnpm build` | 校验 → 编译内容 → 类型检查 → 打包 `dist/` |
| `pnpm android:ship` | 打 APK → 写入 `public/downloads/` → 暂存 APK 与 `version.json` |
| `pnpm android:ship --verify` | 核对仓库中 APK 的 sha256、签名证书、是否由当前源码打出 |

**网站发布**：push `main` → lint → build（含全量校验）→ Android 脚本测试 → APK 核对 → 部署 Pages（base `/Akamonkai-learning/`）。

**App 发布**：改源码 → `pnpm android:ship` → commit → push。APK 的 sha256 或证书不符时 CI 失败；APK 比网页旧只告警，网站照常发布，但 App 用户看不到改动。

**构建日志**：各构建脚本按步骤写入 `logs/`（不进仓库，保留最近 20 份）；一次 ship 共用一份日志。失败时终端打印「哪一步、原因、日志位置」。

**生成目录**：`public/content/`、`dist/`、`android/app/src/main/assets/public/`、`android/app/build/` 不进仓库，可随时删除重建。

## 10. 质量保障

`pnpm check` 是自研校验套件（`scripts/harness.mjs`），不依赖测试框架：

- 用 TypeScript 6 的 `transpileModule` 把源码直接载入 Node 执行；类型检查用 TypeScript 7。
- 用例间不共享状态，夹具冻结。
- 场景清单从源码枚举推导，**覆盖率必须 100%**；删 suite 必须同时删 `scripts/scenarios.mjs` 中的场景。
- 覆盖范围：内容结构与译文完整性、题目可作答与评分、模块边界、页面渲染（中英各一遍）、语音流程与朗读设置、进度存储与单词游戏成绩、单词游戏规则、画面与键盘交互、全文检索、真题（解码器约束、小节摊平、媒体文件存在性、目录登记一致）、Android 产物（应用名、版本信息、APK 哈希与证书）。
- 不许为变绿删测试，需要放宽就改成下限断言（`>=`）。

页面用例是 `renderToStaticMarkup`：只验证 HTML 结构与文案，验证不了点击、下拉选择、真实 CSS 布局、以及语音引擎实际收到什么，所以另有一层真浏览器检查：

- 先 `pnpm dev`，再 `pnpm e2e`（`scripts/e2e.mjs`，零额外依赖，用本机 Chrome 的调试协议打开真实页面；端口自动探测，也可用 `E2E_BASE` 指定）。
- CI 里跑的是构建产物：`pnpm build` 之后起 `pnpm preview`（4173），用 `E2E_BASE` 指过去，容器里再加 `E2E_NO_SANDBOX=1` 放行 Chrome 沙箱；失败时 `logs/e2e-*.png` 作为 artifact 上传。端到端不过就不产出 Pages artifact。
- 页面加载前注入可控的日语语音引擎，断言：文法页 A/B 下拉可选且选中后朗读真的换声、未配置的角色回退默认声音、长句撑到换行时角色名不折行／按钮贴右／译文在行外、首次点击直接朗读真句子且队列里没有空白预热样本；另外固定把设置里的语速设成非默认值，断言单句、带角色的例句行、整段连读的每条 utterance 都带着这个语速。
- 同一轮还走一遍主要流程：旧地址跳转、没记住的词进生词本再复习移出、测验反馈、查找落点、真题三大块切换与单个播放器、草稿恢复、漏答确认和交卷。
- 截图输出到 `logs/e2e-grammar*.png`。注入假引擎是必须的：CDP 里的 `element.click()` 不算用户手势，真实 Chrome 会以 `not-allowed` 拒绝发声，headless 无法测真实 TTS。
- 真实系统声音的音色、听感和真机 Android 壳表现，需要在可见的、由用户手势驱动的浏览器与设备上人工确认。

## 11. 内容维护规范

通用的改内容规矩和结构性迁移方法见 `content-model.md` 第 9、10 节。本项目另外的约定：

1. 全角半角数字混用（`２杯` / `10本`）是教材原文，不统一。
2. 改完跑 `pnpm build`，到 `public/content/` grep 确认生效，`git diff` 只应有目标行。
3. 换行：仓库 LF、工作区 CRLF，由 `.gitattributes` 统一；迁移脚本的正则写成 `\r?\n`。
4. 迁移脚本的新旧 id 对照表和复核清单写到 `logs/`（不进仓库）。

## 12. 关键设计取舍

| 决策 | 选择 | 放弃的方案 / 原因 |
| --- | --- | --- |
| 题目归属 | 挂在它练的条目下 | 独立的「题目模块」——无法回答「这道题练的是什么」 |
| 页签 | 由模块推导 | 在 `catalog.json` 手写 `views`——容易与内容不一致 |
| 汉字分组 | 编译期分成课 | 运行时按 `kanjiGroupSize` 分组——链接、进度、检索都要额外转换 |
| id | 路径式、序号永不重编 | 按位置编号——调整顺序会让进度和译文失联 |
| 题目顺序 | 固化，不打乱 | 每次打乱——与教材对照困难；单词测验例外，因其本身就是练习生成 |
| 朗读停顿 | 交给引擎 | 自行切段补静音——手机上句号不停顿 |
| 声音互斥 | 外壳统一仲裁（`useSingleAudio`）：谁最后起播谁独占，TTS 与录音互相打断 | 各播放器自己暂停别人——每加一个播放器就得再补一次，总会漏，漏一处就是两条声音同时响 |
| App 朗读 | 合成成文件后顺序播放 | `tts.speak` 直读——下一句合成太晚，句间空白长 |
| App 变速 | 在 `MediaPlayer` 播放阶段用 `PlaybackParams.setSpeed()` | 合成时调 `tts.setSpeechRate()`——`synthesizeToFile()` 常被引擎忽略，且与播放端重复变速 |
| 语速控件 | `RateControl` 是唯一实现，设置页与所有画面的 `VoiceMenu` 共用，读写同一份全局状态 | 只在设置页放一个滑杆——读者在对话页调语速要来回跳页，也容易误以为对话朗读不受语速控制 |
| 学习记录 | 本地 + 时间戳合并 + 代数 | 云同步——需要后端与账号 |
| 例句布局 | `ExampleList` 统一渲染，CSS Grid 两列：正文 `minmax(0,1fr)` / 朗读按钮 `auto`；说话人标在句首，译文在正文下面一行，拆解折叠 | 各页各自写 flex + `justify-content: space-between`——对子项数量敏感，短句「居中」、译文被挤到同一行都是同一个坑 |
| 声优入口 | `VoiceMenu` 是唯一入口：会话、带对话例句的文法按 `roles` 各配一个声音，同时保留默认声音给单句例句；没有角色的只有默认声音。角色清单从例句本身收集，凡是有朗读按钮的步骤都必须挂一个，由回归用例遍历全部步骤保证 | 各页各自拼 `<VoiceSelect>` 容易漏挂；把文法例句当成纯单句只给一个默认声音——教材里 11 课的例句是 A/B 双人对话，角色名又与对话页的「木山／渡辺」不同，用户没有地方给它们分别配音 |
| 真题的数据模型 | 独立一套 `Exam`（`src/modules/exam`）：`knowledge` / `reading` / `listening` 三个固定字段，各自带大题数组；源数据 `data/exams/<bookId>/<yyyy-mm>.json` 单独编译到 `public/content/exams/` | 复用教材的 `Lesson` + 模块：真题的卷面结构（三块固定、题挂在文章或整块音频下）与教材（一课若干模块、条目下挂题）不同，硬塞需要不断为真题补字段 |
| 真题与教材的边界 | 真题不进 `Lesson` / `LessonModules`，但题目共用一套 `Question` 与 `isCorrect` | 教材模型里不留真题专用字段；题目层共用，避免判分、草稿、成绩出现第二套实现 |
| 真题页面 | `ExamScreen`（`#/exam/<id>`）一屏一题：文章和题目并排，答题卡常驻底部，三大块切换在顶栏 | 一节一页——読解要在文章和几道题之间来回滚，答到哪儿、漏了哪题也看不出来；整卷堆成一页更找不到位置 |
| 真题的小节 | 模块与题目之间加一层`小节`：`examSections()` 把已有的数据对象摊平——言語知識一节=一个大题、読解一节=一篇文章、聴解一节=一个大题型；**不新增存储**，顺序即数据顺序 | 在 JSON 里再写一份 `sections` 数组——同一批题出现两处，早晚对不上；或干脆让页面按固定节数硬编码切分，改数据就得改代码 |
| 真题题号 | `number` 存卷面题号：言語知識 1–51、読解接续、聴解重新从 1；同卷内允许重复，定位键是「大题 + 题号」 | 用页面流水号——聴解在卷面上重新编号，对着纸质卷子找不到题 |
| 真题进目录 | `Book.examIds` + 编译期派生的 `Catalog.exams`；换教材时显示「N 场」，线路上一场考试是一站，最新的排最前 | 把真题伪装成「课」：目录、进度、搜索都要跟着改，还要求每本书都有课 |
| 单词游戏 | 独立模块 `word-game`：规则是纯函数、随机源可注入，成绩并入 `Progress.game` | 塞进 assessment——玩法状态机与判分无关，混在一起边界会糊；单开进度存储——导出 / 导入 / 清空合并要再实现一遍 |

## 13. 后续改进

| 事项 | 现状 | 方向 |
| --- | --- | --- |
| 新完全マスター、N2 文法、JLPT N5 的结构 | 只有文法模块 | 后续再设计 |
| 日本語生中継 初中級1 | 已录入 10 课对话 | 补单词与场景例文 |
| 日本語生中継 初中級2 | 只有第 1 课占位（正文标「未収録」） | 按教材逐课补正文，可删掉占位篇 |
| 单词顺序 | 按教材原顺序 | 逐课校正排列（不改 id） |
| 文章分段 | 每篇整篇一段 | 按教材分段时新增段落，已有 id 不变 |
