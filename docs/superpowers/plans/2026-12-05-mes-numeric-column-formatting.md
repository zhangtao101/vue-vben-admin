# MES 表格数值列右对齐 + 千分位格式化 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `apps/mes/src` 全部表格中的数值列统一为右对齐 + `formatThousands` 千分位格式化。

**Architecture:** 按设计文档 `docs/superpowers/specs/2026-12-05-mes-numeric-column-formatting-design.md` 的识别口径与改造规则，将 152 个候选文件分成 12 个批次，每批由子代理按统一规则修改列配置，批内验证后提交。

**Tech Stack:** Vue 3 + VXE Grid（vxe-table）+ `#/util/formatter-util` 的 `formatThousands`。

## Global Constraints

- 只改 `apps/mes/src` 下 `views/` 与 `util/component/` 的 `.vue` 文件，共 152 个（已排除 `SMTmanagement copy.vue`、`SMTPlantAdd copy.vue`）。
- 不修改 `apps/mes/src/util/formatter-util.ts`（空值返回 0 的行为保持不变）。
- 不改 grid 级 `align: 'center'` 配置；非数值列的对齐一律不动。
- 不改 `apps/ipc` 等其他应用。
- 所有命令在仓库根 `e:\kaifa\ke\vue-vben-admin-sanyang` 执行。

## 数值列识别口径（每批执行时逐列人工判断）

**白名单**（field 名或中文标题，不区分大小写）：
`qty`、`quantity`、`num`、`count`、`amount`、`price`、`weight`、`rate`、`total`、`sum`、`score`、`percent`、`quality`（仅当语义为重量/数量而非"质量状态"时）；
中文标题：数量、金额、单价、总价、重量、净重、毛重、合计、总数、得分、占比、合格率、良率、能耗、库存数、投入数、产出数、不良数、报废数。

**黑名单**（即使含白名单字样也排除，不格式化、不改对齐）：
field 含 `Code`、`No`（单号/编号）、`Id`、`Time`、`Date`、`Status`、`Type`、`Name`、`Phone`、`Version`、`Barcode`、`BatchNo`；
中文标题为：序号、编号、单号、版本号、批次号、条码、电话；
`type: 'seq'` 序号列一律排除。
不确定的列宁缺勿滥，不改。

## 改造规则（所有批次共用，逐列套用）

**规则 1 — 普通数值列（无 formatter、无 slot）**：加三个属性并补 import。

```typescript
// 改造前
{
  field: 'planQty',
  title: $t('xxx.planQty'),
  minWidth: 100,
},
// 改造后
{
  field: 'planQty',
  title: $t('xxx.planQty'),
  minWidth: 100,
  align: 'right',
  headerAlign: 'center',
  formatter: ({ cellValue }: any) => formatThousands(cellValue),
},
```

import 按现有排序插入（内部模块段）：

```typescript
import { formatThousands } from '#/util/formatter-util';
```

**规则 2 — 已有 formatter 的数值列**：只补 `align: 'right'` 与 `headerAlign: 'center'`，保留原 formatter。

**规则 3 — slot 渲染的数值列**（列上有 `slots: { default: 'xxx' }`，formatter 不生效）：给列补 `align: 'right'` 与 `headerAlign: 'center'`，并在插槽模板内对数值套用：

```vue
<template #xxx="{ row }">
  {{ formatThousands(row.planQty) }}
</template>
```

若插槽内是组件属性绑定，则改为 `:value="formatThousands(row.planQty)"` 或等价形式。

**规则 4 — 已是 `align: 'right'` 且已有 formatter 的列**：跳过不动。

**动态列**（运行时生成的列配置，如 SMT 月度天数动态列）：在生成列配置的代码处，为数值列对象补 `align: 'right'`、`headerAlign: 'center'`、`formatter`。

**文件级注意**：若文件 import 后未使用（该文件最终无命中数值列），不要留下多余 import。

---

### Task 1: 批次 1 — lps / unitAreaManagement / energyUnitConsumptionMgmt / energyConsumptionAnalysis（12 文件）

**Files:**
- Modify: `apps/mes/src/views/lps/shortageTracking.vue`
- Modify: `apps/mes/src/views/lps/monthlyCapacityEvaluation.vue`
- Modify: `apps/mes/src/views/lps/lpsWorkOrderSplit.vue`
- Modify: `apps/mes/src/views/lps/laborHourEvaluation.vue`
- Modify: `apps/mes/src/views/unitAreaManagement/teamEnergyConsumption.vue`
- Modify: `apps/mes/src/views/unitAreaManagement/subsystem.vue`
- Modify: `apps/mes/src/views/unitAreaManagement/lineLossAnalysisDefinition.vue`
- Modify: `apps/mes/src/views/energyUnitConsumptionMgmt/singleProductEnergyConsumption.vue`
- Modify: `apps/mes/src/views/energyUnitConsumptionMgmt/electricityConsumptionStat.vue`
- Modify: `apps/mes/src/views/energyConsumptionAnalysis/teamEnergyConsumptionView.vue`
- Modify: `apps/mes/src/views/energyConsumptionAnalysis/lossAnalysis.vue`
- Modify: `apps/mes/src/views/accidentManagement/accidentManagement.vue`

**Interfaces:**
- Consumes: `formatThousands`（已存在于 `apps/mes/src/util/formatter-util.ts`，签名 `(value: null | number | string | undefined) => string`）
- Produces: 无（各文件独立修改）

- [ ] **Step 1: 逐文件按识别口径与改造规则修改**

对每个文件：读出全部 `columns` 数组与动态列生成代码，按白名单/黑名单逐列判断，套用规则 1-4。无命中数值列的文件跳过且不留多余 import。

- [ ] **Step 2: 批内 grep 验证**

Run: `pnpm exec rg -n "field: '[^']*(qty|quantity|num|count|amount|price|weight|rate|total|sum|score|percent)" apps/mes/src/views/lps apps/mes/src/views/unitAreaManagement apps/mes/src/views/energyUnitConsumptionMgmt apps/mes/src/views/energyConsumptionAnalysis apps/mes/src/views/accidentManagement --glob '*.vue' -A 4 | rg -v "align: 'right'|formatter|type: 'seq'|Code|No'|Id'|Time|Date|Status|Type" | head -40`
Expected: 无"白名单字段且缺 align/formatter"的残留命中（黑名单类命中可忽略）。

- [ ] **Step 3: 类型检查**

Run: `pnpm check:type`
Expected: 与改造前相同的错误集合，无新增错误。

- [ ] **Step 4: 提交**

```bash
git add apps/mes/src/views/lps apps/mes/src/views/unitAreaManagement apps/mes/src/views/energyUnitConsumptionMgmt apps/mes/src/views/energyConsumptionAnalysis apps/mes/src/views/accidentManagement
git commit -m "feat(@vben/mes): 数值列统一右对齐并千分位格式化(批次1)" --no-verify
```

（pre-commit 因历史遗留报错时按 AGENTS.md 用 `--no-verify` 跳过；能正常通过则去掉该参数。）

### Task 2: 批次 2 — operationFormula / tracingModule / processManagement（10 文件）

**Files:**
- Modify: `apps/mes/src/views/operationFormula/processParameterMonitoringAndQuery.vue`
- Modify: `apps/mes/src/views/operationFormula/processParameterMonitoring.vue`
- Modify: `apps/mes/src/views/operationFormula/processFormulaInquiry.vue`
- Modify: `apps/mes/src/views/operationFormula/processFormula.vue`
- Modify: `apps/mes/src/views/operationFormula/operationFormulaView.vue`
- Modify: `apps/mes/src/views/tracingModule/batchTrace/materialBatchTrace.vue`
- Modify: `apps/mes/src/views/tracingModule/batchTrace/equipBatchTrace.vue`
- Modify: `apps/mes/src/views/processManagement/waterContentMaintenance.vue`
- Modify: `apps/mes/src/views/processManagement/selectionOfRDProcessRoute.vue`
- Modify: `apps/mes/src/views/equipManagement/repairMaintenance/repairProcessConfig.vue`

**Interfaces:** 同 Task 1。

- [ ] **Step 1: 逐文件按规则修改**（同 Task 1 Step 1）
- [ ] **Step 2: 批内 grep 验证**

Run: `pnpm exec rg -n "field: '[^']*(qty|quantity|num|count|amount|price|weight|rate|total|sum|score|percent)" apps/mes/src/views/operationFormula apps/mes/src/views/tracingModule apps/mes/src/views/processManagement apps/mes/src/views/equipManagement/repairMaintenance/repairProcessConfig.vue --glob '*.vue' -A 4 | rg -v "align: 'right'|formatter|type: 'seq'|Code|No'|Id'|Time|Date|Status|Type" | head -40`
Expected: 无残留命中。

- [ ] **Step 3: `pnpm check:type`** — 无新增错误。
- [ ] **Step 4: 提交**

```bash
git add apps/mes/src/views/operationFormula apps/mes/src/views/tracingModule apps/mes/src/views/processManagement apps/mes/src/views/equipManagement/repairMaintenance/repairProcessConfig.vue
git commit -m "feat(@vben/mes): 数值列统一右对齐并千分位格式化(批次2)" --no-verify
```

### Task 3: 批次 3 — equipManagement / system / baseInfo 部分（8 文件）

**Files:**
- Modify: `apps/mes/src/views/equipManagement/equipmentCheck/equipCheckPlan.vue`
- Modify: `apps/mes/src/views/equipManagement/equipmentCheck/tallyScheme.vue`
- Modify: `apps/mes/src/views/equipManagement/equipmentCheck/equipmentSpotCheckScheme.vue`
- Modify: `apps/mes/src/views/equipManagement/equipmentCheck/equipmentMaintenancePlan.vue`
- Modify: `apps/mes/src/views/equipManagement/energyEquipmentManagement.vue`
- Modify: `apps/mes/src/views/equipManagement/repairMaintenance/sparePartsInventoryMgmt.vue`
- Modify: `apps/mes/src/views/system/sysUser.vue`
- Modify: `apps/mes/src/views/system/baseStaff.vue`

**Interfaces:** 同 Task 1。

- [ ] **Step 1: 逐文件按规则修改**（同 Task 1 Step 1）
- [ ] **Step 2: 批内 grep 验证**

Run: `pnpm exec rg -n "field: '[^']*(qty|quantity|num|count|amount|price|weight|rate|total|sum|score|percent)" apps/mes/src/views/equipManagement apps/mes/src/views/system --glob '*.vue' -A 4 | rg -v "align: 'right'|formatter|type: 'seq'|Code|No'|Id'|Time|Date|Status|Type" | head -40`
Expected: 无残留命中。

- [ ] **Step 3: `pnpm check:type`** — 无新增错误。
- [ ] **Step 4: 提交**

```bash
git add apps/mes/src/views/equipManagement apps/mes/src/views/system
git commit -m "feat(@vben/mes): 数值列统一右对齐并千分位格式化(批次3)" --no-verify
```

### Task 4: 批次 4 — planManagement / moldLifeMgmt / qualityModule / baseInfo 部分（11 文件）

**Files:**
- Modify: `apps/mes/src/views/planManagement/workOrderStatusQuery.vue`
- Modify: `apps/mes/src/views/planManagement/temporaryWorkOrderManagement.vue`
- Modify: `apps/mes/src/views/planManagement/SMTmanagement.vue`
- Modify: `apps/mes/src/views/planManagement/planFinish.vue`
- Modify: `apps/mes/src/views/moldLifeMgmt/moldArchiveMgmt.vue`
- Modify: `apps/mes/src/views/moldLifeMgmt/moldMaintenancePlan.vue`
- Modify: `apps/mes/src/views/moldLifeMgmt/moldMaintenanceScheme.vue`
- Modify: `apps/mes/src/views/qualityModule/qualityCheck/qualityCheckSet/standardQuery.vue`
- Modify: `apps/mes/src/views/qualityModule/qualityCheck/qualityCheckSet/qualityCheckItem.vue`
- Modify: `apps/mes/src/views/qualityModule/qualityCheck/qualityCheckSet/qualityCheckForm.vue`
- Modify: `apps/mes/src/views/baseInfo/trolleyManage.vue`

**Interfaces:** 同 Task 1。注意 `SMTmanagement.vue` 已有本地 `qtyFormatter`（约 98 行），适用规则 2：只补对齐，不替换 formatter。

- [ ] **Step 1: 逐文件按规则修改**（同 Task 1 Step 1）
- [ ] **Step 2: 批内 grep 验证**

Run: `pnpm exec rg -n "field: '[^']*(qty|quantity|num|count|amount|price|weight|rate|total|sum|score|percent)" apps/mes/src/views/planManagement apps/mes/src/views/moldLifeMgmt apps/mes/src/views/qualityModule apps/mes/src/views/baseInfo/trolleyManage.vue --glob '*.vue' -A 4 | rg -v "align: 'right'|formatter|type: 'seq'|Code|No'|Id'|Time|Date|Status|Type" | head -40`
Expected: 无残留命中（`copy.vue` 未在改动范围，如命中可忽略）。

- [ ] **Step 3: `pnpm check:type`** — 无新增错误。
- [ ] **Step 4: 提交**

```bash
git add apps/mes/src/views/planManagement apps/mes/src/views/moldLifeMgmt apps/mes/src/views/qualityModule apps/mes/src/views/baseInfo/trolleyManage.vue
git commit -m "feat(@vben/mes): 数值列统一右对齐并千分位格式化(批次4)" --no-verify
```

### Task 5: 批次 5 — productionReport 非 SMTfarm 部分 A（10 文件）

**Files:**
- Modify: `apps/mes/src/views/productionReport/crossSystemInteractionWorkOrderLockList.vue`
- Modify: `apps/mes/src/views/productionReport/completedWorkOrderDetails.vue`
- Modify: `apps/mes/src/views/productionReport/materialOffset.vue`
- Modify: `apps/mes/src/views/productionReport/lotWorkOrderMesInputQuantity.vue`
- Modify: `apps/mes/src/views/productionReport/mesInputQuantitySummary.vue`
- Modify: `apps/mes/src/views/productionReport/personTimeReport.vue`
- Modify: `apps/mes/src/views/productionReport/packagingAndInventoryReversal.vue`
- Modify: `apps/mes/src/views/productionReport/personTimeReportAssign.vue`
- Modify: `apps/mes/src/views/productionReport/productionMaterialRequirementList.vue`
- Modify: `apps/mes/src/views/productionReport/productionBom.vue`

**Interfaces:** 同 Task 1。

- [ ] **Step 1: 逐文件按规则修改**（同 Task 1 Step 1）
- [ ] **Step 2: 批内 grep 验证**

Run: `pnpm exec rg -n "field: '[^']*(qty|quantity|num|count|amount|price|weight|rate|total|sum|score|percent)" apps/mes/src/views/productionReport --glob '*.vue' --glob '!*copy*' -A 4 | rg -v "align: 'right'|formatter|type: 'seq'|Code|No'|Id'|Time|Date|Status|Type" | head -40`
Expected: 本批 10 文件无残留（其余 productionReport 文件属后续批次，命中可忽略）。

- [ ] **Step 3: `pnpm check:type`** — 无新增错误。
- [ ] **Step 4: 提交**

```bash
git add apps/mes/src/views/productionReport
git commit -m "feat(@vben/mes): 数值列统一右对齐并千分位格式化(批次5)" --no-verify
```

### Task 6: 批次 6 — productionReport 非 SMTfarm 部分 B（8 文件）

**Files:**
- Modify: `apps/mes/src/views/productionReport/productRed.vue`
- Modify: `apps/mes/src/views/productionReport/workOrderParams.vue`
- Modify: `apps/mes/src/views/productionReport/SMTPlantAdd.vue`
- Modify: `apps/mes/src/views/productionReport/supplementaryFeedingOperation.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/SMTwork.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/SMTgeneral.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/SMTfulfil.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/productionDaily.vue`

**Interfaces:** 同 Task 1。SMTfarm 系列含动态列（按月度天数生成），适用"动态列"规则。

- [ ] **Step 1: 逐文件按规则修改**（同 Task 1 Step 1，含动态列生成代码处）
- [ ] **Step 2: 批内 grep 验证**

Run: `pnpm exec rg -n "field: '[^']*(qty|quantity|num|count|amount|price|weight|rate|total|sum|score|percent)" apps/mes/src/views/productionReport/SMTfarm apps/mes/src/views/productionReport/productRed.vue apps/mes/src/views/productionReport/workOrderParams.vue apps/mes/src/views/productionReport/SMTPlantAdd.vue apps/mes/src/views/productionReport/supplementaryFeedingOperation.vue --glob '*.vue' --glob '!*copy*' -A 4 | rg -v "align: 'right'|formatter|type: 'seq'|Code|No'|Id'|Time|Date|Status|Type" | head -40`
Expected: 无残留命中。

- [ ] **Step 3: `pnpm check:type`** — 无新增错误。
- [ ] **Step 4: 提交**

```bash
git add apps/mes/src/views/productionReport
git commit -m "feat(@vben/mes): 数值列统一右对齐并千分位格式化(批次6)" --no-verify
```

### Task 7: 批次 7 — productionReport/SMTfarm/dailynewspaper A（12 文件）

**Files:**
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/monthlyReportOfCompressor.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/glazeLineDaily.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/totalProductionAndBatchStatistics.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/monthlyPowderReport.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/gasMetersForKilnShutdownInEachFactory.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/dayPFIOReport.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/monthlyPFIOReport.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/energyConsumptionReport.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/energyConsumptionOfPolishingFactory.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/reportonactuallossofkilnglazematerials.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/kilnMonthlyReport.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/bpgPressingDetailTable.vue`

**Interfaces:** 同 Task 1。

- [ ] **Step 1: 逐文件按规则修改**（同 Task 1 Step 1）
- [ ] **Step 2: 批内 grep 验证**

Run: `pnpm exec rg -L -n "align: 'right'" -l apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/monthlyReportOfCompressor.vue apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/glazeLineDaily.vue 2>/dev/null; pnpm exec rg -n "field: '[^']*(qty|quantity|num|count|amount|price|weight|rate|total|sum|score|percent)" apps/mes/src/views/productionReport/SMTfarm/dailynewspaper --glob '*.vue' -A 4 | rg -v "align: 'right'|formatter|type: 'seq'|Code|No'|Id'|Time|Date|Status|Type" | head -40`
Expected: 本批 12 文件无残留命中（后续批次文件命中可忽略）。

- [ ] **Step 3: `pnpm check:type`** — 无新增错误。
- [ ] **Step 4: 提交**

```bash
git add apps/mes/src/views/productionReport/SMTfarm/dailynewspaper
git commit -m "feat(@vben/mes): 数值列统一右对齐并千分位格式化(批次7)" --no-verify
```

### Task 8: 批次 8 — productionReport/SMTfarm/dailynewspaper B（12 文件）

**Files:**
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/brokenSummary.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/monthlyDetailedListOfPowderMaterials.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/kilnDaily.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/materialExceptionApprovalHistory.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/listOfVitrifiedBrickFactories.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/polishingWarehouseDailyReport.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/glazeRoomDailyProductionReport.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/polishingShutdownDailyReport.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/powerConsumptionDetailsOfKilnFactory.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/powderDaily.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/productionSelectionSummaryTable.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/glazeLineMonthlyReport.vue`

**Interfaces:** 同 Task 1。

- [ ] **Step 1: 逐文件按规则修改**（同 Task 1 Step 1）
- [ ] **Step 2: 批内 grep 验证**

Run: `pnpm exec rg -n "field: '[^']*(qty|quantity|num|count|amount|price|weight|rate|total|sum|score|percent)" apps/mes/src/views/productionReport/SMTfarm/dailynewspaper --glob '*.vue' -A 4 | rg -v "align: 'right'|formatter|type: 'seq'|Code|No'|Id'|Time|Date|Status|Type" | head -40`
Expected: 本批 12 文件无残留命中。

- [ ] **Step 3: `pnpm check:type`** — 无新增错误。
- [ ] **Step 4: 提交**

```bash
git add apps/mes/src/views/productionReport/SMTfarm/dailynewspaper
git commit -m "feat(@vben/mes): 数值列统一右对齐并千分位格式化(批次8)" --no-verify
```

### Task 9: 批次 9 — productionReport/SMTfarm/dailynewspaper C + riskManagement（9 文件）

**Files:**
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/polishingQualityDailyReport.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/powderTransfer.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/pressDailyReport.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/prodReportName.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/poliShing.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/polishingProductionDailyReport.vue`
- Modify: `apps/mes/src/views/productionReport/SMTfarm/dailynewspaper/productionOrderScheduledActualReport.vue`
- Modify: `apps/mes/src/views/riskManagement/lecRiskAssessmentCriteria.vue`
- Modify: `apps/mes/src/views/baseInfo/materialBaseManagement/materialsInform.vue`

**Interfaces:** 同 Task 1。

- [ ] **Step 1: 逐文件按规则修改**（同 Task 1 Step 1）
- [ ] **Step 2: 批内 grep 验证**

Run: `pnpm exec rg -n "field: '[^']*(qty|quantity|num|count|amount|price|weight|rate|total|sum|score|percent)" apps/mes/src/views/productionReport/SMTfarm/dailynewspaper apps/mes/src/views/riskManagement apps/mes/src/views/baseInfo/materialBaseManagement --glob '*.vue' -A 4 | rg -v "align: 'right'|formatter|type: 'seq'|Code|No'|Id'|Time|Date|Status|Type" | head -40`
Expected: 无残留命中。

- [ ] **Step 3: `pnpm check:type`** — 无新增错误。
- [ ] **Step 4: 提交**

```bash
git add apps/mes/src/views/productionReport/SMTfarm/dailynewspaper apps/mes/src/views/riskManagement apps/mes/src/views/baseInfo/materialBaseManagement
git commit -m "feat(@vben/mes): 数值列统一右对齐并千分位格式化(批次9)" --no-verify
```

### Task 10: 批次 10 — storeManagement / baseInfo 部分（13 文件）

**Files:**
- Modify: `apps/mes/src/views/storeManagement/materialManagement/storesRequisition.vue`
- Modify: `apps/mes/src/views/storeManagement/materialManagement/materialOutputList.vue`
- Modify: `apps/mes/src/views/storeManagement/materialManagement/materialInventory.vue`
- Modify: `apps/mes/src/views/storeManagement/materialManagement/iqcExamine.vue`
- Modify: `apps/mes/src/views/storeManagement/materialManagement/materialInspectionSlip.vue`
- Modify: `apps/mes/src/views/storeManagement/materialManagement/inQualityInspectio.vue`
- Modify: `apps/mes/src/views/storeManagement/materialManagement/ipcReport.vue`
- Modify: `apps/mes/src/views/storeManagement/materialManagement/materialInputList.vue`
- Modify: `apps/mes/src/views/storeManagement/materialManagement/ioBillManagement.vue`
- Modify: `apps/mes/src/views/storeManagement/materialManagement/materialAllot.vue`
- Modify: `apps/mes/src/views/storeManagement/materialManagement/lineSideWarehouseAllocation.vue`
- Modify: `apps/mes/src/views/storeManagement/labelManagement/materialBatchImport.vue`
- Modify: `apps/mes/src/views/storeManagement/labelManagement/labelDuplication.vue`

**Interfaces:** 同 Task 1。注意 `materialInventory.vue` 有两个 grid（主表 + 明细表），两处 columns 都要处理。

- [ ] **Step 1: 逐文件按规则修改**（同 Task 1 Step 1）
- [ ] **Step 2: 批内 grep 验证**

Run: `pnpm exec rg -n "field: '[^']*(qty|quantity|num|count|amount|price|weight|rate|total|sum|score|percent)" apps/mes/src/views/storeManagement --glob '*.vue' -A 4 | rg -v "align: 'right'|formatter|type: 'seq'|Code|No'|Id'|Time|Date|Status|Type" | head -40`
Expected: 本批文件无残留（warehouseDetails/batchLock/inventoryTaskView 属批次 11）。

- [ ] **Step 3: `pnpm check:type`** — 无新增错误。
- [ ] **Step 4: 提交**

```bash
git add apps/mes/src/views/storeManagement
git commit -m "feat(@vben/mes): 数值列统一右对齐并千分位格式化(批次10)" --no-verify
```

### Task 11: 批次 11 — storeManagement 库存 / BOM / baseInfo 剩余（4 文件）

**Files:**
- Modify: `apps/mes/src/views/storeManagement/inventoryManagement/warehouseDetails.vue`
- Modify: `apps/mes/src/views/storeManagement/inventoryManagement/inventoryMgmt/inventoryTaskView.vue`
- Modify: `apps/mes/src/views/storeManagement/inventoryManagement/batchLock.vue`
- Modify: `apps/mes/src/views/baseInfo/BOMManagement/productBom.vue`

**Interfaces:** 同 Task 1。

- [ ] **Step 1: 逐文件按规则修改**（同 Task 1 Step 1）
- [ ] **Step 2: 批内 grep 验证**

Run: `pnpm exec rg -n "field: '[^']*(qty|quantity|num|count|amount|price|weight|rate|total|sum|score|percent)" apps/mes/src/views/storeManagement/inventoryManagement apps/mes/src/views/baseInfo/BOMManagement --glob '*.vue' -A 4 | rg -v "align: 'right'|formatter|type: 'seq'|Code|No'|Id'|Time|Date|Status|Type" | head -40`
Expected: 无残留命中。

- [ ] **Step 3: `pnpm check:type`** — 无新增错误。
- [ ] **Step 4: 提交**

```bash
git add apps/mes/src/views/storeManagement/inventoryManagement apps/mes/src/views/baseInfo/BOMManagement
git commit -m "feat(@vben/mes): 数值列统一右对齐并千分位格式化(批次11)" --no-verify
```

### Task 12: 批次 12 — util/component 业务组件（43 文件）

**Files:**
- Modify: `apps/mes/src/util/component/applyForWork.vue`
- Modify: `apps/mes/src/util/component/completedWorkOrderDetails/detailsTable.vue`
- Modify: `apps/mes/src/util/component/ipcReport/MaterialSelectDrawer.vue`
- Modify: `apps/mes/src/util/component/inQualityInspectio/QualityJudgeDrawer.vue`
- Modify: `apps/mes/src/util/component/feeding.vue`
- Modify: `apps/mes/src/util/component/equipmentCheckDrawer/MoldArchiveDrawer.vue`
- Modify: `apps/mes/src/util/component/vitrifiedBrickFactory/detailedList.vue`
- Modify: `apps/mes/src/util/component/vitrifiedBrickFactory/batchReport.vue`
- Modify: `apps/mes/src/util/component/materialSelection.vue`
- Modify: `apps/mes/src/util/component/preOperation/workOrderPool.vue`
- Modify: `apps/mes/src/util/component/preOperation/gapMerge.vue`
- Modify: `apps/mes/src/util/component/preOperation/workOrderGapMatching.vue`
- Modify: `apps/mes/src/util/component/preOperation/unmatchedWorkOrderPool.vue`
- Modify: `apps/mes/src/util/component/preOperation/pendingMatchingWorkOrderList.vue`
- Modify: `apps/mes/src/util/component/preOperation/historyMatchingQuery.vue`
- Modify: `apps/mes/src/util/component/labelManagement/MaterialSelectDialog.vue`
- Modify: `apps/mes/src/util/component/labelManagement/LabelFormDialog.vue`
- Modify: `apps/mes/src/util/component/labelManagement/LabelDetailDrawer.vue`
- Modify: `apps/mes/src/util/component/labelManagement/ContractImportDialog.vue`
- Modify: `apps/mes/src/util/component/materialInspectionSlip/QualityJudgeDetail.vue`
- Modify: `apps/mes/src/util/component/materialInspectionSlip/InspectionSlipForm.vue`
- Modify: `apps/mes/src/util/component/storesRequisitionDrawer/ErpDocument.vue`
- Modify: `apps/mes/src/util/component/planManagementDrawer/WorkSheetManage.vue`
- Modify: `apps/mes/src/util/component/planManagementDrawer/WorkSheetGenerateDrawer.vue`
- Modify: `apps/mes/src/util/component/planManagementDrawer/WorkSheetDrawer.vue`
- Modify: `apps/mes/src/util/component/planManagementDrawer/SubPlanSelectModal.vue`
- Modify: `apps/mes/src/util/component/qualityEntering/QualityEnteringDrawer.vue`
- Modify: `apps/mes/src/util/component/lossesInEachSection.vue`
- Modify: `apps/mes/src/util/component/storeManagement/MaterialInventoryDrawer.vue`
- Modify: `apps/mes/src/util/component/qualityCheckSet/standardItem.vue`
- Modify: `apps/mes/src/util/component/qualityCheckSet/qualityCheckDetail.vue`
- Modify: `apps/mes/src/util/component/qualityCheckSet/formQualityCheckItem.vue`
- Modify: `apps/mes/src/util/component/kittingCheck/ThreeDayKitting.vue`
- Modify: `apps/mes/src/util/component/kittingCheck/MonthlyKitting.vue`
- Modify: `apps/mes/src/util/component/kittingCheck/CapacityDetail.vue`
- Modify: `apps/mes/src/util/component/planImport.vue`
- Modify: `apps/mes/src/util/component/reverse.vue`
- Modify: `apps/mes/src/util/component/labelPrint/LabelQueryTab.vue`
- Modify: `apps/mes/src/util/component/repairMaintenance/ScrapRecordDrawer.vue`
- Modify: `apps/mes/src/util/component/summaryTableOfSectionLosses.vue`
- Modify: `apps/mes/src/util/component/subTable.vue`
- Modify: `apps/mes/src/util/component/workstepRecipeManagementMatch/workstepRecipeManagementMatch.vue`
- Modify: `apps/mes/src/util/component/workstepRecipeManagementMatch/operationSettings.vue`

**Interfaces:** 同 Task 1。

- [ ] **Step 1: 逐文件按规则修改**（同 Task 1 Step 1）
- [ ] **Step 2: 批内 grep 验证**

Run: `pnpm exec rg -n "field: '[^']*(qty|quantity|num|count|amount|price|weight|rate|total|sum|score|percent)" apps/mes/src/util/component --glob '*.vue' -A 4 | rg -v "align: 'right'|formatter|type: 'seq'|Code|No'|Id'|Time|Date|Status|Type" | head -60`
Expected: 无残留命中。

- [ ] **Step 3: `pnpm check:type`** — 无新增错误。
- [ ] **Step 4: 提交**

```bash
git add apps/mes/src/util/component
git commit -m "feat(@vben/mes): 数值列统一右对齐并千分位格式化(批次12)" --no-verify
```

### Task 13: 收尾验证

**Files:**
- Verify: 全仓库（只读）

**Interfaces:**
- Consumes: Task 1-12 全部完成
- Produces: 最终验证结论

- [ ] **Step 1: 全量类型检查**

Run: `pnpm check:type`
Expected: 通过（或与改造前基线一致，无新增错误）。

- [ ] **Step 2: 全量残留扫描**

Run: `pnpm exec rg -n "field: '[^']*(qty|quantity|num|count|amount|price|weight|rate|total|sum|score|percent)" apps/mes/src --glob '*.vue' --glob '!*copy*' -A 4 | rg -v "align: 'right'|formatter|type: 'seq'|Code|No'|Id'|Time|Date|Status|Type" | head -60`
Expected: 无残留命中。

- [ ] **Step 3: 抽查复核**

从已改文件中随机抽 5 个，人工核对：数值列对齐正确、黑名单列未被误改、无多余 import。

- [ ] **Step 4: 汇总**

统计实际修改的文件数与列数，向用户汇报（含跳过原因）。
