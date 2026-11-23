<script setup lang="ts">
import type { VxeGridListeners, VxeGridProps } from '#/adapter/vxe-table';

import { nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue';

import {
  Button,
  Col,
  Drawer,
  Form,
  FormItem,
  Input,
  InputNumber,
  message,
  Modal,
  Row,
  Select,
  Space,
} from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import {
  addFinishRecord,
  getWorkLot,
  queryFinishRecord,
  removeFinishRecords,
  selectWorkSheet,
} from '#/api';
import { $t } from '#/locales';
import { useProductionPerformanceStore } from '#/store';
import useWebSocket from '#/util/websocket-util';

/**
 * 工序步骤组件标准入参（与作业平台其它 steps 组件保持一致）
 */
const props = defineProps({
  functionId: { type: Number, default: 0 },
  workstationCode: { type: String, default: '' },
  /** 工序编号，由外部传入 */
  processCode: { type: String, default: '' },
});

// region 1. 查询条件
const queryForm = reactive<any>({
  workSheetCode: '',
});

/** 查询条件持久化 store（离开后再次进入时恢复并自动查询） */
const performanceStore = useProductionPerformanceStore();

/**
 * 取当前工作站的状态存储 key：优先工作站编码，缺失时回退工序编码
 * @returns {string} 存储 key
 * @throws 不主动抛出异常
 * @since 2026-11-18 00:00:00
 */
function getStationKey() {
  return props.workstationCode || props.processCode || 'default';
}

// 查询条件变化时同步持久化到 store，下次进入页面时恢复
watch(
  () => queryForm.workSheetCode,
  (val) => {
    performanceStore.setQuery(getStationKey(), { workSheetCode: val });
  },
);

/** 工单下拉选项（selectWorkSheet，包装工序 processType 固定为 4） */
const workSheetOptions = ref<{ label: string; value: string }[]>([]);

/** 加载工单下拉选项：仅按 processType=4 查询，页面加载时执行一次 */
function loadWorkSheetOptions() {
  return selectWorkSheet({ processType: 4 }).then((res: any) => {
    const list = res?.list ?? [];
    workSheetOptions.value = list
      .map((item: any) => item?.workSheetCode)
      .filter((code: any) => !!code)
      .map((code: string) => ({ label: code, value: code }));
  });
}

onMounted(() => {
  loadWorkSheetOptions().then(() => {
    // 恢复上次保存的搜索条件：仅当下拉选项中存在该工单时回显并自动查询
    // 选中子工单由 query 回调中的恢复逻辑按保存的 lotCode 回显
    const saved = performanceStore.getQuery(getStationKey());
    if (
      saved?.workSheetCode &&
      workSheetOptions.value.some((item) => item.value === saved.workSheetCode)
    ) {
      queryForm.workSheetCode = saved.workSheetCode;
      lotGridApi.reload();
    }
  });
});

function handleQuery() {
  // 重新查询时清空左侧选中（含保存的选中记录），右侧未选中则不再请求数据
  selectedLot.value = null;
  lotGridApi.grid?.clearRadioRow?.();
  performanceStore.setSelection(getStationKey(), undefined);
  productionGridApi.reload();
  lotGridApi.reload();
}

function handleReset() {
  queryForm.workSheetCode = '';
  // 重置时同样清空左侧选中（含保存的选中记录）
  selectedLot.value = null;
  lotGridApi.grid?.clearRadioRow?.();
  performanceStore.setSelection(getStationKey(), undefined);
  productionGridApi.reload();
  lotGridApi.reload();
}
// endregion

// region 2.1 左侧：子工单列表（getWorkLot，无需分页）
/** 左侧单选中的子工单行，右侧完工记录按其 equipCode 查询 */
const selectedLot = ref<any>(null);

const lotGridOptions: VxeGridProps<any> = {
  rowClassName: 'ipc-grid-row',
  headerRowClassName: 'ipc-grid-header-row',
  align: 'center',
  border: true,
  columns: [
    { type: 'radio', width: 50, radioConfig: { trigger: 'row' } } as any,
    // {
    //   field: 'lotCode',
    //   title: $t('productionPerformance.colLotCode'),
    //   minWidth: 200,
    // },
    {
      field: 'productName',
      title: $t('productionPerformance.colProductName'),
      minWidth: 160,
    },
    {
      field: 'productCode',
      title: $t('productionPerformance.colProductCode'),
      minWidth: 100,
    },
    {
      field: 'equipCode',
      title: $t('productionPerformance.colEquipCode'),
      minWidth: 120,
    },
  ],
  height: 550,
  stripe: true,
  pagerConfig: { enabled: false },
  // reserve 配合 keyField：重新加载后按 lotCode 自动恢复单选状态
  radioConfig: { highlight: true, trigger: 'row', reserve: true },
  rowConfig: { isHover: true, keyField: 'lotCode' },
  toolbarConfig: { custom: false, refresh: false, zoom: false },
  proxyConfig: {
    ajax: {
      query: () => {
        if (!queryForm.workSheetCode) {
          // 未选择工单：清空左侧数据与选中，并刷新右侧为空
          selectedLot.value = null;
          lotGridApi.grid?.clearRadioRow?.();
          productionGridApi.reload();
          return Promise.resolve({ items: [] });
        }
        return getWorkLot(queryForm.workSheetCode).then((res: any) => {
          const items = Array.isArray(res) ? res : [];
          // 等数据加载完成后校验/恢复单选状态
          nextTick(() => {
            const current = lotGridApi.grid?.getRadioRecord?.();
            if (current) {
              // 选中行仍存在（reserve 已恢复高亮）：同步为最新行对象
              selectedLot.value = current;
              return;
            }
            // 当前无选中：尝试按 store 中保存的 lotCode 恢复（再次进入页面时）
            const savedLotCode = performanceStore.getSelection(getStationKey());
            const hit = savedLotCode
              ? items.find((item: any) => item?.lotCode === savedLotCode)
              : null;
            if (hit) {
              lotGridApi.grid?.setRadioRow?.(hit);
              selectedLot.value = hit;
              productionGridApi.reload();
              return;
            }
            if (selectedLot.value) {
              // 原选中行已不在新数据中：清空选中（含保存记录）并刷新右侧
              selectedLot.value = null;
              performanceStore.setSelection(getStationKey(), undefined);
              productionGridApi.reload();
            }
          });
          return { items };
        });
      },
    },
  },
};

/** 表格事件：左侧单选子工单后，按其 equipCode 刷新右侧完工记录 */
const lotGridEvents: VxeGridListeners<any> = {
  radioChange: ({ row }: any) => {
    selectedLot.value = row ?? null;
    // 保存选中的子工单，关闭页面后再次进入时自动恢复
    performanceStore.setSelection(getStationKey(), row?.lotCode);
    productionGridApi.reload();
  },
};

const [LotGrid, lotGridApi] = useVbenVxeGrid({
  gridEvents: lotGridEvents,
  gridOptions: lotGridOptions,
});
// endregion

// region 2.2 右侧：完工记录列表（queryFinishRecord 分页查询）
const productionGridOptions: VxeGridProps<any> = {
  rowClassName: 'ipc-grid-row',
  headerRowClassName: 'ipc-grid-header-row',
  align: 'center',
  border: true,
  columns: [
    { type: 'checkbox', width: 50, title: '' },
    {
      field: 'lotCode',
      title: $t('productionPerformance.colLotCode'),
      minWidth: 140,
    },
    {
      field: 'quity',
      title: $t('productionPerformance.colQuity'),
      minWidth: 100,
    },
    { field: 'unit', title: $t('productionPerformance.colUnit'), minWidth: 80 },
    {
      field: 'createTime',
      title: $t('productionPerformance.colCreateTime'),
      minWidth: 180,
    },
    {
      field: 'workSheetCode',
      title: $t('productionPerformance.colWorkSheetCode'),
      minWidth: 140,
    },
  ],
  height: 550,
  stripe: true,
  checkboxConfig: { trigger: 'row' },
  pagerConfig: { enabled: true, pageSize: 20 },
  toolbarConfig: { custom: false, refresh: false, zoom: false },
  proxyConfig: {
    ajax: {
      query: ({ page }: any) => {
        // 左侧未选中子工单时，右侧直接返回空列表
        if (!selectedLot.value) {
          return Promise.resolve({ items: [], total: 0 });
        }
        return queryFinishRecord({
          equipcode: selectedLot.value.equipCode || undefined,
          workSheetCode: queryForm.workSheetCode || undefined,
          pageNum: page.currentPage,
          pageSize: page.pageSize,
        }).then((res: any) => ({
          total: res?.total || 0,
          items: res?.list || [],
        }));
      },
    },
  },
};

const [ProductionGrid, productionGridApi] = useVbenVxeGrid({
  gridOptions: productionGridOptions,
});
// endregion

// region 3.1 业绩生成（addFinishRecord 抽屉）
const drawerVisible = ref(false);
const genFormRef = ref<any>();
const genForm = reactive<any>({
  equipCode: '',
  /** 用户手动输入的 LOT 后缀，最终 lotCode = 工单号 + 后缀 */
  lotCodeSuffix: '',
  /** 提交用 LOT 代码，由工单号与用户输入后缀拼接而成 */
  lotCode: '',
  /** 数量固定为 1 */
  quity: 1,
  /** 单位固定为 BOX */
  unit: 'BOX',
});

const genRules = {
  lotCodeSuffix: [
    { required: true, message: $t('productionPerformance.lotCodePlaceholder') },
  ],
};

function handleGenPerformance() {
  if (!queryForm.workSheetCode) {
    message.warning($t('productionPerformance.workSheetCodePlaceholder'));
    return;
  }
  // 左侧子工单列表仅作展示，LOT 代码在抽屉内填写（仅后缀，前缀为工单号）
  // 设备编号取左侧选中行，仅展示不可编辑
  genForm.equipCode = selectedLot.value?.equipCode ?? '';
  genForm.lotCodeSuffix = '';
  genForm.lotCode = '';
  genForm.quity = 1;
  genForm.unit = 'BOX';
  drawerVisible.value = true;
}

function handleGenSubmit() {
  genFormRef.value.validate().then(() => {
    // 最终 LOT 代码 = 工单号（固定前缀） + 用户手动输入的后缀
    genForm.lotCode = `${queryForm.workSheetCode ?? ''}${(genForm.lotCodeSuffix ?? '').trim()}`;
    addFinishRecord({
      equipCode: genForm.equipCode,
      lotCode: genForm.lotCode,
      quity: genForm.quity,
      unit: genForm.unit,
      workSheetCode: queryForm.workSheetCode,
    }).then(() => {
      message.success($t('productionPerformance.genSuccess'));
      drawerVisible.value = false;
      productionGridApi.reload();
    });
  });
}

/** 关闭抽屉：重置所有状态 */
function handleGenClose() {
  drawerVisible.value = false;
  genForm.equipCode = '';
  genForm.lotCodeSuffix = '';
  genForm.lotCode = '';
  genForm.quity = 1;
  genForm.unit = 'BOX';
}
// endregion

// region 3.2 业绩取消（removeFinishRecords 批量删除，需先勾选右侧完工记录）
function handleCancelPerformance() {
  const rows: any[] = productionGridApi.grid.getCheckboxRecords();
  if (rows.length === 0) {
    message.warning($t('productionPerformance.plsSelectLot'));
    return;
  }
  Modal.confirm({
    cancelText: $t('common.cancel'),
    content: $t('productionPerformance.cancelConfirm'),
    okText: $t('common.confirm'),
    okType: 'danger',
    onOk: () => {
      const ids = rows.map((row: any) => String(row.id));
      return removeFinishRecords(ids).then(() => {
        message.success($t('productionPerformance.cancelSuccess'));
        productionGridApi.reload();
      });
    },
  });
}
// endregion

// region websocket
/**
 * 初始化 WebSocket 连接（type=7），并传入消息处理函数。
 */
const { close: websocketClose } = useWebSocket(readMessage, {
  webSocketType: 7,
});

/**
 * 处理 WebSocket 接收到的消息
 * 当接收到消息时，重新加载子工单列表（其查询会清空选中并连带刷新右侧完工记录列表）
 */
function readMessage() {
  loadWorkSheetOptions();
  if (queryForm.workSheetCode) {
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
    <!-- 1. 查询条件 -->
    <div class="rounded-lg border border-border bg-card p-3 shadow-sm">
      <Form
        layout="inline"
        :model="queryForm"
        class="flex flex-wrap items-end gap-2"
      >
        <FormItem :label="$t('productionPerformance.workSheetCode')">
          <Select
            v-model:value="queryForm.workSheetCode"
            :options="workSheetOptions"
            :placeholder="$t('productionPerformance.workSheetCodePlaceholder')"
            allow-clear
            show-search
            option-filter-prop="label"
            class="w-56!"
          />
        </FormItem>
        <FormItem>
          <Space>
            <Button type="primary" @click="handleQuery">
              {{ $t('common.query') }}
            </Button>
            <Button @click="handleReset">{{ $t('common.reset') }}</Button>
          </Space>
        </FormItem>
      </Form>
    </div>

    <!-- 2. 左右两个区域 -->
    <Row :gutter="16">
      <!-- 2.1 左侧：子工单列表 -->
      <Col :xs="24" :lg="12">
        <div class="rounded-lg border border-border bg-card p-3 shadow-sm">
          <div class="mb-2 font-bold">
            {{ $t('productionPerformance.lotList') }}
          </div>
          <LotGrid>
            <template #toolbar-tools></template>
          </LotGrid>
        </div>
      </Col>
      <!-- 2.2 右侧：完工记录列表 -->
      <Col :xs="24" :lg="12">
        <div class="rounded-lg border border-border bg-card p-3 shadow-sm">
          <div class="mb-2 font-bold">
            {{ $t('productionPerformance.productionList') }}
          </div>
          <ProductionGrid>
            <template #toolbar-tools></template>
          </ProductionGrid>
        </div>
      </Col>
    </Row>

    <!-- 3. 按钮：业绩生成 / 业绩取消 -->
    <div class="flex justify-end gap-2">
      <Button type="primary" @click="handleGenPerformance">
        {{ $t('productionPerformance.genPerformance') }}
      </Button>
      <Button danger @click="handleCancelPerformance">
        {{ $t('productionPerformance.cancelPerformance') }}
      </Button>
    </div>

    <!-- 4. 业绩生成抽屉 -->
    <Drawer
      v-model:open="drawerVisible"
      :title="$t('productionPerformance.genTitle')"
      :width="500"
      :destroy-on-close="true"
      :footer-style="{ textAlign: 'right' }"
      @close="handleGenClose"
    >
      <Form
        ref="genFormRef"
        :model="genForm"
        :rules="genRules"
        :label-col="{ span: 6 }"
        :wrapper-col="{ span: 18 }"
      >
        <!-- 工单号：外部查询条件，只读展示 -->
        <FormItem
          :label="$t('productionPerformance.workSheetCode')"
          name="workSheetCode"
        >
          <Input :value="queryForm.workSheetCode" disabled />
        </FormItem>
        <!-- 设备编号：取左侧子工单选中行，只读展示，提交时一并带上 -->
        <FormItem
          :label="$t('productionPerformance.equipCode')"
          name="equipCode"
        >
          <Input v-model:value="genForm.equipCode" disabled />
        </FormItem>
        <!-- LOT 代码：前缀固定为工单号，后缀由用户手动输入 -->
        <FormItem
          :label="$t('productionPerformance.lotCode')"
          name="lotCodeSuffix"
        >
          <Input
            v-model:value="genForm.lotCodeSuffix"
            :addon-before="queryForm.workSheetCode"
            :placeholder="$t('productionPerformance.lotCodePlaceholder')"
          />
        </FormItem>
        <!-- 数量：固定为 1，不可修改 -->
        <FormItem :label="$t('productionPerformance.quity')" name="quity">
          <InputNumber
            v-model:value="genForm.quity"
            disabled
            style="width: 100%"
          />
        </FormItem>
        <!-- 单位：固定为 BOX，不可修改 -->
        <FormItem :label="$t('productionPerformance.unit')" name="unit">
          <Input v-model:value="genForm.unit" disabled />
        </FormItem>
      </Form>

      <template #footer>
        <Space>
          <Button @click="handleGenClose">{{ $t('common.cancel') }}</Button>
          <Button type="primary" @click="handleGenSubmit">
            {{ $t('common.confirm') }}
          </Button>
        </Space>
      </template>
    </Drawer>
  </div>
</template>
