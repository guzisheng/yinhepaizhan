# 星穹铁道 · 卡牌对战

一个单文件即开即玩的《崩坏：星穹铁道》同人卡牌对战，玩法基底是影之诗（20 血、40 张卡组、每回合能量 +1、场上 5 格、全局 2 点进阶、突袭 / 极速、守护、死毒）。纯前端、零依赖、无构建，双击 `index.html` 就能打。

![对战界面](docs/battle.png)

## 玩法概览

- **六个阵营**，各自一套「职业牌 + 中立牌」的构筑池，每个阵营有一条被动能力：
  - 银河学者 · 研究　·　星穹列车 · 开拓燃料　·　仙舟联盟 · 协作
  - 流光忆庭 · 忆质　·　星际和平公司 · 资本 / 负债　·　星核猎手 · 预见
- **牌组编辑器**：同名最多 3 张、正好 40 张，可编入中立牌；支持洗切、恢复默认、随机构筑，牌组存在浏览器本地。携带黄泉时会多出「其他职业持续伤害牌」一栏，只统计玩家阵营以外的持续伤害牌，最多 4 张。
- **关键词**：突袭、极速、守护、噬血、无视守护、潜伏、效果免疫、减伤、死毒（影之诗的「必杀」）、触电……
- **状态效果**：灼烧 / 裂伤在回合开始造成 1 点伤害并减少 1 层；奥迹每层造成 1 点伤害、随后层数减半（向下取整，至少 -1 层）；弱点修改使受到的伤害 +1。
- **首页术语目录**：点「术语 / 规则」查看对局基础、关键词、状态效果、进阶与触发时机、阵营资源，五项分类都和卡面说明同源。
- **卡包「翁法罗斯英雄纪」**：44 张（35 张本体 + 11 张衍生），泰坦角色使用官方立绘。
- **卡包「匹诺康尼」**：63 张（52 张本体 + 11 张衍生），七个分区：中立（含巡海游侠标签牌）与六阵营。新增震荡 / 强烈震荡、无法被攻击等机制；黄泉、波提欧、乱破、星期日、知更鸟、加拉赫、忘归人、桂乃芬、青雀、藿藿使用官方角色头像。
- **AI 对手**：内置出牌 AI，支持随机阵营对局。
- **手机端**：横版布局，竖屏会提示横过来，开局可尝试全屏 + 锁定横屏。卡牌尺寸不写死像素 —— 槽位高度跟着「这一行实际有多高」走，屏幕矮就整体缩小，1280×800 与 iPhone 横屏（932×390）都不会挤在一起；横屏组牌时卡效预览在右栏，边看效果边组卡。

![牌组编辑器](docs/deck.png)

## 运行

不需要安装任何东西：

```bash
# 方式一：直接打开
start index.html          # Windows
open index.html           # macOS

# 方式二：起个本地静态服务（手机同局域网调试更方便）
python -m http.server 8000
# 然后访问 http://localhost:8000
```

在线游玩：仓库启用 GitHub Pages 后访问
<https://guzisheng.github.io/yinhepaizhan/>

## 项目结构

```
index.html            界面骨架 + 全部样式
engine.js             规则引擎：手牌/场面/战斗/效果/结算（约 2900 行）
cards.js              银河学者卡表
cards-train.js        星穹列车
cards-xianzhou.js     仙舟联盟
cards-memoria.js      流光忆庭
cards-ipc.js          星际和平公司
cards-starhunter.js   星核猎手
cards-neutral.js      中立牌 / 奇物 / 泰坦
cards-dlc1.js         早期扩展包
ai.js                 AI 对手
ui.js                 渲染、交互、动画
art.js                卡图索引（art/ 下 103 张）
art/                  卡图
test-*.js             各系统回归测试（node 直跑）
smoke-ai.js           AI 自动对局冒烟测试
check-dom.js          页面结构与卡图完整性检查
```

## 开发

```bash
node test-ui.js        # 单个测试文件
for f in test-*.js; do node "$f" || echo "FAIL $f"; done   # 全量回归
node smoke-ai.js       # 36 局 AI 自动对局，检查异常与僵局
node check-dom.js      # 卡图 / 样式 / DOM 完整性
```

调试入口（URL 参数触发，不影响正常游玩）：

| 参数 | 作用 |
| --- | --- |
| `?demo=deck` | 直接打开牌组编辑器 |
| `?demo=decksave&mode=clear` | 自动组满 40 张并保存，结果写进 `document.title` |
| `?demo=deckpick` | 弹出「从牌组选一张」 |
| `?demo=handchoice&n=9` | 手牌选择，可加牌测排版 |
| `?demo=pick` / `?demo=reveal` | 三选一 / 星核猎手翻开 |
| `?demo=fx` / `?demo=pilefx` | 循环播放战斗 / 牌堆动画，便于截图 |
| `?demo=measure` | 铺满战场并把手牌 / 战场 / 信息栏的实测尺寸写进 `document.title`，用于排查小屏挤压 |
| `?demo=cardpop&where=hand\|lane&card=ID` | 直接弹出某张牌的浮窗（看效果 / 进阶） |
| `?demo=playreveal&hold=1` | 对手出牌亮牌浮层 |
| `?demo=rules` | 直接打开首页术语 / 规则目录 |
| `?demo=aesthetics&attack=1` | 账账挂上「美学底本」并弹浮窗；`attack=1` 顺手打一次牌手看日志 |

## 声明

- 本项目为**非商业同人作品**，与米哈游 / HoYoverse 无关。
- 角色立绘、名称、世界观等版权归米哈游所有；卡图取自公开角色图源 [StarRailRes](https://github.com/Mar-7th/StarRailRes) 与星穹铁道 Wiki，仅用于个人学习与交流。
- 代码以 MIT 协议开源。
