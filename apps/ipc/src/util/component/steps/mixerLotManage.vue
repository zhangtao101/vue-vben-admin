<script setup lang="ts">
import type { VxeGridProps } from '#/adapter/vxe-table';
import type { EquipSelectItem } from '#/api';

import { computed, onUnmounted, ref, watch } from 'vue';

// eslint-disable-next-line n/no-extraneous-import
import { Icon } from '@iconify/vue';
import {
  Button,
  Card,
  Checkbox,
  DatePicker,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Space,
  Switch,
  Tag,
} from 'ant-design-vue';
import dayjs from 'dayjs';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import {
  addBatch,
  addCreate,
  addLot,
  autoStartWorkSheet,
  deleteLot,
  deleteLotBatch,
  getProcessCode,
  selectByWorkSheetId,
  selectWeekWorkSheet,
  updateStae,
} from '#/api';
import { $t } from '#/locales';
import { formatThousands } from '#/util/index.js';
import useWebSocket from '#/util/websocket-util';

import EquipmentSelectDrawer from '../drawers/EquipmentSelectDrawer.vue';

/**
 * 工序步骤组件标准入参（与作业平台其它 steps 组件保持一致）
 */
const props = defineProps({
  functionId: { type: Number, default: 0 },
  workstationCode: { type: String, default: '' },
  /** 工序（搅拌机为 6，混合水为 1），由外部传入 */
  processType: { type: Number, default: 6 },
  /** 工序编号，由外部传入 */
  processCode: { type: String, default: '' },
});

/** 查询条件：指示日期默认为当前日期 */
const queryParams = ref<any>({
  lineName: '',
  planDateStart: dayjs().format('YYYY-MM-DD'),
});

/** 查询搅拌机工单列表 */
function queryWorkSheetList({ page }: any) {
  return selectWeekWorkSheet({
    lineName: queryParams.value.lineName,
    processType: props.processType,
    planDateStart: queryParams.value.planDateStart,
    page: page.currentPage,
    pageSize: page.pageSize,
  }).then((res: any) => ({ total: res.total, items: res.list }));
}

/** 搅拌机工单列表 */
const gridOptions: VxeGridProps<any> = {
  rowClassName: 'ipc-grid-row',
  headerRowClassName: 'ipc-grid-header-row',
  align: 'center',
  border: true,
  columns: [
    { type: 'radio', width: 50, title: '' },
    {
      field: 'planDateStart',
      title: $t('mixerLotManage.planDateStart'),
      minWidth: 120,
    },
    {
      field: 'workSheetCode',
      title: $t('mixerLotManage.workSheetCode'),
      minWidth: 170,
    },
    {
      field: 'productCode',
      title: $t('mixerLotManage.productCode'),
      minWidth: 110,
    },
    {
      field: 'productName',
      title: $t('mixerLotManage.productName'),
      minWidth: 130,
    },
    { field: 'lineName', title: $t('mixerLotManage.lineName'), minWidth: 110 },
    { field: 'priority', title: $t('mixerLotManage.priority'), minWidth: 80 },
    {
      field: 'indicateBatch',
      title: $t('mixerLotManage.indicateBatch'),
      minWidth: 100,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'produceBatch',
      title: $t('mixerLotManage.produceBatch'),
      minWidth: 100,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'remainBatch',
      title: $t('mixerLotManage.remainBatch'),
      minWidth: 100,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    { field: 'unit', title: $t('mixerLotManage.unit'), minWidth: 80 },
  ],
  height: 300,
  stripe: true,
  radioConfig: { trigger: 'row', highlight: true },
  pagerConfig: { enabled: true, pageSize: 20 },
  proxyConfig: {
    ajax: {
      query: queryWorkSheetList,
    },
  },
  toolbarConfig: { custom: false, refresh: false, zoom: false },
};

const gridEvents: any = {
  radioChange: ({ row }: any) => {
    selectedWorkSheet.value = row;
    // 缓存当前工单的子产线代码，供设备选择抽屉过滤设备
    subLineCodeVal.value = row?.lineCode ?? '';
    // 切换选中工单时，重新查询下方批次列表
    refreshBatchGrid(false);
  },
};

const [Grid, gridApi] = useVbenVxeGrid({ gridEvents, gridOptions });

const selectedWorkSheet = ref<any>(null);

function handleQuery() {
  gridApi.reload();
}

function handleReset() {
  // 重置后指示日期回到当前日期
  queryParams.value = {
    lineName: '',
    planDateStart: dayjs().format('YYYY-MM-DD'),
  };
  gridApi.reload();
}
// endregion

// region 中间：生成 / 批量生成
const batchQty = ref<number>(props.processType === 1 ? 20 : 1);

/** 设备编号（工序 2 混合 MIX 时展示并随生成接口提交） */
const equipCodeInput = ref<string>('');

/** 设备选择抽屉 ref */
const equipmentDrawerRef = ref();

/** 已选设备列表（用于打开抽屉时恢复选中状态） */
const selectedEquipments = ref<EquipSelectItem[]>([]);

/** 子产线代码：打开设备选择抽屉时作为设备查询条件 */
const subLineCodeVal = ref<string>('');

/**
 * 打开设备选择抽屉，传入当前工单的子产线代码用于过滤设备。
 * @since 2026-08-31
 */
function handleOpenEquipSelect() {
  equipmentDrawerRef.value.open(
    selectedEquipments.value,
    true,
    1,
    subLineCodeVal.value,
  );
}

/**
 * 设备选择回调：将选中的设备编号回填到输入框。
 * @param rows 抽屉中选中的设备列表
 * @since 2026-08-31
 */
function handleEquipSelect(rows: EquipSelectItem[]) {
  selectedEquipments.value = rows || [];
  if (rows && rows.length > 0) {
    equipCodeInput.value = rows[0]?.equipmentCode || '';
  }
}

/** 生成单个批次 */
function handleGenerate() {
  const ws = selectedWorkSheet.value;
  if (!ws) {
    message.warning($t('mixerLotManage.plsSelectWorkSheet'));
    return;
  }
  const payload: any = { id: ws.id, batch: batchQty.value };
  if (props.processType === 2) {
    if (!equipCodeInput.value) {
      message.warning($t('mixerLotManage.plsSelectEquip'));
      return;
    }
    payload.equipCode = equipCodeInput.value;
  }
  addLot(payload)
    .then(() => {
      refreshBatchGrid();
      gridApi.reload();
      message.success($t('mixerLotManage.generated'));
    })
    .catch(() => {
      message.error($t('mixerLotManage.generateFailed'));
    });
}

/** 批量生成批次 */
function handleBatchGenerate() {
  const ws = selectedWorkSheet.value;
  if (!ws) {
    message.warning($t('mixerLotManage.plsSelectWorkSheet'));
    return;
  }
  if (!batchQty.value || batchQty.value < 1) {
    message.warning($t('mixerLotManage.plsInputBatch'));
    return;
  }
  addBatch({ id: ws.id, batch: batchQty.value })
    .then(() => {
      refreshBatchGrid();
      gridApi.reload();
      message.success($t('mixerLotManage.generated'));
    })
    .catch(() => {
      message.error($t('mixerLotManage.generateFailed'));
    });
}

/** 追加创建批次（仅混合水工序 processType === 1 时展示） */
function handleAppendCreate() {
  const ws = selectedWorkSheet.value;
  if (!ws) {
    message.warning($t('mixerLotManage.plsSelectWorkSheet'));
    return;
  }
  if (!batchQty.value || batchQty.value < 1) {
    message.warning($t('mixerLotManage.plsInputBatch'));
    return;
  }
  addCreate({ id: ws.id, batch: batchQty.value })
    .then(() => {
      refreshBatchGrid();
      gridApi.reload();
      message.success($t('mixerLotManage.generated'));
    })
    .catch(() => {
      message.error($t('mixerLotManage.generateFailed'));
    });
}
// endregion

// region 下方：批次列表
/** 状态格式化：1生成 2进行中 3完成 */
function formatState(cellValue: number) {
  const stateMap: Record<number, string> = {
    1: $t('mixerLotManage.stateGenerated'),
    2: $t('mixerLotManage.stateProcessing'),
    3: $t('mixerLotManage.stateCompleted'),
  };
  return stateMap[cellValue] ?? '-';
}

/** 状态颜色映射：1生成 2进行中 3完成 */
const stateColorMap: Record<number, string> = {
  1: 'processing',
  2: 'warning',
  3: 'success',
};

/** 自动模式开关（仅混合 MIX 工序 processType === 2 展示） */
const autoMode = ref(false);

/**
 * 加载当前工序状态：调用 getProcessCode，返回 1 时自动模式默认选中
 * 自动模式仅用于混合 MIX 工序（processType === 2），其他工序直接关闭
 * @returns {void} 无返回值，接口失败时保持默认关闭。
 * @throws 不主动抛出异常。
 * @since 2026-11-05 00:00:00
 */
function loadProcessState() {
  if (props.processType !== 2) {
    autoMode.value = false;
    return;
  }
  getProcessCode(props.processType)
    .then((res: any) => {
      autoMode.value = String(res) === '1';
    })
    .catch(() => {
      autoMode.value = false;
    });
}

/** 查询选中工单的批次 LOT 列表 */
function queryBatchList() {
  selectedBatchRecords.value = [];
  const ws = selectedWorkSheet.value;
  if (!ws?.id) {
    return Promise.resolve({ total: 0, items: [] });
  }
  return selectByWorkSheetId(ws.id).then((res: any) => {
    const list = Array.isArray(res) ? res : [];
    return { total: list.length, items: list };
  });
}

/** 批次列表列定义：搅拌机 processType === 6 与混合水 processType === 1 字段不同 */
function getBatchColumns(): any {
  if (props.processType === 1) {
    return [
      { type: 'radio', width: 50, title: '' },
      { field: 'lotCode', title: $t('mixerLotManage.lotCode'), minWidth: 120 },
      {
        field: 'productCode',
        title: $t('mixerLotManage.productCode'),
        minWidth: 110,
      },
      {
        field: 'productName',
        title: $t('mixerLotManage.productName'),
        minWidth: 130,
      },
      {
        field: 'batch',
        title: $t('mixerLotManage.batch'),
        minWidth: 90,
        align: 'right',
        headerAlign: 'center',
        formatter: ({ cellValue }: any) => formatThousands(cellValue),
      },
      { field: 'unit', title: $t('mixerLotManage.unit'), minWidth: 80 },
      {
        field: 'isTransfer',
        title: $t('mixerLotManage.isTransfer'),
        minWidth: 100,
        slots: { default: 'isTransfer' },
      },
      {
        field: 'fullUse',
        title: $t('mixerLotManage.trayIssued'),
        minWidth: 140,
        slots: { default: 'fullUse' },
      },
      {
        field: 'state',
        title: $t('mixerLotManage.state'),
        minWidth: 100,
        slots: { default: 'state' },
      },
    ];
  }
  // 混合 MIX 工序：仅展示 批次LOT/每批面饼数/批次数/开始时间/结束时间
  if (props.processType === 2) {
    return [
      { type: 'radio', width: 50, title: '' },
      { field: 'lotCode', title: $t('mixerLotManage.lotCode'), minWidth: 120 },
      {
        field: 'weight',
        title: $t('mixerLotManage.batchWeight'),
        minWidth: 110,
        align: 'right',
        headerAlign: 'center',
        formatter: ({ cellValue }: any) => formatThousands(cellValue),
      },
      {
        field: 'batch',
        title: $t('mixerLotManage.batch'),
        minWidth: 90,
        align: 'right',
        headerAlign: 'center',
        formatter: ({ cellValue }: any) => formatThousands(cellValue),
      },
      {
        field: 'startTime',
        title: $t('mixerLotManage.startTime'),
        minWidth: 140,
      },
      {
        field: 'endTime',
        title: $t('mixerLotManage.endTime'),
        minWidth: 140,
      },
    ];
  }
  return [
    { type: 'radio', width: 50, title: '' },
    { type: 'seq', width: 50, title: '#' },
    { field: 'lotCode', title: $t('mixerLotManage.lotCode'), minWidth: 120 },
    {
      field: 'productCode',
      title: $t('mixerLotManage.productCode'),
      minWidth: 110,
    },
    {
      field: 'productName',
      title: $t('mixerLotManage.productName'),
      minWidth: 130,
    },
    {
      field: 'fullUse',
      title: $t('mixerLotManage.fullUse'),
      minWidth: 140,
      slots: { default: 'fullUse' },
    },
    {
      field: 'looseUse',
      title: $t('mixerLotManage.looseUse'),
      minWidth: 140,
      slots: { default: 'looseUse' },
    },
    {
      field: 'state',
      title: $t('mixerLotManage.state'),
      minWidth: 100,
      slots: { default: 'state' },
    },
    {
      field: 'weight',
      title: $t('mixerLotManage.weight'),
      minWidth: 100,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    { field: 'unit', title: $t('mixerLotManage.unit'), minWidth: 80 },
    {
      field: 'batch',
      title: $t('mixerLotManage.batch'),
      minWidth: 90,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
  ];
}

const gridOptions2: VxeGridProps<any> = {
  rowClassName: 'ipc-grid-row',
  headerRowClassName: 'ipc-grid-header-row',
  align: 'center',
  border: true,
  columns: getBatchColumns(),
  height: 250,
  stripe: true,
  radioConfig: { trigger: 'row', highlight: true },
  pagerConfig: { enabled: false, pageSize: 20 },
  toolbarConfig: { custom: false, refresh: false, zoom: false },
  proxyConfig: {
    ajax: {
      query: queryBatchList,
    },
  },
};

/** 批次列表勾选的记录 */
const selectedBatchRecords = ref<any[]>([]);

const gridEvents2: any = {
  // 批次列表为单选，仅保留当前选中行
  radioChange: ({ row }: any) => {
    selectedBatchRecords.value = row ? [row] : [];
  },
};

/** 当前选中批次行的 workState */
const selectedBatchWorkState = computed(() =>
  Number(selectedBatchRecords.value[0]?.workState),
);

/** 开始按钮禁用：未选中行、自动模式开启，或当前行处于「进行中」（workState === 2）或「已完成」（workState === 3） */
const startDisabled = computed(
  () =>
    selectedBatchRecords.value.length === 0 ||
    autoMode.value ||
    selectedBatchWorkState.value === 2 ||
    selectedBatchWorkState.value === 3,
);

/** 结束按钮禁用：未选中行、自动模式开启，或当前行不处于「进行中」（workState !== 2） */
const finishDisabled = computed(
  () =>
    selectedBatchRecords.value.length === 0 ||
    autoMode.value ||
    selectedBatchWorkState.value !== 2,
);

const [Grid2, gridApi2] = useVbenVxeGrid({
  gridEvents: gridEvents2,
  gridOptions: gridOptions2,
});

/** 工序类型变化时，切换批次列表的列字段 */
watch(
  () => props.processType,
  () => {
    gridApi2.setGridOptions({ columns: getBatchColumns() });
    // 首次加载及工序切换时查询工序状态，返回 1 时自动模式默认选中
    loadProcessState();
  },
  { immediate: true },
);

/** 开始：二次确认后将勾选的批次更新为进行中状态 */
function handleBatchStart() {
  const records = selectedBatchRecords.value;
  if (records.length === 0) {
    message.warning($t('mixerLotManage.plsSelectBatch'));
    return;
  }
  // workState 为 2（进行中）或 3（已完成）的批次不能开始
  if (records.some((record: any) => Number(record.workState) === 2)) {
    message.warning($t('mixerLotManage.alreadyStarted'));
    return;
  }
  if (records.some((record: any) => Number(record.workState) === 3)) {
    message.warning($t('mixerLotManage.alreadyEnded'));
    return;
  }
  Modal.confirm({
    title: $t('mixerLotManage.startConfirmTitle'),
    content: $t('mixerLotManage.startConfirmContent'),
    okText: $t('common.confirm'),
    cancelText: $t('common.cancel'),
    onOk: () =>
      updateStae(
        records.map((record: any) => record.id),
        2,
        props.processType,
      )
        .then(() => {
          message.success($t('mixerLotManage.startSuccess'));
          refreshBatchGrid();
        })
        .catch(() => {
          message.error($t('mixerLotManage.startFailed'));
        }),
  });
}

/** 结束：二次确认后将勾选的批次更新为完成状态（仅混合 MIX 工序 processType === 2） */
function handleBatchFinish() {
  const records = selectedBatchRecords.value;
  if (records.length === 0) {
    message.warning($t('mixerLotManage.plsSelectBatch'));
    return;
  }
  // 仅 workState 为 2（进行中）的批次允许结束
  if (records.some((record: any) => Number(record.workState) !== 2)) {
    message.warning($t('mixerLotManage.endOnlyWorking'));
    return;
  }
  Modal.confirm({
    title: $t('mixerLotManage.finishConfirmTitle'),
    content: $t('mixerLotManage.finishConfirmContent'),
    okText: $t('common.confirm'),
    cancelText: $t('common.cancel'),
    onOk: () =>
      updateStae(
        records.map((record: any) => record.id),
        3,
        props.processType,
      )
        .then(() => {
          message.success($t('mixerLotManage.finishSuccess'));
          refreshBatchGrid();
        })
        .catch(() => {
          message.error($t('mixerLotManage.finishFailed'));
        }),
  });
}

/** 删除：仅允许删除「生成」（state === 1）状态的批次 */
function handleBatchDelete() {
  const records = selectedBatchRecords.value;
  if (records.length === 0) {
    message.warning($t('mixerLotManage.plsSelectBatch'));
    return;
  }
  // 仅状态为「生成」（state === 1）的批次允许删除
  if (records.some((record: any) => Number(record.state) !== 1)) {
    message.warning($t('mixerLotManage.deleteOnlyGenerated'));
    return;
  }
  Modal.confirm({
    title: $t('mixerLotManage.deleteConfirmTitle'),
    content: $t('mixerLotManage.deleteConfirmContent'),
    okText: $t('common.confirm'),
    cancelText: $t('common.cancel'),
    onOk: () =>
      deleteLot([records[0].id])
        .then(() => {
          message.success($t('mixerLotManage.deleteSuccess'));
          refreshBatchGrid();
        })
        .catch(() => {
          message.error($t('mixerLotManage.deleteFailed'));
        }),
  });
}

/** 混合水工序（processType === 1）：删除勾选的批次（排产队列） */
function handlePlanQueueDelete() {
  const records = selectedBatchRecords.value;
  if (records.length === 0) {
    message.warning($t('mixerLotManage.plsSelectBatch'));
    return;
  }
  // 仅状态为「生成」（state === 1）的批次允许删除
  if (records.some((record: any) => Number(record.state) !== 1)) {
    message.warning($t('mixerLotManage.deleteOnlyGenerated'));
    return;
  }
  Modal.confirm({
    title: $t('mixerLotManage.deleteConfirmTitle'),
    content: $t('mixerLotManage.deleteConfirmContent'),
    okText: $t('common.confirm'),
    cancelText: $t('common.cancel'),
    onOk: () =>
      deleteLotBatch([records[0].id])
        .then(() => {
          message.success($t('mixerLotManage.deleteSuccess'));
          refreshBatchGrid();
        })
        .catch(() => {
          message.error($t('mixerLotManage.deleteFailed'));
        }),
  });
}

/** 刷新批次列表（重新调用接口查询） */
function refreshBatchGrid(isload = true) {
  gridApi2.reload();
  if (isload) {
    gridApi.reload();
  }
}

// region websocket
/**
 * 初始化 WebSocket 连接（type=9），并传入消息处理函数。
 */
const { close: websocketClose } = useWebSocket(readMessage, {
  type: props.processType === 1 ? 8 : 9,
});

/**
 * 处理 WebSocket 接收到的消息
 * 当接收到消息时，调用 refreshBatchGrid 重新加载工单与批次列表数据
 */
function readMessage() {
  refreshBatchGrid();
}

onUnmounted(() => {
  // 组件卸载时主动关闭 WebSocket 连接
  websocketClose();
});
// endregion

/** 自动模式开关：开启下发状态 1，关闭下发状态 0 */
function handleAutoModeChange(checked: boolean) {
  // const ws = selectedWorkSheet.value;
  // if (!ws?.id) {
  //   message.warning($t('mixerLotManage.plsSelectWorkSheetForAuto'));
  //   autoMode.value = false;
  //   return;
  // }
  // id: ws.id,
  autoStartWorkSheet({
    state: checked ? 1 : 0,
    processType: props.processType,
    equipCode: '',
  })
    .then(() => {
      message.success(
        checked
          ? $t('mixerLotManage.startSuccess')
          : $t('mixerLotManage.autoModeCloseSuccess'),
      );
      refreshBatchGrid();
      gridApi.reload();
      // 下发成功后重新查询工序状态，确认自动模式当前实际状态
      loadProcessState();
    })
    .catch(() => {
      // message.error($t('mixerLotManage.startFailed'));
      autoMode.value = !checked;
    });
}
// endregion
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- 顶部：查询条件 -->
    <Card :body-style="{ padding: '4px' }">
      <Form layout="inline" class="mb-3 flex-wrap items-end gap-2">
        <Form.Item :label="$t('mixerLotManage.lineName')">
          <Input
            v-model:value="queryParams.lineName"
            :placeholder="$t('mixerLotManage.lineNamePlaceholder')"
            allow-clear
          />
        </Form.Item>
        <Form.Item :label="$t('mixerLotManage.planDateStart')">
          <DatePicker
            v-model:value="queryParams.planDateStart"
            value-format="YYYY-MM-DD"
            :placeholder="$t('mixerLotManage.datePlaceholder')"
          />
        </Form.Item>
        <Form.Item>
          <Space>
            <Button type="primary" @click="handleQuery">
              {{ $t('common.query') }}
            </Button>
            <Button @click="handleReset">
              {{ $t('common.reset') }}
            </Button>
          </Space>
        </Form.Item>
      </Form>
    </Card>

    <!-- 中间：搅拌机工单列表 -->
    <Card :body-style="{ padding: '4px' }">
      <Grid>
        <!-- <template #toolbar-tools></template> -->
      </Grid>
    </Card>

    <!-- 中间：批次数量输入 + 生成按钮 -->
    <div
      class="flex items-center justify-between rounded-lg border border-border bg-card p-3 shadow-sm"
    >
      <div class="flex items-center gap-2">
        <span class="font-medium">{{ $t('mixerLotManage.batchPerTime') }}</span>
        <InputNumber v-model:value="batchQty" :min="1" :max="9999" />
        <template v-if="processType === 2">
          <span class="font-medium">{{ $t('mixerLotManage.equipCode') }}</span>
          <Input
            v-model:value="equipCodeInput"
            :placeholder="$t('mixerLotManage.equipCodePlaceholder')"
            disabled
            style="width: 160px"
          />
          <Button @click="handleOpenEquipSelect">
            <Icon
              icon="mdi:format-list-bulleted"
              class="inline-block align-middle"
            />
            {{ $t('mixerLotManage.selectEquip') }}
          </Button>
        </template>
      </div>
      <Space>
        <Button v-if="processType === 1" @click="handleAppendCreate">
          {{ $t('mixerLotManage.appendCreate') }}
        </Button>
        <Button v-if="processType !== 2" @click="handleBatchGenerate">
          {{ $t('mixerLotManage.batchGenerate') }}
        </Button>
        <Button type="primary" @click="handleGenerate">
          {{ $t('mixerLotManage.generate') }}
        </Button>
      </Space>
    </div>

    <!-- 下方：批次列表（按选中的工单实时查询） -->
    <Card :body-style="{ padding: '4px' }">
      <Grid2>
        <template #state="{ row }">
          <Tag :color="stateColorMap[row.state] || 'default'">
            {{ formatState(row.state) }}
          </Tag>
        </template>
        <template #fullUse="{ row }">
          <Checkbox :checked="row.fullUse === 1" disabled />
        </template>
        <template #looseUse="{ row }">
          <Checkbox :checked="row.looseUse === 1" disabled />
        </template>
        <template #isTransfer="{ row }">
          <Checkbox :checked="row.isTransfer === 1" disabled />
        </template>
      </Grid2>
      <!-- 表格下方：左侧自动模式（仅混合 MIX 工序）+ 右侧批次操作按钮（需勾选批次后才能使用） -->
      <div class="mt-3 flex items-center gap-3">
        <div v-if="processType === 2" class="flex items-center gap-2">
          <span class="ipc-fs-sm font-medium">
            {{ $t('mixerLotManage.autoMode') }}
          </span>
          <Switch
            v-model:checked="autoMode"
            @change="(checked: any) => handleAutoModeChange(checked)"
          />
        </div>
        <div class="ml-auto flex gap-3">
          <!-- 搅拌机工序（processType === 6）：开始 / 删除 -->
          <template v-if="processType === 6">
            <Button :disabled="startDisabled" @click="handleBatchStart">
              {{ $t('mixerLotManage.start') }}
            </Button>
            <Button
              danger
              :disabled="selectedBatchRecords.length === 0"
              @click="handleBatchDelete"
            >
              {{ $t('mixerLotManage.delete') }}
            </Button>
          </template>
          <!-- 混合 MIX 工序（processType === 2）：开始 / 结束 -->
          <template v-else-if="processType === 2">
            <Button :disabled="startDisabled" @click="handleBatchStart">
              {{ $t('mixerLotManage.start') }}
            </Button>
            <Button :disabled="finishDisabled" @click="handleBatchFinish">
              {{ $t('mixerLotManage.finish') }}
            </Button>
          </template>
          <!-- 混合水工序（processType === 1）：删除 -->
          <template v-else>
            <Button
              danger
              :disabled="selectedBatchRecords.length === 0"
              @click="handlePlanQueueDelete"
            >
              {{ $t('common.delete') }}
            </Button>
          </template>
        </div>
      </div>
    </Card>

    <!-- 设备选择抽屉 -->
    <EquipmentSelectDrawer
      ref="equipmentDrawerRef"
      @select="handleEquipSelect"
    />
  </div>
</template>
