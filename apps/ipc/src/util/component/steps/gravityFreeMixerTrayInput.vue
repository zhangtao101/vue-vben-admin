<script setup lang="ts">
/**
 * [INPUT]: 依赖 VXE Grid、ant-design-vue、dayjs、托盘相关 API、PalletChangeDrawer 与 WebSocket 封装
 * [OUTPUT]: 对外提供托盘投入步骤组件
 * [POS]: IPC 作业平台 steps 组件，处理混合水/无重力搅拌的工单、LOT 与托盘装载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 * [TIME]: 2026-12-03 15:08:01
 */
import type { VxeGridListeners, VxeGridProps } from '#/adapter/vxe-table';

import { onMounted, onUnmounted, ref, watch } from 'vue';

import {
  Button,
  Card,
  Checkbox,
  Col,
  DatePicker,
  Form,
  FormItem,
  Input,
  message,
  Radio,
  Row,
  Space,
} from 'ant-design-vue';
import dayjs from 'dayjs';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import {
  palletLoading,
  selectByWorkSheetId,
  selectPalletInfo,
  selectWorkSheet,
} from '#/api';
import { $t } from '#/locales';
import { formatThousands } from '#/util';
import PalletChangeDrawer from '#/util/component/drawers/PalletChangeDrawer.vue';
import useWebSocket from '#/util/websocket-util';

defineOptions({
  name: 'GravityFreeMixerTrayInput',
});

/**
 * 托盘投入（工序 type=104 混合水 / 122 无重力搅拌）
 * 页面布局：查询条件 -> 工单列表 -> 左栏批次LOT列表 / 右栏装载列表（托盘号输入 + 卸载/装载）
 */
const props = defineProps({
  functionId: { type: Number, default: 0 },
  workstationCode: { type: String, default: '' },
  /** 工序（无重力搅拌为 6，混合水为 1），由外部传入 */
  processType: { type: Number, default: 6 },
  /** 工序编号，由外部传入 */
  processCode: { type: String, default: '' },
});

// region 查询条件
const queryParams = ref<any>({
  // 指示日期默认为当前日期
  startTime: dayjs().format('YYYY-MM-DD'),
  lineName: undefined,
  workSheetCode: undefined,
  state: undefined,
});

/** 工单状态单选：undefined全部 1确定 2进行 3完成 */
const statusOptions = [
  { label: $t('gravityFreeMixerTrayInput.statusAll'), value: undefined },
  { label: $t('gravityFreeMixerTrayInput.statusConfirmed'), value: 1 },
  { label: $t('gravityFreeMixerTrayInput.statusInProgress'), value: 2 },
  { label: $t('gravityFreeMixerTrayInput.statusCompleted'), value: 3 },
];

function handleQuery() {
  gridApi.reload();
}

function handleReset() {
  queryParams.value = {
    // 重置后指示日期回到当前日期
    startTime: dayjs().format('YYYY-MM-DD'),
    lineName: undefined,
    workSheetCode: undefined,
    state: undefined,
  };
  gridApi.reload();
}
// endregion

// region 工单列表
/** 选中的工单 */
const selectedWorkSheet = ref<any>(null);

const gridOptions: VxeGridProps<any> = {
  rowClassName: 'ipc-grid-row',
  headerRowClassName: 'ipc-grid-header-row',
  align: 'center',
  border: true,
  height: 320,
  stripe: true,
  radioConfig: { trigger: 'row', highlight: true },
  pagerConfig: {
    enabled: true,
    pageSize: 20,
  },
  toolbarConfig: { custom: false, refresh: false, zoom: false },
  columns: [
    { type: 'radio', width: 60 },
    {
      field: 'planDateStart',
      title: $t('gravityFreeMixerTrayInput.planDateStart'),
      minWidth: 120,
    },
    {
      field: 'workSheetCode',
      title: $t('gravityFreeMixerTrayInput.workSheetCode'),
      minWidth: 120,
    },
    {
      field: 'productCode',
      title: $t('gravityFreeMixerTrayInput.productCode'),
      minWidth: 110,
    },
    {
      field: 'productName',
      title: $t('gravityFreeMixerTrayInput.productName'),
      minWidth: 160,
    },
    {
      field: 'lineName',
      title: $t('gravityFreeMixerTrayInput.lineName'),
      minWidth: 100,
    },
    {
      field: 'indicateBatch',
      title: $t('gravityFreeMixerTrayInput.indicateBatch'),
      minWidth: 100,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'remainBatch',
      title: $t('gravityFreeMixerTrayInput.remainBatch'),
      minWidth: 100,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
  ],
  proxyConfig: {
    ajax: {
      query: queryWorkSheetList,
    },
  },
};

const gridEvents: VxeGridListeners<any> = {
  radioChange: handleWorksheetRadioChange,
};

const [Grid, gridApi] = useVbenVxeGrid({ gridEvents, gridOptions });

/** 工单展示：processType 由外部传入（6 无重力搅拌 / 1 混合水），state 为状态单选（1确定 2进行 3完成） */
async function queryWorkSheetList({ page }: any) {
  try {
    const res = await selectWorkSheet({
      pageNum: page.currentPage,
      pageSize: page.pageSize,
      lineName: queryParams.value.lineName,
      startTime: queryParams.value.startTime,
      processType: props.processType,
      workSheetCode: queryParams.value.workSheetCode,
      state: queryParams.value.state,
    });
    return { total: res.total || 0, items: res.list || [] };
  } catch {
    message.error($t('gravityFreeMixerTrayInput.workSheetListLoadFailed'));
    return { total: 0, items: [] };
  }
}

function handleWorksheetRadioChange({ row }: any) {
  selectedWorkSheet.value = row;
  // 切换工单时清空扫描添加的装载列表
  loadList.value = [];
  loadGridApi.grid.loadData([]);
  lotGridApi.reload();
}
// endregion

// region 批次LOT列表（左栏）
/** 批次LOT列表列：无重力搅拌（processType === 6）额外展示散装托盘编号与分装投入状态 */
function getLotColumns(): any[] {
  const columns: any[] = [
    {
      field: 'lotCode',
      title: $t('gravityFreeMixerTrayInput.lotCode'),
      minWidth: 100,
    },
    {
      field: 'batch',
      title: $t('gravityFreeMixerTrayInput.batch'),
      minWidth: 100,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'fullLabel',
      title: $t('gravityFreeMixerTrayInput.fullLabel'),
      minWidth: 140,
    },
  ];
  if (props.processType === 6) {
    columns.push({
      field: 'looseLabel',
      title: $t('gravityFreeMixerTrayInput.looseLabel'),
      minWidth: 140,
    });
  }
  columns.push({
    field: 'fullUse',
    title:
      props.processType === 1
        ? $t('mixedWaterProgress.isInput')
        : $t('gravityFreeMixerTrayInput.fullUse'),
    minWidth: 120,
    slots: { default: 'useCell' },
  });
  if (props.processType === 6) {
    columns.push({
      field: 'looseUse',
      title: $t('gravityFreeMixerTrayInput.looseUse'),
      minWidth: 120,
      slots: { default: 'useCell' },
    });
  }
  // 混合水（processType === 1）末尾新增"是否开始"列：state != 1 时选中
  if (props.processType === 1) {
    columns.push({
      field: 'state',
      title: $t('gravityFreeMixerTrayInput.isStart'),
      minWidth: 120,
      slots: { default: 'startCell' },
    });
  }
  return columns;
}

const lotGridOptions: VxeGridProps<any> = {
  rowClassName: 'ipc-grid-row',
  headerRowClassName: 'ipc-grid-header-row',
  align: 'center',
  border: true,
  height: 350,
  stripe: true,
  columns: getLotColumns(),
  pagerConfig: { enabled: false },
  toolbarConfig: { custom: false, refresh: false, zoom: false },
  proxyConfig: {
    ajax: {
      query: queryLotList,
    },
  },
};

const [LotGrid, lotGridApi] = useVbenVxeGrid({
  gridOptions: lotGridOptions,
});

/** 工序类型变化时，切换批次LOT列表的列字段 */
watch(
  () => props.processType,
  () => {
    lotGridApi.setGridOptions({ columns: getLotColumns() });
  },
);

/** 根据选中的工单查询所有批次 LOT */
async function queryLotList() {
  if (!selectedWorkSheet.value) {
    return { items: [] };
  }
  try {
    const res = await selectByWorkSheetId(selectedWorkSheet.value.id);
    return { items: Array.isArray(res) ? res : [] };
  } catch {
    message.error($t('gravityFreeMixerTrayInput.lotListLoadFailed'));
    return { items: [] };
  }
}

// endregion

// region 装载列表（右栏）
const inputPalletLabel = ref('');
const submitting = ref(false);
/** 扫描托盘添加的装载记录 */
const loadList = ref<any[]>([]);

/**
 * 加载时间格式化：直接显示数据的加载时间，格式 YYYY-MM-DD HH:mm。
 * @param {object} params - vxe-table 格式化入参，取 cellValue 为原始时间。
 * @returns {string} 格式化后的时间文本，无值时返回空字符串。
 * @throws 不主动抛出异常。
 * @since 2026-11-04 00:00:00
 */
function loadTimeFormatter({ cellValue }: any) {
  return cellValue ? dayjs(cellValue).format('YYYY-MM-DD HH:mm') : '';
}

const loadGridOptions: VxeGridProps<any> = {
  rowClassName: 'ipc-grid-row',
  headerRowClassName: 'ipc-grid-header-row',
  align: 'center',
  border: true,
  height: 260,
  stripe: true,
  checkboxConfig: { highlight: true, range: true },
  columns: [
    { type: 'checkbox', width: 60 },
    {
      field: 'lotCode',
      title: $t('gravityFreeMixerTrayInput.lotCode'),
      minWidth: 100,
    },
    {
      field: 'palletLabel',
      title: $t('gravityFreeMixerTrayInput.palletLabel'),
      minWidth: 140,
    },
    {
      field: 'createUser',
      title: $t('gravityFreeMixerTrayInput.createUser'),
      minWidth: 120,
    },
    {
      field: 'createTime',
      title: $t('gravityFreeMixerTrayInput.loadTime'),
      minWidth: 150,
      formatter: loadTimeFormatter,
    },
  ],
  pagerConfig: { enabled: false },
  toolbarConfig: { custom: false, refresh: false, zoom: false },
};

const [LoadGrid, loadGridApi] = useVbenVxeGrid({
  gridOptions: loadGridOptions,
});

/** 扫描托盘：先校验是否已在列表中，不存在则查询详情并添加到装载列表 */
async function handleScanPallet() {
  const pallet = inputPalletLabel.value.trim();
  if (!pallet) {
    message.warning($t('gravityFreeMixerTrayInput.plsInputPalletLabel'));
    return;
  }
  if (loadList.value.some((item) => item.palletLabel === pallet)) {
    message.warning($t('gravityFreeMixerTrayInput.palletExists'));
    return;
  }
  try {
    const info: any = await selectPalletInfo(pallet);
    loadList.value.push({
      lotId: info.lotId,
      lotCode: info.lotCode,
      palletLabel: pallet,
      packType:
        info.packType === null || info.packType === undefined
          ? 1
          : Number(info.packType),
      // 加载人员直接取数据中的值；加载时间无值时取当前时间
      createUser: info.createUser,
      createTime: info.createTime || dayjs().format('YYYY-MM-DD HH:mm:ss'),
    });
    loadGridApi.grid.loadData([...loadList.value]);
    inputPalletLabel.value = '';
  } catch {
    message.error($t('gravityFreeMixerTrayInput.palletQueryFailed'));
  }
}

/** 装载：对装载列表勾选的记录批量装载 */
async function handleLoad() {
  if (!selectedWorkSheet.value) {
    message.warning($t('gravityFreeMixerTrayInput.plsSelectWorkSheet'));
    return;
  }
  const records = loadGridApi.grid.getCheckboxRecords();
  if (!records?.length) {
    message.warning($t('gravityFreeMixerTrayInput.plsSelectLoadRecord'));
    return;
  }
  submitting.value = true;
  try {
    await palletLoading(
      records.map((record: any) => ({
        input: 1,
        lotId: record.lotId,
        packType: record.packType,
        palletLabel: record.palletLabel,
      })),
    );
    message.success($t('gravityFreeMixerTrayInput.loadSuccess'));
    loadGridApi.grid.loadData([...loadList.value]);
    lotGridApi.reload();
  } catch {
    message.error($t('gravityFreeMixerTrayInput.loadFailed'));
  } finally {
    submitting.value = false;
  }
}

/** 卸载：对勾选的装载记录批量卸载 */
async function handleUnload() {
  if (!selectedWorkSheet.value) {
    message.warning($t('gravityFreeMixerTrayInput.plsSelectWorkSheet'));
    return;
  }
  const records = loadGridApi.grid.getCheckboxRecords();
  if (!records?.length) {
    message.warning($t('gravityFreeMixerTrayInput.plsSelectLoadRecord'));
    return;
  }
  submitting.value = true;
  try {
    await palletLoading(
      records.map((record: any) => ({
        input: 2,
        lotId: record.lotId,
        packType: record.packType,
        palletLabel: record.palletLabel,
      })),
    );
    message.success($t('gravityFreeMixerTrayInput.unloadSuccess'));
    // 从本地列表移除已卸载的记录
    const removedSet = new Set(records);
    loadList.value = loadList.value.filter((item) => !removedSet.has(item));
    loadGridApi.grid.loadData([...loadList.value]);
    lotGridApi.reload();
  } catch {
    message.error($t('gravityFreeMixerTrayInput.unloadFailed'));
  } finally {
    submitting.value = false;
  }
}

/** 托盘变更抽屉引用 */
const palletChangeDrawerRef = ref<any>(null);

/** 打开托盘变更抽屉：传入当前工序（仅混合水场景显示入口） */
function handleTrayChange() {
  palletChangeDrawerRef.value?.open(props.processType);
}

/** 托盘变更抽屉关闭后刷新批次 LOT 列表 */
function handlePalletChangeClosed() {
  lotGridApi.reload();
}
// endregion

onMounted(() => {
  gridApi.reload();
});

// region websocket
/**
 * 初始化 WebSocket 连接（type=8），并传入消息处理函数。
 * 仅混合水工序（processType === 1）需要连接，其余工序不自动连接。
 */
const { close: websocketClose, connect: websocketConnect } = useWebSocket(
  readMessage,
  {
    type: 8,
  },
  props.processType === 1,
);

// 工序类型变化时，按需建立/关闭 WebSocket 连接
watch(
  () => props.processType,
  (val) => {
    if (val === 1) {
      void websocketConnect();
    } else {
      websocketClose();
    }
  },
);

/**
 * 处理 WebSocket 接收到的消息
 * 当接收到消息时，重新加载工单列表与批次 LOT 列表数据
 */
function readMessage() {
  gridApi.reload();
  if (selectedWorkSheet.value) {
    lotGridApi.reload();
  }
}
// endregion

onUnmounted(() => {
  // 组件卸载时主动关闭 WebSocket 连接
  websocketClose();
});
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- 查询条件 -->
    <Card :body-style="{ padding: '4px' }">
      <Form layout="inline" class="flex flex-wrap gap-2">
        <FormItem :label="$t('gravityFreeMixerTrayInput.indicateDate')">
          <DatePicker
            v-model:value="queryParams.startTime"
            value-format="YYYY-MM-DD"
            :placeholder="
              $t('gravityFreeMixerTrayInput.indicateDatePlaceholder')
            "
            allow-clear
          />
        </FormItem>
        <FormItem :label="$t('gravityFreeMixerTrayInput.lineName')">
          <Input
            v-model:value="queryParams.lineName"
            :placeholder="$t('gravityFreeMixerTrayInput.lineNamePlaceholder')"
            allow-clear
          />
        </FormItem>
        <FormItem :label="$t('gravityFreeMixerTrayInput.workSheetCode')">
          <Input
            v-model:value="queryParams.workSheetCode"
            :placeholder="
              $t('gravityFreeMixerTrayInput.workSheetCodePlaceholder')
            "
            allow-clear
          />
        </FormItem>
        <FormItem :label="$t('gravityFreeMixerTrayInput.indicateStatus')">
          <Radio.Group v-model:value="queryParams.state">
            <Radio
              v-for="item in statusOptions"
              :key="item.value"
              :value="item.value"
            >
              {{ item.label }}
            </Radio>
          </Radio.Group>
        </FormItem>
        <FormItem>
          <Space>
            <Button type="primary" @click="handleQuery">
              {{ $t('common.query') }}
            </Button>
            <Button @click="handleReset">
              {{ $t('common.reset') }}
            </Button>
          </Space>
        </FormItem>
      </Form>
    </Card>

    <!-- 工单列表 -->
    <Card :body-style="{ padding: '4px' }">
      <Grid />
    </Card>

    <!-- 左栏批次LOT列表 / 右栏装载列表 -->
    <Row :gutter="16">
      <Col :xs="24" :lg="12">
        <Card :body-style="{ padding: '4px' }">
          <LotGrid>
            <template #toolbar-tools>
              <Button
                v-if="props.processType === 1"
                size="small"
                type="primary"
                @click="handleTrayChange"
              >
                {{ $t('gravityFreeMixerTrayInput.trayChange') }}
              </Button>
            </template>
            <template #useCell="{ row, column }">
              <Checkbox :checked="Number(row[column.field]) === 1" disabled />
            </template>
            <!-- 是否开始：state != 1 时选中（不可选择） -->
            <template #startCell="{ row }">
              <Checkbox :checked="Number(row.state) !== 1" disabled />
            </template>
          </LotGrid>
        </Card>
      </Col>
      <Col :xs="24" :lg="12">
        <Card :body-style="{ padding: '4px' }">
          <div class="mb-3 flex flex-wrap items-center gap-2">
            <Input
              v-model:value="inputPalletLabel"
              class="w-56"
              :placeholder="
                $t('gravityFreeMixerTrayInput.palletLabelPlaceholder')
              "
              allow-clear
              @press-enter="handleScanPallet"
            />
          </div>
          <LoadGrid>
            <!-- <template #toolbar-tools></template> -->
          </LoadGrid>
          <div class="mt-3 flex justify-end gap-2">
            <Button :loading="submitting" @click="handleUnload">
              {{ $t('gravityFreeMixerTrayInput.unload') }}
            </Button>
            <Button type="primary" :loading="submitting" @click="handleLoad">
              {{ $t('gravityFreeMixerTrayInput.load') }}
            </Button>
          </div>
        </Card>
      </Col>
    </Row>
  </div>

  <!-- 托盘变更抽屉 -->
  <PalletChangeDrawer
    ref="palletChangeDrawerRef"
    @closed="handlePalletChangeClosed"
  />
</template>
