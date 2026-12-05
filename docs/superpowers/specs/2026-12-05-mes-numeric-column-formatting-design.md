# MES 表格数值列右对齐 + 千分位格式化 设计文档

日期：2026-12-05
状态：待确认

## 意图与原因

`apps/mes/src` 下所有 VXE 表格中的数值列目前居中/左对齐且无千分位格式化，与 IPC 端
（`apps/ipc/src/util/component/steps/packagingOperation.vue:435-442`）的展示规范不一致。
本次批量改造使数值列统一为：右对齐、表头居中、千分位格式化，提升大数值可读性与跨端一致性。

## 目标

- mes 全部表格（`views/` 页面 + `util/component/` 业务组件）中识别出的数值列，
  统一添加 `align: 'right'`、`headerAlign: 'center'`、`formatter` 千分位格式化。
- 格式化统一使用 `apps/mes/src/util/formatter-util.ts` 的 `formatThousands`
  （导入别名 `#/util/formatter-util`）。

## 非目标 / 反目标

- 不修改 `formatThousands` 的空值行为（用户确认保持空值返回 `0`）。
- 不改动非数值列的对齐方式，不改动 grid 级 `align: 'center'` 配置。
- 不改 `apps/ipc` 等其他应用。
- 跳过备份文件（`* copy.vue`，如 `SMTPlantAdd copy.vue`、`SMTmanagement copy.vue`）。

## 约束

- 代码风格遵循 AGENTS.md：Tailwind 优先、`.then()` 链式、组件规范等（本次仅改列配置，基本不涉及）。
- 改动完成后运行 `pnpm check:type` 验证类型无误。

## 数值列识别口径（关键词启发式 + 人工复核）

**命中白名单**（field 名或标题，不区分大小写）：
`qty`、`quantity`、`num`（不含 no）、`count`、`amount`、`price`、`weight`、`quality`
（仅当语义为“重量/数量”而非“质量”时）、`rate`、`total`、`sum`、`score`、`percent`，
以及中文标题：数量、金额、单价、总价、重量、净重、毛重、合计、总数、得分、占比、合格率、良率、能耗、库存数。

**排除黑名单**（即使含 num/count 等字样也不算数值列）：
`code`、`no`（单号/编号类字段，如 formCode、batchNo、orderNo）、`id`、`phone`、
`version`、`time`、`date`、`status`、`type`，以及中文：序号、编号、单号、版本号、批次号、条码、电话。
`type: 'seq'` 的序号列一律排除。

**兜底**：启发式不确定的列由人工（子代理判断 + 我抽查）复核后决定，宁缺勿滥。

## 改造规则

按列现状分四种情况：

1. **普通数值列（无 formatter、无 slot）**：添加
   `align: 'right'`、`headerAlign: 'center'`、
   `formatter: ({ cellValue }: any) => formatThousands(cellValue)`，
   并在 `<script setup>` 中补
   `import { formatThousands } from '#/util/formatter-util';`。
2. **已有 formatter 的数值列**（如本地 `qtyFormatter`）：只补 `align: 'right'` 与
   `headerAlign: 'center'`，保留原 formatter，不覆盖已有格式化逻辑。
3. **slot 渲染的数值列**（`formatter` 对 slot 列不生效）：在插槽模板内对数值套
   `formatThousands`，并给该列补对齐属性。
4. **已是右对齐且已有 formatter 的列**：不动。

import 位置遵循现有 import 排序（外部库 → 内部模块 → 相对路径）。

## 执行方式（已选定）

方案 A — 并行子代理分批改造：

1. 用关键词启发式扫描全量文件，生成待改文件与待改列清单。
2. 分批（每批约 15-20 个文件）派 general-purpose 子代理，按上述规则修改。
3. 我逐批复核 diff，跑 `pnpm check:type`（及必要时 lint）验证。

## 留给执行者的裁量

- “质量/重量”同词歧义（quality）按标题语义判断。
- 动态列（运行时生成的列，如 SMT 月度动态天数列）在生成列配置的代码处补充对齐与 formatter。
- 个别列若格式化后明显破坏展示（如序号、版本号误判），复核阶段剔除。
