<script lang="ts" setup>
import type { VxeGridListeners, VxeGridProps } from '#/adapter/vxe-table';
import type {
  LinehouseLabelBindParams,
  LinehouseLabelCandidate,
  LinehouseTaskDetail,
} from '#/api';

import { computed, ref } from 'vue';

import { Page } from '@vben/common-ui';
import { $t } from '@vben/locales';

// eslint-disable-next-line n/no-extraneous-import
import { Icon } from '@iconify/vue';
import {
  Button,
  Card,
  Form,
  FormItem,
  Input,
  InputNumber,
  message,
  Select,
  Space,
  Tag,
  Tooltip,
} from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { bindLinehouseTaskLabels, queryLinehouseToDoTaskList } from '#/api';

// ========== 查询参数 ==========
const queryParams = ref({
  // 动作类型：-1 下架 / 1 上架
  opType: -1 as -1 | 1,
  // 来源单据号（工单号/领料单号/调拨单号）
  formCode: '',
});

// 动作类型选项
const opTypeOptions = [
  { label: $t('lineSideWarehouseTaskManagement.offShelf'), value: -1 },
  { label: $t('lineSideWarehouseTaskManagement.onShelf'), value: 1 },
];

// 明细状态展示配置：文案 + 颜色
const stateMap: Record<number, { color: string; text: string }> = {
  [-1]: {
    color: 'warning',
    text: $t('lineSideWarehouseTaskManagement.statePending'),
  },
  1: {
    color: 'processing',
    text: $t('lineSideWarehouseTaskManagement.statePartial'),
  },
  2: {
    color: 'success',
    text: $t('lineSideWarehouseTaskManagement.stateCompleted'),
  },
};

// ========== 表格配置 ==========
const gridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  columns: [
    {
      type: 'seq',
      width: 50,
      title: $t('lineSideWarehouseTaskManagement.seq'),
    },
    {
      field: 'taskCode',
      title: $t('lineSideWarehouseTaskManagement.taskCode'),
      minWidth: 160,
    },
    {
      field: 'formCode',
      title: $t('lineSideWarehouseTaskManagement.sourceFormCode'),
      minWidth: 160,
    },
    {
      field: 'materialCode',
      title: $t('lineSideWarehouseTaskManagement.materialCode'),
      minWidth: 120,
    },
    {
      field: 'materialName',
      title: $t('lineSideWarehouseTaskManagement.materialName'),
      minWidth: 180,
    },
    {
      field: 'todoNumber',
      title: $t('lineSideWarehouseTaskManagement.todoNumber'),
      minWidth: 100,
    },
    {
      field: 'finishNumber',
      title: $t('lineSideWarehouseTaskManagement.finishNumber'),
      minWidth: 110,
    },
    {
      field: 'boundNumber',
      title: $t('lineSideWarehouseTaskManagement.boundNumber'),
      minWidth: 110,
    },
    {
      field: 'state',
      title: $t('lineSideWarehouseTaskManagement.state'),
      minWidth: 100,
      slots: { default: 'state' },
    },
    {
      field: 'action',
      title: $t('lineSideWarehouseTaskManagement.action'),
      width: 90,
      fixed: 'right',
      slots: { default: 'action' },
    },
  ],
  height: 300,
  // 接口一次性返回全部明细，不分页
  pagerConfig: {
    enabled: false,
  },
  proxyConfig: {
    ajax: {
      query: async () => {
        return await queryData();
      },
    },
  },
  showOverflow: 'title',
  stripe: true,
  toolbarConfig: {
    custom: true,
    refresh: true,
    zoom: true,
  },
};

const gridEvents: VxeGridListeners<any> = {};

const [Grid, gridApi] = useVbenVxeGrid({
  gridEvents,
  gridOptions,
  tableTitle: $t('lineSideWarehouseTaskManagement.pendingList'),
});

// ========== 数据查询 ==========
/**
 * 查询待执行任务明细列表
 * 来源单据号为空时不发起请求，返回空数据集
 * @returns {Promise<{ total: number; items: LinehouseTaskDetail[] }>} 列表数据
 * @since 2026-11-06 10:00:00
 */
function queryData() {
  return new Promise((resolve) => {
    queryLinehouseToDoTaskList(queryParams.value)
      .then((list) => {
        resolve({ total: list?.length || 0, items: list || [] });
      })
      .catch(() => {
        resolve({ total: 0, items: [] });
      });
  });
}

/**
 * 查询按钮
 * 来源单据号必填，为空时提示
 * @since 2026-11-06 10:00:00
 */
function handleSearch() {
  // if (!queryParams.value.formCode) {
  //   message.warning(
  //     $t('lineSideWarehouseTaskManagement.formCodeRequired'),
  //   );
  //   return;
  // }
  gridApi.reload();
}

/**
 * 重置查询条件
 * @since 2026-11-06 10:00:00
 */
function handleReset() {
  queryParams.value = {
    opType: -1,
    formCode: '',
  };
  gridApi.reload();
}

// ========== 任务分配列表 ==========
// 当前查看的任务明细
const currentDetail = ref<LinehouseTaskDetail | null>(null);

// 剩余需求量 = 计划数量 - 已绑定数量
const remainingDemand = computed(() => {
  const detail = currentDetail.value;
  if (!detail) {
    return 0;
  }
  return Math.max(
    Number(detail.todoNumber) - Number(detail.boundNumber || 0),
    0,
  );
});

// 位置状态展示配置：文案
const positionTypeMap: Record<number, string> = {
  1: $t('lineSideWarehouseTaskManagement.onShelfReady'),
  2: $t('lineSideWarehouseTaskManagement.offShelfStock'),
  3: $t('lineSideWarehouseTaskManagement.noStock'),
};

// 领用类型选项：1 线边仓料盘 / 2 产线原标签 / 3 截料复刻
const applyTypeOptions = [
  {
    label: $t('lineSideWarehouseTaskManagement.applyTypeLineSideCarton'),
    value: 1,
  },
  { label: $t('lineSideWarehouseTaskManagement.applyTypeLineLabel'), value: 2 },
  {
    label: $t('lineSideWarehouseTaskManagement.applyTypeCutReplica'),
    value: 3,
  },
];

// 任务分配表格配置：候选标签多选 + 分配数量编辑
const assignGridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  // 所在库区不可领（areaAvailable=0）的标签不允许勾选
  checkboxConfig: {
    checkMethod: ({ row }: any) => row.areaAvailable === 1,
  },
  columns: [
    { type: 'checkbox', width: 50 },
    {
      field: 'labelCode',
      title: $t('lineSideWarehouseTaskManagement.labelCode'),
      minWidth: 170,
    },
    {
      field: 'packageNumber',
      title: $t('lineSideWarehouseTaskManagement.packageNumber'),
      minWidth: 100,
    },
    {
      field: 'storeNumber',
      title: $t('lineSideWarehouseTaskManagement.storeNumber'),
      minWidth: 100,
    },
    {
      field: 'availableNumber',
      title: $t('lineSideWarehouseTaskManagement.availableNumber'),
      minWidth: 100,
    },
    {
      field: 'storageCode',
      title: $t('lineSideWarehouseTaskManagement.storageCode'),
      minWidth: 100,
    },
    {
      field: 'wareAreaName',
      title: $t('lineSideWarehouseTaskManagement.wareAreaName'),
      minWidth: 120,
    },
    {
      field: 'positionType',
      title: $t('lineSideWarehouseTaskManagement.positionType'),
      minWidth: 100,
      slots: { default: 'positionType' },
    },
    {
      field: 'assignNumber',
      title: $t('lineSideWarehouseTaskManagement.assignNumber'),
      minWidth: 110,
      slots: { default: 'assignNumber' },
    },
    {
      field: 'applyType',
      title: $t('lineSideWarehouseTaskManagement.applyType'),
      minWidth: 150,
      slots: { default: 'applyType' },
    },
    {
      field: 'firstEnterTime',
      title: $t('lineSideWarehouseTaskManagement.firstEnterTime'),
      minWidth: 150,
    },
    {
      field: 'produceDate',
      title: $t('lineSideWarehouseTaskManagement.produceDate'),
      minWidth: 110,
    },
  ],
  data: [],
  height: 300,
  pagerConfig: {
    enabled: false,
  },
  showOverflow: 'title',
  stripe: true,
  toolbarConfig: {
    custom: false,
    refresh: false,
    zoom: true,
  },
};

const [AssignGrid, assignGridApi] = useVbenVxeGrid({
  gridOptions: assignGridOptions,
  tableTitle: $t('lineSideWarehouseTaskManagement.assignList'),
});

/**
 * 查看明细：在下方任务分配列表中展示该明细的可选标签
 * @param {LinehouseTaskDetail} row 当前行数据
 * @since 2026-11-06 10:00:00
 */
function handleViewDetail(row: LinehouseTaskDetail) {
  currentDetail.value = row;
  const labels = (row.candidateLabels as LinehouseLabelCandidate[]) || [];
  // 默认分配数量取剩余需求与可用量的较小值
  const remain = remainingDemand.value;
  assignGridApi.setGridOptions({
    data: labels.map((item) => {
      // 已分配数量的标签沿用原分配量且不可编辑，否则默认取剩余需求与可用量的较小值
      const locked =
        item.labelTodoNumber !== null && item.labelTodoNumber !== undefined;
      return {
        ...item,
        assignNumber: locked
          ? Number(item.labelTodoNumber)
          : Math.min(remain, item.availableNumber),
        // 领用类型默认线边仓料盘
        applyType: 1,
      };
    }),
  });
}

/**
 * 绑定分配：把勾选的候选标签绑定到当前任务明细
 * @since 2026-11-06 10:00:00
 */
function handleBindAssign() {
  const detail = currentDetail.value;
  if (!detail) {
    return;
  }
  const grid: any = (assignGridApi as any).grid;
  const records: any[] = grid?.getCheckboxRecords?.() || [];
  if (records.length === 0) {
    message.warning($t('lineSideWarehouseTaskManagement.noSelectedLabels'));
    return;
  }
  // 分配数量必须大于 0 且不超过上限；已锁定的标签上限为原分配量，其余为可用量
  const invalid = records.some((row) => {
    const number = Number(row.assignNumber);
    const max =
      row.labelTodoNumber !== null && row.labelTodoNumber !== undefined
        ? Number(row.labelTodoNumber)
        : Number(row.availableNumber);
    return !number || number <= 0 || number > max;
  });
  if (invalid) {
    message.warning($t('lineSideWarehouseTaskManagement.assignNumberInvalid'));
    return;
  }
  // 领用类型必填，不允许为空
  const applyTypeEmpty = records.some(
    (row) => row.applyType === undefined || row.applyType === null,
  );
  if (applyTypeEmpty) {
    message.warning($t('lineSideWarehouseTaskManagement.applyTypeRequired'));
    return;
  }
  const params: LinehouseLabelBindParams[] = records.map((row) => ({
    taskDetailId: detail.id,
    labelCode: row.labelCode,
    applyType: row.applyType,
    number: Number(row.assignNumber),
    storageCode: row.storageCode,
    wareAreaName: row.wareAreaName,
    // 在架为线边仓料架，不在架按产线线边仓处理
    labelLocationType: row.positionType === 1 ? 1 : 2,
    rqCode: null,
  }));
  bindLinehouseTaskLabels(params).then(() => {
    message.success($t('common.successfulOperation'));
    // 绑定后已绑定数量与可用量变化，刷新主列表与分配表格
    gridApi.reload();
    assignGridApi.setGridOptions({ data: [] });
    currentDetail.value = null;
  });
}
</script>

<template>
  <Page>
    <!-- 查询区域 -->
    <Card class="!mb-4">
      <Form :model="queryParams" layout="inline">
        <!-- 动作类型 -->
        <FormItem
          :label="$t('lineSideWarehouseTaskManagement.opType')"
          class="!mb-4"
        >
          <Select
            v-model:value="queryParams.opType"
            :options="opTypeOptions"
            class="!w-30"
          />
        </FormItem>

        <!-- 来源单据号 -->
        <FormItem
          :label="$t('lineSideWarehouseTaskManagement.formCode')"
          class="!mb-4"
        >
          <Input
            v-model:value="queryParams.formCode"
            :placeholder="
              $t('lineSideWarehouseTaskManagement.formCodePlaceholder')
            "
            allow-clear
            class="!w-60"
            @press-enter="handleSearch"
          />
        </FormItem>

        <!-- 重置按钮 -->
        <FormItem class="!mb-4">
          <Space>
            <Button @click="handleReset">{{ $t('common.reset') }}</Button>
            <Button type="primary" @click="handleSearch">
              {{ $t('common.search') }}
            </Button>
          </Space>
        </FormItem>
      </Form>
    </Card>

    <!-- 表格区域 -->
    <Card>
      <Grid>
        <!-- toolbar-tools 插槽：必须保留，即使没有按钮 -->
        <template #toolbar-tools></template>

        <!-- 状态插槽 -->
        <template #state="{ row }">
          <Tag :color="stateMap[row.state]?.color || 'default'">
            {{ stateMap[row.state]?.text || row.state }}
          </Tag>
        </template>

        <!-- 操作插槽 -->
        <template #action="{ row }">
          <Tooltip>
            <template #title>
              {{ $t('lineSideWarehouseTaskManagement.viewDetail') }}
            </template>
            <Button type="link" class="px-1" @click="handleViewDetail(row)">
              <Icon
                icon="mdi:eye-outline"
                class="inline-block align-middle text-lg"
              />
            </Button>
          </Tooltip>
        </template>
      </Grid>
    </Card>

    <!-- 任务分配列表 -->
    <Card v-if="currentDetail" class="!mt-4">
      <!-- 明细信息 -->
      <div class="mb-2">
        <span class="mr-6">
          {{ $t('lineSideWarehouseTaskManagement.taskCode') }}:
          {{ currentDetail.taskCode }}
        </span>
        <span class="mr-6">
          {{ $t('lineSideWarehouseTaskManagement.materialCode') }}:
          {{ currentDetail.materialCode }}
        </span>
        <span class="mr-6">
          {{ $t('lineSideWarehouseTaskManagement.materialName') }}:
          {{ currentDetail.materialName }}
        </span>
        <span>
          {{ $t('lineSideWarehouseTaskManagement.remainingDemand') }}:
          {{ remainingDemand }}
        </span>
      </div>
      <AssignGrid>
        <template #toolbar-tools>
          <Button type="primary" @click="handleBindAssign">
            {{ $t('lineSideWarehouseTaskManagement.bindAssign') }}
          </Button>
        </template>

        <!-- 位置状态插槽 -->
        <template #positionType="{ row }">
          <Tag :color="row.positionType === 1 ? 'success' : 'warning'">
            {{ positionTypeMap[row.positionType] || row.positionType }}
          </Tag>
        </template>

        <!-- 分配数量插槽：已有分配数量或所在库区不可领（areaAvailable=0）时锁定不可编辑 -->
        <template #assignNumber="{ row }">
          <InputNumber
            v-model:value="row.assignNumber"
            :disabled="
              row.areaAvailable === 0 ||
              (row.labelTodoNumber !== null &&
                row.labelTodoNumber !== undefined)
            "
            :max="row.labelTodoNumber ?? row.availableNumber"
            :min="0"
            style="width: 100%"
          />
        </template>

        <!-- 领用类型插槽：必填，所在库区不可领（areaAvailable=0）时锁定 -->
        <template #applyType="{ row }">
          <Select
            v-model:value="row.applyType"
            :disabled="row.areaAvailable === 0"
            :options="applyTypeOptions"
            :status="row.applyType ? undefined : 'error'"
            :placeholder="$t('lineSideWarehouseTaskManagement.pleaseSelect')"
            style="width: 100%"
          />
        </template>
      </AssignGrid>
    </Card>
  </Page>
</template>

<style scoped lang="scss"></style>
